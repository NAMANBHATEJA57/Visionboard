import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getCurrentUser } from '../auth/session.js';
import type { AppDatabase } from '../db/index.js';
import { assets, boards } from '../db/schema.js';
import type { ServerConfig } from '../env.js';
import {
  canEditRole,
  clearSampleItems,
  createBoard,
  createBoardItem,
  getActiveBoardItems,
  getBoardRole,
  getBoardWithItems,
  listBoardsForUser,
  patchBoardItem,
  softDeleteBoardItem,
  updateBoardMeta,
} from '../services/boardService.js';
import { applyTemplateToBoard, createBoardSnapshot } from '../services/versionService.js';
import type { CollaborationHub } from '../ws/hub.js';
import { savePrivateAsset } from './assets.js';
import {
  boardBackgroundSchema,
  boardTemplateSchema,
  createItemInputSchema,
  itemPatchSchema,
} from '../../shared/types.js';

const createBoardSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  withSample: z.boolean().optional(),
  templateId: boardTemplateSchema.optional(),
  initialItems: z.array(createItemInputSchema).max(200).optional(),
});

const patchBoardSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  backgroundStyle: boardBackgroundSchema.optional(),
});

export function registerBoardRoutes(
  app: FastifyInstance,
  db: AppDatabase,
  config: ServerConfig,
  hub: CollaborationHub,
): void {
  app.get('/api/boards', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    return { boards: listBoardsForUser(db, user.id) };
  });

  app.post('/api/boards', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

    const parsed = createBoardSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid board details.' });
    }

    const result = createBoard(db, user.id, {
      title: parsed.data.title ?? 'Untitled board',
      withSample: parsed.data.withSample ?? false,
      templateId: parsed.data.templateId,
      initialItems: parsed.data.initialItems,
    });
    return reply.status(201).send(result);
  });

  app.get<{ Params: { boardId: string } }>('/api/boards/:boardId', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

    const data = getBoardWithItems(db, req.params.boardId, user.id);
    if (!data) {
      // Return 404 (not 403) so board existence is never leaked to unauthorized users
      return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    }
    return data;
  });

  app.patch<{ Params: { boardId: string } }>('/api/boards/:boardId', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

    const role = getBoardRole(db, req.params.boardId, user.id);
    if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    if (!canEditRole(role)) {
      return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot modify this board.' });
    }

    const parsed = patchBoardSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid board update.' });
    }

    const updated = updateBoardMeta(db, req.params.boardId, parsed.data);
    if (!updated) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });

    hub.broadcast(req.params.boardId, {
      type: 'board_meta',
      seq: updated.seq,
      title: updated.title,
      backgroundStyle: updated.backgroundStyle,
    });
    return updated;
  });

  app.post<{ Params: { boardId: string } }>('/api/boards/:boardId/duplicate', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

    const source = getBoardWithItems(db, req.params.boardId, user.id);
    if (!source) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });

    const result = createBoard(db, user.id, {
      title: `${source.board.title} (Copy)`.slice(0, 80),
    });

    // Clone private uploaded assets onto the new board so deleting the source
    // or losing access to a shared board never breaks images on the copy.
    const clonedAssetMap = new Map<string, { id: string; url: string }>();
    const copiedItems = source.items.map((item) => {
      if (item.type === 'image' && item.props.assetId) {
        let mapped = clonedAssetMap.get(item.props.assetId);
        if (!mapped) {
          const origAsset = db
            .select()
            .from(assets)
            .where(eq(assets.id, item.props.assetId))
            .get();
          if (origAsset && origAsset.boardId === source.board.id) {
            const origPath = path.join(config.uploadsDir, path.basename(origAsset.storageKey));
            if (fs.existsSync(origPath)) {
              const buffer = fs.readFileSync(origPath);
              const ext = path.extname(origAsset.storageKey).replace('.', '') || 'png';
              const saved = savePrivateAsset(db, config, {
                ownerId: user.id,
                boardId: result.board.id,
                buffer,
                mime: origAsset.mimeType,
                ext,
                sourceType: origAsset.sourceType === 'linked_cached' ? 'linked_cached' : 'upload',
                originalUrl: origAsset.originalUrl ?? undefined,
              });
              mapped = { id: saved.id, url: saved.url };
              clonedAssetMap.set(item.props.assetId, mapped);
            }
          }
        }
        if (mapped) {
          return {
            type: item.type,
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
            rotation: item.rotation,
            zIndex: item.zIndex,
            props: { ...item.props, assetId: mapped.id, src: mapped.url } as unknown as Record<string, unknown>,
            isSample: item.isSample,
          };
        }
      }
      return {
        type: item.type,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        rotation: item.rotation,
        zIndex: item.zIndex,
        props: item.props as unknown as Record<string, unknown>,
        isSample: item.isSample,
      };
    });

    for (const input of copiedItems) {
      createBoardItem(db, result.board.id, user.id, input);
    }

    const hydrated = getBoardWithItems(db, result.board.id, user.id);
    return reply.status(201).send(hydrated ?? result);
  });

  app.delete<{ Params: { boardId: string } }>('/api/boards/:boardId', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

    const role = getBoardRole(db, req.params.boardId, user.id);
    if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    if (role !== 'owner') {
      return reply.status(403).send({ code: 'FORBIDDEN', message: 'Only the owner can delete a board.' });
    }

    // Remove uploaded files tied to this board
    const boardAssets = db
      .select({ storageKey: assets.storageKey })
      .from(assets)
      .where(eq(assets.boardId, req.params.boardId))
      .all();
    for (const a of boardAssets) {
      const fullPath = path.join(config.uploadsDir, path.basename(a.storageKey));
      if (fs.existsSync(fullPath)) {
        try {
          fs.unlinkSync(fullPath);
        } catch {
          // ignore cleanup failures
        }
      }
    }

    hub.evictBoardAll(req.params.boardId, 'This board was deleted by its owner.');
    db.delete(boards).where(eq(boards.id, req.params.boardId)).run();
    return { ok: true };
  });

  app.post<{ Params: { boardId: string } }>('/api/boards/:boardId/clear-samples', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

    const role = getBoardRole(db, req.params.boardId, user.id);
    if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    if (!canEditRole(role)) {
      return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot modify this board.' });
    }

    createBoardSnapshot(db, req.params.boardId, user.id, 'pre_clear_samples', {
      label: 'Before clearing samples',
    });

    const cleared = clearSampleItems(db, req.params.boardId, user.id);
    if (!cleared) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });

    if (cleared.deletedIds.length > 0) {
      hub.broadcast(req.params.boardId, {
        type: 'samples_cleared',
        seq: cleared.seq,
        deletedIds: cleared.deletedIds,
      });
    }
    return cleared;
  });

  app.post<{ Params: { boardId: string } }>('/api/boards/:boardId/apply-template', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

    const role = getBoardRole(db, req.params.boardId, user.id);
    if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    if (!canEditRole(role)) {
      return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot apply layouts to this board.' });
    }

    const parsed = z.object({ templateId: boardTemplateSchema }).safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid starter layout.' });
    }

    const applied = applyTemplateToBoard(db, req.params.boardId, user.id, parsed.data.templateId);
    if (!applied) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });

    hub.broadcast(req.params.boardId, {
      type: 'board_restored',
      seq: applied.seq,
      title: applied.title,
      backgroundStyle: applied.backgroundStyle,
      items: applied.items,
      reason: 'template',
    });
    return applied;
  });

  // REST item endpoints (backup / non-WS / tests)
  app.get<{ Params: { boardId: string } }>('/api/boards/:boardId/items', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    if (!getBoardRole(db, req.params.boardId, user.id)) {
      return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    }
    return { items: getActiveBoardItems(db, req.params.boardId) };
  });

  app.get<{ Params: { boardId: string } }>('/api/boards/:boardId/export-json', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    const data = getBoardWithItems(db, req.params.boardId, user.id);
    if (!data) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    reply.header('Content-Disposition', `attachment; filename="vision-board-${data.board.id}.json"`);
    return {
      exportedAt: new Date().toISOString(),
      board: {
        title: data.board.title,
        backgroundStyle: data.board.backgroundStyle,
      },
      items: data.items,
    };
  });

  app.post<{ Params: { boardId: string } }>('/api/boards/:boardId/items', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    const role = getBoardRole(db, req.params.boardId, user.id);
    if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    if (!canEditRole(role)) {
      return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot edit this board.' });
    }
    const parsed = createItemInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid board item.' });
    }
    const result = createBoardItem(db, req.params.boardId, user.id, parsed.data);
    hub.broadcast(req.params.boardId, {
      type: 'item_created',
      seq: result.seq,
      item: result.item,
    });
    return reply.status(201).send(result);
  });

  app.patch<{ Params: { boardId: string; itemId: string } }>(
    '/api/boards/:boardId/items/:itemId',
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
      if (!canEditRole(role)) {
        return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot edit this board.' });
      }
      const parsed = itemPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid item patch.' });
      }
      const result = patchBoardItem(db, req.params.boardId, user.id, req.params.itemId, parsed.data);
      if (!result) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Item not found.' });
      hub.broadcast(req.params.boardId, {
        type: 'item_updated',
        seq: result.seq,
        item: result.item,
      });
      return result;
    },
  );

  app.delete<{ Params: { boardId: string; itemId: string } }>(
    '/api/boards/:boardId/items/:itemId',
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
      if (!canEditRole(role)) {
        return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot edit this board.' });
      }
      const result = softDeleteBoardItem(db, req.params.boardId, user.id, req.params.itemId);
      if (!result) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Item not found.' });
      hub.broadcast(req.params.boardId, {
        type: 'item_deleted',
        seq: result.seq,
        itemId: req.params.itemId,
        deletedAt: result.deletedAt,
      });
      return result;
    },
  );
}
