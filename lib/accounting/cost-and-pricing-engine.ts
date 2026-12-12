import { z } from 'zod';

export type VariantPricingMode = 'FIXED_TOMAN' | 'BASE_PLUS_USD_FACTOR';
export type CostingMethod = 'SERIAL_SPECIFIC' | 'WEIGHTED_AVERAGE' | 'HYBRID_MIXED';
export type OverheadCategory =
  | 'WAREHOUSE_RENT'
  | 'STAFF_PAYROLL'
  | 'PACKAGING_MATERIALS'
  | 'MARKETING_ADS'
  | 'UTILITIES_OPS';
export type OverheadAllocationMethod =
  | 'REVENUE_SHARE_PRO_RATA'
  | 'PER_ORDER_FIXED';
export type SalesChannelCode =
  | 'WEBSITE'
  | 'DIGIKALA'
  | 'BASALAM'
  | 'B2B_PARTNER';
export type ProfitHealthStatus =
  | 'PROFITABLE_REAL'
  | 'INFLATION_ILLUSION_WARNING'
  | 'NET_LOSS';

export const ALLOWED_SYNC_INTERVALS = [15, 60, 240, 1440] as const;

export const OVERHEAD_CATEGORY_LABELS_FA: Record<OverheadCategory, string> = {
  WAREHOUSE_RENT: 'اجاره و نگهداری انبارها',
  STAFF_PAYROLL: 'حقوق و دستمزد تیم عملیات',
  PACKAGING_MATERIALS: 'کارتن، پلمپ و ملزومات بسته‌بندی',
  MARKETING_ADS: 'تبلیغات، ترب و بازاریابی',
  UTILITIES_OPS: 'زیرساخت سرور، برق و هزینه‌های اداری',
};

export const CHANNEL_LABELS_FA: Record<SalesChannelCode, string> = {
  WEBSITE: 'فروش مستقیم وب‌سایت (فولاد و قله)',
  DIGIKALA: 'مارکت‌پلیس دیجی‌کالا',
  BASALAM: 'بازار اجتماعی باسلام',
  B2B_PARTNER: 'فروش همکاری و پیمانکاری (B2B)',
};

export interface AccountingFxFeedConfigRecord {
  id?: number;
  configKey: string;
  usdRateToman: number;
  rateSource: 'API_LIVE_FEED' | 'MANUAL_OVERRIDE';
  providerLabelFa: string;
  autoSyncEnabled: boolean;
  syncIntervalMinutes: number;
  roundingStepToman: number;
  lastSyncedAt: string;
  nextSyncAt: string;
  updatedByUid: string;
  updatedAt: string;
}

export interface VariantPricingRuleRecord {
  id?: number;
  variantId: number;
  sku: string;
  titleFa: string;
  pricingMode: VariantPricingMode;
  fixedOrBaseToman: number;
  usdFactorCents: number; // e.g., 12550 = $125.50
  replacementUsdFactorCents: number;
  floorMarginPercent: number;
  computedPriceToman: number;
  computedReplacementCostToman: number;
  weightedAvgCostToman: number;
  floorGuardTriggered?: boolean;
  requiresSerial?: boolean;
  updatedByUid: string;
  updatedAt: string;
}

export interface CostReceiptRecord {
  id: number;
  receiptCode: string;
  variantId: number;
  warehouseId: number;
  sku: string;
  titleFa: string;
  warehouseNameFa: string;
  costingMethod: 'SERIAL_SPECIFIC' | 'WEIGHTED_AVERAGE';
  quantity: number;
  unitPurchaseToman: number;
  landedOverheadPerUnitToman: number;
  unitLandedCostToman: number;
  previousWeightedAvgToman: number;
  newWeightedAvgToman: number;
  replacementCostToman: number;
  batchOrSerialListFa: string;
  supplierNameFa: string;
  actorUid: string;
  createdAt: string;
}

