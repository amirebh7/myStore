import crypto from 'crypto';
import { desc, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminReportExports,
  auditLogs,
  inventoryStocks,
  orders,
  printTemplates,
  products,
  productVariants,
  users,
  vendors,
  warehouses,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import { formatJalaliDate, formatJalaliDateTime } from '../../lib/jalali.ts';
import {
  buildRtlExcelXml,
  type ExcelColumnSpec,
} from '../../lib/reports/excel-exporter.ts';

const ALLOWED_FONT_FAMILIES = new Set([
  'VAZIRMATN',
  'READEX_PRO',
  'NOTO_NASKH',
  'TAHOMA_CLASSIC',
  'JETBRAINS_MONO',
]);

const ALLOWED_ORDER_STATUSES = new Set([
  'PENDING_PAYMENT',
  'PAID',
  'PREPARING',
  'DISPATCHED',
  'DELIVERED',
  'CANCELLED',
]);

async function resolveStaffActor(actorUid: string) {
  const [staff] = await db
    .select()
    .from(users)
    .where(eq(users.uid, actorUid))
    .limit(1);
  if (!staff) {
    throw new Error(`اپراتور با شناسه «${actorUid}» در سیستم یافت نشد.`);
  }
  return staff;
}

/**
 * تزریق داده‌های نمونه فصل ۸:
 * ۱. دو قالب چاپ قابل تنظیم در دیتابیس (لیبل آدرس A5 و فاکتور فروش A4)
 * ۲. تکمیل مشخصات گیرنده/آدرس و افزودن سفارش‌های چندروزه برای تقویم شمسی و چاپ دسته‌ای واقعی
 * ۳. ثبت دو گزارش نمونه در تاریخچه خروجی‌های مدیریت
 */
export async function seedChapterEightFoundation() {
  const existingTemplates = await db.select().from(printTemplates);
  if (existingTemplates.length < 2) {
    await db
      .insert(printTemplates)
      .values([
        {
          templateKey: 'A5_SHIPPING_LABEL',
          titleFa: 'قالب استاندارد لیبل پستی و ارسال مرسوله (A5)',
          paperSize: 'A5',
          fontFamily: 'VAZIRMATN',
          baseFontSizePx: 12,
          headingFontSizePx: 16,
          marginMm: 8,
          storeTitleFa: 'فروشگاه تخصصی فولاد و قله — واحد لجستیک و ارسال',
          senderPhone: '051-38429000',
          senderAddressFa:
            'خراسان رضوی، مشهد، بلوار وکیل‌آباد، پلاک ۴۱۲، مرکز پردازش و بسته‌بندی فولاد و قله',
          senderPostalCode: '9177948115',
          showBarcode: true,
          showSerialWarranty: true,
          showOrderNote: true,
          footerNoteFa:
            'لطفاً هنگام تحویل مرسوله، سلامت فیزیکی کارتن و پلمپ امنیتی فولاد و قله را بررسی نمایید.',
          updatedByUid: 'STAFF-SUPER-01',
        },
        {
          templateKey: 'A4_SALES_INVOICE',
          titleFa: 'قالب استاندارد فاکتور فروش و گارانتی کالا (A4)',
          paperSize: 'A4',
          fontFamily: 'VAZIRMATN',
          baseFontSizePx: 12,
          headingFontSizePx: 18,
          marginMm: 12,
          storeTitleFa:
            'فولاد و قله — مرجع ابزارآلات صنعتی ساختمانی و تجهیزات کمپینگ',
          senderPhone: '051-38429000',
          senderAddressFa:
            'خراسان رضوی، مشهد، بلوار وکیل‌آباد، ساختمان مرکزی فولاد و قله، طبقه ۲',
          senderPostalCode: '9177948115',
          showBarcode: true,
          showSerialWarranty: true,
          showOrderNote: true,
          footerNoteFa:
            'کالاهای دارای شماره سریال ثبت‌شده در این فاکتور، از تاریخ صدور شامل گارانتی اصالت و سلامت فنی می‌باشند.',
          updatedByUid: 'STAFF-SUPER-01',
        },
      ])
      .onConflictDoNothing();
  }

  // تکمیل و غنی‌سازی سفارش‌ها برای تست واقعی چاپ دسته‌ای چندسفارشی و تقویم شمسی
  const allVendors = await db.select().from(vendors);
  const allWarehouses = await db.select().from(warehouses);
  const allUsers = await db.select().from(users);
  const mainVendor = allVendors[0];
  const whTools = allWarehouses[0];
  const whCamp = allWarehouses[1] ?? allWarehouses[0];
  const primaryUser = allUsers[0];

  if (mainVendor && whTools) {
    // به‌روزرسانی ORD-1404-1001 اگر فاقد آدرس گیرنده باشد
    const [existing1001] = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, 'ORD-1404-1001'))
      .limit(1);

    if (existing1001 && !existing1001.recipientAddressFa) {
      await db
        .update(orders)
        .set({
          status: 'PREPARING',
          recipientNameFa: 'مهندس امیرمحمد رادمنش',
          recipientPhone: '09121112233',
          recipientCityFa: 'مشهد',
          recipientAddressFa:
            'مشهد، بلوار سجاد، خیابان بهارستان ۴، پلاک ۲۸، واحد ۳',
          recipientPostalCode: '9187834125',
          packageWeightGrams: 2450,
          itemsSummaryJson: [
            {
              sku: 'TL-DRL-20V-PRO-YLW-2B',
              titleFa:
                'دریل چکشی شارژی براش‌لس ۲۰ ولت صنعتی VoltMaster Pro (پک ۲ باتری)',
              qty: 1,
              unitPriceToman: 11850000,
              serialCode: 'SN-VM20V-1404-8801',
            },
          ],
        })
        .where(eq(orders.id, existing1001.id));
    }

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const sampleBatchOrders = [
      {
        orderNumber: 'ORD-1404-1042',
        userId: primaryUser?.id ?? null,
        vendorId: mainVendor.id,
        warehouseId: whTools.id,
        salesChannel: 'WEBSITE',
        status: 'PREPARING',
        shippingCarrier: 'MASHHAD_COURIER',
        trackingCode: 'MHD-1404-9042',
        totalAmountToman: 17900000,
        recipientNameFa: 'مهندس کیوان جعفری',
        recipientPhone: '09153118822',
        recipientCityFa: 'مشهد',
        recipientAddressFa:
          'مشهد، بلوار هاشمیه، هاشمیه ۲۲، ساختمان مهندسان، طبقه ۴',
        recipientPostalCode: '9178655214',
        packageWeightGrams: 1950,
        itemsSummaryJson: [
          {
            sku: 'TL-LSR-360-GRN-SLV-STD',
            titleFa: 'تراز لیزری ۳۶۰ درجه سه بعدی نور سبز صنعتی Rugby 640G',
            qty: 1,
            unitPriceToman: 17900000,
            serialCode: 'SN-LEICA640-1404-5501',
          },
        ],
        createdAt: new Date(now - 3 * 60 * 60 * 1000),
      },
      {
        orderNumber: 'ORD-1404-1043',
        userId: primaryUser?.id ?? null,
        vendorId: mainVendor.id,
        warehouseId: whCamp.id,
        salesChannel: 'WEBSITE',
        status: 'PAID',
        shippingCarrier: 'TIPAX',
        trackingCode: 'TPX-1404-6621940',
        totalAmountToman: 29850000,
        recipientNameFa: 'سعید رحمانی (باشگاه کوهنوردی دماوند)',
        recipientPhone: '09128894411',
        recipientCityFa: 'تهران',
        recipientAddressFa:
          'تهران، خیابان شریعتی، بالاتر از میرداماد، کوچه زیبا، پلاک ۱۷، واحد ۲',
        recipientPostalCode: '1948833211',
        packageWeightGrams: 3980,
        itemsSummaryJson: [
          {
            sku: 'CP-TNT-ALP-4S-NVY-3P',
            titleFa: 'چادر کوهنوردی دوپوش ۴ فصل ژئودزیک Alpine X-Pro (۳ نفره)',
            qty: 1,
            unitPriceToman: 22400000,
            serialCode: 'SN-ALP4S-1404-4101',
          },
          {
            sku: 'CP-STV-TIT-UL-GRY-1L',
            titleFa: 'ست سرشعله تیتانیومی تاشو و قابلمه کمپینگ Primus Ultra',
            qty: 1,
            unitPriceToman: 7450000,
            serialCode: null,
          },
        ],
        createdAt: new Date(now - 1 * dayMs),
      },
      {
        orderNumber: 'ORD-1404-1044',
        userId: primaryUser?.id ?? null,
        vendorId: mainVendor.id,
        warehouseId: whTools.id,
        salesChannel: 'B2B_PANEL',
        status: 'DISPATCHED',
        shippingCarrier: 'POST',
        trackingCode: '98420140400881234567',
        totalAmountToman: 28400000,
        recipientNameFa: 'شرکت سازه‌گستر سپاهان (آقای مرتضوی)',
        recipientPhone: '09131129944',
        recipientCityFa: 'اصفهان',
        recipientAddressFa:
          'اصفهان، شهرک صنعتی جی، خیابان ششم، پلاک ۱۰۸، واحد تدارکات',
        recipientPostalCode: '8159413811',
        packageWeightGrams: 4600,
        itemsSummaryJson: [
          {
            sku: 'TL-DRL-20V-PRO-SLATE-5A',
            titleFa:
              'دریل چکشی شارژی براش‌لس ۲۰ ولت VoltMaster Pro (پک ۵ آمپر ProCore)',
            qty: 2,
            unitPriceToman: 14200000,
            serialCode: 'SN-VM20V-1404-8802',
          },
        ],
        createdAt: new Date(now - 3 * dayMs),
      },
      {
        orderNumber: 'ORD-1404-1045',
        userId: primaryUser?.id ?? null,
        vendorId: mainVendor.id,
        warehouseId: whCamp.id,
        salesChannel: 'TOROB_DIRECT',
        status: 'DELIVERED',
        shippingCarrier: 'POST',
        trackingCode: '98420140400887654321',
        totalAmountToman: 26900000,
        recipientNameFa: 'مریم شریعتی',
        recipientPhone: '09177113399',
        recipientCityFa: 'شیراز',
        recipientAddressFa:
          'شیراز، بلوار چمران، کوچه ۱۴، ساختمان سرو، طبقه ۵، واحد ۹',
        recipientPostalCode: '7194688123',
        packageWeightGrams: 4150,
        itemsSummaryJson: [
          {
            sku: 'CP-TNT-ALP-4S-ORN-4P',
            titleFa:
              'چادر کوهنوردی دوپوش ۴ فصل ژئودزیک Alpine X-Pro (۴ نفره بیس‌کمپ)',
            qty: 1,
            unitPriceToman: 26900000,
            serialCode: null,
          },
        ],
        createdAt: new Date(now - 6 * dayMs),
      },
    ];

    for (const ord of sampleBatchOrders) {
      await db.insert(orders).values(ord).onConflictDoNothing();
    }
  }

  const existingExports = await db.select().from(adminReportExports);
  if (existingExports.length === 0) {
    const todayJalali = formatJalaliDate(new Date());
    await db
      .insert(adminReportExports)
      .values([
        {
          exportCode: 'RPT-1404-801',
          reportType: 'BATCH_A5_LABELS',
          exportFormat: 'PDF_PRINT',
          jalaliDateRangeFa: `${todayJalali} تا ${todayJalali}`,
          recordCount: 3,
          actorUid: 'STAFF-WH1-02',
          summaryFa:
            'چاپ دسته‌ای ۳ برگه لیبل آدرس A5 با فونت وزیرمتن (۱۲px) جهت تحویل به پیک مشهد و تیپاکس.',
        },
        {
          exportCode: 'RPT-1404-802',
          reportType: 'SALES_RANGE',
          exportFormat: 'EXCEL_XLS',
          jalaliDateRangeFa: `۳۰ روز اخیر تا ${todayJalali}`,
          recordCount: 5,
          actorUid: 'STAFF-FIN-RMA-04',
          summaryFa:
            'خروجی فایل اکسل راست‌به‌چپ گزارش فروش بازه‌ای به تفکیک کانال فروش و وضعیت تسویه.',
        },
      ])
      .onConflictDoNothing();
  }
}

