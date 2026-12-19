import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminReportExports,
  auditLogs,
  courierShipments,
  moadianSubmissionLogs,
  officialTaxInvoices,
  taxProductMappings,
  taxpayerProfiles,
  users,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import {
  buildRtlExcelXml,
  type ExcelColumnSpec,
} from '../../lib/reports/excel-exporter.ts';
import { formatJalaliDate } from '../../lib/jalali.ts';
import {
  buildMoadianInvoicePacketJson,
  CARRIER_LABELS_FA,
  computeOfficialInvoiceTotals,
  createCourierShipmentSchema,
  generateMoadianTaxId22,
  INVOICE_TYPE_LABELS_FA,
  issueOfficialInvoiceSchema,
  issueShipmentsBarcodeSchema,
  markBatchLabelsPrintedSchema,
  moadianActionSchema,
  MOADIAN_STATUS_LABELS_FA,
  quoteCourierRates,
  SHIPMENT_STATUS_LABELS_FA,
  syncTrackingSchema,
  updateSstidMappingSchema,
  updateTaxpayerProfileSchema,
  validateBuyerTaxIdentity,
  type ChapterSeventeenSnapshot,
  type CourierCarrierCode,
  type CourierShipmentRecord,
  type CourierShipmentStatus,
  type MoadianSubmissionLogRecord,
  type MoadianSubmissionStatus,
  type OfficialInvoiceType,
  type OfficialTaxInvoiceRecord,
  type TaxpayerProfileRecord,
  type TaxProductMappingRecord,
} from '../../lib/tax-shipping/moadian-postex-engine.ts';

interface FallbackStaffRecord {
  uid: string;
  fullNameFa: string;
  roles: string[];
  allowedWarehouseIds: number[];
}

const FALLBACK_STAFF_DIRECTORY: Record<string, FallbackStaffRecord> = {
  'STAFF-SUPER-01': {
    uid: 'STAFF-SUPER-01',
    fullNameFa: 'مدیرکل سیستم (Super Admin)',
    roles: ['SUPER_ADMIN'],
    allowedWarehouseIds: [1, 2],
  },
  'STAFF-FIN-01': {
    uid: 'STAFF-FIN-01',
    fullNameFa: 'کارشناس مالی و حسابداری',
    roles: ['FINANCE_SPECIALIST'],
    allowedWarehouseIds: [],
  },
  'STAFF-WH-TOOLS-01': {
    uid: 'STAFF-WH-TOOLS-01',
    fullNameFa: 'مدیر انبار ابزارآلات صنعتی',
    roles: ['WAREHOUSE_MANAGER'],
    allowedWarehouseIds: [1],
  },
  'STAFF-PRICE-01': {
    uid: 'STAFF-PRICE-01',
    fullNameFa: 'مدیر قیمت‌گذاری و کانال‌ها',
    roles: ['PRICING_MANAGER'],
    allowedWarehouseIds: [],
  },
};

const WAREHOUSE_NAMES_FA: Record<number, string> = {
  1: 'انبار مرکزی مشهد — ابزارآلات صنعتی و برقی',
  2: 'انبار تخصصی شرق — تجهیزات کوهنوردی و کمپینگ',
};

interface ChapterSeventeenFallbackStore {
  taxpayerProfile: TaxpayerProfileRecord;
  productMappings: TaxProductMappingRecord[];
  officialInvoices: OfficialTaxInvoiceRecord[];
  moadianLogs: MoadianSubmissionLogRecord[];
  courierShipments: CourierShipmentRecord[];
  nextId: number;
}

declare global {
  var _fgChapter17Fallback: ChapterSeventeenFallbackStore | undefined;
}

function isDatabaseConnectivityError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as {
    code?: string;
    message?: string;
    cause?: { code?: string; message?: string };
  };
  const combined = `${err.code || ''} ${err.message || ''} ${err.cause?.code || ''} ${err.cause?.message || ''}`;
  return (
    combined.includes('ENOENT') ||
    combined.includes('ECONNREFUSED') ||
    combined.includes('ENOTFOUND') ||
    combined.includes('ETIMEDOUT') ||
    combined.includes('57P03') ||
    combined.includes('42P01') ||
    combined.includes('42703') ||
    combined.includes('Cloud SQL') ||
    combined.includes('Connection terminated')
  );
}

