import { NextRequest, NextResponse } from 'next/server';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  generateChapterThirteenExcelReport,
  getChapterThirteenMarketplaceSnapshot,
  ingestInboundMarketplaceOrder,
  reconcileMarketplaceSettlement,
  runChannelPriceAndStockSync,
  updateMarketplaceChannelConfig,
  updateMarketplaceOrderFulfillment,
  updateMarketplaceProductMapping,
  type MarketplaceExcelReportType,
} from '../../../../src/db/chapter13-queries.ts';
import type { MarketplaceChannelCode } from '../../../../lib/marketplace/channel-sync-engine.ts';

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
    await requireBffStaffActor(req, 'APPROVE_TELEGRAM_PRICE');
    const marketplace = await getChapterThirteenMarketplaceSnapshot();
    return NextResponse.json(
      { ok: true, marketplace },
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
        : 'خطا در دریافت وضعیت همگام‌سازی دیجی‌کالا و باسلام.';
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

    if (action === 'UPDATE_CHANNEL_CONFIG') {
      const result = await updateMarketplaceChannelConfig({
        payload: body.config ?? body,
        actorUid,
        ipAddress,
      });
      const marketplace = await getChapterThirteenMarketplaceSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.channel,
        message: result.messageFa,
        marketplace,
      });
    }

    if (action === 'UPDATE_PRODUCT_MAPPING') {
      const result = await updateMarketplaceProductMapping({
        payload: body.mapping ?? body,
        actorUid,
        ipAddress,
      });
      const marketplace = await getChapterThirteenMarketplaceSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.mapping,
        message: result.messageFa,
        marketplace,
      });
    }

    if (action === 'RUN_CHANNEL_SYNC') {
      const rawCh = String(body.channelCode || 'ALL');
      const channelCode: MarketplaceChannelCode | 'ALL' =
        rawCh === 'DIGIKALA' || rawCh === 'BASALAM' ? rawCh : 'ALL';
      const result = await runChannelPriceAndStockSync({
        channelCode,
        actorUid,
        ipAddress,
      });
      const marketplace = await getChapterThirteenMarketplaceSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.logs,
        message: result.messageFa,
        marketplace,
      });
    }

    if (action === 'INGEST_MARKETPLACE_ORDER') {
      const result = await ingestInboundMarketplaceOrder({
        payload: body.order ?? body,
        actorUid,
        ipAddress,
      });
      const marketplace = await getChapterThirteenMarketplaceSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.order,
        deduplicated: result.deduplicated,
        message: result.messageFa,
        marketplace,
      });
    }

    if (action === 'UPDATE_ORDER_FULFILLMENT') {
      const result = await updateMarketplaceOrderFulfillment({
        payload: body.fulfillment ?? body,
        actorUid,
        ipAddress,
      });
      const marketplace = await getChapterThirteenMarketplaceSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.order,
        message: result.messageFa,
        marketplace,
      });
    }

    if (action === 'RECONCILE_SETTLEMENT') {
      const result = await reconcileMarketplaceSettlement({
        payload: body.settlement ?? body,
        actorUid,
        ipAddress,
      });
      const marketplace = await getChapterThirteenMarketplaceSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.item,
        message: result.messageFa,
        marketplace,
      });
    }

    if (action === 'DOWNLOAD_MARKETPLACE_EXCEL') {
      const rawType = String(body.reportType || 'SETTLEMENT_RECONCILIATION');
      const reportType: MarketplaceExcelReportType =
        rawType === 'CHANNEL_PRICE_STOCK_MATRIX'
          ? 'CHANNEL_PRICE_STOCK_MATRIX'
          : 'SETTLEMENT_RECONCILIATION';

      const result = await generateChapterThirteenExcelReport({
        reportType,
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
      { ok: false, error: 'عملیات درخواستی در لایه BFF مارکت‌پلیس فصل ۱۳ نامعتبر است.' },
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
      'خطای داخلی در لایه BFF همگام‌سازی دیجی‌کالا و باسلام.'
    );
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
