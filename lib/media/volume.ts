import { resolveMediaVolumePath } from './resolve-volume-path.mjs';

/** Resolve the durable media volume; production never falls back to container storage. */
export function getMediaVolumeRoot(): string {
  return resolveMediaVolumePath().path;
}