/**
 * ذخیره تنظیمات قالب چاپ A5 یا A4 (فونت، اندازه، حاشیه، مشخصات فرستنده و گزینه‌ها) در دیتابیس
 */
export async function updatePrintTemplateSettings(params: {
  templateKey: 'A5_SHIPPING_LABEL' | 'A4_SALES_INVOICE';
  fontFamily: string;
  baseFontSizePx: number;
  headingFontSizePx: number;
  marginMm: number;
  storeTitleFa: string;
  senderPhone: string;
  senderAddressFa: string;
  senderPostalCode: string;
  showBarcode: boolean;
  showSerialWarranty: boolean;
  showOrderNote: boolean;
  footerNoteFa: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);
  const canManageSystem = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'MANAGE_SYSTEM',
  });
  const canWarehouseOp = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'WAREHOUSE_STOCK_OP',
  });

  if (!canManageSystem.allowed && !canWarehouseOp.allowed) {
    throw new Error(
      'دسترسی رد شد (403 Forbidden): ذخیره قالب چاپ A5/A4 فقط برای «مدیرکل (SUPER_ADMIN)» یا «مدیر انبار (WAREHOUSE_MANAGER)» مجاز است.'
    );
  }

  const safeFont = ALLOWED_FONT_FAMILIES.has(params.fontFamily)
    ? params.fontFamily
    : 'VAZIRMATN';
  const baseFontSizePx = Math.max(9, Math.min(18, Math.round(params.baseFontSizePx || 12)));
  const headingFontSizePx = Math.max(
    13,
    Math.min(24, Math.round(params.headingFontSizePx || 16))
  );
  const marginMm = Math.max(4, Math.min(20, Math.round(params.marginMm || 8)));

  const [updated] = await db
    .update(printTemplates)
    .set({
      fontFamily: safeFont,
      baseFontSizePx,
      headingFontSizePx,
      marginMm,
      storeTitleFa: params.storeTitleFa.trim().slice(0, 120) || 'فولاد و قله',
      senderPhone: params.senderPhone.trim().slice(0, 40) || '051-38429000',
      senderAddressFa:
        params.senderAddressFa.trim().slice(0, 260) ||
        'مشهد، بلوار وکیل‌آباد، مرکز پردازش فولاد و قله',
      senderPostalCode: params.senderPostalCode.trim().slice(0, 20) || '9177948115',
      showBarcode: Boolean(params.showBarcode),
      showSerialWarranty: Boolean(params.showSerialWarranty),
      showOrderNote: Boolean(params.showOrderNote),
      footerNoteFa: params.footerNoteFa.trim().slice(0, 260),
      updatedByUid: staff.uid,
      updatedAt: new Date(),
    })
    .where(eq(printTemplates.templateKey, params.templateKey))
    .returning();

  if (!updated) {
    throw new Error('قالب چاپ انتخاب‌شده یافت نشد.');
  }

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: (canManageSystem.allowed
      ? canManageSystem.matchedRoles
      : canWarehouseOp.matchedRoles
    ).join('+'),
    action: 'ADMIN_PRINT_TEMPLATE_UPDATED',
    entityType: 'PRINT_TEMPLATE',
    entityId: updated.templateKey,
    diffJson: {
      fontFamily: updated.fontFamily,
      baseFontSizePx: updated.baseFontSizePx,
      headingFontSizePx: updated.headingFontSizePx,
      marginMm: updated.marginMm,
      showBarcode: updated.showBarcode,
      showSerialWarranty: updated.showSerialWarranty,
    },
    ipAddress: params.ipAddress,
  });

  return {
    template: updated,
    messageFa: `تنظیمات قالب «${updated.titleFa}» با فونت ${updated.fontFamily} و سایز ${updated.baseFontSizePx}px با موفقیت در PostgreSQL ذخیره شد.`,
  };
}

