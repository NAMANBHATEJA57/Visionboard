import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { nanoid } from 'nanoid';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import type { AppDatabase } from '../db/index.js';
import { getUserFromToken, isOriginAllowed, parseCookieHeader } from '../auth/session.js';
import type { ServerConfig } from '../env.js';
import {
  canEditRole,
  createBoardItem,
  getBoardRole,
  getBoardWithItems,
  patchBoardItem,
  softDeleteBoardItem,
  updateBoardMeta,
} from '../services/boardService.js';
import {
  boardBackgroundSchema,
  createItemInputSchema,
  itemPatchSchema,
  type BoardRole,
  type CollaboratorPresence,
  type UserSummary,
  type WsServerMessage,
} from '../../shared/types.js';

interface RoomClient {
  clientId: string;
  boardId: string;
  user: UserSummary;
  socket: WebSocket;
  presence: CollaboratorPresence;
}

const wsCursorSchema = z.object({
  type: z.literal('cursor'),
  x: z.number().finite().min(-50000).max(50000).nullable(),
  y: z.number().finite().min(-50000).max(50000).nullable(),
});

const wsActivitySchema = z.object({
  type: z.literal('activity'),
  itemId: z.string().max(64).nullable(),
  mode: z.enum(['dragging', 'editing']).nullable(),
});

const wsEphemeralSchema = z.object({
  type: z.literal('ephemeral_transform'),
  itemId: z.string().min(1).max(64),
  x: z.number().finite().min(-20000).max(20000),
  y: z.number().finite().min(-20000).max(20000),
  width: z.number().finite().min(20).max(4000),
  height: z.number().finite().min(20).max(4000),
  rotation: z.number().finite().min(-3600).max(3600),
});

const wsMessageSchema = z.discriminatedUnion('type', [
  wsCursorSchema,
  wsActivitySchema,
  wsEphemeralSchema,
  z.object({ type: z.literal('op_create'), reqId: z.string().min(1).max(64), item: createItemInputSchema }),
  z.object({
    type: z.literal('op_update'),
    reqId: z.string().min(1).max(64),
    itemId: z.string().min(1).max(64),
    patch: itemPatchSchema,
    baseVersion: z.number().int().optional(),
  }),
  z.object({ type: z.literal('op_delete'), reqId: z.string().min(1).max(64), itemId: z.string().min(1).max(64) }),
  z.object({ type: z.literal('op_restore'), reqId: z.string().min(1).max(64), itemId: z.string().min(1).max(64) }),
  z.object({
    type: z.literal('board_meta'),
    reqId: z.string().min(1).max(64),
    title: z.string().max(80).optional(),
    backgroundStyle: boardBackgroundSchema.optional(),
  }),
  z.object({ type: z.literal('ping') }),
]);

export class CollaborationHub {
  private readonly wss: WebSocketServer;
  private readonly rooms = new Map<string, Map<string, RoomClient>>();

  constructor(
    private readonly db: AppDatabase,
    private readonly config: ServerConfig,
  ) {
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  }

