import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import Database from 'better-sqlite3';
import WebSocket from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type AppInstance } from '../../server/app.js';
import { initDatabase } from '../../server/db/index.js';

const PNG_1X1 = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

function buildLargeValidPng(paddingBytes: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const typeBuf = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(Buffer.concat([typeBuf, data])) >>> 0, 0);
    return Buffer.concat([len, typeBuf, data, crc]);
  };
  // Insert ancillary tEXt chunk before IEND so the PNG stays 100% valid while base64 exceeds 2048 chars
  const iendStart = PNG_1X1.length - 12;
  const textPayload = Buffer.concat([Buffer.from('Comment\0'), Buffer.alloc(paddingBytes, 0x61)]);
  return Buffer.concat([PNG_1X1.subarray(0, iendStart), chunk('tEXt', textPayload), PNG_1X1.subarray(iendStart)]);
}

function extractCookie(setCookie: string | string[] | undefined): string {
  if (!setCookie) return '';
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return first.split(';')[0];
}

function waitForMessage(
  ws: WebSocket,
  predicate: (msg: Record<string, unknown>) => boolean,
  timeoutMs = 4000,
) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WS message timeout')), timeoutMs);
    const onMsg = (raw: WebSocket.RawData) => {
      const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (predicate(parsed)) {
        clearTimeout(timer);
        ws.off('message', onMsg);
        resolve(parsed);
      }
    };
    ws.on('message', onMsg);
  });
}

