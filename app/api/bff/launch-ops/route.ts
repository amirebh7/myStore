import { NextRequest, NextResponse } from 'next/server';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  consumeRateLimit,
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';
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

function extractClientIp(req: NextRequest): string {
  return extractTrustedClientIp(req);
}

function resolveErrorStatus(message: string): number {
  if (message.includes('403') || message.includes('دسترسی رد شد')) return 403;
  if (message.includes('یافت نشد')) return 404;
  return 400;
}

export async function GET(req: NextRequest) {
  try {
await requireBffStaffActor(req, 'MANAGE_SYSTEM');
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
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    const message = sanitizePublicErrorMessage(
      error,
      'خطا در دریافت وضعیت عملیات لانچ فصل ۱۰.'
    );
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: csrf.reasonFa || 'دسترسی مستقیم مجاز نیست.',
        },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    const ipAddress = extractClientIp(req);

    // مسیر عمومی ثبت پیام پشتیبانی (فرم تماس با ما و ویجت شناور چت آنلاین)
    if (action === 'SUBMIT_SUPPORT_INQUIRY') {
      const rate = consumeRateLimit({
        bucket: 'support-inquiry-ip',
        key: ipAddress,
        limit: 10,
        windowMs: 10 * 60 * 1000,
      });
      if (!rate.allowed) {
        return NextResponse.json(
          { ok: false, error: 'تعداد پیام‌های ارسالی بیش از حد مجاز است؛ لطفاً بعداً تلاش کنید.' },
          { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
        );
      }
      const result = await createSupportInquiry({
        payload: body.payload ?? body,
        ipAddress,
      });
      return NextResponse.json({
        ok: true,
        action,
        result: result.inquiry,
        message: result.messageFa,
      });
    }

    const { actorUid } = await requireBffStaffActor(req, 'MANAGE_SYSTEM');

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
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    const message = sanitizePublicErrorMessage(
      error,
      'خطای داخلی در لایه BFF عملیات لانچ فصل ۱۰.'
    );
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
