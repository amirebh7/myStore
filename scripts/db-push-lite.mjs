import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const MIGRATION_FILES = [
  'src/db/migrations/0000_full_schema.sql',
  'src/db/migrations/0001_category_hierarchy.sql',
  'src/db/migrations/0002_user_password_hash.sql',
];
const SCHEMA_ADVISORY_LOCK_ID = 94827105;

function loadPgClient() {
  try {
    return require('pg').Client;
  } catch {
    const standalonePg = path.join(root, '.next', 'standalone', 'node_modules', 'pg');
    return require(standalonePg).Client;
  }
}

export async function ensureDatabaseSchema() {
  const connectionString =
    process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
  const host = process.env.SQL_HOST?.trim();
  const database = process.env.SQL_DB_NAME?.trim();
  const user = (process.env.SQL_ADMIN_USER || process.env.SQL_USER)?.trim();
  const password = (process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD)?.trim();

  if (!connectionString && (!host || !database || !user || !password)) {
    console.warn(
      '[db-push-lite] Skipping schema sync because SQL_HOST, SQL_DB_NAME, SQL_USER/SQL_ADMIN_USER, or SQL_PASSWORD/SQL_ADMIN_PASSWORD (or DATABASE_URL) is not set.'
    );
    return { applied: false, reason: 'missing_env' };
  }

  const rawPort = process.env.SQL_PORT?.trim();
  const parsedPort = rawPort ? Number.parseInt(rawPort, 10) : NaN;
  const port =
    Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
      ? parsedPort
      : undefined;
  const useSsl = process.env.SQL_SSL?.trim().toLowerCase() === 'true';

  const PgClient = loadPgClient();
  const client = new PgClient(
    connectionString
      ? {
          connectionString,
          ssl: useSsl ? { rejectUnauthorized: false } : undefined,
          connectionTimeoutMillis: 8000,
          query_timeout: 20000,
        }
      : {
          host,
          port,
          user,
          password,
          database,
          ssl: useSsl ? { rejectUnauthorized: false } : undefined,
          connectionTimeoutMillis: 8000,
          query_timeout: 20000,
        }
  );

  await client.connect();
  let lockAcquired = false;
  try {
    await client.query(`SELECT pg_advisory_lock(${SCHEMA_ADVISORY_LOCK_ID})`);
    lockAcquired = true;

    for (const relPath of MIGRATION_FILES) {
      const sqlText = await fs.readFile(path.join(root, relPath), 'utf8');
      if (sqlText.trim()) {
        await client.query(sqlText);
      }
    }

    console.log(
      `[db-push-lite] PostgreSQL schema verified/created successfully (${MIGRATION_FILES.length} files).`
    );
    return { applied: true };
  } finally {
    if (lockAcquired) {
      await client
        .query(`SELECT pg_advisory_unlock(${SCHEMA_ADVISORY_LOCK_ID})`)
        .catch(() => undefined);
    }
    await client.end().catch(() => undefined);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  ensureDatabaseSchema()
    .then((res) => {
      if (!res.applied) process.exitCode = 1;
    })
    .catch((err) => {
      console.error(
        '[db-push-lite] Failed to apply PostgreSQL schema:',
        err instanceof Error ? err.message : err
      );
      process.exitCode = 1;
    });
}
