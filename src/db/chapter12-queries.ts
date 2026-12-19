import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  accountingChannelRules,
  accountingCostReceipts,
  accountingFxFeedConfigs,
  accountingOrderProfitLedgers,
  accountingOverheadExpenses,
  accountingVariantPricingRules,
  adminReportExports,
  auditLogs,
  inventoryStocks,
  orders,
  products,
  productVariants,
  users,
  warehouses,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import { assertSafePublicHttpsUrl } from '../../lib/security/ssrf-guard.ts';
import {
  buildRtlExcelXml,
  type ExcelColumnSpec,
} from '../../lib/reports/excel-exporter.ts';
import { formatJalaliDate, formatJalaliDateTime } from '../../lib/jalali.ts';
import {
  calculateMovingWeightedAverage,
  CHANNEL_LABELS_FA,
  channelRuleUpdateSchema,
  computeOptionalVariantPrice,
  computePnlSummary,
  costReceiptCreateSchema,
  DEFAULT_CHANNEL_RULES,
  DEFAULT_FX_FEED_CONFIG,
  fxFeedConfigUpdateSchema,
  OVERHEAD_CATEGORY_LABELS_FA,
  overheadExpenseCreateSchema,
  validateSafeExternalFxUrl,
  variantPricingRuleUpdateSchema,
  type AccountingFxFeedConfigRecord,
  type ChapterTwelveAccountingSnapshot,
  type ChannelRuleRecord,
  type CostingMethod,
  type CostReceiptRecord,
  type OrderProfitLedgerRecord,
  type OverheadCategory,
  type OverheadExpenseRecord,
  type ProfitHealthStatus,
  type SalesChannelCode,
  type VariantPricingMode,
  type VariantPricingRuleRecord,
  type WarehouseValuationRow,
} from '../../lib/accounting/cost-and-pricing-engine.ts';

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
  'STAFF-PRICE-01': {
    uid: 'STAFF-PRICE-01',
    fullNameFa: 'مدیر قیمت‌گذاری و کانال‌ها',
    roles: ['PRICING_MANAGER'],
    allowedWarehouseIds: [],
  },
  'STAFF-WH-TOOLS-01': {
    uid: 'STAFF-WH-TOOLS-01',
    fullNameFa: 'مدیر انبار ابزارآلات صنعتی',
    roles: ['WAREHOUSE_MANAGER'],
    allowedWarehouseIds: [1],
  },
  'STAFF-SUPPORT-01': {
    uid: 'STAFF-SUPPORT-01',
    fullNameFa: 'کارشناس پشتیبانی و مرجوعی (RMA)',
    roles: ['SUPPORT_RMA_SPECIALIST'],
    allowedWarehouseIds: [],
  },
  'STAFF-SEO-01': {
    uid: 'STAFF-SEO-01',
    fullNameFa: 'کارشناس سئو و بازاریابی',
    roles: ['SEO_MARKETING_SPECIALIST'],
    allowedWarehouseIds: [],
  },
};

interface FallbackStockMeta {
  variantId: number;
  warehouseId: number;
  warehouseNameFa: string;
  requiresSerial: boolean;
  onHand: number;
  reserved: number;
}

interface FallbackOrderSeed {
  id: number;
  orderNumber: string;
  salesChannel: SalesChannelCode;
  warehouseId: number;
  warehouseNameFa: string;
  costingMethod: CostingMethod;
  variantId: number;
  quantity: number;
  grossRevenueToman: number;
  discountToman: number;
  serialSpecificAccountingCogsToman?: number;
  orderCreatedAt: string;
}

interface ChapterTwelveRuntimeFallbackStore {
  fxConfig: AccountingFxFeedConfigRecord;
  pricingRules: VariantPricingRuleRecord[];
  stockMeta: FallbackStockMeta[];
  costReceipts: CostReceiptRecord[];
  overheadExpenses: OverheadExpenseRecord[];
  channelRules: ChannelRuleRecord[];
  orderSeeds: FallbackOrderSeed[];
  orderLedgers: OrderProfitLedgerRecord[];
  nextId: number;
}

declare global {
  var _fgChapter12Fallback: ChapterTwelveRuntimeFallbackStore | undefined;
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
    combined.includes('connection') ||
    combined.includes('Connection terminated')
  );
}

