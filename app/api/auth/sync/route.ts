import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '../../../../src/lib/firebase-admin.ts';
import { getOrCreateUser } from '../../../../src/db/queries.ts';
import {
  buildBffHttpOnlyCookieHeader,
  isHttpsRequest,
  signBffSessionToken,
} from '../../../../lib/security/rbac-and-storage.ts';
import { savePreviewSession } from '../../../../lib/security/session-store.ts';

const INITIAL_OWNER_EMAIL = 'fjejccm42@gmail.com';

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
    const email = (decoded.email || `${decoded.uid}@user.local`).toLowerCase();
    const isOwner = email === INITIAL_OWNER_EMAIL;

    let dbUser: {
      uid: string;
      email: string;
      phone: string | null;
      fullNameFa: string | null;
      roles: string[];
      allowedWarehouseIds: number[];
    } | null = null;

    try {
      const synced = await getOrCreateUser(decoded.uid, email);
      dbUser = synced;
    } catch {
      // Graceful fallback when Cloud SQL socket is not attached
    }

    const resolvedRoles = dbUser?.roles || (isOwner ? ['SUPER_ADMIN', 'CONTENT_MANAGER', 'WAREHOUSE_MANAGER', 'PRICING_MANAGER'] : ['CUSTOMER']);
    const sessionTokenId = `bff_${crypto.randomBytes(18).toString('hex')}`;
    const maxAgeSeconds = 86400;

    savePreviewSession({
      sessionTokenId,
      uid: decoded.uid,
      email,
      phone: decoded.phone_number || dbUser?.phone || null,
      fullNameFa: dbUser?.fullNameFa || decoded.name || email.split('@')[0],
      roles: resolvedRoles,
      allowedWarehouseIds: dbUser?.allowedWarehouseIds || (isOwner ? [1, 2] : []),
      expiresAt: new Date(Date.now() + maxAgeSeconds * 1000).toISOString(),
    });

    const isHttps = isHttpsRequest(req);
    const signedToken = signBffSessionToken(sessionTokenId);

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
