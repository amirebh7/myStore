import { NextRequest, NextResponse } from 'next/server';
import {
  getChapterOneFoundationSnapshot,
  seedChapterOneFoundation,
  simulateSilentReservation,
} from '../../../src/db/queries.ts';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../lib/security/bff-actor.ts';
import { verifyBffCsrfHeaders } from '../../../lib/security/request-guards.ts';

export async function GET(req: NextRequest) {
  try {
    await requireBffStaffActor(req);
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
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: csrf.reasonFa || 'درخواست نامعتبر: هدر امنیتی X-Requested-With لایه BFF الزامی است.',
        },
        { status: 403 }
      );
    }

    const { actorUid } = await requireBffStaffActor(req);
    const body = await req.json();

    if (body.action === 'RESEED') {
      await requireBffStaffActor(req, 'MANAGE_SYSTEM');
      await seedChapterOneFoundation(actorUid);
    } else if (
      (body.action === 'RESERVE_ONE' || body.action === 'RELEASE_ONE') &&
      typeof body.stockId === 'number'
    ) {
      await requireBffStaffActor(req, 'MANAGE_SYSTEM');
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
