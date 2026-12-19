import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'src/assets/images');
const outputDir = path.join(root, '.next/standalone/.image-seed');
const files = [
  ['hero_tools_camping_banner_1796745396290.jpg', 'storefront-hero-v1.webp'],
  ['auth_showcase_tools_camping_1797355205347.jpg', 'storefront-auth-v1.webp'],
  ['product_cordless_impact_drill_1796745391341.jpg', 'product-drill-v1.webp'],
  ['product_alpine_expedition_tent_1796745391079.jpg', 'product-tent-v1.webp'],
  ['product_laser_level_meter_1796745393826.jpg', 'product-laser-v1.webp'],
  ['product_titanium_camping_stove_1796745402291.jpg', 'product-stove-v1.webp'],
];

await fs.mkdir(outputDir, { recursive: true });
for (const [sourceName, outputName] of files) {
  const optimized = await sharp(path.join(sourceDir, sourceName))
    .rotate()
    .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80, effort: 5 })
    .toBuffer();
  await fs.writeFile(path.join(outputDir, outputName), optimized);
}
console.log(`Prepared ${files.length} optimized WebP image seeds in ${outputDir}.`);
