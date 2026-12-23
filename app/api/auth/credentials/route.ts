import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { auditLogs, authSessions, otpRequests, users } from '../../../../src/db/schema.ts';
import { requestOtpForPhone } from '../../../../src/db/queries.ts';
import {
  normalizePersianDigits,
  validateIranianMobile,
} from '../../../../lib/validators/iranian-zod.ts';
import {
  buildBffHttpOnlyCookieHeader,
  hashOtpCode,
  isHttpsRequest,
  maskSessionTokenPreview,
  signBffSessionToken,
} from '../../../../lib/security/rbac-and-storage.ts';
import {
  findPreviewUser,
  savePreviewSession,
  verifyPasswordScrypt,
} from '../../../../lib/security/session-store.ts';
import {
  consumeRateLimit,
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';
import { readJsonRequest } from '../../../../lib/validators/api-request.ts';
import {
  isLiveEmailConfigured,
  sendAuthEmail,
} from '../../../../lib/notifications/auth-delivery.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

const credentialsActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('CHECK_IDENTIFIER'),
    identifier: z.string().trim().min(4, 'شماره موبایل یا ایمیل را وارد کنید.').max(160),
  }),
  z.object({
    action: z.literal('LOGIN'),
    identifier: z.string().trim().min(4, 'شماره موبایل یا ایمیل را وارد کنید.').max(160),
    password: z.string().min(1, 'رمز عبور را وارد کنید.').max(128),
  }),
  z.object({
    action: z.literal('EMAIL_RECOVERY'),
    identifier: z.string().trim().min(5, 'ایمیل معتبر وارد کنید.').max(160),
  }),
  z.object({
    action: z.literal('REQUEST_EMAIL_OTP'),
    identifier: z.string().trim().min(5, 'ایمیل معتبر وارد کنید.').max(160),
  }),
  z.object({
    action: z.literal('VERIFY_EMAIL_OTP'),
    identifier: z.string().trim().min(5, 'ایمیل معتبر وارد کنید.').max(160),
    code: z.string().trim().min(4, 'کد تایید ۵ رقمی را وارد کنید.').max(8),
  }),
]);

type ParsedIdentifier =
  | { ok: true; type: 'phone'; normalized: string }
  | { ok: true; type: 'email'; normalized: string }
  | { ok: false; error: string };

function parseIdentifier(raw: string): ParsedIdentifier {
  const cleaned = normalizePersianDigits(raw).trim();
  const looksLikePhone = /^[\d+()\s-]+$/.test(cleaned);
  if (looksLikePhone) {
    const mobile = validateIranianMobile(cleaned);
    if (!mobile.valid) {
      return { ok: false, error: mobile.reasonFa };
    }
    return { ok: true, type: 'phone', normalized: mobile.normalized };
  }
  const lower = cleaned.toLowerCase();
  if (EMAIL_REGEX.test(lower)) {
    return { ok: true, type: 'email', normalized: lower };
  }
  return {
    ok: false,
    error: 'لطفاً یک شماره موبایل معتبر (09xxxxxxxxx) یا ایمیل صحیح وارد کنید.',
  };
}

function generateTempPassword(length = 8): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  return out;
}

function emailOtpChannelKey(email: string): string {
  return `email:${email.toLowerCase()}`;
}

function emailRecoveryChannelKey(email: string): string {
  return `emailpwd:${email.toLowerCase()}`;
}

function buildAdvisoryLockKey(channelKey: string): number {
  return crypto.createHash('sha256').update(channelKey).digest().readInt32BE(0);
}

function describeSafeDbError(err: unknown): string {
  const hasDbEnv = Boolean(
    process.env.DATABASE_URL?.trim() ||
      process.env.POSTGRES_URL?.trim() ||
      (process.env.SQL_HOST?.trim() && process.env.SQL_DB_NAME?.trim())
  );
  if (!hasDbEnv) {
    return 'متغیرهای اتصال دیتابیس (SQL_HOST، SQL_DB_NAME، SQL_USER، SQL_PASSWORD) در تنظیمات سرور ست نشده‌اند.';
  }
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');

  if (code === '42P01' || /relation "users" does not exist/i.test(msg)) {
    return 'جدول users هنوز در دیتابیس ساخته نشده است.';
  }
  if (code === '42703' || /column .* does not exist/i.test(msg)) {
    return 'ستون‌های جدید جدول users (از جمله password_hash) در دیتابیس وجود ندارند.';
  }
  if (code === '28P01' || code === '28000' || /password authentication failed/i.test(msg)) {
    return 'نام کاربری یا رمز عبور اتصال اپلیکیشن به PostgreSQL (SQL_USER / SQL_PASSWORD) نادرست است.';
  }
  if (code === '3D000' || /database .* does not exist/i.test(msg)) {
    return 'نام دیتابیس (SQL_DB_NAME) در سرور PostgreSQL یافت نشد.';
  }
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout/i.test(msg)) {
    return 'امکان برقراری اتصال شبکه با سرور PostgreSQL وجود ندارد (SQL_HOST / SQL_PORT / SQL_SSL را بررسی کنید).';
  }
  return 'سرویس احراز هویت موقتاً در دسترس نیست.';
}

