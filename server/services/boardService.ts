import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { AppDatabase } from '../db/index.js';
import { boardInvites, boardItems, boardMembers, boards, users } from '../db/schema.js';
import {
  boardBackgroundSchema,
  validateItemProps,
  type BoardBackground,
  type BoardItem,
  type BoardMember,
  type BoardPreviewRect,
  type BoardRole,
  type BoardSummary,
  type BoardTemplateId,
  type CreateItemInput,
  type ItemPatch,
  type ItemType,
} from '../../shared/types.js';
import { SAMPLE_BOARD_TITLE } from '../../shared/sampleBoard.js';
import { BOARD_TEMPLATES, buildTemplateItems } from '../../shared/templates.js';
import { sortByZIndex } from '../../shared/zIndex.js';

const NOTE_PREVIEW_HEX: Record<string, string> = {
  blush: '#F1D2D3',
  lavender: '#E1D7EE',
  butter: '#F8EBB8',
  sage: '#D3E1D3',
  cream: '#F7F1E5',
  mist: '#DAE5EC',
};

function parseBackground(raw: string | undefined | null): BoardBackground {
  const res = boardBackgroundSchema.safeParse(raw);
  return res.success ? res.data : 'dotted';
}

function parseRole(raw: string): BoardRole {
  if (raw === 'owner') return 'owner';
  if (raw === 'viewer') return 'viewer';
  return 'editor';
}

export function canEditRole(role: BoardRole | null): boolean {
  return role === 'owner' || role === 'editor';
}

export function rowToBoardItem(row: typeof boardItems.$inferSelect): BoardItem {
  const props = JSON.parse(row.propsJson);
  return {
    id: row.id,
    boardId: row.boardId,
    type: row.type as ItemType,
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    rotation: row.rotation,
    zIndex: row.zIndex,
    version: row.version,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt ?? null,
    isSample: row.isSample === 1,
    props,
  } as BoardItem;
}

export function getBoardRole(
  db: AppDatabase,
  boardId: string,
  userId: string,
): BoardRole | null {
  const row = db
    .select({ role: boardMembers.role })
    .from(boardMembers)
    .where(and(eq(boardMembers.boardId, boardId), eq(boardMembers.userId, userId)))
    .get();
  if (!row) return null;
  return parseRole(row.role);
}

export function createBoard(
  db: AppDatabase,
  ownerId: string,
  options?: {
    title?: string;
    withSample?: boolean;
    templateId?: BoardTemplateId;
    initialItems?: CreateItemInput[];
  },
): { board: BoardSummary; items: BoardItem[] } {
  const now = Date.now();
  const boardId = nanoid(14);
  const title = (options?.title?.trim() || SAMPLE_BOARD_TITLE).slice(0, 80);
  const resolvedTemplate: BoardTemplateId | null = options?.templateId
    ? options.templateId
    : options?.withSample
      ? 'mood-2027'
      : null;
  const backgroundStyle: BoardBackground = resolvedTemplate
    ? (BOARD_TEMPLATES.find((t) => t.id === resolvedTemplate)?.defaultBackground ?? 'dotted')
    : 'dotted';

  return db.transaction((tx) => {
    tx.insert(boards)
      .values({
        id: boardId,
        ownerId,
        title,
        backgroundStyle,
        lastSeq: 1,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    tx.insert(boardMembers)
      .values({
        boardId,
        userId: ownerId,
        role: 'owner',
        invitedBy: ownerId,
        createdAt: now,
      })
      .run();

    let createdItems: BoardItem[] = [];
    if (options?.initialItems && options.initialItems.length > 0) {
      createdItems = options.initialItems.map((input) => {
        const validatedProps = validateItemProps(input.type, input.props);
        const itemId = nanoid(12);
        tx.insert(boardItems)
          .values({
            id: itemId,
            boardId,
            type: input.type,
            x: input.x,
            y: input.y,
            width: input.width,
            height: input.height,
            rotation: input.rotation ?? 0,
            zIndex: input.zIndex,
            propsJson: JSON.stringify(validatedProps),
            version: 1,
            isSample: input.isSample ? 1 : 0,
            updatedBy: ownerId,
            updatedAt: now,
            deletedAt: null,
          })
          .run();
        return {
          id: itemId,
          boardId,
          type: input.type,
          x: input.x,
          y: input.y,
          width: input.width,
          height: input.height,
          rotation: input.rotation ?? 0,
          zIndex: input.zIndex,
          version: 1,
          updatedBy: ownerId,
          updatedAt: now,
          deletedAt: null,
          isSample: Boolean(input.isSample),
          props: validatedProps,
        } as BoardItem;
      });
    } else if (resolvedTemplate) {
      createdItems = buildTemplateItems(resolvedTemplate, boardId, ownerId);
      for (const item of createdItems) {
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
            updatedBy: ownerId,
            updatedAt: now,
            deletedAt: null,
          })
          .run();
      }
    }

    return {
      board: {
        id: boardId,
        ownerId,
        title,
        backgroundStyle,
        role: 'owner',
        memberCount: 1,
        itemCount: createdItems.length,
        lastSeq: 1,
        createdAt: now,
        updatedAt: now,
      },
      items: sortByZIndex(createdItems),
    };
  });
}

