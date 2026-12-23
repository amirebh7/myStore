import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString =
      process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
    const rawPort = process.env.SQL_PORT?.trim();
    const parsedPort = rawPort ? Number.parseInt(rawPort, 10) : NaN;
    const port =
      Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
        ? parsedPort
        : undefined;
    const useSsl = process.env.SQL_SSL?.trim().toLowerCase() === 'true';

    if (!connectionString && (!process.env.SQL_HOST?.trim() || !process.env.SQL_DB_NAME?.trim())) {
      console.error(
        '[db] PostgreSQL connection env vars (SQL_HOST / SQL_DB_NAME or DATABASE_URL) are not configured.'
      );
    }

    global._postgresPool = new Pool(
      connectionString
        ? {
            connectionString,
            ssl: useSsl ? { rejectUnauthorized: false } : undefined,
            max: 10,
            connectionTimeoutMillis: 15000,
          }
        : {
            host: process.env.SQL_HOST?.trim(),
            port,
            user: process.env.SQL_USER?.trim(),
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME?.trim(),
            ssl: useSsl ? { rejectUnauthorized: false } : undefined,
            max: 10,
            connectionTimeoutMillis: 15000,
          }
    );

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
