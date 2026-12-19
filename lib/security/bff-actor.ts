import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import { verifyBffSessionCookieValue } from './rbac-and-storage.ts';
import { db } from '../../src/db/index.ts';
import { authSessions, users } from '../../src/db/schema.ts';
import { evaluateRbacAccess } from './rbac-roles.ts';
import { hasAdminOrStaffRole } from './session-store.ts';

export class BffAuthenticationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 401) {
    super(message);
    this.name = 'BffAuthenticationError';
    this.statusCode = statusCode;
  }
}

/**
 * تفکیک امن شناسه عامل (Actor UID) در لایه BFF:
 * ۱. اگر هدر Authorization: Bearer ارسال شده باشد، توکن Firebase باید معتبر باشد (در غیر این صورت 401 برمی‌گرداند و هرگز به Admin پیش‌فرض سقوط نمی‌کند).
 * ۲. اگر کوکی نشست BFF ارسال شده باشد، امضای HMAC و وضعیت لغو/انقضای آن بررسی می‌شود و شناسه کاربر نشست ملاک است (امکان جعل body.actorUid وجود ندارد).
 * ۳. در production نبود هویت معتبر همیشه 401 است؛ actor ارسالی از body هرگز هویت ایجاد نمی‌کند.
 * ۴. fallback پیش‌نمایش فقط در development قابل استفاده است.
 */
export async function resolveBffActorUid(
  req: NextRequest,
  defaultConsoleUid = 'STAFF-SUPER-01'
): Promise<{
  actorUid: string;
  authSource: 'FIREBASE_BEARER' | 'BFF_COOKIE' | 'PREVIEW_CONSOLE';
}> {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== null) {
    if (!authHeader.startsWith('Bearer ')) {
      throw new BffAuthenticationError(
        'فرمت هدر Authorization نامعتبر است (نیازمند Bearer Token).',
        401
      );
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new BffAuthenticationError('توکن احراز هویت Bearer خالی است.', 401);
    }
    try {
      const decoded = await adminAuth.verifyIdToken(token, true);
      if (!decoded?.uid) {
        throw new BffAuthenticationError('توکن Firebase فاقد شناسه کاربری است.', 401);
      }
      return {
        actorUid: decoded.uid,
        authSource: 'FIREBASE_BEARER',
      };
    } catch (error) {
      if (error instanceof BffAuthenticationError) throw error;
      throw new BffAuthenticationError(
        'توکن احراز هویت نامعتبر یا منقضی شده است (401 Unauthorized).',
        401
      );
    }
  }

  const cookieVal = req.cookies.get('fg_bff_session')?.value;
  if (cookieVal) {
    const sessionTokenId = verifyBffSessionCookieValue(cookieVal, 'bff_session');
    if (!sessionTokenId) {
      throw new BffAuthenticationError(
        'امضای کوکی نشست لایه BFF نامعتبر است (401 Unauthorized).',
        401
      );
    }
    try {
      const [session] = await db
        .select()
        .from(authSessions)
        .where(eq(authSessions.sessionTokenId, sessionTokenId))
        .limit(1);

      if (!session || session.isRevoked || session.expiresAt <= new Date()) {
        throw new BffAuthenticationError(
          'نشست کاربری منقضی یا ابطال شده است (401 Unauthorized).',
          401
        );
      }

      const [u] = await db
        .select({ uid: users.uid })
        .from(users)
        .where(eq(users.id, session.userId))
        .limit(1);

      if (!u?.uid) {
        throw new BffAuthenticationError('حساب کاربر نشست یافت نشد.', 401);
      }

      return {
        actorUid: u.uid,
        authSource: 'BFF_COOKIE',
      };
    } catch (error) {
      if (error instanceof BffAuthenticationError) throw error;
      throw new BffAuthenticationError(
        'امکان راستی‌آزمایی نشست BFF با پایگاه داده برقرار نشد.',
        401
      );
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    return {
      actorUid: defaultConsoleUid,
      authSource: 'PREVIEW_CONSOLE',
    };
  }

  throw new BffAuthenticationError(
    'برای اجرای این عملیات باید وارد حساب کاربری شوید.',
    401
  );
}