/**
 * تغییر وضعیت گروهی بسته‌های روزانه با کنترل دقیق دسترسی انبار مجاز (RBAC)
 */
export async function bulkUpdateOrderFulfillmentStatus(params: {
  orderIds: number[];
  targetStatus: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);
  if (!ALLOWED_ORDER_STATUSES.has(params.targetStatus)) {
    throw new Error('وضعیت مقصد انتخاب‌شده نامعتبر است.');
  }

  const cleanIds = Array.from(
    new Set(params.orderIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  );
  if (cleanIds.length === 0) {
    throw new Error('حداقل یک سفارش را برای تغییر وضعیت گروهی انتخاب کنید.');
  }

  const targetOrders = await db
    .select()
    .from(orders)
    .where(inArray(orders.id, cleanIds));

  if (targetOrders.length === 0) {
    throw new Error('سفارش‌های انتخاب‌شده در دیتابیس یافت نشدند.');
  }

  // کنترل دسترسی RBAC به تفکیک هر انبار سفارش
  for (const ord of targetOrders) {
    const rbac = evaluateRbacAccess({
      userRoles: staff.roles,
      allowedWarehouseIds: staff.allowedWarehouseIds,
      permissionCode: 'WAREHOUSE_STOCK_OP',
      targetWarehouseId: ord.warehouseId,
    });
    if (!rbac.allowed) {
      throw new Error(
        `به‌روزرسانی سفارش ${ord.orderNumber} (انبار #${ord.warehouseId}) مجاز نیست: ${rbac.reasonFa}`
      );
    }
  }

  const updated = await db
    .update(orders)
    .set({ status: params.targetStatus })
    .where(inArray(orders.id, cleanIds))
    .returning();

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: staff.roles.join('+'),
    action: 'ADMIN_BULK_ORDER_STATUS_UPDATED',
    entityType: 'ORDERS_BATCH',
    entityId: updated.map((o) => o.orderNumber).join(','),
    diffJson: {
      count: updated.length,
      targetStatus: params.targetStatus,
      orderNumbers: updated.map((o) => o.orderNumber),
    },
    ipAddress: params.ipAddress,
  });

  return {
    updatedCount: updated.length,
    messageFa: `وضعیت ${updated.length} بسته/سفارش با موفقیت به «${params.targetStatus}» به‌روزرسانی شد.`,
  };
}

