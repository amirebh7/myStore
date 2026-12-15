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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const credentialsSchema = z.object({
  action: z.enum(['REGISTER', 'LOGIN']),
  fullNameFa: z.string().trim().optional(),
  identifier: z.string().trim().min(4, 'شماره موبایل یا ایمیل را وارد کنید.'),
  password: z
    .string()
    .min(6, 'رمز عبور باید حداقل ۶ کاراکتر باشد.')
    .max(128, 'طول رمز عبور بیش از حد مجاز است.'),
  rememberMe: z.boolean().optional(),
  acceptedTerms: z.boolean().optional(),
});

function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return '127.0.0.1';
}

export async function POST(req: NextRequest) {
  try {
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

    if (action === 'REGISTER') {
      if (!fullNameFa || fullNameFa.trim().length < 3) {
        return NextResponse.json(
          { ok: false, error: 'نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.' },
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

    const ipAddress = extractClientIp(req);
    const userAgent = req.headers.get('user-agent') || 'Browser-Client';
    const isHttps = isHttpsRequest(req);
    const maxAgeSeconds = rememberMe ? 86400 * 14 : 86400;
    const sessionTokenId = `bff_${crypto.randomBytes(18).toString('hex')}`;
    const lookupKey = normalizedPhone || normalizedEmail!;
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

    if (action === 'REGISTER') {
      const existingPreview = findPreviewUser(lookupKey);
      if (existingPreview) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'این شماره موبایل یا ایمیل قبلاً ثبت شده است. لطفاً از بخش ورود به حساب کاربری اقدام کنید.',
          },
          { status: 409 }
        );
      }

      const passwordHash = hashPasswordScrypt(password);

      try {
        const existing = normalizedPhone
          ? await db
              .select()
              .from(users)
              .where(eq(users.phone, normalizedPhone))
              .limit(1)
          : await db
              .select()
              .from(users)
              .where(eq(users.email, normalizedEmail!))
              .limit(1);

        if (existing[0]) {
          return NextResponse.json(
            {
              ok: false,
              error:
                'این شماره موبایل یا ایمیل قبلاً ثبت شده است. لطفاً از بخش ورود به حساب کاربری اقدام کنید.',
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
            roles: ['CUSTOMER'],
            allowedWarehouseIds: [],
            lastLoginAt: new Date(),
          })
          .returning();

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
      } catch {
        // Graceful fallback when Cloud SQL socket is not attached in preview
      }

      savePreviewUser({
        uid: dbUser?.uid || uid,
        email: dbUser?.email || normalizedEmail!,
        phone: dbUser?.phone ?? normalizedPhone,
        fullNameFa: dbUser?.fullNameFa || fullNameFa!.trim(),
        passwordHash,
        roles: dbUser?.roles || ['CUSTOMER'],
        allowedWarehouseIds: dbUser?.allowedWarehouseIds || [],
        createdAt: new Date().toISOString(),
      });
    } else {
      const previewUser = findPreviewUser(lookupKey);

      try {
        const existing = normalizedPhone
          ? await db
              .select()
              .from(users)
              .where(eq(users.phone, normalizedPhone))
              .limit(1)
          : await db
              .select()
              .from(users)
              .where(eq(users.email, normalizedEmail!))
              .limit(1);

        if (existing[0]) {
          if (previewUser && !verifyPasswordScrypt(password, previewUser.passwordHash)) {
            return NextResponse.json(
              { ok: false, error: 'رمز عبور واردشده نادرست است.' },
              { status: 401 }
            );
          }

          const [updated] = await db
            .update(users)
            .set({ lastLoginAt: new Date() })
            .where(eq(users.id, existing[0].id))
            .returning();
          dbUser = updated;

          await db.insert(authSessions).values({
            sessionTokenId,
            userId: updated.id,
            phone: lookupKey,
            ipAddress,
            userAgent,
            expiresAt: new Date(Date.now() + maxAgeSeconds * 1000),
          });
        } else if (!previewUser) {
          return NextResponse.json(
            {
              ok: false,
              error:
                'حساب کاربری با این مشخصات یافت نشد. لطفاً ابتدا ثبت‌نام کنید.',
            },
            { status: 401 }
          );
        }
      } catch {
        if (!previewUser) {
          return NextResponse.json(
            {
              ok: false,
              error:
                'حساب کاربری با این مشخصات یافت نشد. لطفاً ابتدا ثبت‌نام کنید.',
            },
            { status: 401 }
          );
        }
      }

      if (previewUser && !verifyPasswordScrypt(password, previewUser.passwordHash)) {
        return NextResponse.json(
          { ok: false, error: 'رمز عبور واردشده نادرست است.' },
          { status: 401 }
        );
      }

      if (!dbUser && previewUser) {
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

    const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000).toISOString();
    savePreviewSession({
      sessionTokenId,
      uid: resolvedUser.uid,
      email: resolvedUser.email,
      phone: resolvedUser.phone,
      fullNameFa: resolvedUser.fullNameFa || 'کاربر گرامی',
      roles: resolvedUser.roles,
      allowedWarehouseIds: resolvedUser.allowedWarehouseIds,
      expiresAt,
    });

    const signedToken = signBffSessionToken(sessionTokenId);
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
