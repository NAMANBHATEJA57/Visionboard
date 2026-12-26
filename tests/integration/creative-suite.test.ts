import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type AppInstance } from '../../server/app.js';
import { MAX_AUTO_VERSIONS, MAX_TOTAL_VERSIONS } from '../../server/services/versionService.js';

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

describe('Creative suite: metadata, version history, and starter layouts', () => {
  let instance: AppInstance;
  let baseUrl: string;
  let wsUrl: string;
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-creative-'));
    instance = await buildApp({ dataDir: tmpDir, port: 0, isProd: false });
    const addr = await instance.app.listen({ port: 0, host: '127.0.0.1' });
    baseUrl = addr;
    wsUrl = addr.replace(/^http/, 'ws');
  });

  afterAll(async () => {
    await instance.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('persists layer meta, keeps lean gzipped version history with safe restore + WS sync, applies starter layouts, and blocks viewers', async () => {
    const ownerRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'csowner@example.com',
        password: 'password123',
        displayName: 'CS Owner',
      }),
    });
    expect(ownerRes.status).toBe(201);
    const ownerCookie = extractCookie(ownerRes.headers.get('set-cookie') ?? undefined);
    const { initialBoardId: boardId } = (await ownerRes.json()) as { initialBoardId: string };

    const viewerRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'csviewer@example.com',
        password: 'password123',
        displayName: 'CS Viewer',
      }),
    });
    expect(viewerRes.status).toBe(201);
    const viewerCookie = extractCookie(viewerRes.headers.get('set-cookie') ?? undefined);

    // Join viewer via code
    const codeRes = await fetch(`${baseUrl}/api/boards/${boardId}/invites`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'code', role: 'viewer' }),
    });
    const { code } = (await codeRes.json()) as { code: string };
    await fetch(`${baseUrl}/api/invites/join-code`, {
      method: 'POST',
      headers: { Cookie: viewerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });

    // Create item with name, tags, hidden, locked metadata
    const createItemRes = await fetch(`${baseUrl}/api/boards/${boardId}/items`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'meta-note-1',
        type: 'note',
        x: 50,
        y: 60,
        width: 220,
        height: 150,
        rotation: 0,
        zIndex: 'zz',
        props: {
          text: 'Finish ceramic mugs',
          color: 'sage',
          tearSeed: 7,
          tearStyle: 'soft',
          tape: 'none',
          tapeColor: 'cream',
          font: 'hand',
          fontSize: 24,
          align: 'left',
          name: 'Studio Goal',
          tags: ['craft', '2027'],
          hidden: false,
          locked: true,
        },
      }),
    });
    expect(createItemRes.status).toBe(201);
    const createdItem = ((await createItemRes.json()) as { item: { props: { name: string; tags: string[]; locked: boolean } } }).item;
    expect(createdItem.props.name).toBe('Studio Goal');
    expect(createdItem.props.tags).toEqual(['craft', '2027']);
    expect(createdItem.props.locked).toBe(true);

    // Manual snapshot v1 saved gzipped
    const v1Res = await fetch(`${baseUrl}/api/boards/${boardId}/versions`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Initial state', reason: 'manual' }),
    });
    expect(v1Res.status).toBe(201);
    const v1Json = (await v1Res.json()) as { created: boolean; version: { id: string; byteSize: number } };
    expect(v1Json.created).toBe(true);
    expect(v1Json.version.byteSize).toBeGreaterThan(0);

    // Auto snapshot throttled & deduplicated (returns created: false)
    const dupAutoRes = await fetch(`${baseUrl}/api/boards/${boardId}/versions`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'auto' }),
    });
    expect(dupAutoRes.status).toBe(200);
    expect(((await dupAutoRes.json()) as { created: boolean }).created).toBe(false);

    // Viewer can READ versions & preview diff, but CANNOT snapshot/restore/delete/apply-template (403)
    expect((await fetch(`${baseUrl}/api/boards/${boardId}/versions`, { headers: { Cookie: viewerCookie } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/boards/${boardId}/versions/${v1Json.version.id}`, { headers: { Cookie: viewerCookie } })).status).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/versions`, {
          method: 'POST',
          headers: { Cookie: viewerCookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ label: 'Denied' }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/versions/${v1Json.version.id}/restore`, {
          method: 'POST',
          headers: { Cookie: viewerCookie },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/apply-template`, {
          method: 'POST',
          headers: { Cookie: viewerCookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ templateId: 'quarterly-grid' }),
        })
      ).status,
    ).toBe(403);

    // Connect viewer WS to verify live board_restored event
    const viewerWs = new WebSocket(`${wsUrl}/ws?boardId=${boardId}`, {
      headers: { Cookie: viewerCookie },
    });
    await waitForMessage(viewerWs, (m) => m.type === 'hello');

    // Modify item after v1 so pre_template safety snapshot has distinct content (not deduplicated)
    await fetch(`${baseUrl}/api/boards/${boardId}/items/meta-note-1`, {
      method: 'PATCH',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ x: 180 }),
    });

    // Apply starter layout to current board -> saves pre_template snapshot + broadcasts board_restored
    const viewerGotTemplate = waitForMessage(viewerWs, (m) => m.type === 'board_restored' && m.reason === 'template');
    const tplRes = await fetch(`${baseUrl}/api/boards/${boardId}/apply-template`, {
      method: 'POST',
      headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ templateId: 'quarterly-grid' }),
    });
    expect(tplRes.status).toBe(200);
    const tplBroadcast = await viewerGotTemplate;
    expect((tplBroadcast.items as Array<{ type: string }>).some((i) => i.type === 'stamp')).toBe(true);

    // Inspect diff before restoring v1
    const diffRes = await fetch(`${baseUrl}/api/boards/${boardId}/versions/${v1Json.version.id}`, {
      headers: { Cookie: ownerCookie },
    });
    const diffJson = (await diffRes.json()) as { diff: { added: number; removed: number } };
    expect(diffJson.diff.added).toBeGreaterThan(0);
    expect(diffJson.diff.removed).toBeGreaterThan(0);

    // Restore v1 -> creates pre_restore + restore entries AND broadcasts board_restored
    const viewerGotRestore = waitForMessage(viewerWs, (m) => m.type === 'board_restored' && m.reason === 'restore');
    const restoreRes = await fetch(
      `${baseUrl}/api/boards/${boardId}/versions/${v1Json.version.id}/restore`,
      { method: 'POST', headers: { Cookie: ownerCookie } },
    );
    expect(restoreRes.status).toBe(200);
    const restoreJson = (await restoreRes.json()) as {
      items: Array<{ id: string }>;
      versions: Array<{ reason: string }>;
    };
    await viewerGotRestore;
    expect(restoreJson.items.some((i) => i.id === 'meta-note-1')).toBe(true);
    expect(restoreJson.versions.some((v) => v.reason === 'pre_restore')).toBe(true);
    expect(restoreJson.versions.some((v) => v.reason === 'restore')).toBe(true);
    expect(restoreJson.versions.some((v) => v.reason === 'pre_template')).toBe(true);

    // Delete a snapshot works cleanly
    const targetDel = (await (await fetch(`${baseUrl}/api/boards/${boardId}/versions`, { headers: { Cookie: ownerCookie } })).json()) as {
      versions: Array<{ id: string }>;
    };
    const countBefore = targetDel.versions.length;
    expect(
      (
        await fetch(`${baseUrl}/api/boards/${boardId}/versions/${targetDel.versions[0].id}`, {
          method: 'DELETE',
          headers: { Cookie: ownerCookie },
        })
      ).status,
    ).toBe(200);
    const afterDel = (await (await fetch(`${baseUrl}/api/boards/${boardId}/versions`, { headers: { Cookie: ownerCookie } })).json()) as {
      versions: Array<{ id: string }>;
    };
    expect(afterDel.versions.length).toBe(countBefore - 1);

    // Verify lean cap holds when saving > MAX_TOTAL_VERSIONS manual snapshots
    for (let i = 0; i < MAX_TOTAL_VERSIONS + 3; i++) {
      await fetch(`${baseUrl}/api/boards/${boardId}/versions`, {
        method: 'POST',
        headers: { Cookie: ownerCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: `Snap ${i}`, reason: 'manual' }),
      });
    }
    const capped = (await (await fetch(`${baseUrl}/api/boards/${boardId}/versions`, { headers: { Cookie: ownerCookie } })).json()) as {
      versions: Array<{ id: string; reason: string }>;
    };
    expect(capped.versions.length).toBeLessThanOrEqual(MAX_TOTAL_VERSIONS);
    expect(capped.versions.filter((v) => v.reason === 'auto').length).toBeLessThanOrEqual(MAX_AUTO_VERSIONS);

    viewerWs.close();
  });
});
