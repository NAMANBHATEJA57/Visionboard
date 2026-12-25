import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { loadConfig } from '../env.js';

/**
 * Safe online SQLite backup script (uses SQLite's built-in `.backup()` API,
 * never raw file copying while WAL mode is active).
 *
 * Run locally or on Railway via cron/SSH:
 *   npx tsx server/scripts/backup.ts
 *
 * Writes a timestamped snapshot into `<DATA_DIR>/backups/` (or `BACKUP_DIR`).
 */
async function runBackup(): Promise<void> {
  const config = loadConfig();
  const backupRoot = process.env.BACKUP_DIR
    ? path.resolve(process.env.BACKUP_DIR)
    : path.join(config.dataDir, 'backups');

  if (!fs.existsSync(config.dbPath)) {
    throw new Error(`Database not found at ${config.dbPath}`);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destDir = path.join(backupRoot, stamp);
  fs.mkdirSync(destDir, { recursive: true });

  const dbDest = path.join(destDir, 'visionboard.sqlite');
  const sqlite = new Database(config.dbPath, { readonly: true });
  try {
    await sqlite.backup(dbDest);
  } finally {
    sqlite.close();
  }

  const uploadsDest = path.join(destDir, 'uploads');
  if (fs.existsSync(config.uploadsDir)) {
    fs.cpSync(config.uploadsDir, uploadsDest, { recursive: true });
  }

  // Prune old snapshots (keep newest 14)
  const keep = Number(process.env.BACKUP_KEEP ?? 14);
  const dirs = fs
    .readdirSync(backupRoot)
    .filter((name) => fs.statSync(path.join(backupRoot, name)).isDirectory())
    .sort()
    .reverse();
  for (const old of dirs.slice(keep)) {
    fs.rmSync(path.join(backupRoot, old), { recursive: true, force: true });
  }

  console.log(`Backup written to ${destDir}`);
}

runBackup().catch((err) => {
  console.error('Backup failed:', err);
  process.exit(1);
});
