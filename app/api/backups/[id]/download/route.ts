import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../../../../../src/lib/firebase-admin.ts';
import { verifyBffSessionCookieValue } from '../../../../../lib/security/rbac-and-storage.ts';
import { sanitizePublicErrorMessage } from '../../../../../lib/security/bff-actor.ts';
import {
  readAndVerifyEncryptedBackupFile,
  verifyBackupDownloadTicket,
} from '../../../../../lib/launch/backup-crypto-server.ts';
import {
  assertSuperAdminActor,
  getBackupSnapshotById,
} from '../../../../../src/db/chapter10-queries.ts';
import { db } from '../../../../../src/db/index.ts';
import { authSessions, users } from '../../../../../src/db/schema.ts';

async function authenticateSuperAdminForDownload(
  req: NextRequest,
  backupId: number
): Promise<{ authorized: boolean; status: number; actorUid?: string; errorFa?: string }> {
  // ۱. بررسی توکن امضاشده کوتاه‌مدت دانلود بکاپ (صادرشده پس از تایید Super Admin در BFF)
  const ticketParam =
    req.nextUrl.searchParams.get('ticket') ||
    req.headers.get('x-backup-download-ticket');
  if (ticketParam) {
    const verifiedTicket = verifyBackupDownloadTicket(ticketParam, backupId);
    if (!verifiedTicket.valid || !verifiedTicket.actorUid) {
      return {
        authorized: false,
        status: 403,
        errorFa:
          verifiedTicket.reasonFa ||
          'توکن دانلود بکاپ نامعتبر یا منقضی شده است.',
      };
    }

    try {
      await assertSuperAdminActor(verifiedTicket.actorUid);
      return { authorized: true, status: 200, actorUid: verifiedTicket.actorUid };
    } catch (error) {
      return {
        authorized: false,
        status: 403,
        errorFa: sanitizePublicErrorMessage(
          error,
          'دسترسی دانلود بکاپ فقط برای مدیرکل (Super Admin) مجاز است.'
        ),
      };
    }
  }

  // ۲. بررسی Firebase ID Token در هدر Authorization: Bearer
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return {
        authorized: false,
        status: 401,
        errorFa: 'توکن احراز هویت معتبر نیست.',
      };
    }
    try {
      const decoded = await adminAuth.verifyIdToken(token, true);
      await assertSuperAdminActor(decoded.uid);
      return { authorized: true, status: 200, actorUid: decoded.uid };
    } catch (error) {
      return {
        authorized: false,
        status: 403,
        errorFa: sanitizePublicErrorMessage(
          error,
          'دسترسی دانلود بکاپ برای این حساب کاربری مجاز نیست.'
        ),
      };
    }
  }

  // ۳. بررسی کوکی HttpOnly نشست امن لایه BFF
  const cookieVal = req.cookies.get('fg_bff_session')?.value;
  if (cookieVal) {
    const sessionTokenId = verifyBffSessionCookieValue(cookieVal, 'bff_session');
    if (!sessionTokenId) {
      return {
        authorized: false,
        status: 403,
        errorFa: 'کوکی نشست BFF نامعتبر است.',
      };
    }

    try {
      const [session] = await db
        .select()
        .from(authSessions)
        .where(eq(authSessions.sessionTokenId, sessionTokenId))
        .limit(1);

      if (!session || session.isRevoked || session.expiresAt <= new Date()) {
        return {
          authorized: false,
          status: 401,
          errorFa: 'نشست BFF منقضی یا لغو شده است.',
        };
      }

      const [userRow] = await db
        .select()
        .from(users)
        .where(eq(users.id, session.userId))
        .limit(1);

      if (!userRow) {
        return {
          authorized: false,
          status: 403,
          errorFa: 'کاربر نشست یافت نشد.',
        };
      }

      await assertSuperAdminActor(userRow.uid);
      return { authorized: true, status: 200, actorUid: userRow.uid };
    } catch (error) {
      return {
        authorized: false,
        status: 403,
        errorFa: sanitizePublicErrorMessage(
          error,
          'عدم احراز نقش مدیرکل برای دانلود نسخه پشتیبان.'
        ),
      };
    }
  }

  return {
    authorized: false,
    status: 401,
    errorFa:
      'احراز هویت الزامی است: دانلود نسخه پشتیبان رمزنگاری‌شده فقط با نشست یا توکن معتبر مدیرکل (Super Admin) امکان‌پذیر است.',
  };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const backupId = Number(rawId);
    if (!Number.isInteger(backupId) || backupId <= 0) {
      return NextResponse.json(
        { ok: false, error: 'شناسه نسخه پشتیبان نامعتبر است.' },
        { status: 400 }
      );
    }

    const authCheck = await authenticateSuperAdminForDownload(req, backupId);
    if (!authCheck.authorized) {
      return NextResponse.json(
        { ok: false, error: authCheck.errorFa },
        {
          status: authCheck.status,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }

    const record = await getBackupSnapshotById(backupId);
    if (!record) {
      return NextResponse.json(
        { ok: false, error: 'نسخه پشتیبان درخواستی یافت نشد.' },
        { status: 404 }
      );
    }

    const verifiedFile = await readAndVerifyEncryptedBackupFile({
      relativeFileName: record.relativeFileName,
      expectedSha256: record.sha256Checksum,
      expectedIvHex: record.ivHex,
      expectedAuthTagHex: record.authTagHex,
    });

    if (!verifiedFile.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'خطای امنیتی یکپارچگی فایل: چک‌سام SHA-256 یا تگ احراز اصالت AES-256-GCM تطابق ندارد و دانلود متوقف شد.',
        },
        { status: 409 }
      );
    }

    const safeFileName = record.relativeFileName.replace(/[^A-Za-z0-9._-]/g, '_');

    return new NextResponse(new Uint8Array(verifiedFile.buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${safeFileName}"`,
        'Content-Length': String(verifiedFile.buffer.byteLength),
        'X-Backup-Code': record.backupCode,
        'X-Backup-Algorithm': record.encryptionAlgorithm,
        'X-Backup-SHA256': verifiedFile.actualSha256,
        'X-Backup-Verified': 'true',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (error) {
    const message = sanitizePublicErrorMessage(
      error,
      'خطا در بازیابی یا دانلود فایل بکاپ رمزنگاری‌شده.'
    );
    const status = message.includes('قرنطینه') || message.includes('نامعتبر') ? 403 : 500;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