export interface OverheadExpenseRecord {
  id: number;
  expenseCode: string;
  titleFa: string;
  category: OverheadCategory;
  warehouseId: number | null;
  warehouseNameFa: string;
  amountToman: number;
  allocationMethod: OverheadAllocationMethod;
  jalaliPeriodFa: string;
  notesFa: string;
  actorUid: string;
  incurredAt: string;
  createdAt: string;
}

export interface ChannelRuleRecord {
  id?: number;
  channelCode: SalesChannelCode;
  titleFa: string;
  commissionPercentTenths: number; // 85 => 8.5%
  packagingCostPerOrderToman: number;
  shippingSubsidyOrDiffToman: number;
  paymentGatewayFeePercentTenths: number; // 10 => 1.0%
  updatedByUid: string;
  updatedAt: string;
}

export interface OrderProfitLedgerRecord {
  id: number;
  orderNumber: string;
  salesChannel: SalesChannelCode;
  warehouseId: number;
  warehouseNameFa: string;
  costingMethod: CostingMethod;
  grossRevenueToman: number;
  discountToman: number;
  netRevenueToman: number;
  accountingCogsToman: number;
  replacementCogsToman: number;
  channelCommissionToman: number;
  packagingAndGatewayToman: number;
  allocatedFixedOverheadToman: number;
  nominalNetProfitToman: number;
  realReplacementNetProfitToman: number;
  inflationIllusionGapToman: number;
  realNetMarginPercentTenths: number;
  profitStatus: ProfitHealthStatus;
  orderCreatedAt: string;
  recalculatedAt: string;
}

export interface WarehouseValuationRow {
  variantId: number;
  sku: string;
  titleFa: string;
  warehouseId: number;
  warehouseNameFa: string;
  pricingMode: VariantPricingMode;
  requiresSerial: boolean;
  onHand: number;
  reserved: number;
  sellable: number;
  unitRetailPriceToman: number;
  unitWeightedAvgCostToman: number;
  unitReplacementCostToman: number;
  totalWeightedCostValueToman: number;
  totalReplacementValueToman: number;
  totalRetailValueToman: number;
  unrealizedRealProfitToman: number;
}

export interface PnlSummaryMetrics {
  orderCount: number;
  grossRevenueToman: number;
  totalDiscountsToman: number;
  netRevenueToman: number;
  totalAccountingCogsToman: number;
  totalReplacementCogsToman: number;
  grossAccountingProfitToman: number;
  grossReplacementProfitToman: number;
  totalChannelCommissionsToman: number;
  totalPackagingAndGatewayToman: number;
  totalAllocatedOverheadToman: number;
  totalRecordedMonthlyOverheadToman: number;
  nominalNetProfitToman: number;
  realReplacementNetProfitToman: number;
  totalInflationIllusionGapToman: number;
  nominalNetMarginPercent: number;
  realNetMarginPercent: number;
  illusionWarningOrderCount: number;
  lossOrderCount: number;
}

export interface ChapterTwelveAccountingSnapshot {
  fxConfig: AccountingFxFeedConfigRecord;
  pricingRules: VariantPricingRuleRecord[];
  costReceipts: CostReceiptRecord[];
  overheadExpenses: OverheadExpenseRecord[];
  channelRules: ChannelRuleRecord[];
  orderLedgers: OrderProfitLedgerRecord[];
  warehouseValuations: WarehouseValuationRow[];
  pnlSummary: PnlSummaryMetrics;
  fxApiLiveConfigured: boolean;
}

export function roundPriceToStep(rawToman: number, stepToman: number): number {
  const safeRaw = Math.max(0, Math.round(rawToman));
  const safeStep = Math.max(1, Math.round(stepToman));
  if (safeStep <= 1) return safeRaw;
  return Math.round(safeRaw / safeStep) * safeStep;
}

/**
 * موتور محاسبه قیمت فروش اختیاری کالا:
 * ۱. حالت FIXED_TOMAN: قیمت دقیقاً برابر مبلغ ثابت تعیین‌شده توسط ادمین باقی می‌ماند (مستقل از نوسان دلار)
 * ۲. حالت BASE_PLUS_USD_FACTOR: مبلغ پایه تومانی + (فاکتور دلاری × نرخ دلار API) همراه با رندسازی و بررسی کف سود
 */
