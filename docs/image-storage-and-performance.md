# Image storage and storefront loading

## Runtime image storage

- Storefront and admin components use URLs served by `/api/bff/media/stream`; they no longer import or serve the product/hero photos from `public/` or the JavaScript modules.
- The stream route reads image bytes from `$VOLUME_STORAGE_PATH/images/` and sets a strong ETag plus long-lived immutable caching. The database holds media metadata and product image keys/paths only, never image bytes.
- `npm start` is the production entry point. It defaults `VOLUME_STORAGE_PATH` to `/app/data`; mount the Pod's persistent volume at exactly that path. If using another mount path, set `VOLUME_STORAGE_PATH` to match it. Startup checks that the configured path is on a writable, non-ephemeral mount and fails with instructions instead of silently storing media on container storage. It seeds missing built-in photos as compressed WebP. Do not run the standalone server file directly, because that skips the mount check and seed.
- Existing originals remain in `src/assets/images/` strictly as bootstrap input for a brand-new volume; they are not emitted as public static files or requested by the browser. Once the production volume is backed up and seeded, those bootstrap originals can be removed in a later cleanup if the team chooses to manage initial media outside Git.
- The admin media form now accepts real binary files, rejects mismatched types, limits file size, converts product images to WebP (max 1800px, quality 80), writes the bytes to the volume, and records only metadata in PostgreSQL.

## Loading improvements

- Removed 4 duplicate product image files and 2 unreferenced 1.5 MB PNGs from `public/`.
- Initial product/hero photos are seeded as WebP. Product images below the fold remain lazy-loaded; image `sizes` now describes their actual responsive layout, and hero images use explicit priority/sizes.
- Next's image optimizer emits WebP and caches transformations.

## Performance target

A complete under-2-second load cannot be certified from a local build alone. It depends on the production region/network, database and volume latency, cache warmth, and the real device. Validate with Lighthouse/PageSpeed in the deployed environment and track LCP, INP, CLS, TTFB, and the 75th-percentile results. The changes reduce image transfer and unnecessary public assets, but the target still needs a measured production baseline.
