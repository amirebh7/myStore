import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import { authSessions, users } from '../../../../src/db/schema.ts';
import {
  buildBffClearCookieHeader,
  buildBffHttpOnlyCookieHeader,
  isHttpsRequest,
  signBffSessionToken,
  verifyBffSessionCookieValue,
} from '../../../../lib/security/rbac-and-storage.ts';
import { readJsonRequest } from '../../../../lib/validators/api-request.ts';
import {
  getPreviewSession,
  hasAdminOrStaffRole,
  isAdminConfigured,
  revokePreviewSession,
  savePreviewSession,
  verifyAdminPasscode,
} from '../../../../lib/security/session-store.ts';
import {
  consumeRateLimit,
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const sessionActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('LOGOUT') }),
  z.object({
    action: z.literal('CLAIM_OR_VERIFY_ADMIN'),
    passcode: z.string().trim().min(6).max(256),
  }),
]);

export async function GET(req: NextRequest) {
  try {
    const cookieVal = req.cookies.get('fg_bff_session')?.value;
    if (cookieVal) {
      const tokenId = verifyBffSessionCookieValue(cookieVal, 'bff_session');
      if (tokenId) {
        if (process.env.NODE_ENV !== 'production') {
          const previewSession = getPreviewSession(tokenId);
          if (previewSession) {
            return NextResponse.json({
              ok: true,
              authenticated: true,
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
        }

        try {
          const [sess] = await db
            .select()
            .from(authSessions)
            .where(eq(authSessions.sessionTokenId, tokenId))
            .limit(1);

          if (sess && !sess.isRevoked && sess.expiresAt > new Date()) {
            const [u] = await db
              .select({
                uid: users.uid,
                email: users.email,
                phone: users.phone,
                fullNameFa: users.fullNameFa,
                roles: users.roles,
              })
              .from(users)
              .where(eq(users.id, sess.userId))
              .limit(1);

            if (u) {
              return NextResponse.json({
                ok: true,
                authenticated: true,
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
          const { adminAuth } = await import('../../../../src/lib/firebase-admin.ts');
          const decoded = await adminAuth.verifyIdToken(idToken, true);
          const ownerEmail = (decoded.email || '').toLowerCase();
          const configuredOwner = process.env.INITIAL_OWNER_EMAIL?.trim().toLowerCase();
          const isVerifiedInitialOwner = Boolean(
            configuredOwner &&
              decoded.email_verified === true &&
              ownerEmail === configuredOwner
          );
          let roles = ['CUSTOMER'];
          let fullNameFa = decoded.name || ownerEmail.split('@')[0] || 'کاربر';

          try {
            const [u] = await db
              .select({
                roles: users.roles,
                fullNameFa: users.fullNameFa,
              })
              .from(users)
              .where(eq(users.uid, decoded.uid))
              .limit(1);
            if (u) {
              roles = u.roles;
              fullNameFa = u.fullNameFa || fullNameFa;
            } else if (isVerifiedInitialOwner) {
              roles = ['SUPER_ADMIN'];
            }
          } catch {
            // In production fail closed to CUSTOMER when DB cannot confirm roles
          }

          return NextResponse.json({
            ok: true,
            authenticated: true,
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
          // Invalid or revoked token
        }
      }
    }

    return NextResponse.json({
      ok: true,
      authenticated: false,
      user: null,
    });
  } catch {
    return NextResponse.json({
      ok: true,
      authenticated: false,
      user: null,
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json({ ok: false, error: csrf.reasonFa }, { status: 403 });
    }

    const parsedBody = await readJsonRequest(req, sessionActionSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data;
    const isHttps = isHttpsRequest(req);
    const ipAddress = extractTrustedClientIp(req);

    if (body.action === 'LOGOUT') {
      const cookieVal = req.cookies.get('fg_bff_session')?.value;
      if (cookieVal) {
        const tokenId = verifyBffSessionCookieValue(cookieVal, 'bff_session');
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
      const rateLimit = consumeRateLimit({
        bucket: 'admin-passcode-verify',
        key: ipAddress,
        limit: 5,
        windowMs: 15 * 60 * 1000,
      });
      if (!rateLimit.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: 'تعداد تلاش‌های ورود به پنل مدیریت بیش از حد مجاز است؛ لطفاً بعداً تلاش کنید.',
          },
          { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } }
        );
      }

      if (!isAdminConfigured()) {
        console.error(
          '[auth/session] ADMIN_ACCESS_PASSCODE is missing or shorter than 6 characters.'
        );
        return NextResponse.json(
          {
            ok: false,
            error: 'ورود با رمز مدیریت در تنظیمات سرور (ADMIN_ACCESS_PASSCODE) فعال نشده است.',
          },
          { status: 412 }
        );
      }

      if (!verifyAdminPasscode(body.passcode)) {
        return NextResponse.json(
          { ok: false, error: 'رمز مدیریت واردشده صحیح نیست.' },
          { status: 401 }
        );
      }

      const sessionTokenId = `bff_${crypto.randomBytes(24).toString('hex')}`;
      const maxAgeSeconds = 86400;
      const expiresAtDate = new Date(Date.now() + maxAgeSeconds * 1000);
      const userAgent = (req.headers.get('user-agent') || 'Admin-Console').slice(0, 140);

      let adminUser = {
        uid: 'STAFF-SUPER-01',
        email: 'admin@foolad-gholleh.ir',
        phone: null as string | null,
        fullNameFa: 'مدیرکل فروشگاه فولاد و قله',
        roles: ['SUPER_ADMIN', 'CONTENT_MANAGER', 'WAREHOUSE_MANAGER', 'PRICING_MANAGER'],
        allowedWarehouseIds: [1, 2],
      };

      try {
        const [dbAdmin] = await db
          .select({
            id: users.id,
            uid: users.uid,
            email: users.email,
            phone: users.phone,
            fullNameFa: users.fullNameFa,
            roles: users.roles,
            allowedWarehouseIds: users.allowedWarehouseIds,
          })
          .from(users)
          .where(eq(users.uid, 'STAFF-SUPER-01'))
          .limit(1);

        if (dbAdmin && hasAdminOrStaffRole(dbAdmin.roles)) {
          adminUser = {
            uid: dbAdmin.uid,
            email: dbAdmin.email,
            phone: dbAdmin.phone,
            fullNameFa: dbAdmin.fullNameFa || adminUser.fullNameFa,
            roles: dbAdmin.roles,
            allowedWarehouseIds: dbAdmin.allowedWarehouseIds,
          };
          await db.insert(authSessions).values({
            sessionTokenId,
            userId: dbAdmin.id,
            phone: dbAdmin.phone || dbAdmin.email,
            ipAddress,
            userAgent,
            expiresAt: expiresAtDate,
          });
        } else if (process.env.NODE_ENV === 'production') {
          console.error(
            '[auth/session] Admin record STAFF-SUPER-01 was not found in users table or lacks an admin/staff role.'
          );
          return NextResponse.json(
            { ok: false, error: 'حساب مدیرکل در پایگاه داده یافت نشد.' },
            { status: 412 }
          );
        }
      } catch (dbErr) {
        const errCode =
          typeof dbErr === 'object' && dbErr !== null && 'code' in dbErr
            ? String((dbErr as { code?: unknown }).code ?? '')
            : '';
        const errMsg = dbErr instanceof Error ? dbErr.message : String(dbErr ?? '');
        console.error(
          '[auth/session] Database error during admin session issuance:',
          errCode || 'UNKNOWN',
          errMsg
        );
        if (process.env.NODE_ENV === 'production') {
          return NextResponse.json(
            { ok: false, error: 'عدم دسترسی موقت به پایگاه داده برای صدور نشست مدیریت.' },
            { status: 424 }
          );
        }
      }

      if (process.env.NODE_ENV !== 'production') {
        savePreviewSession({
          sessionTokenId,
          ...adminUser,
          expiresAt: expiresAtDate.toISOString(),
        });
      }

      const signedToken = signBffSessionToken(sessionTokenId, 'bff_session');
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
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err ?? '');
    console.error('[auth/session] Unhandled error:', errMsg);
    if (errMsg.includes('BFF_SESSION_SECRET')) {
      return NextResponse.json(
        {
          ok: false,
          error: 'تنظیم امنیتی BFF_SESSION_SECRET در سرور تعریف نشده یا کمتر از ۱۶ کاراکتر است.',
        },
        { status: 412 }
      );
    }
    return NextResponse.json(
      { ok: false, error: 'خطا در مدیریت نشست کاربری.' },
      { status: 500 }
    );
  }
}
