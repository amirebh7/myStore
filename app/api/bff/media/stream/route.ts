import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { NextRequest, NextResponse } from 'next/server';
import { getMediaVolumeRoot } from '../../../../../lib/media/volume.ts';

export const runtime = 'nodejs';

// پسوند SVG برای جلوگیری از Stored XSS به‌صورت inline سرویس‌دهی نمی‌شود
const SAFE_RELATIVE_FILE_RE = /^(images|videos|catalogs)\/[a-zA-Z0-9._-]+\.(?:avif|gif|jpe?g|mp4|pdf|png|webp)$/i;
const CONTENT_TYPES: Record<string, string> = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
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

    const ext = path.extname(realTarget).toLowerCase();
    const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
    const baseHeaders: Record<string, string> = {
      ETag: etag,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-site',
      'Accept-Ranges': 'bytes',
      ...(ext === '.pdf' ? { 'Content-Security-Policy': "default-src 'none'; sandbox" } : {}),
    };

    if (req.headers.get('if-none-match') === etag) {
      return new NextResponse(null, { status: 304, headers: baseHeaders });
    }

    const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';
    const rangeHeader = req.headers.get('range');
    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader.trim())) {
      const [startStr, endStr] = rangeHeader.trim().slice(6).split('-');
      const start = startStr ? Number.parseInt(startStr, 10) : 0;
      const end = endStr ? Math.min(Number.parseInt(endStr, 10), stat.size - 1) : stat.size - 1;
      if (
        Number.isFinite(start) &&
        Number.isFinite(end) &&
        start >= 0 &&
        end >= start &&
        start < stat.size
      ) {
        const chunkLen = end - start + 1;
        const stream = Readable.toWeb(
          createReadStream(realTarget, { start, end })
        ) as ReadableStream<Uint8Array>;
        return new NextResponse(stream, {
          status: 206,
          headers: {
            ...baseHeaders,
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Content-Length': String(chunkLen),
            'Content-Disposition': 'inline',
          },
        });
      }
      return new NextResponse(null, {
        status: 416,
        headers: {
          ...baseHeaders,
          'Content-Range': `bytes */${stat.size}`,
        },
      });
    }

    const stream = Readable.toWeb(createReadStream(realTarget)) as ReadableStream<Uint8Array>;
    return new NextResponse(stream, {
      status: 200,
      headers: {
        ...baseHeaders,
        'Content-Type': contentType,
        'Content-Length': String(stat.size),
        'Content-Disposition': 'inline',
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('VOLUME_STORAGE_PATH')) {
      return NextResponse.json({ error: 'مسیر ذخیره‌سازی رسانه پیکربندی نشده است.' }, { status: 503 });
    }
    return NextResponse.json({ error: 'فایل موردنظر در والیوم پایدار یافت نشد.' }, { status: 404 });
  }
}
