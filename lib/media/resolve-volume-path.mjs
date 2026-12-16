import fs from 'node:fs';
import path from 'node:path';

const CONFIGURED_PATH_KEYS = [
  'VOLUME_STORAGE_PATH',
  'RAILWAY_VOLUME_MOUNT_PATH',
  'RENDER_DISK_MOUNT_PATH',
  'MEDIA_VOLUME_PATH',
];

const COMMON_VOLUME_MOUNT_PATHS = [
  '/data',
  '/mnt/data',
  '/mnt/storage',
  '/app/data',
  '/app/storage',
  '/app/media',
  '/storage',
  '/var/data',
  '/var/lib/data',
  '/media',
];

const NON_PERSISTENT_FILESYSTEMS = new Set([
  'cgroup',
  'cgroup2',
  'devtmpfs',
  'overlay',
  'proc',
  'ramfs',
  'sysfs',
  'tmpfs',
]);

function unescapeMountPath(mountPath) {
  return mountPath.replace(/\\(\\d{3})/g, (_, octal) =>
    String.fromCharCode(Number.parseInt(octal, 8))
  );
}

function parseMountInfo(mountInfo) {
  return mountInfo
    .split('\n')
    .map((line) => {
      const separatorIndex = line.indexOf(' - ');
      if (separatorIndex < 0) return null;
      const mountFields = line.slice(0, separatorIndex).split(' ');
      const filesystemFields = line.slice(separatorIndex + 3).split(' ');
      const mountPath = mountFields[4];
      const filesystemType = filesystemFields[0];
      if (!mountPath || !filesystemType) return null;
      return {
        mountPath: path.resolve(unescapeMountPath(mountPath)),
        filesystemType,
      };
    })
    .filter(Boolean);
}

function getMountInfoText() {
  try {
    return fs.readFileSync('/proc/self/mountinfo', 'utf8');
  } catch {
    return '';
  }
}

function isWritableDirectory(directoryPath) {
  try {
    if (!fs.statSync(directoryPath).isDirectory()) return false;
    fs.accessSync(directoryPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function findPersistentMountAtPath(targetPath, mounts) {
  const resolvedTarget = path.resolve(targetPath);
  return mounts
    .filter(({ mountPath, filesystemType }) =>
      mountPath === resolvedTarget &&
      !NON_PERSISTENT_FILESYSTEMS.has(filesystemType)
    )
    .sort((a, b) => b.mountPath.length - a.mountPath.length)
    .find(({ mountPath }) => isWritableDirectory(mountPath));
}

/** Resolve a persistent media volume, discovering common container mount paths if needed. */
export function resolveMediaVolumePath({
  env = process.env,
  cwd = process.cwd(),
  mountInfo = getMountInfoText(),
  candidateMountPaths = COMMON_VOLUME_MOUNT_PATHS,
} = {}) {
  for (const key of CONFIGURED_PATH_KEYS) {
    const configuredPath = env[key]?.trim();
    if (configuredPath) {
      const resolvedPath = path.resolve(configuredPath);
      if (env.NODE_ENV === 'production') {
        const persistentMount = findPersistentMountAtPath(
          resolvedPath,
          parseMountInfo(mountInfo)
        );
        if (!persistentMount) {
          throw new Error(
            `${key}=${resolvedPath} is not itself a writable persistent volume mount point. ` +
            `Mount a persistent volume at ${resolvedPath} (recommended: /app/data) and set ${key} to that mount path.`
          );
        }
      }
      return {
        path: resolvedPath,
        source: key,
        autoDetected: false,
      };
    }
  }

  if (env.NODE_ENV !== 'production') {
    return {
      path: path.resolve(cwd, '.local-media'),
      source: 'development default',
      autoDetected: false,
    };
  }

  const mounts = parseMountInfo(mountInfo);
  for (const candidate of candidateMountPaths) {
    const resolvedCandidate = path.resolve(candidate);
    const mount = mounts.find((entry) => entry.mountPath === resolvedCandidate);
    if (
      mount &&
      !NON_PERSISTENT_FILESYSTEMS.has(mount.filesystemType) &&
      isWritableDirectory(resolvedCandidate)
    ) {
      return {
        path: resolvedCandidate,
        source: `auto-detected ${mount.filesystemType} mount`,
        autoDetected: true,
      };
    }
  }

  throw new Error(
    'VOLUME_STORAGE_PATH is not set and no writable persistent volume was found at a supported mount path. ' +
    'Mount a persistent disk (for example at /data) and set VOLUME_STORAGE_PATH=/data.'
  );
}
