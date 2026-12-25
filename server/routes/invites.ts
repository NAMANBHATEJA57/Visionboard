import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { generateOpaqueToken, getCurrentUser, hashToken } from '../auth/session.js';
import type { AppDatabase } from '../db/index.js';
import { boardInvites, boardMembers, boards, users } from '../db/schema.js';
import type { ServerConfig } from '../env.js';
import { getBoardRole, listBoardMembers } from '../services/boardService.js';
import type { CollaborationHub } from '../ws/hub.js';

const JOIN_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function generateJoinCode(): { formatted: string; normalized: string } {
  const bytes = crypto.randomBytes(8);
  let chars = '';
  for (let i = 0; i < 8; i++) {
    chars += JOIN_CODE_ALPHABET[bytes[i] % JOIN_CODE_ALPHABET.length];
  }
  return {
    normalized: chars,
    formatted: `${chars.slice(0, 4)}-${chars.slice(4, 8)}`,
  };
}

function normalizeJoinCode(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

const inviteSchema = z.union([
  z.object({
    mode: z.literal('link'),
    role: z.enum(['editor', 'viewer']).optional(),
  }),
  z.object({
    mode: z.literal('code'),
    role: z.enum(['editor', 'viewer']).optional(),
  }),
  z.object({
    email: z.string().trim().email('Please enter a valid email address.').max(200),
    role: z.enum(['editor', 'viewer']).optional(),
  }),
]);

export function registerInviteRoutes(
  app: FastifyInstance,
  db: AppDatabase,
  config: ServerConfig,
  hub: CollaborationHub,
): void {
  app.get<{ Params: { boardId: string } }>('/api/boards/:boardId/members', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    const role = getBoardRole(db, req.params.boardId, user.id);
    if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });

    const members = listBoardMembers(db, req.params.boardId);
    const pendingInvites =
      role === 'owner'
        ? db
            .select({
              id: boardInvites.id,
              boardId: boardInvites.boardId,
              invitedEmail: boardInvites.invitedEmail,
              shareTokenPlain: boardInvites.shareTokenPlain,
              role: boardInvites.role,
              status: boardInvites.status,
              expiresAt: boardInvites.expiresAt,
              createdAt: boardInvites.createdAt,
            })
            .from(boardInvites)
            .where(and(eq(boardInvites.boardId, req.params.boardId), eq(boardInvites.status, 'pending')))
            .all()
            .map((row) => ({
              id: row.id,
              boardId: row.boardId,
              invitedEmail: row.invitedEmail,
              role: row.role,
              status: row.status,
              expiresAt: row.expiresAt,
              createdAt: row.createdAt,
              joinCode: row.invitedEmail === '*code' ? (row.shareTokenPlain ?? undefined) : undefined,
            }))
        : [];

    return { members, pendingInvites, myRole: role };
  });

  app.post<{ Params: { boardId: string } }>(
    '/api/boards/:boardId/invites',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
      if (role !== 'owner') {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only the board owner can invite collaborators.',
        });
      }

      const parsed = inviteSchema.safeParse(req.body ?? { mode: 'link' });
      if (!parsed.success) {
        return reply.status(400).send({
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid invite request.',
        });
      }

      const now = Date.now();

      // Shareable code mode: short 8-char human-friendly code (XXXX-XXXX) hashed with 'code:' prefix
      if ('mode' in parsed.data && parsed.data.mode === 'code') {
        const inviteRole = parsed.data.role === 'viewer' ? 'viewer' : 'editor';
        const inviteId = nanoid(12);
        const expiresAt = now + 1000 * 60 * 60 * 24 * 7; // 7 days

        let generated = generateJoinCode();
        for (let attempt = 0; attempt < 5; attempt++) {
          const collision = db
            .select({ id: boardInvites.id })
            .from(boardInvites)
            .where(eq(boardInvites.tokenHash, hashToken(`code:${generated.normalized}`)))
            .get();
          if (!collision) break;
          generated = generateJoinCode();
        }

        db.insert(boardInvites)
          .values({
            id: inviteId,
            boardId: req.params.boardId,
            invitedEmail: '*code',
            tokenHash: hashToken(`code:${generated.normalized}`),
            shareTokenPlain: generated.formatted,
            invitedBy: user.id,
            role: inviteRole,
            status: 'pending',
            expiresAt,
            createdAt: now,
          })
          .run();

        return reply.status(201).send({
          status: 'code',
          invite: {
            id: inviteId,
            boardId: req.params.boardId,
            invitedEmail: '*code',
            role: inviteRole,
            status: 'pending',
            expiresAt,
            createdAt: now,
            joinCode: generated.formatted,
          },
          code: generated.formatted,
        });
      }

      // Shareable link mode: any signed-in user with this secret link can join until revoked/expired
      if ('mode' in parsed.data) {
        const inviteRole = parsed.data.role === 'viewer' ? 'viewer' : 'editor';
        const rawToken = generateOpaqueToken(24);
        const inviteId = nanoid(12);
        const expiresAt = now + 1000 * 60 * 60 * 24 * 7; // 7 days

        db.insert(boardInvites)
          .values({
            id: inviteId,
            boardId: req.params.boardId,
            invitedEmail: '*',
            tokenHash: hashToken(rawToken),
            shareTokenPlain: null,
            invitedBy: user.id,
            role: inviteRole,
            status: 'pending',
            expiresAt,
            createdAt: now,
          })
          .run();

        return reply.status(201).send({
          status: 'link',
          invite: {
            id: inviteId,
            boardId: req.params.boardId,
            invitedEmail: '*',
            role: inviteRole,
            status: 'pending',
            expiresAt,
            createdAt: now,
          },
          invitePath: `/?invite=${encodeURIComponent(rawToken)}`,
        });
      }

      const email = parsed.data.email.toLowerCase();
      if (email === user.email.toLowerCase()) {
        return reply.status(400).send({
          code: 'SELF_INVITE',
          message: 'You already own this board.',
        });
      }

      const targetUser = db.select().from(users).where(eq(users.email, email)).get();
      if (targetUser) {
        const existingRole = getBoardRole(db, req.params.boardId, targetUser.id);
        if (existingRole) {
          return reply.status(409).send({
            code: 'ALREADY_MEMBER',
            message: `${targetUser.displayName} is already on this board.`,
          });
        }

        // Immediate membership for existing registered user
        db.insert(boardMembers)
          .values({
            boardId: req.params.boardId,
            userId: targetUser.id,
            role: 'editor',
            invitedBy: user.id,
            createdAt: now,
          })
          .run();

        hub.broadcastPresence(req.params.boardId);
        return reply.status(201).send({
          status: 'added',
          member: {
            boardId: req.params.boardId,
            userId: targetUser.id,
            email: targetUser.email,
            displayName: targetUser.displayName,
            avatarColor: targetUser.avatarColor,
            role: 'editor',
            createdAt: now,
          },
          members: listBoardMembers(db, req.params.boardId),
        });
      }

      // Revoke any prior pending invite for the same email on this board
      db.update(boardInvites)
        .set({ status: 'revoked' })
        .where(
          and(
            eq(boardInvites.boardId, req.params.boardId),
            eq(boardInvites.invitedEmail, email),
            eq(boardInvites.status, 'pending'),
          ),
        )
        .run();

      const rawToken = generateOpaqueToken(24);
      const inviteId = nanoid(12);
      const expiresAt = now + 1000 * 60 * 60 * 24 * 7; // 7 days

      db.insert(boardInvites)
        .values({
          id: inviteId,
          boardId: req.params.boardId,
          invitedEmail: email,
          tokenHash: hashToken(rawToken),
          shareTokenPlain: null,
          invitedBy: user.id,
          role: 'editor',
          status: 'pending',
          expiresAt,
          createdAt: now,
        })
        .run();

      return reply.status(201).send({
        status: 'pending',
        invite: {
          id: inviteId,
          boardId: req.params.boardId,
          invitedEmail: email,
          role: 'editor',
          status: 'pending',
          expiresAt,
          createdAt: now,
        },
        invitePath: `/?invite=${encodeURIComponent(rawToken)}`,
      });
    },
  );

  app.post('/api/invites/accept', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

    const parsed = z.object({ token: z.string().min(8).max(200) }).safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid invite link.' });
    }

    const tokenHash = hashToken(parsed.data.token);
    const invite = db.select().from(boardInvites).where(eq(boardInvites.tokenHash, tokenHash)).get();
    if (!invite || invite.status !== 'pending' || invite.expiresAt < Date.now()) {
      return reply.status(404).send({
        code: 'INVITE_INVALID',
        message: 'This invite link is expired or has been revoked.',
      });
    }

    const isOpenLink = invite.invitedEmail === '*';
    // Email-bound invites remain strictly locked to the invited address
    if (!isOpenLink && invite.invitedEmail.toLowerCase() !== user.email.toLowerCase()) {
      return reply.status(403).send({
        code: 'INVITE_EMAIL_MISMATCH',
        message: `This invite was sent to ${invite.invitedEmail}. Sign in with that email to join.`,
      });
    }

    const existing = getBoardRole(db, invite.boardId, user.id);
    if (!existing) {
      db.insert(boardMembers)
        .values({
          boardId: invite.boardId,
          userId: user.id,
          role: invite.role === 'viewer' ? 'viewer' : 'editor',
          invitedBy: invite.invitedBy,
          createdAt: Date.now(),
        })
        .run();
      hub.broadcastPresence(invite.boardId);
    }
    if (!isOpenLink) {
      db.update(boardInvites).set({ status: 'accepted' }).where(eq(boardInvites.id, invite.id)).run();
    }
    const board = db.select({ id: boards.id, title: boards.title }).from(boards).where(eq(boards.id, invite.boardId)).get();
    return { boardId: invite.boardId, title: board?.title ?? 'Shared board' };
  });

  app.post(
    '/api/invites/join-code',
    { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

      const parsed = z.object({ code: z.string().trim().min(4).max(32) }).safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          code: 'VALIDATION_ERROR',
          message: 'Enter an 8-character join code (like K4M9-P2X7).',
        });
      }

      const normalized = normalizeJoinCode(parsed.data.code);
      if (normalized.length !== 8) {
        return reply.status(400).send({
          code: 'INVALID_CODE_FORMAT',
          message: 'Join codes are 8 characters (like K4M9-P2X7).',
        });
      }

      const tokenHash = hashToken(`code:${normalized}`);
      const invite = db.select().from(boardInvites).where(eq(boardInvites.tokenHash, tokenHash)).get();
      if (
        !invite ||
        invite.invitedEmail !== '*code' ||
        invite.status !== 'pending' ||
        invite.expiresAt < Date.now()
      ) {
        return reply.status(404).send({
          code: 'INVITE_INVALID',
          message: 'That join code is invalid, expired, or has been revoked.',
        });
      }

      const existing = getBoardRole(db, invite.boardId, user.id);
      if (!existing) {
        db.insert(boardMembers)
          .values({
            boardId: invite.boardId,
            userId: user.id,
            role: invite.role === 'viewer' ? 'viewer' : 'editor',
            invitedBy: invite.invitedBy,
            createdAt: Date.now(),
          })
          .run();
        hub.broadcastPresence(invite.boardId);
      }

      const board = db
        .select({ id: boards.id, title: boards.title })
        .from(boards)
        .where(eq(boards.id, invite.boardId))
        .get();
      return { boardId: invite.boardId, title: board?.title ?? 'Shared board' };
    },
  );

  app.delete<{ Params: { boardId: string; inviteId: string } }>(
    '/api/boards/:boardId/invites/:inviteId',
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
      if (role !== 'owner') {
        return reply.status(403).send({ code: 'FORBIDDEN', message: 'Only the owner can cancel invites.' });
      }
      db.update(boardInvites)
        .set({ status: 'revoked' })
        .where(
          and(eq(boardInvites.id, req.params.inviteId), eq(boardInvites.boardId, req.params.boardId)),
        )
        .run();
      return { ok: true };
    },
  );

  app.patch<{ Params: { boardId: string; memberUserId: string } }>(
    '/api/boards/:boardId/members/:memberUserId',
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
      if (role !== 'owner') {
        return reply.status(403).send({ code: 'FORBIDDEN', message: 'Only the owner can change roles.' });
      }
      const parsed = z.object({ role: z.enum(['editor', 'viewer']) }).safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid role.' });
      }
      const targetId = req.params.memberUserId;
      const boardRow = db.select().from(boards).where(eq(boards.id, req.params.boardId)).get();
      if (boardRow && targetId === boardRow.ownerId) {
        return reply.status(400).send({ code: 'CANNOT_CHANGE_OWNER', message: 'Owner role cannot change.' });
      }
      db.update(boardMembers)
        .set({ role: parsed.data.role })
        .where(and(eq(boardMembers.boardId, req.params.boardId), eq(boardMembers.userId, targetId)))
        .run();

      hub.notifyRoleChanged(req.params.boardId, targetId, parsed.data.role);
      return { ok: true, members: listBoardMembers(db, req.params.boardId) };
    },
  );

  app.delete<{ Params: { boardId: string; memberUserId: string } }>(
    '/api/boards/:boardId/members/:memberUserId',
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });

      const targetId = req.params.memberUserId;
      // Owner can remove anyone else; collaborators can voluntarily leave
      if (role !== 'owner' && targetId !== user.id) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only the board owner can remove collaborators.',
        });
      }

      const boardRow = db.select().from(boards).where(eq(boards.id, req.params.boardId)).get();
      if (boardRow && targetId === boardRow.ownerId) {
        return reply.status(400).send({
          code: 'CANNOT_REMOVE_OWNER',
          message: 'The board owner cannot be removed.',
        });
      }

      db.delete(boardMembers)
        .where(
          and(eq(boardMembers.boardId, req.params.boardId), eq(boardMembers.userId, targetId)),
        )
        .run();

      // Immediately kick revoked user's live WebSocket sessions!
      hub.evictUserFromBoard(
        req.params.boardId,
        targetId,
        targetId === user.id
          ? 'You left this shared board.'
          : 'Your access to this board was removed by the owner.',
      );

      return { ok: true, members: listBoardMembers(db, req.params.boardId) };
    },
  );
}