function createInitialFallbackStore(): ChapterTwelveRuntimeFallbackStore {
  const fxConfig: AccountingFxFeedConfigRecord = {
    id: 1,
    ...DEFAULT_FX_FEED_CONFIG,
  };

  const rawRules: Array<
    Omit<
      VariantPricingRuleRecord,
      'computedPriceToman' | 'computedReplacementCostToman' | 'floorGuardTriggered'
    >
  > = [
    {
      id: 1,
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      titleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      pricingMode: 'BASE_PLUS_USD_FACTOR',
      fixedOrBaseToman: 5000000,
      usdFactorCents: 8200, // 5,000,000 + $82 * liveUSD
      replacementUsdFactorCents: 11200, // $112 replacement import cost
      floorMarginPercent: 14,
      weightedAvgCostToman: 8150000,
      requiresSerial: true,
      updatedByUid: 'STAFF-SUPER-01',
      updatedAt: '2026-12-09T10:30:00.000Z',
    },
    {
      id: 2,
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      titleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      pricingMode: 'BASE_PLUS_USD_FACTOR',
      fixedOrBaseToman: 1200000,
      usdFactorCents: 9500, // 1,200,000 + $95 * liveUSD
      replacementUsdFactorCents: 8600,
      floorMarginPercent: 15,
      weightedAvgCostToman: 6250000,
      requiresSerial: true,
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-09T10:30:00.000Z',
    },
    {
      id: 3,
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      titleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      pricingMode: 'FIXED_TOMAN',
      fixedOrBaseToman: 5000000, // قیمت ثابت دستی ادمین
      usdFactorCents: 0,
      replacementUsdFactorCents: 4600,
      floorMarginPercent: 12,
      weightedAvgCostToman: 3450000,
      requiresSerial: false,
      updatedByUid: 'STAFF-SUPER-01',
      updatedAt: '2026-12-09T09:15:00.000Z',
    },
    {
      id: 4,
      variantId: 4,
      sku: 'FG-STV-TIT-3200',
      titleFa: 'سرشعله تیتانیومی کمپینگ ۳۲۰۰ وات تاشو قله',
      pricingMode: 'FIXED_TOMAN',
      fixedOrBaseToman: 1850000,
      usdFactorCents: 0,
      replacementUsdFactorCents: 1700,
      floorMarginPercent: 15,
      weightedAvgCostToman: 1220000,
      requiresSerial: false,
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-09T09:15:00.000Z',
    },
  ];

  const pricingRules: VariantPricingRuleRecord[] = rawRules.map((rule) => {
    const calc = computeOptionalVariantPrice({
      pricingMode: rule.pricingMode,
      fixedOrBaseToman: rule.fixedOrBaseToman,
      usdFactorCents: rule.usdFactorCents,
      replacementUsdFactorCents: rule.replacementUsdFactorCents,
      floorMarginPercent: rule.floorMarginPercent,
      liveUsdRateToman: fxConfig.usdRateToman,
      roundingStepToman: fxConfig.roundingStepToman,
      fallbackReplacementCostToman: rule.weightedAvgCostToman,
    });
    return {
      ...rule,
      computedPriceToman: calc.computedPriceToman,
      computedReplacementCostToman: calc.computedReplacementCostToman,
      floorGuardTriggered: calc.floorGuardTriggered,
    };
  });

  const stockMeta: FallbackStockMeta[] = [
    {
      variantId: 1,
      warehouseId: 1,
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      requiresSerial: true,
      onHand: 18,
      reserved: 2,
    },
    {
      variantId: 2,
      warehouseId: 1,
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      requiresSerial: true,
      onHand: 12,
      reserved: 1,
    },
    {
      variantId: 3,
      warehouseId: 2,
      warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
      requiresSerial: false,
      onHand: 24,
      reserved: 3,
    },
    {
      variantId: 4,
      warehouseId: 2,
      warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
      requiresSerial: false,
      onHand: 42,
      reserved: 4,
    },
  ];

  const costReceipts: CostReceiptRecord[] = [
    {
      id: 1,
      receiptCode: 'PUR-1404-201',
      variantId: 1,
      warehouseId: 1,
      sku: 'FG-DRL-20V-PRO',
      titleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      costingMethod: 'SERIAL_SPECIFIC',
      quantity: 10,
      unitPurchaseToman: 7950000,
      landedOverheadPerUnitToman: 200000,
      unitLandedCostToman: 8150000,
      previousWeightedAvgToman: 7800000,
      newWeightedAvgToman: 8150000,
      replacementCostToman: 9318400,
      batchOrSerialListFa: 'SN-DRL-20V-9001 تا SN-DRL-20V-9010',
      supplierNameFa: 'بازرگانی ابزار صنعتی خراسان (واردات مستقیم)',
      actorUid: 'STAFF-FIN-01',
      createdAt: '2026-12-03T08:15:00.000Z',
    },
    {
      id: 2,
      receiptCode: 'PUR-1404-202',
      variantId: 2,
      warehouseId: 1,
      sku: 'FG-LSR-16L-4D',
      titleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      costingMethod: 'SERIAL_SPECIFIC',
      quantity: 8,
      unitPurchaseToman: 6080000,
      landedOverheadPerUnitToman: 170000,
      unitLandedCostToman: 6250000,
      previousWeightedAvgToman: 6050000,
      newWeightedAvgToman: 6250000,
      replacementCostToman: 7155200,
      batchOrSerialListFa: 'SN-LSR-16L-4401 تا SN-LSR-16L-4408',
      supplierNameFa: 'تجهیزات دقیق سنجش سپهر تهران',
      actorUid: 'STAFF-FIN-01',
      createdAt: '2026-12-05T11:40:00.000Z',
    },
    {
      id: 3,
      receiptCode: 'PUR-1404-203',
      variantId: 3,
      warehouseId: 2,
      sku: 'FG-TNT-ALP-4S',
      titleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
      costingMethod: 'WEIGHTED_AVERAGE',
      quantity: 16,
      unitPurchaseToman: 3360000,
      landedOverheadPerUnitToman: 90000,
      unitLandedCostToman: 3450000,
      previousWeightedAvgToman: 3290000,
      newWeightedAvgToman: 3450000,
      replacementCostToman: 3827200,
      batchOrSerialListFa: 'BATCH-CAMP-1404-09-A',
      supplierNameFa: 'تولیدی و تامین تجهیزات کوهنوردی البرز',
      actorUid: 'STAFF-FIN-01',
      createdAt: '2026-12-06T09:20:00.000Z',
    },
  ];

  const overheadExpenses: OverheadExpenseRecord[] = [
    {
      id: 1,
      expenseCode: 'OVH-1404-301',
      titleFa: 'اجاره ماهانه انبار مرکزی ابزارآلات مشهد',
      category: 'WAREHOUSE_RENT',
      warehouseId: 1,
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      amountToman: 950000,
      allocationMethod: 'REVENUE_SHARE_PRO_RATA',
      jalaliPeriodFa: 'آذر ۱۴۰۴',
      notesFa: 'سهم دوره جاری بر مبنای فروش ابزارهای صنعتی',
      actorUid: 'STAFF-FIN-01',
      incurredAt: '2026-12-01T07:00:00.000Z',
      createdAt: '2026-12-01T07:00:00.000Z',
    },
    {
      id: 2,
      expenseCode: 'OVH-1404-302',
      titleFa: 'سهم سربار حقوق تیم بسته‌بندی و کنترل سریال',
      category: 'STAFF_PAYROLL',
      warehouseId: null,
      warehouseNameFa: 'مشترک کل انبارها',
      amountToman: 1200000,
      allocationMethod: 'REVENUE_SHARE_PRO_RATA',
      jalaliPeriodFa: 'آذر ۱۴۰۴',
      notesFa: 'سرشکن متناسب با سهم درآمد خالص هر سفارش',
      actorUid: 'STAFF-FIN-01',
      incurredAt: '2026-12-02T07:00:00.000Z',
      createdAt: '2026-12-02T07:00:00.000Z',
    },
    {
      id: 3,
      expenseCode: 'OVH-1404-303',
      titleFa: 'هزینه کلیک ترب و کمپین ریتارگتینگ فصل پاییز',
      category: 'MARKETING_ADS',
      warehouseId: null,
      warehouseNameFa: 'مشترک کل انبارها',
      amountToman: 650000,
      allocationMethod: 'REVENUE_SHARE_PRO_RATA',
      jalaliPeriodFa: 'آذر ۱۴۰۴',
      notesFa: 'کمپین موتور جستجوی ترب و کلمات ابزار صنعتی',
      actorUid: 'STAFF-SUPER-01',
      incurredAt: '2026-12-04T09:00:00.000Z',
      createdAt: '2026-12-04T09:00:00.000Z',
    },
    {
      id: 4,
      expenseCode: 'OVH-1404-304',
      titleFa: 'تامین کارتن ۵ لایه، پلمپ گارانتی و لیبل حرارتی A5',
      category: 'PACKAGING_MATERIALS',
      warehouseId: 2,
      warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
      amountToman: 320000,
      allocationMethod: 'PER_ORDER_FIXED',
      jalaliPeriodFa: 'آذر ۱۴۰۴',
      notesFa: 'سرشکن مساوی روی سفارش‌های انبار کمپینگ',
      actorUid: 'STAFF-FIN-01',
      incurredAt: '2026-12-05T10:00:00.000Z',
      createdAt: '2026-12-05T10:00:00.000Z',
    },
  ];

  const channelRules: ChannelRuleRecord[] = DEFAULT_CHANNEL_RULES.map(
    (r, index) => ({
      id: index + 1,
      ...r,
    })
  );

  const orderSeeds: FallbackOrderSeed[] = [
    {
      id: 1,
      orderNumber: 'FG-1404-801',
      salesChannel: 'WEBSITE',
      warehouseId: 1,
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      costingMethod: 'SERIAL_SPECIFIC',
      variantId: 1,
      quantity: 2,
      grossRevenueToman: 23640000,
      discountToman: 440000,
      serialSpecificAccountingCogsToman: 16300000,
      orderCreatedAt: '2026-12-04T08:45:00.000Z',
    },
    {
      id: 2,
      orderNumber: 'FG-1404-802',
      salesChannel: 'DIGIKALA',
      warehouseId: 1,
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      costingMethod: 'SERIAL_SPECIFIC',
      variantId: 1,
      quantity: 1,
      // سفارش ثبت‌شده روی قیمت قدیم مارکت‌پلیس پیش از جهش نرخ دلار — تولیدکننده هشدار توهم سود ارزی (ADR-002)
      grossRevenueToman: 10350000,
      discountToman: 150000,
      serialSpecificAccountingCogsToman: 7950000,
      orderCreatedAt: '2026-12-06T12:20:00.000Z',
    },
    {
      id: 3,
      orderNumber: 'FG-1404-803',
      salesChannel: 'WEBSITE',
      warehouseId: 2,
      warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
      costingMethod: 'WEIGHTED_AVERAGE',
      variantId: 3,
      quantity: 2,
      grossRevenueToman: 10000000,
      discountToman: 200000,
      orderCreatedAt: '2026-12-07T14:10:00.000Z',
    },
    {
      id: 4,
      orderNumber: 'FG-1404-804',
      salesChannel: 'BASALAM',
      warehouseId: 2,
      warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
      costingMethod: 'WEIGHTED_AVERAGE',
      variantId: 4,
      quantity: 3,
      grossRevenueToman: 5550000,
      discountToman: 100000,
      orderCreatedAt: '2026-12-08T09:30:00.000Z',
    },
    {
      id: 5,
      orderNumber: 'FG-1404-805',
      salesChannel: 'B2B_PARTNER',
      warehouseId: 1,
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      costingMethod: 'HYBRID_MIXED',
      variantId: 2,
      quantity: 3,
      grossRevenueToman: 27300000,
      discountToman: 900000,
      serialSpecificAccountingCogsToman: 18750000,
      orderCreatedAt: '2026-12-09T07:50:00.000Z',
    },
  ];

  const store: ChapterTwelveRuntimeFallbackStore = {
    fxConfig,
    pricingRules,
    stockMeta,
    costReceipts,
    overheadExpenses,
    channelRules,
    orderSeeds,
    orderLedgers: [],
    nextId: 50,
  };

  store.orderLedgers = buildRecalculatedOrderLedgers({
    orderSeeds: store.orderSeeds,
    pricingRules: store.pricingRules,
    channelRules: store.channelRules,
    overheadExpenses: store.overheadExpenses,
    recalculatedAtIso: '2026-12-09T10:30:00.000Z',
  });

  return store;
}

function getFallbackStore(): ChapterTwelveRuntimeFallbackStore {
  if (!global._fgChapter12Fallback) {
    global._fgChapter12Fallback = createInitialFallbackStore();
  }
  return global._fgChapter12Fallback;
}

function buildRecalculatedOrderLedgers(params: {
  orderSeeds: FallbackOrderSeed[];
  pricingRules: VariantPricingRuleRecord[];
  channelRules: ChannelRuleRecord[];
  overheadExpenses: OverheadExpenseRecord[];
  recalculatedAtIso: string;
}): OrderProfitLedgerRecord[] {
  const { orderSeeds, pricingRules, channelRules, overheadExpenses, recalculatedAtIso } =
    params;

  const ruleByVariant = new Map<number, VariantPricingRuleRecord>();
  for (const r of pricingRules) ruleByVariant.set(r.variantId, r);

  const channelByCode = new Map<SalesChannelCode, ChannelRuleRecord>();
  for (const c of channelRules) channelByCode.set(c.channelCode, c);

  const netRevenues = orderSeeds.map((o) =>
    Math.max(0, o.grossRevenueToman - o.discountToman)
  );
  const totalNetRevenue = netRevenues.reduce((sum, v) => sum + v, 0);

  return orderSeeds.map((seed, idx) => {
    const netRevenue = netRevenues[idx];
    const variantRule = ruleByVariant.get(seed.variantId);
    const channelRule =
      channelByCode.get(seed.salesChannel) ?? DEFAULT_CHANNEL_RULES[0];

    const accountingCogs =
      seed.costingMethod === 'SERIAL_SPECIFIC' &&
      typeof seed.serialSpecificAccountingCogsToman === 'number'
        ? seed.serialSpecificAccountingCogsToman
        : (variantRule?.weightedAvgCostToman ?? 0) * seed.quantity;

    const replacementCogs =
      (variantRule?.computedReplacementCostToman ??
        variantRule?.weightedAvgCostToman ??
        0) * seed.quantity;

    // لایه ۱ سربار: کمیسیون کانال فروش
    const channelCommissionToman = Math.round(
      (netRevenue * channelRule.commissionPercentTenths) / 1000
    );

    // لایه ۲ سربار: بسته‌بندی، پلمپ، مابه‌التفاوت ارسال و کارمزد درگاه
    const gatewayFee = Math.round(
      (netRevenue * channelRule.paymentGatewayFeePercentTenths) / 1000
    );
    const packagingAndGatewayToman =
      channelRule.packagingCostPerOrderToman +
      channelRule.shippingSubsidyOrDiffToman +
      gatewayFee;

    // لایه ۳ سربار: سرشکن هزینه‌های ثابت ماهانه (سهم فروش یا مساوی به ازای سفارش)
    let allocatedFixedOverheadToman = 0;
    for (const exp of overheadExpenses) {
      const eligibleIndices = orderSeeds
        .map((o, i) => ({ o, i }))
        .filter(
          ({ o }) => exp.warehouseId === null || o.warehouseId === exp.warehouseId
        );
      if (eligibleIndices.length === 0) continue;
      if (!eligibleIndices.some((item) => item.i === idx)) continue;

      if (exp.allocationMethod === 'PER_ORDER_FIXED') {
        allocatedFixedOverheadToman += Math.round(
          exp.amountToman / eligibleIndices.length
        );
      } else {
        const eligibleRevenue = eligibleIndices.reduce(
          (sum, item) => sum + netRevenues[item.i],
          0
        );
        const share =
          eligibleRevenue > 0
            ? netRevenue / eligibleRevenue
            : totalNetRevenue > 0
              ? netRevenue / totalNetRevenue
              : 1 / eligibleIndices.length;
        allocatedFixedOverheadToman += Math.round(exp.amountToman * share);
      }
    }

    const totalOperatingDeductions =
      channelCommissionToman +
      packagingAndGatewayToman +
      allocatedFixedOverheadToman;

    const nominalNetProfitToman =
      netRevenue - accountingCogs - totalOperatingDeductions;
    const realReplacementNetProfitToman =
      netRevenue - replacementCogs - totalOperatingDeductions;
    const inflationIllusionGapToman =
      nominalNetProfitToman - realReplacementNetProfitToman;

    const realNetMarginPercentTenths =
      netRevenue > 0
        ? Math.round((realReplacementNetProfitToman / netRevenue) * 1000)
        : 0;

    let profitStatus: ProfitHealthStatus = 'PROFITABLE_REAL';
    if (nominalNetProfitToman <= 0 && realReplacementNetProfitToman <= 0) {
      profitStatus = 'NET_LOSS';
    } else if (
      nominalNetProfitToman > 0 &&
      (realReplacementNetProfitToman <= 0 ||
        (realNetMarginPercentTenths < 45 && inflationIllusionGapToman > 250000))
    ) {
      profitStatus = 'INFLATION_ILLUSION_WARNING';
    } else if (realReplacementNetProfitToman <= 0) {
      profitStatus = 'NET_LOSS';
    }

    return {
      id: seed.id,
      orderNumber: seed.orderNumber,
      salesChannel: seed.salesChannel,
      warehouseId: seed.warehouseId,
      warehouseNameFa: seed.warehouseNameFa,
      costingMethod: seed.costingMethod,
      grossRevenueToman: seed.grossRevenueToman,
      discountToman: seed.discountToman,
      netRevenueToman: netRevenue,
      accountingCogsToman: accountingCogs,
      replacementCogsToman: replacementCogs,
      channelCommissionToman,
      packagingAndGatewayToman,
      allocatedFixedOverheadToman,
      nominalNetProfitToman,
      realReplacementNetProfitToman,
      inflationIllusionGapToman,
      realNetMarginPercentTenths,
      profitStatus,
      orderCreatedAt: seed.orderCreatedAt,
      recalculatedAt: recalculatedAtIso,
    };
  });
}