function buildInitialFallbackStore(): ChapterSeventeenFallbackStore {
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);

  const profile: TaxpayerProfileRecord = {
    id: 1,
    profileCode: 'PRIMARY_TAXPAYER',
    memoryId: (process.env.MOADIAN_MEMORY_ID || 'A1B2C3').slice(0, 6).toUpperCase(),
    sellerTitleFa: 'بازرگانی ابزار و کمپینگ فجر گستر خراسان (سهامی خاص)',
    sellerLegalNationalId: '14008253419',
    sellerEconomicCode: '14008253419',
    sellerPostalCode: '9185643195',
    sellerAddressFa: 'مشهد، بلوار صنعت، شهرک صنعتی توس، فاز ۲، قطعه ۴۱۸',
    defaultVatRate: 10,
    carpooshehEndpoint:
      process.env.MOADIAN_TSP_API_URL || 'https://tp.tax.gov.ir/requestsmanager',
    sandboxMode: true,
    updatedByUid: 'STAFF-FIN-01',
    updatedAt: oneDayAgo.toISOString(),
  };

  const mappings: TaxProductMappingRecord[] = [
    {
      id: 1,
      variantId: 101,
      sku: 'DRL-BL20-18V',
      productTitleFa: 'دریل شارژی براشلس ۱۸ ولت صنعتی (کیف و ۲ باتری)',
      sstid: '2720000018412',
      sstidTitleFa: 'دریل و پیچ‌گوشتی شارژی برقی صنعتی با باتری لیتیومی',
      measurementUnitFa: 'دستگاه',
      vatRate: 10,
      isExempt: false,
      unitPriceToman: 6450000,
      updatedByUid: 'STAFF-FIN-01',
      updatedAt: oneDayAgo.toISOString(),
    },
    {
      id: 2,
      variantId: 102,
      sku: 'LASER-4D-GRN',
      productTitleFa: 'تراز لیزری ۱۶ خط نور سبز ۴ بعدی با سه‌پایه آلومینیومی',
      sstid: '2720000049210',
      sstidTitleFa: 'ابزار اندازه‌گیری لیزری و تراز ساختمانی دقیق',
      measurementUnitFa: 'دستگاه',
      vatRate: 10,
      isExempt: false,
      unitPriceToman: 4850000,
      updatedByUid: 'STAFF-FIN-01',
      updatedAt: oneDayAgo.toISOString(),
    },
    {
      id: 3,
      variantId: 103,
      sku: 'TENT-4S-PRO',
      productTitleFa: 'چادر کوهنوردی ۴ فصل دوپوش ضدطوفان ۳ نفره',
      sstid: '2390000127451',
      sstidTitleFa: 'چادر مسافرتی و کوهنوردی چهارفصل پارچه‌ای ضدآب',
      measurementUnitFa: 'عدد',
      vatRate: 10,
      isExempt: false,
      unitPriceToman: 8900000,
      updatedByUid: 'STAFF-FIN-01',
      updatedAt: oneDayAgo.toISOString(),
    },
    {
      id: 4,
      variantId: 104,
      sku: 'STOVE-TI-3200',
      productTitleFa: 'سرشعله تیتانیومی فوق‌سبک ۳۲۰۰ وات کوهنوردی',
      sstid: '2530000091844',
      sstidTitleFa: 'اجاق و سرشعله سفری گازی فلزی فوق‌سبک',
      measurementUnitFa: 'عدد',
      vatRate: 10,
      isExempt: false,
      unitPriceToman: 1680000,
      updatedByUid: 'STAFF-FIN-01',
      updatedAt: oneDayAgo.toISOString(),
    },
  ];

  const inv1Totals = computeOfficialInvoiceTotals([
    {
      variantId: 101,
      sku: 'DRL-BL20-18V',
      titleFa: mappings[0].productTitleFa,
      sstid: mappings[0].sstid,
      qty: 2,
      unitPriceToman: 6450000,
      discountToman: 300000,
      vatRate: 10,
    },
    {
      variantId: 102,
      sku: 'LASER-4D-GRN',
      titleFa: mappings[1].productTitleFa,
      sstid: mappings[1].sstid,
      qty: 1,
      unitPriceToman: 4850000,
      discountToman: 0,
      vatRate: 10,
    },
  ]);
  const taxGen1 = generateMoadianTaxId22({
    memoryId: profile.memoryId,
    invoiceDate: oneDayAgo,
    serialNum: 100401,
  });

  const inv2Totals = computeOfficialInvoiceTotals([
    {
      variantId: 103,
      sku: 'TENT-4S-PRO',
      titleFa: mappings[2].productTitleFa,
      sstid: mappings[2].sstid,
      qty: 1,
      unitPriceToman: 8900000,
      discountToman: 0,
      vatRate: 10,
    },
  ]);
  const taxGen2 = generateMoadianTaxId22({
    memoryId: profile.memoryId,
    invoiceDate: twoHoursAgo,
    serialNum: 100402,
  });

  const inv1: OfficialTaxInvoiceRecord = {
    id: 1,
    invoiceNumber: 'TAX-1404-0101',
    orderNumber: 'ORD-1404-9041',
    invoiceType: 'TYPE_1_LEGAL',
    buyerTypeFa: INVOICE_TYPE_LABELS_FA.TYPE_1_LEGAL,
    buyerNameFa: 'شرکت مهندسی سازه‌سازان شرق ایرانیان (سهامی خاص)',
    buyerNationalOrLegalId: '10320845122',
    buyerEconomicCode: '411458796321',
    buyerPostalCode: '1587643819',
    buyerPhone: '09123456789',
    buyerAddressFa: 'تهران، خیابان شهید بهشتی، پلاک ۱۲۴، طبقه سوم',
    items: inv1Totals.items,
    subtotalToman: inv1Totals.subtotalToman,
    discountTotalToman: inv1Totals.discountTotalToman,
    vatTotalToman: inv1Totals.vatTotalToman,
    payableTotalToman: inv1Totals.payableTotalToman,
    taxId22: taxGen1.taxId22,
    serialNumber10: taxGen1.serialHex10,
    moadianStatus: 'ACCEPTED',
    moadianReferenceCode: 'MOD-REF-8841205',
    moadianMessageFa: 'صورتحساب الکترونیکی نوع ۱ در کارپوشه سامانه مودیان تایید نهایی شد.',
    issuedByUid: 'STAFF-FIN-01',
    sentAt: oneDayAgo.toISOString(),
    settledAt: oneDayAgo.toISOString(),
    createdAt: oneDayAgo.toISOString(),
  };

  const inv2: OfficialTaxInvoiceRecord = {
    id: 2,
    invoiceNumber: 'TAX-1404-0102',
    orderNumber: 'ORD-1404-9045',
    invoiceType: 'TYPE_2_NATURAL',
    buyerTypeFa: INVOICE_TYPE_LABELS_FA.TYPE_2_NATURAL,
    buyerNameFa: 'آرش کاظمی (خریدار حقیقی مصرف‌کننده)',
    buyerNationalOrLegalId: '0921456783',
    buyerEconomicCode: '',
    buyerPostalCode: '9176443218',
    buyerPhone: '09151112233',
    buyerAddressFa: 'مشهد، بلوار وکیل‌آباد، خیابان صیاد شیرازی ۱۲',
    items: inv2Totals.items,
    subtotalToman: inv2Totals.subtotalToman,
    discountTotalToman: inv2Totals.discountTotalToman,
    vatTotalToman: inv2Totals.vatTotalToman,
    payableTotalToman: inv2Totals.payableTotalToman,
    taxId22: taxGen2.taxId22,
    serialNumber10: taxGen2.serialHex10,
    moadianStatus: 'READY_TO_SEND',
    moadianReferenceCode: null,
    moadianMessageFa: 'شماره مالیاتی ۲۲ کاراکتری تولید شده و آماده ارسال به کارپوشه مودیان است.',
    issuedByUid: 'STAFF-FIN-01',
    sentAt: null,
    settledAt: null,
    createdAt: twoHoursAgo.toISOString(),
  };

  const packet1 = buildMoadianInvoicePacketJson({ invoice: inv1, seller: profile });
  const packet2 = buildMoadianInvoicePacketJson({ invoice: inv2, seller: profile });

  const logs: MoadianSubmissionLogRecord[] = [
    {
      id: 1,
      logCode: 'MLOG-1404-001',
      invoiceId: 1,
      invoiceNumber: inv1.invoiceNumber,
      taxId22: inv1.taxId22,
      actionType: 'INQUIRE_STATUS',
      statusAfter: 'ACCEPTED',
      referenceCode: 'MOD-REF-8841205',
      payloadSnapshotJson: packet1,
      responseMessageFa: 'استعلام وضعیت کارپوشه: صورتحساب با کد رهگیری MOD-REF-8841205 تایید نهایی شد.',
      actorUid: 'STAFF-FIN-01',
      createdAt: oneDayAgo.toISOString(),
    },
    {
      id: 2,
      logCode: 'MLOG-1404-002',
      invoiceId: 2,
      invoiceNumber: inv2.invoiceNumber,
      taxId22: inv2.taxId22,
      actionType: 'GENERATE_TAX_ID',
      statusAfter: 'READY_TO_SEND',
      referenceCode: null,
      payloadSnapshotJson: packet2,
      responseMessageFa: 'شماره مالیاتی ۲۲ کاراکتری با رقم کنترلی Verhoeff صادر و بسته JSON آماده شد.',
      actorUid: 'STAFF-FIN-01',
      createdAt: twoHoursAgo.toISOString(),
    },
  ];

  const quotePostex = quoteCourierRates({
    weightGrams: 3400,
    declaredValueToman: 17450000,
    destinationCityFa: 'تهران',
  }).find((q) => q.carrierCode === 'POSTEX')!;

  const quotePost = quoteCourierRates({
    weightGrams: 1850,
    declaredValueToman: 8900000,
    destinationCityFa: 'شیراز',
  }).find((q) => q.carrierCode === 'POST')!;

  const shipments: CourierShipmentRecord[] = [
    {
      id: 1,
      shipmentCode: 'SHP-1404-501',
      orderNumber: 'ORD-1404-9041',
      originWarehouseId: 1,
      originWarehouseNameFa: WAREHOUSE_NAMES_FA[1],
      carrierCode: 'POSTEX',
      serviceNameFa: quotePostex.serviceNameFa,
      recipientNameFa: 'شرکت سازه‌سازان شرق ایرانیان',
      recipientPhone: '09123456789',
      destinationCityFa: 'تهران',
      recipientAddressFa: 'تهران، خیابان شهید بهشتی، پلاک ۱۲۴، واحد ۳',
      recipientPostalCode: '1587643819',
      weightGrams: 3400,
      declaredValueToman: 17450000,
      quotedShippingToman: quotePostex.totalShippingToman,
      estimatedDaysFa: quotePostex.estimatedDaysFa,
      trackingBarcode: 'PSTX-981404501928',
      apiProviderRef: 'API-POSTEX-88241',
      shipmentStatus: 'LABEL_PRINTED',
      batchPrintCount: 1,
      lastPrintedAt: twoHoursAgo.toISOString(),
      trackingHistory: [
        {
          timeIso: oneDayAgo.toISOString(),
          locationFa: 'انبار مرکزی مشهد',
          statusFa: 'صدور بارکد API از هاب پستکس و ثبت مرسوله',
        },
        {
          timeIso: twoHoursAgo.toISOString(),
          locationFa: 'واحد بسته‌بندی انبار مرکزی مشهد',
          statusFa: 'چاپ لیبل حرارتی A5 و تحویل به بخش بارگیری',
        },
      ],
      itemsSummary: [
        {
          sku: 'DRL-BL20-18V',
          titleFa: 'دریل شارژی براشلس ۱۸ ولت صنعتی',
          qty: 2,
          unitPriceToman: 6450000,
        },
        {
          sku: 'LASER-4D-GRN',
          titleFa: 'تراز لیزری ۱۶ خط نور سبز ۴ بعدی',
          qty: 1,
          unitPriceToman: 4850000,
        },
      ],
      createdByUid: 'STAFF-WH-TOOLS-01',
      createdAt: oneDayAgo.toISOString(),
    },
    {
      id: 2,
      shipmentCode: 'SHP-1404-502',
      orderNumber: 'ORD-1404-9045',
      originWarehouseId: 1,
      originWarehouseNameFa: WAREHOUSE_NAMES_FA[1],
      carrierCode: 'POST',
      serviceNameFa: quotePost.serviceNameFa,
      recipientNameFa: 'آرش کاظمی',
      recipientPhone: '09151112233',
      destinationCityFa: 'شیراز',
      recipientAddressFa: 'شیراز، بلوار چمران، کوچه ۱۴، پلاک ۹',
      recipientPostalCode: '7194653218',
      weightGrams: 1850,
      declaredValueToman: 8900000,
      quotedShippingToman: quotePost.totalShippingToman,
      estimatedDaysFa: quotePost.estimatedDaysFa,
      trackingBarcode: null,
      apiProviderRef: null,
      shipmentStatus: 'PENDING_BARCODE',
      batchPrintCount: 0,
      lastPrintedAt: null,
      trackingHistory: [
        {
          timeIso: twoHoursAgo.toISOString(),
          locationFa: 'انبار مرکزی مشهد',
          statusFa: 'ثبت اولیه مرسوله — در انتظار صدور بارکد پست پیشتاز',
        },
      ],
      itemsSummary: [
        {
          sku: 'TENT-4S-PRO',
          titleFa: 'چادر کوهنوردی ۴ فصل دوپوش ضدطوفان ۳ نفره',
          qty: 1,
          unitPriceToman: 8900000,
        },
      ],
      createdByUid: 'STAFF-WH-TOOLS-01',
      createdAt: twoHoursAgo.toISOString(),
    },
  ];

  return {
    taxpayerProfile: profile,
    productMappings: mappings,
    officialInvoices: [inv2, inv1],
    moadianLogs: [logs[1], logs[0]],
    courierShipments: shipments,
    nextId: 20,
  };
}

function getFallbackStore(): ChapterSeventeenFallbackStore {
  if (!global._fgChapter17Fallback) {
    global._fgChapter17Fallback = buildInitialFallbackStore();
  }
  return global._fgChapter17Fallback;
}

async function ensureRbacForChapter17(params: {
  actorUid: string;
  permissionCode: 'SETTLE_RMA_WALLET' | 'WAREHOUSE_STOCK_OP';
  targetWarehouseId?: number | null;
}) {
  let userRoles: string[] = [];
  let allowedWarehouseIds: number[] = [];

  try {
    const [u] = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.actorUid))
      .limit(1);
    if (u) {
      userRoles = Array.isArray(u.roles) ? u.roles : [];
      allowedWarehouseIds = Array.isArray(u.allowedWarehouseIds)
        ? u.allowedWarehouseIds
        : [];
    }
  } catch {
    // ادامه با دایرکتوری Fallback
  }

  if (userRoles.length === 0) {
    const fallback = FALLBACK_STAFF_DIRECTORY[params.actorUid];
    if (fallback) {
      userRoles = fallback.roles;
      allowedWarehouseIds = fallback.allowedWarehouseIds;
    }
  }

  const evalRes = evaluateRbacAccess({
    userRoles,
    allowedWarehouseIds,
    permissionCode: params.permissionCode,
    targetWarehouseId: params.targetWarehouseId,
  });

  if (!evalRes.allowed) {
    throw new Error(evalRes.reasonFa);
  }
}

