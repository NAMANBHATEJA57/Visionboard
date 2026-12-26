import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { AppDatabase } from '../db/index.js';
import { boardItems, boardVersions, boards, users } from '../db/schema.js';
import { computeBoardDiff } from '../../shared/itemMeta.js';
import { BOARD_TEMPLATES, buildTemplateItems } from '../../shared/templates.js';
import {
  boardBackgroundSchema,
  type BoardBackground,
  type BoardItem,
  type BoardPreviewRect,
  type BoardTemplateId,
  type BoardVersionDetail,
  type BoardVersionReason,
  type BoardVersionSummary,
  type ItemType,
} from '../../shared/types.js';
import { sortByZIndex } from '../../shared/zIndex.js';
import { getActiveBoardItems } from './boardService.js';

export const MAX_TOTAL_VERSIONS = 15;
export const MAX_AUTO_VERSIONS = 5;
export const AUTO_SNAPSHOT_INTERVAL_MS = 15 * 60 * 1000;

const NOTE_PREVIEW_HEX: Record<string, string> = {
  blush: '#F1D2D3',
  lavender: '#E1D7EE',
  butter: '#F8EBB8',
  sage: '#D3E1D3',
  cream: '#F7F1E5',
  mist: '#DAE5EC',
};

function parseBg(raw: string): BoardBackground {
  const res = boardBackgroundSchema.safeParse(raw);
  return res.success ? res.data : 'dotted';
}

function computeContentHash(title: string, backgroundStyle: string, items: BoardItem[]): string {
  const canonical = items
    .filter((i) => !i.deletedAt)
    .map((i) => ({
      id: i.id,
      type: i.type,
      x: Math.round(i.x),
      y: Math.round(i.y),
      width: Math.round(i.width),
      height: Math.round(i.height),
      rotation: Number(i.rotation.toFixed(1)),
      zIndex: i.zIndex,
      props: i.props,
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ title, backgroundStyle, items: canonical }))
    .digest('hex');
}

function buildPreviewRects(items: BoardItem[]): BoardPreviewRect[] {
  return sortByZIndex(items.filter((i) => !i.deletedAt && !i.props.hidden))
    .slice(0, 24)
    .map((item) => {
      let fill = '#E7DFD3';
      if (item.type === 'note') fill = NOTE_PREVIEW_HEX[item.props.color] ?? '#F8EBB8';
      else if (item.type === 'image') fill = '#D4C7BA';
      else if (item.type === 'title_cutout') fill = '#2E2A26';
      else if (item.type === 'stamp') fill = item.props.inkColor || '#9E5861';
      else if (item.type === 'doodle') fill = item.props.strokeColor || '#6A5488';
      else if (item.type === 'text') fill = '#625951';
      return {
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        rotation: item.rotation,
        type: item.type as ItemType,
        fill,
      };
    });
}

function decompressItems(buf: Buffer | Uint8Array): BoardItem[] {
  try {
    const raw = zlib.gunzipSync(Buffer.isBuffer(buf) ? buf : Buffer.from(buf)).toString('utf8');
    const parsed = JSON.parse(raw) as BoardItem[];
    return Array.isArray(parsed) ? sortByZIndex(parsed) : [];
  } catch {
    return [];
  }
}

function pruneVersions(db: AppDatabase, boardId: string): void {
  const allRows = db
    .select({
      id: boardVersions.id,
      reason: boardVersions.reason,
      createdAt: boardVersions.createdAt,
    })
    .from(boardVersions)
    .where(eq(boardVersions.boardId, boardId))
    .orderBy(desc(boardVersions.createdAt))
    .all();

  const toDelete = new Set<string>();

  // 1. Cap auto snapshots to MAX_AUTO_VERSIONS (newest kept)
  const autoRows = allRows.filter((r) => r.reason === 'auto');
  for (let i = MAX_AUTO_VERSIONS; i < autoRows.length; i++) {
    toDelete.add(autoRows[i].id);
  }

  // 2. Cap total snapshots to MAX_TOTAL_VERSIONS, pruning oldest auto/safety entries before manual ones
  const remaining = allRows.filter((r) => !toDelete.has(r.id));
  if (remaining.length > MAX_TOTAL_VERSIONS) {
    const excess = remaining.length - MAX_TOTAL_VERSIONS;
    const prunableOrder = [
      ...remaining.filter((r) => r.reason === 'auto').reverse(),
      ...remaining
        .filter((r) => r.reason !== 'auto' && r.reason !== 'manual')
        .reverse(),
      ...remaining.filter((r) => r.reason === 'manual').reverse(),
    ];
    for (let i = 0; i < excess && i < prunableOrder.length; i++) {
      toDelete.add(prunableOrder[i].id);
    }
  }

  for (const id of toDelete) {
    db.delete(boardVersions).where(eq(boardVersions.id, id)).run();
  }
}

