import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  generateChapterEighteenExcelReport,
  getChapterEighteenSnapshot,
  payoutAffiliateCommissionEvent,
  recordAffiliateConversion,
  recordMarketplaceOrderSplit,
  registerAffiliatePartner,
  registerMarketplaceVendor,
  reviewMarketplaceVendor,
  settleVendorLedgerPayout,
  updateCategoryCommissionRule,
  updateMobileAppConfig,
  type ChapterEighteenExcelReportType,
} from '../../../../src/db/chapter18-queries.ts';

function extractClientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1'
  );
}

function resolveErrorStatus(message: string): number {
  if (
    message.includes('403') ||
    message.includes('دسترسی رد شد') ||
    message.includes('دسترسی مستقیم مجاز نیست')
  ) {
    return 403;
  }
  if (message.includes('یافت نشد')) return 404;
  return 400;
}

export async function GET(req: NextRequest) {
  try {
    await requireBffStaffActor(req, 'APPROVE_B2B_PARTNER');
    const data = await getChapterEighteenSnapshot();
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
        : 'خطا در دریافت داده‌های مارکت‌پلیس چندفروشندگی، همکاری در فروش و موبایل.';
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

    const { actorUid } = await requireBffStaffActor(req, 'APPROVE_B2B_PARTNER');
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    const ipAddress = extractClientIp(req);

    if (action === 'REGISTER_VENDOR') {
      const result = await registerMarketplaceVendor({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        vendor: result.vendor,
        data: result.snapshot,
      });
    }

    if (action === 'REVIEW_VENDOR') {
      const result = await reviewMarketplaceVendor({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        data: result.snapshot,
      });
    }

    if (action === 'UPDATE_COMMISSION_RULE') {
      const result = await updateCategoryCommissionRule({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        data: result.snapshot,
      });
    }

    if (action === 'RECORD_VENDOR_SALE') {
      const result = await recordMarketplaceOrderSplit({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        data: result.snapshot,
      });
    }

    if (action === 'SETTLE_VENDOR_PAYOUT') {
      const result = await settleVendorLedgerPayout({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        data: result.snapshot,
      });
    }

    if (action === 'REGISTER_AFFILIATE') {
      const result = await registerAffiliatePartner({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        data: result.snapshot,
      });
    }

    if (action === 'RECORD_AFFILIATE_CONVERSION') {
      const result = await recordAffiliateConversion({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        event: result.event,
        data: result.snapshot,
      });
    }

    if (action === 'PAYOUT_AFFILIATE_EVENT') {
      const result = await payoutAffiliateCommissionEvent({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        data: result.snapshot,
      });
    }

    if (action === 'UPDATE_MOBILE_CONFIG') {
      const result = await updateMobileAppConfig({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        data: result.snapshot,
      });
    }

    if (action === 'DOWNLOAD_CH18_EXCEL') {
      const rawType = String(body.reportType || 'VENDOR_SETTLEMENTS');
      const allowed: ChapterEighteenExcelReportType[] = [
        'VENDOR_SETTLEMENTS',
        'AFFILIATE_COMMISSIONS',
      ];
      if (!allowed.includes(rawType as ChapterEighteenExcelReportType)) {
        return NextResponse.json(
          { ok: false, error: 'نوع گزارش اکسل انتخاب‌شده معتبر نیست.' },
          { status: 400 }
        );
      }
      const excel = await generateChapterEighteenExcelReport({
        actorUid,
        ipAddress,
        reportType: rawType as ChapterEighteenExcelReportType,
      });
      return NextResponse.json({
        ok: true,
        filename: excel.filename,
        contentXml: excel.contentXml,
        rowCount: excel.rowCount,
      });
    }

    return NextResponse.json(
      { ok: false, error: `عملیات نامعتبر برای لایه BFF فصل ۱۸: ${action}` },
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
      'خطا در پردازش عملیات مارکت‌پلیس، همکاری در فروش و موبایل.'
    );
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
