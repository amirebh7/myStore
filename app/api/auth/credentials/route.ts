import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { auditLogs, authSessions, users } from '../../../../src/db/schema.ts';
import {
  normalizePersianDigits,
  validateIranianMobile,
} from '../../../../lib/validators/iranian-zod.ts';
import {
  buildBffHttpOnlyCookieHeader,
  isHttpsRequest,
  maskSessionTokenPreview,
  signBffSessionToken,
} from '../../../../lib/security/rbac-and-storage.ts';
import {
  findPreviewUser,
  hashPasswordScrypt,
  savePreviewSession,
  savePreviewUser,
  verifyPasswordScrypt,
} from '../../../../lib/security/session-store.ts';
import {
  consumeRateLimit,
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENERIC_LOGIN_ERROR_FA = 'شماره موبایل/ایمیل یا رمز عبور نادرست است.';
const DUMMY_PASSWORD_HASH = hashPasswordScrypt(crypto.randomBytes(24).toString('hex'));

const credentialsSchema = z.object({
  action: z.enum(['REGISTER', 'LOGIN']),
  fullNameFa: z.string().trim().optional(),
  identifier: z.string().trim().min(4, 'شماره موبایل یا ایمیل را وارد کنید.').max(160),
  password: z
    .string()
    .min(6, 'رمز عبور باید حداقل ۶ کاراکتر باشد.')
    .max(128, 'طول رمز عبور بیش از حد مجاز است.'),
  rememberMe: z.boolean().optional(),
  acceptedTerms: z.boolean().optional(),
});

function isDbConnectivityError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EACCES|ENOENT|\/cloudsql\/|connection terminated|timeout expired|password authentication failed/i.test(
    msg
  );
}

