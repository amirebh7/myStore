import { NextRequest, NextResponse } from 'next/server';
import {
  BffAuthenticationError,
  requireBffStaffActor,
} from '../../../../lib/security/bff-actor.ts';
import {
  generateChapterTwelveExcelReport,
  getChapterTwelveAccountingSnapshot,
  recalculateAllOrderProfitLedgers,
  recordOverheadExpense,
  recordPurchaseCostReceipt,
  syncUsdRateAndRepriceOptionalVariants,
  updateChannelRule,
  updateVariantPricingRule,
  type AccountingExcelReportType,
} from '../../../../src/db/chapter12-queries.ts';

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
    await requireBffStaffActor(req, 'SETTLE_RMA_WALLET');
    const accounting = await getChapterTwelveAccountingSnapshot();
    return NextResponse.json(
      {
        ok: true,
        accounting,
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
    const message =
      error instanceof Error
        ? error.message
        : 'خطا در دریافت اطلاعات موتور حسابداری فصل ۱۲.';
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

    const { actorUid } = await requireBffStaffActor(req, 'SETTLE_RMA_WALLET');
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    const ipAddress = extractClientIp(req);

    if (action === 'SYNC_USD_FX_RATE') {
      const mode =
        body.mode === 'MANUAL_OVERRIDE' ? 'MANUAL_OVERRIDE' : 'API_FETCH';
      const result = await syncUsdRateAndRepriceOptionalVariants({
        mode,
        manualUsdRateToman:
          body.manualUsdRateToman !== undefined
            ? Number(body.manualUsdRateToman)
            : undefined,
        autoSyncEnabled:
          typeof body.autoSyncEnabled === 'boolean'
            ? body.autoSyncEnabled
            : undefined,
        syncIntervalMinutes:
          body.syncIntervalMinutes !== undefined
            ? Number(body.syncIntervalMinutes)
            : undefined,
        roundingStepToman:
          body.roundingStepToman !== undefined
            ? Number(body.roundingStepToman)
            : undefined,
        actorUid,
        ipAddress,
      });
      const accounting = await getChapterTwelveAccountingSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        accounting,
      });
    }

    if (action === 'UPDATE_VARIANT_PRICING_RULE') {
      const result = await updateVariantPricingRule({
        payload: body.rule ?? body,
        actorUid,
        ipAddress,
      });
      const accounting = await getChapterTwelveAccountingSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.rule,
        message: result.messageFa,
        accounting,
      });
    }

    if (action === 'RECORD_PURCHASE_RECEIPT') {
      const result = await recordPurchaseCostReceipt({
        payload: body.receipt ?? body,
        actorUid,
        ipAddress,
      });
      const accounting = await getChapterTwelveAccountingSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.receipt,
        message: result.messageFa,
        accounting,
      });
    }

    if (action === 'RECORD_OVERHEAD_EXPENSE') {
      const result = await recordOverheadExpense({
        payload: body.expense ?? body,
        actorUid,
        ipAddress,
      });
      const accounting = await getChapterTwelveAccountingSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.expense,
        message: result.messageFa,
        accounting,
      });
    }

    if (action === 'UPDATE_CHANNEL_RULE') {
      const result = await updateChannelRule({
        payload: body.channelRule ?? body,
        actorUid,
        ipAddress,
      });
      const accounting = await getChapterTwelveAccountingSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.rule,
        message: result.messageFa,
        accounting,
      });
    }

    if (action === 'RECALCULATE_PROFIT_LEDGERS') {
      const result = await recalculateAllOrderProfitLedgers({
        actorUid,
        ipAddress,
      });
      const accounting = await getChapterTwelveAccountingSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        accounting,
      });
    }

    if (action === 'DOWNLOAD_ACCOUNTING_EXCEL') {
      const rawType = String(body.reportType || 'PNL_SUMMARY');
      const allowedTypes: AccountingExcelReportType[] = [
        'PNL_SUMMARY',
        'ORDER_PROFIT_ANALYSIS',
        'INVENTORY_VALUATION',
        'OVERHEAD_AND_RECEIPTS',
      ];
      const reportType: AccountingExcelReportType = allowedTypes.includes(
        rawType as AccountingExcelReportType
      )
        ? (rawType as AccountingExcelReportType)
        : 'PNL_SUMMARY';

      const result = await generateChapterTwelveExcelReport({
        reportType,
        fromIso: typeof body.fromIso === 'string' ? body.fromIso : undefined,
        toIso: typeof body.toIso === 'string' ? body.toIso : undefined,
        jalaliRangeLabelFa:
          typeof body.jalaliRangeLabelFa === 'string'
            ? body.jalaliRangeLabelFa
            : undefined,
        actorUid,
        ipAddress,
      });

      return NextResponse.json({
        ok: true,
        action,
        fileName: result.fileName,
        excelXml: result.excelXml,
        rowCount: result.rowCount,
        message: result.messageFa,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات درخواستی در لایه BFF حسابداری فصل ۱۲ نامعتبر است.' },
      { status: 400 }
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
        : 'خطای داخلی در لایه BFF موتور حسابداری فصل ۱۲.';
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
