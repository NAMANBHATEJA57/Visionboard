import fs from 'node:fs';
import path from 'node:path';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { isOriginAllowed } from './auth/session.js';
import { initDatabase, type AppDatabase } from './db/index.js';
import { loadConfig, type ServerConfig } from './env.js';
import { registerAssetRoutes } from './routes/assets.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerBoardRoutes } from './routes/boards.js';
import { registerInviteRoutes } from './routes/invites.js';
import { registerLinkPreviewRoutes } from './routes/linkPreview.js';
import { registerVersionRoutes } from './routes/versions.js';
import { CollaborationHub } from './ws/hub.js';

export interface AppInstance {
  app: FastifyInstance;
  db: AppDatabase;
  hub: CollaborationHub;
  config: ServerConfig;
  close: () => Promise<void>;
}

export async function buildApp(overrides?: Partial<ServerConfig>): Promise<AppInstance> {
  const config = loadConfig(overrides);
  const { db, sqlite } = initDatabase(config.dbPath, config.uploadsDir);
  const app = Fastify({ logger: false, bodyLimit: 2 * 1024 * 1024 });

  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: config.maxUploadBytes, files: 1 } });
  await app.register(rateLimit, { global: false });

  // Security headers + CSRF origin check on state-changing API calls
  app.addHook('onRequest', async (req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'same-origin');
    reply.header('X-Frame-Options', 'DENY');

    const method = req.method.toUpperCase();
    if (
      req.url.startsWith('/api/') &&
      (method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE')
    ) {
      if (!isOriginAllowed(req.headers.origin, req.headers.host, config)) {
        return reply.status(403).send({
          code: 'CSRF_ORIGIN_DENIED',
          message: 'Cross-origin request denied.',
        });
      }
    }
  });

  const hub = new CollaborationHub(db, config);

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return reply.status(400).send({
        code: 'VALIDATION_ERROR',
        message: first
          ? `Invalid ${first.path.join('.') || 'input'}: ${first.message}`
          : 'Invalid request data.',
      });
    }
    const fastifyErr = err as { statusCode?: number; code?: string; message?: string };
    const status = fastifyErr.statusCode && fastifyErr.statusCode >= 400 ? fastifyErr.statusCode : 500;
    return reply.status(status).send({
      code: fastifyErr.code ?? (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
      message: status >= 500 ? 'Something went wrong on the server.' : (fastifyErr.message ?? 'Request failed.'),
    });
  });

  app.get('/api/health', async () => ({ ok: true }));
  registerAuthRoutes(app, db, config);
  registerBoardRoutes(app, db, config, hub);
  registerVersionRoutes(app, db, config, hub);
  registerInviteRoutes(app, db, config, hub);
  registerAssetRoutes(app, db, config);
  registerLinkPreviewRoutes(app, db, config);

  // Attach WebSocket upgrade listener directly to the underlying HTTP server
  app.server.on('upgrade', (req, socket, head) => {
    hub.handleUpgrade(req, socket, head);
  });

  // Serve built static frontend in production
  const distDir = path.resolve('dist');
  if (config.isProd && fs.existsSync(distDir)) {
    await app.register(fastifyStatic, { root: distDir, prefix: '/' });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/ws')) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Endpoint not found.' });
      }
      return reply.sendFile('index.html');
    });
  }

  return {
    app,
    db,
    hub,
    config,
    close: async () => {
      hub.closeAll();
      app.server.closeAllConnections?.();
      await app.close();
      sqlite.close();
    },
  };
}