async function issueEmailChallenge(params: {
  email: string;
  kind: 'REGISTER_OTP' | 'RECOVERY_PASSWORD';
  ipAddress: string;
}): Promise<
  | { ok: true; secret: string }
  | { ok: false; status: number; error: string }
> {
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && !isLiveEmailConfigured()) {
    return {
      ok: false,
      status: 412,
      error:
        'سرویس ارسال ایمیل (RESEND_API_KEY + EMAIL_FROM یا SMTP_HOST) در تنظیمات سرور پیکربندی نشده است.',
    };
  }

  const channelKey =
    params.kind === 'REGISTER_OTP'
      ? emailOtpChannelKey(params.email)
      : emailRecoveryChannelKey(params.email);
  const patternName =
    params.kind === 'REGISTER_OTP' ? 'email-register-otp' : 'email-recovery-pwd';
  const ttlMs = params.kind === 'REGISTER_OTP' ? 2 * 60 * 1000 : 10 * 60 * 1000;
  const secret =
    params.kind === 'REGISTER_OTP'
      ? String(crypto.randomInt(10000, 99999))
      : generateTempPassword(8);
  const codeHash = hashOtpCode(secret, channelKey);
  const expiresAt = new Date(Date.now() + ttlMs);
  const lockKey = buildAdvisoryLockKey(channelKey);

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockKey})`);
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
      const recent = await tx
        .select({ id: otpRequests.id })
        .from(otpRequests)
        .where(
          and(
            eq(otpRequests.phone, channelKey),
            gt(otpRequests.createdAt, tenMinutesAgo)
          )
        );

      if (recent.length >= 3) {
        await tx.insert(otpRequests).values({
          phone: channelKey,
          codeHash: 'RATE_LIMITED',
          sandboxCodePreview: 'BLOCKED',
          smsProvider: 'EMAIL',
          patternName,
          ipAddress: params.ipAddress,
          verifyAttempts: 0,
          status: 'BLOCKED',
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        });
        throw new Error('RATE_LIMITED');
      }

      await tx.insert(otpRequests).values({
        phone: channelKey,
        codeHash,
        sandboxCodePreview: isProd ? 'REDACTED' : secret,
        smsProvider: 'EMAIL',
        patternName,
        ipAddress: params.ipAddress,
        verifyAttempts: 0,
        status: 'PENDING',
        expiresAt,
      });

      await tx.insert(auditLogs).values({
        actorUid: params.email,
        actorRole: 'GUEST_EMAIL',
        action:
          params.kind === 'REGISTER_OTP'
            ? 'EMAIL_OTP_DISPATCHED'
            : 'EMAIL_RECOVERY_PASSWORD_DISPATCHED',
        entityType: 'EMAIL_AUTH',
        entityId: params.email,
        diffJson: { kind: params.kind },
        ipAddress: params.ipAddress,
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'RATE_LIMITED') {
      return {
        ok: false,
        status: 429,
        error: 'تعداد درخواست‌های ارسال ایمیل در ۱۰ دقیقه گذشته به سقف مجاز رسیده است.',
      };
    }
    return {
      ok: false,
      status: 424,
      error: 'عدم دسترسی موقت به پایگاه داده برای ثبت درخواست ایمیل.',
    };
  }

  const subject =
    params.kind === 'REGISTER_OTP'
      ? 'کد تایید فروشگاه فولاد و قله'
      : 'رمز عبور یکبار مصرف فروشگاه فولاد و قله';
  const text =
    params.kind === 'REGISTER_OTP'
      ? `کد تایید شما برای ورود یا ثبت‌نام در فروشگاه فولاد و قله:\n\n${secret}\n\nمهلت استفاده: ۲ دقیقه`
      : `رمز عبور یکبار مصرف شما برای ورود به حساب کاربری در فروشگاه فولاد و قله:\n\n${secret}\n\nمهلت استفاده: ۱۰ دقیقه`;

  const delivery = await sendAuthEmail({ to: params.email, subject, text });
  if (isProd && !delivery.sent) {
    return {
      ok: false,
      status: delivery.configured ? 424 : 412,
      error: delivery.reasonFa || 'ارسال ایمیل با خطا مواجه شد.',
    };
  }

  return { ok: true, secret };
}

async function verifyChannelSecret(params: {
  channelKey: string;
  candidateSecret: string;
  ipAddress: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const expectedHash = hashOtpCode(params.candidateSecret, params.channelKey);
  const expectedBuf = Buffer.from(expectedHash, 'utf8');

  return db.transaction(async (tx) => {
    const locked = await tx.execute(
      sql`SELECT id, code_hash, expires_at, verify_attempts FROM otp_requests WHERE phone = ${params.channelKey} AND status = 'PENDING' ORDER BY created_at DESC LIMIT 1 FOR UPDATE`
    );
    const latest = locked.rows[0] as
      | {
          id: number;
          code_hash: string;
          expires_at: Date | string;
          verify_attempts: number;
        }
      | undefined;

    if (!latest) {
      return {
        ok: false as const,
        error: 'کد یا رمز معتبری برای این ایمیل فعال نیست. لطفاً دوباره درخواست دهید.',
      };
    }

    if (new Date() > new Date(latest.expires_at)) {
      await tx
        .update(otpRequests)
        .set({ status: 'EXPIRED' })
        .where(eq(otpRequests.id, Number(latest.id)));
      return { ok: false as const, error: 'مهلت اعتبار کد ارسال‌شده به پایان رسیده است.' };
    }

    const attempts = Number(latest.verify_attempts);
    if (attempts >= 5) {
      await tx
        .update(otpRequests)
        .set({ status: 'BLOCKED' })
        .where(eq(otpRequests.id, Number(latest.id)));
      return {
        ok: false as const,
        error: 'به دلیل ۵ بار ورود اشتباه، کد مسدود شد. لطفاً کد جدید درخواست دهید.',
      };
    }

    const storedBuf = Buffer.from(String(latest.code_hash || ''), 'utf8');
    const matched =
      storedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(storedBuf, expectedBuf);

    if (!matched) {
      const nextAttempts = attempts + 1;
      await tx
        .update(otpRequests)
        .set({
          verifyAttempts: nextAttempts,
          status: nextAttempts >= 5 ? 'BLOCKED' : 'PENDING',
        })
        .where(eq(otpRequests.id, Number(latest.id)));

      await tx.insert(auditLogs).values({
        actorUid: params.channelKey,
        actorRole: 'GUEST_EMAIL',
        action: 'EMAIL_CHALLENGE_VERIFY_FAILED',
        entityType: 'EMAIL_AUTH',
        entityId: String(latest.id),
        diffJson: { attempts: nextAttempts },
        ipAddress: params.ipAddress,
      });

      return {
        ok: false as const,
        error: `کد واردشده نادرست است (تلاش ${nextAttempts} از ۵).`,
      };
    }

    await tx
      .update(otpRequests)
      .set({ status: 'VERIFIED' })
      .where(eq(otpRequests.id, Number(latest.id)));

    return { ok: true as const };
  });
}

async function issueUserCookieResponse(params: {
  user: {
    id: number;
    uid: string;
    email: string;
    phone: string | null;
    fullNameFa: string | null;
    roles: string[];
    allowedWarehouseIds: number[];
  };
  sessionKey: string;
  ipAddress: string;
  userAgent: string;
  isHttps: boolean;
  messageFa: string;
}) {
  const maxAgeSeconds = 86400;
  const sessionTokenId = `bff_${crypto.randomBytes(24).toString('hex')}`;
  const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000);

  if (params.user.id > 0) {
    await db.insert(authSessions).values({
      sessionTokenId,
      userId: params.user.id,
      phone: params.sessionKey,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      expiresAt,
    });
  } else if (process.env.NODE_ENV !== 'production') {
    savePreviewSession({
      sessionTokenId,
      uid: params.user.uid,
      email: params.user.email,
      phone: params.user.phone,
      fullNameFa: params.user.fullNameFa || 'کاربر گرامی',
      roles: params.user.roles,
      allowedWarehouseIds: params.user.allowedWarehouseIds,
      expiresAt: expiresAt.toISOString(),
    });
  }

  const signedToken = signBffSessionToken(sessionTokenId, 'bff_session');
  const res = NextResponse.json({
    ok: true,
    user: {
      uid: params.user.uid,
      email: params.user.email,
      phone: params.user.phone,
      fullNameFa: params.user.fullNameFa,
      roles: params.user.roles,
    },
    bffSession: {
      sessionTokenId: maskSessionTokenPreview(sessionTokenId),
      maxAgeSeconds,
    },
    messageFa: params.messageFa,
  });
  res.headers.set(
    'Set-Cookie',
    buildBffHttpOnlyCookieHeader(signedToken, maxAgeSeconds, params.isHttps)
  );
  return res;
}

export async function POST(req: NextRequest) {
  try {
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json({ ok: false, error: csrf.reasonFa }, { status: 403 });
    }

    const parsedBody = await readJsonRequest(req, credentialsActionSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data;

    const ipAddress = extractTrustedClientIp(req);
    const userAgent = (req.headers.get('user-agent') || 'Browser-Client').slice(0, 140);
    const isHttps = isHttpsRequest(req);
    const isProd = process.env.NODE_ENV === 'production';

    const ipLimit = consumeRateLimit({
      bucket: `auth-cred-${body.action.toLowerCase()}`,
      key: ipAddress,
      limit: body.action === 'CHECK_IDENTIFIER' ? 25 : 20,
      windowMs: 10 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: 'تعداد درخواست‌های احراز هویت بیش از حد مجاز است؛ لطفاً چند دقیقه بعد تلاش کنید.',
        },
        { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } }
      );
    }

    const parsedId = parseIdentifier(body.identifier);
    if (!parsedId.ok) {
      return NextResponse.json({ ok: false, error: parsedId.error }, { status: 400 });
    }

    if (body.action === 'CHECK_IDENTIFIER') {
      const idLimit = consumeRateLimit({
        bucket: 'auth-check-identifier',
        key: parsedId.normalized,
        limit: 12,
        windowMs: 10 * 60 * 1000,
      });
      if (!idLimit.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: 'تعداد بررسی برای این شناسه بیش از حد مجاز است؛ کمی بعد تلاش کنید.',
          },
          { status: 429, headers: { 'Retry-After': String(idLimit.retryAfterSeconds) } }
        );
      }

      let hasPassword = false;
      try {
        const existing =
          parsedId.type === 'phone'
            ? await db
                .select({ passwordHash: users.passwordHash })
                .from(users)
                .where(eq(users.phone, parsedId.normalized))
                .limit(1)
            : await db
                .select({ passwordHash: users.passwordHash })
                .from(users)
                .where(eq(users.email, parsedId.normalized))
                .limit(1);
        hasPassword = Boolean(existing[0]?.passwordHash);
      } catch (dbErr) {
        console.error(
          '[auth/credentials] CHECK_IDENTIFIER DB error:',
          dbErr instanceof Error ? dbErr.message : dbErr
        );
        return NextResponse.json(
          { ok: false, error: describeSafeDbError(dbErr) },
          { status: 424 }
        );
      }

      if (hasPassword) {
        return NextResponse.json({
          ok: true,
          step: 'PASSWORD',
          hasPassword: true,
          identifierType: parsedId.type,
          normalizedIdentifier: parsedId.normalized,
        });
      }

      if (parsedId.type === 'phone') {
        const otpRes = await requestOtpForPhone({
          rawPhone: parsedId.normalized,
          smsProvider: 'KAVENEGAR',
          ipAddress,
        });
        return NextResponse.json({
          ok: true,
          step: 'OTP',
          hasPassword: false,
          identifierType: 'phone',
          normalizedIdentifier: otpRes.normalizedPhone,
          resendSeconds: 120,
          ...(!isProd && otpRes.otpRequest.sandboxCodePreview
            ? { sandboxCodePreview: otpRes.otpRequest.sandboxCodePreview }
            : {}),
        });
      }

      const emailRes = await issueEmailChallenge({
        email: parsedId.normalized,
        kind: 'REGISTER_OTP',
        ipAddress,
      });
      if (!emailRes.ok) {
        return NextResponse.json(
          { ok: false, error: emailRes.error },
          { status: emailRes.status }
        );
      }

      return NextResponse.json({
        ok: true,
        step: 'OTP',
        hasPassword: false,
        identifierType: 'email',
        normalizedIdentifier: parsedId.normalized,
        resendSeconds: 120,
        ...(!isProd ? { sandboxCodePreview: emailRes.secret } : {}),
      });
    }

    if (body.action === 'LOGIN') {
      const loginLimit = consumeRateLimit({
        bucket: 'auth-login-id',
        key: parsedId.normalized,
        limit: 8,
        windowMs: 10 * 60 * 1000,
      });
      if (!loginLimit.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: 'تعداد تلاش‌های ورود بیش از حد مجاز است؛ لطفاً چند دقیقه بعد تلاش کنید.',
          },
          { status: 429, headers: { 'Retry-After': String(loginLimit.retryAfterSeconds) } }
        );
      }

      let foundUser:
        | {
            id: number;
            uid: string;
            email: string;
            phone: string | null;
            fullNameFa: string | null;
            passwordHash: string | null;
            roles: string[];
            allowedWarehouseIds: number[];
          }
        | undefined;

      try {
        const rows =
          parsedId.type === 'phone'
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
                .where(eq(users.phone, parsedId.normalized))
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
                .where(eq(users.email, parsedId.normalized))
                .limit(1);
        foundUser = rows[0];
      } catch (dbErr) {
        console.error(
          '[auth/credentials] LOGIN DB error:',
          dbErr instanceof Error ? dbErr.message : dbErr
        );
        if (!isProd) {
          const preview = findPreviewUser(parsedId.normalized);
          if (preview && verifyPasswordScrypt(body.password, preview.passwordHash)) {
            return issueUserCookieResponse({
              user: { ...preview, id: 0 },
              sessionKey: parsedId.normalized,
              ipAddress,
              userAgent,
              isHttps,
              messageFa: 'ورود شما با موفقیت انجام شد.',
            });
          }
        }
        return NextResponse.json(
          { ok: false, error: describeSafeDbError(dbErr) },
          { status: 424 }
        );
      }

      let authenticated = Boolean(
        foundUser?.passwordHash &&
          verifyPasswordScrypt(body.password, foundUser.passwordHash)
      );

      // اگر کاربر ایمیلی از رمز یکبار مصرف ارسال‌شده به ایمیل استفاده کرده باشد:
      if (!authenticated && foundUser && parsedId.type === 'email') {
        const recoveryOutcome = await verifyChannelSecret({
          channelKey: emailRecoveryChannelKey(parsedId.normalized),
          candidateSecret: body.password.trim(),
          ipAddress,
        });
        if (recoveryOutcome.ok) {
          authenticated = true;
        }
      }

      if (!authenticated || !foundUser) {
        if (parsedId.type === 'phone') {
          try {
            const otpRes = await requestOtpForPhone({
              rawPhone: parsedId.normalized,
              smsProvider: 'KAVENEGAR',
              ipAddress,
            });
            return NextResponse.json(
              {
                ok: false,
                fallbackToOtp: true,
                resendSeconds: 120,
                error:
                  'رمز عبور واردشده اشتباه است؛ کد تایید یکبار مصرف برای شماره شما پیامک شد.',
                ...(!isProd && otpRes.otpRequest.sandboxCodePreview
                  ? { sandboxCodePreview: otpRes.otpRequest.sandboxCodePreview }
                  : {}),
              },
              { status: 401 }
            );
          } catch (otpErr) {
            return NextResponse.json(
              {
                ok: false,
                fallbackToOtp: false,
                error:
                  otpErr instanceof Error
                    ? `رمز عبور اشتباه است. ${otpErr.message}`
                    : 'رمز عبور واردشده نادرست است.',
              },
              { status: 401 }
            );
          }
        }

        return NextResponse.json(
          {
            ok: false,
            fallbackToOtp: false,
            error:
              'رمز عبور واردشده نادرست است. در صورت فراموشی، گزینه ارسال رمز به ایمیل را بزنید.',
          },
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

      return issueUserCookieResponse({
        user: updated,
        sessionKey: parsedId.normalized,
        ipAddress,
        userAgent,
        isHttps,
        messageFa: 'ورود شما با موفقیت انجام شد.',
      });
    }

    if (parsedId.type !== 'email') {
      return NextResponse.json(
        { ok: false, error: 'این عملیات فقط برای ایمیل مجاز است.' },
        { status: 400 }
      );
    }

    if (body.action === 'EMAIL_RECOVERY') {
      const recLimit = consumeRateLimit({
        bucket: 'auth-email-recovery',
        key: parsedId.normalized,
        limit: 5,
        windowMs: 10 * 60 * 1000,
      });
      if (!recLimit.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: 'تعداد درخواست بازیابی برای این ایمیل بیش از حد مجاز است؛ کمی بعد تلاش کنید.',
          },
          { status: 429, headers: { 'Retry-After': String(recLimit.retryAfterSeconds) } }
        );
      }

      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, parsedId.normalized))
        .limit(1);

      if (!existing) {
        return NextResponse.json({
          ok: true,
          messageFa:
            'اگر حسابی با این ایمیل ثبت شده باشد، رمز عبور یکبار مصرف به ایمیل شما ارسال می‌شود.',
        });
      }

      const issued = await issueEmailChallenge({
        email: parsedId.normalized,
        kind: 'RECOVERY_PASSWORD',
        ipAddress,
      });
      if (!issued.ok) {
        return NextResponse.json(
          { ok: false, error: issued.error },
          { status: issued.status }
        );
      }

      return NextResponse.json({
        ok: true,
        messageFa:
          'رمز عبور یکبار مصرف به ایمیل شما ارسال شد. آن را در کادر رمز عبور وارد کنید.',
        ...(!isProd ? { sandboxCodePreview: issued.secret } : {}),
      });
    }

    if (body.action === 'REQUEST_EMAIL_OTP') {
      const issued = await issueEmailChallenge({
        email: parsedId.normalized,
        kind: 'REGISTER_OTP',
        ipAddress,
      });
      if (!issued.ok) {
        return NextResponse.json(
          { ok: false, error: issued.error },
          { status: issued.status }
        );
      }

      return NextResponse.json({
        ok: true,
        resendSeconds: 120,
        messageFa: 'کد تایید به ایمیل شما ارسال شد.',
        ...(!isProd ? { sandboxCodePreview: issued.secret } : {}),
      });
    }

    if (body.action === 'VERIFY_EMAIL_OTP') {
      const normalizedCode = normalizePersianDigits(body.code).trim();
      const verified = await verifyChannelSecret({
        channelKey: emailOtpChannelKey(parsedId.normalized),
        candidateSecret: normalizedCode,
        ipAddress,
      });
      if (!verified.ok) {
        return NextResponse.json(
          { ok: false, error: verified.error },
          { status: 400 }
        );
      }

      const [existing] = await db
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
        .where(eq(users.email, parsedId.normalized))
        .limit(1);

      let activeUser = existing;
      if (activeUser) {
        const [updated] = await db
          .update(users)
          .set({ lastLoginAt: new Date() })
          .where(eq(users.id, activeUser.id))
          .returning({
            id: users.id,
            uid: users.uid,
            email: users.email,
            phone: users.phone,
            fullNameFa: users.fullNameFa,
            roles: users.roles,
            allowedWarehouseIds: users.allowedWarehouseIds,
          });
        activeUser = updated;
      } else {
        const uid = `USER_EMAIL_${crypto
          .createHash('sha256')
          .update(parsedId.normalized)
          .digest('hex')
          .slice(0, 16)}`;
        const [created] = await db
          .insert(users)
          .values({
            uid,
            email: parsedId.normalized,
            phone: null,
            fullNameFa: parsedId.normalized.split('@')[0],
            roles: ['CUSTOMER'],
            allowedWarehouseIds: [],
            lastLoginAt: new Date(),
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: { email: parsedId.normalized, lastLoginAt: new Date() },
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
        activeUser = created;
      }

      return issueUserCookieResponse({
        user: activeUser,
        sessionKey: parsedId.normalized,
        ipAddress,
        userAgent,
        isHttps,
        messageFa: 'ثبت‌نام و ورود با ایمیل با موفقیت انجام شد.',
      });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات نامعتبر است.' },
      { status: 400 }
    );
  } catch (error) {
    console.error('[auth/credentials] Unhandled error:', error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error &&
          (error.message.includes('درگاه پیامک') ||
            error.message.includes('سد ضدتقلب') ||
            error.message.includes('پیامک تایید'))
            ? error.message
            : 'خطا در پردازش درخواست احراز هویت.',
      },
      { status: 500 }
    );
  }
}