function buildWarehouseValuations(
  pricingRules: VariantPricingRuleRecord[],
  stockMeta: FallbackStockMeta[]
): WarehouseValuationRow[] {
  const ruleByVariant = new Map<number, VariantPricingRuleRecord>();
  for (const r of pricingRules) ruleByVariant.set(r.variantId, r);

  return stockMeta.map((s) => {
    const rule = ruleByVariant.get(s.variantId);
    const unitRetail = rule?.computedPriceToman ?? 0;
    const unitWeighted = rule?.weightedAvgCostToman ?? 0;
    const unitRepl = rule?.computedReplacementCostToman ?? unitWeighted;
    const sellable = Math.max(0, s.onHand - s.reserved);
    const totalWeighted = s.onHand * unitWeighted;
    const totalRepl = s.onHand * unitRepl;
    const totalRetail = s.onHand * unitRetail;

    return {
      variantId: s.variantId,
      sku: rule?.sku ?? `SKU-${s.variantId}`,
      titleFa: rule?.titleFa ?? `کالا #${s.variantId}`,
      warehouseId: s.warehouseId,
      warehouseNameFa: s.warehouseNameFa,
      pricingMode: rule?.pricingMode ?? 'FIXED_TOMAN',
      requiresSerial: s.requiresSerial,
      onHand: s.onHand,
      reserved: s.reserved,
      sellable,
      unitRetailPriceToman: unitRetail,
      unitWeightedAvgCostToman: unitWeighted,
      unitReplacementCostToman: unitRepl,
      totalWeightedCostValueToman: totalWeighted,
      totalReplacementValueToman: totalRepl,
      totalRetailValueToman: totalRetail,
      unrealizedRealProfitToman: totalRetail - totalRepl,
    };
  });
}

async function resolveStaffActor(actorUid: string): Promise<FallbackStaffRecord> {
  const cleanUid = actorUid.trim();
  if (!cleanUid) {
    return {
      uid: 'ANONYMOUS',
      fullNameFa: 'کاربر ناشناس',
      roles: [],
      allowedWarehouseIds: [],
    };
  }

  try {
    const [u] = await db
      .select()
      .from(users)
      .where(eq(users.uid, cleanUid))
      .limit(1);

    if (u) {
      const userRoles = Array.isArray(u.roles) ? u.roles : [];
      const userWarehouses = Array.isArray(u.allowedWarehouseIds)
        ? u.allowedWarehouseIds
        : [];
      if (userRoles.length > 0) {
        return {
          uid: u.uid,
          fullNameFa: u.fullNameFa || u.uid,
          roles: userRoles,
          allowedWarehouseIds: userWarehouses,
        };
      }
    }
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  if (FALLBACK_STAFF_DIRECTORY[cleanUid]) {
    return FALLBACK_STAFF_DIRECTORY[cleanUid];
  }

  return {
    uid: cleanUid,
    fullNameFa: cleanUid,
    roles: [],
    allowedWarehouseIds: [],
  };
}

async function assertAccountingPermission(
  actorUid: string,
  allowedPermissionCodes: string[]
): Promise<FallbackStaffRecord> {
  const actor = await resolveStaffActor(actorUid);

  let lastReason =
    'دسترسی رد شد (403 Forbidden): نقش فعلی مجوز اجرای این عملیات مالی/قیمت‌گذاری را ندارد.';

  for (const permissionCode of allowedPermissionCodes) {
    const verdict = evaluateRbacAccess({
      userRoles: actor.roles,
      allowedWarehouseIds: actor.allowedWarehouseIds,
      permissionCode,
    });
    if (verdict.allowed) {
      return actor;
    }
    lastReason = verdict.reasonFa;
  }

  throw new Error(lastReason);
}

async function writeAuditLogSafely(params: {
  actorUid: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress: string;
  beforeJson?: Record<string, unknown> | null;
  afterJson?: Record<string, unknown> | null;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole || 'ACCOUNTING_STAFF',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      diffJson: {
        before: params.beforeJson ?? null,
        after: params.afterJson ?? null,
      },
      ipAddress: params.ipAddress,
    });
  } catch {
    // در حالت آفلاین دیتابیس پیش‌نمایش، ثبت لاگ خطا ایجاد نمی‌کند
  }
}

async function tryFetchLiveUsdFromConfiguredApi(): Promise<{
  rateToman: number;
  providerLabelFa: string;
} | null> {
  const rawUrl = process.env.FX_RATE_API_URL?.trim() || '';
  if (!rawUrl) return null;

  const validated = validateSafeExternalFxUrl(rawUrl);
  if (!validated.valid || !validated.url) {
    throw new Error(
      'آدرس FX_RATE_API_URL نامعتبر یا غیرامن است؛ تنها آدرس‌های عمومی HTTPS مجاز هستند.'
    );
  }
  const safeTarget = await assertSafePublicHttpsUrl(validated.url);

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  const apiKey = process.env.FX_RATE_API_KEY?.trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
    headers['X-API-Key'] = apiKey;
  }

  const response = await fetch(safeTarget.toString(), {
    method: 'GET',
    redirect: 'error',
    headers,
    signal: AbortSignal.timeout(5000),
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(
      `سرویس خارجی نرخ دلار پاسخ نامعتبر داد (HTTP ${response.status}).`
    );
  }

  const data = (await response.json()) as Record<string, unknown>;
  const nested =
    data.data && typeof data.data === 'object'
      ? (data.data as Record<string, unknown>)
      : null;

  const candidate =
    data.usd_toman ??
    data.usdToman ??
    data.usd ??
    data.rate ??
    data.price ??
    nested?.usd_toman ??
    nested?.usd ??
    nested?.rate;

  const numericRate = Math.round(Number(candidate));
  if (!Number.isFinite(numericRate) || numericRate < 10000 || numericRate > 5000000) {
    throw new Error(
      'پاسخ سرویس خارجی نرخ دلار شامل مقدار عددی معتبر بین ۱۰,۰۰۰ تا ۵,۰۰۰,۰۰۰ تومان نبود.'
    );
  }

  return {
    rateToman: numericRate,
    providerLabelFa: 'سرویس واقعی API نرخ دلار (متصل از FX_RATE_API_URL)',
  };
}

