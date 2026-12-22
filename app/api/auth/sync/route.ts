import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../src/db/index.ts';
import { authSessions } from '../../../../src/db/schema.ts';
import { getOrCreateUser } from '../../../../src/db/queries.ts';
import {
  buildBffHttpOnlyCookieHeader,
  isHttpsRequest,
  signBffSessionToken,
} from '../../../../lib/security/rbac-and-storage.ts';
import { savePreviewSession } from '../../../../lib/security/session-store.ts';
import {
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json({ error: csrf.reasonFa }, { status: 403 });
    }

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

    const { adminAuth } = await import('../../../../src/lib/firebase-admin.ts');
    const decoded = await adminAuth.verifyIdToken(token, true);
    const email = (decoded.email || `${decoded.uid}@user.local`).toLowerCase();
    const configuredOwner = process.env.INITIAL_OWNER_EMAIL?.trim().toLowerCase();
    const isVerifiedInitialOwner = Boolean(
      configuredOwner &&
        decoded.email_verified === true &&
        email === configuredOwner
    );

    let dbUser: {
      id: number;
      uid: string;
      email: string;
      phone: string | null;
      fullNameFa: string | null;
      roles: string[];
      allowedWarehouseIds: number[];
    } | null = null;

    const sessionTokenId = `bff_${crypto.randomBytes(24).toString('hex')}`;
    const maxAgeSeconds = 86400;
    const expiresAtDate = new Date(Date.now() + maxAgeSeconds * 1000);
    const ipAddress = extractTrustedClientIp(req);
    const userAgent = (req.headers.get('user-agent') || 'Firebase-Client').slice(0, 140);

    try {
      const synced = await getOrCreateUser(decoded.uid, email, isVerifiedInitialOwner);
      dbUser = {
        id: synced.id,
        uid: synced.uid,
        email: synced.email,
        phone: synced.phone,
        fullNameFa: synced.fullNameFa,
        roles: synced.roles,
        allowedWarehouseIds: synced.allowedWarehouseIds,
      };
      await db.insert(authSessions).values({
        sessionTokenId,
        userId: synced.id,
        phone: decoded.phone_number || synced.phone || email,
        ipAddress,
        userAgent,
        expiresAt: expiresAtDate,
      });
    } catch {
      if (process.env.NODE_ENV === 'production') {
        return NextResponse.json(
          { error: 'خطا در همگام‌سازی حساب کاربری با پایگاه داده.' },
          { status: 503 }
        );
      }
    }

    const resolvedRoles = dbUser?.roles || ['CUSTOMER'];
    if (process.env.NODE_ENV !== 'production') {
      savePreviewSession({
        sessionTokenId,
        uid: decoded.uid,
        email,
        phone: decoded.phone_number || dbUser?.phone || null,
        fullNameFa: dbUser?.fullNameFa || decoded.name || email.split('@')[0],
        roles: resolvedRoles,
        allowedWarehouseIds: dbUser?.allowedWarehouseIds || [],
        expiresAt: expiresAtDate.toISOString(),
      });
    }

    const isHttps = isHttpsRequest(req);
    const signedToken = signBffSessionToken(sessionTokenId, 'bff_session');

    const res = NextResponse.json({
      ok: true,
      user: {
        uid: decoded.uid,
        email,
        phone: decoded.phone_number || dbUser?.phone || null,
        fullNameFa: dbUser?.fullNameFa || decoded.name || email.split('@')[0],
        roles: resolvedRoles,
      },
    });
    res.headers.set(
      'Set-Cookie',
      buildBffHttpOnlyCookieHeader(signedToken, maxAgeSeconds, isHttps)
    );
    return res;
  } catch (error) {
    console.error('Auth sync error:', error);
    return NextResponse.json(
      { error: 'خطا در تایید توکن یا همگام‌سازی کاربر با دیتابیس.' },
      { status: 401 }
    );
  }
}