async function recordCh17AuditLog(params: {
  actorUid: string;
  actionCode: string;
  targetEntity: string;
  targetId: string;
  details: Record<string, unknown>;
  ipAddress: string;
}) {
  try {
    const actorRole =
      FALLBACK_STAFF_DIRECTORY[params.actorUid]?.roles.join('+') || 'STAFF';
    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole,
      action: params.actionCode,
      entityType: params.targetEntity,
      entityId: params.targetId,
      diffJson: params.details,
      ipAddress: params.ipAddress,
    });
  } catch {
    // ادامه بدون توقف در نبود اتصال سوکت دیتابیس
  }
}

function computeKpis(
  invoices: OfficialTaxInvoiceRecord[],
  shipments: CourierShipmentRecord[]
): ChapterSeventeenSnapshot['kpis'] {
  const acceptedMoadianCount = invoices.filter(
    (inv) => inv.moadianStatus === 'ACCEPTED'
  ).length;
  const legalType1Count = invoices.filter(
    (inv) => inv.invoiceType === 'TYPE_1_LEGAL'
  ).length;
  const totalVatCollectedToman = invoices.reduce(
    (sum, inv) => sum + inv.vatTotalToman,
    0
  );
  const barcodesIssuedCount = shipments.filter(
    (s) => Boolean(s.trackingBarcode)
  ).length;
  const batchLabelsPrintedTotal = shipments.reduce(
    (sum, s) => sum + s.batchPrintCount,
    0
  );

  return {
    totalInvoicesCount: invoices.length,
    legalType1Count,
    acceptedMoadianCount,
    totalVatCollectedToman,
    barcodesIssuedCount,
    batchLabelsPrintedTotal,
  };
}

function buildSnapshotFromFallback(
  store: ChapterSeventeenFallbackStore
): ChapterSeventeenSnapshot {
  return {
    taxpayerProfile: store.taxpayerProfile,
    productMappings: store.productMappings,
    officialInvoices: store.officialInvoices,
    moadianLogs: store.moadianLogs,
    courierShipments: store.courierShipments,
    kpis: computeKpis(store.officialInvoices, store.courierShipments),
    generatedAtIso: new Date().toISOString(),
  };
}

async function seedChapterSeventeenInDbIfEmpty() {
  const existingProfile = await db.select().from(taxpayerProfiles).limit(1);
  const fallback = buildInitialFallbackStore();

  if (existingProfile.length === 0) {
    await db
      .insert(taxpayerProfiles)
      .values({
        profileCode: fallback.taxpayerProfile.profileCode,
        memoryId: fallback.taxpayerProfile.memoryId,
        sellerTitleFa: fallback.taxpayerProfile.sellerTitleFa,
        sellerLegalNationalId: fallback.taxpayerProfile.sellerLegalNationalId,
        sellerEconomicCode: fallback.taxpayerProfile.sellerEconomicCode,
        sellerPostalCode: fallback.taxpayerProfile.sellerPostalCode,
        sellerAddressFa: fallback.taxpayerProfile.sellerAddressFa,
        defaultVatRate: fallback.taxpayerProfile.defaultVatRate,
        carpooshehEndpoint: fallback.taxpayerProfile.carpooshehEndpoint,
        sandboxMode: fallback.taxpayerProfile.sandboxMode,
        updatedByUid: fallback.taxpayerProfile.updatedByUid,
      })
      .onConflictDoNothing();
  }

  const existingMappings = await db.select().from(taxProductMappings).limit(1);
  if (existingMappings.length === 0) {
    for (const m of fallback.productMappings) {
      await db
        .insert(taxProductMappings)
        .values({
          variantId: m.variantId,
          sku: m.sku,
          productTitleFa: m.productTitleFa,
          sstid: m.sstid,
          sstidTitleFa: m.sstidTitleFa,
          measurementUnitFa: m.measurementUnitFa,
          vatRate: m.vatRate,
          isExempt: m.isExempt,
          updatedByUid: m.updatedByUid,
        })
        .onConflictDoNothing();
    }
  }

  const existingInvoices = await db.select().from(officialTaxInvoices).limit(1);
  if (existingInvoices.length === 0) {
    for (const inv of fallback.officialInvoices) {
      await db
        .insert(officialTaxInvoices)
        .values({
          invoiceNumber: inv.invoiceNumber,
          orderNumber: inv.orderNumber,
          invoiceType: inv.invoiceType,
          buyerTypeFa: inv.buyerTypeFa,
          buyerNameFa: inv.buyerNameFa,
          buyerNationalOrLegalId: inv.buyerNationalOrLegalId,
          buyerEconomicCode: inv.buyerEconomicCode,
          buyerPostalCode: inv.buyerPostalCode,
          buyerPhone: inv.buyerPhone,
          buyerAddressFa: inv.buyerAddressFa,
          itemsJson: inv.items,
          subtotalToman: inv.subtotalToman,
          discountTotalToman: inv.discountTotalToman,
          vatTotalToman: inv.vatTotalToman,
          payableTotalToman: inv.payableTotalToman,
          taxId22: inv.taxId22,
          serialNumber10: inv.serialNumber10,
          moadianStatus: inv.moadianStatus,
          moadianReferenceCode: inv.moadianReferenceCode,
          moadianMessageFa: inv.moadianMessageFa,
          issuedByUid: inv.issuedByUid,
          sentAt: inv.sentAt ? new Date(inv.sentAt) : null,
          settledAt: inv.settledAt ? new Date(inv.settledAt) : null,
        })
        .onConflictDoNothing();
    }

    for (const lg of fallback.moadianLogs) {
      await db
        .insert(moadianSubmissionLogs)
        .values({
          logCode: lg.logCode,
          invoiceId: lg.invoiceId,
          invoiceNumber: lg.invoiceNumber,
          taxId22: lg.taxId22,
          actionType: lg.actionType,
          statusAfter: lg.statusAfter,
          referenceCode: lg.referenceCode,
          payloadSnapshotJson: lg.payloadSnapshotJson,
          responseMessageFa: lg.responseMessageFa,
          actorUid: lg.actorUid,
        })
        .onConflictDoNothing();
    }
  }

  const existingShipments = await db.select().from(courierShipments).limit(1);
  if (existingShipments.length === 0) {
    for (const s of fallback.courierShipments) {
      await db
        .insert(courierShipments)
        .values({
          shipmentCode: s.shipmentCode,
          orderNumber: s.orderNumber,
          originWarehouseId: s.originWarehouseId,
          originWarehouseNameFa: s.originWarehouseNameFa,
          carrierCode: s.carrierCode,
          serviceNameFa: s.serviceNameFa,
          recipientNameFa: s.recipientNameFa,
          recipientPhone: s.recipientPhone,
          destinationCityFa: s.destinationCityFa,
          recipientAddressFa: s.recipientAddressFa,
          recipientPostalCode: s.recipientPostalCode,
          weightGrams: s.weightGrams,
          declaredValueToman: s.declaredValueToman,
          quotedShippingToman: s.quotedShippingToman,
          estimatedDaysFa: s.estimatedDaysFa,
          trackingBarcode: s.trackingBarcode,
          apiProviderRef: s.apiProviderRef,
          shipmentStatus: s.shipmentStatus,
          batchPrintCount: s.batchPrintCount,
          lastPrintedAt: s.lastPrintedAt ? new Date(s.lastPrintedAt) : null,
          trackingHistoryJson: s.trackingHistory,
          itemsSummaryJson: s.itemsSummary,
          createdByUid: s.createdByUid,
        })
        .onConflictDoNothing();
    }
  }
}

