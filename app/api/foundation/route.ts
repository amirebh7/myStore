import { NextRequest, NextResponse } from 'next/server';
import {
  getChapterOneFoundationSnapshot,
  seedChapterOneFoundation,
  simulateSilentReservation,
} from '../../../src/db/queries.ts';
import {
  BffAuthenticationError,
  resolveBffActorUid,
  sanitizePublicErrorMessage,
} from '../../../lib/security/bff-actor.ts';

export async function GET() {
  try {
    const snapshot = await getChapterOneFoundationSnapshot();
    return NextResponse.json({
      ok: true,
      data: snapshot,
    });
  } catch (error) {
    console.error('GET /api/foundation error:', error);
    return NextResponse.json(
      {
        ok: false,
        error: sanitizePublicErrorMessage(
          error,
          'خطا در خواندن داده‌های پایه فصل ۱ از دیتابیس.'
        ),
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const requestedWith = req.headers.get('x-requested-with');
    if (requestedWith !== 'BFF-Client') {
      return NextResponse.json(
        {
          ok: false,
          error: 'درخواست نامعتبر: هدر امنیتی X-Requested-With لایه BFF الزامی است.',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { actorUid } = await resolveBffActorUid(
      req,
      body.actorUid,
      'CHAPTER1_TESTER'
    );

    if (body.action === 'RESEED') {
      await seedChapterOneFoundation(actorUid);
    } else if (
      (body.action === 'RESERVE_ONE' || body.action === 'RELEASE_ONE') &&
      typeof body.stockId === 'number'
    ) {
      await simulateSilentReservation(body.stockId, body.action, actorUid);
    } else {
      return NextResponse.json(
        { ok: false, error: 'عملیات درخواستی نامعتبر است.' },
        { status: 400 }
      );
    }

    const snapshot = await getChapterOneFoundationSnapshot();
    return NextResponse.json({
      ok: true,
      data: snapshot,
    });
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    console.error('POST /api/foundation error:', error);
    return NextResponse.json(
      {
        ok: false,
        error: sanitizePublicErrorMessage(error, 'خطا در اجرای عملیات دیتابیس.'),
      },
      { status: 400 }
    );
  }
}