export function computeOptionalVariantPrice(params: {
  pricingMode: VariantPricingMode;
  fixedOrBaseToman: number;
  usdFactorCents: number;
  replacementUsdFactorCents: number;
  floorMarginPercent: number;
  liveUsdRateToman: number;
  roundingStepToman: number;
  fallbackReplacementCostToman?: number;
}): {
  computedPriceToman: number;
  computedReplacementCostToman: number;
  floorPriceToman: number;
  floorGuardTriggered: boolean;
} {
  const safeBase = Math.max(0, Math.round(params.fixedOrBaseToman));
  const usdRate = Math.max(1000, Math.round(params.liveUsdRateToman));
  const usdFactor = Math.max(0, params.usdFactorCents) / 100;
  const replUsdFactor = Math.max(0, params.replacementUsdFactorCents) / 100;

  const computedReplacementCostToman =
    replUsdFactor > 0
      ? Math.round(replUsdFactor * usdRate)
      : Math.max(0, Math.round(params.fallbackReplacementCostToman ?? safeBase * 0.72));

  const floorPriceToman = Math.ceil(
    computedReplacementCostToman * (1 + Math.max(0, params.floorMarginPercent) / 100)
  );

  if (params.pricingMode === 'FIXED_TOMAN') {
    return {
      computedPriceToman: safeBase,
      computedReplacementCostToman,
      floorPriceToman,
      floorGuardTriggered: safeBase > 0 && safeBase < floorPriceToman,
    };
  }

  const rawFormulaPrice = safeBase + Math.round(usdFactor * usdRate);
  const roundedPrice = roundPriceToStep(
    rawFormulaPrice,
    params.roundingStepToman
  );
  const floorGuardTriggered = roundedPrice < floorPriceToman;
  const finalProtectedPrice = floorGuardTriggered
    ? roundPriceToStep(floorPriceToman, params.roundingStepToman)
    : roundedPrice;

  return {
    computedPriceToman: finalProtectedPrice,
    computedReplacementCostToman,
    floorPriceToman,
    floorGuardTriggered,
  };
}

/**
 * فرمول استاندارد میانگین موزون متحرک (Moving Weighted Average Cost)
 */
export function calculateMovingWeightedAverage(params: {
  currentQty: number;
  currentWeightedAvgToman: number;
  inboundQty: number;
  inboundUnitLandedCostToman: number;
}): number {
  const oldQty = Math.max(0, Math.floor(params.currentQty));
  const addQty = Math.max(1, Math.floor(params.inboundQty));
  const oldAvg = Math.max(0, Math.round(params.currentWeightedAvgToman));
  const newCost = Math.max(0, Math.round(params.inboundUnitLandedCostToman));

  if (oldQty === 0) return newCost;
  return Math.round((oldQty * oldAvg + addQty * newCost) / (oldQty + addQty));
}

/**
 * اعتبارسنجی امن URL فید نرخ ارز (مسدودسازی SSRF به آدرس‌های داخلی و پروتکل‌های غیرامن)
 */
export function validateSafeExternalFxUrl(rawUrl: string): {
  valid: boolean;
  url?: string;
} {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return { valid: false };
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.internal') ||
      host.endsWith('.local')
    ) {
      return { valid: false };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false };
  }
}