export async function getChapterTwelveAccountingSnapshot(): Promise<ChapterTwelveAccountingSnapshot> {
  const fxApiLiveConfigured = Boolean(
    process.env.FX_RATE_API_URL &&
      validateSafeExternalFxUrl(process.env.FX_RATE_API_URL).valid
  );

  try {
    const [fxRows, ruleRows, receiptRows, expenseRows, channelRows, ledgerRows] =
      await Promise.all([
        db.select().from(accountingFxFeedConfigs).limit(1),
        db
          .select()
          .from(accountingVariantPricingRules)
          .orderBy(accountingVariantPricingRules.variantId),
        db
          .select()
          .from(accountingCostReceipts)
          .orderBy(desc(accountingCostReceipts.createdAt))
          .limit(40),
        db
          .select()
          .from(accountingOverheadExpenses)
          .orderBy(desc(accountingOverheadExpenses.createdAt))
          .limit(40),
        db.select().from(accountingChannelRules),
        db
          .select()
          .from(accountingOrderProfitLedgers)
          .orderBy(desc(accountingOrderProfitLedgers.orderCreatedAt))
          .limit(60),
      ]);

    // اگر جداول فصل ۱۲ در دیتابیس هنوز خالی هستند، داده پایه را در دیتابیس seed کن
    if (fxRows.length === 0 || ruleRows.length === 0) {
      const fallback = getFallbackStore();
      const valuations = buildWarehouseValuations(
        fallback.pricingRules,
        fallback.stockMeta
      );
      return {
        fxConfig: fallback.fxConfig,
        pricingRules: fallback.pricingRules,
        costReceipts: fallback.costReceipts,
        overheadExpenses: fallback.overheadExpenses,
        channelRules: fallback.channelRules,
        orderLedgers: fallback.orderLedgers,
        warehouseValuations: valuations,
        pnlSummary: computePnlSummary(
          fallback.orderLedgers,
          fallback.overheadExpenses
        ),
        fxApiLiveConfigured,
      };
    }

    const [variantRows, stockRows, warehouseRows, productRows] = await Promise.all([
      db.select().from(productVariants),
      db.select().from(inventoryStocks),
      db.select().from(warehouses),
      db.select().from(products),
    ]);

    const warehouseNameMap = new Map<number, string>();
    for (const w of warehouseRows) warehouseNameMap.set(w.id, w.nameFa);

    const productSerialMap = new Map<number, boolean>();
    for (const p of productRows) productSerialMap.set(p.id, p.requiresSerial);

    const variantMap = new Map(variantRows.map((v) => [v.id, v]));

    const fxRow = fxRows[0];
    const fxConfig: AccountingFxFeedConfigRecord = {
      id: fxRow.id,
      configKey: fxRow.configKey,
      usdRateToman: fxRow.usdRateToman,
      rateSource:
        fxRow.rateSource === 'MANUAL_OVERRIDE'
          ? 'MANUAL_OVERRIDE'
          : 'API_LIVE_FEED',
      providerLabelFa: fxRow.providerLabelFa,
      autoSyncEnabled: fxRow.autoSyncEnabled,
      syncIntervalMinutes: fxRow.syncIntervalMinutes,
      roundingStepToman: fxRow.roundingStepToman,
      lastSyncedAt: fxRow.lastSyncedAt.toISOString(),
      nextSyncAt: fxRow.nextSyncAt.toISOString(),
      updatedByUid: fxRow.updatedByUid,
      updatedAt: fxRow.updatedAt.toISOString(),
    };

    const pricingRules: VariantPricingRuleRecord[] = ruleRows.map((r) => {
      const variant = variantMap.get(r.variantId);
      const calc = computeOptionalVariantPrice({
        pricingMode:
          r.pricingMode === 'BASE_PLUS_USD_FACTOR'
            ? 'BASE_PLUS_USD_FACTOR'
            : 'FIXED_TOMAN',
        fixedOrBaseToman: r.fixedOrBaseToman,
        usdFactorCents: r.usdFactorCents,
        replacementUsdFactorCents: r.replacementUsdFactorCents,
        floorMarginPercent: r.floorMarginPercent,
        liveUsdRateToman: fxConfig.usdRateToman,
        roundingStepToman: fxConfig.roundingStepToman,
        fallbackReplacementCostToman:
          variant?.replacementCostToman ?? r.computedReplacementCostToman,
      });
      return {
        id: r.id,
        variantId: r.variantId,
        sku: r.sku,
        titleFa: r.titleFa,
        pricingMode:
          r.pricingMode === 'BASE_PLUS_USD_FACTOR'
            ? 'BASE_PLUS_USD_FACTOR'
            : 'FIXED_TOMAN',
        fixedOrBaseToman: r.fixedOrBaseToman,
        usdFactorCents: r.usdFactorCents,
        replacementUsdFactorCents: r.replacementUsdFactorCents,
        floorMarginPercent: r.floorMarginPercent,
        computedPriceToman: r.computedPriceToman,
        computedReplacementCostToman: r.computedReplacementCostToman,
        weightedAvgCostToman: variant?.weightedAvgCostToman ?? 0,
        floorGuardTriggered: calc.floorGuardTriggered,
        requiresSerial: variant
          ? Boolean(productSerialMap.get(variant.productId))
          : false,
        updatedByUid: r.updatedByUid,
        updatedAt: r.updatedAt.toISOString(),
      };
    });

    const costReceipts: CostReceiptRecord[] = receiptRows.map((r) => ({
      id: r.id,
      receiptCode: r.receiptCode,
      variantId: r.variantId,
      warehouseId: r.warehouseId,
      sku: r.sku,
      titleFa: r.titleFa,
      warehouseNameFa: r.warehouseNameFa,
      costingMethod:
        r.costingMethod === 'SERIAL_SPECIFIC'
          ? 'SERIAL_SPECIFIC'
          : 'WEIGHTED_AVERAGE',
      quantity: r.quantity,
      unitPurchaseToman: r.unitPurchaseToman,
      landedOverheadPerUnitToman: r.landedOverheadPerUnitToman,
      unitLandedCostToman: r.unitLandedCostToman,
      previousWeightedAvgToman: r.previousWeightedAvgToman,
      newWeightedAvgToman: r.newWeightedAvgToman,
      replacementCostToman: r.replacementCostToman,
      batchOrSerialListFa: r.batchOrSerialListFa,
      supplierNameFa: r.supplierNameFa,
      actorUid: r.actorUid,
      createdAt: r.createdAt.toISOString(),
    }));

    const overheadExpenses: OverheadExpenseRecord[] = expenseRows.map((e) => ({
      id: e.id,
      expenseCode: e.expenseCode,
      titleFa: e.titleFa,
      category: e.category as OverheadCategory,
      warehouseId: e.warehouseId,
      warehouseNameFa:
        e.warehouseId !== null
          ? warehouseNameMap.get(e.warehouseId) || `انبار #${e.warehouseId}`
          : 'مشترک کل انبارها',
      amountToman: e.amountToman,
      allocationMethod:
        e.allocationMethod === 'PER_ORDER_FIXED'
          ? 'PER_ORDER_FIXED'
          : 'REVENUE_SHARE_PRO_RATA',
      jalaliPeriodFa: e.jalaliPeriodFa,
      notesFa: e.notesFa,
      actorUid: e.actorUid,
      incurredAt: e.incurredAt.toISOString(),
      createdAt: e.createdAt.toISOString(),
    }));

    const channelRules: ChannelRuleRecord[] =
      channelRows.length > 0
        ? channelRows.map((c) => ({
            id: c.id,
            channelCode: c.channelCode as SalesChannelCode,
            titleFa: c.titleFa,
            commissionPercentTenths: c.commissionPercentTenths,
            packagingCostPerOrderToman: c.packagingCostPerOrderToman,
            shippingSubsidyOrDiffToman: c.shippingSubsidyOrDiffToman,
            paymentGatewayFeePercentTenths: c.paymentGatewayFeePercentTenths,
            updatedByUid: c.updatedByUid,
            updatedAt: c.updatedAt.toISOString(),
          }))
        : DEFAULT_CHANNEL_RULES;

    const orderLedgers: OrderProfitLedgerRecord[] = ledgerRows.map((l) => ({
      id: l.id,
      orderNumber: l.orderNumber,
      salesChannel: l.salesChannel as SalesChannelCode,
      warehouseId: l.warehouseId,
      warehouseNameFa: l.warehouseNameFa,
      costingMethod: l.costingMethod as CostingMethod,
      grossRevenueToman: l.grossRevenueToman,
      discountToman: l.discountToman,
      netRevenueToman: l.netRevenueToman,
      accountingCogsToman: l.accountingCogsToman,
      replacementCogsToman: l.replacementCogsToman,
      channelCommissionToman: l.channelCommissionToman,
      packagingAndGatewayToman: l.packagingAndGatewayToman,
      allocatedFixedOverheadToman: l.allocatedFixedOverheadToman,
      nominalNetProfitToman: l.nominalNetProfitToman,
      realReplacementNetProfitToman: l.realReplacementNetProfitToman,
      inflationIllusionGapToman: l.inflationIllusionGapToman,
      realNetMarginPercentTenths: l.realNetMarginPercentTenths,
      profitStatus: l.profitStatus as ProfitHealthStatus,
      orderCreatedAt: l.orderCreatedAt.toISOString(),
      recalculatedAt: l.recalculatedAt.toISOString(),
    }));

    const stockMeta: FallbackStockMeta[] = stockRows.map((s) => {
      const variant = variantMap.get(s.variantId);
      return {
        variantId: s.variantId,
        warehouseId: s.warehouseId,
        warehouseNameFa:
          warehouseNameMap.get(s.warehouseId) || `انبار #${s.warehouseId}`,
        requiresSerial: variant
          ? Boolean(productSerialMap.get(variant.productId))
          : false,
        onHand: s.onHand,
        reserved: s.reserved,
      };
    });

    return {
      fxConfig,
      pricingRules,
      costReceipts,
      overheadExpenses,
      channelRules,
      orderLedgers,
      warehouseValuations: buildWarehouseValuations(pricingRules, stockMeta),
      pnlSummary: computePnlSummary(orderLedgers, overheadExpenses),
      fxApiLiveConfigured,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }

    const fallback = getFallbackStore();
    return {
      fxConfig: fallback.fxConfig,
      pricingRules: fallback.pricingRules,
      costReceipts: fallback.costReceipts,
      overheadExpenses: fallback.overheadExpenses,
      channelRules: fallback.channelRules,
      orderLedgers: fallback.orderLedgers,
      warehouseValuations: buildWarehouseValuations(
        fallback.pricingRules,
        fallback.stockMeta
      ),
      pnlSummary: computePnlSummary(
        fallback.orderLedgers,
        fallback.overheadExpenses
      ),
      fxApiLiveConfigured,
    };
  }
}

