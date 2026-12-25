import path from 'node:path';

export interface ServerConfig {
  port: number;
  host: string;
  dataDir: string;
  dbPath: string;
  uploadsDir: string;
  isProd: boolean;
  sessionCookieName: string;
  sessionTtlMs: number;
  maxUploadBytes: number;
  allowedOrigins: Set<string>;
}

export function loadConfig(overrides?: Partial<ServerConfig>): ServerConfig {
  const dataDir = overrides?.dataDir ?? path.resolve(process.env.DATA_DIR ?? 'data');
  const port = overrides?.port ?? Number(process.env.PORT ?? 3001);
  const host = overrides?.host ?? (process.env.HOST ?? '127.0.0.1');
  const isProd = overrides?.isProd ?? process.env.NODE_ENV === 'production';

  const defaultOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
  ];
  const envOrigins = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    port,
    host,
    dataDir,
    dbPath: overrides?.dbPath ?? path.join(dataDir, 'visionboard.sqlite'),
    uploadsDir: overrides?.uploadsDir ?? path.join(dataDir, 'uploads'),
    isProd,
    sessionCookieName: 'vb_session',
    sessionTtlMs: 1000 * 60 * 60 * 24 * 30, // 30 days
    maxUploadBytes: 10 * 1024 * 1024, // 10 MB
    allowedOrigins: overrides?.allowedOrigins ?? new Set([...defaultOrigins, ...envOrigins]),
  };
}