export function listBoardsForUser(db: AppDatabase, userId: string): BoardSummary[] {
  const rows = db
    .select({
      id: boards.id,
      ownerId: boards.ownerId,
      title: boards.title,
      backgroundStyle: boards.backgroundStyle,
      role: boardMembers.role,
      lastSeq: boards.lastSeq,
      createdAt: boards.createdAt,
      updatedAt: boards.updatedAt,
    })
    .from(boardMembers)
    .innerJoin(boards, eq(boardMembers.boardId, boards.id))
    .where(eq(boardMembers.userId, userId))
    .orderBy(desc(boards.updatedAt))
    .all();

  return rows.map((row) => {
    const memberCount = db
      .select({ count: sql<number>`count(*)` })
      .from(boardMembers)
      .where(eq(boardMembers.boardId, row.id))
      .get()?.count ?? 1;

    const itemRows = db
      .select({
        type: boardItems.type,
        x: boardItems.x,
        y: boardItems.y,
        width: boardItems.width,
        height: boardItems.height,
        rotation: boardItems.rotation,
        zIndex: boardItems.zIndex,
        propsJson: boardItems.propsJson,
      })
      .from(boardItems)
      .where(and(eq(boardItems.boardId, row.id), isNull(boardItems.deletedAt)))
      .all();

    const previewItems: BoardPreviewRect[] = itemRows
      .sort((a, b) => (a.zIndex < b.zIndex ? -1 : a.zIndex > b.zIndex ? 1 : 0))
      .slice(0, 24)
      .map((ir) => {
        let fill = '#E7DFD3';
        try {
          const p = JSON.parse(ir.propsJson) as Record<string, string>;
          if (ir.type === 'note') fill = NOTE_PREVIEW_HEX[p.color] ?? '#F8EBB8';
          else if (ir.type === 'image') fill = '#D4C7BA';
          else if (ir.type === 'title_cutout') fill = '#2E2A26';
          else if (ir.type === 'stamp') fill = p.inkColor || '#9E5861';
          else if (ir.type === 'doodle') fill = p.strokeColor || '#6A5488';
          else if (ir.type === 'text') fill = '#625951';
        } catch {
          // ignore
        }
        return {
          x: ir.x,
          y: ir.y,
          width: ir.width,
          height: ir.height,
          rotation: ir.rotation,
          type: ir.type as ItemType,
          fill,
        };
      });

    return {
      id: row.id,
      ownerId: row.ownerId,
      title: row.title,
      backgroundStyle: parseBackground(row.backgroundStyle),
      role: parseRole(row.role),
      memberCount,
      itemCount: itemRows.length,
      lastSeq: row.lastSeq,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      previewItems,
    };
  });
}

export function listBoardMembers(db: AppDatabase, boardId: string): BoardMember[] {
  const rows = db
    .select({
      boardId: boardMembers.boardId,
      userId: boardMembers.userId,
      email: users.email,
      displayName: users.displayName,
      avatarColor: users.avatarColor,
      role: boardMembers.role,
      createdAt: boardMembers.createdAt,
    })
    .from(boardMembers)
    .innerJoin(users, eq(boardMembers.userId, users.id))
    .where(eq(boardMembers.boardId, boardId))
    .all();

  return rows.map((r) => ({
    ...r,
    role: parseRole(r.role),
  }));
}

export function getActiveBoardItems(db: AppDatabase, boardId: string): BoardItem[] {
  const rows = db
    .select()
    .from(boardItems)
    .where(and(eq(boardItems.boardId, boardId), isNull(boardItems.deletedAt)))
    .all();
  return sortByZIndex(rows.map(rowToBoardItem));
}