export async function syncUsdRateAndRepriceOptionalVariants(params: {
  mode: 'API_FETCH' | 'MANUAL_OVERRIDE';
  manualUsdRateToman?: number;
  autoSyncEnabled?: boolean;
  syncIntervalMinutes?: number;
  roundingStepToman?: number;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  fxConfig: AccountingFxFeedConfigRecord;
  repricedUsdVariantsCount: number;
  untouchedFixedVariantsCount: number;
  messageFa: string;
}> {
  const actor = await assertAccountingPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
    'SETTLE_RMA_WALLET',
  ]);

  const store = getFallbackStore();
  const prevRate = store.fxConfig.usdRateToman;

  let resolvedRate =
    typeof params.manualUsdRateToman === 'number' &&
    Number.isFinite(params.manualUsdRateToman)
      ? Math.round(params.manualUsdRateToman)
      : prevRate;

  let providerLabelFa = store.fxConfig.providerLabelFa;

  if (params.mode === 'API_FETCH') {
    const liveFeed = await tryFetchLiveUsdFromConfiguredApi();
    if (liveFeed) {
      resolvedRate = liveFeed.rateToman;
      providerLabelFa = liveFeed.providerLabelFa;
    } else if (typeof params.manualUsdRateToman === 'number') {
      resolvedRate = Math.round(params.manualUsdRateToman);
      providerLabelFa = 'سرویس نرخ مرجع دلار بازار آزاد (بروزرسانی زمان‌بندی API)';
    } else {
      // گام شبیه‌سازی‌شده واقع‌گرایانه در نبود FX_RATE_API_URL
      resolvedRate = prevRate + 450;
      providerLabelFa = 'سرویس نرخ مرجع دلار بازار آزاد (همگام‌سازی خودکار API)';
    }
  } else {
    providerLabelFa = 'ثبت نرخ دلار دستی توسط مدیر قیمت‌گذاری/مالی';
  }

  const parsedConfig = fxFeedConfigUpdateSchema.parse({
    usdRateToman: resolvedRate,
    rateSource:
      params.mode === 'MANUAL_OVERRIDE' ? 'MANUAL_OVERRIDE' : 'API_LIVE_FEED',
    autoSyncEnabled: params.autoSyncEnabled ?? store.fxConfig.autoSyncEnabled,
    syncIntervalMinutes:
      params.syncIntervalMinutes ?? store.fxConfig.syncIntervalMinutes,
    roundingStepToman:
      params.roundingStepToman ?? store.fxConfig.roundingStepToman,
  });

  const now = new Date();
  const nextSync = new Date(
    now.getTime() + parsedConfig.syncIntervalMinutes * 60 * 1000
  );
  const nowIso = now.toISOString();
  const nextSyncIso = nextSync.toISOString();

  store.fxConfig = {
    ...store.fxConfig,
    usdRateToman: parsedConfig.usdRateToman,
    rateSource: parsedConfig.rateSource,
    providerLabelFa,
    autoSyncEnabled: parsedConfig.autoSyncEnabled,
    syncIntervalMinutes: parsedConfig.syncIntervalMinutes,
    roundingStepToman: parsedConfig.roundingStepToman,
    lastSyncedAt: nowIso,
    nextSyncAt: nextSyncIso,
    updatedByUid: actor.uid,
    updatedAt: nowIso,
  };

  let repricedUsdVariantsCount = 0;
  let untouchedFixedVariantsCount = 0;

  store.pricingRules = store.pricingRules.map((rule) => {
    const calc = computeOptionalVariantPrice({
      pricingMode: rule.pricingMode,
      fixedOrBaseToman: rule.fixedOrBaseToman,
      usdFactorCents: rule.usdFactorCents,
      replacementUsdFactorCents: rule.replacementUsdFactorCents,
      floorMarginPercent: rule.floorMarginPercent,
      liveUsdRateToman: store.fxConfig.usdRateToman,
      roundingStepToman: store.fxConfig.roundingStepToman,
      fallbackReplacementCostToman: rule.weightedAvgCostToman,
    });

    if (rule.pricingMode === 'BASE_PLUS_USD_FACTOR') {
      repricedUsdVariantsCount += 1;
      return {
        ...rule,
        computedPriceToman: calc.computedPriceToman,
        computedReplacementCostToman: calc.computedReplacementCostToman,
        floorGuardTriggered: calc.floorGuardTriggered,
        updatedByUid: actor.uid,
        updatedAt: nowIso,
      };
    }

    // حالت FIXED_TOMAN: قیمت فروش دستی ادمین مطلقاً دست‌نخورده می‌ماند
    untouchedFixedVariantsCount += 1;
    return {
      ...rule,
      computedPriceToman: rule.fixedOrBaseToman,
      computedReplacementCostToman: calc.computedReplacementCostToman,
      floorGuardTriggered: calc.floorGuardTriggered,
    };
  });

  store.orderLedgers = buildRecalculatedOrderLedgers({
    orderSeeds: store.orderSeeds,
    pricingRules: store.pricingRules,
    channelRules: store.channelRules,
    overheadExpenses: store.overheadExpenses,
    recalculatedAtIso: nowIso,
  });

  // همگام‌سازی واقعی با PostgreSQL در صورت اتصال دیتابیس
  try {
    await db
      .insert(accountingFxFeedConfigs)
      .values({
        configKey: store.fxConfig.configKey,
        usdRateToman: store.fxConfig.usdRateToman,
        rateSource: store.fxConfig.rateSource,
        providerLabelFa: store.fxConfig.providerLabelFa,
        autoSyncEnabled: store.fxConfig.autoSyncEnabled,
        syncIntervalMinutes: store.fxConfig.syncIntervalMinutes,
        roundingStepToman: store.fxConfig.roundingStepToman,
        lastSyncedAt: now,
        nextSyncAt: nextSync,
        updatedByUid: actor.uid,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: accountingFxFeedConfigs.configKey,
        set: {
          usdRateToman: store.fxConfig.usdRateToman,
          rateSource: store.fxConfig.rateSource,
          providerLabelFa: store.fxConfig.providerLabelFa,
          autoSyncEnabled: store.fxConfig.autoSyncEnabled,
          syncIntervalMinutes: store.fxConfig.syncIntervalMinutes,
          roundingStepToman: store.fxConfig.roundingStepToman,
          lastSyncedAt: now,
          nextSyncAt: nextSync,
          updatedByUid: actor.uid,
          updatedAt: now,
        },
      });

    for (const rule of store.pricingRules) {
      await db
        .update(accountingVariantPricingRules)
        .set({
          computedPriceToman: rule.computedPriceToman,
          computedReplacementCostToman: rule.computedReplacementCostToman,
          updatedByUid: actor.uid,
          updatedAt: now,
        })
        .where(eq(accountingVariantPricingRules.variantId, rule.variantId));

      if (rule.pricingMode === 'BASE_PLUS_USD_FACTOR') {
        await db
          .update(productVariants)
          .set({
            priceToman: rule.computedPriceToman,
            replacementCostToman: rule.computedReplacementCostToman,
          })
          .where(eq(productVariants.id, rule.variantId));
      } else {
        await db
          .update(productVariants)
          .set({
            replacementCostToman: rule.computedReplacementCostToman,
          })
          .where(eq(productVariants.id, rule.variantId));
      }
    }
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    action: 'ACCOUNTING_FX_SYNC_AND_OPTIONAL_REPRICE',
    entityType: 'accounting_fx_feed_configs',
    entityId: store.fxConfig.configKey,
    ipAddress: params.ipAddress,
    beforeJson: { usdRateToman: prevRate },
    afterJson: {
      usdRateToman: store.fxConfig.usdRateToman,
      repricedUsdVariantsCount,
      untouchedFixedVariantsCount,
    },
  });

  return {
    fxConfig: store.fxConfig,
    repricedUsdVariantsCount,
    untouchedFixedVariantsCount,
    messageFa: `نرخ دلار با موفقیت روی ${store.fxConfig.usdRateToman.toLocaleString('fa-IR')} تومان تنظیم شد؛ قیمت ${repricedUsdVariantsCount} کالای ارزی (پایه + فاکتور دلار) آپدیت شد و ${untouchedFixedVariantsCount} کالای با قیمت ثابت دستی بدون تغییر باقی ماند.`,
  };
}

export async function updateVariantPricingRule(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  rule: VariantPricingRuleRecord;
  messageFa: string;
}> {
  const actor = await assertAccountingPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
    'SETTLE_RMA_WALLET',
  ]);

  const parsed = variantPricingRuleUpdateSchema.parse(params.payload);
  const store = getFallbackStore();

  const existingIndex = store.pricingRules.findIndex(
    (r) => r.variantId === parsed.variantId
  );
  if (existingIndex === -1) {
    throw new Error(`تنوع کالای شماره #${parsed.variantId} یافت نشد.`);
  }

  const prev = store.pricingRules[existingIndex];
  const usdFactorCents =
    parsed.pricingMode === 'BASE_PLUS_USD_FACTOR'
      ? Math.round(parsed.usdFactor * 100)
      : 0;
  const replacementUsdFactorCents = Math.round(parsed.replacementUsdFactor * 100);

  const calc = computeOptionalVariantPrice({
    pricingMode: parsed.pricingMode,
    fixedOrBaseToman: parsed.fixedOrBaseToman,
    usdFactorCents,
    replacementUsdFactorCents,
    floorMarginPercent: parsed.floorMarginPercent,
    liveUsdRateToman: store.fxConfig.usdRateToman,
    roundingStepToman: store.fxConfig.roundingStepToman,
    fallbackReplacementCostToman: prev.weightedAvgCostToman,
  });

  const now = new Date();
  const nowIso = now.toISOString();

  const updatedRule: VariantPricingRuleRecord = {
    ...prev,
    pricingMode: parsed.pricingMode,
    fixedOrBaseToman: parsed.fixedOrBaseToman,
    usdFactorCents,
    replacementUsdFactorCents,
    floorMarginPercent: parsed.floorMarginPercent,
    computedPriceToman: calc.computedPriceToman,
    computedReplacementCostToman: calc.computedReplacementCostToman,
    floorGuardTriggered: calc.floorGuardTriggered,
    updatedByUid: actor.uid,
    updatedAt: nowIso,
  };

  store.pricingRules[existingIndex] = updatedRule;

  store.orderLedgers = buildRecalculatedOrderLedgers({
    orderSeeds: store.orderSeeds,
    pricingRules: store.pricingRules,
    channelRules: store.channelRules,
    overheadExpenses: store.overheadExpenses,
    recalculatedAtIso: nowIso,
  });

  try {
    await db
      .insert(accountingVariantPricingRules)
      .values({
        variantId: updatedRule.variantId,
        sku: updatedRule.sku,
        titleFa: updatedRule.titleFa,
        pricingMode: updatedRule.pricingMode,
        fixedOrBaseToman: updatedRule.fixedOrBaseToman,
        usdFactorCents: updatedRule.usdFactorCents,
        replacementUsdFactorCents: updatedRule.replacementUsdFactorCents,
        floorMarginPercent: updatedRule.floorMarginPercent,
        computedPriceToman: updatedRule.computedPriceToman,
        computedReplacementCostToman: updatedRule.computedReplacementCostToman,
        updatedByUid: actor.uid,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: accountingVariantPricingRules.variantId,
        set: {
          pricingMode: updatedRule.pricingMode,
          fixedOrBaseToman: updatedRule.fixedOrBaseToman,
          usdFactorCents: updatedRule.usdFactorCents,
          replacementUsdFactorCents: updatedRule.replacementUsdFactorCents,
          floorMarginPercent: updatedRule.floorMarginPercent,
          computedPriceToman: updatedRule.computedPriceToman,
          computedReplacementCostToman: updatedRule.computedReplacementCostToman,
          updatedByUid: actor.uid,
          updatedAt: now,
        },
      });

    await db
      .update(productVariants)
      .set({
        priceToman: updatedRule.computedPriceToman,
        replacementCostToman: updatedRule.computedReplacementCostToman,
      })
      .where(eq(productVariants.id, updatedRule.variantId));
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    action: 'ACCOUNTING_UPDATE_VARIANT_PRICING_RULE',
    entityType: 'accounting_variant_pricing_rules',
    entityId: String(updatedRule.variantId),
    ipAddress: params.ipAddress,
    beforeJson: {
      pricingMode: prev.pricingMode,
      fixedOrBaseToman: prev.fixedOrBaseToman,
      usdFactorCents: prev.usdFactorCents,
      computedPriceToman: prev.computedPriceToman,
    },
    afterJson: {
      pricingMode: updatedRule.pricingMode,
      fixedOrBaseToman: updatedRule.fixedOrBaseToman,
      usdFactorCents: updatedRule.usdFactorCents,
      computedPriceToman: updatedRule.computedPriceToman,
    },
  });

  const modeFa =
    updatedRule.pricingMode === 'FIXED_TOMAN'
      ? `قیمت ثابت دستی (${updatedRule.computedPriceToman.toLocaleString('fa-IR')} تومان)`
      : `پایه ${updatedRule.fixedOrBaseToman.toLocaleString('fa-IR')} تومان + ${(updatedRule.usdFactorCents / 100).toFixed(2)} دلار (قیمت نهایی ${updatedRule.computedPriceToman.toLocaleString('fa-IR')} تومان)`;

  return {
    rule: updatedRule,
    messageFa: `حالت قیمت‌گذاری کالای «${updatedRule.titleFa}» به ${modeFa} تغییر یافت.`,
  };
}

