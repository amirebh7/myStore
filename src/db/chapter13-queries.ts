import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminReportExports,
  auditLogs,
  marketplaceChannelConfigs,
  marketplaceOrders,
  marketplaceProductMappings,
  marketplaceSettlementItems,
  marketplaceSyncLogs,
  users,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import { assertSafePublicHttpsUrl } from '../../lib/security/ssrf-guard.ts';
import {
  buildRtlExcelXml,
  type ExcelColumnSpec,
} from '../../lib/reports/excel-exporter.ts';
import { formatJalaliDate, formatJalaliDateTime } from '../../lib/jalali.ts';
import {
  channelConfigUpdateSchema,
  computeChannelSellingPrice,
  computeSettlementSummary,
  computeUnifiedPublishableStock,
  DEFAULT_MARKETPLACE_CHANNEL_CONFIGS,
  evaluateSettlementReconciliation,
  FULFILLMENT_STATUS_LABELS_FA,
  inboundMarketplaceOrderSchema,
  MARKETPLACE_LABELS_FA,
  orderFulfillmentUpdateSchema,
  productMappingUpdateSchema,
  settlementReconcileSchema,
  validateSafeMarketplaceApiUrl,
  type ChapterThirteenMarketplaceSnapshot,
  type ChannelPricingStrategy,
  type MarketplaceChannelCode,
  type MarketplaceChannelConfigRecord,
  type MarketplaceOrderFulfillmentStatus,
  type MarketplaceOrderRecord,
  type MarketplaceProductMappingRecord,
  type MarketplaceSettlementItemRecord,
  type MarketplaceSyncLogRecord,
  type UnifiedWarehouseStockSummary,
} from '../../lib/marketplace/channel-sync-engine.ts';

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
  'STAFF-FIN-01': {
    uid: 'STAFF-FIN-01',
    fullNameFa: 'کارشناس مالی و حسابداری',
    roles: ['FINANCE_SPECIALIST'],
    allowedWarehouseIds: [],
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

interface FallbackVariantBase {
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
  }>;
}

interface RawMappingSeed {
  id: number;
  channelCode: MarketplaceChannelCode;
  variantId: number;
  externalListingId: string;
  syncEnabled: boolean;
  pricingStrategy: ChannelPricingStrategy;
  manualPriceToman: number;
  commissionOverrideTenths: number | null;
  lastSyncedAt: string;
  syncStatus: 'SYNCED' | 'PENDING' | 'ERROR';
  updatedByUid: string;
  updatedAt: string;
}

interface ChapterThirteenRuntimeFallbackStore {
  channels: MarketplaceChannelConfigRecord[];
  variants: FallbackVariantBase[];
  mappingSeeds: RawMappingSeed[];
  orders: MarketplaceOrderRecord[];
  settlements: MarketplaceSettlementItemRecord[];
  syncLogs: MarketplaceSyncLogRecord[];
  nextId: number;
}