export function getBoardWithItems(
  db: AppDatabase,
  boardId: string,
  userId: string,
): { board: BoardSummary; items: BoardItem[]; members: BoardMember[] } | null {
  const role = getBoardRole(db, boardId, userId);
  if (!role) return null;

  const boardRow = db.select().from(boards).where(eq(boards.id, boardId)).get();
  if (!boardRow) return null;

  const items = getActiveBoardItems(db, boardId);
  const members = listBoardMembers(db, boardId);

  return {
    board: {
      id: boardRow.id,
      ownerId: boardRow.ownerId,
      title: boardRow.title,
      backgroundStyle: parseBackground(boardRow.backgroundStyle),
      role,
      memberCount: members.length,
      itemCount: items.length,
      lastSeq: boardRow.lastSeq,
      createdAt: boardRow.createdAt,
      updatedAt: boardRow.updatedAt,
    },
    items,
    members,
  };
}

export function createBoardItem(
  db: AppDatabase,
  boardId: string,
  userId: string,
  input: CreateItemInput,
): { seq: number; item: BoardItem } {
  const now = Date.now();
  const validatedProps = validateItemProps(input.type, input.props);
  const requestedId = input.id;

  return db.transaction((tx) => {
    const boardRow = tx.select({ lastSeq: boards.lastSeq }).from(boards).where(eq(boards.id, boardId)).get();
    if (!boardRow) throw new Error('BOARD_NOT_FOUND');

    // If the client supplies an ID, ensure it doesn't collide across boards!
    let itemId = nanoid(12);
    if (requestedId) {
      const existing = tx.select({ boardId: boardItems.boardId }).from(boardItems).where(eq(boardItems.id, requestedId)).get();
      if (!existing) {
        itemId = requestedId;
      } else if (existing.boardId === boardId) {
        // Idempotent retry on same board: return existing item
        const full = tx.select().from(boardItems).where(eq(boardItems.id, requestedId)).get()!;
        return { seq: boardRow.lastSeq, item: rowToBoardItem(full) };
      }
    }

    const seq = boardRow.lastSeq + 1;
    tx.update(boards).set({ lastSeq: seq, updatedAt: now }).where(eq(boards.id, boardId)).run();

    tx.insert(boardItems)
      .values({
        id: itemId,
        boardId,
        type: input.type,
        x: input.x,
        y: input.y,
        width: input.width,
        height: input.height,
        rotation: input.rotation ?? 0,
        zIndex: input.zIndex,
        propsJson: JSON.stringify(validatedProps),
        version: 1,
        isSample: input.isSample ? 1 : 0,
        updatedBy: userId,
        updatedAt: now,
        deletedAt: null,
      })
      .run();

    const inserted = tx.select().from(boardItems).where(eq(boardItems.id, itemId)).get()!;
    return { seq, item: rowToBoardItem(inserted) };
  });
}

export function patchBoardItem(
  db: AppDatabase,
  boardId: string,
  userId: string,
  itemId: string,
  patch: ItemPatch,
): { seq: number; item: BoardItem } | null {
  const now = Date.now();
  return db.transaction((tx) => {
    const existing = tx
      .select()
      .from(boardItems)
      .where(and(eq(boardItems.id, itemId), eq(boardItems.boardId, boardId)))
      .get();
    if (!existing) return null;

    const boardRow = tx.select({ lastSeq: boards.lastSeq }).from(boards).where(eq(boards.id, boardId)).get();
    if (!boardRow) return null;

    let nextPropsJson = existing.propsJson;
    if (patch.props) {
      const currentProps = JSON.parse(existing.propsJson) as Record<string, unknown>;
      const merged = { ...currentProps, ...patch.props };
      const validated = validateItemProps(existing.type as ItemType, merged);
      nextPropsJson = JSON.stringify(validated);
    }

    const seq = boardRow.lastSeq + 1;
    tx.update(boards).set({ lastSeq: seq, updatedAt: now }).where(eq(boards.id, boardId)).run();

    tx.update(boardItems)
      .set({
        x: patch.x ?? existing.x,
        y: patch.y ?? existing.y,
        width: patch.width ?? existing.width,
        height: patch.height ?? existing.height,
        rotation: patch.rotation ?? existing.rotation,
        zIndex: patch.zIndex ?? existing.zIndex,
        propsJson: nextPropsJson,
        deletedAt: patch.deletedAt !== undefined ? patch.deletedAt : existing.deletedAt,
        version: existing.version + 1,
        updatedBy: userId,
        updatedAt: now,
      })
      .where(and(eq(boardItems.id, itemId), eq(boardItems.boardId, boardId)))
      .run();

    const updated = tx.select().from(boardItems).where(eq(boardItems.id, itemId)).get()!;
    return { seq, item: rowToBoardItem(updated) };
  });
}

