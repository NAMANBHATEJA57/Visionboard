import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

export type AppDatabase = BetterSQLite3Database<typeof schema>;

function getTableSql(sqlite: Database.Database, tableName: string): string {
  const row = sqlite
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName) as { sql?: string } | undefined;
  return row?.sql ?? '';
}

function runMigrations(sqlite: Database.Database): void {
  // 1. Widen board_members.role CHECK constraint to include 'viewer'
  const membersSql = getTableSql(sqlite, 'board_members');
  if (membersSql && !membersSql.includes("'viewer'")) {
    sqlite.pragma('foreign_keys = OFF');
    sqlite.transaction(() => {
      sqlite.exec(`
        CREATE TABLE board_members_new (
          board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role TEXT NOT NULL CHECK(role IN ('owner', 'editor', 'viewer')),
          invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at INTEGER NOT NULL,
          PRIMARY KEY (board_id, user_id)
        );
        INSERT INTO board_members_new SELECT board_id, user_id, role, invited_by, created_at FROM board_members;
        DROP TABLE board_members;
        ALTER TABLE board_members_new RENAME TO board_members;
        CREATE INDEX IF NOT EXISTS idx_board_members_user ON board_members(user_id);
      `);
    })();
    sqlite.pragma('foreign_keys = ON');
  }

  // 2. Widen board_items.type CHECK constraint to include 'stamp'
  const itemsSql = getTableSql(sqlite, 'board_items');
  if (itemsSql && !itemsSql.includes("'stamp'")) {
    sqlite.pragma('foreign_keys = OFF');
    sqlite.transaction(() => {
      sqlite.exec(`
        CREATE TABLE board_items_new (
          id TEXT PRIMARY KEY,
          board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
          type TEXT NOT NULL CHECK(type IN ('image', 'note', 'text', 'doodle', 'title_cutout', 'stamp')),
          x REAL NOT NULL,
          y REAL NOT NULL,
          width REAL NOT NULL,
          height REAL NOT NULL,
          rotation REAL NOT NULL DEFAULT 0,
          z_index TEXT NOT NULL,
          props_json TEXT NOT NULL,
          version INTEGER NOT NULL DEFAULT 1,
          is_sample INTEGER NOT NULL DEFAULT 0,
          updated_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          updated_at INTEGER NOT NULL,
          deleted_at INTEGER
        );
        INSERT INTO board_items_new SELECT id, board_id, type, x, y, width, height, rotation, z_index, props_json, version, is_sample, updated_by, updated_at, deleted_at FROM board_items;
        DROP TABLE board_items;
        ALTER TABLE board_items_new RENAME TO board_items;
        CREATE INDEX IF NOT EXISTS idx_items_board ON board_items(board_id);
      `);
    })();
    sqlite.pragma('foreign_keys = ON');
  }

  // 3. Add nullable tutorial_completed_at column on users for cross-device tutorial persistence
  const userCols = sqlite.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (userCols.length > 0 && !userCols.some((c) => c.name === 'tutorial_completed_at')) {
    sqlite.exec('ALTER TABLE users ADD COLUMN tutorial_completed_at INTEGER;');
  }
}

export function initDatabase(dbPath: string, uploadsDir: string): {
  sqlite: Database.Database;
  db: AppDatabase;
} {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  fs.mkdirSync(uploadsDir, { recursive: true });

  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      avatar_color TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      tutorial_completed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS boards (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      background_style TEXT NOT NULL DEFAULT 'dotted',
      last_seq INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_boards_owner ON boards(owner_id);

    CREATE TABLE IF NOT EXISTS board_members (
      board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('owner', 'editor', 'viewer')),
      invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (board_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_board_members_user ON board_members(user_id);

    CREATE TABLE IF NOT EXISTS board_invites (
      id TEXT PRIMARY KEY,
      board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      invited_email TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      share_token_plain TEXT,
      invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'editor',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'revoked')),
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_invites_board ON board_invites(board_id);
    CREATE INDEX IF NOT EXISTS idx_invites_email ON board_invites(invited_email);

    CREATE TABLE IF NOT EXISTS board_items (
      id TEXT PRIMARY KEY,
      board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('image', 'note', 'text', 'doodle', 'title_cutout', 'stamp')),
      x REAL NOT NULL,
      y REAL NOT NULL,
      width REAL NOT NULL,
      height REAL NOT NULL,
      rotation REAL NOT NULL DEFAULT 0,
      z_index TEXT NOT NULL,
      props_json TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      is_sample INTEGER NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_items_board ON board_items(board_id);

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      storage_key TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      width INTEGER,
      height INTEGER,
      sha256 TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK(source_type IN ('upload', 'linked_cached')),
      original_url TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_assets_board ON assets(board_id);

    CREATE TABLE IF NOT EXISTS board_versions (
      id TEXT PRIMARY KEY,
      board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      label TEXT NOT NULL,
      reason TEXT NOT NULL,
      title TEXT NOT NULL,
      background_style TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      items_gzip BLOB NOT NULL,
      item_count INTEGER NOT NULL,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_versions_board_time ON board_versions(board_id, created_at DESC);
  `);

  runMigrations(sqlite);

  const db = drizzle(sqlite, { schema });
  return { sqlite, db };
}
