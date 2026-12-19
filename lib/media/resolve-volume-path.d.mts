export interface MediaVolumeResolution {
  path: string;
  source: string;
  autoDetected: boolean;
}

export interface ResolveMediaVolumeOptions {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  mountInfo?: string;
  candidateMountPaths?: string[];
}

export function resolveMediaVolumePath(
  options?: ResolveMediaVolumeOptions
): MediaVolumeResolution;
