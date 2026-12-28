import fs from 'node:fs';
import path from 'node:path';
import { and, eq, ne } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../auth/password.js';
import {
  clearSessionCookie,
  createSession,
  deleteSessionByToken,
  getCurrentUser,
  hashToken,
  pickAvatarColor,
} from '../auth/session.js';
import type { AppDatabase } from '../db/index.js';
import { assets, boards, sessions, users } from '../db/schema.js';
import type { ServerConfig } from '../env.js';
import {
  acceptPendingInvitesForEmail,
  createBoard,
  createBoardItem,
  listBoardsForUser,
} from '../services/boardService.js';
import { validateRasterImageBuffer } from '../security/magicBytes.js';
import { savePrivateAsset } from './assets.js';
import {
  createItemInputSchema,
  validateItemProps,
  type CreateItemInput,
} from '../../shared/types.js';

function isDataImageItem(item: CreateItemInput): boolean {
  return (
    item.type === 'image' &&
    typeof item.props.src === 'string' &&
    item.props.src.startsWith('data:image/')
  );
}

function decodeBase64DataUrl(dataUrl: string): Buffer | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  if (!header.startsWith('data:image/') || !header.includes(';base64')) return null;
  const b64 = dataUrl.slice(commaIdx + 1);
  if (!b64) return null;
  return Buffer.from(b64, 'base64');
}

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

      const claimItems = parsed.data.claimItems ?? [];
      const directClaimItems = claimItems.filter((item) => !isDataImageItem(item));
      const dataImageClaimItems = claimItems.filter((item) => isDataImageItem(item));

      // Validate non-data claim items up front so bad payloads fail cleanly before creating user
      for (const item of directClaimItems) {
        try {
          validateItemProps(item.type, item.props);
        } catch {
          return reply.status(400).send({
            code: 'VALIDATION_ERROR',
            message: 'One of your board items could not be saved. Please try again.',
          });
        }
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
        withSample: claimItems.length === 0,
        initialItems: directClaimItems,
      });

      // Convert any guest base64 data:image/* items into real verified private asset files on disk
      for (const item of dataImageClaimItems) {
        const rawSrc = String(item.props.src ?? '');
        const buffer = decodeBase64DataUrl(rawSrc);
        if (!buffer || buffer.length === 0 || buffer.length > config.maxUploadBytes) continue;
        const detected = await validateRasterImageBuffer(buffer);
        if (!detected) continue;
        const saved = savePrivateAsset(db, config, {
          ownerId: userId,
          boardId: firstBoard.board.id,
          buffer,
          mime: detected.mime,
          ext: detected.ext,
          sourceType: 'upload',
        });
        try {
          createBoardItem(db, firstBoard.board.id, userId, {
            ...item,
            props: {
              ...item.props,
              src: saved.url,
              assetId: saved.id,
              naturalWidth:
                typeof item.props.naturalWidth === 'number' && item.props.naturalWidth > 0
                  ? item.props.naturalWidth
                  : saved.width,
              naturalHeight:
                typeof item.props.naturalHeight === 'number' && item.props.naturalHeight > 0
                  ? item.props.naturalHeight
                  : saved.height,
            },
          });
        } catch {
          // Skip malformed claimed image item so registration still completes cleanly
        }
      }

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
          tutorialCompletedAt: null,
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
          tutorialCompletedAt: row.tutorialCompletedAt ?? null,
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

  app.patch('/api/auth/me', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    const parsed = z
      .object({
        displayName: z.string().trim().min(1).max(60).optional(),
        avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        tutorialCompleted: z.boolean().optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid profile details.' });
    }
    const nextName = parsed.data.displayName ?? user.displayName;
    const nextColor = parsed.data.avatarColor ?? user.avatarColor;
    const nextTutorialCompletedAt =
      parsed.data.tutorialCompleted === true
        ? (user.tutorialCompletedAt ?? Date.now())
        : (user.tutorialCompletedAt ?? null);
    db.update(users)
      .set({
        displayName: nextName,
        avatarColor: nextColor,
        tutorialCompletedAt: nextTutorialCompletedAt,
      })
      .where(eq(users.id, user.id))
      .run();
    return {
      user: {
        ...user,
        displayName: nextName,
        avatarColor: nextColor,
        tutorialCompletedAt: nextTutorialCompletedAt,
      },
    };
  });

  app.post('/api/auth/change-password', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    const parsed = z
      .object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Invalid password input.',
      });
    }
    const row = db.select().from(users).where(eq(users.id, user.id)).get();
    if (!row || !(await verifyPassword(parsed.data.currentPassword, row.passwordHash))) {
      return reply.status(401).send({
        code: 'INVALID_PASSWORD',
        message: 'Current password did not match.',
      });
    }
    const newHash = await hashPassword(parsed.data.newPassword);
    db.update(users).set({ passwordHash: newHash }).where(eq(users.id, user.id)).run();
    // Revoke all other sessions
    const currentToken = req.cookies?.[config.sessionCookieName];
    if (currentToken) {
      db.delete(sessions)
        .where(and(eq(sessions.userId, user.id), ne(sessions.idHash, hashToken(currentToken))))
        .run();
    }
    return { ok: true };
  });

  app.delete('/api/auth/account', async (req, reply) => {
    const user = getCurrentUser(db, config, req);
    if (!user) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Sign in required.' });
    const parsed = z.object({ password: z.string().min(1) }).safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Enter your password to confirm.' });
    }
    const row = db.select().from(users).where(eq(users.id, user.id)).get();
    if (!row || !(await verifyPassword(parsed.data.password, row.passwordHash))) {
      return reply.status(401).send({ code: 'INVALID_PASSWORD', message: 'Password did not match.' });
    }

    // Delete uploaded files on disk owned by boards this user owns
    const ownedBoards = db.select({ id: boards.id }).from(boards).where(eq(boards.ownerId, user.id)).all();
    for (const b of ownedBoards) {
      const boardAssets = db.select({ storageKey: assets.storageKey }).from(assets).where(eq(assets.boardId, b.id)).all();
      for (const a of boardAssets) {
        const fullPath = path.join(config.uploadsDir, path.basename(a.storageKey));
        if (fs.existsSync(fullPath)) {
          try {
            fs.unlinkSync(fullPath);
          } catch {
            // ignore
          }
        }
      }
    }

    db.delete(users).where(eq(users.id, user.id)).run();
    clearSessionCookie(config, reply);
    return { ok: true };
  });
}
