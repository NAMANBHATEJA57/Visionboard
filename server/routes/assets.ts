import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { nanoid } from 'nanoid';
import { getCurrentUser } from '../auth/session.js';
import type { AppDatabase } from '../db/index.js';
import { assets } from '../db/schema.js';
import type { ServerConfig } from '../env.js';
import { extractImageDimensions, validateRasterImageBuffer } from '../security/magicBytes.js';
import { canEditRole, getBoardRole } from '../services/boardService.js';

export function savePrivateAsset(
  db: AppDatabase,
  config: ServerConfig,
  params: {
    ownerId: string;
    boardId: string;
    buffer: Buffer;
    mime: string;
    ext: string;
    sourceType: 'upload' | 'linked_cached';
    originalUrl?: string;
  },
) {
  const assetId = nanoid(16);
  const storageKey = `${assetId}.${params.ext}`;
  const fullPath = path.join(config.uploadsDir, storageKey);
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  fs.writeFileSync(fullPath, params.buffer);

  const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const dims = extractImageDimensions(params.buffer, params.mime);
  const now = Date.now();

  db.insert(assets)
    .values({
      id: assetId,
      ownerId: params.ownerId,
      boardId: params.boardId,
      storageKey,
      mimeType: params.mime,
      byteSize: params.buffer.length,
      width: dims?.width ?? null,
      height: dims?.height ?? null,
      sha256,
      sourceType: params.sourceType,
      originalUrl: params.originalUrl ?? null,
      createdAt: now,
    })
    .run();

  return {
    id: assetId,
    url: `/api/assets/${assetId}`,
    mimeType: params.mime,
    byteSize: params.buffer.length,
    width: dims?.width ?? 1000,
    height: dims?.height ?? 1000,
  };
}

export function registerAssetRoutes(
  app: FastifyInstance,
  db: AppDatabase,
  config: ServerConfig,
): void {
  app.post<{ Params: { boardId: string } }>(
    '/api/boards/:boardId/assets',
    { config: { rateLimit: { max: 40, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const user = getCurrentUser(db, config, req);
      if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
      const role = getBoardRole(db, req.params.boardId, user.id);
      if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Board not found.' });
      if (!canEditRole(role)) {
        return reply.status(403).send({ code: 'FORBIDDEN', message: 'Viewers cannot upload images to this board.' });
      }

      const file = await req.file({ limits: { fileSize: config.maxUploadBytes } });
      if (!file) {
        return reply.status(400).send({ code: 'NO_FILE', message: 'Please choose an image file.' });
      }

      let buffer: Buffer;
      try {
        buffer = await file.toBuffer();
      } catch {
        return reply.status(413).send({
          code: 'TOO_LARGE',
          message: 'That image is larger than 10 MB. Please choose a smaller file.',
        });
      }

      if (buffer.length > config.maxUploadBytes) {
        return reply.status(413).send({
          code: 'TOO_LARGE',
          message: 'That image is larger than 10 MB. Please choose a smaller file.',
        });
      }

      const detected = await validateRasterImageBuffer(buffer);
      if (!detected) {
        return reply.status(415).send({
          code: 'UNSUPPORTED_FORMAT',
          message: 'Only valid JPEG, PNG, WebP, or GIF images can be uploaded (SVG files are blocked for security).',
        });
      }

      const saved = savePrivateAsset(db, config, {
        ownerId: user.id,
        boardId: req.params.boardId,
        buffer,
        mime: detected.mime,
        ext: detected.ext,
        sourceType: 'upload',
      });

      return reply.status(201).send(saved);
    },
  );

  app.get<{ Params: { assetId: string } }>('/api/assets/:assetId', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });

    const asset = db.select().from(assets).where(eq(assets.id, req.params.assetId)).get();
    if (!asset) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Image not found.' });

    // Strict per-board authorization check — removed collaborators immediately lose access!
    const role = getBoardRole(db, asset.boardId, user.id);
    if (!role) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Image not found.' });

    const safeFileName = path.basename(asset.storageKey);
    const fullPath = path.join(config.uploadsDir, safeFileName);
    if (!fs.existsSync(fullPath)) {
      return reply.status(404).send({ code: 'NOT_FOUND', message: 'Image file missing.' });
    }

    reply.header('Content-Type', asset.mimeType);
    reply.header('Content-Disposition', 'inline');
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Cache-Control', 'private, max-age=300');
    return reply.send(fs.createReadStream(fullPath));
  });
}
