import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import path from 'node:path';
import {
  createDualModeMediaAsset,
  getChapterOneFoundationSnapshot,
} from '../../../../src/db/queries.ts';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';

export async function POST(req: NextRequest) {
  try {
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json(
        { ok: false, error: csrf.reasonFa || 'هدر امنیتی X-Requested-With لایه BFF الزامی است.' },
        { status: 403 }
      );
    }

    const { actorUid } = await requireBffStaffActor(req, 'EDIT_CATALOG');

    if (req.headers.get('content-type')?.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file');
      const titleFa = String(form.get('titleFa') || '').trim();
      const rawCategory = String(form.get('mediaCategory') || '');
      if (!(file instanceof File) || !titleFa || titleFa.length > 120) {
        return NextResponse.json({ ok: false, error: 'عنوان فایل و فایل واقعی برای آپلود الزامی است.' }, { status: 400 });
      }
      if (!['PRODUCT_IMAGE', 'UNBOXING_VIDEO', 'TECHNICAL_PDF'].includes(rawCategory)) {
        return NextResponse.json({ ok: false, error: 'نوع رسانه معتبر نیست.' }, { status: 400 });
      }
      const mediaCategory = rawCategory as 'PRODUCT_IMAGE' | 'UNBOXING_VIDEO' | 'TECHNICAL_PDF';
      const maxBytes = mediaCategory === 'PRODUCT_IMAGE' ? 12 * 1024 * 1024 : mediaCategory === 'UNBOXING_VIDEO' ? 50 * 1024 * 1024 : 25 * 1024 * 1024;
      if (file.size === 0 || file.size > maxBytes) {
        return NextResponse.json({ ok: false, error: `حجم فایل باید کمتر از ${Math.round(maxBytes / 1024 / 1024)} مگابایت باشد.` }, { status: 413 });
      }

      const allowedMimeTypes = mediaCategory === 'PRODUCT_IMAGE'
        ? ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
        : mediaCategory === 'UNBOXING_VIDEO'
          ? ['video/mp4']
          : ['application/pdf'];
      if (!allowedMimeTypes.includes(file.type)) {
        return NextResponse.json({ ok: false, error: 'فرمت فایل با نوع رسانه انتخاب‌شده هم‌خوانی ندارد.' }, { status: 415 });
      }

      const inputBuffer = Buffer.from(await file.arrayBuffer());
      let storedBuffer = inputBuffer;
      const fileBaseName = path.parse(file.name).name || 'media';
      let storedName = file.name;
      let mimeType = file.type;
      if (mediaCategory === 'TECHNICAL_PDF' && inputBuffer.subarray(0, 5).toString() !== '%PDF-') {
        return NextResponse.json({ ok: false, error: 'محتوای فایل PDF معتبر نیست.' }, { status: 400 });
      }
      if (mediaCategory === 'UNBOXING_VIDEO' && inputBuffer.subarray(4, 8).toString() !== 'ftyp') {
        return NextResponse.json({ ok: false, error: 'محتوای MP4 معتبر نیست.' }, { status: 400 });
      }
      if (mediaCategory === 'PRODUCT_IMAGE') {
        try {
          storedBuffer = await sharp(inputBuffer, { limitInputPixels: 40_000_000 })
            .rotate()
            .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 80, effort: 5 })
            .toBuffer();
        } catch {
          return NextResponse.json({ ok: false, error: 'تصویر قابل‌خواندن نیست یا فایل تصویر معتبر نیست.' }, { status: 400 });
        }
        storedName = `${fileBaseName}.webp`;
        mimeType = 'image/webp';
      } else {
        storedName = `${fileBaseName}.${mediaCategory === 'TECHNICAL_PDF' ? 'pdf' : 'mp4'}`;
      }

      const ipAddress = extractTrustedClientIp(req);
      const createdAsset = await createDualModeMediaAsset({
        titleFa,
        originalFileName: storedName,
        mediaCategory,
        storageMode: 'LIARA_RUNFLARE_VOLUME',
        mimeType,
        sizeBytes: storedBuffer.byteLength,
        sampleContentText: '',
        fileBuffer: storedBuffer,
        actorUid,
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({ ok: true, createdAsset, data: snapshot });
    }

    return NextResponse.json({ ok: false, error: 'ارسال فایل باید به‌صورت multipart/form-data باشد.' }, { status: 415 });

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
        error: sanitizePublicErrorMessage(
          error,
          'خطا در پردازش آپلود رسانه دوحالته.'
        ),
      },
      { status: 400 }
    );
  }
}