export function softDeleteBoardItem(
  db: AppDatabase,
  boardId: string,
  userId: string,
  itemId: string,
): { seq: number; deletedAt: number } | null {
  const now = Date.now();
  return db.transaction((tx) => {
    const existing = tx
      .select()
      .from(boardItems)
      .where(and(eq(boardItems.id, itemId), eq(boardItems.boardId, boardId)))
      .get();
    if (!existing) return null;

    const boardRow = tx.select({ lastSeq: boards.lastSeq }).from(boards).where(eq(boards.id, boardId)).get();
    if (!boardRow) return null;

    const seq = boardRow.lastSeq + 1;
    tx.update(boards).set({ lastSeq: seq, updatedAt: now }).where(eq(boards.id, boardId)).run();
    tx.update(boardItems)
      .set({
        deletedAt: now,
        version: existing.version + 1,
        updatedBy: userId,
        updatedAt: now,
      })
      .where(and(eq(boardItems.id, itemId), eq(boardItems.boardId, boardId)))
      .run();

    return { seq, deletedAt: now };
  });
}

export function clearSampleItems(
  db: AppDatabase,
  boardId: string,
  userId: string,
): { seq: number; deletedIds: string[] } | null {
  const now = Date.now();
  return db.transaction((tx) => {
    const boardRow = tx.select({ lastSeq: boards.lastSeq }).from(boards).where(eq(boards.id, boardId)).get();
    if (!boardRow) return null;

    const samples = tx
      .select({ id: boardItems.id })
      .from(boardItems)
      .where(
        and(
          eq(boardItems.boardId, boardId),
          eq(boardItems.isSample, 1),
          isNull(boardItems.deletedAt),
        ),
      )
      .all();

    if (samples.length === 0) {
      return { seq: boardRow.lastSeq, deletedIds: [] };
    }

    const seq = boardRow.lastSeq + 1;
    tx.update(boards).set({ lastSeq: seq, updatedAt: now }).where(eq(boards.id, boardId)).run();
    tx.update(boardItems)
      .set({ deletedAt: now, updatedBy: userId, updatedAt: now })
      .where(
        and(
          eq(boardItems.boardId, boardId),
          eq(boardItems.isSample, 1),
          isNull(boardItems.deletedAt),
        ),
      )
      .run();

    return { seq, deletedIds: samples.map((s) => s.id) };
  });
}

export function updateBoardMeta(
  db: AppDatabase,
  boardId: string,
  patch: { title?: string; backgroundStyle?: BoardBackground },
): { seq: number; title: string; backgroundStyle: BoardBackground } | null {
  const now = Date.now();
  return db.transaction((tx) => {
    const boardRow = tx.select().from(boards).where(eq(boards.id, boardId)).get();
    if (!boardRow) return null;

    const nextTitle = patch.title !== undefined ? patch.title.trim().slice(0, 80) || 'Untitled board' : boardRow.title;
    const nextBg: BoardBackground =
      patch.backgroundStyle !== undefined
        ? parseBackground(patch.backgroundStyle)
        : parseBackground(boardRow.backgroundStyle);
    const seq = boardRow.lastSeq + 1;

    tx.update(boards)
      .set({ title: nextTitle, backgroundStyle: nextBg, lastSeq: seq, updatedAt: now })
      .where(eq(boards.id, boardId))
      .run();

    return { seq, title: nextTitle, backgroundStyle: nextBg };
  });
}

export function acceptPendingInvitesForEmail(
  db: AppDatabase,
  userId: string,
  email: string,
): number {
  const normalized = email.trim().toLowerCase();
  const now = Date.now();
  const pending = db
    .select()
    .from(boardInvites)
    .where(and(eq(boardInvites.invitedEmail, normalized), eq(boardInvites.status, 'pending')))
    .all();

  let accepted = 0;
  for (const inv of pending) {
    if (inv.expiresAt < now) continue;
    const existingMember = getBoardRole(db, inv.boardId, userId);
    if (!existingMember) {
      db.insert(boardMembers)
        .values({
          boardId: inv.boardId,
          userId,
          role: inv.role === 'viewer' ? 'viewer' : 'editor',
          invitedBy: inv.invitedBy,
          createdAt: now,
        })
        .run();
    }
    db.update(boardInvites).set({ status: 'accepted' }).where(eq(boardInvites.id, inv.id)).run();
    accepted++;
  }
  return accepted;
}
