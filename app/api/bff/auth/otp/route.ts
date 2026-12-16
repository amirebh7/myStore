import { NextRequest, NextResponse } from 'next/server';
import {
  requestOtpForPhone,
  revokeBffSession,
  silentRefreshBffSession,
  verifyOtpAndCreateBffSession,
} from '../../../../../src/db/queries.ts';
import {
  buildBffClearCookieHeader,
  buildBffHttpOnlyCookieHeader,
  isHttpsRequest,
  maskSessionTokenPreview,
  signBffSessionToken,
  verifyBffSessionCookieValue,
} from '../../../../../lib/security/rbac-and-storage.ts';
import { sanitizePublicErrorMessage } from '../../../../../lib/security/bff-actor.ts';
import { readJsonRequest } from '../../../../../lib/validators/api-request.ts';
import { otpRequestSchema } from '../../../../../lib/validators/bff-input-schemas.ts';

function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return '127.0.0.1';
}

export async function POST(req: NextRequest) {
  try {
    // بررسی هدر امنیتی CSRF برای لایه BFF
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

    const parsedBody = await readJsonRequest(req, otpRequestSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data;
    const ipAddress = extractClientIp(req);
    const userAgent = req.headers.get('user-agent') || 'Browser-Client';
    const isHttps = isHttpsRequest(req);

    if (body.action === 'REQUEST_OTP') {
      const result = await requestOtpForPhone({
        rawPhone: String(body.phone || ''),
        smsProvider: body.smsProvider || 'KAVENEGAR',
        ipAddress,
        simulateFloodAttack:
          process.env.NODE_ENV !== 'production' && Boolean(body.simulateFloodAttack),
      });
      const {
        codeHash: _omittedHash,
        sandboxCodePreview: _omittedPreview,
        ...safeOtpRequest
      } = result.otpRequest;
      return NextResponse.json({
        ok: true,
        otpResult: {
          ...result,
          otpRequest: {
            ...safeOtpRequest,
            ...(process.env.NODE_ENV !== 'production' && _omittedPreview
              ? { sandboxCodePreview: _omittedPreview }
              : {}),
          },
        },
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

      const res = NextResponse.json({
        ok: true,
        authenticatedUser: verified.user,
        bffSession: {
          sessionTokenId: maskSessionTokenPreview(verified.session.sessionTokenId),
          expiresAt: verified.session.expiresAt,
          cookieFlags: isHttps
            ? 'HttpOnly; Secure; SameSite=None; Partitioned'
            : 'HttpOnly; SameSite=Lax',
        },
      });

      res.headers.set(
        'Set-Cookie',
        buildBffHttpOnlyCookieHeader(signedToken, 86400, isHttps)
      );
      return res;
    }

    if (body.action === 'SILENT_REFRESH') {
      const cookieVal = req.cookies.get('fg_bff_session')?.value;
      const verifiedTokenId = verifyBffSessionCookieValue(cookieVal);

      if (!verifiedTokenId) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'نشست امضاشده معتبری در کوکی HttpOnly یافت نشد (نوسازی نشست بدون کوکی امضاشده مجاز نیست).',
          },
          { status: 401 }
        );
      }

      const refreshed = await silentRefreshBffSession(verifiedTokenId, ipAddress);
      const signedToken = signBffSessionToken(refreshed.sessionTokenId);

      const res = NextResponse.json({
        ok: true,
        bffSession: {
          ...refreshed,
          sessionTokenId: maskSessionTokenPreview(refreshed.sessionTokenId),
        },
      });
      res.headers.set(
        'Set-Cookie',
        buildBffHttpOnlyCookieHeader(signedToken, 86400, isHttps)
      );
      return res;
    }

    if (body.action === 'LOGOUT_BFF') {
      const cookieVal = req.cookies.get('fg_bff_session')?.value;
      const verifiedTokenId = verifyBffSessionCookieValue(cookieVal);
      if (verifiedTokenId) {
        await revokeBffSession(verifiedTokenId, ipAddress);
      }

      const res = NextResponse.json({
        ok: true,
      });
      res.headers.set('Set-Cookie', buildBffClearCookieHeader(isHttps));
      return res;
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات احراز هویت نامعتبر است.' },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: sanitizePublicErrorMessage(
          error,
          'خطا در پردازش احراز هویت OTP در لایه BFF.'
        ),
      },
      { status: 400 }
    );
  }
}