/**
 * ثبت لاگ چاپ دسته‌ای لیبل A5، فاکتور A4 یا خروجی PDF گزارش
 */
export async function recordAdminReportExport(params: {
  reportType:
    | 'SALES_RANGE'
    | 'LOW_STOCK'
    | 'DAILY_PARCELS'
    | 'BATCH_A5_LABELS'
    | 'BATCH_A4_INVOICES';
  exportFormat: 'EXCEL_XLS' | 'CSV_UTF8' | 'PDF_PRINT';
  jalaliDateRangeFa: string;
  recordCount: number;
  summaryFa: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);
  const exportCode = `RPT-1404-${crypto.randomInt(1000, 9999)}`;

  const [created] = await db
    .insert(adminReportExports)
    .values({
      exportCode,
      reportType: params.reportType,
      exportFormat: params.exportFormat,
      jalaliDateRangeFa: params.jalaliDateRangeFa.slice(0, 80),
      recordCount: Math.max(0, Math.round(params.recordCount)),
      actorUid: staff.uid,
      summaryFa: params.summaryFa.slice(0, 260),
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: staff.roles.join('+'),
    action: 'ADMIN_REPORT_OR_PRINT_EXPORTED',
    entityType: 'ADMIN_REPORT_EXPORT',
    entityId: exportCode,
    diffJson: {
      reportType: params.reportType,
      exportFormat: params.exportFormat,
      recordCount: params.recordCount,
    },
    ipAddress: params.ipAddress,
  });

  return created;
}

