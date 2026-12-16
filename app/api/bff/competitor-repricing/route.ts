import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  generateChapterSixteenExcelReport,
  getChapterSixteenSnapshot,
  importCompetitorCsvFeed,
  recordManualCompetitorPrice,
  registerCompetitorTarget,
  resolveUnfairCompetitionAlert,
  reviewRepricingDraft,
  runRepricingEngineCreateDrafts,
  scrapeCompetitorTarget,
  updateRepricingRule,
  type ChapterSixteenExcelReportType,
} from '../../../../src/db/chapter16-queries.ts';

function extractClientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1'
  );
}

function resolveErrorStatus(message: string): number {
  if (
    message.includes('403') ||
    message.includes('دسترسی رد شد') ||
    message.includes('SSRF Guard') ||
    message.includes('مسدود شد') ||
    message.includes('مجاز نیست')
  ) {
    return 403;
  }
  if (message.includes('یافت نشد')) return 404;
  return 400;
}

export async function GET(req: NextRequest) {
  try {
    await requireBffStaffActor(req, 'APPROVE_TELEGRAM_PRICE');
    const data = await getChapterSixteenSnapshot();
    return NextResponse.json(
      { ok: true, data },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    const message =
      error instanceof Error
        ? error.message
        : 'خطا در دریافت داده‌های پایش قیمت رقبا و موتور Repricing.';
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

    const { actorUid } = await requireBffStaffActor(req, 'APPROVE_TELEGRAM_PRICE');
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    const ipAddress = extractClientIp(req);

    if (action === 'REGISTER_TARGET') {
      const result = await registerCompetitorTarget({
        payload: body.target ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterSixteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        target: result.target,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'SCRAPE_TARGET') {
      const result = await scrapeCompetitorTarget({
        payload: body.scrape ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterSixteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        snapshot: result.snapshot,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'RECORD_MANUAL_PRICE') {
      const result = await recordManualCompetitorPrice({
        payload: body.manual ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterSixteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        snapshot: result.snapshot,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'IMPORT_CSV_FEED') {
      const result = await importCompetitorCsvFeed({
        payload: body.csv ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterSixteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        importedCount: result.importedCount,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'UPDATE_REPRICING_RULE') {
      const result = await updateRepricingRule({
        payload: body.rule ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterSixteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        rule: result.rule,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'RUN_REPRICING_ENGINE') {
      const result = await runRepricingEngineCreateDrafts({
        payload: body.run ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterSixteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        createdDraftsCount: result.createdDraftsCount,
        autoAppliedCount: result.autoAppliedCount,
        floorLockedCount: result.floorLockedCount,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'REVIEW_REPRICING_DRAFT') {
      const result = await reviewRepricingDraft({
        payload: body.review ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterSixteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        draft: result.draft,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'RESOLVE_UNFAIR_ALERT') {
      const result = await resolveUnfairCompetitionAlert({
        payload: body.alert ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterSixteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'DOWNLOAD_CH16_EXCEL') {
      const reportType = String(
        body.reportType || 'COMPETITOR_MATRIX'
      ) as ChapterSixteenExcelReportType;
      if (
        reportType !== 'COMPETITOR_MATRIX' &&
        reportType !== 'REPRICING_DRAFTS_ALERTS'
      ) {
        return NextResponse.json(
          { ok: false, error: 'نوع گزارش اکسل انتخاب‌شده نامعتبر است.' },
          { status: 400 }
        );
      }

      const result = await generateChapterSixteenExcelReport({
        reportType,
        actorUid,
        ipAddress,
      });
      return NextResponse.json({
        ok: true,
        action,
        exportCode: result.exportCode,
        fileName: result.fileName,
        xml: result.xml,
        recordCount: result.recordCount,
        message: result.summaryFa,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات درخواستی فصل ۱۶ پشتیبانی نمی‌شود.' },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          ok: false,
          error: error.issues[0]?.message || 'اطلاعات ارسالی نامعتبر است.',
        },
        { status: 400 }
      );
    }
    const message = sanitizePublicErrorMessage(
      error,
      'خطای داخلی در پردازش عملیات پایش قیمت رقبا و Repricing.'
    );
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
