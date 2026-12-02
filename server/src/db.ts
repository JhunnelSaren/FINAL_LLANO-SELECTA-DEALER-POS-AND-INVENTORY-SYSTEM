import { PrismaClient as MySQLPrismaClient } from '../generated-prisma/index.js';
import { PrismaClient as SQLitePrismaClient } from '../generated-prisma-sqlite/index.js';
import { PrismaClient as PostgresPrismaClient } from '../generated-prisma-postgres/index.js';
import { PrismaLibSQL } from '@prisma/adapter-libsql';
import { createClient } from '@libsql/client';
import { createTursoSyncPrismaAdapter } from './turso-sync.js';
import path from 'path';

const configuredDatabaseUrl = process.env.DATABASE_URL || '';
const defaultProvider = process.env.VERCEL
  ? 'supabase'
  : configuredDatabaseUrl.startsWith('mysql:')
    ? 'mysql'
    : 'sqlite';
const provider = (process.env.DB_PROVIDER || defaultProvider).toLowerCase().trim();

function supabaseRuntimeUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    const pooled = url.port === '6543' || url.hostname.includes('pooler');
    if (pooled && !url.searchParams.has('pgbouncer')) url.searchParams.set('pgbouncer', 'true');
    if (process.env.VERCEL && !url.searchParams.has('connection_limit')) url.searchParams.set('connection_limit', '1');
    return url.toString();
  } catch {
    if (!process.env.VERCEL) return rawUrl;
    const joiner = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${joiner}connection_limit=1`;
  }
}

let client: any;

if (provider === 'turso') {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) {
    throw new Error('TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are required when DB_PROVIDER=turso.');
  }

  const libsql = createClient({ url, authToken });
  const adapter = new PrismaLibSQL(libsql);
  client = new SQLitePrismaClient({ adapter });
  console.log('[Database Engine] Active provider: TURSO (libSQL)');
} else if (provider === 'turso-sync') {
  const adapter = createTursoSyncPrismaAdapter();
  client = new SQLitePrismaClient({ adapter });
  console.log('[Database Engine] Active provider: TURSO SYNC (local-first)');
} else if (provider === 'supabase' || provider === 'postgres') {
  // Prefer the DIRECT connection (port 5432) for the runtime client.
  // PgBouncer (port 6543, transaction pooling mode) does NOT support Prisma
  // interactive transactions ($transaction with async callback) — it causes
  // "Transaction not found / Transaction ID is invalid" errors.
  // The direct connection supports full interactive transactions.
  // On Vercel serverless we fall back to the pooled URL to avoid exhausting
  // direct connection limits, and the receiving route is structured to work
  // without interactive transactions as a fallback.
  const directUrl = process.env.SUPABASE_DIRECT_URL?.trim() || '';
  const pooledUrl = process.env.SUPABASE_DATABASE_URL?.trim() || '';
  const rawUrl = directUrl || pooledUrl;
  if (!rawUrl) {
    throw new Error('SUPABASE_DIRECT_URL or SUPABASE_DATABASE_URL is required when DB_PROVIDER=supabase.');
  }

  client = new PostgresPrismaClient({
    datasources: {
      db: { url: supabaseRuntimeUrl(rawUrl) },
    },
  });
  console.log(`[Database Engine] Active provider: SUPABASE (PostgreSQL, ${directUrl ? 'direct:5432' : 'pooled:6543'})`);
} else if (provider === 'sqlite') {
  // Always resolve to absolute path so it works reliably from any current working directory
  const defaultDbFile = path.resolve(__dirname, '../prisma/pos_local.db').replace(/\\/g, '/');
  let sqliteUrl = `file:${defaultDbFile}`;

  const configuredSqliteUrl = process.env.SQLITE_DATABASE_URL?.trim();
  if (configuredSqliteUrl) {
    const configuredPath = configuredSqliteUrl.startsWith('file:')
      ? configuredSqliteUrl.slice('file:'.length)
      : configuredSqliteUrl;
    const resolvedPath = path.isAbsolute(configuredPath)
      ? configuredPath
      : path.resolve(__dirname, '..', configuredPath);
    sqliteUrl = `file:${resolvedPath.replace(/\\/g, '/')}`;
  }

  client = new SQLitePrismaClient({
    datasources: {
      db: {
        url: sqliteUrl,
      },
    },
  });
  console.log(`[Database Engine] Active provider: SQLITE (${sqliteUrl})`);
} else {
  client = new MySQLPrismaClient();
  console.log('[Database Engine] Active provider: MYSQL');
}

// Export typed as MySQLPrismaClient so existing TypeScript definitions in all routes match seamlessly
const prisma = client as MySQLPrismaClient;

export const databaseProvider = provider;

export default prisma;
