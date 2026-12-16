import fs from 'node:fs/promises';
import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveMediaVolumePath } from '../lib/media/resolve-volume-path.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const seedFiles = [
  ['hero_tools_camping_banner_1796745396290.jpg', 'storefront-hero-v1.webp'],
  ['auth_showcase_tools_camping_1797355205347.jpg', 'storefront-auth-v1.webp'],
  ['product_cordless_impact_drill_1796745391341.jpg', 'product-drill-v1.webp'],
  ['product_alpine_expedition_tent_1796745391079.jpg', 'product-tent-v1.webp'],
  ['product_laser_level_meter_1796745393826.jpg', 'product-laser-v1.webp'],
  ['product_titanium_camping_stove_1796745402291.jpg', 'product-stove-v1.webp'],
];

export async function seedCatalogImages(sourceMode = 'source') {
  const volumeResolution = resolveMediaVolumePath({ cwd: root });
  const volumeRoot = volumeResolution.path;
  if (volumeResolution.autoDetected) {
    console.warn(
      `VOLUME_STORAGE_PATH was not set; using ${volumeRoot} (${volumeResolution.source}). Set VOLUME_STORAGE_PATH explicitly in the pod configuration.`
    );
  }
  if (process.env.NODE_ENV === 'production') {
    const volumeStat = await fs.stat(volumeRoot).catch(() => null);
    if (!volumeStat?.isDirectory()) {
      throw new Error(`Persistent volume directory does not exist or is not mounted: ${volumeRoot}`);
    }
    await fs.access(volumeRoot, fs.constants.W_OK).catch(() => {
      throw new Error(`Persistent volume directory is not writable by the app: ${volumeRoot}`);
    });
  }
  const sourceRoot = sourceMode === 'standalone'
    ? path.join(root, '.next/standalone/.image-seed')
    : path.join(root, 'src/assets/images');
  const imageTarget = path.join(volumeRoot, 'images');

  await fs.mkdir(imageTarget, { recursive: true });
  let copied = 0;
  for (const [sourceName, targetName] of seedFiles) {
    const sourcePath = path.join(sourceRoot, sourceMode === 'standalone' ? targetName : sourceName);
    const targetPath = path.join(imageTarget, targetName);
    try {
      await fs.access(targetPath);
      continue;
    } catch {
      // Seed only missing files. Existing volume assets are never overwritten at boot.
    }
    const data = sourceMode === 'standalone'
      ? await fs.readFile(sourcePath)
      : await sharp(sourcePath)
          .rotate()
          .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 80, effort: 5 })
          .toBuffer();
    await fs.writeFile(targetPath, data, { flag: 'wx' });
    copied += 1;
  }
  console.log(`Persistent media volume ready at ${volumeRoot}; seeded ${copied} missing catalog images.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await seedCatalogImages(process.argv.includes('--standalone') ? 'standalone' : 'source');
}