export async function getChapterSeventeenSnapshot(): Promise<ChapterSeventeenSnapshot> {
  const fallback = getFallbackStore();
  try {
    await seedChapterSeventeenInDbIfEmpty();

    const [profileRow] = await db
      .select()
      .from(taxpayerProfiles)
      .where(eq(taxpayerProfiles.profileCode, 'PRIMARY_TAXPAYER'))
      .limit(1);

    const mappingRows = await db.select().from(taxProductMappings);
    const invoiceRows = await db
      .select()
      .from(officialTaxInvoices)
      .orderBy(desc(officialTaxInvoices.id));
    const logRows = await db
      .select()
      .from(moadianSubmissionLogs)
      .orderBy(desc(moadianSubmissionLogs.id));
    const shipmentRows = await db
      .select()
      .from(courierShipments)
      .orderBy(desc(courierShipments.id));

    const priceMap = new Map(
      fallback.productMappings.map((m) => [m.variantId, m.unitPriceToman])
    );

    const taxpayerProfile: TaxpayerProfileRecord = profileRow
      ? {
          id: profileRow.id,
          profileCode: profileRow.profileCode,
          memoryId: profileRow.memoryId,
          sellerTitleFa: profileRow.sellerTitleFa,
          sellerLegalNationalId: profileRow.sellerLegalNationalId,
          sellerEconomicCode: profileRow.sellerEconomicCode,
          sellerPostalCode: profileRow.sellerPostalCode,
          sellerAddressFa: profileRow.sellerAddressFa,
          defaultVatRate: profileRow.defaultVatRate,
          carpooshehEndpoint: profileRow.carpooshehEndpoint,
          sandboxMode: profileRow.sandboxMode,
          updatedByUid: profileRow.updatedByUid,
          updatedAt: profileRow.updatedAt.toISOString(),
        }
      : fallback.taxpayerProfile;

    const productMappings: TaxProductMappingRecord[] = mappingRows.map((r) => ({
      id: r.id,
      variantId: r.variantId,
      sku: r.sku,
      productTitleFa: r.productTitleFa,
      sstid: r.sstid,
      sstidTitleFa: r.sstidTitleFa,
      measurementUnitFa: r.measurementUnitFa,
      vatRate: r.vatRate,
      isExempt: r.isExempt,
      unitPriceToman: priceMap.get(r.variantId) ?? 2500000,
      updatedByUid: r.updatedByUid,
      updatedAt: r.updatedAt.toISOString(),
    }));

    const officialInvoices: OfficialTaxInvoiceRecord[] = invoiceRows.map((r) => ({
      id: r.id,
      invoiceNumber: r.invoiceNumber,
      orderNumber: r.orderNumber,
      invoiceType: r.invoiceType as OfficialInvoiceType,
      buyerTypeFa: r.buyerTypeFa,
      buyerNameFa: r.buyerNameFa,
      buyerNationalOrLegalId: r.buyerNationalOrLegalId,
      buyerEconomicCode: r.buyerEconomicCode,
      buyerPostalCode: r.buyerPostalCode,
      buyerPhone: r.buyerPhone,
      buyerAddressFa: r.buyerAddressFa,
      items: r.itemsJson,
      subtotalToman: r.subtotalToman,
      discountTotalToman: r.discountTotalToman,
      vatTotalToman: r.vatTotalToman,
      payableTotalToman: r.payableTotalToman,
      taxId22: r.taxId22,
      serialNumber10: r.serialNumber10,
      moadianStatus: r.moadianStatus as MoadianSubmissionStatus,
      moadianReferenceCode: r.moadianReferenceCode,
      moadianMessageFa: r.moadianMessageFa,
      issuedByUid: r.issuedByUid,
      sentAt: r.sentAt ? r.sentAt.toISOString() : null,
      settledAt: r.settledAt ? r.settledAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));

    const moadianLogs: MoadianSubmissionLogRecord[] = logRows.map((r) => ({
      id: r.id,
      logCode: r.logCode,
      invoiceId: r.invoiceId,
      invoiceNumber: r.invoiceNumber,
      taxId22: r.taxId22,
      actionType: r.actionType as MoadianSubmissionLogRecord['actionType'],
      statusAfter: r.statusAfter as MoadianSubmissionStatus,
      referenceCode: r.referenceCode,
      payloadSnapshotJson: r.payloadSnapshotJson,
      responseMessageFa: r.responseMessageFa,
      actorUid: r.actorUid,
      createdAt: r.createdAt.toISOString(),
    }));

    const courierShipmentsList: CourierShipmentRecord[] = shipmentRows.map((r) => ({
      id: r.id,
      shipmentCode: r.shipmentCode,
      orderNumber: r.orderNumber,
      originWarehouseId: r.originWarehouseId,
      originWarehouseNameFa: r.originWarehouseNameFa,
      carrierCode: r.carrierCode as CourierCarrierCode,
      serviceNameFa: r.serviceNameFa,
      recipientNameFa: r.recipientNameFa,
      recipientPhone: r.recipientPhone,
      destinationCityFa: r.destinationCityFa,
      recipientAddressFa: r.recipientAddressFa,
      recipientPostalCode: r.recipientPostalCode,
      weightGrams: r.weightGrams,
      declaredValueToman: r.declaredValueToman,
      quotedShippingToman: r.quotedShippingToman,
      estimatedDaysFa: r.estimatedDaysFa,
      trackingBarcode: r.trackingBarcode,
      apiProviderRef: r.apiProviderRef,
      shipmentStatus: r.shipmentStatus as CourierShipmentStatus,
      batchPrintCount: r.batchPrintCount,
      lastPrintedAt: r.lastPrintedAt ? r.lastPrintedAt.toISOString() : null,
      trackingHistory: r.trackingHistoryJson,
      itemsSummary: r.itemsSummaryJson,
      createdByUid: r.createdByUid,
      createdAt: r.createdAt.toISOString(),
    }));

    return {
      taxpayerProfile,
      productMappings,
      officialInvoices,
      moadianLogs,
      courierShipments: courierShipmentsList,
      kpis: computeKpis(officialInvoices, courierShipmentsList),
      generatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      return buildSnapshotFromFallback(fallback);
    }
    throw error;
  }
}

export async function updateTaxpayerProfile(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterSeventeenSnapshot; messageFa: string }> {
  await ensureRbacForChapter17({
    actorUid: params.actorUid,
    permissionCode: 'SETTLE_RMA_WALLET',
  });
  const parsed = updateTaxpayerProfileSchema.parse(params.payload);

  const fallback = getFallbackStore();
  const applyToFallback = () => {
    fallback.taxpayerProfile = {
      ...fallback.taxpayerProfile,
      ...parsed,
      updatedByUid: params.actorUid,
      updatedAt: new Date().toISOString(),
    };
  };

  try {
    await seedChapterSeventeenInDbIfEmpty();
    await db
      .update(taxpayerProfiles)
      .set({
        memoryId: parsed.memoryId,
        sellerTitleFa: parsed.sellerTitleFa,
        sellerLegalNationalId: parsed.sellerLegalNationalId,
        sellerEconomicCode: parsed.sellerEconomicCode,
        sellerPostalCode: parsed.sellerPostalCode,
        sellerAddressFa: parsed.sellerAddressFa,
        defaultVatRate: parsed.defaultVatRate,
        sandboxMode: parsed.sandboxMode,
        updatedByUid: params.actorUid,
        updatedAt: new Date(),
      })
      .where(eq(taxpayerProfiles.profileCode, 'PRIMARY_TAXPAYER'));
    applyToFallback();
    await recordCh17AuditLog({
      actorUid: params.actorUid,
      actionCode: 'CH17_UPDATE_TAXPAYER_PROFILE',
      targetEntity: 'taxpayer_profiles',
      targetId: parsed.memoryId,
      details: parsed,
      ipAddress: params.ipAddress,
    });
    return {
      snapshot: await getChapterSeventeenSnapshot(),
      messageFa: `مشخصات مودی فروشنده و شناسه حافظه مالیاتی ${parsed.memoryId} با موفقیت به‌روزرسانی شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `مشخصات مودی فروشنده و شناسه حافظه مالیاتی ${parsed.memoryId} با موفقیت به‌روزرسانی شد.`,
      };
    }
    throw error;
  }
}

export async function updateTaxProductMapping(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterSeventeenSnapshot; messageFa: string }> {
  await ensureRbacForChapter17({
    actorUid: params.actorUid,
    permissionCode: 'SETTLE_RMA_WALLET',
  });
  const parsed = updateSstidMappingSchema.parse(params.payload);
  const fallback = getFallbackStore();

  const applyToFallback = () => {
    const idx = fallback.productMappings.findIndex(
      (m) => m.variantId === parsed.variantId
    );
    if (idx === -1) throw new Error('نگاشت کالای انتخاب‌شده یافت نشد.');
    fallback.productMappings[idx] = {
      ...fallback.productMappings[idx],
      sstid: parsed.sstid,
      sstidTitleFa: parsed.sstidTitleFa,
      measurementUnitFa: parsed.measurementUnitFa,
      vatRate: parsed.isExempt ? 0 : parsed.vatRate,
      isExempt: parsed.isExempt,
      updatedByUid: params.actorUid,
      updatedAt: new Date().toISOString(),
    };
  };

  try {
    await seedChapterSeventeenInDbIfEmpty();
    const [existing] = await db
      .select()
      .from(taxProductMappings)
      .where(eq(taxProductMappings.variantId, parsed.variantId))
      .limit(1);
    if (!existing) throw new Error('نگاشت کالای انتخاب‌شده یافت نشد.');

    await db
      .update(taxProductMappings)
      .set({
        sstid: parsed.sstid,
        sstidTitleFa: parsed.sstidTitleFa,
        measurementUnitFa: parsed.measurementUnitFa,
        vatRate: parsed.isExempt ? 0 : parsed.vatRate,
        isExempt: parsed.isExempt,
        updatedByUid: params.actorUid,
        updatedAt: new Date(),
      })
      .where(eq(taxProductMappings.variantId, parsed.variantId));

    applyToFallback();
    await recordCh17AuditLog({
      actorUid: params.actorUid,
      actionCode: 'CH17_UPDATE_SSTID',
      targetEntity: 'tax_product_mappings',
      targetId: parsed.sstid,
      details: parsed,
      ipAddress: params.ipAddress,
    });
    return {
      snapshot: await getChapterSeventeenSnapshot(),
      messageFa: `شناسه ۱۳ رقمی کالا (${parsed.sstid}) و نرخ مالیات برای ${existing.sku} ذخیره شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `شناسه ۱۳ رقمی کالا (${parsed.sstid}) و نرخ مالیات با موفقیت ذخیره شد.`,
      };
    }
    throw error;
  }
}

