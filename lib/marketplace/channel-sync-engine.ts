import { z } from 'zod';

export type MarketplaceChannelCode = 'DIGIKALA' | 'BASALAM';

export type ChannelPricingStrategy =
  | 'AUTO_COMMISSION_GROSS_UP'
  | 'MANUAL_CHANNEL_PRICE';

export type MarketplaceOrderFulfillmentStatus =
  | 'NEW_IMPORTED'
  | 'PREPARING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

export type MarketplaceReconciliationStatus =
  | 'MATCHED'
  | 'DISCREPANCY_DETECTED'
  | 'PENDING_PAYOUT';

export const MARKETPLACE_LABELS_FA: Record<MarketplaceChannelCode, string> = {
  DIGIKALA: 'دیجی‌کالا (Seller Center)',
  BASALAM: 'باسلام (غرفه فروشنده)',
};

export const FULFILLMENT_STATUS_LABELS_FA: Record<
  MarketplaceOrderFulfillmentStatus,
  string
> = {
  NEW_IMPORTED: 'سفارش جدید دریافت‌شده',
  PREPARING: 'در حال بسته‌بندی و آماده‌سازی',
  SHIPPED: 'تحویل به هاب مارکت‌پلیس / پست',
  DELIVERED: 'تحویل‌شده به مشتری نهایی',
  CANCELLED: 'لغوشده',
};

export interface MarketplaceChannelConfigRecord {
  id: number;
  channelCode: MarketplaceChannelCode;
  titleFa: string;
  isActive: boolean;
  autoSyncEnabled: boolean;
  syncIntervalMinutes: number;
  commissionPercentTenths: number;
  extraPackAndShipToman: number;
  safetyBufferUnits: number;
  roundingStepToman: number;
  floorMarginPercent: number;
  liveApiConfigured: boolean;
  lastSyncAt: string;
  updatedByUid: string;
  updatedAt: string;
}

export interface MarketplaceProductMappingRecord {
  id: number;
  channelCode: MarketplaceChannelCode;
  variantId: number;
  sku: string;
  titleFa: string;
  externalListingId: string;
  syncEnabled: boolean;
  pricingStrategy: ChannelPricingStrategy;
  manualPriceToman: number;
  commissionOverrideTenths: number | null;
  websitePriceToman: number;
  replacementCostToman: number;
  effectiveCommissionPercent: number;
  recommendedFormulaPriceToman: number;
  publishedPriceToman: number;
  floorPriceToman: number;
  floorGuardTriggered: boolean;
  totalMergedOnHand: number;
  totalMergedReserved: number;
  mergedSellable: number;
  safetyBufferApplied: number;
  publishedStock: number;
  lastSyncedAt: string;
  syncStatus: 'SYNCED' | 'PENDING' | 'ERROR';
  updatedByUid: string;
  updatedAt: string;
}

export interface MarketplaceOrderRecord {
  id: number;
  externalOrderCode: string;
  internalOrderNumber: string;
  channelCode: MarketplaceChannelCode;
  variantId: number;
  sku: string;
  productTitleFa: string;
  quantity: number;
  warehouseId: number;
  warehouseNameFa: string;
  customerNameFa: string;
  destinationCityFa: string;
  grossAmountToman: number;
  expectedCommissionToman: number;
  expectedShippingFeeToman: number;
  stockDeductedAtomically: boolean;
  fulfillmentStatus: MarketplaceOrderFulfillmentStatus;
  trackingCode: string;
  orderedAt: string;
  createdAt: string;
}

export interface MarketplaceSettlementItemRecord {
  id: number;
  settlementBatchCode: string;
  channelCode: MarketplaceChannelCode;
  externalOrderCode: string;
  jalaliPeriodFa: string;
  grossSaleToman: number;
  expectedCommissionToman: number;
  expectedShippingAndFeesToman: number;
  expectedNetPayoutToman: number;
  actualCommissionDeductedToman: number;
  actualPenaltyOrExtraFeeToman: number;
  actualPaidToman: number;
  discrepancyToman: number;
  reconciliationStatus: MarketplaceReconciliationStatus;
  discrepancyNoteFa: string;
  actorUid: string;
  settledAt: string | null;
  createdAt: string;
}

