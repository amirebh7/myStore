import { NextRequest, NextResponse } from 'next/server';
import {
  getChapterOneFoundationSnapshot,
  seedChapterOneFoundation,
  simulateSilentReservation,
} from '../../../src/db/queries.ts';
import { adminAuth } from '../../../src/lib/firebase-admin.ts';

async function resolveActorUid(req: NextRequest, fallback = 'GUEST_INSPECTOR') {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.split('Bearer ')[1];
      const decoded = await adminAuth.verifyIdToken(token);
      return decoded.email || decoded.uid;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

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
        error:
          error instanceof Error
            ? error.message
            : 'خطا در خواندن داده‌های پایه فصل ۱ از دیتابیس.',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const actorUid = await resolveActorUid(req, 'CHAPTER1_TESTER');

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
    console.error('POST /api/foundation error:', error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'خطا در اجرای عملیات دیتابیس.',
      },
      { status: 400 }
    );
  }
}