describe('Vision Board 2027 roadmap features', () => {
  let instance: AppInstance;
  let baseUrl: string;
  let wsUrl: string;
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-roadmap-'));
    instance = await buildApp({
      dataDir: tmpDir,
      port: 0,
      isProd: false,
    });
    const addr = await instance.app.listen({ port: 0, host: '127.0.0.1' });
    baseUrl = addr;
    wsUrl = addr.replace(/^http/, 'ws');
  });

  afterAll(async () => {
    await instance.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('supports templates, stamps, backgrounds, viewer role enforcement, live role_changed, account lifecycle, and JSON export', async () => {
    // Register owner & guest
    const ownerReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner27@example.com',
        password: 'password123',
        displayName: 'Owner 27',
      }),
    });
    expect(ownerReg.status).toBe(201);
    const ownerCookie = extractCookie(ownerReg.headers.get('set-cookie') ?? undefined);

    const viewerReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'viewer27@example.com',
        password: 'password123',
        displayName: 'Viewer 27',
      }),
    });
    expect(viewerReg.status).toBe(201);
    const viewerCookie = extractCookie(viewerReg.headers.get('set-cookie') ?? undefined);
    const viewerData = (await viewerReg.json()) as { user: { id: string } };

    // Create board from life-pillars template (contains stamp/note/text/title_cutout)
    const createTplRes = await fetch(`${baseUrl}/api/boards`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '2027 Pillars', templateId: 'life-pillars' }),
    });
    expect(createTplRes.status).toBe(201);
    const tplJson = (await createTplRes.json()) as {
      board: { id: string; backgroundStyle: string };
      items: Array<{ type: string }>;
    };
    const boardId = tplJson.board.id;
    expect(tplJson.items.length).toBeGreaterThan(3);

    // Quarterly grid template includes stamp pieces
    const qRes = await fetch(`${baseUrl}/api/boards`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '2027 Quarters', templateId: 'quarterly-grid' }),
    });
    expect(qRes.status).toBe(201);
    const qJson = (await qRes.json()) as { items: Array<{ type: string }> };
    expect(qJson.items.some((i) => i.type === 'stamp')).toBe(true);

    // Board list includes previewItems
    const listRes = await fetch(`${baseUrl}/api/boards`, { headers: { Cookie: ownerCookie } });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      boards: Array<{ id: string; previewItems?: Array<{ fill: string }> }>;
    };
    const listedBoard = listJson.boards.find((b) => b.id === boardId);
    expect(listedBoard?.previewItems && listedBoard.previewItems.length > 0).toBe(true);

    // Switch background surface to kraft
    const bgRes = await fetch(`${baseUrl}/api/boards/${boardId}`, {
      method: 'PATCH',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ backgroundStyle: 'kraft' }),
    });
    expect(bgRes.status).toBe(200);
    expect(((await bgRes.json()) as { backgroundStyle: string }).backgroundStyle).toBe('kraft');

    // Create a custom stamp item
    const stampRes = await fetch(`${baseUrl}/api/boards/${boardId}/items`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'stamp-q1',
        type: 'stamp',
        x: 120,
        y: 80,
        width: 126,
        height: 40,
        rotation: -4,
        zIndex: 'zz',
        props: {
          kind: 'date',
          text: 'JAN 2027',
          inkColor: '#9E5861',
          shape: 'pill',
          seed: 42,
        },
      }),
    });
    expect(stampRes.status).toBe(201);

    // Upload an asset on owner's board so we can verify disk cleanup on account deletion
    const form = new FormData();
    form.append('file', new Blob([PNG_1X1], { type: 'image/png' }), 'cleanup.png');
    const upRes = await fetch(`${baseUrl}/api/boards/${boardId}/assets`, {
      method: 'POST',
      headers: { Cookie: ownerCookie },
      body: form,
    });
    expect(upRes.status).toBe(201);
    const uploadsDir = path.join(tmpDir, 'uploads');
    expect(fs.readdirSync(uploadsDir).length).toBeGreaterThan(0);

    // Create a VIEWER shareable link
    const linkRes = await fetch(`${baseUrl}/api/boards/${boardId}/invites`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'link', role: 'viewer' }),
    });
    expect(linkRes.status).toBe(201);
    const linkJson = (await linkRes.json()) as {
      invitePath: string;
      invite: { role: string };
    };
    expect(linkJson.invite.role).toBe('viewer');
    const token = new URL(`http://x${linkJson.invitePath}`).searchParams.get('invite')!;

    // Viewer accepts link -> gets read-only access
    const accRes = await fetch(`${baseUrl}/api/invites/accept`, {
      method: 'POST',
      headers: { Cookie: viewerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    expect(accRes.status).toBe(200);

    // Viewer CAN read & export JSON
    expect((await fetch(`${baseUrl}/api/boards/${boardId}`, { headers: { Cookie: viewerCookie } })).status).toBe(200);
    const exportJsonRes = await fetch(`${baseUrl}/api/boards/${boardId}/export-json`, {
      headers: { Cookie: viewerCookie },
    });
    expect(exportJsonRes.status).toBe(200);
    expect(exportJsonRes.headers.get('content-disposition')).toContain('attachment');

    // Viewer CANNOT mutate over REST (403)
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}`, {
          method: 'PATCH',
          headers: { Cookie: viewerCookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Nope' }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/items`, {
          method: 'POST',
          headers: { Cookie: viewerCookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'text',
            x: 10,
            y: 10,
            width: 100,
            height: 40,
            rotation: 0,
            zIndex: 'zzz',
            props: { text: 'No', font: 'sans', fontSize: 16, color: '#2E2A26', weight: 'normal', align: 'left' },
          }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/items/stamp-q1`, {
          method: 'PATCH',
          headers: { Cookie: viewerCookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ x: 300 }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/items/stamp-q1`, {
          method: 'DELETE',
          headers: { Cookie: viewerCookie },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/clear-samples`, {
          method: 'POST',
          headers: { Cookie: viewerCookie },
        })
      ).status,
    ).toBe(403);
    const vForm = new FormData();
    vForm.append('file', new Blob([PNG_1X1], { type: 'image/png' }), 'blocked.png');
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/assets`, {
          method: 'POST',
          headers: { Cookie: viewerCookie },
          body: vForm,
        })
      ).status,
    ).toBe(403);

    // Viewer WS reports myRole='viewer', rejects writes with FORBIDDEN, and updates live on role_changed
    const viewerWs = new WebSocket(`${wsUrl}/ws?boardId=${boardId}`, {
      headers: { Cookie: viewerCookie },
    });
    const hello = await waitForMessage(viewerWs, (m) => m.type === 'hello');
    expect(hello.myRole).toBe('viewer');

    const wsForbidden = waitForMessage(viewerWs, (m) => m.type === 'error' && m.reqId === 'vw-1');
    viewerWs.send(
      JSON.stringify({
        type: 'op_update',
        reqId: 'vw-1',
        itemId: 'stamp-q1',
        patch: { x: 400 },
      }),
    );
    expect((await wsForbidden).code).toBe('FORBIDDEN');

    // Owner promotes viewer -> editor; viewer receives live role_changed and can now edit
    const roleChangedP = waitForMessage(viewerWs, (m) => m.type === 'role_changed');
    const promoteRes = await fetch(
      `${baseUrl}/api/boards/${boardId}/members/${viewerData.user.id}`,
      {
        method: 'PATCH',
        headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'editor' }),
      },
    );
    expect(promoteRes.status).toBe(200);
    expect((await roleChangedP).role).toBe('editor');

    const editorUpdateAck = waitForMessage(viewerWs, (m) => m.type === 'item_updated' && m.reqId === 'vw-2');
    viewerWs.send(
      JSON.stringify({
        type: 'op_update',
        reqId: 'vw-2',
        itemId: 'stamp-q1',
        patch: { x: 410 },
      }),
    );
    expect(((await editorUpdateAck).item as { x: number }).x).toBe(410);
    viewerWs.close();

    // Account profile update, change-password revokes other sessions, delete removes disk uploads
    const secondLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'owner27@example.com', password: 'password123' }),
    });
    expect(secondLogin.status).toBe(200);
    const secondOwnerCookie = extractCookie(secondLogin.headers.get('set-cookie') ?? undefined);

    const patchMe = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'PATCH',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Naman 2027', avatarColor: '#6A5488' }),
    });
    expect(patchMe.status).toBe(200);
    const patchMeJson = (await patchMe.json()) as { user: { displayName: string; avatarColor: string } };
    expect(patchMeJson.user.displayName).toBe('Naman 2027');
    expect(patchMeJson.user.avatarColor).toBe('#6A5488');

    const chPwd = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'password123', newPassword: 'newpassword456' }),
    });
    expect(chPwd.status).toBe(200);
    // Second session revoked, current session stays signed in
    expect(((await (await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: secondOwnerCookie } })).json()) as { user: unknown }).user).toBeNull();
    expect(((await (await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: ownerCookie } })).json()) as { user: { displayName: string } }).user.displayName).toBe('Naman 2027');

    // Wrong password rejected on account delete
    const badDel = await fetch(`${baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrongpassword' }),
    });
    expect(badDel.status).toBe(401);

    // Correct password deletes account, boards, and uploaded files from disk
    const okDel = await fetch(`${baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'newpassword456' }),
    });
    expect(okDel.status).toBe(200);
    expect(fs.readdirSync(uploadsDir).length).toBe(0);
    expect((await fetch(`${baseUrl}/api/boards/${boardId}`, { headers: { Cookie: viewerCookie } })).status).toBe(404);
  });

  it('migrates legacy SQLite tables missing viewer/stamp CHECK constraints without losing data', () => {
    const migDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-mig-'));
    try {
      const dbPath = path.join(migDir, 'visionboard.sqlite');
      const migUploads = path.join(migDir, 'uploads');
      const raw = new Database(dbPath);
      raw.exec(`
        CREATE TABLE users (
          id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL,
          avatar_color TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL
        );
        CREATE TABLE boards (
          id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, title TEXT NOT NULL,
          background_style TEXT NOT NULL DEFAULT 'dotted', last_seq INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
        );
        CREATE TABLE board_members (
          board_id TEXT NOT NULL, user_id TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('owner','editor')),
          invited_by TEXT, created_at INTEGER NOT NULL, PRIMARY KEY (board_id, user_id)
        );
        CREATE TABLE board_items (
          id TEXT PRIMARY KEY, board_id TEXT NOT NULL,
          type TEXT NOT NULL CHECK(type IN ('image','note','text','doodle','title_cutout')),
          x REAL NOT NULL, y REAL NOT NULL, width REAL NOT NULL, height REAL NOT NULL,
          rotation REAL NOT NULL DEFAULT 0, z_index TEXT NOT NULL, props_json TEXT NOT NULL,
          version INTEGER NOT NULL DEFAULT 1, is_sample INTEGER NOT NULL DEFAULT 0,
          updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
        );
        INSERT INTO users VALUES ('u1', 'a@b.c', 'A', '#9E5861', 'h', 1);
        INSERT INTO users VALUES ('u2', 'b@b.c', 'B', '#6A5488', 'h', 1);
        INSERT INTO boards VALUES ('b1', 'u1', 'Saved', 'dotted', 1, 1, 1);
        INSERT INTO board_members VALUES ('b1', 'u1', 'owner', NULL, 1);
        INSERT INTO board_items VALUES ('i1', 'b1', 'note', 0, 0, 100, 100, 0, 'a', '{}', 1, 0, 'u1', 1, NULL);
      `);
      raw.close();

      // Reopen via app's migration helper
      const { sqlite } = initDatabase(dbPath, migUploads);
      const saved = sqlite.prepare('SELECT id, type FROM board_items WHERE id = ?').get('i1') as { id: string; type: string };
      expect(saved.id).toBe('i1');
      // Inserting viewer & stamp now succeeds
      sqlite.prepare('INSERT INTO board_members VALUES (?, ?, ?, ?, ?)').run('b1', 'u2', 'viewer', 'u1', 2);
      sqlite
        .prepare('INSERT INTO board_items VALUES (?, ?, ?, 0, 0, 100, 40, 0, ?, ?, 1, 0, ?, 2, NULL)')
        .run('i2', 'b1', 'stamp', 'b', '{"kind":"date","text":"2027","inkColor":"#9E5861","shape":"pill","seed":1}', 'u1');
      sqlite.close();
    } finally {
      fs.rmSync(migDir, { recursive: true, force: true });
    }
  });

  it('converts guest data:image/* claimItems (>2048 chars) into real private assets on signup and formats Zod errors cleanly', async () => {
    const bigPng = buildLargeValidPng(2400);
    const dataUrl = `data:image/png;base64,${bigPng.toString('base64')}`;
    expect(dataUrl.length).toBeGreaterThan(2048);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'guestclaim@example.com',
        password: 'password123',
        displayName: 'Guest Claim',
        claimTitle: 'My Sample Board',
        claimItems: [
          {
            type: 'image',
            x: 40,
            y: 40,
            width: 240,
            height: 240,
            rotation: -2,
            zIndex: 'a0',
            props: {
              src: dataUrl,
              frameStyle: 'polaroid',
              caption: 'Uploaded in sample mode',
              captionFont: 'hand',
              tape: 'top',
              tapeColor: 'butter',
              alt: 'Guest photo',
              naturalWidth: 1,
              naturalHeight: 1,
            },
          },
        ],
      }),
    });
    expect(regRes.status).toBe(201);
    const cookie = extractCookie(regRes.headers.get('set-cookie') ?? undefined);
    const regJson = (await regRes.json()) as { initialBoardId: string };

    const boardRes = await fetch(`${baseUrl}/api/boards/${regJson.initialBoardId}`, {
      headers: { Cookie: cookie },
    });
    expect(boardRes.status).toBe(200);
    const boardJson = (await boardRes.json()) as {
      items: Array<{ type: string; props: { src: string; assetId?: string } }>;
    };
    expect(boardJson.items.length).toBe(1);
    expect(boardJson.items[0].props.src.startsWith('/api/assets/')).toBe(true);
    expect(boardJson.items[0].props.assetId).toBeTruthy();

    const assetRes = await fetch(`${baseUrl}${boardJson.items[0].props.src}`, {
      headers: { Cookie: cookie },
    });
    expect(assetRes.status).toBe(200);
    expect((await assetRes.arrayBuffer()).byteLength).toBe(bigPng.byteLength);

    // Non-data oversized src returns a clean 400 VALIDATION_ERROR instead of a raw ZodError array
    const badRes = await fetch(`${baseUrl}/api/boards/${regJson.initialBoardId}/items`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'image',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        rotation: 0,
        zIndex: 'z0',
        props: {
          src: `https://example.com/${'a'.repeat(2500)}.png`,
          frameStyle: 'print',
          caption: '',
          captionFont: 'hand',
          tape: 'none',
          tapeColor: 'cream',
          alt: 'Too long URL',
          naturalWidth: 100,
          naturalHeight: 100,
        },
      }),
    });
    expect(badRes.status).toBe(400);
    const badJson = (await badRes.json()) as { code: string; message: string };
    expect(badJson.code).toBe('VALIDATION_ERROR');
    expect(badJson.message.startsWith('[')).toBe(false);
  });

  it('supports short shareable join codes (editor & viewer), case-insensitive lookup, namespace isolation, and revoke', async () => {
    const ownerRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'codeowner@example.com',
        password: 'password123',
        displayName: 'Code Owner',
      }),
    });
    expect(ownerRes.status).toBe(201);
    const ownerCookie = extractCookie(ownerRes.headers.get('set-cookie') ?? undefined);
    const { initialBoardId: boardId } = (await ownerRes.json()) as { initialBoardId: string };

    const guestRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'codeguest@example.com',
        password: 'password123',
        displayName: 'Code Guest',
      }),
    });
    expect(guestRes.status).toBe(201);
    const guestCookie = extractCookie(guestRes.headers.get('set-cookie') ?? undefined);

    // Generate a view-only join code
    const genRes = await fetch(`${baseUrl}/api/boards/${boardId}/invites`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'code', role: 'viewer' }),
    });
    expect(genRes.status).toBe(201);
    const genJson = (await genRes.json()) as {
      status: string;
      code: string;
      invite: { id: string; role: string; joinCode: string };
    };
    expect(genJson.status).toBe('code');
    expect(genJson.code).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    expect(genJson.invite.role).toBe('viewer');

    // Owner sees joinCode in pendingInvites list
    const membersRes = await fetch(`${baseUrl}/api/boards/${boardId}/members`, {
      headers: { Cookie: ownerCookie },
    });
    const membersJson = (await membersRes.json()) as {
      pendingInvites: Array<{ id: string; joinCode?: string }>;
    };
    expect(membersJson.pendingInvites.find((i) => i.id === genJson.invite.id)?.joinCode).toBe(
      genJson.code,
    );

    // Code cannot be redeemed through the link accept endpoint (namespace isolation)
    const crossRes = await fetch(`${baseUrl}/api/invites/accept`, {
      method: 'POST',
      headers: { Cookie: guestCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: genJson.code.replace('-', '') }),
    });
    expect(crossRes.status).toBe(404);

    // Redeem with lowercase + space formatting
    const messyCode = `${genJson.code.slice(0, 4).toLowerCase()} ${genJson.code.slice(5).toLowerCase()}`;
    const joinRes = await fetch(`${baseUrl}/api/invites/join-code`, {
      method: 'POST',
      headers: { Cookie: guestCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: messyCode }),
    });
    expect(joinRes.status).toBe(200);
    expect(((await joinRes.json()) as { boardId: string }).boardId).toBe(boardId);

    // Joined user has viewer (read-only) access
    expect((await fetch(`${baseUrl}/api/boards/${boardId}`, { headers: { Cookie: guestCookie } })).status).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}`, {
          method: 'PATCH',
          headers: { Cookie: guestCookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Blocked' }),
        })
      ).status,
    ).toBe(403);

    // Revoking code immediately prevents future joins
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/invites/${genJson.invite.id}`, {
          method: 'DELETE',
          headers: { Cookie: ownerCookie },
        })
      ).status,
    ).toBe(200);
    const afterRevoke = await fetch(`${baseUrl}/api/invites/join-code`, {
      method: 'POST',
      headers: { Cookie: guestCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: genJson.code }),
    });
    expect(afterRevoke.status).toBe(404);
  });
});