export async function POST(req: NextRequest) {
  try {
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json({ ok: false, error: csrf.reasonFa }, { status: 403 });
    }

    const ipAddress = extractTrustedClientIp(req);
    const ipLimit = consumeRateLimit({
      bucket: 'auth-credentials-ip',
      key: ipAddress,
      limit: 20,
      windowMs: 10 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: 'تعداد تلاش‌های احراز هویت بیش از حد مجاز است؛ لطفاً چند دقیقه بعد دوباره تلاش کنید.',
        },
        { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } }
      );
    }

    const rawBody = await req.json();
    const parsed = credentialsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || 'اطلاعات واردشده معتبر نیست.',
        },
        { status: 400 }
      );
    }

    const { action, fullNameFa, identifier, password, rememberMe, acceptedTerms } =
      parsed.data;

    const normalizedIdentifier = normalizePersianDigits(identifier).trim();
    const looksLikePhone = /^[\d+()\s-]+$/.test(normalizedIdentifier);

    let normalizedPhone: string | null = null;
    let normalizedEmail: string | null = null;

    if (looksLikePhone) {
      const mobileCheck = validateIranianMobile(normalizedIdentifier);
      if (!mobileCheck.valid) {
        return NextResponse.json(
          { ok: false, error: mobileCheck.reasonFa },
          { status: 400 }
        );
      }
      normalizedPhone = mobileCheck.normalized;
      normalizedEmail = `${normalizedPhone}@member.foolad-gholleh.ir`;
    } else if (EMAIL_REGEX.test(normalizedIdentifier.toLowerCase())) {
      normalizedEmail = normalizedIdentifier.toLowerCase();
    } else {
      return NextResponse.json(
        {
          ok: false,
          error: 'لطفاً یک شماره موبایل معتبر (09xxxxxxxxx) یا ایمیل صحیح وارد کنید.',
        },
        { status: 400 }
      );
    }

    const lookupKey = normalizedPhone || normalizedEmail!;
    const idLimit = consumeRateLimit({
      bucket: `auth-credentials-${action.toLowerCase()}`,
      key: lookupKey.toLowerCase(),
      limit: action === 'LOGIN' ? 8 : 5,
      windowMs: 10 * 60 * 1000,
    });
    if (!idLimit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: 'تعداد تلاش‌ها برای این حساب بیش از حد مجاز است؛ لطفاً کمی بعد دوباره تلاش کنید.',
        },
        { status: 429, headers: { 'Retry-After': String(idLimit.retryAfterSeconds) } }
      );
    }

    if (action === 'REGISTER') {
      if (!fullNameFa || fullNameFa.trim().length < 3) {
        return NextResponse.json(
          { ok: false, error: 'نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.' },
          { status: 400 }
        );
      }
      if (password.length < 8) {
        return NextResponse.json(
          { ok: false, error: 'برای امنیت بیشتر، رمز عبور ثبت‌نام باید حداقل ۸ کاراکتر باشد.' },
          { status: 400 }
        );
      }
      if (!acceptedTerms) {
        return NextResponse.json(
          {
            ok: false,
            error: 'لطفاً برای تکمیل ثبت‌نام، قوانین و حریم خصوصی فروشگاه را بپذیرید.',
          },
          { status: 400 }
        );
      }
    }

    const userAgent = (req.headers.get('user-agent') || 'Browser-Client').slice(0, 140);
    const isHttps = isHttpsRequest(req);
    const maxAgeSeconds = rememberMe ? 86400 * 14 : 86400;
    const sessionTokenId = `bff_${crypto.randomBytes(24).toString('hex')}`;
    const uid = normalizedPhone
      ? `USER_MOBILE_${normalizedPhone}`
      : `USER_EMAIL_${crypto
          .createHash('sha256')
          .update(normalizedEmail!)
          .digest('hex')
          .slice(0, 16)}`;

    let dbUser: {
      id: number;
      uid: string;
      email: string;
      phone: string | null;
      fullNameFa: string | null;
      roles: string[];
      allowedWarehouseIds: number[];
    } | null = null;

    const isProd = process.env.NODE_ENV === 'production';

    if (action === 'REGISTER') {
      const passwordHash = hashPasswordScrypt(password);

      try {
        const existing = normalizedPhone
          ? await db
              .select({ id: users.id })
              .from(users)
              .where(eq(users.phone, normalizedPhone))
              .limit(1)
          : await db
              .select({ id: users.id })
              .from(users)
              .where(eq(users.email, normalizedEmail!))
              .limit(1);

        if (existing[0]) {
          return NextResponse.json(
            {
              ok: false,
              error:
                'امکان تکمیل ثبت‌نام با این مشخصات وجود ندارد؛ اگر قبلاً حساب ساخته‌اید از بخش ورود اقدام کنید.',
            },
            { status: 409 }
          );
        }

        const [created] = await db
          .insert(users)
          .values({
            uid,
            email: normalizedEmail!,
            phone: normalizedPhone,
            fullNameFa: fullNameFa!.trim(),
            passwordHash,
            roles: ['CUSTOMER'],
            allowedWarehouseIds: [],
            lastLoginAt: new Date(),
          })
          .returning({
            id: users.id,
            uid: users.uid,
            email: users.email,
            phone: users.phone,
            fullNameFa: users.fullNameFa,
            roles: users.roles,
            allowedWarehouseIds: users.allowedWarehouseIds,
          });

        dbUser = created;

        await db.insert(authSessions).values({
          sessionTokenId,
          userId: created.id,
          phone: lookupKey,
          ipAddress,
          userAgent,
          expiresAt: new Date(Date.now() + maxAgeSeconds * 1000),
        });

        await db.insert(auditLogs).values({
          actorUid: created.uid,
          actorRole: 'CUSTOMER',
          action: 'USER_REGISTERED_WITH_CREDENTIALS',
          entityType: 'USER',
          entityId: String(created.id),
          diffJson: {
            identifierType: normalizedPhone ? 'MOBILE' : 'EMAIL',
          },
          ipAddress,
        });
      } catch (dbErr) {
        if (isProd || !isDbConnectivityError(dbErr)) {
          return NextResponse.json(
            {
              ok: false,
              error: isDbConnectivityError(dbErr)
                ? 'سرویس پایگاه داده موقتاً در دسترس نیست.'
                : 'امکان تکمیل ثبت‌نام با این مشخصات وجود ندارد.',
            },
            { status: isDbConnectivityError(dbErr) ? 503 : 409 }
          );
        }
        const existingPreview = findPreviewUser(lookupKey);
        if (existingPreview) {
          return NextResponse.json(
            {
              ok: false,
              error:
                'امکان تکمیل ثبت‌نام با این مشخصات وجود ندارد؛ اگر قبلاً حساب ساخته‌اید از بخش ورود اقدام کنید.',
            },
            { status: 409 }
          );
        }
      }

      if (!isProd && !dbUser) {
        savePreviewUser({
          uid,
          email: normalizedEmail!,
          phone: normalizedPhone,
          fullNameFa: fullNameFa!.trim(),
          passwordHash,
          roles: ['CUSTOMER'],
          allowedWarehouseIds: [],
          createdAt: new Date().toISOString(),
        });
      }
    } else {
      let dbConnected = true;
      try {
        const existing = normalizedPhone
          ? await db
              .select({
                id: users.id,
                uid: users.uid,
                email: users.email,
                phone: users.phone,
                fullNameFa: users.fullNameFa,
                passwordHash: users.passwordHash,
                roles: users.roles,
                allowedWarehouseIds: users.allowedWarehouseIds,
              })
              .from(users)
              .where(eq(users.phone, normalizedPhone))
              .limit(1)
          : await db
              .select({
                id: users.id,
                uid: users.uid,
                email: users.email,
                phone: users.phone,
                fullNameFa: users.fullNameFa,
                passwordHash: users.passwordHash,
                roles: users.roles,
                allowedWarehouseIds: users.allowedWarehouseIds,
              })
              .from(users)
              .where(eq(users.email, normalizedEmail!))
              .limit(1);

        const foundUser = existing[0];
        if (!foundUser || !foundUser.passwordHash) {
          // هم‌ترازی زمانی در نبود کاربر یا نبود هش رمز (fail-closed)
          verifyPasswordScrypt(password, DUMMY_PASSWORD_HASH);
          return NextResponse.json(
            { ok: false, error: GENERIC_LOGIN_ERROR_FA },
            { status: 401 }
          );
        }

        if (!verifyPasswordScrypt(password, foundUser.passwordHash)) {
          return NextResponse.json(
            { ok: false, error: GENERIC_LOGIN_ERROR_FA },
            { status: 401 }
          );
        }

        const [updated] = await db
          .update(users)
          .set({ lastLoginAt: new Date() })
          .where(eq(users.id, foundUser.id))
          .returning({
            id: users.id,
            uid: users.uid,
            email: users.email,
            phone: users.phone,
            fullNameFa: users.fullNameFa,
            roles: users.roles,
            allowedWarehouseIds: users.allowedWarehouseIds,
          });
        dbUser = updated;

        await db.insert(authSessions).values({
          sessionTokenId,
          userId: updated.id,
          phone: lookupKey,
          ipAddress,
          userAgent,
          expiresAt: new Date(Date.now() + maxAgeSeconds * 1000),
        });
      } catch (dbErr) {
        dbConnected = false;
        if (isProd || !isDbConnectivityError(dbErr)) {
          return NextResponse.json(
            { ok: false, error: 'سرویس احراز هویت موقتاً در دسترس نیست.' },
            { status: 503 }
          );
        }
      }

      if (!dbConnected && !isProd) {
        const previewUser = findPreviewUser(lookupKey);
        if (!previewUser || !verifyPasswordScrypt(password, previewUser.passwordHash)) {
          if (!previewUser) {
            verifyPasswordScrypt(password, DUMMY_PASSWORD_HASH);
          }
          return NextResponse.json(
            { ok: false, error: GENERIC_LOGIN_ERROR_FA },
            { status: 401 }
          );
        }

        dbUser = {
          id: 0,
          uid: previewUser.uid,
          email: previewUser.email,
          phone: previewUser.phone,
          fullNameFa: previewUser.fullNameFa,
          roles: previewUser.roles,
          allowedWarehouseIds: previewUser.allowedWarehouseIds,
        };
      }
    }

    const resolvedUser = dbUser || {
      id: 0,
      uid,
      email: normalizedEmail!,
      phone: normalizedPhone,
      fullNameFa:
        fullNameFa?.trim() ||
        (normalizedPhone
          ? `کاربر ${normalizedPhone}`
          : normalizedEmail!.split('@')[0]),
      roles: ['CUSTOMER'],
      allowedWarehouseIds: [],
    };

    if (!isProd) {
      savePreviewSession({
        sessionTokenId,
        uid: resolvedUser.uid,
        email: resolvedUser.email,
        phone: resolvedUser.phone,
        fullNameFa: resolvedUser.fullNameFa || 'کاربر گرامی',
        roles: resolvedUser.roles,
        allowedWarehouseIds: resolvedUser.allowedWarehouseIds,
        expiresAt: new Date(Date.now() + maxAgeSeconds * 1000).toISOString(),
      });
    }

    const signedToken = signBffSessionToken(sessionTokenId, 'bff_session');
    const res = NextResponse.json({
      ok: true,
      action,
      user: resolvedUser,
      bffSession: {
        sessionTokenId: maskSessionTokenPreview(sessionTokenId),
        maxAgeSeconds,
      },
      messageFa:
        action === 'REGISTER'
          ? `حساب کاربری شما با نام «${resolvedUser.fullNameFa}» با موفقیت ایجاد شد.`
          : `خوش آمدید، ${resolvedUser.fullNameFa || 'کاربر گرامی'}! ورود شما با موفقیت انجام شد.`,
    });

    res.headers.set(
      'Set-Cookie',
      buildBffHttpOnlyCookieHeader(signedToken, maxAgeSeconds, isHttps)
    );
    return res;
  } catch (error) {
    console.error('Credentials auth error:', error);
    return NextResponse.json(
      { ok: false, error: 'خطا در پردازش درخواست احراز هویت.' },
      { status: 500 }
    );
  }
}