export interface MarketplaceSyncLogRecord {
  id: number;
  syncCode: string;
  channelCode: MarketplaceChannelCode;
  direction: 'OUTBOUND_PRICE_STOCK' | 'INBOUND_ORDER' | 'SETTLEMENT_RECON';
  executionMode: 'LIVE_API' | 'SANDBOX_SIMULATION';
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  affectedCount: number;
  summaryFa: string;
  actorUid: string;
  createdAt: string;
}

export interface UnifiedWarehouseStockSummary {
  variantId: number;
  sku: string;
  titleFa: string;
  websitePriceToman: number;
  replacementCostToman: number;
  warehouses: Array<{
    warehouseId: number;
    warehouseNameFa: string;
    isMergedInChannels: boolean;
    onHand: number;
    reserved: number;
    sellable: number;
  }>;
  mergedSellableTotal: number;
  digikalaPublishableStock: number;
  basalamPublishableStock: number;
}

export interface MarketplaceSettlementSummary {
  totalItems: number;
  totalGrossSaleToman: number;
  totalExpectedNetPayoutToman: number;
  totalActualPaidToman: number;
  totalDiscrepancyToman: number;
  discrepancyCount: number;
  matchedCount: number;
  pendingCount: number;
}

export interface ChapterThirteenMarketplaceSnapshot {
  channels: MarketplaceChannelConfigRecord[];
  mappings: MarketplaceProductMappingRecord[];
  orders: MarketplaceOrderRecord[];
  settlements: MarketplaceSettlementItemRecord[];
  syncLogs: MarketplaceSyncLogRecord[];
  unifiedStocks: UnifiedWarehouseStockSummary[];
  reconciliationSummary: MarketplaceSettlementSummary;
  webhookSecretConfigured: boolean;
}

export const DEFAULT_MARKETPLACE_CHANNEL_CONFIGS: MarketplaceChannelConfigRecord[] =
  [
    {
      id: 1,
      channelCode: 'DIGIKALA',
      titleFa: 'دیجی‌کالا (Seller Center)',
      isActive: true,
      autoSyncEnabled: true,
      syncIntervalMinutes: 15,
      commissionPercentTenths: 80,
      extraPackAndShipToman: 120000,
      safetyBufferUnits: 2,
      roundingStepToman: 10000,
      floorMarginPercent: 12,
      liveApiConfigured: false,
      lastSyncAt: '2026-12-10T09:45:00.000Z',
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-10T09:45:00.000Z',
    },
    {
      id: 2,
      channelCode: 'BASALAM',
      titleFa: 'باسلام (غرفه فروشنده)',
      isActive: true,
      autoSyncEnabled: true,
      syncIntervalMinutes: 15,
      commissionPercentTenths: 60,
      extraPackAndShipToman: 90000,
      safetyBufferUnits: 1,
      roundingStepToman: 10000,
      floorMarginPercent: 12,
      liveApiConfigured: false,
      lastSyncAt: '2026-12-10T09:50:00.000Z',
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-10T09:50:00.000Z',
    },
  ];

export function validateSafeMarketplaceApiUrl(
  rawUrl: string,
  channelCode: MarketplaceChannelCode
): { valid: boolean; url?: string; reasonFa?: string } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') {
      return { valid: false, reasonFa: 'آدرس API باید HTTPS باشد.' };
    }
    const host = parsed.hostname.toLowerCase();
    const allowedHosts =
      channelCode === 'DIGIKALA'
        ? ['seller.digikala.com', 'api.digikala.com']
        : ['api.basalam.com', 'vendor-api.basalam.com'];
    if (!allowedHosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      return {
        valid: false,
        reasonFa: 'دامنه API در لیست دامنه‌های مجاز مارکت‌پلیس نیست.',
      };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, reasonFa: 'فرمت آدرس API نامعتبر است.' };
  }
}

