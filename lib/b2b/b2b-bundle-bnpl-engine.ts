import { z } from 'zod';
import {
  validateIranianMobile,
  validateIranianNationalCode,
  validateIranianSheba,
} from '../validators/iranian-zod.ts';

export type B2bTierLevel = 'BRONZE' | 'SILVER' | 'GOLD';
export type B2bVerificationStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';
export type B2bPaymentMode =
  | 'CASH_TRANSFER'
  | 'INTERNAL_B2B_CREDIT'
  | 'BNPL_INSTALLMENT';
export type ProformaStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'CONVERTED_TO_ORDER'
  | 'EXPIRED';
export type BundlePricingMode = 'SUM_MINUS_PERCENT' | 'FIXED_BUNDLE_PRICE';
export type BnplGatewayCode =
  | 'SNAPP_PAY'
  | 'TARA'
  | 'DIGIPAY'
  | 'INTERNAL_B2B_CREDIT';
export type BnplTxStatus =
  | 'PENDING_GATEWAY'
  | 'APPROVED_ACTIVE'
  | 'SETTLED'
  | 'CANCELLED';
export type InstallmentStatus = 'UPCOMING' | 'PAID' | 'OVERDUE';

export const B2B_TIER_LABELS_FA: Record<B2bTierLevel, string> = {
  BRONZE: 'برنزی (همکار پایه)',
  SILVER: 'نقره‌ای (نماینده فروش)',
  GOLD: 'طلایی (پخش و عمده‌فروش کل)',
};

export const B2B_STATUS_LABELS_FA: Record<B2bVerificationStatus, string> = {
  PENDING: 'در انتظار تایید مدارک',
  APPROVED: 'تاییدشده و فعال',
  SUSPENDED: 'تعلیق‌شده',
};

export const BNPL_GATEWAY_CATALOG: Record<
  BnplGatewayCode,
  {
    code: BnplGatewayCode;
    titleFa: string;
    subtitleFa: string;
    defaultInstallments: number;
    defaultDownPaymentPercent: number;
    defaultFeePercentTenths: number; // e.g., 25 => 2.5%
    allowedInstallmentCounts: number[];
    allowedHostSuffix: string | null;
  }
> = {
  SNAPP_PAY: {
    code: 'SNAPP_PAY',
    titleFa: 'سرویس اعتباری اسنپ‌پی (SnappPay)',
    subtitleFa: 'پرداخت ۴ قسطه بدون ضامن یا ۶ تا ۱۲ قسطه اعتباری',
    defaultInstallments: 4,
    defaultDownPaymentPercent: 25,
    defaultFeePercentTenths: 0,
    allowedInstallmentCounts: [4, 6, 12],
    allowedHostSuffix: 'snapppay.ir',
  },
  TARA: {
    code: 'TARA',
    titleFa: 'کیف پول اعتباری تارا (Tara)',
    subtitleFa: 'خرید اقساطی ۲ تا ۶ ماهه ویژه مشتریان سازمانی و خرد',
    defaultInstallments: 4,
    defaultDownPaymentPercent: 20,
    defaultFeePercentTenths: 15, // 1.5%
    allowedInstallmentCounts: [2, 3, 4, 6],
    allowedHostSuffix: 'tara-club.ir',
  },
  DIGIPAY: {
    code: 'DIGIPAY',
    titleFa: 'وام و اقساط دیجی‌پی (DigiPay)',
    subtitleFa: 'پرداخت اعتباری ۴ تا ۱۲ ماهه با تایید لحظه‌ای کیف اعتبار',
    defaultInstallments: 6,
    defaultDownPaymentPercent: 15,
    defaultFeePercentTenths: 30, // 3.0%
    allowedInstallmentCounts: [4, 6, 9, 12],
    allowedHostSuffix: 'mydigipay.com',
  },
  INTERNAL_B2B_CREDIT: {
    code: 'INTERNAL_B2B_CREDIT',
    titleFa: 'خط اعتبار داخلی همکاران (B2B Credit)',
    subtitleFa: 'خرید نسیه مدت‌دار در سقف اعتبار مصوب با جدول سررسید اقساط',
    defaultInstallments: 3,
    defaultDownPaymentPercent: 30,
    defaultFeePercentTenths: 0,
    allowedInstallmentCounts: [1, 2, 3, 4, 6],
    allowedHostSuffix: null,
  },
};

