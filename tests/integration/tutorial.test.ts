import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type AppInstance } from '../../server/app.js';
import { initDatabase } from '../../server/db/index.js';

function extractCookie(setCookie: string | string[] | undefined): string {
  if (!setCookie) return '';
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return first.split(';')[0];
}

describe('First-use tutorial persistence & migration', () => {
  let instance: AppInstance;
  let baseUrl: string;
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-tutorial-'));
    instance = await buildApp({ dataDir: tmpDir, port: 0, isProd: false });
    baseUrl = await instance.app.listen({ port: 0, host: '127.0.0.1' });
  });

  afterAll(async () => {
    await instance.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('persists tutorial completion per user account across sessions and blocks unauthenticated writes', async () => {
    expect(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tutorialCompleted: true }),
        })
      ).status,
    ).toBe(401);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'touruser@example.com',
        password: 'password123',
        displayName: 'Tour User',
      }),
    });
    expect(regRes.status).toBe(201);
    const cookie = extractCookie(regRes.headers.get('set-cookie') ?? undefined);
    const regJson = (await regRes.json()) as { user: { tutorialCompletedAt: number | null } };
    expect(regJson.user.tutorialCompletedAt).toBeNull();

    // Complete tutorial on device 1
    const patchRes = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'PATCH',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tutorialCompleted: true }),
    });
    expect(patchRes.status).toBe(200);
    const completedAt = ((await patchRes.json()) as { user: { tutorialCompletedAt: number | null } })
      .user.tutorialCompletedAt;
    expect(typeof completedAt).toBe('number');

    // Repeating PATCH keeps original timestamp intact
    const secondPatch = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'PATCH',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Tour Renamed', tutorialCompleted: true }),
    });
    expect(secondPatch.status).toBe(200);
    expect(
      ((await secondPatch.json()) as { user: { tutorialCompletedAt: number | null } }).user
        .tutorialCompletedAt,
    ).toBe(completedAt);

    // Fresh login (device 2) sees completion status persisted
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'touruser@example.com', password: 'password123' }),
    });
    expect(loginRes.status).toBe(200);
    const loginJson = (await loginRes.json()) as { user: { tutorialCompletedAt: number | null } };
    expect(loginJson.user.tutorialCompletedAt).toBe(completedAt);

    // Another account remains uncompleted
    const otherRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'other@example.com',
        password: 'password123',
        displayName: 'Other User',
      }),
    });
    expect(
      ((await otherRes.json()) as { user: { tutorialCompletedAt: number | null } }).user
        .tutorialCompletedAt,
    ).toBeNull();
  });

  it('migrates legacy users table lacking tutorial_completed_at without losing rows', () => {
    const migDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-tut-mig-'));
    try {
      const dbPath = path.join(migDir, 'visionboard.sqlite');
      const raw = new Database(dbPath);
      raw.exec(`
        CREATE TABLE users (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          display_name TEXT NOT NULL,
          avatar_color TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        INSERT INTO users VALUES ('u1', 'old@example.com', 'Old User', '#9E5861', 'hash', 123);
      `);
      raw.close();

      const { sqlite } = initDatabase(dbPath, path.join(migDir, 'uploads'));
      const row = sqlite
        .prepare('SELECT id, display_name, tutorial_completed_at FROM users WHERE id = ?')
        .get('u1') as { id: string; display_name: string; tutorial_completed_at: number | null };
      expect(row.id).toBe('u1');
      expect(row.display_name).toBe('Old User');
      expect(row.tutorial_completed_at).toBeNull();
      sqlite.close();
    } finally {
      fs.rmSync(migDir, { recursive: true, force: true });
    }
  });
});
