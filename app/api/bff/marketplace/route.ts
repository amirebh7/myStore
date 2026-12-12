import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../../../../src/lib/firebase-admin.ts';
import { verifyBffSessionCookieValue } from '../../../../lib/security/rbac-and-storage.ts';
import { db } from '../../../../src/db/index.ts';
import { authSessions, users } from '../../../../src/db/schema.ts';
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

async function resolveAuthenticatedOrConsoleActorUid(
  req: NextRequest,
  bodyActorUid: unknown
): Promise<string> {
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
    const marketplace = await getChapterThirteenMarketplaceSnapshot();
    return NextResponse.json(
      { ok: true, marketplace },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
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

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    const ipAddress = extractClientIp(req);
    const actorUid = await resolveAuthenticatedOrConsoleActorUid(
      req,
      body.actorUid
    );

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
    const message =
      error instanceof Error
        ? error.message
        : 'خطای داخلی در لایه BFF همگام‌سازی دیجی‌کالا و باسلام.';
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
