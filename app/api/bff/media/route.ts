import { NextRequest, NextResponse } from 'next/server';
import {
  createDualModeMediaAsset,
  getChapterOneFoundationSnapshot,
} from '../../../../src/db/queries.ts';
import {
  BffAuthenticationError,
  resolveBffActorUid,
} from '../../../../lib/security/bff-actor.ts';

export async function POST(req: NextRequest) {
  try {
    const requestedWith = req.headers.get('x-requested-with');
    if (requestedWith !== 'BFF-Client') {
      return NextResponse.json(
        { ok: false, error: 'هدر امنیتی X-Requested-With لایه BFF الزامی است.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { actorUid } = await resolveBffActorUid(
      req,
      body.actorUid,
      'CONTENT_MANAGER_01'
    );
    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

    const createdAsset = await createDualModeMediaAsset({
      titleFa: String(body.titleFa || 'فایل فنی محصول'),
      originalFileName: String(body.originalFileName || 'document.pdf'),
      mediaCategory: body.mediaCategory || 'TECHNICAL_PDF',
      storageMode: body.storageMode || 'LIARA_RUNFLARE_VOLUME',
      mimeType: String(body.mimeType || 'application/pdf'),
      sizeBytes: Number(body.sizeBytes || 245760),
      sampleContentText: String(
        body.sampleContentText ||
          'محتوای نمونه ذخیره شده روی والیوم پایدار رانفلر / لیارا'
      ),
      actorUid,
      ipAddress,
    });

    const snapshot = await getChapterOneFoundationSnapshot();
    return NextResponse.json({
      ok: true,
      createdAsset,
      data: snapshot,
    });
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'خطا در پردازش آپلود رسانه دوحالته.',
      },
      { status: 400 }
    );
  }
}