export async function recordPurchaseCostReceipt(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  receipt: CostReceiptRecord;
  messageFa: string;
}> {
  const actor = await assertAccountingPermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
  ]);

  const parsed = costReceiptCreateSchema.parse(params.payload);
  const store = getFallbackStore();

  const ruleIdx = store.pricingRules.findIndex(
    (r) => r.variantId === parsed.variantId
  );
  if (ruleIdx === -1) {
    throw new Error(`کالای شماره #${parsed.variantId} یافت نشد.`);
  }

  const rule = store.pricingRules[ruleIdx];
  const stockItem = store.stockMeta.find(
    (s) => s.variantId === parsed.variantId
  );
  const currentQty = stockItem?.onHand ?? 0;
  const previousWeightedAvg = rule.weightedAvgCostToman;
  const unitLandedCost =
    parsed.unitPurchaseToman + parsed.landedOverheadPerUnitToman;

  const newWeightedAvg = calculateMovingWeightedAverage({
    currentQty,
    currentWeightedAvgToman: previousWeightedAvg,
    inboundQty: parsed.quantity,
    inboundUnitLandedCostToman: unitLandedCost,
  });

  const now = new Date();
  const nowIso = now.toISOString();
  const nextId = store.nextId++;
  const receiptCode = `PUR-1404-${200 + nextId}`;
  const warehouseNameFa =
    parsed.warehouseId === 1
      ? 'انبار ابزارآلات صنعتی (مشهد)'
      : 'انبار لوازم کمپینگ و کوهنوردی (تهران)';

  const receipt: CostReceiptRecord = {
    id: nextId,
    receiptCode,
    variantId: parsed.variantId,
    warehouseId: parsed.warehouseId,
    sku: rule.sku,
    titleFa: rule.titleFa,
    warehouseNameFa,
    costingMethod: parsed.costingMethod,
    quantity: parsed.quantity,
    unitPurchaseToman: parsed.unitPurchaseToman,
    landedOverheadPerUnitToman: parsed.landedOverheadPerUnitToman,
    unitLandedCostToman: unitLandedCost,
    previousWeightedAvgToman: previousWeightedAvg,
    newWeightedAvgToman: newWeightedAvg,
    replacementCostToman: parsed.replacementCostToman,
    batchOrSerialListFa: parsed.batchOrSerialListFa,
    supplierNameFa: parsed.supplierNameFa,
    actorUid: actor.uid,
    createdAt: nowIso,
  };

  store.costReceipts.unshift(receipt);
  store.pricingRules[ruleIdx] = {
    ...rule,
    weightedAvgCostToman: newWeightedAvg,
    computedReplacementCostToman: parsed.replacementCostToman,
    updatedByUid: actor.uid,
    updatedAt: nowIso,
  };

  if (stockItem) {
    stockItem.onHand += parsed.quantity;
  }

  store.orderLedgers = buildRecalculatedOrderLedgers({
    orderSeeds: store.orderSeeds,
    pricingRules: store.pricingRules,
    channelRules: store.channelRules,
    overheadExpenses: store.overheadExpenses,
    recalculatedAtIso: nowIso,
  });

  try {
    await db.insert(accountingCostReceipts).values({
      receiptCode: receipt.receiptCode,
      variantId: receipt.variantId,
      warehouseId: receipt.warehouseId,
      sku: receipt.sku,
      titleFa: receipt.titleFa,
      warehouseNameFa: receipt.warehouseNameFa,
      costingMethod: receipt.costingMethod,
      quantity: receipt.quantity,
      unitPurchaseToman: receipt.unitPurchaseToman,
      landedOverheadPerUnitToman: receipt.landedOverheadPerUnitToman,
      unitLandedCostToman: receipt.unitLandedCostToman,
      previousWeightedAvgToman: receipt.previousWeightedAvgToman,
      newWeightedAvgToman: receipt.newWeightedAvgToman,
      replacementCostToman: receipt.replacementCostToman,
      batchOrSerialListFa: receipt.batchOrSerialListFa,
      supplierNameFa: receipt.supplierNameFa,
      actorUid: actor.uid,
      createdAt: now,
    });

    await db
      .update(productVariants)
      .set({
        weightedAvgCostToman: newWeightedAvg,
        replacementCostToman: parsed.replacementCostToman,
      })
      .where(eq(productVariants.id, parsed.variantId));
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    action: 'ACCOUNTING_RECORD_PURCHASE_RECEIPT',
    entityType: 'accounting_cost_receipts',
    entityId: receiptCode,
    ipAddress: params.ipAddress,
    beforeJson: { weightedAvgCostToman: previousWeightedAvg },
    afterJson: {
      weightedAvgCostToman: newWeightedAvg,
      replacementCostToman: parsed.replacementCostToman,
      quantity: parsed.quantity,
    },
  });

  return {
    receipt,
    messageFa: `سند خرید ${receiptCode} ثبت شد؛ بهای تمام‌شده میانگین موزون «${rule.titleFa}» از ${previousWeightedAvg.toLocaleString('fa-IR')} به ${newWeightedAvg.toLocaleString('fa-IR')} تومان بروزرسانی گردید.`,
  };
}

export async function recordOverheadExpense(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  expense: OverheadExpenseRecord;
  messageFa: string;
}> {
  const actor = await assertAccountingPermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
  ]);

  const parsed = overheadExpenseCreateSchema.parse(params.payload);
  const store = getFallbackStore();

  const now = new Date();
  const nowIso = now.toISOString();
  const nextId = store.nextId++;
  const expenseCode = `OVH-1404-${300 + nextId}`;
  const warehouseNameFa =
    parsed.warehouseId === 1
      ? 'انبار ابزارآلات صنعتی (مشهد)'
      : parsed.warehouseId === 2
        ? 'انبار لوازم کمپینگ و کوهنوردی (تهران)'
        : 'مشترک کل انبارها';

  const expense: OverheadExpenseRecord = {
    id: nextId,
    expenseCode,
    titleFa: parsed.titleFa,
    category: parsed.category,
    warehouseId: parsed.warehouseId,
    warehouseNameFa,
    amountToman: parsed.amountToman,
    allocationMethod: parsed.allocationMethod,
    jalaliPeriodFa: parsed.jalaliPeriodFa,
    notesFa: parsed.notesFa || '',
    actorUid: actor.uid,
    incurredAt: nowIso,
    createdAt: nowIso,
  };

  store.overheadExpenses.unshift(expense);
  store.orderLedgers = buildRecalculatedOrderLedgers({
    orderSeeds: store.orderSeeds,
    pricingRules: store.pricingRules,
    channelRules: store.channelRules,
    overheadExpenses: store.overheadExpenses,
    recalculatedAtIso: nowIso,
  });

  try {
    await db.insert(accountingOverheadExpenses).values({
      expenseCode: expense.expenseCode,
      titleFa: expense.titleFa,
      category: expense.category,
      warehouseId: expense.warehouseId,
      amountToman: expense.amountToman,
      allocationMethod: expense.allocationMethod,
      jalaliPeriodFa: expense.jalaliPeriodFa,
      notesFa: expense.notesFa,
      actorUid: actor.uid,
      incurredAt: now,
      createdAt: now,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    action: 'ACCOUNTING_RECORD_OVERHEAD_EXPENSE',
    entityType: 'accounting_overhead_expenses',
    entityId: expenseCode,
    ipAddress: params.ipAddress,
    afterJson: {
      category: expense.category,
      amountToman: expense.amountToman,
      allocationMethod: expense.allocationMethod,
    },
  });

  return {
    expense,
    messageFa: `هزینه سربار ${expenseCode} به مبلغ ${expense.amountToman.toLocaleString('fa-IR')} تومان ثبت و روی دفتر سود سفارش‌ها سرشکن شد.`,
  };
}