export function computeChannelSellingPrice(params: {
  websitePriceToman: number;
  replacementCostToman: number;
  pricingStrategy: ChannelPricingStrategy;
  manualPriceToman: number;
  commissionPercentTenths: number;
  extraPackAndShipToman: number;
  roundingStepToman: number;
  floorMarginPercent: number;
}): {
  effectiveCommissionPercent: number;
  recommendedFormulaPriceToman: number;
  finalChannelPriceToman: number;
  floorPriceToman: number;
  floorGuardTriggered: boolean;
} {
  const effectiveCommissionPercent = Math.max(
    0,
    Math.min(45, params.commissionPercentTenths / 10)
  );
  const commissionRate = effectiveCommissionPercent / 100;
  const step = Math.max(1000, params.roundingStepToman || 10000);

  const rawFormula =
    (params.websitePriceToman + Math.max(0, params.extraPackAndShipToman)) /
    Math.max(0.5, 1 - commissionRate);
  const recommendedFormulaPriceToman = Math.ceil(rawFormula / step) * step;

  const floorPriceToman = Math.ceil(
    (params.replacementCostToman *
      (1 + Math.max(0, params.floorMarginPercent) / 100)) /
      Math.max(0.5, 1 - commissionRate)
  );

  const chosenPrice =
    params.pricingStrategy === 'MANUAL_CHANNEL_PRICE' &&
    params.manualPriceToman > 0
      ? params.manualPriceToman
      : recommendedFormulaPriceToman;

  const floorGuardTriggered = chosenPrice > 0 && chosenPrice < floorPriceToman;
  const finalChannelPriceToman = floorGuardTriggered
    ? Math.max(chosenPrice, floorPriceToman)
    : chosenPrice;

  return {
    effectiveCommissionPercent,
    recommendedFormulaPriceToman,
    finalChannelPriceToman,
    floorPriceToman,
    floorGuardTriggered,
  };
}

export function computeUnifiedPublishableStock(params: {
  warehouses: Array<{
    isMergedInChannels: boolean;
    onHand: number;
    reserved: number;
  }>;
  safetyBufferUnits: number;
}): {
  totalMergedOnHand: number;
  totalMergedReserved: number;
  mergedSellable: number;
  safetyBufferApplied: number;
  publishableStock: number;
} {
  let totalMergedOnHand = 0;
  let totalMergedReserved = 0;

  for (const w of params.warehouses) {
    if (!w.isMergedInChannels) continue;
    totalMergedOnHand += Math.max(0, w.onHand);
    totalMergedReserved += Math.max(0, w.reserved);
  }

  const mergedSellable = Math.max(0, totalMergedOnHand - totalMergedReserved);
  const safetyBufferApplied = Math.max(0, Math.floor(params.safetyBufferUnits));
  const publishableStock = Math.max(0, mergedSellable - safetyBufferApplied);

  return {
    totalMergedOnHand,
    totalMergedReserved,
    mergedSellable,
    safetyBufferApplied,
    publishableStock,
  };
}

export function evaluateSettlementReconciliation(params: {
  grossSaleToman: number;
  expectedCommissionToman: number;
  expectedShippingAndFeesToman: number;
  actualCommissionDeductedToman: number;
  actualPenaltyOrExtraFeeToman: number;
  actualPaidToman: number;
  isSettled: boolean;
}): {
  expectedNetPayoutToman: number;
  discrepancyToman: number;
  reconciliationStatus: MarketplaceReconciliationStatus;
  discrepancyNoteFa: string;
} {
  const expectedNetPayoutToman = Math.max(
    0,
    params.grossSaleToman -
      params.expectedCommissionToman -
      params.expectedShippingAndFeesToman
  );

  if (!params.isSettled) {
    return {
      expectedNetPayoutToman,
      discrepancyToman: 0,
      reconciliationStatus: 'PENDING_PAYOUT',
      discrepancyNoteFa: 'در انتظار واریز دوره تسویه مارکت‌پلیس',
    };
  }

  const discrepancyToman = params.actualPaidToman - expectedNetPayoutToman;
  if (Math.abs(discrepancyToman) <= 1000) {
    return {
      expectedNetPayoutToman,
      discrepancyToman: 0,
      reconciliationStatus: 'MATCHED',
      discrepancyNoteFa: 'تطابق کامل واریزی مارکت‌پلیس با دفتر حسابداری داخلی',
    };
  }

  const extraComm = Math.max(
    0,
    params.actualCommissionDeductedToman - params.expectedCommissionToman
  );
  const parts: string[] = [];
  if (extraComm > 0) {
    parts.push(`${extraComm.toLocaleString('fa-IR')} تومان کمیسیون مازاد`);
  }
  if (params.actualPenaltyOrExtraFeeToman > 0) {
    parts.push(
      `${params.actualPenaltyOrExtraFeeToman.toLocaleString('fa-IR')} تومان جریمه/کسورات`
    );
  }

  return {
    expectedNetPayoutToman,
    discrepancyToman,
    reconciliationStatus: 'DISCREPANCY_DETECTED',
    discrepancyNoteFa: `مغایرت ${Math.abs(discrepancyToman).toLocaleString('fa-IR')} تومانی شناسایی شد${parts.length ? ` (${parts.join(' + ')})` : ''}`,
  };
}