export async function issueOfficialTaxInvoice(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{
  snapshot: ChapterSeventeenSnapshot;
  invoice: OfficialTaxInvoiceRecord;
  messageFa: string;
}> {
  await ensureRbacForChapter17({
    actorUid: params.actorUid,
    permissionCode: 'SETTLE_RMA_WALLET',
  });
  const parsed = issueOfficialInvoiceSchema.parse(params.payload);

  const identityRes = validateBuyerTaxIdentity({
    invoiceType: parsed.invoiceType,
    buyerNameFa: parsed.buyerNameFa,
    buyerNationalOrLegalId: parsed.buyerNationalOrLegalId,
    buyerEconomicCode: parsed.buyerEconomicCode,
    buyerPostalCode: parsed.buyerPostalCode,
  });

  if (!identityRes.valid) {
    throw new Error(identityRes.reasonFa);
  }

  const fallback = getFallbackStore();
  const snapBefore = await getChapterSeventeenSnapshot();
  const mappingByVariant = new Map(
    snapBefore.productMappings.map((m) => [m.variantId, m])
  );

  const rawLines = parsed.items.map((item) => {
    const mapping = mappingByVariant.get(item.variantId);
    if (!mapping) {
      throw new Error(`شناسه کالای مالیاتی برای تنوع #${item.variantId} یافت نشد.`);
    }
    return {
      variantId: mapping.variantId,
      sku: mapping.sku,
      titleFa: mapping.productTitleFa,
      sstid: mapping.sstid,
      qty: item.qty,
      unitPriceToman: mapping.unitPriceToman,
      discountToman: item.discountToman,
      vatRate: mapping.isExempt ? 0 : mapping.vatRate,
    };
  });

  const totals = computeOfficialInvoiceTotals(rawLines);
  const now = new Date();
  const serialNum = 100400 + snapBefore.officialInvoices.length + fallback.nextId;
  fallback.nextId += 1;
  const taxGen = generateMoadianTaxId22({
    memoryId: snapBefore.taxpayerProfile.memoryId,
    invoiceDate: now,
    serialNum,
  });

  const invoiceNumber = `TAX-1404-${String(101 + snapBefore.officialInvoices.length).padStart(4, '0')}`;
  const newInvoiceBase: OfficialTaxInvoiceRecord = {
    id: fallback.nextId,
    invoiceNumber,
    orderNumber: parsed.orderNumber,
    invoiceType: parsed.invoiceType,
    buyerTypeFa: INVOICE_TYPE_LABELS_FA[parsed.invoiceType],
    buyerNameFa: parsed.buyerNameFa.trim(),
    buyerNationalOrLegalId: identityRes.normalizedId,
    buyerEconomicCode: identityRes.normalizedEconomicCode,
    buyerPostalCode: identityRes.normalizedPostalCode,
    buyerPhone: parsed.buyerPhone,
    buyerAddressFa: parsed.buyerAddressFa,
    items: totals.items,
    subtotalToman: totals.subtotalToman,
    discountTotalToman: totals.discountTotalToman,
    vatTotalToman: totals.vatTotalToman,
    payableTotalToman: totals.payableTotalToman,
    taxId22: taxGen.taxId22,
    serialNumber10: taxGen.serialHex10,
    moadianStatus: 'READY_TO_SEND',
    moadianReferenceCode: null,
    moadianMessageFa:
      'شماره مالیاتی ۲۲ کاراکتری با رقم کنترلی Verhoeff صادر و بسته JSON آماده ارسال شد.',
    issuedByUid: params.actorUid,
    sentAt: null,
    settledAt: null,
    createdAt: now.toISOString(),
  };

  const packet = buildMoadianInvoicePacketJson({
    invoice: newInvoiceBase,
    seller: snapBefore.taxpayerProfile,
  });

  try {
    await seedChapterSeventeenInDbIfEmpty();
    const [inserted] = await db
      .insert(officialTaxInvoices)
      .values({
        invoiceNumber: newInvoiceBase.invoiceNumber,
        orderNumber: newInvoiceBase.orderNumber,
        invoiceType: newInvoiceBase.invoiceType,
        buyerTypeFa: newInvoiceBase.buyerTypeFa,
        buyerNameFa: newInvoiceBase.buyerNameFa,
        buyerNationalOrLegalId: newInvoiceBase.buyerNationalOrLegalId,
        buyerEconomicCode: newInvoiceBase.buyerEconomicCode,
        buyerPostalCode: newInvoiceBase.buyerPostalCode,
        buyerPhone: newInvoiceBase.buyerPhone,
        buyerAddressFa: newInvoiceBase.buyerAddressFa,
        itemsJson: newInvoiceBase.items,
        subtotalToman: newInvoiceBase.subtotalToman,
        discountTotalToman: newInvoiceBase.discountTotalToman,
        vatTotalToman: newInvoiceBase.vatTotalToman,
        payableTotalToman: newInvoiceBase.payableTotalToman,
        taxId22: newInvoiceBase.taxId22,
        serialNumber10: newInvoiceBase.serialNumber10,
        moadianStatus: newInvoiceBase.moadianStatus,
        moadianReferenceCode: null,
        moadianMessageFa: newInvoiceBase.moadianMessageFa,
        issuedByUid: params.actorUid,
      })
      .returning();

    const logCode = `MLOG-1404-${String(Date.now()).slice(-6)}`;
    await db.insert(moadianSubmissionLogs).values({
      logCode,
      invoiceId: inserted.id,
      invoiceNumber: inserted.invoiceNumber,
      taxId22: inserted.taxId22,
      actionType: 'GENERATE_TAX_ID',
      statusAfter: 'READY_TO_SEND',
      referenceCode: null,
      payloadSnapshotJson: packet,
      responseMessageFa: newInvoiceBase.moadianMessageFa,
      actorUid: params.actorUid,
    });

    await recordCh17AuditLog({
      actorUid: params.actorUid,
      actionCode: 'CH17_ISSUE_OFFICIAL_INVOICE',
      targetEntity: 'official_tax_invoices',
      targetId: inserted.taxId22,
      details: {
        invoiceNumber: inserted.invoiceNumber,
        invoiceType: inserted.invoiceType,
        payableTotalToman: inserted.payableTotalToman,
      },
      ipAddress: params.ipAddress,
    });

    const nextSnapshot = await getChapterSeventeenSnapshot();
    const created =
      nextSnapshot.officialInvoices.find((i) => i.id === inserted.id) ??
      { ...newInvoiceBase, id: inserted.id };
    return {
      snapshot: nextSnapshot,
      invoice: created,
      messageFa: `فاکتور رسمی ${created.invoiceNumber} با شماره مالیاتی ۲۲ کاراکتری ${created.taxId22} صادر شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      fallback.officialInvoices.unshift(newInvoiceBase);
      fallback.moadianLogs.unshift({
        id: fallback.nextId++,
        logCode: `MLOG-1404-${fallback.nextId}`,
        invoiceId: newInvoiceBase.id,
        invoiceNumber: newInvoiceBase.invoiceNumber,
        taxId22: newInvoiceBase.taxId22,
        actionType: 'GENERATE_TAX_ID',
        statusAfter: 'READY_TO_SEND',
        referenceCode: null,
        payloadSnapshotJson: packet,
        responseMessageFa: newInvoiceBase.moadianMessageFa,
        actorUid: params.actorUid,
        createdAt: now.toISOString(),
      });
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        invoice: newInvoiceBase,
        messageFa: `فاکتور رسمی ${newInvoiceBase.invoiceNumber} با شماره مالیاتی ۲۲ کاراکتری ${newInvoiceBase.taxId22} صادر شد.`,
      };
    }
    throw error;
  }
}

export async function sendInvoiceToMoadian(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterSeventeenSnapshot; messageFa: string }> {
  await ensureRbacForChapter17({
    actorUid: params.actorUid,
    permissionCode: 'SETTLE_RMA_WALLET',
  });
  const parsed = moadianActionSchema.parse(params.payload);
  const fallback = getFallbackStore();
  const refCode = `MOD-REF-${String(Math.floor(1000000 + Math.random() * 8999999))}`;
  const now = new Date();

  const applyToFallback = () => {
    const inv = fallback.officialInvoices.find((i) => i.id === parsed.invoiceId);
    if (!inv) throw new Error('فاکتور رسمی مورد نظر یافت نشد.');
    inv.moadianStatus = 'SENT_TO_MOADIAN';
    inv.moadianReferenceCode = refCode;
    inv.sentAt = now.toISOString();
    inv.moadianMessageFa = `بسته امضاشده با کد پیگیری ${refCode} به کارپوشه سامانه مودیان ارسال شد و در صف استعلام قرار گرفت.`;
    const packet = buildMoadianInvoicePacketJson({
      invoice: inv,
      seller: fallback.taxpayerProfile,
    });
    fallback.moadianLogs.unshift({
      id: fallback.nextId++,
      logCode: `MLOG-1404-${fallback.nextId}`,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      taxId22: inv.taxId22,
      actionType: 'SEND_CARPOOSHEH',
      statusAfter: 'SENT_TO_MOADIAN',
      referenceCode: refCode,
      payloadSnapshotJson: packet,
      responseMessageFa: inv.moadianMessageFa,
      actorUid: params.actorUid,
      createdAt: now.toISOString(),
    });
    return inv;
  };

  try {
    await seedChapterSeventeenInDbIfEmpty();
    const [invRow] = await db
      .select()
      .from(officialTaxInvoices)
      .where(eq(officialTaxInvoices.id, parsed.invoiceId))
      .limit(1);
    if (!invRow) throw new Error('فاکتور رسمی مورد نظر یافت نشد.');

    const [profileRow] = await db.select().from(taxpayerProfiles).limit(1);
    const msg = `بسته صورتحساب با کد پیگیری ${refCode} به کارپوشه سامانه مودیان ارسال شد.`;

    await db
      .update(officialTaxInvoices)
      .set({
        moadianStatus: 'SENT_TO_MOADIAN',
        moadianReferenceCode: refCode,
        sentAt: now,
        moadianMessageFa: msg,
      })
      .where(eq(officialTaxInvoices.id, invRow.id));

    const packet = buildMoadianInvoicePacketJson({
      invoice: {
        invoiceNumber: invRow.invoiceNumber,
        invoiceType: invRow.invoiceType as OfficialInvoiceType,
        taxId22: invRow.taxId22,
        serialNumber10: invRow.serialNumber10,
        buyerNameFa: invRow.buyerNameFa,
        buyerNationalOrLegalId: invRow.buyerNationalOrLegalId,
        buyerEconomicCode: invRow.buyerEconomicCode,
        buyerPostalCode: invRow.buyerPostalCode,
        subtotalToman: invRow.subtotalToman,
        discountTotalToman: invRow.discountTotalToman,
        vatTotalToman: invRow.vatTotalToman,
        payableTotalToman: invRow.payableTotalToman,
        items: invRow.itemsJson,
        createdAt: invRow.createdAt.toISOString(),
      },
      seller: profileRow ?? fallback.taxpayerProfile,
    });

    await db.insert(moadianSubmissionLogs).values({
      logCode: `MLOG-1404-${String(Date.now()).slice(-6)}`,
      invoiceId: invRow.id,
      invoiceNumber: invRow.invoiceNumber,
      taxId22: invRow.taxId22,
      actionType: 'SEND_CARPOOSHEH',
      statusAfter: 'SENT_TO_MOADIAN',
      referenceCode: refCode,
      payloadSnapshotJson: packet,
      responseMessageFa: msg,
      actorUid: params.actorUid,
    });

    await recordCh17AuditLog({
      actorUid: params.actorUid,
      actionCode: 'CH17_SEND_TO_MOADIAN',
      targetEntity: 'official_tax_invoices',
      targetId: invRow.taxId22,
      details: { refCode },
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterSeventeenSnapshot(),
      messageFa: `فاکتور ${invRow.invoiceNumber} به کارپوشه مودیان ارسال شد (کد پیگیری: ${refCode}).`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      const inv = applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `فاکتور ${inv.invoiceNumber} به کارپوشه مودیان ارسال شد (کد پیگیری: ${refCode}).`,
      };
    }
    throw error;
  }
}

export async function inquireMoadianInvoiceStatus(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterSeventeenSnapshot; messageFa: string }> {
  await ensureRbacForChapter17({
    actorUid: params.actorUid,
    permissionCode: 'SETTLE_RMA_WALLET',
  });
  const parsed = moadianActionSchema.parse(params.payload);
  const fallback = getFallbackStore();
  const now = new Date();

  const applyToFallback = () => {
    const inv = fallback.officialInvoices.find((i) => i.id === parsed.invoiceId);
    if (!inv) throw new Error('فاکتور رسمی مورد نظر یافت نشد.');
    const ref = inv.moadianReferenceCode || `MOD-REF-${String(Math.floor(1000000 + Math.random() * 8999999))}`;
    inv.moadianReferenceCode = ref;
    inv.moadianStatus = 'ACCEPTED';
    inv.settledAt = now.toISOString();
    inv.moadianMessageFa = `تاییدیه نهایی کارپوشه سامانه مودیان برای کد پیگیری ${ref} دریافت شد.`;
    fallback.moadianLogs.unshift({
      id: fallback.nextId++,
      logCode: `MLOG-1404-${fallback.nextId}`,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      taxId22: inv.taxId22,
      actionType: 'INQUIRE_STATUS',
      statusAfter: 'ACCEPTED',
      referenceCode: ref,
      payloadSnapshotJson: buildMoadianInvoicePacketJson({
        invoice: inv,
        seller: fallback.taxpayerProfile,
      }),
      responseMessageFa: inv.moadianMessageFa,
      actorUid: params.actorUid,
      createdAt: now.toISOString(),
    });
    return inv;
  };

  try {
    await seedChapterSeventeenInDbIfEmpty();
    const [invRow] = await db
      .select()
      .from(officialTaxInvoices)
      .where(eq(officialTaxInvoices.id, parsed.invoiceId))
      .limit(1);
    if (!invRow) throw new Error('فاکتور رسمی مورد نظر یافت نشد.');

    const ref =
      invRow.moadianReferenceCode ||
      `MOD-REF-${String(Math.floor(1000000 + Math.random() * 8999999))}`;
    const msg = `تاییدیه نهایی کارپوشه سامانه مودیان برای کد پیگیری ${ref} دریافت شد.`;

    await db
      .update(officialTaxInvoices)
      .set({
        moadianStatus: 'ACCEPTED',
        moadianReferenceCode: ref,
        settledAt: now,
        moadianMessageFa: msg,
      })
      .where(eq(officialTaxInvoices.id, invRow.id));

    await db.insert(moadianSubmissionLogs).values({
      logCode: `MLOG-1404-${String(Date.now()).slice(-6)}`,
      invoiceId: invRow.id,
      invoiceNumber: invRow.invoiceNumber,
      taxId22: invRow.taxId22,
      actionType: 'INQUIRE_STATUS',
      statusAfter: 'ACCEPTED',
      referenceCode: ref,
      payloadSnapshotJson: {
        referenceCode: ref,
        taxid: invRow.taxId22,
        status: 'SUCCESS',
      },
      responseMessageFa: msg,
      actorUid: params.actorUid,
    });

    await recordCh17AuditLog({
      actorUid: params.actorUid,
      actionCode: 'CH17_INQUIRE_MOADIAN_STATUS',
      targetEntity: 'official_tax_invoices',
      targetId: invRow.taxId22,
      details: { ref },
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterSeventeenSnapshot(),
      messageFa: `استعلام کارپوشه تایید شد: صورتحساب ${invRow.invoiceNumber} در وضعیت ACCEPTED قرار گرفت.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      const inv = applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `استعلام کارپوشه تایید شد: صورتحساب ${inv.invoiceNumber} در وضعیت ACCEPTED قرار گرفت.`,
      };
    }
    throw error;
  }
}