export interface B2bPartnerRecord {
  id: number;
  partnerCode: string;
  companyNameFa: string;
  contactNameFa: string;
  mobilePhone: string;
  nationalId: string;
  economicCode: string;
  shebaNumber: string;
  guildLicenseCode: string;
  tierLevel: B2bTierLevel;
  verificationStatus: B2bVerificationStatus;
  creditLimitToman: number;
  creditUsedToman: number;
  creditAvailableToman: number;
  creditTermDays: number;
  notesFa: string;
  verifiedByUid: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface B2bPriceTierRecord {
  id: number;
  variantId: number;
  sku: string;
  productTitleFa: string;
  minQty: number;
  maxQty: number | null;
  discountPercentTenths: number;
  overrideUnitPriceToman: number;
  floorMarginPercent: number;
  retailPriceToman: number;
  replacementCostToman: number;
  computedUnitPriceToman: number;
  floorPriceToman: number;
  floorGuardTriggered: boolean;
  isActive: boolean;
  updatedByUid: string;
  updatedAt: string;
}

export interface B2bProformaItemRecord {
  variantId: number;
  sku: string;
  titleFa: string;
  qty: number;
  retailUnitPriceToman: number;
  wholesaleUnitPriceToman: number;
  discountPercent: number;
  lineTotalToman: number;
}

export interface B2bProformaRecord {
  id: number;
  proformaCode: string;
  partnerId: number;
  partnerCode: string;
  companyNameFa: string;
  itemsJson: B2bProformaItemRecord[];
  subtotalRetailToman: number;
  totalWholesaleToman: number;
  totalDiscountToman: number;
  paymentMode: B2bPaymentMode;
  status: ProformaStatus;
  validUntilJalaliFa: string;
  notesFa: string;
  createdByUid: string;
  createdAt: string;
}

export interface ProductBundleItemComputedRecord {
  id?: number;
  bundleId: number;
  variantId: number;
  sku: string;
  titleFa: string;
  qtyPerBundle: number;
  unitRetailPriceToman: number;
  replacementCostToman: number;
  warehouseSellableTotal: number;
  maxBundlesFromItem: number;
  isBottleneck: boolean;
}

export interface ProductBundleRecord {
  id: number;
  bundleCode: string;
  slug: string;
  titleFa: string;
  categoryFa: string;
  descriptionFa: string;
  pricingMode: BundlePricingMode;
  bundleDiscountPercentTenths: number;
  fixedBundlePriceToman: number;
  sumRetailPriceToman: number;
  sumReplacementCostToman: number;
  finalBundlePriceToman: number;
  savingsToman: number;
  savingsPercent: number;
  sellableBundleQty: number;
  limitingSku: string;
  limitingTitleFa: string;
  floorPriceToman: number;
  floorGuardTriggered: boolean;
  isActive: boolean;
  items: ProductBundleItemComputedRecord[];
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface B2bCreditInstallmentRecord {
  id: number;
  installmentCode: string;
  txId: number;
  txCode: string;
  partnerId: number | null;
  partnerCode: string | null;
  installmentNumber: number;
  dueDateJalaliFa: string;
  amountToman: number;
  status: InstallmentStatus;
  paidAt: string | null;
  settledByUid: string | null;
}

export interface BnplCreditTransactionRecord {
  id: number;
  txCode: string;
  idempotencyKey: string;
  referenceCode: string;
  partnerId: number | null;
  partnerCode: string | null;
  customerNameFa: string;
  gatewayCode: BnplGatewayCode;
  gatewayTitleFa: string;
  totalAmountToman: number;
  downPaymentToman: number;
  financedAmountToman: number;
  installmentsCount: number;
  feePercentTenths: number;
  feeAmountToman: number;
  monthlyInstallmentToman: number;
  status: BnplTxStatus;
  gatewayRefCode: string;
  executionMode: 'LIVE_API' | 'SANDBOX_SIMULATION';
  installments: B2bCreditInstallmentRecord[];
  actorUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChapterFourteenVariantStockSummary {
  variantId: number;
  sku: string;
  titleFa: string;
  retailPriceToman: number;
  replacementCostToman: number;
  totalOnHand: number;
  totalReserved: number;
  totalSellable: number;
  warehouses: Array<{
    warehouseId: number;
    warehouseNameFa: string;
    onHand: number;
    reserved: number;
    sellable: number;
  }>;
}

export interface ChapterFourteenSnapshot {
  partners: B2bPartnerRecord[];
  priceTiers: B2bPriceTierRecord[];
  proformas: B2bProformaRecord[];
  bundles: ProductBundleRecord[];
  bnplTransactions: BnplCreditTransactionRecord[];
  variantStocks: ChapterFourteenVariantStockSummary[];
  gatewayLiveStatus: Record<BnplGatewayCode, boolean>;
  bnplWebhookSecretConfigured: boolean;
}

/**
 * رندسازی تمیز مبالغ عمده به مضرب ۱۰,۰۰۰ تومان
 */
export function roundWholesalePrice(rawToman: number, step = 10000): number {
  const safe = Math.max(0, Math.round(rawToman));
  const safeStep = Math.max(1000, Math.round(step));
  return Math.ceil(safe / safeStep) * safeStep;
}

/**
 * محاسبه قیمت پلکانی عمده (B2B Tiered Pricing) با نگهبان کف سود واقعی
 */
export function computeTieredWholesalePrice(params: {
  retailPriceToman: number;
  replacementCostToman: number;
  quantity: number;
  tiers: Array<{
    minQty: number;
    maxQty: number | null;
    discountPercentTenths: number;
    overrideUnitPriceToman: number;
    floorMarginPercent: number;
    isActive?: boolean;
  }>;
  partnerTierLevel?: B2bTierLevel;
  defaultFloorMarginPercent?: number;
}): {
  matchedTier: {
    minQty: number;
    maxQty: number | null;
    discountPercentTenths: number;
    overrideUnitPriceToman: number;
  } | null;
  unitWholesalePriceToman: number;
  floorPriceToman: number;
  floorGuardTriggered: boolean;
  effectiveDiscountPercent: number;
  unitMarginPercent: number;
  lineTotalToman: number;
  retailLineTotalToman: number;
  totalSavingsToman: number;
} {
  const retail = Math.max(1, Math.round(params.retailPriceToman));
  const repl = Math.max(0, Math.round(params.replacementCostToman));
  const qty = Math.max(1, Math.floor(params.quantity));
  const floorPct = Math.max(
    0,
    Math.min(60, params.defaultFloorMarginPercent ?? 10)
  );

  const activeTiers = params.tiers
    .filter((t) => t.isActive !== false)
    .sort((a, b) => b.minQty - a.minQty);

  const matched =
    activeTiers.find(
      (t) => qty >= t.minQty && (t.maxQty === null || qty <= t.maxQty)
    ) || null;

  // بونوس ملایم سطح همکار (برنزی ۰٪، نقره‌ای ۱٪، طلایی ۲٪) فقط در صورت عدم نقض کف سود
  const partnerBonusTenths =
    params.partnerTierLevel === 'GOLD'
      ? 20
      : params.partnerTierLevel === 'SILVER'
        ? 10
        : 0;

  const tierFloorPct = matched?.floorMarginPercent ?? floorPct;
  const floorPriceToman = roundWholesalePrice(
    repl * (1 + tierFloorPct / 100),
    10000
  );

  let rawUnit = retail;
  if (matched) {
    if (matched.overrideUnitPriceToman > 0) {
      rawUnit = matched.overrideUnitPriceToman;
    } else {
      const totalDiscountTenths = Math.min(
        450,
        matched.discountPercentTenths + partnerBonusTenths
      );
      rawUnit = roundWholesalePrice(
        retail * (1 - totalDiscountTenths / 1000),
        10000
      );
    }
  } else if (partnerBonusTenths > 0) {
    rawUnit = roundWholesalePrice(
      retail * (1 - partnerBonusTenths / 1000),
      10000
    );
  }

  const floorGuardTriggered = rawUnit < floorPriceToman;
  const unitWholesalePriceToman = floorGuardTriggered
    ? Math.min(retail, floorPriceToman)
    : rawUnit;

  const effectiveDiscountPercent = Number(
    Math.max(0, ((retail - unitWholesalePriceToman) / retail) * 100).toFixed(1)
  );
  const unitMarginPercent =
    unitWholesalePriceToman > 0
      ? Number(
          (
            ((unitWholesalePriceToman - repl) / unitWholesalePriceToman) *
            100
          ).toFixed(1)
        )
      : 0;

  const lineTotalToman = unitWholesalePriceToman * qty;
  const retailLineTotalToman = retail * qty;
  const totalSavingsToman = Math.max(0, retailLineTotalToman - lineTotalToman);

  return {
    matchedTier: matched
      ? {
          minQty: matched.minQty,
          maxQty: matched.maxQty,
          discountPercentTenths: matched.discountPercentTenths,
          overrideUnitPriceToman: matched.overrideUnitPriceToman,
        }
      : null,
    unitWholesalePriceToman,
    floorPriceToman,
    floorGuardTriggered,
    effectiveDiscountPercent,
    unitMarginPercent,
    lineTotalToman,
    retailLineTotalToman,
    totalSavingsToman,
  };
}

/**
 * محاسبه زنده موجودی بسته ترکیبی از کمترین جزء (Bottleneck) و قیمت پکیج با قفل کف سود
 */
export function computeBundleAvailabilityAndPricing(params: {
  pricingMode: BundlePricingMode;
  bundleDiscountPercentTenths: number;
  fixedBundlePriceToman: number;
  items: Array<{
    id?: number;
    bundleId: number;
    variantId: number;
    sku: string;
    titleFa: string;
    qtyPerBundle: number;
    unitRetailPriceToman: number;
    replacementCostToman: number;
    warehouseSellableTotal: number;
  }>;
  floorMarginPercent?: number;
}): {
  items: ProductBundleItemComputedRecord[];
  sellableBundleQty: number;
  limitingSku: string;
  limitingTitleFa: string;
  sumRetailPriceToman: number;
  sumReplacementCostToman: number;
  finalBundlePriceToman: number;
  floorPriceToman: number;
  floorGuardTriggered: boolean;
  savingsToman: number;
  savingsPercent: number;
} {
  if (params.items.length === 0) {
    return {
      items: [],
      sellableBundleQty: 0,
      limitingSku: '-',
      limitingTitleFa: 'بدون جزء تعریف‌شده',
      sumRetailPriceToman: 0,
      sumReplacementCostToman: 0,
      finalBundlePriceToman: 0,
      floorPriceToman: 0,
      floorGuardTriggered: false,
      savingsToman: 0,
      savingsPercent: 0,
    };
  }

  let minBundles = Number.MAX_SAFE_INTEGER;
  let limitingSku = params.items[0].sku;
  let limitingTitleFa = params.items[0].titleFa;
  let sumRetail = 0;
  let sumRepl = 0;

  const tempItems = params.items.map((item) => {
    const qtyPerBundle = Math.max(1, Math.floor(item.qtyPerBundle));
    const sellable = Math.max(0, Math.floor(item.warehouseSellableTotal));
    const maxFromThis = Math.floor(sellable / qtyPerBundle);
    if (maxFromThis < minBundles) {
      minBundles = maxFromThis;
      limitingSku = item.sku;
      limitingTitleFa = item.titleFa;
    }
    sumRetail += Math.max(0, item.unitRetailPriceToman) * qtyPerBundle;
    sumRepl += Math.max(0, item.replacementCostToman) * qtyPerBundle;
    return {
      ...item,
      qtyPerBundle,
      warehouseSellableTotal: sellable,
      maxBundlesFromItem: maxFromThis,
    };
  });

  const sellableBundleQty =
    minBundles === Number.MAX_SAFE_INTEGER ? 0 : Math.max(0, minBundles);

  const computedItems: ProductBundleItemComputedRecord[] = tempItems.map(
    (it) => ({
      ...it,
      isBottleneck: it.maxBundlesFromItem === sellableBundleQty,
    })
  );

  const floorPct = Math.max(0, Math.min(50, params.floorMarginPercent ?? 8));
  const floorPriceToman = roundWholesalePrice(
    sumRepl * (1 + floorPct / 100),
    10000
  );

  let rawBundlePrice = sumRetail;
  if (params.pricingMode === 'FIXED_BUNDLE_PRICE') {
    rawBundlePrice = Math.max(0, Math.round(params.fixedBundlePriceToman));
  } else {
    const discountTenths = Math.min(
      400,
      Math.max(0, Math.round(params.bundleDiscountPercentTenths))
    );
    rawBundlePrice = roundWholesalePrice(
      sumRetail * (1 - discountTenths / 1000),
      10000
    );
  }

  const floorGuardTriggered = rawBundlePrice < floorPriceToman;
  const finalBundlePriceToman = floorGuardTriggered
    ? Math.min(sumRetail, floorPriceToman)
    : rawBundlePrice;

  const savingsToman = Math.max(0, sumRetail - finalBundlePriceToman);
  const savingsPercent =
    sumRetail > 0
      ? Number(((savingsToman / sumRetail) * 100).toFixed(1))
      : 0;

  return {
    items: computedItems,
    sellableBundleQty,
    limitingSku,
    limitingTitleFa,
    sumRetailPriceToman: sumRetail,
    sumReplacementCostToman: sumRepl,
    finalBundlePriceToman,
    floorPriceToman,
    floorGuardTriggered,
    savingsToman,
    savingsPercent,
  };
}

/**
 * محاسبه قسط‌بندی و پیش‌پرداخت درگاه‌های BNPL و اعتبار داخلی B2B
 */
export function computeBnplSchedule(params: {
  totalAmountToman: number;
  downPaymentPercent: number;
  installmentsCount: number;
  feePercentTenths: number;
}): {
  totalAmountToman: number;
  downPaymentToman: number;
  financedPrincipalToman: number;
  feeAmountToman: number;
  financedWithFeeToman: number;
  monthlyInstallmentToman: number;
  installmentAmounts: number[];
} {
  const total = Math.max(10000, Math.round(params.totalAmountToman));
  const downPct = Math.max(0, Math.min(80, Number(params.downPaymentPercent)));
  const count = Math.max(1, Math.min(24, Math.floor(params.installmentsCount)));
  const feeTenths = Math.max(0, Math.min(250, Math.round(params.feePercentTenths)));

  const downPaymentToman = Math.round((total * downPct) / 100);
  const financedPrincipalToman = Math.max(0, total - downPaymentToman);
  const feeAmountToman = Math.round(
    (financedPrincipalToman * feeTenths) / 1000
  );
  const financedWithFeeToman = financedPrincipalToman + feeAmountToman;

  const baseInstallment = Math.floor(financedWithFeeToman / count);
  const remainder = financedWithFeeToman - baseInstallment * count;

  const installmentAmounts: number[] = [];
  for (let i = 0; i < count; i++) {
    installmentAmounts.push(i === 0 ? baseInstallment + remainder : baseInstallment);
  }

  return {
    totalAmountToman: total,
    downPaymentToman,
    financedPrincipalToman,
    feeAmountToman,
    financedWithFeeToman,
    monthlyInstallmentToman: installmentAmounts[0] ?? 0,
    installmentAmounts,
  };
}

/**
 * اعتبارسنجی امن آدرس API درگاه‌های اعتباری (مسدودسازی IPهای خصوصی و لوپ‌بک)
 */
export function validateSafeBnplApiUrl(
  rawUrl: string,
  gatewayCode: BnplGatewayCode
): { valid: boolean; url?: string } {
  const catalog = BNPL_GATEWAY_CATALOG[gatewayCode];
  if (!catalog.allowedHostSuffix) return { valid: false };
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
    if (
      host !== catalog.allowedHostSuffix &&
      !host.endsWith(`.${catalog.allowedHostSuffix}`)
    ) {
      return { valid: false };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false };
  }
}

export const b2bPartnerUpsertSchema = z.object({
  companyNameFa: z.string().trim().min(3).max(120),
  contactNameFa: z.string().trim().min(2).max(90),
  mobilePhone: z
    .string()
    .trim()
    .refine((v) => validateIranianMobile(v).valid, {
      message: 'شماره موبایل معتبر ایران (شروع با ۰۹ و ۱۱ رقم) وارد کنید.',
    }),
  nationalId: z
    .string()
    .trim()
    .refine(
      (v) =>
        validateIranianNationalCode(v).valid || /^\d{11}$/.test(v.trim()),
      {
        message: 'کد ملی ۱۰ رقمی معتبر یا شناسه ملی ۱۱ رقمی حقوقی وارد کنید.',
      }
    ),
  economicCode: z.string().trim().max(20).optional().default(''),
  shebaNumber: z
    .string()
    .trim()
    .refine((v) => validateIranianSheba(v).valid, {
      message: 'شماره شبا معتبر ۲۶ کاراکتری (IR + ۲۴ رقم) وارد کنید.',
    }),
  guildLicenseCode: z.string().trim().max(40).optional().default(''),
  tierLevel: z.enum(['BRONZE', 'SILVER', 'GOLD']).default('BRONZE'),
  creditLimitToman: z.number().int().min(0).max(5000000000).default(0),
  creditTermDays: z.number().int().min(7).max(180).default(30),
  notesFa: z.string().trim().max(250).optional().default(''),
});

export const b2bPartnerVerifySchema = z.object({
  partnerCode: z.string().trim().min(3).max(40),
  verificationStatus: z.enum(['PENDING', 'APPROVED', 'SUSPENDED']),
  tierLevel: z.enum(['BRONZE', 'SILVER', 'GOLD']),
  creditLimitToman: z.number().int().min(0).max(5000000000),
  creditTermDays: z.number().int().min(7).max(180),
  notesFa: z.string().trim().max(250).optional().default(''),
});

export const b2bTierUpsertSchema = z.object({
  variantId: z.number().int().positive(),
  minQty: z.number().int().min(1).max(10000),
  maxQty: z.number().int().min(1).max(100000).nullable(),
  discountPercent: z.number().min(0).max(45),
  overrideUnitPriceToman: z.number().int().min(0).max(1000000000).default(0),
  floorMarginPercent: z.number().int().min(5).max(60).default(10),
  isActive: z.boolean().default(true),
});

export const b2bProformaCreateSchema = z.object({
  partnerCode: z.string().trim().min(3).max(40),
  paymentMode: z.enum([
    'CASH_TRANSFER',
    'INTERNAL_B2B_CREDIT',
    'BNPL_INSTALLMENT',
  ]),
  notesFa: z.string().trim().max(250).optional().default(''),
  items: z
    .array(
      z.object({
        variantId: z.number().int().positive(),
        qty: z.number().int().min(1).max(5000),
      })
    )
    .min(1)
    .max(20),
});

export const productBundleCreateSchema = z.object({
  titleFa: z.string().trim().min(4).max(140),
  categoryFa: z.string().trim().min(2).max(80),
  descriptionFa: z.string().trim().min(5).max(300),
  pricingMode: z.enum(['SUM_MINUS_PERCENT', 'FIXED_BUNDLE_PRICE']),
  bundleDiscountPercent: z.number().min(0).max(40).default(8),
  fixedBundlePriceToman: z.number().int().min(0).max(2000000000).default(0),
  items: z
    .array(
      z.object({
        variantId: z.number().int().positive(),
        qtyPerBundle: z.number().int().min(1).max(50),
      })
    )
    .min(2)
    .max(10),
});

export const bundleOrderExecuteSchema = z.object({
  bundleCode: z.string().trim().min(3).max(40),
  quantity: z.number().int().min(1).max(100),
  customerNameFa: z.string().trim().min(2).max(120),
  paymentMode: z.enum([
    'CASH_TRANSFER',
    'INTERNAL_B2B_CREDIT',
    'BNPL_INSTALLMENT',
  ]),
  partnerCode: z.string().trim().max(40).optional(),
  gatewayCode: z
    .enum(['SNAPP_PAY', 'TARA', 'DIGIPAY', 'INTERNAL_B2B_CREDIT'])
    .optional(),
});

export const bnplCheckoutCreateSchema = z.object({
  idempotencyKey: z.string().trim().min(6).max(80),
  referenceCode: z.string().trim().min(3).max(60),
  partnerCode: z.string().trim().max(40).optional(),
  customerNameFa: z.string().trim().min(2).max(120),
  gatewayCode: z.enum([
    'SNAPP_PAY',
    'TARA',
    'DIGIPAY',
    'INTERNAL_B2B_CREDIT',
  ]),
  totalAmountToman: z.number().int().min(100000).max(5000000000),
  downPaymentPercent: z.number().min(0).max(80),
  installmentsCount: z.number().int().min(1).max(24),
});

export const b2bInstallmentSettleSchema = z.object({
  installmentCode: z.string().trim().min(4).max(60),
});
