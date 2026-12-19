import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  createCourierShipment,
  generateChapterSeventeenExcelReport,
  getChapterSeventeenSnapshot,
  inquireMoadianInvoiceStatus,
  issueBarcodesForShipments,
  issueOfficialTaxInvoice,
  markBatchLabelsPrinted,
  sendInvoiceToMoadian,
  syncCourierTrackingStatus,
  updateTaxpayerProfile,
  updateTaxProductMapping,
  type ChapterSeventeenExcelReportType,
} from '../../../../src/db/chapter17-queries.ts';

function extractClientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1'
  );
}

function resolveErrorStatus(message: string): number {
  if (
    message.includes('403') ||
    message.includes('دسترسی رد شد') ||
    message.includes('دسترسی انبار رد شد') ||
    message.includes('دسترسی مستقیم مجاز نیست')
  ) {
    return 403;
  }
  if (message.includes('یافت نشد')) return 404;
  return 400;
}

export async function GET(req: NextRequest) {
  try {
    await requireBffStaffActor(req, 'SETTLE_RMA_WALLET');
    const data = await getChapterSeventeenSnapshot();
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
        : 'خطا در دریافت داده‌های ماژول مالیات، مودیان و ارسال پستی.';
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

    if (action === 'UPDATE_TAXPAYER_PROFILE') {
      const result = await updateTaxpayerProfile({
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

    if (action === 'UPDATE_SSTID_MAPPING') {
      const result = await updateTaxProductMapping({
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

    if (action === 'ISSUE_OFFICIAL_INVOICE') {
      const result = await issueOfficialTaxInvoice({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        invoice: result.invoice,
        data: result.snapshot,
      });
    }

    if (action === 'SEND_TO_MOADIAN') {
      const result = await sendInvoiceToMoadian({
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

    if (action === 'INQUIRE_MOADIAN_STATUS') {
      const result = await inquireMoadianInvoiceStatus({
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

    if (action === 'CREATE_COURIER_SHIPMENT') {
      const result = await createCourierShipment({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        shipment: result.shipment,
        data: result.snapshot,
      });
    }

    if (action === 'ISSUE_SHIPMENT_BARCODES') {
      const result = await issueBarcodesForShipments({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        issuedCount: result.issuedCount,
        data: result.snapshot,
      });
    }

    if (action === 'MARK_BATCH_LABELS_PRINTED') {
      const result = await markBatchLabelsPrinted({
        actorUid,
        ipAddress,
        payload: body,
      });
      return NextResponse.json({
        ok: true,
        messageFa: result.messageFa,
        printedCount: result.printedCount,
        data: result.snapshot,
      });
    }

    if (action === 'SYNC_COURIER_TRACKING') {
      const result = await syncCourierTrackingStatus({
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

    if (action === 'DOWNLOAD_CH17_EXCEL') {
      const rawType = String(body.reportType || 'MOADIAN_TAX_LEDGER');
      const allowedTypes: ChapterSeventeenExcelReportType[] = [
        'MOADIAN_TAX_LEDGER',
        'COURIER_SHIPMENTS',
      ];
      if (!allowedTypes.includes(rawType as ChapterSeventeenExcelReportType)) {
        return NextResponse.json(
          { ok: false, error: 'نوع گزارش اکسل انتخاب‌شده معتبر نیست.' },
          { status: 400 }
        );
      }
      const excel = await generateChapterSeventeenExcelReport({
        actorUid,
        ipAddress,
        reportType: rawType as ChapterSeventeenExcelReportType,
      });
      return NextResponse.json({
        ok: true,
        filename: excel.filename,
        contentXml: excel.contentXml,
        rowCount: excel.rowCount,
      });
    }

    return NextResponse.json(
      { ok: false, error: `عملیات نامعتبر برای لایه BFF فصل ۱۷: ${action}` },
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
      'خطا در پردازش عملیات مالیاتی/مودیان/ارسال پستی.'
    );
    return NextResponse.json(
      { ok: false, error: message },
      { status: resolveErrorStatus(message) }
    );
  }
}
