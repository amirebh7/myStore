import fs from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';

const SAFE_RELATIVE_FILE_RE = /^(images|videos|catalogs)\/[a-zA-Z0-9._-]+$/;

export async function GET(req: NextRequest) {
  try {
    const fileParam = (req.nextUrl.searchParams.get('file') || '').trim();
    if (
      !fileParam ||
      fileParam.includes('\0') ||
      fileParam.includes('..') ||
      !SAFE_RELATIVE_FILE_RE.test(fileParam)
    ) {
      return NextResponse.json(
        { error: 'مسیر یا نام فایل درخواستی نامعتبر است.' },
        { status: 403 }
      );
    }

    const baseVolumeDir = path.resolve(
      process.env.VOLUME_STORAGE_PATH || '/tmp/foolad_gholleh_volume'
    );

    const resolvedPath = path.resolve(baseVolumeDir, fileParam);
    // قرنطینه کامل مسیر جهت جلوگیری از Path Traversal
    if (!resolvedPath.startsWith(baseVolumeDir + path.sep)) {
      return NextResponse.json(
        { error: 'دسترسی به مسیر خارج از والیوم مجاز نیست.' },
        { status: 403 }
      );
    }

    // بررسی عدم خروج از طریق Symlink (Realpath Confinement)
    const [realBase, realTarget, stat] = await Promise.all([
      fs.realpath(baseVolumeDir),
      fs.realpath(resolvedPath),
      fs.lstat(resolvedPath),
    ]);

    if (stat.isSymbolicLink() || !stat.isFile() || !realTarget.startsWith(realBase + path.sep)) {
      return NextResponse.json(
        { error: 'دسترسی به فایل نامعتبر یا خارج از والیوم قرنطینه‌شده مسدود شد.' },
        { status: 403 }
      );
    }

    const content = await fs.readFile(realTarget, 'utf-8');
    return new NextResponse(content, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'inline',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'فایل مورد نظر در والیوم رانفلر/لیارا یافت نشد.' },
      { status: 404 }
    );
  }
}
