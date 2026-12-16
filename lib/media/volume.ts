import path from 'node:path';

/**
 * Resolve the mounted media volume. Production intentionally fails closed when
 * no persistent mount is configured, rather than silently writing uploads to /tmp.
 */
export function getMediaVolumeRoot(): string {
  const configuredPath = process.env.VOLUME_STORAGE_PATH?.trim();
  if (process.env.NODE_ENV === 'production' && !configuredPath) {
    throw new Error('VOLUME_STORAGE_PATH must point to a mounted persistent volume.');
  }

  return path.resolve(configuredPath || path.join(process.cwd(), '.local-media'));
}
