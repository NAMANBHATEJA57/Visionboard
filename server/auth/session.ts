import crypto from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppDatabase } from '../db/index.js';
import { sessions, users } from '../db/schema.js';
import type { ServerConfig } from '../env.js';
import type { UserSummary } from '../../shared/types.js';

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      out[key] = decodeURIComponent(val);
    }
  }
  return out;
}

export function createSession(
  db: AppDatabase,
  config: ServerConfig,
  userId: string,
  reply: FastifyReply,
): string {
  const rawToken = generateOpaqueToken(32);
  const now = Date.now();
  const expiresAt = now + config.sessionTtlMs;

  db.insert(sessions)
    .values({
      idHash: hashToken(rawToken),
      userId,
      expiresAt,
      createdAt: now,
    })
    .run();

  reply.setCookie(config.sessionCookieName, rawToken, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    expires: new Date(expiresAt),
  });

  return rawToken;
}

export function deleteSessionByToken(db: AppDatabase, rawToken: string | undefined): void {
  if (!rawToken) return;
  db.delete(sessions).where(eq(sessions.idHash, hashToken(rawToken))).run();
}

export function clearSessionCookie(config: ServerConfig, reply: FastifyReply): void {
  reply.clearCookie(config.sessionCookieName, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
  });
}

export function getUserFromToken(
  db: AppDatabase,
  rawToken: string | undefined,
): UserSummary | null {
  if (!rawToken) return null;
  const now = Date.now();
  const row = db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      avatarColor: users.avatarColor,
      createdAt: users.createdAt,
      tutorialCompletedAt: users.tutorialCompletedAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.idHash, hashToken(rawToken)), gt(sessions.expiresAt, now)))
    .get();

  return row ?? null;
}

export function getCurrentUser(
  db: AppDatabase,
  config: ServerConfig,
  request: FastifyRequest,
): UserSummary | null {
  const token = request.cookies?.[config.sessionCookieName];
  return getUserFromToken(db, token);
}

export function isOriginAllowed(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  config: ServerConfig,
): boolean {
  // Non-browser API clients (curl, server-to-server) may omit Origin
  if (!originHeader) return true;
  if (config.allowedOrigins.has(originHeader)) return true;
  try {
    const parsed = new URL(originHeader);
    if (hostHeader && parsed.host === hostHeader) {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
  } catch {
    return false;
  }
  return false;
}

const AVATAR_COLORS = [
  '#9E5861', // dusty rose
  '#4D6B52', // deep sage
  '#6A5488', // muted lavender
  '#8B7020', // warm ochre
  '#506D80', // slate mist
  '#7D5C4B', // warm terracotta
];

export function pickAvatarColor(seedText: string): string {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
