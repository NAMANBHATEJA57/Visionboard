import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type AppInstance } from '../../server/app.js';

const PNG_1X1 = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

function extractCookie(setCookie: string | string[] | undefined): string {
  if (!setCookie) return '';
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return first.split(';')[0];
}

function waitForMessage(ws: WebSocket, predicate: (msg: Record<string, unknown>) => boolean, timeoutMs = 4000) {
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

describe('Auth, privacy isolation, uploads, invites, and live collaboration', () => {
  let instance: AppInstance;
  let baseUrl: string;
  let wsUrl: string;
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-test-'));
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

  it('enforces auth, blocks cross-user board/asset/WS access, supports live sync, and kicks on revoke', async () => {
    // 1. Unauthenticated access rejected
    const unauth = await fetch(`${baseUrl}/api/boards`);
    expect(unauth.status).toBe(401);

    // 2. Register Alice & Bob
    const aliceReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'alice@example.com',
        password: 'password123',
        displayName: 'Alice',
      }),
    });
    expect(aliceReg.status).toBe(201);
    const aliceCookie = extractCookie(aliceReg.headers.get('set-cookie') ?? undefined);
    const aliceData = (await aliceReg.json()) as { initialBoardId: string; user: { id: string } };
    const aliceBoardId = aliceData.initialBoardId;

    const bobReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'bob@example.com',
        password: 'password123',
        displayName: 'Bob',
      }),
    });
    expect(bobReg.status).toBe(201);
    const bobCookie = extractCookie(bobReg.headers.get('set-cookie') ?? undefined);
    const bobData = (await bobReg.json()) as { user: { id: string } };

    // 3. Alice uploads a valid PNG and a disguised SVG
    const goodForm = new FormData();
    goodForm.append('file', new Blob([PNG_1X1], { type: 'image/png' }), 'test.png');
    const uploadOk = await fetch(`${baseUrl}/api/boards/${aliceBoardId}/assets`, {
      method: 'POST',
      headers: { Cookie: aliceCookie },
      body: goodForm,
    });
    expect(uploadOk.status).toBe(201);
    const uploadedAsset = (await uploadOk.json()) as { id: string; url: string };

    const badForm = new FormData();
    badForm.append(
      'file',
      new Blob(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], { type: 'image/jpeg' }),
      'fake.jpg',
    );
    const uploadBad = await fetch(`${baseUrl}/api/boards/${aliceBoardId}/assets`, {
      method: 'POST',
      headers: { Cookie: aliceCookie },
      body: badForm,
    });
    expect(uploadBad.status).toBe(415);

    // 4. Bob CANNOT read, edit, delete, fetch asset, or WS-join Alice's private board
    expect((await fetch(`${baseUrl}/api/boards/${aliceBoardId}`, { headers: { Cookie: bobCookie } })).status).toBe(404);
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${aliceBoardId}`, {
          method: 'PATCH',
          headers: { Cookie: bobCookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Hacked' }),
        })
      ).status,
    ).toBe(404);
    expect((await fetch(`${baseUrl}${uploadedAsset.url}`, { headers: { Cookie: bobCookie } })).status).toBe(404);
    expect((await fetch(`${baseUrl}${uploadedAsset.url}`, { headers: { Cookie: aliceCookie } })).status).toBe(200);

    await new Promise<void>((resolve) => {
      const deniedWs = new WebSocket(`${wsUrl}/ws?boardId=${aliceBoardId}`, {
        headers: { Cookie: bobCookie },
      });
      deniedWs.on('unexpected-response', (_req, res) => {
        expect(res.statusCode).toBe(404);
        resolve();
      });
      deniedWs.on('error', () => resolve());
    });

    // 5. Alice invites Bob by email
    const inviteRes = await fetch(`${baseUrl}/api/boards/${aliceBoardId}/invites`, {
      method: 'POST',
      headers: { Cookie: aliceCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bob@example.com' }),
    });
    expect(inviteRes.status).toBe(201);
    const inviteJson = (await inviteRes.json()) as { status: string };
    expect(inviteJson.status).toBe('added');

    // Bob can now view the board and its private image
    expect((await fetch(`${baseUrl}/api/boards/${aliceBoardId}`, { headers: { Cookie: bobCookie } })).status).toBe(200);
    expect((await fetch(`${baseUrl}${uploadedAsset.url}`, { headers: { Cookie: bobCookie } })).status).toBe(200);

    // 6. Both connect over WebSockets and sync live changes + cursors
    const aliceWs = new WebSocket(`${wsUrl}/ws?boardId=${aliceBoardId}`, {
      headers: { Cookie: aliceCookie },
    });
    const aliceHelloP = waitForMessage(aliceWs, (m) => m.type === 'hello');
    await aliceHelloP;

    const bobWs = new WebSocket(`${wsUrl}/ws?boardId=${aliceBoardId}`, {
      headers: { Cookie: bobCookie },
    });
    await waitForMessage(bobWs, (m) => m.type === 'hello');

    // Alice creates a note live; Bob receives it immediately
    const bobGotCreate = waitForMessage(bobWs, (m) => m.type === 'item_created');
    aliceWs.send(
      JSON.stringify({
        type: 'op_create',
        reqId: 'req-1',
        item: {
          id: 'note-live-1',
          type: 'note',
          x: 100,
          y: 120,
          width: 200,
          height: 150,
          rotation: 2,
          zIndex: 'zz',
          props: {
            text: 'Hello Bob!',
            color: 'butter',
            tearSeed: 55,
            tearStyle: 'soft',
            tape: 'top',
            tapeColor: 'sage',
            font: 'hand',
            fontSize: 24,
            align: 'left',
          },
        },
      }),
    );
    const createdMsg = await bobGotCreate;
    expect((createdMsg.item as { id: string }).id).toBe('note-live-1');

    // Bob moves cursor; Alice receives cursor coordinate broadcast
    const aliceGotCursor = waitForMessage(aliceWs, (m) => m.type === 'cursor');
    bobWs.send(JSON.stringify({ type: 'cursor', x: 320, y: 240 }));
    const cursorMsg = await aliceGotCursor;
    expect(cursorMsg.x).toBe(320);
    expect(cursorMsg.displayName).toBe('Bob');

    // Bob updates note; Alice receives live update
    const aliceGotUpdate = waitForMessage(aliceWs, (m) => m.type === 'item_updated');
    bobWs.send(
      JSON.stringify({
        type: 'op_update',
        reqId: 'req-2',
        itemId: 'note-live-1',
        patch: { x: 250, props: { text: 'Updated by Bob' } },
      }),
    );
    const updMsg = await aliceGotUpdate;
    expect((updMsg.item as { x: number; props: { text: string } }).x).toBe(250);
    expect((updMsg.item as { x: number; props: { text: string } }).props.text).toBe('Updated by Bob');

    // 7. Alice revokes Bob's access -> Bob's live WS is immediately kicked!
    const bobGotRevoked = waitForMessage(bobWs, (m) => m.type === 'revoked');
    const revokeRes = await fetch(
      `${baseUrl}/api/boards/${aliceBoardId}/members/${bobData.user.id}`,
      { method: 'DELETE', headers: { Cookie: aliceCookie } },
    );
    expect(revokeRes.status).toBe(200);
    await bobGotRevoked;

    // Bob is immediately locked out of board and asset APIs
    expect((await fetch(`${baseUrl}/api/boards/${aliceBoardId}`, { headers: { Cookie: bobCookie } })).status).toBe(404);
    expect((await fetch(`${baseUrl}${uploadedAsset.url}`, { headers: { Cookie: bobCookie } })).status).toBe(404);

    // 8. Link preview blocks SSRF targets & explains invalid URLs
    const ssrfRes = await fetch(`${baseUrl}/api/link-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'http://127.0.0.1:9999/secret.png' }),
    });
    expect(ssrfRes.status).toBe(422);
    const ssrfJson = (await ssrfRes.json()) as { code: string };
    expect(ssrfJson.code).toBe('BLOCKED_HOST');

    // 9. Pending invite binds strictly to invited email
    const pendingInviteRes = await fetch(`${baseUrl}/api/boards/${aliceBoardId}/invites`, {
      method: 'POST',
      headers: { Cookie: aliceCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'carol@example.com' }),
    });
    expect(pendingInviteRes.status).toBe(201);
    const pendingJson = (await pendingInviteRes.json()) as { invitePath: string };
    const token = new URL(`http://x${pendingJson.invitePath}`).searchParams.get('invite')!;

    // Bob cannot redeem Carol's invite token!
    const mismatchRes = await fetch(`${baseUrl}/api/invites/accept`, {
      method: 'POST',
      headers: { Cookie: bobCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    expect(mismatchRes.status).toBe(403);

    // Carol registers -> automatically gains access!
    const carolReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'carol@example.com',
        password: 'password123',
        displayName: 'Carol',
      }),
    });
    expect(carolReg.status).toBe(201);
    const carolCookie = extractCookie(carolReg.headers.get('set-cookie') ?? undefined);
    expect((await fetch(`${baseUrl}/api/boards/${aliceBoardId}`, { headers: { Cookie: carolCookie } })).status).toBe(200);

    aliceWs.close();
    bobWs.close();

    // 10. Open shareable invite link lets a signed-in user join until revoked
    const linkRes = await fetch(`${baseUrl}/api/boards/${aliceBoardId}/invites`, {
      method: 'POST',
      headers: { Cookie: aliceCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'link' }),
    });
    expect(linkRes.status).toBe(201);
    const linkJson = (await linkRes.json()) as {
      status: string;
      invite: { id: string };
      invitePath: string;
    };
    expect(linkJson.status).toBe('link');
    const openToken = new URL(`http://x${linkJson.invitePath}`).searchParams.get('invite')!;

    // Bob (previously removed) can rejoin using the valid secret link
    const acceptOpen = await fetch(`${baseUrl}/api/invites/accept`, {
      method: 'POST',
      headers: { Cookie: bobCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: openToken }),
    });
    expect(acceptOpen.status).toBe(200);
    expect((await fetch(`${baseUrl}/api/boards/${aliceBoardId}`, { headers: { Cookie: bobCookie } })).status).toBe(200);

    // Revoking the link immediately invalidates it
    const revokeLink = await fetch(
      `${baseUrl}/api/boards/${aliceBoardId}/invites/${linkJson.invite.id}`,
      { method: 'DELETE', headers: { Cookie: aliceCookie } },
    );
    expect(revokeLink.status).toBe(200);
    const retryAccept = await fetch(`${baseUrl}/api/invites/accept`, {
      method: 'POST',
      headers: { Cookie: bobCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: openToken }),
    });
    expect(retryAccept.status).toBe(404);

    // 11. Duplicating a board clones private uploaded assets independently
    await fetch(`${baseUrl}/api/boards/${aliceBoardId}/items`, {
      method: 'POST',
      headers: { Cookie: aliceCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'image',
        x: 50,
        y: 50,
        width: 200,
        height: 200,
        rotation: 0,
        zIndex: 'zzz',
        props: {
          src: uploadedAsset.url,
          assetId: uploadedAsset.id,
          frameStyle: 'print',
          caption: '',
          captionFont: 'hand',
          tape: 'none',
          tapeColor: 'cream',
          alt: 'Uploaded test PNG',
          naturalWidth: 1,
          naturalHeight: 1,
        },
      }),
    });

    const dupRes = await fetch(`${baseUrl}/api/boards/${aliceBoardId}/duplicate`, {
      method: 'POST',
      headers: { Cookie: bobCookie },
    });
    expect(dupRes.status).toBe(201);
    const dupJson = (await dupRes.json()) as {
      board: { id: string };
      items: Array<{ type: string; props: { assetId?: string; src?: string } }>;
    };
    const clonedImg = dupJson.items.find((i) => i.type === 'image' && i.props.assetId);
    expect(clonedImg?.props.assetId).toBeTruthy();
    expect(clonedImg?.props.assetId).not.toBe(uploadedAsset.id);

    // Deleting Alice's original board must NOT break Bob's duplicated copy's image
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${aliceBoardId}`, {
          method: 'DELETE',
          headers: { Cookie: aliceCookie },
        })
      ).status,
    ).toBe(200);
    const clonedAssetRes = await fetch(`${baseUrl}${clonedImg!.props.src}`, {
      headers: { Cookie: bobCookie },
    });
    expect(clonedAssetRes.status).toBe(200);
    expect((await clonedAssetRes.arrayBuffer()).byteLength).toBe(PNG_1X1.byteLength);
  });
});
