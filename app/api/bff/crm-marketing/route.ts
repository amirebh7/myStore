import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  resolveOptionalBffActorUid,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  addCrmCustomerNote,
  createCampaignLandingPage,
  generateChapterFifteenExcelReport,
  getChapterFifteenSnapshot,
  getCrmCustomerLazyDetail,
  recalculateAllRfmSegments,
  redeemLoyaltyPointsToCoupon,
  registerBackInStockAlert,
  restockVariantAndNotifyWaitlist,
  runMarketingSmsAutomation,
  submitCampaignLeadForm,
  upsertProductComplement,
  type ChapterFifteenExcelReportType,
} from '../../../../src/db/chapter15-queries.ts';

function extractClientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1'
  );
}

function resolveErrorStatus(message: string): number {
  if (message.includes('403') || message.includes('دسترسی رد شد')) return 403;
  if (message.includes('یافت نشد')) return 404;
  return 400;
}

export async function GET(req: NextRequest) {
  try {
    await requireBffStaffActor(req, 'MANAGE_SEO_BLOG');
    const customerCode = req.nextUrl.searchParams.get('customerCode');
    if (customerCode && customerCode.trim()) {
      const customerDetail = await getCrmCustomerLazyDetail(customerCode);
      return NextResponse.json(
        { ok: true, customerDetail },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const data = await getChapterFifteenSnapshot();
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
        : 'خطا در دریافت داده‌های باشگاه مشتریان، اتوماسیون و Mini-CRM.';
    const status = message.includes('یافت نشد') ? 404 : 500;
    return NextResponse.json({ ok: false, error: message }, { status });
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
    const actorUid =
      action === 'SUBMIT_CAMPAIGN_LEAD'
        ? (await resolveOptionalBffActorUid(req)).actorUid
        : (await requireBffStaffActor(req, 'MANAGE_SEO_BLOG')).actorUid;

    if (action === 'RECALCULATE_RFM') {
      const result = await recalculateAllRfmSegments({
        actorUid,
        ipAddress,
      });
      const data = await getChapterFifteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        updatedCount: result.updatedCount,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'REDEEM_LOYALTY_POINTS') {
      const result = await redeemLoyaltyPointsToCoupon({
        payload: body.redeem ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFifteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        couponCode: result.couponCode,
        couponValueToman: result.couponValueToman,
        remainingPoints: result.remainingPoints,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'RUN_MARKETING_AUTOMATION') {
      const result = await runMarketingSmsAutomation({
        payload: body.automation ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFifteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        sentCount: result.sentCount,
        skippedIdempotentCount: result.skippedIdempotentCount,
        logs: result.logs,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'REGISTER_RESTOCK_ALERT') {
      const result = await registerBackInStockAlert({
        payload: body.alert ?? body,
        ipAddress,
      });
      const data = await getChapterFifteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        alert: result.alert,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'RESTOCK_AND_NOTIFY_WAITLIST') {
      const result = await restockVariantAndNotifyWaitlist({
        payload: body.restock ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFifteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        variantId: result.variantId,
        newSellableQty: result.newSellableQty,
        notifiedCount: result.notifiedCount,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'UPSERT_COMPLEMENT_RULE') {
      const result = await upsertProductComplement({
        payload: body.complement ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFifteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        rule: result.rule,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'ADD_CRM_NOTE') {
      const result = await addCrmCustomerNote({
        payload: body.note ?? body,
        actorUid,
        ipAddress,
      });
      const [data, customerDetail] = await Promise.all([
        getChapterFifteenSnapshot(),
        getCrmCustomerLazyDetail(result.note.customerCode),
      ]);
      return NextResponse.json({
        ok: true,
        action,
        note: result.note,
        customerDetail,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'CREATE_CAMPAIGN_PAGE') {
      const result = await createCampaignLandingPage({
        payload: body.campaign ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFifteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        campaign: result.campaign,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'SUBMIT_CAMPAIGN_LEAD') {
      const result = await submitCampaignLeadForm({
        payload: body.lead ?? body,
        ipAddress,
      });
      return NextResponse.json({
        ok: true,
        action,
        submission: result.submission,
        linkedCustomerCode: result.linkedCustomerCode,
        discountCode: result.discountCode,
        bonusPointsAwarded: result.bonusPointsAwarded,
        message: result.messageFa,
      });
    }

    if (action === 'DOWNLOAD_CH15_EXCEL') {
      const reportType = String(
        body.reportType || 'RFM_CUSTOMERS'
      ) as ChapterFifteenExcelReportType;
      if (
        reportType !== 'RFM_CUSTOMERS' &&
        reportType !== 'AUTOMATION_WAITLIST'
      ) {
        return NextResponse.json(
          { ok: false, error: 'نوع گزارش اکسل انتخاب‌شده نامعتبر است.' },
          { status: 400 }
        );
      }

      const result = await generateChapterFifteenExcelReport({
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
      { ok: false, error: 'عملیات درخواستی فصل ۱۵ پشتیبانی نمی‌شود.' },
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
      'خطای داخلی در پردازش عملیات CRM و بازاریابی.'
    );
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
