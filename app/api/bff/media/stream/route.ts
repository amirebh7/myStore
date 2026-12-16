import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { getMediaVolumeRoot } from '../../../../../lib/media/volume.ts';

export const runtime = 'nodejs';

const SAFE_RELATIVE_FILE_RE = /^(images|videos|catalogs)\/[a-zA-Z0-9._-]+\.(?:avif|gif|jpe?g|mp4|pdf|png|svg|webp)$/i;
const CONTENT_TYPES: Record<string, string> = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

export async function GET(req: NextRequest) {
  try {
    const fileParam = (req.nextUrl.searchParams.get('file') || '').trim();
    if (
      !fileParam ||
      fileParam.includes('\\') ||
      fileParam.includes('\0') ||
      fileParam.split('/').some((segment) => !segment || segment === '.' || segment === '..') ||
      !SAFE_RELATIVE_FILE_RE.test(fileParam)
    ) {
      return NextResponse.json({ error: 'مسیر یا نام فایل درخواستی نامعتبر است.' }, { status: 400 });
    }

    const baseVolumeDir = getMediaVolumeRoot();
    const resolvedPath = path.resolve(baseVolumeDir, fileParam);
    if (!resolvedPath.startsWith(baseVolumeDir + path.sep)) {
      return NextResponse.json({ error: 'دسترسی به مسیر خارج از والیوم مجاز نیست.' }, { status: 403 });
    }

    const [realBase, realTarget, stat] = await Promise.all([
      fs.realpath(baseVolumeDir),
      fs.realpath(resolvedPath),
      fs.lstat(resolvedPath),
    ]);
    if (
      stat.isSymbolicLink() ||
      !stat.isFile() ||
      !realTarget.startsWith(realBase + path.sep)
    ) {
      return NextResponse.json({ error: 'دسترسی به فایل نامعتبر یا خارج از والیوم مسدود شد.' }, { status: 403 });
    }

    const content = await fs.readFile(realTarget);
    const etag = `"${createHash('sha256').update(content).digest('hex')}"`;
    const baseHeaders = {
      ETag: etag,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-site',
    };
    if (req.headers.get('if-none-match') === etag) {
      return new NextResponse(null, { status: 304, headers: baseHeaders });
    }

    return new NextResponse(content, {
      status: 200,
      headers: {
        ...baseHeaders,
        'Content-Type': CONTENT_TYPES[path.extname(realTarget).toLowerCase()] || 'application/octet-stream',
        'Content-Length': String(content.byteLength),
        'Content-Disposition': 'inline',
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('VOLUME_STORAGE_PATH')) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    return NextResponse.json({ error: 'فایل موردنظر در والیوم پایدار یافت نشد.' }, { status: 404 });
  }
}
