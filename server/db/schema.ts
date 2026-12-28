import { sqliteTable, text, integer, real, blob, primaryKey, index } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  avatarColor: text('avatar_color').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: integer('created_at').notNull(),
  tutorialCompletedAt: integer('tutorial_completed_at'),
});

export const sessions = sqliteTable(
  'sessions',
  {
    idHash: text('id_hash').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_sessions_user').on(table.userId)],
);

export const boards = sqliteTable(
  'boards',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    backgroundStyle: text('background_style').notNull().default('dotted'),
    lastSeq: integer('last_seq').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_boards_owner').on(table.ownerId)],
);

export const boardMembers = sqliteTable(
  'board_members',
  {
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull(), // 'owner' | 'editor' | 'viewer'
    invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.boardId, table.userId] }),
    index('idx_board_members_user').on(table.userId),
  ],
);

export const boardInvites = sqliteTable(
  'board_invites',
  {
    id: text('id').primaryKey(),
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    invitedEmail: text('invited_email').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    shareTokenPlain: text('share_token_plain'),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('editor'),
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'revoked'
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_invites_board').on(table.boardId),
    index('idx_invites_email').on(table.invitedEmail),
  ],
);

export const boardItems = sqliteTable(
  'board_items',
  {
    id: text('id').primaryKey(),
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    type: text('type').notNull(), // 'image' | 'note' | 'text' | 'doodle' | 'title_cutout' | 'stamp'
    x: real('x').notNull(),
    y: real('y').notNull(),
    width: real('width').notNull(),
    height: real('height').notNull(),
    rotation: real('rotation').notNull().default(0),
    zIndex: text('z_index').notNull(),
    propsJson: text('props_json').notNull(),
    version: integer('version').notNull().default(1),
    isSample: integer('is_sample').notNull().default(0),
    updatedBy: text('updated_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (table) => [index('idx_items_board').on(table.boardId)],
);

export const assets = sqliteTable(
  'assets',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull().unique(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    width: integer('width'),
    height: integer('height'),
    sha256: text('sha256').notNull(),
    sourceType: text('source_type').notNull(), // 'upload' | 'linked_cached'
    originalUrl: text('original_url'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_assets_board').on(table.boardId)],
);

export const boardVersions = sqliteTable(
  'board_versions',
  {
    id: text('id').primaryKey(),
    boardId: text('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    label: text('label').notNull(),
    reason: text('reason').notNull(), // 'auto' | 'manual' | 'restore' | 'pre_restore' | 'pre_template' | 'pre_clear_samples'
    title: text('title').notNull(),
    backgroundStyle: text('background_style').notNull(),
    contentHash: text('content_hash').notNull(),
    itemsGzip: blob('items_gzip', { mode: 'buffer' }).notNull(),
    itemCount: integer('item_count').notNull(),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_versions_board_time').on(table.boardId, table.createdAt)],
);