  public handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    let url: URL;
    try {
      url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`);
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    if (!isOriginAllowed(req.headers.origin, req.headers.host, this.config)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    const boardId = url.searchParams.get('boardId')?.trim() ?? '';
    if (!boardId) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const cookies = parseCookieHeader(req.headers.cookie);
    const user = getUserFromToken(this.db, cookies[this.config.sessionCookieName]);
    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    const role = getBoardRole(this.db, boardId, user.id);
    if (!role) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.joinRoom(boardId, user, ws);
    });
  }

  private joinRoom(boardId: string, user: UserSummary, socket: WebSocket): void {
    const snapshot = getBoardWithItems(this.db, boardId, user.id);
    if (!snapshot) {
      this.send(socket, { type: 'revoked', reason: 'You no longer have access to this board.' });
      socket.close(4003, 'revoked');
      return;
    }

    const clientId = nanoid(10);
    const presence: CollaboratorPresence = {
      clientId,
      userId: user.id,
      displayName: user.displayName,
      avatarColor: user.avatarColor,
      role: snapshot.board.role,
      cursor: null,
      activeItemId: null,
      activeMode: null,
      lastSeen: Date.now(),
    };

    const client: RoomClient = { clientId, boardId, user, socket, presence };
    let room = this.rooms.get(boardId);
    if (!room) {
      room = new Map();
      this.rooms.set(boardId, room);
    }
    room.set(clientId, client);

    this.send(socket, {
      type: 'hello',
      boardId,
      selfClientId: clientId,
      myRole: snapshot.board.role,
      seq: snapshot.board.lastSeq,
      presence: this.getRoomPresence(boardId),
      items: snapshot.items,
      title: snapshot.board.title,
      backgroundStyle: snapshot.board.backgroundStyle,
    });

    this.broadcastPresence(boardId);

    socket.on('message', (raw) => {
      this.handleMessage(client, raw.toString());
    });

    socket.on('close', () => {
      this.leaveRoom(client);
    });

    socket.on('error', () => {
      this.leaveRoom(client);
    });
  }

  private leaveRoom(client: RoomClient): void {
    const room = this.rooms.get(client.boardId);
    if (!room || !room.has(client.clientId)) return;
    room.delete(client.clientId);
    if (room.size === 0) {
      this.rooms.delete(client.boardId);
    } else {
      this.broadcastPresence(client.boardId);
    }
  }

  private handleMessage(client: RoomClient, rawText: string): void {
    // Re-check board membership on EVERY incoming message so revocations take immediate effect
    const role = getBoardRole(this.db, client.boardId, client.user.id);
    if (!role) {
      this.send(client.socket, {
        type: 'revoked',
        reason: 'Your access to this board has been removed.',
      });
      client.socket.close(4003, 'revoked');
      this.leaveRoom(client);
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      this.send(client.socket, { type: 'error', code: 'BAD_JSON', message: 'Invalid JSON payload.' });
      return;
    }

    const parsed = wsMessageSchema.safeParse(parsedJson);
    if (!parsed.success) {
      this.send(client.socket, {
        type: 'error',
        code: 'VALIDATION_ERROR',
        message: 'Invalid message format.',
      });
      return;
    }

    const msg = parsed.data;
    client.presence.lastSeen = Date.now();
    client.presence.role = role;

    // Server-side write guard: viewers may only send ping/cursor presence
    if (
      !canEditRole(role) &&
      msg.type !== 'ping' &&
      msg.type !== 'cursor'
    ) {
      this.send(client.socket, {
        type: 'error',
        reqId: 'reqId' in msg ? msg.reqId : undefined,
        code: 'FORBIDDEN',
        message: 'You have view-only access to this board.',
      });
      return;
    }

    try {
      switch (msg.type) {
        case 'ping': {
          this.send(client.socket, { type: 'pong' });
          return;
        }
        case 'cursor': {
          client.presence.cursor = msg.x === null || msg.y === null ? null : { x: msg.x, y: msg.y };
          this.broadcast(
            client.boardId,
            {
              type: 'cursor',
              clientId: client.clientId,
              userId: client.user.id,
              displayName: client.user.displayName,
              avatarColor: client.user.avatarColor,
              x: msg.x,
              y: msg.y,
            },
            client.clientId,
          );
          return;
        }
        case 'activity': {
          client.presence.activeItemId = msg.itemId;
          client.presence.activeMode = msg.mode;
          this.broadcast(
            client.boardId,
            {
              type: 'activity',
              clientId: client.clientId,
              userId: client.user.id,
              itemId: msg.itemId,
              mode: msg.mode,
            },
            client.clientId,
          );
          return;
        }
        case 'ephemeral_transform': {
          this.broadcast(
            client.boardId,
            {
              type: 'ephemeral_transform',
              clientId: client.clientId,
              itemId: msg.itemId,
              x: msg.x,
              y: msg.y,
              width: msg.width,
              height: msg.height,
              rotation: msg.rotation,
            },
            client.clientId,
          );
          return;
        }
        case 'op_create': {
          const result = createBoardItem(this.db, client.boardId, client.user.id, msg.item);
          this.broadcast(client.boardId, {
            type: 'item_created',
            seq: result.seq,
            item: result.item,
            originClientId: client.clientId,
            reqId: msg.reqId,
          });
          this.send(client.socket, { type: 'ack', reqId: msg.reqId, seq: result.seq });
          return;
        }
        case 'op_update': {
          const result = patchBoardItem(this.db, client.boardId, client.user.id, msg.itemId, msg.patch);
          if (!result) {
            this.send(client.socket, {
              type: 'error',
              reqId: msg.reqId,
              code: 'ITEM_NOT_FOUND',
              message: 'That piece no longer exists on this board.',
            });
            return;
          }
          this.broadcast(client.boardId, {
            type: 'item_updated',
            seq: result.seq,
            item: result.item,
            originClientId: client.clientId,
            reqId: msg.reqId,
          });
          this.send(client.socket, { type: 'ack', reqId: msg.reqId, seq: result.seq });
          return;
        }
        case 'op_delete': {
          const result = softDeleteBoardItem(this.db, client.boardId, client.user.id, msg.itemId);
          if (!result) {
            this.send(client.socket, {
              type: 'error',
              reqId: msg.reqId,
              code: 'ITEM_NOT_FOUND',
              message: 'That piece was already removed.',
            });
            return;
          }
          this.broadcast(client.boardId, {
            type: 'item_deleted',
            seq: result.seq,
            itemId: msg.itemId,
            deletedAt: result.deletedAt,
            originClientId: client.clientId,
            reqId: msg.reqId,
          });
          this.send(client.socket, { type: 'ack', reqId: msg.reqId, seq: result.seq });
          return;
        }
        case 'op_restore': {
          const result = patchBoardItem(this.db, client.boardId, client.user.id, msg.itemId, {
            deletedAt: null,
          });
          if (!result) {
            this.send(client.socket, {
              type: 'error',
              reqId: msg.reqId,
              code: 'ITEM_NOT_FOUND',
              message: 'Could not restore that piece.',
            });
            return;
          }
          this.broadcast(client.boardId, {
            type: 'item_created',
            seq: result.seq,
            item: result.item,
            originClientId: client.clientId,
            reqId: msg.reqId,
          });
          this.send(client.socket, { type: 'ack', reqId: msg.reqId, seq: result.seq });
          return;
        }
        case 'board_meta': {
          const result = updateBoardMeta(this.db, client.boardId, {
            title: msg.title,
            backgroundStyle: msg.backgroundStyle,
          });
          if (!result) return;
          this.broadcast(client.boardId, {
            type: 'board_meta',
            seq: result.seq,
            title: result.title,
            backgroundStyle: result.backgroundStyle,
            reqId: msg.reqId,
          });
          this.send(client.socket, { type: 'ack', reqId: msg.reqId, seq: result.seq });
          return;
        }
      }
    } catch (err) {
      this.send(client.socket, {
        type: 'error',
        reqId: 'reqId' in msg ? msg.reqId : undefined,
        code: 'OP_FAILED',
        message: err instanceof Error ? err.message : 'Operation failed.',
      });
    }
  }

  public broadcast(boardId: string, message: WsServerMessage, excludeClientId?: string): void {
    const room = this.rooms.get(boardId);
    if (!room) return;
    const encoded = JSON.stringify(message);
    for (const [id, client] of room.entries()) {
      if (excludeClientId && id === excludeClientId) continue;
      if (client.socket.readyState === WebSocket.OPEN) {
        client.socket.send(encoded);
      }
    }
  }

  public broadcastPresence(boardId: string): void {
    this.broadcast(boardId, {
      type: 'presence',
      presence: this.getRoomPresence(boardId),
    });
  }

  public getRoomPresence(boardId: string): CollaboratorPresence[] {
    const room = this.rooms.get(boardId);
    if (!room) return [];
    return Array.from(room.values()).map((c) => c.presence);
  }

  public notifyRoleChanged(boardId: string, userId: string, role: BoardRole): void {
    const room = this.rooms.get(boardId);
    if (!room) return;
    for (const client of room.values()) {
      if (client.user.id === userId) {
        client.presence.role = role;
        if (role === 'viewer') {
          client.presence.activeItemId = null;
          client.presence.activeMode = null;
        }
        this.send(client.socket, { type: 'role_changed', role });
      }
    }
    this.broadcastPresence(boardId);
  }

  public evictUserFromBoard(boardId: string, userId: string, reason: string): void {
    const room = this.rooms.get(boardId);
    if (!room) return;
    const toRemove: RoomClient[] = [];
    for (const client of room.values()) {
      if (client.user.id === userId) {
        toRemove.push(client);
      }
    }
    for (const client of toRemove) {
      this.send(client.socket, { type: 'revoked', reason });
      try {
        client.socket.close(4003, 'revoked');
      } catch {
        // ignore
      }
      room.delete(client.clientId);
    }
    if (room.size === 0) {
      this.rooms.delete(boardId);
    } else {
      this.broadcastPresence(boardId);
    }
  }

  public evictBoardAll(boardId: string, reason: string): void {
    const room = this.rooms.get(boardId);
    if (!room) return;
    for (const client of room.values()) {
      this.send(client.socket, { type: 'revoked', reason });
      try {
        client.socket.close(4004, 'deleted');
      } catch {
        // ignore
      }
    }
    this.rooms.delete(boardId);
  }

  public closeAll(): void {
    for (const room of this.rooms.values()) {
      for (const client of room.values()) {
        try {
          client.socket.close();
        } catch {
          // ignore
        }
      }
    }
    this.rooms.clear();
    this.wss.close();
  }

  private send(socket: WebSocket, message: WsServerMessage): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  }
}