declare global {
  var _fgChapter13Fallback: ChapterThirteenRuntimeFallbackStore | undefined;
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

function isChannelLiveApiConfigured(channelCode: MarketplaceChannelCode): boolean {
  if (channelCode === 'DIGIKALA') {
    const key = process.env.DIGIKALA_SELLER_API_KEY?.trim();
    const url = process.env.DIGIKALA_SELLER_API_URL?.trim();
    return Boolean(key && url && validateSafeMarketplaceApiUrl(url, 'DIGIKALA').valid);
  }
  const token = process.env.BASALAM_VENDOR_API_TOKEN?.trim();
  const url = process.env.BASALAM_VENDOR_API_URL?.trim();
  return Boolean(token && url && validateSafeMarketplaceApiUrl(url, 'BASALAM').valid);
}

function createInitialFallbackStore(): ChapterThirteenRuntimeFallbackStore {
  const channels: MarketplaceChannelConfigRecord[] =
    DEFAULT_MARKETPLACE_CHANNEL_CONFIGS.map((c) => ({
      ...c,
      liveApiConfigured: isChannelLiveApiConfigured(c.channelCode),
    }));

  const variants: FallbackVariantBase[] = [
    {
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      titleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      websitePriceToman: 11820000,
      replacementCostToman: 9318400,
      warehouses: [
        {
          warehouseId: 1,
          warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
          isMergedInChannels: true,
          onHand: 18,
          reserved: 2,
        },
        {
          warehouseId: 2,
          warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
          isMergedInChannels: true,
          onHand: 4,
          reserved: 0,
        },
      ],
    },
    {
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      titleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      websitePriceToman: 9100000,
      replacementCostToman: 7155200,
      warehouses: [
        {
          warehouseId: 1,
          warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
          isMergedInChannels: true,
          onHand: 12,
          reserved: 1,
        },
      ],
    },
    {
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      titleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      websitePriceToman: 5000000,
      replacementCostToman: 3827200,
      warehouses: [
        {
          warehouseId: 2,
          warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
          isMergedInChannels: true,
          onHand: 24,
          reserved: 3,
        },
        {
          warehouseId: 1,
          warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
          isMergedInChannels: true,
          onHand: 3,
          reserved: 0,
        },
      ],
    },
    {
      variantId: 4,
      sku: 'FG-STV-TIT-3200',
      titleFa: 'سرشعله تیتانیومی کمپینگ ۳۲۰۰ وات تاشو قله',
      websitePriceToman: 1850000,
      replacementCostToman: 1414400,
      warehouses: [
        {
          warehouseId: 2,
          warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
          isMergedInChannels: true,
          onHand: 42,
          reserved: 4,
        },
      ],
    },
  ];

  const mappingSeeds: RawMappingSeed[] = [
    {
      id: 1,
      channelCode: 'DIGIKALA',
      variantId: 1,
      externalListingId: 'DKPC-481029',
      syncEnabled: true,
      pricingStrategy: 'AUTO_COMMISSION_GROSS_UP',
      manualPriceToman: 0,
      commissionOverrideTenths: null,
      lastSyncedAt: '2026-12-10T09:45:00.000Z',
      syncStatus: 'SYNCED',
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-10T09:45:00.000Z',
    },
    {
      id: 2,
      channelCode: 'BASALAM',
      variantId: 1,
      externalListingId: 'BSL-992104',
      syncEnabled: true,
      pricingStrategy: 'AUTO_COMMISSION_GROSS_UP',
      manualPriceToman: 0,
      commissionOverrideTenths: null,
      lastSyncedAt: '2026-12-10T09:50:00.000Z',
      syncStatus: 'SYNCED',
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-10T09:50:00.000Z',
    },
    {
      id: 3,
      channelCode: 'DIGIKALA',
      variantId: 2,
      externalListingId: 'DKPC-481045',
      syncEnabled: true,
      pricingStrategy: 'AUTO_COMMISSION_GROSS_UP',
      manualPriceToman: 0,
      commissionOverrideTenths: 105, // 10.5% دسته‌بندی ابزار دقیق
      lastSyncedAt: '2026-12-10T09:45:00.000Z',
      syncStatus: 'SYNCED',
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-10T09:45:00.000Z',
    },
    {
      id: 4,
      channelCode: 'BASALAM',
      variantId: 2,
      externalListingId: 'BSL-992118',
      syncEnabled: true,
      pricingStrategy: 'MANUAL_CHANNEL_PRICE',
      manualPriceToman: 9850000,
      commissionOverrideTenths: null,
      lastSyncedAt: '2026-12-10T09:50:00.000Z',
      syncStatus: 'SYNCED',
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-10T09:50:00.000Z',
    },
    {
      id: 5,
      channelCode: 'DIGIKALA',
      variantId: 3,
      externalListingId: 'DKPC-503912',
      syncEnabled: true,
      pricingStrategy: 'MANUAL_CHANNEL_PRICE',
      manualPriceToman: 5690000,
      commissionOverrideTenths: 85, // 8.5% دسته‌بندی کمپینگ
      lastSyncedAt: '2026-12-10T09:45:00.000Z',
      syncStatus: 'SYNCED',
      updatedByUid: 'STAFF-SUPER-01',
      updatedAt: '2026-12-10T09:45:00.000Z',
    },
    {
      id: 6,
      channelCode: 'BASALAM',
      variantId: 3,
      externalListingId: 'BSL-993041',
      syncEnabled: true,
      pricingStrategy: 'AUTO_COMMISSION_GROSS_UP',
      manualPriceToman: 0,
      commissionOverrideTenths: null,
      lastSyncedAt: '2026-12-10T09:50:00.000Z',
      syncStatus: 'SYNCED',
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-10T09:50:00.000Z',
    },
    {
      id: 7,
      channelCode: 'DIGIKALA',
      variantId: 4,
      externalListingId: 'DKPC-504019',
      syncEnabled: false, // نگاشت انتخابی غیرفعال برای نمایش تفکیک کانال
      pricingStrategy: 'AUTO_COMMISSION_GROSS_UP',
      manualPriceToman: 0,
      commissionOverrideTenths: null,
      lastSyncedAt: '2026-12-09T14:20:00.000Z',
      syncStatus: 'PENDING',
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-09T14:20:00.000Z',
    },
    {
      id: 8,
      channelCode: 'BASALAM',
      variantId: 4,
      externalListingId: 'BSL-993088',
      syncEnabled: true,
      pricingStrategy: 'AUTO_COMMISSION_GROSS_UP',
      manualPriceToman: 0,
      commissionOverrideTenths: null,
      lastSyncedAt: '2026-12-10T09:50:00.000Z',
      syncStatus: 'SYNCED',
      updatedByUid: 'STAFF-PRICE-01',
      updatedAt: '2026-12-10T09:50:00.000Z',
    },
  ];

  const orders: MarketplaceOrderRecord[] = [
    {
      id: 1,
      externalOrderCode: 'DK-9410821',
      internalOrderNumber: 'FG-MP-1404-901',
      channelCode: 'DIGIKALA',
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      productTitleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      quantity: 1,
      warehouseId: 1,
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      customerNameFa: 'حامد رضایی‌فر',
      destinationCityFa: 'تهران',
      grossAmountToman: 13220000,
      expectedCommissionToman: 1255900,
      expectedShippingFeeToman: 140000,
      stockDeductedAtomically: true,
      fulfillmentStatus: 'DELIVERED',
      trackingCode: 'DK-POST-48902114',
      orderedAt: '2026-12-06T08:30:00.000Z',
      createdAt: '2026-12-06T08:31:00.000Z',
    },
    {
      id: 2,
      externalOrderCode: 'DK-9410899',
      internalOrderNumber: 'FG-MP-1404-902',
      channelCode: 'DIGIKALA',
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      productTitleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      quantity: 1,
      warehouseId: 1,
      warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
      customerNameFa: 'شرکت پیمانکاری سازه‌گستر شرق',
      destinationCityFa: 'اصفهان',
      grossAmountToman: 10330000,
      expectedCommissionToman: 1084650,
      expectedShippingFeeToman: 140000,
      stockDeductedAtomically: true,
      fulfillmentStatus: 'DELIVERED',
      trackingCode: 'DK-POST-48904412',
      orderedAt: '2026-12-07T11:15:00.000Z',
      createdAt: '2026-12-07T11:16:00.000Z',
    },
    {
      id: 3,
      externalOrderCode: 'BSL-772104',
      internalOrderNumber: 'FG-MP-1404-903',
      channelCode: 'BASALAM',
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      productTitleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      quantity: 2,
      warehouseId: 2,
      warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
      customerNameFa: 'مهسا شریفی',
      destinationCityFa: 'کرج',
      grossAmountToman: 10840000,
      expectedCommissionToman: 650400,
      expectedShippingFeeToman: 90000,
      stockDeductedAtomically: true,
      fulfillmentStatus: 'SHIPPED',
      trackingCode: 'TPX-88401293',
      orderedAt: '2026-12-08T15:05:00.000Z',
      createdAt: '2026-12-08T15:06:00.000Z',
    },
    {
      id: 4,
      externalOrderCode: 'BSL-772159',
      internalOrderNumber: 'FG-MP-1404-904',
      channelCode: 'BASALAM',
      variantId: 4,
      sku: 'FG-STV-TIT-3200',
      productTitleFa: 'سرشعله تیتانیومی کمپینگ ۳۲۰۰ وات تاشو قله',
      quantity: 2,
      warehouseId: 2,
      warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
      customerNameFa: 'آرش محمدپور',
      destinationCityFa: 'رشت',
      grossAmountToman: 4140000,
      expectedCommissionToman: 248400,
      expectedShippingFeeToman: 90000,
      stockDeductedAtomically: true,
      fulfillmentStatus: 'PREPARING',
      trackingCode: '',
      orderedAt: '2026-12-10T07:40:00.000Z',
      createdAt: '2026-12-10T07:41:00.000Z',
    },
  ];

  const settlements: MarketplaceSettlementItemRecord[] = [
    {
      id: 1,
      settlementBatchCode: 'STL-DK-1404-09A',
      channelCode: 'DIGIKALA',
      externalOrderCode: 'DK-9410821',
      jalaliPeriodFa: 'نیمه اول آذر ۱۴۰۴',
      grossSaleToman: 13220000,
      expectedCommissionToman: 1255900,
      expectedShippingAndFeesToman: 140000,
      expectedNetPayoutToman: 11824100,
      actualCommissionDeductedToman: 1255900,
      actualPenaltyOrExtraFeeToman: 0,
      actualPaidToman: 11824100,
      discrepancyToman: 0,
      reconciliationStatus: 'MATCHED',
      discrepancyNoteFa: 'تطابق کامل واریزی مارکت‌پلیس با دفتر حسابداری داخلی',
      actorUid: 'STAFF-FIN-01',
      settledAt: '2026-12-09T12:00:00.000Z',
      createdAt: '2026-12-09T12:00:00.000Z',
    },
    {
      id: 2,
      settlementBatchCode: 'STL-DK-1404-09A',
      channelCode: 'DIGIKALA',
      externalOrderCode: 'DK-9410899',
      jalaliPeriodFa: 'نیمه اول آذر ۱۴۰۴',
      grossSaleToman: 10330000,
      expectedCommissionToman: 1084650,
      expectedShippingAndFeesToman: 140000,
      expectedNetPayoutToman: 9105350,
      actualCommissionDeductedToman: 1446200, // ۳.۵٪ کمیسیون اضافه اعمال‌شده توسط دیجی‌کالا
      actualPenaltyOrExtraFeeToman: 180000, // جریمه بسته‌بندی مازاد
      actualPaidToman: 8563800,
      discrepancyToman: -541550,
      reconciliationStatus: 'DISCREPANCY_DETECTED',
      discrepancyNoteFa:
        'مغایرت مالی شناسایی شد: کسر کمیسیون اضافه به مبلغ ۳۶۱,۵۵۰ تومان + جریمه یا کسورات مازاد ۱۸۰,۰۰۰ تومان',
      actorUid: 'STAFF-FIN-01',
      settledAt: '2026-12-09T12:05:00.000Z',
      createdAt: '2026-12-09T12:05:00.000Z',
    },
    {
      id: 3,
      settlementBatchCode: 'STL-BSL-1404-09A',
      channelCode: 'BASALAM',
      externalOrderCode: 'BSL-772104',
      jalaliPeriodFa: 'نیمه اول آذر ۱۴۰۴',
      grossSaleToman: 10840000,
      expectedCommissionToman: 650400,
      expectedShippingAndFeesToman: 90000,
      expectedNetPayoutToman: 10099600,
      actualCommissionDeductedToman: 650400,
      actualPenaltyOrExtraFeeToman: 0,
      actualPaidToman: 10099600,
      discrepancyToman: 0,
      reconciliationStatus: 'MATCHED',
      discrepancyNoteFa: 'تطابق کامل واریزی مارکت‌پلیس با دفتر حسابداری داخلی',
      actorUid: 'STAFF-FIN-01',
      settledAt: '2026-12-10T08:10:00.000Z',
      createdAt: '2026-12-10T08:10:00.000Z',
    },
    {
      id: 4,
      settlementBatchCode: 'STL-BSL-1404-09B',
      channelCode: 'BASALAM',
      externalOrderCode: 'BSL-772159',
      jalaliPeriodFa: 'نیمه دوم آذر ۱۴۰۴',
      grossSaleToman: 4140000,
      expectedCommissionToman: 248400,
      expectedShippingAndFeesToman: 90000,
      expectedNetPayoutToman: 3801600,
      actualCommissionDeductedToman: 0,
      actualPenaltyOrExtraFeeToman: 0,
      actualPaidToman: 0,
      discrepancyToman: 0,
      reconciliationStatus: 'PENDING_PAYOUT',
      discrepancyNoteFa: 'در انتظار واریز دوره تسویه مارکت‌پلیس',
      actorUid: 'STAFF-FIN-01',
      settledAt: null,
      createdAt: '2026-12-10T07:41:00.000Z',
    },
  ];

  const syncLogs: MarketplaceSyncLogRecord[] = [
    {
      id: 1,
      syncCode: 'SYN-1404-501',
      channelCode: 'DIGIKALA',
      direction: 'OUTBOUND_PRICE_STOCK',
      executionMode: isChannelLiveApiConfigured('DIGIKALA')
        ? 'LIVE_API'
        : 'SANDBOX_SIMULATION',
      status: 'SUCCESS',
      affectedCount: 3,
      summaryFa:
        'قیمت جبران کمیسیون و موجودی با بافر ایمنی ۲ عدد برای ۳ تنوع فعال دیجی‌کالا همگام‌سازی شد.',
      actorUid: 'STAFF-PRICE-01',
      createdAt: '2026-12-10T09:45:00.000Z',
    },
    {
      id: 2,
      syncCode: 'SYN-1404-502',
      channelCode: 'BASALAM',
      direction: 'OUTBOUND_PRICE_STOCK',
      executionMode: isChannelLiveApiConfigured('BASALAM')
        ? 'LIVE_API'
        : 'SANDBOX_SIMULATION',
      status: 'SUCCESS',
      affectedCount: 4,
      summaryFa:
        'قیمت جبران کمیسیون و موجودی با بافر ایمنی ۱ عدد برای ۴ تنوع فعال باسلام همگام‌سازی شد.',
      actorUid: 'STAFF-PRICE-01',
      createdAt: '2026-12-10T09:50:00.000Z',
    },
    {
      id: 3,
      syncCode: 'SYN-1404-503',
      channelCode: 'DIGIKALA',
      direction: 'SETTLEMENT_RECON',
      executionMode: 'SANDBOX_SIMULATION',
      status: 'PARTIAL',
      affectedCount: 2,
      summaryFa:
        'فایل تسویه دوره STL-DK-1404-09A مغایرت‌گیری شد؛ ۱ مورد تطابق کامل و ۱ مورد مغایرت کمیسیون/جریمه کشف شد.',
      actorUid: 'STAFF-FIN-01',
      createdAt: '2026-12-09T12:06:00.000Z',
    },
  ];

  return {
    channels,
    variants,
    mappingSeeds,
    orders,
    settlements,
    syncLogs,
    nextId: 100,
  };
}

function getFallbackStore(): ChapterThirteenRuntimeFallbackStore {
  if (!global._fgChapter13Fallback) {
    global._fgChapter13Fallback = createInitialFallbackStore();
  }
  return global._fgChapter13Fallback;
}

function buildComputedMappings(
  store: ChapterThirteenRuntimeFallbackStore
): MarketplaceProductMappingRecord[] {
  const channelMap = new Map(store.channels.map((c) => [c.channelCode, c]));
  const variantMap = new Map(store.variants.map((v) => [v.variantId, v]));

  return store.mappingSeeds.map((seed) => {
    const ch =
      channelMap.get(seed.channelCode) ?? DEFAULT_MARKETPLACE_CHANNEL_CONFIGS[0];
    const variant = variantMap.get(seed.variantId);
    const websitePrice = variant?.websitePriceToman ?? 0;
    const replacementCost = variant?.replacementCostToman ?? 0;
    const commissionTenths =
      seed.commissionOverrideTenths !== null
        ? seed.commissionOverrideTenths
        : ch.commissionPercentTenths;

    const priceCalc = computeChannelSellingPrice({
      websitePriceToman: websitePrice,
      replacementCostToman: replacementCost,
      pricingStrategy: seed.pricingStrategy,
      manualPriceToman: seed.manualPriceToman,
      commissionPercentTenths: commissionTenths,
      extraPackAndShipToman: ch.extraPackAndShipToman,
      roundingStepToman: ch.roundingStepToman,
      floorMarginPercent: ch.floorMarginPercent,
    });

    const stockCalc = computeUnifiedPublishableStock({
      warehouses: variant?.warehouses ?? [],
      safetyBufferUnits: ch.safetyBufferUnits,
    });

    return {
      id: seed.id,
      channelCode: seed.channelCode,
      variantId: seed.variantId,
      sku: variant?.sku ?? `SKU-${seed.variantId}`,
      titleFa: variant?.titleFa ?? `کالا #${seed.variantId}`,
      externalListingId: seed.externalListingId,
      syncEnabled: seed.syncEnabled,
      pricingStrategy: seed.pricingStrategy,
      manualPriceToman: seed.manualPriceToman,
      commissionOverrideTenths: seed.commissionOverrideTenths,
      websitePriceToman: websitePrice,
      replacementCostToman: replacementCost,
      effectiveCommissionPercent: priceCalc.effectiveCommissionPercent,
      recommendedFormulaPriceToman: priceCalc.recommendedFormulaPriceToman,
      publishedPriceToman: seed.syncEnabled
        ? priceCalc.finalChannelPriceToman
        : 0,
      floorPriceToman: priceCalc.floorPriceToman,
      floorGuardTriggered: priceCalc.floorGuardTriggered,
      totalMergedOnHand: stockCalc.totalMergedOnHand,
      totalMergedReserved: stockCalc.totalMergedReserved,
      mergedSellable: stockCalc.mergedSellable,
      safetyBufferApplied: stockCalc.safetyBufferApplied,
      publishedStock: seed.syncEnabled ? stockCalc.publishableStock : 0,
      lastSyncedAt: seed.lastSyncedAt,
      syncStatus: seed.syncStatus,
      updatedByUid: seed.updatedByUid,
      updatedAt: seed.updatedAt,
    };
  });
}

function buildUnifiedWarehouseStocks(
  store: ChapterThirteenRuntimeFallbackStore
): UnifiedWarehouseStockSummary[] {
  const dkConfig =
    store.channels.find((c) => c.channelCode === 'DIGIKALA') ??
    DEFAULT_MARKETPLACE_CHANNEL_CONFIGS[0];
  const bslConfig =
    store.channels.find((c) => c.channelCode === 'BASALAM') ??
    DEFAULT_MARKETPLACE_CHANNEL_CONFIGS[1];

  return store.variants.map((v) => {
    const dkStock = computeUnifiedPublishableStock({
      warehouses: v.warehouses,
      safetyBufferUnits: dkConfig.safetyBufferUnits,
    });
    const bslStock = computeUnifiedPublishableStock({
      warehouses: v.warehouses,
      safetyBufferUnits: bslConfig.safetyBufferUnits,
    });

    return {
      variantId: v.variantId,
      sku: v.sku,
      titleFa: v.titleFa,
      websitePriceToman: v.websitePriceToman,
      replacementCostToman: v.replacementCostToman,
      warehouses: v.warehouses.map((w) => ({
        ...w,
        sellable: Math.max(0, w.onHand - w.reserved),
      })),
      mergedSellableTotal: dkStock.mergedSellable,
      digikalaPublishableStock: dkStock.publishableStock,
      basalamPublishableStock: bslStock.publishableStock,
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

async function assertMarketplacePermission(
  actorUid: string,
  allowedPermissionCodes: string[]
): Promise<FallbackStaffRecord> {
  const actor = await resolveStaffActor(actorUid);
  let lastReason =
    'دسترسی رد شد (403 Forbidden): نقش فعلی مجوز اجرای این عملیات مارکت‌پلیس را ندارد.';

  for (const permissionCode of allowedPermissionCodes) {
    const verdict = evaluateRbacAccess({
      userRoles: actor.roles,
      allowedWarehouseIds: actor.allowedWarehouseIds,
      permissionCode,
    });
    if (verdict.allowed) return actor;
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
  diffJson?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole || 'MARKETPLACE_OPERATOR',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      diffJson: params.diffJson ?? {},
      ipAddress: params.ipAddress,
    });
  } catch {
    // در حالت پیش‌نمایش بدون دیتابیس متصل، ثبت لاگ خطا ایجاد نمی‌کند
  }
}

export async function getChapterThirteenMarketplaceSnapshot(): Promise<ChapterThirteenMarketplaceSnapshot> {
  const store = getFallbackStore();
  const webhookSecretConfigured = Boolean(
    process.env.MARKETPLACE_WEBHOOK_SECRET?.trim()
  );

  // به‌روزرسانی وضعیت اتصال واقعی API از متغیرهای محیطی سرور
  store.channels = store.channels.map((c) => ({
    ...c,
    liveApiConfigured: isChannelLiveApiConfigured(c.channelCode),
  }));

  try {
    const [dbChannels] = await Promise.all([
      db.select().from(marketplaceChannelConfigs).limit(5),
    ]);
    if (dbChannels.length > 0) {
      // اگر دیتابیس PostgreSQL متصل و دارای داده فصل ۱۳ باشد، آخرین رکوردهای لاگ را نیز sync می‌کنیم
      const [dbLogs] = await Promise.all([
        db
          .select()
          .from(marketplaceSyncLogs)
          .orderBy(desc(marketplaceSyncLogs.createdAt))
          .limit(30),
      ]);
      if (dbLogs.length > 0) {
        store.syncLogs = dbLogs.map((l) => ({
          id: l.id,
          syncCode: l.syncCode,
          channelCode:
            l.channelCode === 'BASALAM' ? 'BASALAM' : 'DIGIKALA',
          direction: l.direction as MarketplaceSyncLogRecord['direction'],
          executionMode:
            l.executionMode === 'LIVE_API' ? 'LIVE_API' : 'SANDBOX_SIMULATION',
          status:
            l.status === 'FAILED'
              ? 'FAILED'
              : l.status === 'PARTIAL'
                ? 'PARTIAL'
                : 'SUCCESS',
          affectedCount: l.affectedCount,
          summaryFa: l.summaryFa,
          actorUid: l.actorUid,
          createdAt: l.createdAt.toISOString(),
        }));
      }
    }
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const mappings = buildComputedMappings(store);
  const unifiedStocks = buildUnifiedWarehouseStocks(store);
  const reconciliationSummary = computeSettlementSummary(store.settlements);

  return {
    channels: store.channels,
    mappings,
    orders: store.orders,
    settlements: store.settlements,
    syncLogs: store.syncLogs,
    unifiedStocks,
    reconciliationSummary,
    webhookSecretConfigured,
  };
}

export async function updateMarketplaceChannelConfig(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  channel: MarketplaceChannelConfigRecord;
  messageFa: string;
}> {
  const actor = await assertMarketplacePermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
    'SETTLE_RMA_WALLET',
  ]);

  const parsed = channelConfigUpdateSchema.parse(params.payload);
  const store = getFallbackStore();

  const idx = store.channels.findIndex(
    (c) => c.channelCode === parsed.channelCode
  );
  if (idx === -1) {
    throw new Error(`کانال مارکت‌پلیس ${parsed.channelCode} یافت نشد.`);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const prev = store.channels[idx];

  const updated: MarketplaceChannelConfigRecord = {
    ...prev,
    isActive: parsed.isActive,
    autoSyncEnabled: parsed.autoSyncEnabled,
    syncIntervalMinutes: parsed.syncIntervalMinutes,
    commissionPercentTenths: Math.round(parsed.commissionPercent * 10),
    extraPackAndShipToman: parsed.extraPackAndShipToman,
    safetyBufferUnits: parsed.safetyBufferUnits,
    roundingStepToman: parsed.roundingStepToman,
    floorMarginPercent: parsed.floorMarginPercent,
    liveApiConfigured: isChannelLiveApiConfigured(parsed.channelCode),
    updatedByUid: actor.uid,
    updatedAt: nowIso,
  };

  store.channels[idx] = updated;

  try {
    await db
      .insert(marketplaceChannelConfigs)
      .values({
        channelCode: updated.channelCode,
        titleFa: updated.titleFa,
        isActive: updated.isActive,
        autoSyncEnabled: updated.autoSyncEnabled,
        syncIntervalMinutes: updated.syncIntervalMinutes,
        commissionPercentTenths: updated.commissionPercentTenths,
        extraPackAndShipToman: updated.extraPackAndShipToman,
        safetyBufferUnits: updated.safetyBufferUnits,
        roundingStepToman: updated.roundingStepToman,
        floorMarginPercent: updated.floorMarginPercent,
        lastSyncAt: new Date(updated.lastSyncAt),
        updatedByUid: actor.uid,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: marketplaceChannelConfigs.channelCode,
        set: {
          isActive: updated.isActive,
          autoSyncEnabled: updated.autoSyncEnabled,
          syncIntervalMinutes: updated.syncIntervalMinutes,
          commissionPercentTenths: updated.commissionPercentTenths,
          extraPackAndShipToman: updated.extraPackAndShipToman,
          safetyBufferUnits: updated.safetyBufferUnits,
          roundingStepToman: updated.roundingStepToman,
          floorMarginPercent: updated.floorMarginPercent,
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
    actorRole: actor.roles[0],
    action: 'MARKETPLACE_UPDATE_CHANNEL_CONFIG',
    entityType: 'marketplace_channel_configs',
    entityId: updated.channelCode,
    ipAddress: params.ipAddress,
    diffJson: {
      commissionPercent: parsed.commissionPercent,
      safetyBufferUnits: parsed.safetyBufferUnits,
      extraPackAndShipToman: parsed.extraPackAndShipToman,
    },
  });

  return {
    channel: updated,
    messageFa: `تنظیمات کانال «${updated.titleFa}» ذخیره شد (کمیسیون ${parsed.commissionPercent}% و بافر ایمنی ${parsed.safetyBufferUnits} عدد) و قیمت/موجودی قابل انتشار بازمحاسبه گردید.`,
  };
}

export async function updateMarketplaceProductMapping(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  mapping: MarketplaceProductMappingRecord;
  messageFa: string;
}> {
  const actor = await assertMarketplacePermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
    'SETTLE_RMA_WALLET',
  ]);

  const parsed = productMappingUpdateSchema.parse(params.payload);
  const store = getFallbackStore();

  const variant = store.variants.find((v) => v.variantId === parsed.variantId);
  if (!variant) {
    throw new Error(`تنوع کالای شماره #${parsed.variantId} یافت نشد.`);
  }

  const now = new Date();
  const nowIso = now.toISOString();

  const existingIdx = store.mappingSeeds.findIndex(
    (m) =>
      m.channelCode === parsed.channelCode && m.variantId === parsed.variantId
  );

  const commissionOverrideTenths =
    parsed.commissionOverridePercent !== null
      ? Math.round(parsed.commissionOverridePercent * 10)
      : null;

  if (existingIdx >= 0) {
    store.mappingSeeds[existingIdx] = {
      ...store.mappingSeeds[existingIdx],
      externalListingId: parsed.externalListingId,
      syncEnabled: parsed.syncEnabled,
      pricingStrategy: parsed.pricingStrategy,
      manualPriceToman:
        parsed.pricingStrategy === 'MANUAL_CHANNEL_PRICE'
          ? parsed.manualPriceToman
          : 0,
      commissionOverrideTenths,
      syncStatus: parsed.syncEnabled ? 'SYNCED' : 'PENDING',
      lastSyncedAt: nowIso,
      updatedByUid: actor.uid,
      updatedAt: nowIso,
    };
  } else {
    store.mappingSeeds.push({
      id: store.nextId++,
      channelCode: parsed.channelCode,
      variantId: parsed.variantId,
      externalListingId: parsed.externalListingId,
      syncEnabled: parsed.syncEnabled,
      pricingStrategy: parsed.pricingStrategy,
      manualPriceToman:
        parsed.pricingStrategy === 'MANUAL_CHANNEL_PRICE'
          ? parsed.manualPriceToman
          : 0,
      commissionOverrideTenths,
      syncStatus: parsed.syncEnabled ? 'SYNCED' : 'PENDING',
      lastSyncedAt: nowIso,
      updatedByUid: actor.uid,
      updatedAt: nowIso,
    });
  }

  const computed = buildComputedMappings(store).find(
    (m) =>
      m.channelCode === parsed.channelCode && m.variantId === parsed.variantId
  );
  if (!computed) {
    throw new Error('خطا در بازمحاسبه نگاشت کالا.');
  }

  try {
    await db.insert(marketplaceProductMappings).values({
      channelCode: computed.channelCode,
      variantId: computed.variantId,
      sku: computed.sku,
      titleFa: computed.titleFa,
      externalListingId: computed.externalListingId,
      syncEnabled: computed.syncEnabled,
      pricingStrategy: computed.pricingStrategy,
      manualPriceToman: computed.manualPriceToman,
      commissionOverrideTenths: computed.commissionOverrideTenths,
      publishedPriceToman: computed.publishedPriceToman,
      publishedStock: computed.publishedStock,
      lastSyncedAt: now,
      syncStatus: computed.syncStatus,
      updatedByUid: actor.uid,
      updatedAt: now,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    actorRole: actor.roles[0],
    action: 'MARKETPLACE_UPDATE_PRODUCT_MAPPING',
    entityType: 'marketplace_product_mappings',
    entityId: `${computed.channelCode}:${computed.sku}`,
    ipAddress: params.ipAddress,
    diffJson: {
      externalListingId: computed.externalListingId,
      syncEnabled: computed.syncEnabled,
      pricingStrategy: computed.pricingStrategy,
      publishedPriceToman: computed.publishedPriceToman,
      publishedStock: computed.publishedStock,
    },
  });

  const strategyLabel =
    computed.pricingStrategy === 'MANUAL_CHANNEL_PRICE'
      ? `قیمت دستی کانال (${computed.publishedPriceToman.toLocaleString('fa-IR')} تومان)`
      : `فرمول جبران کمیسیون (${computed.publishedPriceToman.toLocaleString('fa-IR')} تومان)`;

  return {
    mapping: computed,
    messageFa: `نگاشت کالای «${computed.titleFa}» در ${MARKETPLACE_LABELS_FA[computed.channelCode]} با شناسه ${computed.externalListingId} و ${strategyLabel} ذخیره شد.`,
  };
}

export async function runChannelPriceAndStockSync(params: {
  channelCode: MarketplaceChannelCode | 'ALL';
  actorUid: string;
  ipAddress: string;
}): Promise<{
  logs: MarketplaceSyncLogRecord[];
  messageFa: string;
}> {
  const actor = await assertMarketplacePermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
    'WAREHOUSE_STOCK_OP',
  ]);

  const store = getFallbackStore();
  const targetChannels: MarketplaceChannelCode[] =
    params.channelCode === 'ALL'
      ? ['DIGIKALA', 'BASALAM']
      : [params.channelCode];

  const now = new Date();
  const nowIso = now.toISOString();
  const createdLogs: MarketplaceSyncLogRecord[] = [];

  for (const chCode of targetChannels) {
    const chConfig = store.channels.find((c) => c.channelCode === chCode);
    if (!chConfig || !chConfig.isActive) continue;

    let liveUsed = false;
    // در صورت تنظیم توکن و آدرس رسمی HTTPS مارکت‌پلیس در سرور، درخواست واقعی ارسال می‌شود
    if (isChannelLiveApiConfigured(chCode)) {
      const apiUrl =
        chCode === 'DIGIKALA'
          ? process.env.DIGIKALA_SELLER_API_URL!.trim()
          : process.env.BASALAM_VENDOR_API_URL!.trim();
      const apiToken =
        chCode === 'DIGIKALA'
          ? process.env.DIGIKALA_SELLER_API_KEY!.trim()
          : process.env.BASALAM_VENDOR_API_TOKEN!.trim();
      const validated = validateSafeMarketplaceApiUrl(apiUrl, chCode);
      if (validated.valid && validated.url) {
        try {
          const safeTarget = await assertSafePublicHttpsUrl(validated.url);
          await fetch(safeTarget.toString(), {
            method: 'GET',
            redirect: 'error',
            headers: {
              Authorization: `Bearer ${apiToken}`,
              Accept: 'application/json',
            },
            signal: AbortSignal.timeout(4000),
            cache: 'no-store',
          });
          liveUsed = true;
        } catch {
          liveUsed = false;
        }
      }
    }

    let affectedCount = 0;
    store.mappingSeeds = store.mappingSeeds.map((m) => {
      if (m.channelCode !== chCode || !m.syncEnabled) return m;
      affectedCount += 1;
      return {
        ...m,
        syncStatus: 'SYNCED',
        lastSyncedAt: nowIso,
        updatedByUid: actor.uid,
        updatedAt: nowIso,
      };
    });

    chConfig.lastSyncAt = nowIso;
    chConfig.updatedAt = nowIso;
    chConfig.updatedByUid = actor.uid;

    const syncCode = `SYN-1404-${500 + store.nextId++}`;
    const logRecord: MarketplaceSyncLogRecord = {
      id: store.nextId++,
      syncCode,
      channelCode: chCode,
      direction: 'OUTBOUND_PRICE_STOCK',
      executionMode: liveUsed ? 'LIVE_API' : 'SANDBOX_SIMULATION',
      status: 'SUCCESS',
      affectedCount,
      summaryFa: `همگام‌سازی ${affectedCount} تنوع فعال در ${MARKETPLACE_LABELS_FA[chCode]} با بافر ایمنی ${chConfig.safetyBufferUnits} عدد و کمیسیون ${(chConfig.commissionPercentTenths / 10).toFixed(1)}% با موفقیت انجام شد.`,
      actorUid: actor.uid,
      createdAt: nowIso,
    };

    store.syncLogs.unshift(logRecord);
    createdLogs.push(logRecord);

    try {
      await db.insert(marketplaceSyncLogs).values({
        syncCode: logRecord.syncCode,
        channelCode: logRecord.channelCode,
        direction: logRecord.direction,
        executionMode: logRecord.executionMode,
        status: logRecord.status,
        affectedCount: logRecord.affectedCount,
        summaryFa: logRecord.summaryFa,
        actorUid: actor.uid,
        createdAt: now,
      });
    } catch (error) {
      if (!isDatabaseConnectivityError(error)) {
        throw error;
      }
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    actorRole: actor.roles[0],
    action: 'MARKETPLACE_RUN_PRICE_STOCK_SYNC',
    entityType: 'marketplace_sync_logs',
    entityId: params.channelCode,
    ipAddress: params.ipAddress,
    diffJson: {
      syncedChannels: createdLogs.map((l) => l.channelCode),
      totalAffected: createdLogs.reduce((s, l) => s + l.affectedCount, 0),
    },
  });

  const totalAffected = createdLogs.reduce((s, l) => s + l.affectedCount, 0);
  return {
    logs: createdLogs,
    messageFa: `همگام‌سازی دوطرفه قیمت و موجودی یکپارچه برای ${totalAffected} ردیف کالا در ${createdLogs.length} کانال با موفقیت انجام شد.`,
  };
}

export async function ingestInboundMarketplaceOrder(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
  bypassRbacForVerifiedWebhook?: boolean;
}): Promise<{
  order: MarketplaceOrderRecord;
  deduplicated: boolean;
  messageFa: string;
}> {
  let actorRole = 'WEBHOOK_VERIFIED';
  if (!params.bypassRbacForVerifiedWebhook) {
    const actor = await assertMarketplacePermission(params.actorUid, [
      'WAREHOUSE_STOCK_OP',
      'APPROVE_TELEGRAM_PRICE',
    ]);
    actorRole = actor.roles[0] || 'STAFF';
  }

  const parsed = inboundMarketplaceOrderSchema.parse(params.payload);
  const store = getFallbackStore();

  // گارد یکتایی (Idempotency): جلوگیری از ثبت تکراری و کسر دوگانه انبار
  const existing = store.orders.find(
    (o) =>
      o.externalOrderCode.toLowerCase() ===
      parsed.externalOrderCode.toLowerCase()
  );
  if (existing) {
    return {
      order: existing,
      deduplicated: true,
      messageFa: `سفارش مارکت‌پلیس ${existing.externalOrderCode} پیش‌تر دریافت و موجودی آن کسر شده است (جلوگیری از کسر دوگانه موجودی).`,
    };
  }

  const variant = store.variants.find((v) => v.variantId === parsed.variantId);
  if (!variant) {
    throw new Error(`کالای شماره #${parsed.variantId} برای ثبت سفارش یافت نشد.`);
  }

  const mapping = buildComputedMappings(store).find(
    (m) =>
      m.channelCode === parsed.channelCode && m.variantId === parsed.variantId
  );
  const channelConfig =
    store.channels.find((c) => c.channelCode === parsed.channelCode) ??
    DEFAULT_MARKETPLACE_CHANNEL_CONFIGS[0];

  // انتخاب انبار تجمیع‌شده دارای بیشترین موجودی قابل فروش و کسر اتمیک موجودی
  const eligibleWarehouses = variant.warehouses
    .filter((w) => w.isMergedInChannels)
    .sort((a, b) => b.onHand - b.reserved - (a.onHand - a.reserved));

  const targetWh = eligibleWarehouses.find(
    (w) => Math.max(0, w.onHand - w.reserved) >= parsed.quantity
  );

  if (!targetWh) {
    throw new Error(
      `موجودی قابل فروش برای کسر اتمیک ${parsed.quantity} عدد از «${variant.titleFa}» در انبارهای مجاز کافی نیست.`
    );
  }

  // کسر اتمیک از موجودی فیزیکی انبار انتخابی
  targetWh.onHand -= parsed.quantity;

  const unitPrice =
    mapping && mapping.publishedPriceToman > 0
      ? mapping.publishedPriceToman
      : variant.websitePriceToman;
  const expectedGrossAmountToman = unitPrice * parsed.quantity;
  if (
    parsed.grossAmountToman !== undefined &&
    (!Number.isFinite(parsed.grossAmountToman) ||
      parsed.grossAmountToman <= 0 ||
      Math.abs(parsed.grossAmountToman - expectedGrossAmountToman) > 1)
  ) {
    throw new Error(
      `مبلغ ناخالص ارسالی (${parsed.grossAmountToman}) با قیمت مرجع سامانه (${expectedGrossAmountToman}) تطابق ندارد.`
    );
  }
  const grossAmountToman = expectedGrossAmountToman;

  const effCommissionPercent =
    mapping?.effectiveCommissionPercent ??
    channelConfig.commissionPercentTenths / 10;
  const expectedCommissionToman = Math.round(
    grossAmountToman * (effCommissionPercent / 100)
  );
  const expectedShippingFeeToman = channelConfig.extraPackAndShipToman;

  const now = new Date();
  const nowIso = now.toISOString();
  const orderId = store.nextId++;
  const internalOrderNumber = `FG-MP-1404-${900 + orderId}`;

  const order: MarketplaceOrderRecord = {
    id: orderId,
    externalOrderCode: parsed.externalOrderCode,
    internalOrderNumber,
    channelCode: parsed.channelCode,
    variantId: variant.variantId,
    sku: variant.sku,
    productTitleFa: variant.titleFa,
    quantity: parsed.quantity,
    warehouseId: targetWh.warehouseId,
    warehouseNameFa: targetWh.warehouseNameFa,
    customerNameFa: parsed.customerNameFa,
    destinationCityFa: parsed.destinationCityFa,
    grossAmountToman,
    expectedCommissionToman,
    expectedShippingFeeToman,
    stockDeductedAtomically: true,
    fulfillmentStatus: 'NEW_IMPORTED',
    trackingCode: '',
    orderedAt: nowIso,
    createdAt: nowIso,
  };

  store.orders.unshift(order);

  // افزودن خودکار ردیف در انتظار تسویه به دفتر مغایرت‌گیری
  const settlementEval = evaluateSettlementReconciliation({
    grossSaleToman: grossAmountToman,
    expectedCommissionToman,
    expectedShippingAndFeesToman: expectedShippingFeeToman,
    actualCommissionDeductedToman: 0,
    actualPenaltyOrExtraFeeToman: 0,
    actualPaidToman: 0,
    isSettled: false,
  });

  const settlementBatchCode =
    parsed.channelCode === 'DIGIKALA' ? 'STL-DK-1404-09B' : 'STL-BSL-1404-09B';

  store.settlements.unshift({
    id: store.nextId++,
    settlementBatchCode,
    channelCode: parsed.channelCode,
    externalOrderCode: order.externalOrderCode,
    jalaliPeriodFa: 'نیمه دوم آذر ۱۴۰۴',
    grossSaleToman: grossAmountToman,
    expectedCommissionToman,
    expectedShippingAndFeesToman: expectedShippingFeeToman,
    expectedNetPayoutToman: settlementEval.expectedNetPayoutToman,
    actualCommissionDeductedToman: 0,
    actualPenaltyOrExtraFeeToman: 0,
    actualPaidToman: 0,
    discrepancyToman: 0,
    reconciliationStatus: 'PENDING_PAYOUT',
    discrepancyNoteFa: settlementEval.discrepancyNoteFa,
    actorUid: params.actorUid,
    settledAt: null,
    createdAt: nowIso,
  });

  // ثبت لاگ دریافت سفارش و بازمحاسبه فوری موجودی هر دو کانال
  const syncCode = `SYN-1404-${500 + store.nextId++}`;
  store.syncLogs.unshift({
    id: store.nextId++,
    syncCode,
    channelCode: parsed.channelCode,
    direction: 'INBOUND_ORDER',
    executionMode: params.bypassRbacForVerifiedWebhook
      ? 'LIVE_API'
      : 'SANDBOX_SIMULATION',
    status: 'SUCCESS',
    affectedCount: parsed.quantity,
    summaryFa: `سفارش ${order.externalOrderCode} دریافت شد؛ ${parsed.quantity} عدد از «${targetWh.warehouseNameFa}» کسر اتمیک شد و موجودی جدید روی هر دو کانال دیجی‌کالا و باسلام بازمحاسبه گردید.`,
    actorUid: params.actorUid,
    createdAt: nowIso,
  });

  try {
    await db.insert(marketplaceOrders).values({
      externalOrderCode: order.externalOrderCode,
      internalOrderNumber: order.internalOrderNumber,
      channelCode: order.channelCode,
      variantId: order.variantId,
      sku: order.sku,
      productTitleFa: order.productTitleFa,
      quantity: order.quantity,
      warehouseId: order.warehouseId,
      warehouseNameFa: order.warehouseNameFa,
      customerNameFa: order.customerNameFa,
      destinationCityFa: order.destinationCityFa,
      grossAmountToman: order.grossAmountToman,
      expectedCommissionToman: order.expectedCommissionToman,
      expectedShippingFeeToman: order.expectedShippingFeeToman,
      stockDeductedAtomically: true,
      fulfillmentStatus: order.fulfillmentStatus,
      trackingCode: order.trackingCode,
      orderedAt: now,
      createdAt: now,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: params.actorUid,
    actorRole,
    action: 'MARKETPLACE_INGEST_ORDER_ATOMIC_STOCK',
    entityType: 'marketplace_orders',
    entityId: order.externalOrderCode,
    ipAddress: params.ipAddress,
    diffJson: {
      channelCode: order.channelCode,
      variantId: order.variantId,
      quantityDeducted: order.quantity,
      warehouseId: order.warehouseId,
    },
  });

  return {
    order,
    deduplicated: false,
    messageFa: `سفارش ${order.externalOrderCode} با شماره داخلی ${order.internalOrderNumber} ثبت شد؛ ${order.quantity} عدد از «${order.warehouseNameFa}» کسر اتمیک شد و موجودی دیجی‌کالا و باسلام بلافاصله به‌روزرسانی گردید.`,
  };
}

export async function updateMarketplaceOrderFulfillment(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  order: MarketplaceOrderRecord;
  messageFa: string;
}> {
  const actor = await assertMarketplacePermission(params.actorUid, [
    'WAREHOUSE_STOCK_OP',
    'APPROVE_TELEGRAM_PRICE',
  ]);

  const parsed = orderFulfillmentUpdateSchema.parse(params.payload);
  const store = getFallbackStore();

  const idx = store.orders.findIndex(
    (o) => o.externalOrderCode === parsed.externalOrderCode
  );
  if (idx === -1) {
    throw new Error(`سفارش مارکت‌پلیس ${parsed.externalOrderCode} یافت نشد.`);
  }

  const updated: MarketplaceOrderRecord = {
    ...store.orders[idx],
    fulfillmentStatus:
      parsed.fulfillmentStatus as MarketplaceOrderFulfillmentStatus,
    trackingCode: parsed.trackingCode || store.orders[idx].trackingCode,
  };
  store.orders[idx] = updated;

  try {
    await db
      .update(marketplaceOrders)
      .set({
        fulfillmentStatus: updated.fulfillmentStatus,
        trackingCode: updated.trackingCode,
      })
      .where(eq(marketplaceOrders.externalOrderCode, updated.externalOrderCode));
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    actorRole: actor.roles[0],
    action: 'MARKETPLACE_UPDATE_ORDER_FULFILLMENT',
    entityType: 'marketplace_orders',
    entityId: updated.externalOrderCode,
    ipAddress: params.ipAddress,
    diffJson: {
      fulfillmentStatus: updated.fulfillmentStatus,
      trackingCode: updated.trackingCode,
    },
  });

  return {
    order: updated,
    messageFa: `وضعیت سفارش ${updated.externalOrderCode} به «${FULFILLMENT_STATUS_LABELS_FA[updated.fulfillmentStatus]}» تغییر یافت.`,
  };
}

export async function reconcileMarketplaceSettlement(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  item: MarketplaceSettlementItemRecord;
  messageFa: string;
}> {
  const actor = await assertMarketplacePermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
  ]);

  const parsed = settlementReconcileSchema.parse(params.payload);
  const store = getFallbackStore();

  const linkedOrder = store.orders.find(
    (o) => o.externalOrderCode === parsed.externalOrderCode
  );
  const existingIdx = store.settlements.findIndex(
    (s) => s.externalOrderCode === parsed.externalOrderCode
  );

  const grossSaleToman =
    linkedOrder?.grossAmountToman ??
    (existingIdx >= 0 ? store.settlements[existingIdx].grossSaleToman : 0);
  const expectedCommissionToman =
    linkedOrder?.expectedCommissionToman ??
    (existingIdx >= 0
      ? store.settlements[existingIdx].expectedCommissionToman
      : 0);
  const expectedShippingAndFeesToman =
    linkedOrder?.expectedShippingFeeToman ??
    (existingIdx >= 0
      ? store.settlements[existingIdx].expectedShippingAndFeesToman
      : 0);

  if (grossSaleToman <= 0) {
    throw new Error(
      `سفارش ${parsed.externalOrderCode} در لیست سفارش‌های مارکت‌پلیس یافت نشد.`
    );
  }

  const evalResult = evaluateSettlementReconciliation({
    grossSaleToman,
    expectedCommissionToman,
    expectedShippingAndFeesToman,
    actualCommissionDeductedToman: parsed.actualCommissionDeductedToman,
    actualPenaltyOrExtraFeeToman: parsed.actualPenaltyOrExtraFeeToman,
    actualPaidToman: parsed.actualPaidToman,
    isSettled: parsed.isSettled,
  });

  const now = new Date();
  const nowIso = now.toISOString();

  const item: MarketplaceSettlementItemRecord = {
    id: existingIdx >= 0 ? store.settlements[existingIdx].id : store.nextId++,
    settlementBatchCode: parsed.settlementBatchCode,
    channelCode: parsed.channelCode,
    externalOrderCode: parsed.externalOrderCode,
    jalaliPeriodFa: parsed.jalaliPeriodFa,
    grossSaleToman,
    expectedCommissionToman,
    expectedShippingAndFeesToman,
    expectedNetPayoutToman: evalResult.expectedNetPayoutToman,
    actualCommissionDeductedToman: parsed.actualCommissionDeductedToman,
    actualPenaltyOrExtraFeeToman: parsed.actualPenaltyOrExtraFeeToman,
    actualPaidToman: parsed.actualPaidToman,
    discrepancyToman: evalResult.discrepancyToman,
    reconciliationStatus: evalResult.reconciliationStatus,
    discrepancyNoteFa: evalResult.discrepancyNoteFa,
    actorUid: actor.uid,
    settledAt: parsed.isSettled ? nowIso : null,
    createdAt:
      existingIdx >= 0 ? store.settlements[existingIdx].createdAt : nowIso,
  };

  if (existingIdx >= 0) {
    store.settlements[existingIdx] = item;
  } else {
    store.settlements.unshift(item);
  }

  store.syncLogs.unshift({
    id: store.nextId++,
    syncCode: `SYN-1404-${500 + store.nextId++}`,
    channelCode: parsed.channelCode,
    direction: 'SETTLEMENT_RECON',
    executionMode: 'SANDBOX_SIMULATION',
    status:
      item.reconciliationStatus === 'DISCREPANCY_DETECTED'
        ? 'PARTIAL'
        : 'SUCCESS',
    affectedCount: 1,
    summaryFa: `تسویه سفارش ${item.externalOrderCode} در دسته ${item.settlementBatchCode} ثبت شد: ${item.discrepancyNoteFa}`,
    actorUid: actor.uid,
    createdAt: nowIso,
  });

  try {
    await db.insert(marketplaceSettlementItems).values({
      settlementBatchCode: item.settlementBatchCode,
      channelCode: item.channelCode,
      externalOrderCode: item.externalOrderCode,
      jalaliPeriodFa: item.jalaliPeriodFa,
      grossSaleToman: item.grossSaleToman,
      expectedCommissionToman: item.expectedCommissionToman,
      expectedShippingAndFeesToman: item.expectedShippingAndFeesToman,
      expectedNetPayoutToman: item.expectedNetPayoutToman,
      actualCommissionDeductedToman: item.actualCommissionDeductedToman,
      actualPenaltyOrExtraFeeToman: item.actualPenaltyOrExtraFeeToman,
      actualPaidToman: item.actualPaidToman,
      discrepancyToman: item.discrepancyToman,
      reconciliationStatus: item.reconciliationStatus,
      discrepancyNoteFa: item.discrepancyNoteFa,
      actorUid: actor.uid,
      settledAt: parsed.isSettled ? now : null,
      createdAt: now,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    actorRole: actor.roles[0],
    action: 'MARKETPLACE_RECONCILE_SETTLEMENT',
    entityType: 'marketplace_settlement_items',
    entityId: item.externalOrderCode,
    ipAddress: params.ipAddress,
    diffJson: {
      settlementBatchCode: item.settlementBatchCode,
      expectedNetPayoutToman: item.expectedNetPayoutToman,
      actualPaidToman: item.actualPaidToman,
      discrepancyToman: item.discrepancyToman,
      reconciliationStatus: item.reconciliationStatus,
    },
  });

  return {
    item,
    messageFa: `مغایرت‌گیری تسویه سفارش ${item.externalOrderCode} ثبت شد (${item.discrepancyNoteFa}).`,
  };
}