function rowToSummary(
  row: typeof boardVersions.$inferSelect,
  author: { displayName: string; avatarColor: string } | null,
  includePreview = true,
): BoardVersionSummary {
  const items = includePreview ? decompressItems(row.itemsGzip) : [];
  return {
    id: row.id,
    boardId: row.boardId,
    seq: row.seq,
    label: row.label,
    reason: row.reason as BoardVersionReason,
    title: row.title,
    backgroundStyle: parseBg(row.backgroundStyle),
    itemCount: row.itemCount,
    byteSize: row.itemsGzip.byteLength,
    createdByName: author?.displayName ?? 'Deleted user',
    createdByColor: author?.avatarColor ?? '#8E8277',
    createdAt: row.createdAt,
    previewItems: includePreview ? buildPreviewRects(items) : undefined,
  };
}

function defaultLabel(reason: BoardVersionReason): string {
  switch (reason) {
    case 'auto':
      return 'Auto checkpoint';
    case 'manual':
      return 'Saved snapshot';
    case 'restore':
      return 'Restored version';
    case 'pre_restore':
      return 'Before restore';
    case 'pre_template':
      return 'Before starter layout';
    case 'pre_clear_samples':
      return 'Before clearing samples';
  }
}

export function createBoardSnapshot(
  db: AppDatabase,
  boardId: string,
  userId: string | null,
  reason: BoardVersionReason,
  options?: { label?: string; skipDuplicateCheck?: boolean; enforceAutoThrottle?: boolean },
):
  | { created: true; version: BoardVersionSummary }
  | { created: false; skipped: 'not_found' | 'duplicate' | 'throttled' } {
  const boardRow = db.select().from(boards).where(eq(boards.id, boardId)).get();
  if (!boardRow) return { created: false, skipped: 'not_found' };

  const now = Date.now();

  if (options?.enforceAutoThrottle && reason === 'auto') {
    const latestAuto = db
      .select({ createdAt: boardVersions.createdAt })
      .from(boardVersions)
      .where(and(eq(boardVersions.boardId, boardId), eq(boardVersions.reason, 'auto')))
      .orderBy(desc(boardVersions.createdAt))
      .get();
    if (latestAuto && now - latestAuto.createdAt < AUTO_SNAPSHOT_INTERVAL_MS) {
      return { created: false, skipped: 'throttled' };
    }
  }

  const activeItems = getActiveBoardItems(db, boardId);
  const hash = computeContentHash(boardRow.title, boardRow.backgroundStyle, activeItems);

  if (!options?.skipDuplicateCheck) {
    const latest = db
      .select({ contentHash: boardVersions.contentHash })
      .from(boardVersions)
      .where(eq(boardVersions.boardId, boardId))
      .orderBy(desc(boardVersions.createdAt))
      .get();
    if (latest && latest.contentHash === hash) {
      return { created: false, skipped: 'duplicate' };
    }
  }

  const gzipBuf = zlib.gzipSync(Buffer.from(JSON.stringify(activeItems), 'utf8'));
  const versionId = nanoid(14);
  const label = (options?.label?.trim() || defaultLabel(reason)).slice(0, 80);

  db.insert(boardVersions)
    .values({
      id: versionId,
      boardId,
      seq: boardRow.lastSeq,
      label,
      reason,
      title: boardRow.title,
      backgroundStyle: boardRow.backgroundStyle,
      contentHash: hash,
      itemsGzip: gzipBuf,
      itemCount: activeItems.length,
      createdBy: userId,
      createdAt: now,
    })
    .run();

  pruneVersions(db, boardId);

  const inserted = db.select().from(boardVersions).where(eq(boardVersions.id, versionId)).get()!;
  const author = userId
    ? db
        .select({ displayName: users.displayName, avatarColor: users.avatarColor })
        .from(users)
        .where(eq(users.id, userId))
        .get() ?? null
    : null;

  return { created: true, version: rowToSummary(inserted, author, true) };
}