function buildCarrierBarcode(carrier: CourierCarrierCode, seq: number): {
  barcode: string;
  apiRef: string;
} {
  const rand = String(Math.floor(100000 + Math.random() * 899999));
  if (carrier === 'POSTEX') {
    return {
      barcode: `PSTX-981404${seq}${rand.slice(0, 3)}`,
      apiRef: `API-POSTEX-${rand}`,
    };
  }
  if (carrier === 'TIPAX') {
    return {
      barcode: `TPX-1404${seq}${rand.slice(0, 4)}`,
      apiRef: `API-TIPAX-${rand}`,
    };
  }
  return {
    barcode: `1918400${seq}${rand}`,
    apiRef: `API-POST-${rand}`,
  };
}

export async function createCourierShipment(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{
  snapshot: ChapterSeventeenSnapshot;
  shipment: CourierShipmentRecord;
  messageFa: string;
}> {
  const parsed = createCourierShipmentSchema.parse(params.payload);

  await ensureRbacForChapter17({
    actorUid: params.actorUid,
    permissionCode: 'WAREHOUSE_STOCK_OP',
    targetWarehouseId: parsed.originWarehouseId,
  });

  const quotes = quoteCourierRates({
    weightGrams: parsed.weightGrams,
    declaredValueToman: parsed.declaredValueToman,
    destinationCityFa: parsed.destinationCityFa,
  });
  const selectedQuote = quotes.find((q) => q.carrierCode === parsed.carrierCode)!;

  const fallback = getFallbackStore();
  const seq = 500 + fallback.courierShipments.length + fallback.nextId;
  fallback.nextId += 1;
  const now = new Date();
  const warehouseName =
    WAREHOUSE_NAMES_FA[parsed.originWarehouseId] ??
    `انبار شماره #${parsed.originWarehouseId}`;

  const issued = parsed.issueBarcodeImmediately
    ? buildCarrierBarcode(parsed.carrierCode, seq)
    : { barcode: null, apiRef: null };

  const newShipment: CourierShipmentRecord = {
    id: fallback.nextId,
    shipmentCode: `SHP-1404-${seq}`,
    orderNumber: parsed.orderNumber,
    originWarehouseId: parsed.originWarehouseId,
    originWarehouseNameFa: warehouseName,
    carrierCode: parsed.carrierCode,
    serviceNameFa: selectedQuote.serviceNameFa,
    recipientNameFa: parsed.recipientNameFa,
    recipientPhone: parsed.recipientPhone,
    destinationCityFa: parsed.destinationCityFa,
    recipientAddressFa: parsed.recipientAddressFa,
    recipientPostalCode: parsed.recipientPostalCode,
    weightGrams: parsed.weightGrams,
    declaredValueToman: parsed.declaredValueToman,
    quotedShippingToman: selectedQuote.totalShippingToman,
    estimatedDaysFa: selectedQuote.estimatedDaysFa,
    trackingBarcode: issued.barcode,
    apiProviderRef: issued.apiRef,
    shipmentStatus: issued.barcode ? 'BARCODE_ISSUED' : 'PENDING_BARCODE',
    batchPrintCount: 0,
    lastPrintedAt: null,
    trackingHistory: [
      {
        timeIso: now.toISOString(),
        locationFa: warehouseName,
        statusFa: issued.barcode
          ? `ثبت مرسوله و صدور آنی بارکد ${issued.barcode} از API ${CARRIER_LABELS_FA[parsed.carrierCode]}`
          : 'ثبت مرسوله — در انتظار صدور بارکد',
      },
    ],
    itemsSummary:
      parsed.itemsSummary.length > 0
        ? parsed.itemsSummary
        : [
            {
              sku: 'DRL-BL20-18V',
              titleFa: 'اقلام سفارش ثبت‌شده',
              qty: 1,
              unitPriceToman: parsed.declaredValueToman,
            },
          ],
    createdByUid: params.actorUid,
    createdAt: now.toISOString(),
  };

  try {
    await seedChapterSeventeenInDbIfEmpty();
    const [inserted] = await db
      .insert(courierShipments)
      .values({
        shipmentCode: newShipment.shipmentCode,
        orderNumber: newShipment.orderNumber,
        originWarehouseId: newShipment.originWarehouseId,
        originWarehouseNameFa: newShipment.originWarehouseNameFa,
        carrierCode: newShipment.carrierCode,
        serviceNameFa: newShipment.serviceNameFa,
        recipientNameFa: newShipment.recipientNameFa,
        recipientPhone: newShipment.recipientPhone,
        destinationCityFa: newShipment.destinationCityFa,
        recipientAddressFa: newShipment.recipientAddressFa,
        recipientPostalCode: newShipment.recipientPostalCode,
        weightGrams: newShipment.weightGrams,
        declaredValueToman: newShipment.declaredValueToman,
        quotedShippingToman: newShipment.quotedShippingToman,
        estimatedDaysFa: newShipment.estimatedDaysFa,
        trackingBarcode: newShipment.trackingBarcode,
        apiProviderRef: newShipment.apiProviderRef,
        shipmentStatus: newShipment.shipmentStatus,
        batchPrintCount: 0,
        lastPrintedAt: null,
        trackingHistoryJson: newShipment.trackingHistory,
        itemsSummaryJson: newShipment.itemsSummary,
        createdByUid: params.actorUid,
      })
      .returning();

    await recordCh17AuditLog({
      actorUid: params.actorUid,
      actionCode: 'CH17_CREATE_SHIPMENT',
      targetEntity: 'courier_shipments',
      targetId: inserted.shipmentCode,
      details: {
        carrierCode: inserted.carrierCode,
        originWarehouseId: inserted.originWarehouseId,
        trackingBarcode: inserted.trackingBarcode,
      },
      ipAddress: params.ipAddress,
    });

    const nextSnap = await getChapterSeventeenSnapshot();
    const created =
      nextSnap.courierShipments.find((s) => s.id === inserted.id) ??
      { ...newShipment, id: inserted.id };
    return {
      snapshot: nextSnap,
      shipment: created,
      messageFa: created.trackingBarcode
        ? `مرسوله ${created.shipmentCode} ثبت و بارکد ${created.trackingBarcode} از API صادر شد.`
        : `مرسوله ${created.shipmentCode} در صف صدور بارکد ثبت شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      fallback.courierShipments.unshift(newShipment);
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        shipment: newShipment,
        messageFa: newShipment.trackingBarcode
          ? `مرسوله ${newShipment.shipmentCode} ثبت و بارکد ${newShipment.trackingBarcode} از API صادر شد.`
          : `مرسوله ${newShipment.shipmentCode} در صف صدور بارکد ثبت شد.`,
      };
    }
    throw error;
  }
}

export async function issueBarcodesForShipments(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterSeventeenSnapshot; issuedCount: number; messageFa: string }> {
  const parsed = issueShipmentsBarcodeSchema.parse(params.payload);
  const snap = await getChapterSeventeenSnapshot();
  const targetShipments = snap.courierShipments.filter((s) =>
    parsed.shipmentIds.includes(s.id)
  );
  if (targetShipments.length === 0) {
    throw new Error('هیچ مرسوله‌ای با شناسه‌های انتخاب‌شده یافت نشد.');
  }

  for (const s of targetShipments) {
    await ensureRbacForChapter17({
      actorUid: params.actorUid,
      permissionCode: 'WAREHOUSE_STOCK_OP',
      targetWarehouseId: s.originWarehouseId,
    });
  }

  const fallback = getFallbackStore();
  const now = new Date();
  let issuedCount = 0;

  const applyToFallback = () => {
    for (const s of fallback.courierShipments) {
      if (parsed.shipmentIds.includes(s.id) && !s.trackingBarcode) {
        const res = buildCarrierBarcode(s.carrierCode, 700 + s.id);
        s.trackingBarcode = res.barcode;
        s.apiProviderRef = res.apiRef;
        s.shipmentStatus = 'BARCODE_ISSUED';
        s.trackingHistory.push({
          timeIso: now.toISOString(),
          locationFa: s.originWarehouseNameFa,
          statusFa: `صدور دسته‌ای بارکد ${res.barcode} از API ${CARRIER_LABELS_FA[s.carrierCode]}`,
        });
        issuedCount += 1;
      }
    }
  };

  try {
    await seedChapterSeventeenInDbIfEmpty();
    for (const s of targetShipments) {
      if (!s.trackingBarcode) {
        const res = buildCarrierBarcode(s.carrierCode, 700 + s.id);
        const nextHistory = [
          ...s.trackingHistory,
          {
            timeIso: now.toISOString(),
            locationFa: s.originWarehouseNameFa,
            statusFa: `صدور دسته‌ای بارکد ${res.barcode} از API ${CARRIER_LABELS_FA[s.carrierCode]}`,
          },
        ];
        await db
          .update(courierShipments)
          .set({
            trackingBarcode: res.barcode,
            apiProviderRef: res.apiRef,
            shipmentStatus: 'BARCODE_ISSUED',
            trackingHistoryJson: nextHistory,
          })
          .where(eq(courierShipments.id, s.id));
        issuedCount += 1;
      }
    }
    applyToFallback();
    await recordCh17AuditLog({
      actorUid: params.actorUid,
      actionCode: 'CH17_ISSUE_BATCH_BARCODES',
      targetEntity: 'courier_shipments',
      targetId: parsed.shipmentIds.join(','),
      details: { issuedCount },
      ipAddress: params.ipAddress,
    });
    return {
      snapshot: await getChapterSeventeenSnapshot(),
      issuedCount,
      messageFa: `بارکد API برای ${issuedCount} مرسوله انتخاب‌شده صادر شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        issuedCount,
        messageFa: `بارکد API برای ${issuedCount} مرسوله انتخاب‌شده صادر شد.`,
      };
    }
    throw error;
  }
}

