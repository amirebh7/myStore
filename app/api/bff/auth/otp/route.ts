import { NextRequest, NextResponse } from 'next/server';
import {
  getChapterOneFoundationSnapshot,
  requestOtpForPhone,
  silentRefreshBffSession,
  verifyOtpAndCreateBffSession,
} from '../../../../../src/db/queries.ts';
import {
  buildBffClearCookieHeader,
  buildBffHttpOnlyCookieHeader,
  signBffSessionToken,
  verifyBffSessionCookieValue,
} from '../../../../../lib/security/rbac-and-storage.ts';

function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return '127.0.0.1';
}

export async function POST(req: NextRequest) {
  try {
    // بررسی هدر امنیتی CSRF برای لایه BFF (مطابق دستورالعمل SecureCoder)
    const requestedWith = req.headers.get('x-requested-with');
    if (requestedWith !== 'BFF-Client') {
      return NextResponse.json(
        {
          ok: false,
          error: 'درخواست نامعتبر: هدر امنیتی X-Requested-With لایه BFF ارسال نشده است.',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const ipAddress = extractClientIp(req);
    const userAgent = req.headers.get('user-agent') || 'Browser-Client';

    if (body.action === 'REQUEST_OTP') {
      const result = await requestOtpForPhone({
        rawPhone: String(body.phone || ''),
        smsProvider: body.smsProvider || 'KAVENEGAR',
        ipAddress,
        simulateFloodAttack: Boolean(body.simulateFloodAttack),
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        otpResult: result,
        data: snapshot,
      });
    }

    if (body.action === 'VERIFY_OTP') {
      const verified = await verifyOtpAndCreateBffSession({
        rawPhone: String(body.phone || ''),
        rawCode: String(body.otpCode || ''),
        ipAddress,
        userAgent,
      });

      const signedToken = signBffSessionToken(verified.session.sessionTokenId);
      const snapshot = await getChapterOneFoundationSnapshot();

      const res = NextResponse.json({
        ok: true,
        authenticatedUser: verified.user,
        bffSession: {
          sessionTokenId: verified.session.sessionTokenId,
          expiresAt: verified.session.expiresAt,
          cookieFlags: 'HttpOnly; Secure; SameSite=None; Partitioned',
        },
        data: snapshot,
      });

      res.headers.set('Set-Cookie', buildBffHttpOnlyCookieHeader(signedToken));
      return res;
    }

    if (body.action === 'SILENT_REFRESH') {
      const cookieVal = req.cookies.get('fg_bff_session')?.value;
      const verifiedTokenId =
        verifyBffSessionCookieValue(cookieVal) ||
        String(body.sessionTokenId || '');

      if (!verifiedTokenId) {
        return NextResponse.json(
          {
            ok: false,
            error: 'نشست فعالی در کوکی HttpOnly یا درخواست یافت نشد.',
          },
          { status: 401 }
        );
      }

      const refreshed = await silentRefreshBffSession(verifiedTokenId, ipAddress);
      const signedToken = signBffSessionToken(refreshed.sessionTokenId);
      const snapshot = await getChapterOneFoundationSnapshot();

      const res = NextResponse.json({
        ok: true,
        bffSession: refreshed,
        data: snapshot,
      });
      res.headers.set('Set-Cookie', buildBffHttpOnlyCookieHeader(signedToken));
      return res;
    }

    if (body.action === 'LOGOUT_BFF') {
      const snapshot = await getChapterOneFoundationSnapshot();
      const res = NextResponse.json({
        ok: true,
        data: snapshot,
      });
      res.headers.set('Set-Cookie', buildBffClearCookieHeader());
      return res;
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات احراز هویت نامعتبر است.' },
      { status: 400 }
    );
  } catch (error) {
    const snapshot = await getChapterOneFoundationSnapshot().catch(() => null);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'خطا در پردازش احراز هویت OTP در لایه BFF.',
        data: snapshot,
      },
      { status: 400 }
    );
  }
}