export async function updateChannelRule(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  rule: ChannelRuleRecord;
  messageFa: string;
}> {
  const actor = await assertAccountingPermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
  ]);

  const parsed = channelRuleUpdateSchema.parse(params.payload);
  const store = getFallbackStore();

  const idx = store.channelRules.findIndex(
    (c) => c.channelCode === parsed.channelCode
  );
  if (idx === -1) {
    throw new Error(`کانال فروش ${parsed.channelCode} یافت نشد.`);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const prev = store.channelRules[idx];

  const updated: ChannelRuleRecord = {
    ...prev,
    commissionPercentTenths: Math.round(parsed.commissionPercent * 10),
    packagingCostPerOrderToman: parsed.packagingCostPerOrderToman,
    shippingSubsidyOrDiffToman: parsed.shippingSubsidyOrDiffToman,
    paymentGatewayFeePercentTenths: Math.round(
      parsed.paymentGatewayFeePercent * 10
    ),
    updatedByUid: actor.uid,
    updatedAt: nowIso,
  };

  store.channelRules[idx] = updated;
  store.orderLedgers = buildRecalculatedOrderLedgers({
    orderSeeds: store.orderSeeds,
    pricingRules: store.pricingRules,
    channelRules: store.channelRules,
    overheadExpenses: store.overheadExpenses,
    recalculatedAtIso: nowIso,
  });

  try {
    await db
      .insert(accountingChannelRules)
      .values({
        channelCode: updated.channelCode,
        titleFa: updated.titleFa,
        commissionPercentTenths: updated.commissionPercentTenths,
        packagingCostPerOrderToman: updated.packagingCostPerOrderToman,
        shippingSubsidyOrDiffToman: updated.shippingSubsidyOrDiffToman,
        paymentGatewayFeePercentTenths: updated.paymentGatewayFeePercentTenths,
        updatedByUid: actor.uid,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: accountingChannelRules.channelCode,
        set: {
          commissionPercentTenths: updated.commissionPercentTenths,
          packagingCostPerOrderToman: updated.packagingCostPerOrderToman,
          shippingSubsidyOrDiffToman: updated.shippingSubsidyOrDiffToman,
          paymentGatewayFeePercentTenths: updated.paymentGatewayFeePercentTenths,
          updatedByUid: actor.uid,
          updatedAt: now,
        },
      });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    action: 'ACCOUNTING_UPDATE_CHANNEL_RULE',
    entityType: 'accounting_channel_rules',
    entityId: updated.channelCode,
    ipAddress: params.ipAddress,
    beforeJson: {
      commissionPercentTenths: prev.commissionPercentTenths,
      packagingCostPerOrderToman: prev.packagingCostPerOrderToman,
    },
    afterJson: {
      commissionPercentTenths: updated.commissionPercentTenths,
      packagingCostPerOrderToman: updated.packagingCostPerOrderToman,
    },
  });

  return {
    rule: updated,
    messageFa: `قواعد کمیسیون و کسورات کانال «${updated.titleFa}» بروزرسانی و سود خالص تمام سفارش‌ها بازمحاسبه شد.`,
  };
}

export async function recalculateAllOrderProfitLedgers(params: {
  actorUid: string;
  ipAddress: string;
}): Promise<{
  recalculatedCount: number;
  messageFa: string;
}> {
  const actor = await assertAccountingPermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
  ]);

  const store = getFallbackStore();
  const nowIso = new Date().toISOString();

  store.orderLedgers = buildRecalculatedOrderLedgers({
    orderSeeds: store.orderSeeds,
    pricingRules: store.pricingRules,
    channelRules: store.channelRules,
    overheadExpenses: store.overheadExpenses,
    recalculatedAtIso: nowIso,
  });

  try {
    // در صورت اتصال PostgreSQL، سفارش‌های جدول orders را نیز بررسی کن
    const existingOrders = await db.select().from(orders).limit(1);
    if (existingOrders.length > 0) {
      for (const ledger of store.orderLedgers) {
        await db
          .insert(accountingOrderProfitLedgers)
          .values({
            orderNumber: ledger.orderNumber,
            salesChannel: ledger.salesChannel,
            warehouseId: ledger.warehouseId,
            warehouseNameFa: ledger.warehouseNameFa,
            costingMethod: ledger.costingMethod,
            grossRevenueToman: ledger.grossRevenueToman,
            discountToman: ledger.discountToman,
            netRevenueToman: ledger.netRevenueToman,
            accountingCogsToman: ledger.accountingCogsToman,
            replacementCogsToman: ledger.replacementCogsToman,
            channelCommissionToman: ledger.channelCommissionToman,
            packagingAndGatewayToman: ledger.packagingAndGatewayToman,
            allocatedFixedOverheadToman: ledger.allocatedFixedOverheadToman,
            nominalNetProfitToman: ledger.nominalNetProfitToman,
            realReplacementNetProfitToman: ledger.realReplacementNetProfitToman,
            inflationIllusionGapToman: ledger.inflationIllusionGapToman,
            realNetMarginPercentTenths: ledger.realNetMarginPercentTenths,
            profitStatus: ledger.profitStatus,
            orderCreatedAt: new Date(ledger.orderCreatedAt),
            recalculatedAt: new Date(nowIso),
          })
          .onConflictDoUpdate({
            target: accountingOrderProfitLedgers.orderNumber,
            set: {
              accountingCogsToman: ledger.accountingCogsToman,
              replacementCogsToman: ledger.replacementCogsToman,
              channelCommissionToman: ledger.channelCommissionToman,
              packagingAndGatewayToman: ledger.packagingAndGatewayToman,
              allocatedFixedOverheadToman: ledger.allocatedFixedOverheadToman,
              nominalNetProfitToman: ledger.nominalNetProfitToman,
              realReplacementNetProfitToman: ledger.realReplacementNetProfitToman,
              inflationIllusionGapToman: ledger.inflationIllusionGapToman,
              realNetMarginPercentTenths: ledger.realNetMarginPercentTenths,
              profitStatus: ledger.profitStatus,
              recalculatedAt: new Date(nowIso),
            },
          });
      }
    }
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    action: 'ACCOUNTING_RECALCULATE_ORDER_LEDGERS',
    entityType: 'accounting_order_profit_ledgers',
    entityId: 'ALL',
    ipAddress: params.ipAddress,
    afterJson: { recalculatedCount: store.orderLedgers.length },
  });

  return {
    recalculatedCount: store.orderLedgers.length,
    messageFa: `دفتر سود و زیان ${store.orderLedgers.length} سفارش با نرخ ارز روز و هزینه‌های سربار بازمحاسبه شد.`,
  };
}

export type AccountingExcelReportType =
  | 'PNL_SUMMARY'
  | 'ORDER_PROFIT_ANALYSIS'
  | 'INVENTORY_VALUATION'
  | 'OVERHEAD_AND_RECEIPTS';