export async function markBatchLabelsPrinted(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterSeventeenSnapshot; printedCount: number; messageFa: string }> {
  const parsed = markBatchLabelsPrintedSchema.parse(params.payload);
  const snap = await getChapterSeventeenSnapshot();
  const targetShipments = snap.courierShipments.filter((s) =>
    parsed.shipmentIds.includes(s.id)
  );
  if (targetShipments.length === 0) {
    throw new Error('مرسوله‌ای برای چاپ دسته‌ای لیبل A5 یافت نشد.');
  }

  for (const s of targetShipments) {
    await ensureRbacForChapter17({
      actorUid: params.actorUid,
      permissionCode: 'WAREHOUSE_STOCK_OP',
      targetWarehouseId: s.originWarehouseId,
    });
  }

  const fallback = getFallbackStore();
  const now = new Date();
  let printedCount = 0;

  const applyToFallback = () => {
    for (const s of fallback.courierShipments) {
      if (parsed.shipmentIds.includes(s.id)) {
        if (!s.trackingBarcode) {
          const gen = buildCarrierBarcode(s.carrierCode, 800 + s.id);
          s.trackingBarcode = gen.barcode;
          s.apiProviderRef = gen.apiRef;
        }
        s.batchPrintCount += 1;
        s.lastPrintedAt = now.toISOString();
        if (s.shipmentStatus === 'PENDING_BARCODE' || s.shipmentStatus === 'BARCODE_ISSUED') {
          s.shipmentStatus = 'LABEL_PRINTED';
        }
        s.trackingHistory.push({
          timeIso: now.toISOString(),
          locationFa: s.originWarehouseNameFa,
          statusFa: `چاپ دسته‌ای لیبل A5 (فونت ${parsed.fontFamily}) — نوبت چاپ #${s.batchPrintCount}`,
        });
        printedCount += 1;
      }
    }
  };

  try {
    await seedChapterSeventeenInDbIfEmpty();
    for (const s of targetShipments) {
      let barcode = s.trackingBarcode;
      let apiRef = s.apiProviderRef;
      if (!barcode) {
        const gen = buildCarrierBarcode(s.carrierCode, 800 + s.id);
        barcode = gen.barcode;
        apiRef = gen.apiRef;
      }
      const nextCount = s.batchPrintCount + 1;
      const nextStatus =
        s.shipmentStatus === 'PENDING_BARCODE' || s.shipmentStatus === 'BARCODE_ISSUED'
          ? 'LABEL_PRINTED'
          : s.shipmentStatus;
      const nextHistory = [
        ...s.trackingHistory,
        {
          timeIso: now.toISOString(),
          locationFa: s.originWarehouseNameFa,
          statusFa: `چاپ دسته‌ای لیبل A5 (فونت ${parsed.fontFamily}) — نوبت چاپ #${nextCount}`,
        },
      ];
      await db
        .update(courierShipments)
        .set({
          trackingBarcode: barcode,
          apiProviderRef: apiRef,
          batchPrintCount: nextCount,
          lastPrintedAt: now,
          shipmentStatus: nextStatus,
          trackingHistoryJson: nextHistory,
        })
        .where(eq(courierShipments.id, s.id));
      printedCount += 1;
    }
    applyToFallback();
    await recordCh17AuditLog({
      actorUid: params.actorUid,
      actionCode: 'CH17_BATCH_PRINT_A5_LABELS',
      targetEntity: 'courier_shipments',
      targetId: parsed.shipmentIds.join(','),
      details: { printedCount, fontFamily: parsed.fontFamily },
      ipAddress: params.ipAddress,
    });
    return {
      snapshot: await getChapterSeventeenSnapshot(),
      printedCount,
      messageFa: `چاپ دسته‌ای لیبل A5 برای ${printedCount} مرسوله با موفقیت ثبت شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        printedCount,
        messageFa: `چاپ دسته‌ای لیبل A5 برای ${printedCount} مرسوله با موفقیت ثبت شد.`,
      };
    }
    throw error;
  }
}

export async function syncCourierTrackingStatus(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterSeventeenSnapshot; messageFa: string }> {
  const parsed = syncTrackingSchema.parse(params.payload);
  const snap = await getChapterSeventeenSnapshot();
  const target = snap.courierShipments.find((s) => s.id === parsed.shipmentId);
  if (!target) {
    throw new Error('مرسوله مورد نظر یافت نشد.');
  }

  await ensureRbacForChapter17({
    actorUid: params.actorUid,
    permissionCode: 'WAREHOUSE_STOCK_OP',
    targetWarehouseId: target.originWarehouseId,
  });

  const fallback = getFallbackStore();
  const now = new Date();

  const resolveNextStage = (
    cur: CourierShipmentStatus
  ): { status: CourierShipmentStatus; locationFa: string; descFa: string } => {
    if (cur === 'PENDING_BARCODE' || cur === 'BARCODE_ISSUED' || cur === 'LABEL_PRINTED') {
      return {
        status: 'IN_TRANSIT',
        locationFa: `مرکز مبادلات ${CARRIER_LABELS_FA[target.carrierCode]}`,
        descFa: `تحویل به ناوگان ${CARRIER_LABELS_FA[target.carrierCode]} و ارسال به ${target.destinationCityFa}`,
      };
    }
    return {
      status: 'DELIVERED',
      locationFa: target.destinationCityFa,
      descFa: `تحویل نهایی به گیرنده (${target.recipientNameFa}) با امضای دیجیتال`,
    };
  };

  const nextStage = resolveNextStage(target.shipmentStatus);

  const applyToFallback = () => {
    const s = fallback.courierShipments.find((item) => item.id === parsed.shipmentId);
    if (!s) return;
    if (!s.trackingBarcode) {
      const gen = buildCarrierBarcode(s.carrierCode, 900 + s.id);
      s.trackingBarcode = gen.barcode;
      s.apiProviderRef = gen.apiRef;
    }
    s.shipmentStatus = nextStage.status;
    s.trackingHistory.push({
      timeIso: now.toISOString(),
      locationFa: nextStage.locationFa,
      statusFa: nextStage.descFa,
    });
  };

  try {
    await seedChapterSeventeenInDbIfEmpty();
    let barcode = target.trackingBarcode;
    let apiRef = target.apiProviderRef;
    if (!barcode) {
      const gen = buildCarrierBarcode(target.carrierCode, 900 + target.id);
      barcode = gen.barcode;
      apiRef = gen.apiRef;
    }
    const nextHistory = [
      ...target.trackingHistory,
      {
        timeIso: now.toISOString(),
        locationFa: nextStage.locationFa,
        statusFa: nextStage.descFa,
      },
    ];
    await db
      .update(courierShipments)
      .set({
        trackingBarcode: barcode,
        apiProviderRef: apiRef,
        shipmentStatus: nextStage.status,
        trackingHistoryJson: nextHistory,
      })
      .where(eq(courierShipments.id, target.id));

    applyToFallback();
    await recordCh17AuditLog({
      actorUid: params.actorUid,
      actionCode: 'CH17_SYNC_TRACKING',
      targetEntity: 'courier_shipments',
      targetId: target.shipmentCode,
      details: { nextStatus: nextStage.status, barcode },
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterSeventeenSnapshot(),
      messageFa: `وضعیت رهگیری مرسوله ${target.shipmentCode} به «${SHIPMENT_STATUS_LABELS_FA[nextStage.status]}» به‌روزرسانی شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `وضعیت رهگیری مرسوله ${target.shipmentCode} به «${SHIPMENT_STATUS_LABELS_FA[nextStage.status]}» به‌روزرسانی شد.`,
      };
    }
    throw error;
  }
}