export function computeSettlementSummary(
  items: MarketplaceSettlementItemRecord[]
): MarketplaceSettlementSummary {
  let totalGrossSaleToman = 0;
  let totalExpectedNetPayoutToman = 0;
  let totalActualPaidToman = 0;
  let totalDiscrepancyToman = 0;
  let discrepancyCount = 0;
  let matchedCount = 0;
  let pendingCount = 0;

  for (const item of items) {
    totalGrossSaleToman += item.grossSaleToman;
    totalExpectedNetPayoutToman += item.expectedNetPayoutToman;
    totalActualPaidToman += item.actualPaidToman;
    totalDiscrepancyToman += item.discrepancyToman;
    if (item.reconciliationStatus === 'DISCREPANCY_DETECTED') {
      discrepancyCount += 1;
    } else if (item.reconciliationStatus === 'MATCHED') {
      matchedCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  return {
    totalItems: items.length,
    totalGrossSaleToman,
    totalExpectedNetPayoutToman,
    totalActualPaidToman,
    totalDiscrepancyToman,
    discrepancyCount,
    matchedCount,
    pendingCount,
  };
}

export const channelConfigUpdateSchema = z.object({
  channelCode: z.enum(['DIGIKALA', 'BASALAM']),
  isActive: z.boolean(),
  autoSyncEnabled: z.boolean(),
  syncIntervalMinutes: z.number().int().min(5).max(1440),
  commissionPercent: z.number().min(0).max(45),
  extraPackAndShipToman: z.number().int().min(0).max(5000000),
  safetyBufferUnits: z.number().int().min(0).max(100),
  roundingStepToman: z.number().int().min(1000).max(500000),
  floorMarginPercent: z.number().min(0).max(60),
});

export const productMappingUpdateSchema = z.object({
  channelCode: z.enum(['DIGIKALA', 'BASALAM']),
  variantId: z.number().int().positive(),
  externalListingId: z.string().trim().min(2).max(80),
  syncEnabled: z.boolean(),
  pricingStrategy: z.enum([
    'AUTO_COMMISSION_GROSS_UP',
    'MANUAL_CHANNEL_PRICE',
  ]),
  manualPriceToman: z.number().int().min(0).max(500000000).default(0),
  commissionOverridePercent: z.number().min(0).max(45).nullable().default(null),
});

export const inboundMarketplaceOrderSchema = z.object({
  externalOrderCode: z.string().trim().min(3).max(80),
  channelCode: z.enum(['DIGIKALA', 'BASALAM']),
  variantId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(200),
  customerNameFa: z.string().trim().min(2).max(120),
  destinationCityFa: z.string().trim().min(2).max(80),
  grossAmountToman: z.number().int().positive().optional(),
});

export const orderFulfillmentUpdateSchema = z.object({
  externalOrderCode: z.string().trim().min(3).max(80),
  fulfillmentStatus: z.enum([
    'NEW_IMPORTED',
    'PREPARING',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
  ]),
  trackingCode: z.string().trim().max(80).optional().default(''),
});

export const settlementReconcileSchema = z.object({
  settlementBatchCode: z.string().trim().min(3).max(80),
  channelCode: z.enum(['DIGIKALA', 'BASALAM']),
  externalOrderCode: z.string().trim().min(3).max(80),
  jalaliPeriodFa: z.string().trim().min(2).max(80),
  actualCommissionDeductedToman: z.number().int().min(0).max(500000000),
  actualPenaltyOrExtraFeeToman: z.number().int().min(0).max(500000000),
  actualPaidToman: z.number().int().min(0).max(500000000),
  isSettled: z.boolean().default(true),
});