export function computePnlSummary(
  ledgers: OrderProfitLedgerRecord[],
  expenses: OverheadExpenseRecord[]
): PnlSummaryMetrics {
  const grossRevenueToman = ledgers.reduce((s, l) => s + l.grossRevenueToman, 0);
  const totalDiscountsToman = ledgers.reduce((s, l) => s + l.discountToman, 0);
  const netRevenueToman = ledgers.reduce((s, l) => s + l.netRevenueToman, 0);
  const totalAccountingCogsToman = ledgers.reduce(
    (s, l) => s + l.accountingCogsToman,
    0
  );
  const totalReplacementCogsToman = ledgers.reduce(
    (s, l) => s + l.replacementCogsToman,
    0
  );
  const totalChannelCommissionsToman = ledgers.reduce(
    (s, l) => s + l.channelCommissionToman,
    0
  );
  const totalPackagingAndGatewayToman = ledgers.reduce(
    (s, l) => s + l.packagingAndGatewayToman,
    0
  );
  const totalAllocatedOverheadToman = ledgers.reduce(
    (s, l) => s + l.allocatedFixedOverheadToman,
    0
  );
  const totalRecordedMonthlyOverheadToman = expenses.reduce(
    (s, e) => s + e.amountToman,
    0
  );
  const nominalNetProfitToman = ledgers.reduce(
    (s, l) => s + l.nominalNetProfitToman,
    0
  );
  const realReplacementNetProfitToman = ledgers.reduce(
    (s, l) => s + l.realReplacementNetProfitToman,
    0
  );
  const totalInflationIllusionGapToman =
    nominalNetProfitToman - realReplacementNetProfitToman;

  const nominalNetMarginPercent =
    netRevenueToman > 0
      ? Number(((nominalNetProfitToman / netRevenueToman) * 100).toFixed(1))
      : 0;
  const realNetMarginPercent =
    netRevenueToman > 0
      ? Number(
          ((realReplacementNetProfitToman / netRevenueToman) * 100).toFixed(1)
        )
      : 0;

  return {
    orderCount: ledgers.length,
    grossRevenueToman,
    totalDiscountsToman,
    netRevenueToman,
    totalAccountingCogsToman,
    totalReplacementCogsToman,
    grossAccountingProfitToman: netRevenueToman - totalAccountingCogsToman,
    grossReplacementProfitToman: netRevenueToman - totalReplacementCogsToman,
    totalChannelCommissionsToman,
    totalPackagingAndGatewayToman,
    totalAllocatedOverheadToman,
    totalRecordedMonthlyOverheadToman,
    nominalNetProfitToman,
    realReplacementNetProfitToman,
    totalInflationIllusionGapToman,
    nominalNetMarginPercent,
    realNetMarginPercent,
    illusionWarningOrderCount: ledgers.filter(
      (l) => l.profitStatus === 'INFLATION_ILLUSION_WARNING'
    ).length,
    lossOrderCount: ledgers.filter((l) => l.profitStatus === 'NET_LOSS').length,
  };
}

export const fxFeedConfigUpdateSchema = z.object({
  usdRateToman: z.number().int().min(10000).max(5000000),
  rateSource: z.enum(['API_LIVE_FEED', 'MANUAL_OVERRIDE']),
  autoSyncEnabled: z.boolean(),
  syncIntervalMinutes: z
    .number()
    .int()
    .refine((v) => [15, 60, 240, 1440].includes(v), {
      message: 'بازه آپدیت نرخ دلار باید یکی از مقادیر ۱۵، ۶۰، ۲۴۰ یا ۱۴۴۰ دقیقه باشد.',
    }),
  roundingStepToman: z.number().int().min(1000).max(500000),
});

export const variantPricingRuleUpdateSchema = z.object({
  variantId: z.number().int().positive(),
  pricingMode: z.enum(['FIXED_TOMAN', 'BASE_PLUS_USD_FACTOR']),
  fixedOrBaseToman: z.number().int().min(0).max(500000000),
  usdFactor: z.number().min(0).max(50000),
  replacementUsdFactor: z.number().min(0).max(50000),
  floorMarginPercent: z.number().int().min(0).max(150),
});

export const costReceiptCreateSchema = z.object({
  variantId: z.number().int().positive(),
  warehouseId: z.number().int().positive(),
  costingMethod: z.enum(['SERIAL_SPECIFIC', 'WEIGHTED_AVERAGE']),
  quantity: z.number().int().min(1).max(5000),
  unitPurchaseToman: z.number().int().min(1000).max(500000000),
  landedOverheadPerUnitToman: z.number().int().min(0).max(100000000),
  replacementCostToman: z.number().int().min(1000).max(500000000),
  batchOrSerialListFa: z.string().trim().min(2).max(240),
  supplierNameFa: z.string().trim().min(2).max(140),
});

