import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { authSessions, users } from '../../../../src/db/schema.ts';
import { adminAuth } from '../../../../src/lib/firebase-admin.ts';
import {
  buildBffClearCookieHeader,
  buildBffHttpOnlyCookieHeader,
  isHttpsRequest,
  signBffSessionToken,
  verifyBffSessionCookieValue,
} from '../../../../lib/security/rbac-and-storage.ts';
import { z } from 'zod';
import { readJsonRequest } from '../../../../lib/validators/api-request.ts';
import {
  claimFirstRunAdminPasscode,
  getPreviewSession,
  hasAdminOrStaffRole,
  isAdminConfigured,
  revokePreviewSession,
  savePreviewSession,
  verifyAdminPasscode,
} from '../../../../lib/security/session-store.ts';

const sessionActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('LOGOUT') }),
  z.object({ action: z.literal('CLAIM_OR_VERIFY_ADMIN'), passcode: z.string().trim().min(6).max(256) }),
]);

export async function GET(req: NextRequest) {
  try {
    const cookieVal = req.cookies.get('fg_bff_session')?.value;
    if (cookieVal) {
      const tokenId = verifyBffSessionCookieValue(cookieVal);
      if (tokenId) {
        const previewSession = getPreviewSession(tokenId);
        if (previewSession) {
          return NextResponse.json({
            ok: true,
            authenticated: true,
            adminPasscodeConfigured: isAdminConfigured(),
            user: {
              uid: previewSession.uid,
              email: previewSession.email,
              phone: previewSession.phone,
              fullNameFa: previewSession.fullNameFa,
              roles: previewSession.roles,
              isAdmin: hasAdminOrStaffRole(previewSession.roles),
            },
          });
        }

        try {
          const [sess] = await db
            .select()
            .from(authSessions)
            .where(eq(authSessions.sessionTokenId, tokenId))
            .limit(1);

          if (sess && !sess.isRevoked && sess.expiresAt > new Date()) {
            const [u] = await db
              .select()
              .from(users)
              .where(eq(users.id, sess.userId))
              .limit(1);

            if (u) {
              return NextResponse.json({
                ok: true,
                authenticated: true,
                adminPasscodeConfigured: isAdminConfigured(),
                user: {
                  uid: u.uid,
                  email: u.email,
                  phone: u.phone,
                  fullNameFa: u.fullNameFa || u.email.split('@')[0],
                  roles: u.roles,
                  isAdmin: hasAdminOrStaffRole(u.roles),
                },
              });
            }
          }
        } catch {
          // DB unavailable fallback
        }
      }
    }

    const authHeader = req.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const idToken = authHeader.slice('Bearer '.length).trim();
      if (idToken) {
        try {
          const decoded = await adminAuth.verifyIdToken(idToken);
          const ownerEmail = (decoded.email || '').toLowerCase();
          let roles = ownerEmail === 'fjejccm42@gmail.com' ? ['SUPER_ADMIN'] : ['CUSTOMER'];
          let fullNameFa = decoded.name || ownerEmail.split('@')[0] || 'کاربر';

          try {
            const [u] = await db
              .select()
              .from(users)
              .where(eq(users.uid, decoded.uid))
              .limit(1);
            if (u) {
              roles = u.roles;
              fullNameFa = u.fullNameFa || fullNameFa;
            }
          } catch {
            // DB unavailable fallback
          }

          return NextResponse.json({
            ok: true,
            authenticated: true,
            adminPasscodeConfigured: isAdminConfigured(),
            user: {
              uid: decoded.uid,
              email: ownerEmail,
              phone: decoded.phone_number || null,
              fullNameFa,
              roles,
              isAdmin: hasAdminOrStaffRole(roles),
            },
          });
        } catch {
          // Invalid token
        }
      }
    }

    return NextResponse.json({
      ok: true,
      authenticated: false,
      adminPasscodeConfigured: isAdminConfigured(),
      user: null,
    });
  } catch {
    return NextResponse.json({
      ok: true,
      authenticated: false,
      adminPasscodeConfigured: isAdminConfigured(),
      user: null,
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsedBody = await readJsonRequest(req, sessionActionSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data;
    const isHttps = isHttpsRequest(req);

    if (body.action === 'LOGOUT') {
      const cookieVal = req.cookies.get('fg_bff_session')?.value;
      if (cookieVal) {
        const tokenId = verifyBffSessionCookieValue(cookieVal);
        if (tokenId) {
          revokePreviewSession(tokenId);
          try {
            await db
              .update(authSessions)
              .set({ isRevoked: true })
              .where(eq(authSessions.sessionTokenId, tokenId));
          } catch {
            // Ignore DB unavailable
          }
        }
      }
      const res = NextResponse.json({ ok: true });
      res.headers.set('Set-Cookie', buildBffClearCookieHeader(isHttps));
      return res;
    }

    if (body.action === 'CLAIM_OR_VERIFY_ADMIN') {
      const passcode = body.passcode;

      if (!isAdminConfigured()) {
        claimFirstRunAdminPasscode(passcode);
      } else if (!verifyAdminPasscode(passcode)) {
        return NextResponse.json(
          { ok: false, error: 'رمز مدیریت واردشده صحیح نیست.' },
          { status: 401 }
        );
      }

      const sessionTokenId = `bff_${crypto.randomBytes(18).toString('hex')}`;
      const maxAgeSeconds = 86400;
      const adminUser = {
        uid: 'STAFF-SUPER-01',
        email: 'admin@foolad-gholleh.ir',
        phone: '09121112233',
        fullNameFa: 'مدیرکل فروشگاه فولاد و قله',
        roles: ['SUPER_ADMIN', 'CONTENT_MANAGER', 'WAREHOUSE_MANAGER', 'PRICING_MANAGER'],
        allowedWarehouseIds: [1, 2],
      };

      savePreviewSession({
        sessionTokenId,
        ...adminUser,
        expiresAt: new Date(Date.now() + maxAgeSeconds * 1000).toISOString(),
      });

      const signedToken = signBffSessionToken(sessionTokenId);
      const res = NextResponse.json({
        ok: true,
        user: {
          ...adminUser,
          isAdmin: true,
        },
        messageFa: 'دسترسی پنل مدیریت با موفقیت فعال شد.',
      });
      res.headers.set(
        'Set-Cookie',
        buildBffHttpOnlyCookieHeader(signedToken, maxAgeSeconds, isHttps)
      );
      return res;
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات نامعتبر است.' },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'خطا در مدیریت نشست کاربری.' },
      { status: 500 }
    );
  }
}
