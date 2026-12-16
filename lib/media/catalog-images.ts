export type CatalogImageKey = 'drill' | 'tent' | 'laser' | 'stove' | 'hero' | 'auth';

const CATALOG_IMAGE_FILES: Record<CatalogImageKey, string> = {
  drill: 'images/product-drill-v1.webp',
  tent: 'images/product-tent-v1.webp',
  laser: 'images/product-laser-v1.webp',
  stove: 'images/product-stove-v1.webp',
  hero: 'images/storefront-hero-v1.webp',
  auth: 'images/storefront-auth-v1.webp',
};

export function getVolumeMediaUrl(relativePath: string): string {
  return `/api/bff/media/stream?file=${encodeURIComponent(relativePath)}`;
}

export function getCatalogImageUrl(key: string): string {
  if (key in CATALOG_IMAGE_FILES) {
    return getVolumeMediaUrl(CATALOG_IMAGE_FILES[key as CatalogImageKey]);
  }
  // Allow a media filename from the mounted volume to be assigned as imageKey.
  const normalizedFile = key.replace(/^images\//, '');
  if (/^[a-zA-Z0-9._-]{1,120}\.webp$/i.test(normalizedFile)) {
    return getVolumeMediaUrl(`images/${normalizedFile}`);
  }
  return getVolumeMediaUrl(CATALOG_IMAGE_FILES.drill);
}
