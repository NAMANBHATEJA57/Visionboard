import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getCurrentUser } from '../auth/session.js';
import type { AppDatabase } from '../db/index.js';
import type { ServerConfig } from '../env.js';
import { canEditRole, getBoardRole } from '../services/boardService.js';
import {
  createBoardSnapshot,
  deleteBoardVersion,
  getBoardVersionDetail,
  listBoardVersions,
  restoreBoardVersion,
} from '../services/versionService.js';
import type { CollaborationHub } from '../ws/hub.js';

const createVersionSchema = z.object({
  label: z.string().trim().max(80).optional(),
  reason: z.enum(['manual', 'auto']).optional(),
});

export function registerVersionRoutes(
  app: FastifyInstance,
  db: AppDatabase,
  config: ServerConfig,
  hub: CollaborationHub,
): void {
  app.get<{ Params: { boardId: string } }>('/api/boards/:boardId/versions', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    const role = getBoardRole(db, req.params.boardId, user.id);
    if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    return { versions: listBoardVersions(db, req.params.boardId) };
  });

  app.post<{ Params: { boardId: string } }>('/api/boards/:boardId/versions', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    const role = getBoardRole(db, req.params.boardId, user.id);
    if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
    if (!canEditRole(role)) {
      return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot save snapshots.' });
    }

    const parsed = createVersionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid snapshot details.' });
    }

    const reason = parsed.data.reason === 'auto' ? 'auto' : 'manual';
    const result = createBoardSnapshot(db, req.params.boardId, user.id, reason, {
      label: parsed.data.label,
      skipDuplicateCheck: reason === 'manual',
      enforceAutoThrottle: reason === 'auto',
    });

    if (!result.created) {
      return reply.status(200).send({ created: false, skipped: result.skipped });
    }
    return reply.status(201).send({ created: true, version: result.version });
  });

  app.get<{ Params: { boardId: string; versionId: string } }>(
    '/api/boards/:boardId/versions/:versionId',
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });

      const detail = getBoardVersionDetail(db, req.params.boardId, req.params.versionId);
      if (!detail) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Version not found.' });
      return detail;
    },
  );

  app.post<{ Params: { boardId: string; versionId: string } }>(
    '/api/boards/:boardId/versions/:versionId/restore',
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
      if (!canEditRole(role)) {
        return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot restore versions.' });
      }

      const restored = restoreBoardVersion(db, req.params.boardId, user.id, req.params.versionId);
      if (!restored) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Version not found.' });

      hub.broadcast(req.params.boardId, {
        type: 'board_restored',
        seq: restored.seq,
        title: restored.title,
        backgroundStyle: restored.backgroundStyle,
        items: restored.items,
        reason: 'restore',
      });
      return { ...restored, versions: listBoardVersions(db, req.params.boardId) };
    },
  );

  app.delete<{ Params: { boardId: string; versionId: string } }>(
    '/api/boards/:boardId/versions/:versionId',
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
      if (!canEditRole(role)) {
        return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot delete snapshots.' });
      }
      const deleted = deleteBoardVersion(db, req.params.boardId, req.params.versionId);
      if (!deleted) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Version not found.' });
      return { ok: true };
    },
  );
}
