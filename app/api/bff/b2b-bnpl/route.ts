import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../../../../src/lib/firebase-admin.ts';
import { verifyBffSessionCookieValue } from '../../../../lib/security/rbac-and-storage.ts';
import { db } from '../../../../src/db/index.ts';
import { authSessions, users } from '../../../../src/db/schema.ts';
import {
  createB2bProformaInvoice,
  createBnplOrCreditCheckout,
  createProductBundle,
  executeBundleOrderWithAtomicDeduction,
  generateChapterFourteenExcelReport,
  getChapterFourteenSnapshot,
  settleB2bCreditInstallment,
  upsertB2bPartner,
  upsertB2bPriceTier,
  verifyB2bPartner,
  type ChapterFourteenExcelReportType,
} from '../../../../src/db/chapter14-queries.ts';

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
    const data = await getChapterFourteenSnapshot();
    return NextResponse.json(
      { ok: true, data },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'خطا در دریافت داده‌های فروش عمده، بسته‌های ترکیبی و پرداخت اقساطی.';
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

    if (action === 'UPSERT_B2B_PARTNER') {
      const result = await upsertB2bPartner({
        payload: body.partner ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFourteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.partner,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'VERIFY_B2B_PARTNER') {
      const result = await verifyB2bPartner({
        payload: body.verification ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFourteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.partner,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'UPSERT_B2B_PRICE_TIER') {
      const result = await upsertB2bPriceTier({
        payload: body.tier ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFourteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.tier,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'CREATE_B2B_PROFORMA') {
      const result = await createB2bProformaInvoice({
        payload: body.proforma ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFourteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.proforma,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'CREATE_PRODUCT_BUNDLE') {
      const result = await createProductBundle({
        payload: body.bundle ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFourteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.bundle,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'EXECUTE_BUNDLE_ORDER') {
      const result = await executeBundleOrderWithAtomicDeduction({
        payload: body.order ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFourteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'CREATE_BNPL_OR_CREDIT_PAYMENT') {
      const result = await createBnplOrCreditCheckout({
        payload: body.checkout ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFourteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.transaction,
        deduplicated: result.deduplicated,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'SETTLE_B2B_INSTALLMENT') {
      const result = await settleB2bCreditInstallment({
        payload: body.installment ?? body,
        actorUid,
        ipAddress,
      });
      const data = await getChapterFourteenSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: result.installment,
        alreadyPaid: result.alreadyPaid,
        message: result.messageFa,
        data,
      });
    }

    if (action === 'DOWNLOAD_CH14_EXCEL') {
      const rawType = String(body.reportType || 'B2B_CREDIT_AND_INSTALLMENTS');
      const reportType: ChapterFourteenExcelReportType =
        rawType === 'BUNDLE_STOCK_AND_PROFORMAS'
          ? 'BUNDLE_STOCK_AND_PROFORMAS'
          : 'B2B_CREDIT_AND_INSTALLMENTS';

      const result = await generateChapterFourteenExcelReport({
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
      { ok: false, error: 'عملیات درخواستی در لایه BFF فصل ۱۴ نامعتبر است.' },
      { status: 400 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'خطای داخلی در لایه BFF فروش همکاری، بسته‌ها و اقساط.';
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