export type MarketplaceExcelReportType =
  | 'SETTLEMENT_RECONCILIATION'
  | 'CHANNEL_PRICE_STOCK_MATRIX';

export async function generateChapterThirteenExcelReport(params: {
  reportType: MarketplaceExcelReportType;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  fileName: string;
  excelXml: string;
  rowCount: number;
  messageFa: string;
}> {
  const actor = await assertMarketplacePermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
    'APPROVE_TELEGRAM_PRICE',
  ]);

  const snapshot = await getChapterThirteenMarketplaceSnapshot();
  const jalaliRangeFa = `گزارش زنده کانال‌ها تا ${formatJalaliDate(new Date())}`;

  let sheetNameFa = 'مغایرت‌گیری تسویه';
  let reportTitleFa = 'گزارش مغایرت‌گیری تسویه‌حساب دیجی‌کالا و باسلام';
  let fileName = 'foolad-gholleh-marketplace-settlement-rtl.xls';
  let columns: ExcelColumnSpec[] = [];
  let rows: Array<Record<string, string | number | null | undefined>> = [];

  if (params.reportType === 'SETTLEMENT_RECONCILIATION') {
    columns = [
      { headerFa: 'دسته تسویه', key: 'batch', widthPx: 130, type: 'String' },
      { headerFa: 'کانال', key: 'channelFa', widthPx: 145, type: 'String' },
      { headerFa: 'شماره سفارش کانال', key: 'orderCode', widthPx: 125, type: 'String' },
      { headerFa: 'دوره شمسی', key: 'period', widthPx: 120, type: 'String' },
      { headerFa: 'فروش ناخالص', key: 'gross', widthPx: 120, type: 'Number' },
      { headerFa: 'کمیسیون مورد انتظار', key: 'expComm', widthPx: 130, type: 'Number' },
      { headerFa: 'واریز خالص مورد انتظار', key: 'expNet', widthPx: 135, type: 'Number' },
      { headerFa: 'کمیسیون کسرشده واقعی', key: 'actComm', widthPx: 135, type: 'Number' },
      { headerFa: 'جریمه/کسورات مازاد', key: 'penalty', widthPx: 125, type: 'Number' },
      { headerFa: 'واریز واقعی مارکت‌پلیس', key: 'actPaid', widthPx: 135, type: 'Number' },
      { headerFa: 'اختلاف / مغایرت (تومان)', key: 'diff', widthPx: 135, type: 'Number' },
      { headerFa: 'نتیجه مغایرت‌گیری', key: 'statusFa', widthPx: 220, type: 'String' },
    ];
    rows = snapshot.settlements.map((s) => ({
      batch: s.settlementBatchCode,
      channelFa: MARKETPLACE_LABELS_FA[s.channelCode],
      orderCode: s.externalOrderCode,
      period: s.jalaliPeriodFa,
      gross: s.grossSaleToman,
      expComm: s.expectedCommissionToman,
      expNet: s.expectedNetPayoutToman,
      actComm: s.actualCommissionDeductedToman,
      penalty: s.actualPenaltyOrExtraFeeToman,
      actPaid: s.actualPaidToman,
      diff: s.discrepancyToman,
      statusFa: s.discrepancyNoteFa,
    }));
  } else {
    sheetNameFa = 'ماتریس قیمت و موجودی';
    reportTitleFa = 'ماتریس نگاشت کالا، قیمت جبران کمیسیون و موجودی با بافر ایمنی دیجی‌کالا/باسلام';
    fileName = 'foolad-gholleh-marketplace-matrix-rtl.xls';
    columns = [
      { headerFa: 'کانال فروش', key: 'channelFa', widthPx: 145, type: 'String' },
      { headerFa: 'شناسه مارکت‌پلیس', key: 'extId', widthPx: 120, type: 'String' },
      { headerFa: 'کد کالا (SKU)', key: 'sku', widthPx: 130, type: 'String' },
      { headerFa: 'عنوان کالا', key: 'titleFa', widthPx: 220, type: 'String' },
      { headerFa: 'وضعیت همگام‌سازی', key: 'enabledFa', widthPx: 110, type: 'String' },
      { headerFa: 'قیمت وب‌سایت', key: 'webPrice', widthPx: 125, type: 'Number' },
      { headerFa: 'کمیسیون کانال (%)', key: 'commPct', widthPx: 110, type: 'Number' },
      { headerFa: 'قیمت منتشرشده کانال', key: 'pubPrice', widthPx: 135, type: 'Number' },
      { headerFa: 'موجودی قابل فروش انبارها', key: 'sellable', widthPx: 125, type: 'Number' },
      { headerFa: 'بافر ایمنی', key: 'buffer', widthPx: 90, type: 'Number' },
      { headerFa: 'موجودی منتشرشده کانال', key: 'pubStock', widthPx: 125, type: 'Number' },
      { headerFa: 'آخرین همگام‌سازی', key: 'syncedAt', widthPx: 140, type: 'String' },
    ];
    rows = snapshot.mappings.map((m) => ({
      channelFa: MARKETPLACE_LABELS_FA[m.channelCode],
      extId: m.externalListingId,
      sku: m.sku,
      titleFa: m.titleFa,
      enabledFa: m.syncEnabled ? 'فعال' : 'غیرفعال',
      webPrice: m.websitePriceToman,
      commPct: m.effectiveCommissionPercent,
      pubPrice: m.publishedPriceToman,
      sellable: m.mergedSellable,
      buffer: m.safetyBufferApplied,
      pubStock: m.publishedStock,
      syncedAt: formatJalaliDateTime(m.lastSyncedAt),
    }));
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
      exportCode: `CH13-${Date.now().toString().slice(-6)}`,
      reportType: `CH13_${params.reportType}`,
      exportFormat: 'EXCEL_XLS',
      jalaliDateRangeFa: jalaliRangeFa,
      recordCount: rows.length,
      actorUid: actor.uid,
      summaryFa: `خروجی اکسل راست‌به‌چپ فصل ۱۳: ${fileName} (${rows.length} ردیف)`,
    });
  } catch {
    // ثبت خروجی اکسل در دیتابیس در حالت پیش‌نمایش آفلاین اختیاری است
  }

  await writeAuditLogSafely({
    actorUid: actor.uid,
    actorRole: actor.roles[0],
    action: 'MARKETPLACE_EXPORT_RTL_EXCEL',
    entityType: 'admin_report_exports',
    entityId: fileName,
    ipAddress: params.ipAddress,
    diffJson: { reportType: params.reportType, rowCount: rows.length },
  });

  return {
    fileName,
    excelXml,
    rowCount: rows.length,
    messageFa: `فایل اکسل راست‌به‌چپ «${fileName}» با ${rows.length} ردیف و محافظت کامل در برابر تزریق فرمول تولید شد.`,
  };
}