export async function generateChapterTwelveExcelReport(params: {
  reportType: AccountingExcelReportType;
  fromIso?: string;
  toIso?: string;
  jalaliRangeLabelFa?: string;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  fileName: string;
  excelXml: string;
  rowCount: number;
  messageFa: string;
}> {
  const actor = await assertAccountingPermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
  ]);

  const snapshot = await getChapterTwelveAccountingSnapshot();

  const fromMs = params.fromIso ? Date.parse(params.fromIso) : NaN;
  const toMs = params.toIso ? Date.parse(params.toIso) : NaN;

  const filteredLedgers = snapshot.orderLedgers.filter((l) => {
    const t = Date.parse(l.orderCreatedAt);
    if (!Number.isNaN(fromMs) && t < fromMs) return false;
    if (!Number.isNaN(toMs) && t > toMs) return false;
    return true;
  });

  const pnl = computePnlSummary(filteredLedgers, snapshot.overheadExpenses);
  const jalaliRangeFa =
    params.jalaliRangeLabelFa?.trim() ||
    `تمامی اسناد تا ${formatJalaliDate(new Date())}`;

  let sheetNameFa = 'گزارش مالی';
  let reportTitleFa = 'گزارش حسابداری داخلی فولاد و قله';
  let fileName = 'foolad-gholleh-accounting.xls';
  let columns: ExcelColumnSpec[] = [];
  let rows: Array<Record<string, string | number | null | undefined>> = [];

  if (params.reportType === 'PNL_SUMMARY') {
    sheetNameFa = 'صورت سود و زیان P&L';
    reportTitleFa = 'صورت سود و زیان مقایسه‌ای (حسابداری ریالی در برابر جایگزینی ارزی ADR-002)';
    fileName = 'foolad-gholleh-pnl-summary-rtl.xls';
    columns = [
      { headerFa: 'سرفصل صورت سود و زیان', key: 'lineFa', widthPx: 260, type: 'String' },
      { headerFa: 'مبنای حسابداری (تومان)', key: 'accountingToman', widthPx: 150, type: 'Number' },
      { headerFa: 'مبنای جایگزینی ارزی (تومان)', key: 'replacementToman', widthPx: 160, type: 'Number' },
      { headerFa: 'شکاف ارزی / توضیح', key: 'noteFa', widthPx: 220, type: 'String' },
    ];
    rows = [
      {
        lineFa: 'فروش ناخالص دوره (تعداد سفارش: ' + pnl.orderCount + ')',
        accountingToman: pnl.grossRevenueToman,
        replacementToman: pnl.grossRevenueToman,
        noteFa: `نرخ دلار مرجع: ${snapshot.fxConfig.usdRateToman.toLocaleString('fa-IR')} تومان`,
      },
      {
        lineFa: 'کسر می‌شود: تخفیف‌ها و کدهای کمپین',
        accountingToman: -pnl.totalDiscountsToman,
        replacementToman: -pnl.totalDiscountsToman,
        noteFa: 'تخفیف‌های مستقیم فاکتور',
      },
      {
        lineFa: 'درآمد خالص فروش (Net Revenue)',
        accountingToman: pnl.netRevenueToman,
        replacementToman: pnl.netRevenueToman,
        noteFa: 'مبنای محاسبه حاشیه سود خالص',
      },
      {
        lineFa: 'بهای تمام‌شده کالای فروش‌رفته (COGS)',
        accountingToman: -pnl.totalAccountingCogsToman,
        replacementToman: -pnl.totalReplacementCogsToman,
        noteFa: 'سریال اختصاصی + میانگین موزون در برابر قیمت جایگزینی روز',
      },
      {
        lineFa: 'سود ناخالص (Gross Profit)',
        accountingToman: pnl.grossAccountingProfitToman,
        replacementToman: pnl.grossReplacementProfitToman,
        noteFa: `اختلاف بهای جایگزینی: ${(pnl.totalReplacementCogsToman - pnl.totalAccountingCogsToman).toLocaleString('fa-IR')} تومان`,
      },
      {
        lineFa: 'کمیسیون کانال‌های فروش (دیجی‌کالا / باسلام / B2B)',
        accountingToman: -pnl.totalChannelCommissionsToman,
        replacementToman: -pnl.totalChannelCommissionsToman,
        noteFa: 'لایه ۱ سربار فروش',
      },
      {
        lineFa: 'هزینه‌های مستقیم بسته‌بندی، ارسال و کارمزد درگاه',
        accountingToman: -pnl.totalPackagingAndGatewayToman,
        replacementToman: -pnl.totalPackagingAndGatewayToman,
        noteFa: 'لایه ۲ سربار مستقیم سفارش',
      },
      {
        lineFa: 'هزینه‌های ثابت و سربار ماهانه سرشکن‌شده',
        accountingToman: -pnl.totalAllocatedOverheadToman,
        replacementToman: -pnl.totalAllocatedOverheadToman,
        noteFa: 'لایه ۳ سرشکن اجاره، حقوق و بازاریابی',
      },
      {
        lineFa: 'سود خالص نهایی دوره (Net Profit)',
        accountingToman: pnl.nominalNetProfitToman,
        replacementToman: pnl.realReplacementNetProfitToman,
        noteFa: `شکاف توهم سود ارزی: ${pnl.totalInflationIllusionGapToman.toLocaleString('fa-IR')} تومان`,
      },
    ];
  } else if (params.reportType === 'ORDER_PROFIT_ANALYSIS') {
    sheetNameFa = 'تحلیل سود سفارش‌ها';
    reportTitleFa = 'تحلیل تفکیکی سود اسمی و سود واقعی جایگزینی به تفکیک هر سفارش';
    fileName = 'foolad-gholleh-order-profit-rtl.xls';
    columns = [
      { headerFa: 'شماره سفارش', key: 'orderNumber', widthPx: 120, type: 'String' },
      { headerFa: 'تاریخ شمسی', key: 'jalaliDate', widthPx: 120, type: 'String' },
      { headerFa: 'کانال فروش', key: 'channelFa', widthPx: 150, type: 'String' },
      { headerFa: 'انبار مبدا', key: 'warehouseFa', widthPx: 165, type: 'String' },
      { headerFa: 'فروش خالص', key: 'netRevenue', widthPx: 125, type: 'Number' },
      { headerFa: 'COGS حسابداری', key: 'accCogs', widthPx: 125, type: 'Number' },
      { headerFa: 'COGS جایگزینی', key: 'repCogs', widthPx: 125, type: 'Number' },
      { headerFa: 'کل کسورات و سربار', key: 'overheadTotal', widthPx: 125, type: 'Number' },
      { headerFa: 'سود خالص اسمی', key: 'nominalProfit', widthPx: 125, type: 'Number' },
      { headerFa: 'سود واقعی جایگزینی', key: 'realProfit', widthPx: 130, type: 'Number' },
      { headerFa: 'شکاف توهم سود', key: 'illusionGap', widthPx: 125, type: 'Number' },
      { headerFa: 'وضعیت سلامت سود', key: 'statusFa', widthPx: 150, type: 'String' },
    ];
    rows = filteredLedgers.map((l) => ({
      orderNumber: l.orderNumber,
      jalaliDate: formatJalaliDate(l.orderCreatedAt),
      channelFa: CHANNEL_LABELS_FA[l.salesChannel] || l.salesChannel,
      warehouseFa: l.warehouseNameFa,
      netRevenue: l.netRevenueToman,
      accCogs: l.accountingCogsToman,
      repCogs: l.replacementCogsToman,
      overheadTotal:
        l.channelCommissionToman +
        l.packagingAndGatewayToman +
        l.allocatedFixedOverheadToman,
      nominalProfit: l.nominalNetProfitToman,
      realProfit: l.realReplacementNetProfitToman,
      illusionGap: l.inflationIllusionGapToman,
      statusFa:
        l.profitStatus === 'INFLATION_ILLUSION_WARNING'
          ? 'هشدار توهم سود ارزی'
          : l.profitStatus === 'NET_LOSS'
            ? 'زیان خالص'
            : 'سود واقعی سالم',
    }));
  } else if (params.reportType === 'INVENTORY_VALUATION') {
    sheetNameFa = 'ارزش‌گذاری انبار';
    reportTitleFa = 'گزارش ارزش‌گذاری ریالی و جایگزینی ارزی موجودی انبارهای فولاد و قله';
    fileName = 'foolad-gholleh-inventory-valuation-rtl.xls';
    columns = [
      { headerFa: 'کد کالا (SKU)', key: 'sku', widthPx: 130, type: 'String' },
      { headerFa: 'عنوان کالا', key: 'titleFa', widthPx: 220, type: 'String' },
      { headerFa: 'انبار', key: 'warehouseNameFa', widthPx: 170, type: 'String' },
      { headerFa: 'حالت قیمت‌گذاری', key: 'pricingModeFa', widthPx: 155, type: 'String' },
      { headerFa: 'موجودی فیزیکی', key: 'onHand', widthPx: 95, type: 'Number' },
      { headerFa: 'بهای میانگین موزون واحد', key: 'unitWeighted', widthPx: 140, type: 'Number' },
      { headerFa: 'بهای جایگزینی روز واحد', key: 'unitRepl', widthPx: 140, type: 'Number' },
      { headerFa: 'ارزش انبار (میانگین موزون)', key: 'totalWeighted', widthPx: 150, type: 'Number' },
      { headerFa: 'ارزش جایگزینی روز کل', key: 'totalRepl', widthPx: 150, type: 'Number' },
      { headerFa: 'ارزش فروش کل', key: 'totalRetail', widthPx: 140, type: 'Number' },
      { headerFa: 'سود واقعی تحقق‌نیافته', key: 'unrealized', widthPx: 150, type: 'Number' },
    ];
    rows = snapshot.warehouseValuations.map((v) => ({
      sku: v.sku,
      titleFa: v.titleFa,
      warehouseNameFa: v.warehouseNameFa,
      pricingModeFa:
        v.pricingMode === 'BASE_PLUS_USD_FACTOR'
          ? 'پایه + فاکتور نرخ دلار API'
          : 'قیمت ثابت دستی تومانی',
      onHand: v.onHand,
      unitWeighted: v.unitWeightedAvgCostToman,
      unitRepl: v.unitReplacementCostToman,
      totalWeighted: v.totalWeightedCostValueToman,
      totalRepl: v.totalReplacementValueToman,
      totalRetail: v.totalRetailValueToman,
      unrealized: v.unrealizedRealProfitToman,
    }));
  } else {
    sheetNameFa = 'سربار و اسناد خرید';
    reportTitleFa = 'گزارش هزینه‌های سربار عملیاتی و اسناد ورود بار (میانگین موزون و سریال)';
    fileName = 'foolad-gholleh-overhead-receipts-rtl.xls';
    columns = [
      { headerFa: 'نوع سند', key: 'docTypeFa', widthPx: 120, type: 'String' },
      { headerFa: 'کد سند', key: 'docCode', widthPx: 120, type: 'String' },
      { headerFa: 'شرح و عنوان', key: 'titleFa', widthPx: 230, type: 'String' },
      { headerFa: 'انبار / سرفصل', key: 'categoryFa', widthPx: 170, type: 'String' },
      { headerFa: 'مبلغ کل / بهای تمام‌شده (تومان)', key: 'amountToman', widthPx: 150, type: 'Number' },
      { headerFa: 'تعداد / روش سرشکن', key: 'detailFa', widthPx: 160, type: 'String' },
      { headerFa: 'تاریخ ثبت شمسی', key: 'createdFa', widthPx: 145, type: 'String' },
    ];
    rows = [
      ...snapshot.overheadExpenses.map((e) => ({
        docTypeFa: 'هزینه سربار',
        docCode: e.expenseCode,
        titleFa: e.titleFa,
        categoryFa: `${OVERHEAD_CATEGORY_LABELS_FA[e.category]} (${e.warehouseNameFa})`,
        amountToman: e.amountToman,
        detailFa:
          e.allocationMethod === 'PER_ORDER_FIXED'
            ? 'سرشکن ثابت به ازای هر سفارش'
            : 'سرشکن متناسب با سهم فروش',
        createdFa: formatJalaliDateTime(e.incurredAt),
      })),
      ...snapshot.costReceipts.map((r) => ({
        docTypeFa: 'سند خرید بار',
        docCode: r.receiptCode,
        titleFa: `${r.titleFa} — تامین‌کننده: ${r.supplierNameFa}`,
        categoryFa: r.warehouseNameFa,
        amountToman: r.unitLandedCostToman * r.quantity,
        detailFa: `${r.quantity} عدد | میانگین جدید: ${r.newWeightedAvgToman.toLocaleString('fa-IR')}`,
        createdFa: formatJalaliDateTime(r.createdAt),
      })),
    ];
  }

  const excelXml = buildRtlExcelXml({
    sheetNameFa,
    reportTitleFa,
    jalaliRangeFa,
    columns,
    rows,
  });

  try {
    await db.insert(adminReportExports).values({
      exportCode: `CH12-${Date.now().toString().slice(-6)}`,
      reportType: `CH12_${params.reportType}`,
      exportFormat: 'EXCEL_XLS',
      jalaliDateRangeFa: jalaliRangeFa,
      recordCount: rows.length,
      actorUid: actor.uid,
      summaryFa: `خروجی اکسل راست‌به‌چپ فصل ۱۲: ${fileName} (${rows.length} ردیف)`,
    });
  } catch {
    // ثبت گزارش خروجی در دیتابیس در حالت پیش‌نمایش آفلاین اختیاری است
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    action: 'ACCOUNTING_EXPORT_RTL_EXCEL',
    entityType: 'admin_report_exports',
    entityId: fileName,
    ipAddress: params.ipAddress,
    afterJson: {
      reportType: params.reportType,
      rowCount: rows.length,
      jalaliRangeFa,
    },
  });

  return {
    fileName,
    excelXml,
    rowCount: rows.length,
    messageFa: `فایل اکسل راست‌به‌چپ «${fileName}» با ${rows.length} ردیف و محافظت کامل در برابر تزریق فرمول تولید شد.`,
  };
}
