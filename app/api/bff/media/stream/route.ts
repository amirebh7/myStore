import fs from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const fileParam = req.nextUrl.searchParams.get('file') || '';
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

    const content = await fs.readFile(resolvedPath, 'utf-8');
    return new NextResponse(content, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'فایل مورد نظر در والیوم رانفلر/لیارا یافت نشد.' },
      { status: 404 }
    );
  }
}