/**
 * تولید واقعی فایل Excel راست‌به‌چپ برای ۳ گزارش اصلی پنل مدیریت با کنترل RBAC
 */
export async function generateAdminExcelReport(params: {
  reportType: 'SALES_RANGE' | 'LOW_STOCK' | 'DAILY_PARCELS';
  fromIso?: string;
  toIso?: string;
  jalaliRangeLabelFa?: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);

  // کنترل دسترسی RBAC بر اساس نوع گزارش
  const requiredPerm =
    params.reportType === 'SALES_RANGE'
      ? 'SETTLE_RMA_WALLET'
      : 'WAREHOUSE_STOCK_OP';
  const rbac = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: requiredPerm,
  });
  if (!rbac.allowed) {
    throw new Error(
      `دانلود گزارش ${params.reportType} مسدود شد: ${rbac.reasonFa}`
    );
  }

  const fromDate = params.fromIso ? new Date(params.fromIso) : null;
  const toDate = params.toIso ? new Date(params.toIso) : null;
  const jalaliRange =
    params.jalaliRangeLabelFa?.trim() ||
    `${fromDate ? formatJalaliDate(fromDate) : 'ابتدا'} تا ${
      toDate ? formatJalaliDate(toDate) : formatJalaliDate(new Date())
    }`;

  if (params.reportType === 'SALES_RANGE') {
    const [orderRows, whRows] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(warehouses),
    ]);
    const whMap = new Map(whRows.map((w) => [w.id, w.nameFa]));

    const filtered = orderRows.filter((o) => {
      const t = new Date(o.createdAt).getTime();
      if (fromDate && !isNaN(fromDate.getTime()) && t < fromDate.getTime()) {
        return false;
      }
      if (toDate && !isNaN(toDate.getTime()) && t > toDate.getTime()) {
        return false;
      }
      return true;
    });

    const columns: ExcelColumnSpec[] = [
      { headerFa: 'شماره سفارش', key: 'orderNumber', widthPx: 130 },
      { headerFa: 'تاریخ شمسی', key: 'jalaliDate', widthPx: 130 },
      { headerFa: 'گیرنده / مشتری', key: 'recipientNameFa', widthPx: 180 },
      { headerFa: 'شهر مقصد', key: 'recipientCityFa', widthPx: 110 },
      { headerFa: 'کانال فروش', key: 'salesChannel', widthPx: 110 },
      { headerFa: 'انبار پردازش', key: 'warehouseName', widthPx: 190 },
      { headerFa: 'ناوگان ارسال', key: 'shippingCarrier', widthPx: 120 },
      { headerFa: 'وضعیت', key: 'status', widthPx: 120 },
      { headerFa: 'مبلغ کل (تومان)', key: 'totalAmountToman', widthPx: 140, type: 'Number' },
    ];

    const rows = filtered.map((o) => ({
      orderNumber: o.orderNumber,
      jalaliDate: formatJalaliDateTime(o.createdAt),
      recipientNameFa: o.recipientNameFa || 'مشتری ثبت‌شده',
      recipientCityFa: o.recipientCityFa || 'تهران',
      salesChannel: o.salesChannel,
      warehouseName: whMap.get(o.warehouseId) || `#${o.warehouseId}`,
      shippingCarrier: o.shippingCarrier,
      status: o.status,
      totalAmountToman: o.totalAmountToman,
    }));

    const xml = buildRtlExcelXml({
      sheetNameFa: 'گزارش فروش بازه‌ای',
      reportTitleFa: 'گزارش فروش بازه‌ای فروشگاه فولاد و قله',
      jalaliRangeFa: jalaliRange,
      columns,
      rows,
    });

    await recordAdminReportExport({
      reportType: 'SALES_RANGE',
      exportFormat: 'EXCEL_XLS',
      jalaliDateRangeFa: jalaliRange,
      recordCount: rows.length,
      summaryFa: `دانلود فایل اکسل گزارش فروش بازه‌ای شامل ${rows.length} سفارش (${jalaliRange}).`,
      actorUid: staff.uid,
      ipAddress: params.ipAddress,
    });

    return {
      fileName: `foolad-gholleh-sales-report.xls`,
      contentXml: xml,
      recordCount: rows.length,
    };
  }

  if (params.reportType === 'LOW_STOCK') {
    const [stockRows, variantRows, productRows, whRows] = await Promise.all([
      db.select().from(inventoryStocks),
      db.select().from(productVariants),
      db.select().from(products),
      db.select().from(warehouses),
    ]);

    const varMap = new Map(variantRows.map((v) => [v.id, v]));
    const prodMap = new Map(productRows.map((p) => [p.id, p]));
    const whMap = new Map(whRows.map((w) => [w.id, w.nameFa]));

    const lowRows = stockRows
      .filter((s) => {
        const sellable = s.onHand - s.reserved;
        return sellable <= s.reorderPoint + 4;
      })
      .map((s) => {
        const v = varMap.get(s.variantId);
        const p = v ? prodMap.get(v.productId) : undefined;
        const sellable = s.onHand - s.reserved;
        return {
          sku: v?.sku || `#${s.variantId}`,
          productTitleFa: p?.titleFa || 'کالا',
          variantFa: v ? `${v.colorFa} — ${v.sizeOrModelFa}` : '—',
          warehouseName: whMap.get(s.warehouseId) || `#${s.warehouseId}`,
          onHand: s.onHand,
          reserved: s.reserved,
          sellable,
          reorderPoint: s.reorderPoint,
          alertLevel:
            sellable <= s.reorderPoint
              ? 'بحرانی — زیر نقطه سفارش مجدد'
              : 'هشدار — نزدیک به نقطه سفارش',
        };
      });

    const columns: ExcelColumnSpec[] = [
      { headerFa: 'کد تنوع (SKU)', key: 'sku', widthPx: 150 },
      { headerFa: 'نام محصول', key: 'productTitleFa', widthPx: 230 },
      { headerFa: 'تنوع', key: 'variantFa', widthPx: 180 },
      { headerFa: 'انبار', key: 'warehouseName', widthPx: 190 },
      { headerFa: 'موجودی فیزیکی', key: 'onHand', widthPx: 100, type: 'Number' },
      { headerFa: 'رزرو ۳۰ دقیقه‌ای', key: 'reserved', widthPx: 100, type: 'Number' },
      { headerFa: 'قابل فروش', key: 'sellable', widthPx: 100, type: 'Number' },
      { headerFa: 'نقطه سفارش مجدد', key: 'reorderPoint', widthPx: 110, type: 'Number' },
      { headerFa: 'سطح هشدار', key: 'alertLevel', widthPx: 180 },
    ];

    const xml = buildRtlExcelXml({
      sheetNameFa: 'کالاهای کم‌موجود',
      reportTitleFa: 'گزارش هشدار کالاهای کم‌موجود و نقطه سفارش مجدد — فولاد و قله',
      jalaliRangeFa: jalaliRange,
      columns,
      rows: lowRows,
    });

    await recordAdminReportExport({
      reportType: 'LOW_STOCK',
      exportFormat: 'EXCEL_XLS',
      jalaliDateRangeFa: jalaliRange,
      recordCount: lowRows.length,
      summaryFa: `دانلود فایل اکسل هشدار موجودی شامل ${lowRows.length} ردیف کالای کم‌موجود و نزدیک به نقطه سفارش.`,
      actorUid: staff.uid,
      ipAddress: params.ipAddress,
    });

    return {
      fileName: `foolad-gholleh-low-stock-alerts.xls`,
      contentXml: xml,
      recordCount: lowRows.length,
    };
  }

  // DAILY_PARCELS
  const [orderRows, whRows] = await Promise.all([
    db.select().from(orders).orderBy(desc(orders.createdAt)),
    db.select().from(warehouses),
  ]);
  const whMap = new Map(whRows.map((w) => [w.id, w.nameFa]));

  const parcelRows = orderRows.map((o) => ({
    orderNumber: o.orderNumber,
    jalaliDate: formatJalaliDateTime(o.createdAt),
    shippingCarrier: o.shippingCarrier,
    trackingCode: o.trackingCode || 'در انتظار صدور',
    recipientNameFa: o.recipientNameFa || 'خریدار',
    recipientPhone: o.recipientPhone || '—',
    recipientCityFa: o.recipientCityFa || 'مشهد',
    recipientPostalCode: o.recipientPostalCode || '—',
    packageWeightGrams: o.packageWeightGrams ?? 1500,
    warehouseName: whMap.get(o.warehouseId) || `#${o.warehouseId}`,
    status: o.status,
  }));

  const columns: ExcelColumnSpec[] = [
    { headerFa: 'شماره سفارش', key: 'orderNumber', widthPx: 130 },
    { headerFa: 'تاریخ ثبت شمسی', key: 'jalaliDate', widthPx: 130 },
    { headerFa: 'روش ارسال', key: 'shippingCarrier', widthPx: 120 },
    { headerFa: 'کد رهگیری', key: 'trackingCode', widthPx: 160 },
    { headerFa: 'نام گیرنده', key: 'recipientNameFa', widthPx: 170 },
    { headerFa: 'تلفن گیرنده', key: 'recipientPhone', widthPx: 120 },
    { headerFa: 'شهر مقصد', key: 'recipientCityFa', widthPx: 100 },
    { headerFa: 'کد پستی', key: 'recipientPostalCode', widthPx: 120 },
    { headerFa: 'وزن بسته (گرم)', key: 'packageWeightGrams', widthPx: 110, type: 'Number' },
    { headerFa: 'انبار مبدا', key: 'warehouseName', widthPx: 180 },
    { headerFa: 'وضعیت بسته', key: 'status', widthPx: 120 },
  ];

  const xml = buildRtlExcelXml({
    sheetNameFa: 'بسته‌های روزانه',
    reportTitleFa: 'مانیفست بسته‌های روزانه و ارسال ناوگان — فولاد و قله',
    jalaliRangeFa: jalaliRange,
    columns,
    rows: parcelRows,
  });

  await recordAdminReportExport({
    reportType: 'DAILY_PARCELS',
    exportFormat: 'EXCEL_XLS',
    jalaliDateRangeFa: jalaliRange,
    recordCount: parcelRows.length,
    summaryFa: `دانلود مانیفست اکسل بسته‌های روزانه شامل ${parcelRows.length} مرسوله.`,
    actorUid: staff.uid,
    ipAddress: params.ipAddress,
  });

  return {
    fileName: `foolad-gholleh-daily-parcels.xls`,
    contentXml: xml,
    recordCount: parcelRows.length,
  };
}
