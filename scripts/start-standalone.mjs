import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedCatalogImages } from './seed-volume-images.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
process.env.NODE_ENV = 'production';
process.env.VOLUME_STORAGE_PATH =
  process.env.VOLUME_STORAGE_PATH?.trim() ||
  process.env.RAILWAY_VOLUME_MOUNT_PATH?.trim() ||
  process.env.RENDER_DISK_MOUNT_PATH?.trim() ||
  process.env.MEDIA_VOLUME_PATH?.trim() ||
  '/app/data';

await seedCatalogImages('standalone');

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