export async function resolveOptionalBffActorUid(req: NextRequest): Promise<{
  actorUid: string;
  authSource: 'FIREBASE_BEARER' | 'BFF_COOKIE' | 'PREVIEW_CONSOLE' | 'ANONYMOUS';
}> {
  const hasCredentials =
    req.headers.has('authorization') || Boolean(req.cookies.get('fg_bff_session')?.value);
  if (!hasCredentials) {
    return { actorUid: 'PUBLIC_GUEST', authSource: 'ANONYMOUS' };
  }
  return resolveBffActorUid(req);
}

export async function requireBffUserActor(req: NextRequest): Promise<{
  actorUid: string;
  userId: number | null;
  phone: string | null;
  fullNameFa: string | null;
}> {
  const identity = await resolveBffActorUid(req);
  if (identity.authSource === 'PREVIEW_CONSOLE' && process.env.NODE_ENV !== 'production') {
    const [previewUser] = await db
      .select({ id: users.id, uid: users.uid, phone: users.phone, fullNameFa: users.fullNameFa })
      .from(users)
      .where(eq(users.uid, identity.actorUid))
      .limit(1);
    return {
      actorUid: identity.actorUid,
      userId: previewUser?.id ?? null,
      phone: previewUser?.phone ?? null,
      fullNameFa: previewUser?.fullNameFa ?? null,
    };
  }

  const [user] = await db
    .select({ id: users.id, uid: users.uid, phone: users.phone, fullNameFa: users.fullNameFa })
    .from(users)
    .where(eq(users.uid, identity.actorUid))
    .limit(1);
  if (!user) {
    throw new BffAuthenticationError('حساب کاربری معتبری برای این نشست یافت نشد.', 401);
  }
  return { actorUid: user.uid, userId: user.id, phone: user.phone, fullNameFa: user.fullNameFa };
}

export async function requireBffStaffActor(
  req: NextRequest,
  permissionCode?: string,
  targetWarehouseId?: number
): Promise<{
  actorUid: string;
  userId: number | null;
  roles: string[];
  allowedWarehouseIds: number[];
}> {
  const identity = await resolveBffActorUid(req);
  if (identity.authSource === 'PREVIEW_CONSOLE' && process.env.NODE_ENV !== 'production') {
    return {
      actorUid: identity.actorUid,
      userId: null,
      roles: ['SUPER_ADMIN'],
      allowedWarehouseIds: [],
    };
  }

  const [user] = await db
    .select({ id: users.id, uid: users.uid, roles: users.roles, allowedWarehouseIds: users.allowedWarehouseIds })
    .from(users)
    .where(eq(users.uid, identity.actorUid))
    .limit(1);

  if (!user || !hasAdminOrStaffRole(user.roles)) {
    throw new BffAuthenticationError(
      'حساب شما نقش مدیریتی یا عملیاتی لازم را ندارد.',
      403
    );
  }

  if (permissionCode) {
    const permission = evaluateRbacAccess({
      userRoles: user.roles,
      allowedWarehouseIds: user.allowedWarehouseIds || [],
      permissionCode,
      targetWarehouseId,
    });
    if (!permission.allowed) {
      throw new BffAuthenticationError(permission.reasonFa, 403);
    }
  }

  return {
    actorUid: user.uid,
    userId: user.id,
    roles: user.roles,
    allowedWarehouseIds: user.allowedWarehouseIds || [],
  };
}

const INTERNAL_ERROR_LEAK_PATTERN =
  /Failed query:|ECONNREFUSED|ENOTFOUND|EACCES|ENOENT|\/cloudsql\/|\/app\/|drizzle|pg_catalog|syntax error at|violates .* constraint|relation ".*" does not exist|column ".*" does not exist|password authentication failed/i;

export function sanitizePublicErrorMessage(
  error: unknown,
  fallbackFa: string
): string {
  if (!(error instanceof Error)) return fallbackFa;
  const msg = error.message?.trim() || '';
  if (!msg || INTERNAL_ERROR_LEAK_PATTERN.test(msg)) {
    return fallbackFa;
  }
  return msg;
}