export function listBoardVersions(db: AppDatabase, boardId: string): BoardVersionSummary[] {
  const rows = db
    .select()
    .from(boardVersions)
    .where(eq(boardVersions.boardId, boardId))
    .orderBy(desc(boardVersions.createdAt))
    .all();

  const userIds = Array.from(new Set(rows.map((r) => r.createdBy).filter(Boolean) as string[]));
  const authorMap = new Map<string, { displayName: string; avatarColor: string }>();
  for (const uid of userIds) {
    const u = db
      .select({ displayName: users.displayName, avatarColor: users.avatarColor })
      .from(users)
      .where(eq(users.id, uid))
      .get();
    if (u) authorMap.set(uid, u);
  }

  return rows.map((row) =>
    rowToSummary(row, row.createdBy ? (authorMap.get(row.createdBy) ?? null) : null, true),
  );
}

export function getBoardVersionDetail(
  db: AppDatabase,
  boardId: string,
  versionId: string,
): BoardVersionDetail | null {
  const boardRow = db.select().from(boards).where(eq(boards.id, boardId)).get();
  if (!boardRow) return null;

  const row = db
    .select()
    .from(boardVersions)
    .where(and(eq(boardVersions.id, versionId), eq(boardVersions.boardId, boardId)))
    .get();
  if (!row) return null;

  const items = decompressItems(row.itemsGzip);
  const currentItems = getActiveBoardItems(db, boardId);
  const targetBg = parseBg(row.backgroundStyle);
  const currentBg = parseBg(boardRow.backgroundStyle);

  const author = row.createdBy
    ? db
        .select({ displayName: users.displayName, avatarColor: users.avatarColor })
        .from(users)
        .where(eq(users.id, row.createdBy))
        .get() ?? null
    : null;

  const diff = computeBoardDiff(
    { title: boardRow.title, backgroundStyle: currentBg, items: currentItems },
    { title: row.title, backgroundStyle: targetBg, items },
  );

  return {
    version: rowToSummary(row, author, true),
    items,
    diff,
  };
}

export function deleteBoardVersion(db: AppDatabase, boardId: string, versionId: string): boolean {
  const existing = db
    .select({ id: boardVersions.id })
    .from(boardVersions)
    .where(and(eq(boardVersions.id, versionId), eq(boardVersions.boardId, boardId)))
    .get();
  if (!existing) return false;
  db.delete(boardVersions).where(eq(boardVersions.id, versionId)).run();
  return true;
}

