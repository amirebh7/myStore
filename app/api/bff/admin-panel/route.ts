import { NextRequest, NextResponse } from 'next/server';
import { getChapterOneFoundationSnapshot } from '../../../../src/db/queries.ts';
import {
  bulkUpdateOrderFulfillmentStatus,
  generateAdminExcelReport,
  recordAdminReportExport,
  updatePrintTemplateSettings,
} from '../../../../src/db/chapter8-queries.ts';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';

/**
 * لایه BFF فصل ۸ — پنل ادمین فارسی، ذخیره قالب چاپ A5/A4 با فونت قابل تغییر، تغییر وضعیت گروهی بسته‌ها و خروجی واقعی Excel
 */
export async function POST(req: NextRequest) {
  try {
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: csrf.reasonFa || 'دسترسی مستقیم مجاز نیست؛ درخواست باید از طریق لایه BFF ارسال شود.',
        },
        { status: 403 }
      );
    }

    const { actorUid } = await requireBffStaffActor(req, 'MANAGE_SYSTEM');
    const body = await req.json();
    const action = String(body.action || '');
    const ipAddress = extractTrustedClientIp(req);

    if (action === 'SAVE_PRINT_TEMPLATE') {
      const templateKey =
        body.templateKey === 'A4_SALES_INVOICE'
          ? 'A4_SALES_INVOICE'
          : 'A5_SHIPPING_LABEL';

      const result = await updatePrintTemplateSettings({
        templateKey,
        fontFamily: String(body.fontFamily || 'VAZIRMATN'),
        baseFontSizePx: Number(body.baseFontSizePx || 12),
        headingFontSizePx: Number(body.headingFontSizePx || 16),
        marginMm: Number(body.marginMm || 8),
        storeTitleFa: String(body.storeTitleFa || ''),
        senderPhone: String(body.senderPhone || ''),
        senderAddressFa: String(body.senderAddressFa || ''),
        senderPostalCode: String(body.senderPostalCode || ''),
        showBarcode: Boolean(body.showBarcode),
        showSerialWarranty: Boolean(body.showSerialWarranty),
        showOrderNote: Boolean(body.showOrderNote),
        footerNoteFa: String(body.footerNoteFa || ''),
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
    }

    if (action === 'BULK_UPDATE_ORDERS') {
      const orderIds = Array.isArray(body.orderIds)
        ? body.orderIds.map((id: unknown) => Number(id))
        : [];
      const result = await bulkUpdateOrderFulfillmentStatus({
        orderIds,
        targetStatus: String(body.targetStatus || 'PREPARING'),
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
    }

    if (action === 'LOG_BATCH_PRINT') {
      const reportTypeRaw = String(body.reportType || 'BATCH_A5_LABELS');
      const reportType =
        reportTypeRaw === 'BATCH_A4_INVOICES'
          ? 'BATCH_A4_INVOICES'
          : reportTypeRaw === 'SALES_RANGE'
            ? 'SALES_RANGE'
            : 'BATCH_A5_LABELS';

      const created = await recordAdminReportExport({
        reportType,
        exportFormat: 'PDF_PRINT',
        jalaliDateRangeFa: String(body.jalaliDateRangeFa || 'امروز'),
        recordCount: Number(body.recordCount || 1),
        summaryFa: String(
          body.summaryFa || 'اجرای چاپ دسته‌ای / خروجی PDF از پنل مدیریت'
        ),
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result: created,
        message: `سند چاپ دسته‌ای/PDF (${created.exportCode}) در تاریخچه گزارش‌های مدیریت ثبت شد و صفحه چاپ آماده گردید.`,
        snapshot,
      });
    }

    if (action === 'DOWNLOAD_EXCEL_REPORT') {
      const rtRaw = String(body.reportType || 'SALES_RANGE');
      const reportType =
        rtRaw === 'LOW_STOCK'
          ? 'LOW_STOCK'
          : rtRaw === 'DAILY_PARCELS'
            ? 'DAILY_PARCELS'
            : 'SALES_RANGE';

      const report = await generateAdminExcelReport({
        reportType,
        fromIso: body.fromIso ? String(body.fromIso) : undefined,
        toIso: body.toIso ? String(body.toIso) : undefined,
        jalaliRangeLabelFa: body.jalaliRangeLabelFa
          ? String(body.jalaliRangeLabelFa)
          : undefined,
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        fileName: report.fileName,
        contentXml: report.contentXml,
        recordCount: report.recordCount,
        message: `فایل اکسل راست‌به‌چپ «${report.fileName}» (${report.recordCount} ردیف) آماده دانلود شد و در لاگ سیستم ثبت گردید.`,
        snapshot,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات درخواستی پنل مدیریت فصل ۸ نامعتبر است.' },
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
      'خطای داخلی در لایه BFF پنل مدیریت فصل ۸.'
    );
    return NextResponse.json(
      { ok: false, error: message },
      { status: message.includes('403') ? 403 : 400 }
    );
  }
}
