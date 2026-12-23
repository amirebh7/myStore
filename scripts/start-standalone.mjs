import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureDatabaseSchema } from './db-push-lite.mjs';
import { seedCatalogImages } from './seed-volume-images.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
process.env.NODE_ENV = 'production';

try {
  await ensureDatabaseSchema();
} catch (err) {
  console.error(
    '[start-standalone] Database schema sync failed; continuing server startup:',
    err instanceof Error ? err.message : err
  );
}

try {
  await seedCatalogImages('standalone');
} catch (err) {
  console.error(
    '[start-standalone] Catalog image seeding failed; continuing server startup:',
    err instanceof Error ? err.message : err
  );
}

const server = spawn(process.execPath, ['.next/standalone/server.js'], {
  cwd: root,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    HOSTNAME: process.env.HOSTNAME || '0.0.0.0',
  },
  stdio: 'inherit',
});

const stop = (signal) => server.kill(signal);
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));
server.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
