import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../auth/password.js';
import {
  clearSessionCookie,
  createSession,
  deleteSessionByToken,
  getCurrentUser,
  pickAvatarColor,
} from '../auth/session.js';
import type { AppDatabase } from '../db/index.js';
import { users } from '../db/schema.js';
import type { ServerConfig } from '../env.js';
import {
  acceptPendingInvitesForEmail,
  createBoard,
  listBoardsForUser,
} from '../services/boardService.js';
import { createItemInputSchema } from '../../shared/types.js';

const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(200),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  displayName: z.string().trim().min(1, 'Please tell us what to call you.').max(60),
  claimItems: z.array(createItemInputSchema).max(200).optional(),
  claimTitle: z.string().max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(200),
  password: z.string().min(1, 'Please enter your password.').max(128),
});

export function registerAuthRoutes(
  app: FastifyInstance,
  db: AppDatabase,
  config: ServerConfig,
): void {
  app.get('/api/auth/me', async (req) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return { user: null };
    return { user };
  });

  app.post(
    '/api/auth/register',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid registration details.',
          fieldErrors: Object.fromEntries(
            parsed.error.issues.map((i) => [String(i.path[0] ?? 'form'), i.message]),
          ),
        });
      }

      const email = parsed.data.email.toLowerCase();
      const existing = db.select({ id: users.id }).from(users).where(eq(users.email, email)).get();
      if (existing) {
        return reply.status(409).send({
          code: 'EMAIL_TAKEN',
          message: 'An account with that email already exists. Try signing in instead.',
          fieldErrors: { email: 'That email is already registered.' },
        });
      }

      const userId = nanoid(14);
      const now = Date.now();
      const passwordHash = await hashPassword(parsed.data.password);
      const avatarColor = pickAvatarColor(email);

      db.insert(users)
        .values({
          id: userId,
          email,
          displayName: parsed.data.displayName,
          avatarColor,
          passwordHash,
          createdAt: now,
        })
        .run();

      // Seed the user's first board (either preserving their signed-out sample edits or a fresh sample board)
      const firstBoard = createBoard(db, userId, {
        title: parsed.data.claimTitle || 'Quiet Year Mood',
        withSample: !parsed.data.claimItems?.length,
        initialItems: parsed.data.claimItems,
      });

      // Automatically activate any pending invites addressed to this verified email
      acceptPendingInvitesForEmail(db, userId, email);

      createSession(db, config, userId, reply);
      return reply.status(201).send({
        user: {
          id: userId,
          email,
          displayName: parsed.data.displayName,
          avatarColor,
          createdAt: now,
        },
        initialBoardId: firstBoard.board.id,
        boards: listBoardsForUser(db, userId),
      });
    },
  );

  app.post(
    '/api/auth/login',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid login details.',
          fieldErrors: Object.fromEntries(
            parsed.error.issues.map((i) => [String(i.path[0] ?? 'form'), i.message]),
          ),
        });
      }

      const email = parsed.data.email.toLowerCase();
      const row = db.select().from(users).where(eq(users.email, email)).get();
      if (!row || !(await verifyPassword(parsed.data.password, row.passwordHash))) {
        return reply.status(401).send({
          code: 'INVALID_CREDENTIALS',
          message: 'Email or password did not match. Please try again.',
        });
      }

      acceptPendingInvitesForEmail(db, row.id, email);
      createSession(db, config, row.id, reply);

      return {
        user: {
          id: row.id,
          email: row.email,
          displayName: row.displayName,
          avatarColor: row.avatarColor,
          createdAt: row.createdAt,
        },
        boards: listBoardsForUser(db, row.id),
      };
    },
  );

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies?.[config.sessionCookieName];
    deleteSessionByToken(db, token);
    clearSessionCookie(config, reply);
    return { ok: true };
  });
}
