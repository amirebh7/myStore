import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '../../../../src/lib/firebase-admin.ts';
import { getOrCreateUser } from '../../../../src/db/queries.ts';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'توکن احراز هویت ارسال نشده است.' },
        { status: 401 }
      );
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return NextResponse.json(
        { error: 'توکن احراز هویت خالی یا نامعتبر است.' },
        { status: 401 }
      );
    }
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await getOrCreateUser(
      decoded.uid,
      decoded.email || `${decoded.uid}@user.local`
    );

    return NextResponse.json({
      ok: true,
      user: dbUser,
    });
  } catch (error) {
    console.error('Auth sync error:', error);
    return NextResponse.json(
      { error: 'خطا در تایید توکن یا همگام‌سازی کاربر با دیتابیس.' },
      { status: 401 }
    );
  }
}