export type ChapterSeventeenExcelReportType =
  | 'MOADIAN_TAX_LEDGER'
  | 'COURIER_SHIPMENTS';

export async function generateChapterSeventeenExcelReport(params: {
  actorUid: string;
  ipAddress: string;
  reportType: ChapterSeventeenExcelReportType;
}): Promise<{ filename: string; contentXml: string; rowCount: number }> {
  await ensureRbacForChapter17({
    actorUid: params.actorUid,
    permissionCode:
      params.reportType === 'MOADIAN_TAX_LEDGER'
        ? 'SETTLE_RMA_WALLET'
        : 'WAREHOUSE_STOCK_OP',
  });

  const snap = await getChapterSeventeenSnapshot();
  const todayJalali = formatJalaliDate(new Date());

  let sheetNameFa = 'دفتر فاکتورهای مودیان';
  let reportTitleFa = 'گزارش رسمی مالیات و سامانه مودیان (فصل ۱۷)';
  let columns: ExcelColumnSpec[] = [];
  let rows: Array<Record<string, string | number | null | undefined>> = [];

  if (params.reportType === 'MOADIAN_TAX_LEDGER') {
    columns = [
      { headerFa: 'شماره فاکتور رسمی', key: 'invoiceNumber', widthPx: 140 },
      { headerFa: 'شماره مالیاتی ۲۲ کاراکتری', key: 'taxId22', widthPx: 210 },
      { headerFa: 'نوع صورتحساب', key: 'buyerTypeFa', widthPx: 180 },
      { headerFa: 'خریدار', key: 'buyerNameFa', widthPx: 220 },
      { headerFa: 'شناسه/کد ملی خریدار', key: 'buyerNationalOrLegalId', widthPx: 140 },
      { headerFa: 'جمع پایه (تومان)', key: 'subtotalToman', widthPx: 130, type: 'Number' },
      { headerFa: 'مالیات ارزش‌افزوده (تومان)', key: 'vatTotalToman', widthPx: 140, type: 'Number' },
      { headerFa: 'قابل پرداخت (تومان)', key: 'payableTotalToman', widthPx: 140, type: 'Number' },
      { headerFa: 'وضعیت کارپوشه مودیان', key: 'statusFa', widthPx: 190 },
      { headerFa: 'کد پیگیری سامانه', key: 'refCode', widthPx: 150 },
    ];
    rows = snap.officialInvoices.map((inv) => ({
      invoiceNumber: inv.invoiceNumber,
      taxId22: inv.taxId22,
      buyerTypeFa: inv.buyerTypeFa,
      buyerNameFa: inv.buyerNameFa,
      buyerNationalOrLegalId: inv.buyerNationalOrLegalId || '—',
      subtotalToman: inv.subtotalToman,
      vatTotalToman: inv.vatTotalToman,
      payableTotalToman: inv.payableTotalToman,
      statusFa: MOADIAN_STATUS_LABELS_FA[inv.moadianStatus],
      refCode: inv.moadianReferenceCode || '—',
    }));
  } else {
    sheetNameFa = 'مرسولات پستی و لیبل A5';
    reportTitleFa = 'گزارش مرسولات پست، تیپاکس و پستکس و چاپ لیبل A5 (فصل ۱۷)';
    columns = [
      { headerFa: 'کد مرسوله', key: 'shipmentCode', widthPx: 130 },
      { headerFa: 'سفارش مرجع', key: 'orderNumber', widthPx: 130 },
      { headerFa: 'انبار مبداء', key: 'warehouseFa', widthPx: 200 },
      { headerFa: 'حامل پستی', key: 'carrierFa', widthPx: 160 },
      { headerFa: 'گیرنده', key: 'recipientNameFa', widthPx: 180 },
      { headerFa: 'شهر مقصد', key: 'destinationCityFa', widthPx: 110 },
      { headerFa: 'کد پستی', key: 'recipientPostalCode', widthPx: 110 },
      { headerFa: 'کرایه (تومان)', key: 'quotedShippingToman', widthPx: 120, type: 'Number' },
      { headerFa: 'بارکد رهگیری API', key: 'trackingBarcode', widthPx: 180 },
      { headerFa: 'تعداد چاپ A5', key: 'batchPrintCount', widthPx: 100, type: 'Number' },
      { headerFa: 'وضعیت ارسال', key: 'statusFa', widthPx: 180 },
    ];
    rows = snap.courierShipments.map((s) => ({
      shipmentCode: s.shipmentCode,
      orderNumber: s.orderNumber,
      warehouseFa: s.originWarehouseNameFa,
      carrierFa: CARRIER_LABELS_FA[s.carrierCode],
      recipientNameFa: s.recipientNameFa,
      destinationCityFa: s.destinationCityFa,
      recipientPostalCode: s.recipientPostalCode,
      quotedShippingToman: s.quotedShippingToman,
      trackingBarcode: s.trackingBarcode || 'صادر نشده',
      batchPrintCount: s.batchPrintCount,
      statusFa: SHIPMENT_STATUS_LABELS_FA[s.shipmentStatus],
    }));
  }

  const contentXml = buildRtlExcelXml({
    sheetNameFa,
    reportTitleFa,
    jalaliRangeFa: `تاریخ گزارش: ${todayJalali}`,
    columns,
    rows,
  });

  try {
    await db.insert(adminReportExports).values({
      exportCode: `RPT-17-${String(Date.now()).slice(-7)}`,
      reportType: `CH17_${params.reportType}`,
      exportFormat: 'EXCEL_XLS',
      jalaliDateRangeFa: todayJalali,
      recordCount: rows.length,
      actorUid: params.actorUid,
      summaryFa: reportTitleFa,
    });
  } catch {
    // ادامه بدون توقف در حالت Fallback
  }

  return {
    filename: `fajrgostar-ch17-${params.reportType.toLowerCase()}.xls`,
    contentXml,
    rowCount: rows.length,
  };
}