export const overheadExpenseCreateSchema = z.object({
  titleFa: z.string().trim().min(3).max(140),
  category: z.enum([
    'WAREHOUSE_RENT',
    'STAFF_PAYROLL',
    'PACKAGING_MATERIALS',
    'MARKETING_ADS',
    'UTILITIES_OPS',
  ]),
  warehouseId: z.number().int().positive().nullable(),
  amountToman: z.number().int().min(10000).max(2000000000),
  allocationMethod: z.enum(['REVENUE_SHARE_PRO_RATA', 'PER_ORDER_FIXED']),
  jalaliPeriodFa: z.string().trim().min(4).max(32),
  notesFa: z.string().trim().max(260).optional().default(''),
});

export const channelRuleUpdateSchema = z.object({
  channelCode: z.enum(['WEBSITE', 'DIGIKALA', 'BASALAM', 'B2B_PARTNER']),
  commissionPercent: z.number().min(0).max(40),
  packagingCostPerOrderToman: z.number().int().min(0).max(5000000),
  shippingSubsidyOrDiffToman: z.number().int().min(0).max(5000000),
  paymentGatewayFeePercent: z.number().min(0).max(10),
});

export const DEFAULT_FX_FEED_CONFIG: AccountingFxFeedConfigRecord = {
  configKey: 'DEFAULT_USD_FX_FEED',
  usdRateToman: 83200,
  rateSource: 'API_LIVE_FEED',
  providerLabelFa: 'سرویس نرخ مرجع دلار بازار آزاد (API زمان‌بندی‌شده)',
  autoSyncEnabled: true,
  syncIntervalMinutes: 60,
  roundingStepToman: 10000,
  lastSyncedAt: '2026-12-09T10:30:00.000Z',
  nextSyncAt: '2026-12-09T11:30:00.000Z',
  updatedByUid: 'STAFF-SUPER-01',
  updatedAt: '2026-12-09T10:30:00.000Z',
};

export const DEFAULT_CHANNEL_RULES: ChannelRuleRecord[] = [
  {
    channelCode: 'WEBSITE',
    titleFa: 'فروش مستقیم وب‌سایت (فولاد و قله)',
    commissionPercentTenths: 0,
    packagingCostPerOrderToman: 75000,
    shippingSubsidyOrDiffToman: 45000,
    paymentGatewayFeePercentTenths: 10, // 1.0%
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: '2026-12-09T08:00:00.000Z',
  },
  {
    channelCode: 'DIGIKALA',
    titleFa: 'مارکت‌پلیس دیجی‌کالا',
    commissionPercentTenths: 95, // 9.5%
    packagingCostPerOrderToman: 95000,
    shippingSubsidyOrDiffToman: 110000,
    paymentGatewayFeePercentTenths: 0,
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: '2026-12-09T08:00:00.000Z',
  },
  {
    channelCode: 'BASALAM',
    titleFa: 'بازار اجتماعی باسلام',
    commissionPercentTenths: 60, // 6.0%
    packagingCostPerOrderToman: 80000,
    shippingSubsidyOrDiffToman: 65000,
    paymentGatewayFeePercentTenths: 5, // 0.5%
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: '2026-12-09T08:00:00.000Z',
  },
  {
    channelCode: 'B2B_PARTNER',
    titleFa: 'فروش همکاری و پیمانکاری (B2B)',
    commissionPercentTenths: 25, // 2.5% پورسانت بازاریابی همکاری
    packagingCostPerOrderToman: 140000,
    shippingSubsidyOrDiffToman: 0,
    paymentGatewayFeePercentTenths: 0,
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: '2026-12-09T08:00:00.000Z',
  },
];
