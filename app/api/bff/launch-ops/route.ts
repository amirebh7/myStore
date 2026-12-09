import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '../../../../src/lib/firebase-admin.ts';
import { verifyBffSessionCookieValue } from '../../../../lib/security/rbac-and-storage.ts';
import { signBackupDownloadTicket } from '../../../../lib/launch/backup-crypto-server.ts';
import {
  assertSuperAdminActor,
  createEncryptedBackupSnapshot,
  createSupportInquiry,
  getBackupSnapshotById,
  getChapterTenLaunchSnapshot,
  runAtomicInventoryConcurrencyTest,
  updateLaunchSiteSettings,
  updateLegalPageContent,
  updateSupportInquiryStatus,
  verifyBackupSnapshotIntegrity,
} from '../../../../src/db/chapter10-queries.ts';
import { db } from '../../../../src/db/index.ts';
import { authSessions, users } from '../../../../src/db/schema.ts';
import { eq } from 'drizzle-orm';

function extractClientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1'
  );
}

async function resolveAuthenticatedOrConsoleActorUid(
  req: NextRequest,
  bodyActorUid: unknown
): Promise<string> {
  // ۱. اولویت با Firebase Bearer Token تاییدشده در سرور
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        if (decoded?.uid) return decoded.uid;
      } catch {
        // ادامه به لایه بعدی نشست
      }
    }
  }

  // ۲. بررسی کوکی HttpOnly نشست لایه BFF
  const cookieVal = req.cookies.get('fg_bff_session')?.value;
  const sessionTokenId = verifyBffSessionCookieValue(cookieVal);
  if (sessionTokenId) {
    try {
      const [session] = await db
        .select()
        .from(authSessions)
        .where(eq(authSessions.sessionTokenId, sessionTokenId))
        .limit(1);
      if (session && !session.isRevoked && session.expiresAt > new Date()) {
        const [u] = await db
          .select()
          .from(users)
          .where(eq(users.id, session.userId))
          .limit(1);
        if (u?.uid) return u.uid;
      }
    } catch {
      // ادامه در صورت عدم دسترسی موقت به دیتابیس نشست
    }
  }

  // ۳. شناسه اپراتور انتخابی در سوئیچر RBAC پنل مدیریت (بررسی مجوز در سرور انجام می‌شود)
  const rawUid = typeof bodyActorUid === 'string' ? bodyActorUid.trim() : '';
  return rawUid || 'STAFF-SUPER-01';
}

function resolveErrorStatus(message: string): number {
  if (message.includes('403') || message.includes('دسترسی رد شد')) return 403;
  if (message.includes('یافت نشد')) return 404;
  return 400;
}

export async function GET() {
  try {
    const launchOps = await getChapterTenLaunchSnapshot();
    return NextResponse.json(
      {
        ok: true,
        launchOps,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'خطا در دریافت وضعیت عملیات لانچ فصل ۱۰.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const bffHeader = req.headers.get('x-requested-with');
    if (bffHeader !== 'BFF-Client') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'دسترسی مستقیم مجاز نیست؛ هدر امنیتی X-Requested-With لایه BFF الزامی است.',
        },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    const ipAddress = extractClientIp(req);

    // مسیر عمومی ثبت پیام پشتیبانی (فرم تماس با ما و ویجت شناور چت آنلاین)
    if (action === 'SUBMIT_SUPPORT_INQUIRY') {
      const result = await createSupportInquiry({
        payload: body.payload ?? body,
        ipAddress,
      });
      const launchOps = await getChapterTenLaunchSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.inquiry,
        message: result.messageFa,
        launchOps,
      });
    }

    const actorUid = await resolveAuthenticatedOrConsoleActorUid(
      req,
      body.actorUid
    );

    if (action === 'RUN_CONCURRENCY_TEST') {
      const result = await runAtomicInventoryConcurrencyTest({
        variantId: Number(body.variantId || 1),
        warehouseId: Number(body.warehouseId || 1),
        concurrentBuyers: Number(body.concurrentBuyers || 15),
        actorUid,
        ipAddress,
      });
      const launchOps = await getChapterTenLaunchSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.run,
        message: result.messageFa,
        launchOps,
      });
    }

    if (action === 'CREATE_ENCRYPTED_BACKUP') {
      const triggerSource =
        body.triggerSource === 'SCHEDULED' ? 'SCHEDULED' : 'MANUAL';
      const result = await createEncryptedBackupSnapshot({
        triggerSource,
        notesFa: typeof body.notesFa === 'string' ? body.notesFa : undefined,
        actorUid,
        ipAddress,
      });
      const launchOps = await getChapterTenLaunchSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.backup,
        message: result.messageFa,
        launchOps,
      });
    }

    if (action === 'VERIFY_BACKUP_INTEGRITY') {
      const backupId = Number(body.backupId);
      const result = await verifyBackupSnapshotIntegrity({
        backupId,
        actorUid,
        ipAddress,
      });
      const launchOps = await getChapterTenLaunchSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        launchOps,
      });
    }

    if (action === 'ISSUE_BACKUP_DOWNLOAD_TICKET') {
      const actor = await assertSuperAdminActor(actorUid);
      const backupId = Number(body.backupId);
      const record = await getBackupSnapshotById(backupId);
      if (!record) {
        return NextResponse.json(
          { ok: false, error: 'نسخه پشتیبان انتخاب‌شده یافت نشد.' },
          { status: 404 }
        );
      }

      const issued = signBackupDownloadTicket({
        backupId: record.id,
        actorUid: actor.uid,
        ttlSeconds: 90,
      });

      return NextResponse.json({
        ok: true,
        action,
        downloadUrl: `/api/backups/${record.id}/download?ticket=${encodeURIComponent(
          issued.ticket
        )}`,
        fileName: record.relativeFileName,
        sha256Checksum: record.sha256Checksum,
        expiresAtIso: issued.expiresAtIso,
        message: `لینک امن دانلود رمزنگاری‌شده نسخه ${record.backupCode} برای مدیرکل صادر شد (اعتبار ۹۰ ثانیه).`,
      });
    }

    if (action === 'UPDATE_LAUNCH_SETTINGS') {
      const result = await updateLaunchSiteSettings({
        payload: body.settings ?? body,
        actorUid,
        ipAddress,
      });
      const launchOps = await getChapterTenLaunchSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.settings,
        message: result.messageFa,
        launchOps,
      });
    }

    if (action === 'UPDATE_LEGAL_PAGE') {
      const result = await updateLegalPageContent({
        payload: body.page ?? body,
        actorUid,
        ipAddress,
      });
      const launchOps = await getChapterTenLaunchSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.page,
        message: result.messageFa,
        launchOps,
      });
    }

    if (action === 'UPDATE_INQUIRY_STATUS') {
      const inquiryId = Number(body.inquiryId);
      const rawStatus = String(body.status || 'IN_PROGRESS');
      const status =
        rawStatus === 'RESOLVED'
          ? 'RESOLVED'
          : rawStatus === 'OPEN'
            ? 'OPEN'
            : 'IN_PROGRESS';

      const result = await updateSupportInquiryStatus({
        inquiryId,
        status,
        actorUid,
        ipAddress,
      });
      const launchOps = await getChapterTenLaunchSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        message: result.messageFa,
        launchOps,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات درخواستی در لایه BFF فصل ۱۰ نامعتبر است.' },
      { status: 400 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'خطای داخلی در لایه BFF عملیات لانچ فصل ۱۰.';
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
