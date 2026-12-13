import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import { verifyBffSessionCookieValue } from './rbac-and-storage.ts';
import { db } from '../../src/db/index.ts';
import { authSessions, users } from '../../src/db/schema.ts';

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
 * ۳. در حالت پیش‌نمایش بدون توکن/کوکی، شناسه کنسول آزمایشی RBAC پذیرفته می‌شود و کنترل نقش روی سرور اعمال می‌گردد.
 */
export async function resolveBffActorUid(
  req: NextRequest,
  bodyActorUid?: unknown,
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
      const decoded = await adminAuth.verifyIdToken(token);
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
    const sessionTokenId = verifyBffSessionCookieValue(cookieVal);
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
        .select()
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

  const rawUid = typeof bodyActorUid === 'string' ? bodyActorUid.trim() : '';
  return {
    actorUid: rawUid || defaultConsoleUid,
    authSource: 'PREVIEW_CONSOLE',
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