export function restoreBoardVersion(
  db: AppDatabase,
  boardId: string,
  userId: string,
  versionId: string,
): {
  seq: number;
  title: string;
  backgroundStyle: BoardBackground;
  items: BoardItem[];
} | null {
  const row = db
    .select()
    .from(boardVersions)
    .where(and(eq(boardVersions.id, versionId), eq(boardVersions.boardId, boardId)))
    .get();
  if (!row) return null;

  const targetItems = decompressItems(row.itemsGzip);
  const targetBg = parseBg(row.backgroundStyle);
  const targetTitle = row.title;

  // 1. Always capture a safety snapshot of the current board first (skip duplicate if identical)
  createBoardSnapshot(db, boardId, userId, 'pre_restore', {
    label: 'Before restore',
    skipDuplicateCheck: false,
  });

  const now = Date.now();
  const result = db.transaction((tx) => {
    const boardRow = tx.select({ lastSeq: boards.lastSeq }).from(boards).where(eq(boards.id, boardId)).get();
    if (!boardRow) return null;
    const seq = boardRow.lastSeq + 1;

    tx.update(boards)
      .set({
        title: targetTitle,
        backgroundStyle: targetBg,
        lastSeq: seq,
        updatedAt: now,
      })
      .where(eq(boards.id, boardId))
      .run();

    tx.delete(boardItems).where(eq(boardItems.boardId, boardId)).run();

    const restoredItems: BoardItem[] = [];
    for (const item of targetItems) {
      if (item.deletedAt) continue;
      // Use a fresh unique ID if a cross-board collision ever existed, otherwise keep exact ID
      const conflict = tx
        .select({ boardId: boardItems.boardId })
        .from(boardItems)
        .where(eq(boardItems.id, item.id))
        .get();
      const itemId = conflict && conflict.boardId !== boardId ? nanoid(12) : item.id;
      const insertedItem: BoardItem = {
        ...item,
        id: itemId,
        boardId,
        version: (item.version ?? 1) + 1,
        updatedBy: userId,
        updatedAt: now,
        deletedAt: null,
      };
      tx.insert(boardItems)
        .values({
          id: insertedItem.id,
          boardId,
          type: insertedItem.type,
          x: insertedItem.x,
          y: insertedItem.y,
          width: insertedItem.width,
          height: insertedItem.height,
          rotation: insertedItem.rotation,
          zIndex: insertedItem.zIndex,
          propsJson: JSON.stringify(insertedItem.props),
          version: insertedItem.version,
          isSample: insertedItem.isSample ? 1 : 0,
          updatedBy: userId,
          updatedAt: now,
          deletedAt: null,
        })
        .run();
      restoredItems.push(insertedItem);
    }

    return {
      seq,
      title: targetTitle,
      backgroundStyle: targetBg,
      items: sortByZIndex(restoredItems),
    };
  });

  if (!result) return null;

  // 2. Record a new history entry representing the restore action itself
  const labelTime = new Date(row.createdAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  createBoardSnapshot(db, boardId, userId, 'restore', {
    label: `Restored to ${labelTime}`,
    skipDuplicateCheck: true,
  });

  return result;
}

export function applyTemplateToBoard(
  db: AppDatabase,
  boardId: string,
  userId: string,
  templateId: BoardTemplateId,
): {
  seq: number;
  title: string;
  backgroundStyle: BoardBackground;
  items: BoardItem[];
} | null {
  const boardRow = db.select().from(boards).where(eq(boards.id, boardId)).get();
  if (!boardRow) return null;

  const tplMeta = BOARD_TEMPLATES.find((t) => t.id === templateId);
  const nextBg: BoardBackground = tplMeta?.defaultBackground ?? parseBg(boardRow.backgroundStyle);

  // Save a safety snapshot before replacing existing pieces
  const existingCount = db
    .select({ id: boardItems.id })
    .from(boardItems)
    .where(and(eq(boardItems.boardId, boardId), isNull(boardItems.deletedAt)))
    .all().length;
  if (existingCount > 0) {
    createBoardSnapshot(db, boardId, userId, 'pre_template', {
      label: `Before ${tplMeta?.name ?? templateId}`,
      skipDuplicateCheck: false,
    });
  }

  const now = Date.now();
  const nextItems = buildTemplateItems(templateId, boardId, userId);

  return db.transaction((tx) => {
    const freshBoard = tx.select({ lastSeq: boards.lastSeq, title: boards.title }).from(boards).where(eq(boards.id, boardId)).get();
    if (!freshBoard) return null;
    const seq = freshBoard.lastSeq + 1;

    tx.update(boards)
      .set({ backgroundStyle: nextBg, lastSeq: seq, updatedAt: now })
      .where(eq(boards.id, boardId))
      .run();

    tx.delete(boardItems).where(eq(boardItems.boardId, boardId)).run();

    for (const item of nextItems) {
      tx.insert(boardItems)
        .values({
          id: item.id,
          boardId,
          type: item.type,
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height,
          rotation: item.rotation,
          zIndex: item.zIndex,
          propsJson: JSON.stringify(item.props),
          version: 1,
          isSample: item.isSample ? 1 : 0,
          updatedBy: userId,
          updatedAt: now,
          deletedAt: null,
        })
        .run();
    }

    return {
      seq,
      title: freshBoard.title,
      backgroundStyle: nextBg,
      items: sortByZIndex(nextItems),
    };
  });
}
