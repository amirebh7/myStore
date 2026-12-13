import { z } from 'zod';
import {
  normalizePersianDigits,
  validateIranianMobile,
  validateIranianNationalCode,
  validateIranianSheba,
} from '../validators/iranian-zod.ts';

export type VendorApplicationStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';
export type VendorEntityType = 'REAL_PERSON' | 'LEGAL_COMPANY';
export type VendorPayoutStatus =
  | 'HELD_IN_ESCROW'
  | 'AVAILABLE_FOR_PAYOUT'
  | 'SETTLED';
export type AffiliatePartnerStatus = 'ACTIVE' | 'PAUSED';
export type AffiliateFraudStatus = 'PASSED' | 'BLOCKED_SELF_REFERRAL';
export type AffiliatePayoutStatus =
  | 'BLOCKED'
  | 'PENDING_COOLING_OFF'
  | 'APPROVED_PAYABLE'
  | 'PAID';

export const VENDOR_STATUS_LABELS_FA: Record<VendorApplicationStatus, string> = {
  PENDING: 'در انتظار تایید مدارک و شبا',
  APPROVED: 'تاییدشده و فعال در مارکت‌پلیس',
  SUSPENDED: 'تعلیق موقت فروش',
};

export const VENDOR_PAYOUT_LABELS_FA: Record<VendorPayoutStatus, string> = {
  HELD_IN_ESCROW: 'بلوکه در دوره بازگشت (Escrow)',
  AVAILABLE_FOR_PAYOUT: 'آماده تسویه شبا',
  SETTLED: 'تسویه‌شده به شبا فروشنده',
};

export const AFFILIATE_PAYOUT_LABELS_FA: Record<AffiliatePayoutStatus, string> = {
  BLOCKED: 'مسدود (تقلب / خودخریدی)',
  PENDING_COOLING_OFF: 'دوره انتظار تایید تحویل',
  APPROVED_PAYABLE: 'تاییدشده و قابل پرداخت',
  PAID: 'پرداخت‌شده به شبا همکار',
};

export interface VendorApplicationRecord {
  id: number;
  vendorCode: string;
  linkedVendorId: number | null;
  shopNameFa: string;
  ownerNameFa: string;
  entityType: VendorEntityType;
  nationalOrLegalId: string;
  mobile: string;
  shebaNumber: string;
  primaryCategorySlug: string;
  cityFa: string;
  customCommissionPercent: number | null;
  status: VendorApplicationStatus;
  reviewedByUid: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface CategoryCommissionRuleRecord {
  id: number;
  categorySlug: string;
  categoryTitleFa: string;
  domainType: 'CONSTRUCTION_TOOLS' | 'CAMPING_GEAR';
  commissionPercent: number;
  paymentGatewayFeePercent: number;
  commissionVatPercent: number;
  settlementCycleDays: number;
  updatedByUid: string | null;
  updatedAt: string;
}

export interface VendorLedgerEntryRecord {
  id: number;
  entryCode: string;
  vendorCode: string;
  vendorNameFa: string;
  orderNumber: string;
  categorySlug: string;
  grossAmountToman: number;
  commissionRatePercent: number;
  marketplaceCommissionToman: number;
  commissionVatToman: number;
  gatewayFeeToman: number;
  netVendorPayoutToman: number;
  payoutStatus: VendorPayoutStatus;
  payoutReferenceCode: string | null;
  settledByUid: string | null;
  settledAt: string | null;
  createdAt: string;
}

export interface AffiliatePartnerRecord {
  id: number;
  affiliateCode: string;
  partnerNameFa: string;
  mobile: string;
  nationalCode: string;
  shebaNumber: string;
  channelTitleFa: string;
  commissionPercent: number;
  clicksCount: number;
  conversionsCount: number;
  totalEarnedToman: number;
  paidOutToman: number;
  status: AffiliatePartnerStatus;
  referralLinkSample: string;
  createdByUid: string;
  createdAt: string;
}

export interface AffiliateCommissionEventRecord {
  id: number;
  eventCode: string;
  affiliateCode: string;
  partnerNameFa: string;
  orderNumber: string;
  buyerMobile: string;
  orderNetAmountToman: number;
  commissionPercent: number;
  commissionAmountToman: number;
  fraudCheckStatus: AffiliateFraudStatus;
  payoutStatus: AffiliatePayoutStatus;
  payoutReferenceCode: string | null;
  noteFa: string;
  actorUid: string;
  createdAt: string;
}

export interface MobileAppConfigRecord {
  id: number;
  configKey: string;
  androidLatestVersion: string;
  androidMinSupportedVersion: string;
  iosLatestVersion: string;
  iosMinSupportedVersion: string;
  deepLinkScheme: string;
  universalLinkDomain: string;
  mobileApiEnabled: boolean;
  pushNotificationsEnabled: boolean;
  forceUpdateMessageFa: string;
  updatedByUid: string | null;
  updatedAt: string;
}

export interface ChapterEighteenSnapshot {
  vendors: VendorApplicationRecord[];
  commissionRules: CategoryCommissionRuleRecord[];
  vendorLedger: VendorLedgerEntryRecord[];
  affiliates: AffiliatePartnerRecord[];
  affiliateEvents: AffiliateCommissionEventRecord[];
  mobileConfig: MobileAppConfigRecord;
  kpis: {
    activeVendorsCount: number;
    pendingVendorsCount: number;
    marketplaceGmvToman: number;
    marketplaceCommissionEarnedToman: number;
    vendorPayableBalanceToman: number;
    activeAffiliatesCount: number;
    affiliateCommissionPayableToman: number;
    blockedSelfReferralCount: number;
  };
  generatedAtIso: string;
}

export function validateIranianLegalNationalId(raw: string): boolean {
  const normalized = normalizePersianDigits(raw).replace(/[\s-]/g, '');
  if (!/^\d{11}$/.test(normalized) || /^(\d)\1{10}$/.test(normalized)) {
    return false;
  }
  const dec = Number(normalized[9]) + 2;
  const weights = [29, 27, 23, 19, 17, 29, 27, 23, 19, 17];
  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    sum += (Number(normalized[i]) + dec) * weights[i];
  }
  let remainder = sum % 11;
  if (remainder === 10) remainder = 0;
  return remainder === Number(normalized[10]);
}

export function computeMultiVendorOrderSplit(input: {
  grossAmountToman: number;
  commissionPercent: number;
  paymentGatewayFeePercent: number;
  commissionVatPercent: number;
}): {
  grossAmountToman: number;
  marketplaceCommissionToman: number;
  commissionVatToman: number;
  gatewayFeeToman: number;
  netVendorPayoutToman: number;
} {
  const gross = Math.max(0, Math.round(input.grossAmountToman));
  const commission = Math.round((gross * Math.max(0, input.commissionPercent)) / 100);
  const commissionVat = Math.round((commission * Math.max(0, input.commissionVatPercent)) / 100);
  const gatewayFee = Math.round((gross * Math.max(0, input.paymentGatewayFeePercent)) / 100);
  const netVendorPayout = Math.max(0, gross - commission - commissionVat - gatewayFee);

  return {
    grossAmountToman: gross,
    marketplaceCommissionToman: commission,
    commissionVatToman: commissionVat,
    gatewayFeeToman: gatewayFee,
    netVendorPayoutToman: netVendorPayout,
  };
}

export function computeAffiliateAttribution(input: {
  affiliateMobile: string;
  affiliateNationalCode: string;
  buyerMobile: string;
  buyerNationalCode?: string;
  orderNetAmountToman: number;
  commissionPercent: number;
}): {
  fraudCheckStatus: AffiliateFraudStatus;
  payoutStatus: AffiliatePayoutStatus;
  commissionAmountToman: number;
  noteFa: string;
} {
  const cleanAffMobile = validateIranianMobile(input.affiliateMobile).normalized;
  const cleanBuyerMobile = validateIranianMobile(input.buyerMobile).normalized;
  const cleanAffNat = normalizePersianDigits(input.affiliateNationalCode).replace(/[\s-]/g, '');
  const cleanBuyerNat = normalizePersianDigits(input.buyerNationalCode || '').replace(/[\s-]/g, '');

  const isSelfReferral =
    (cleanAffMobile && cleanBuyerMobile && cleanAffMobile === cleanBuyerMobile) ||
    (cleanAffNat && cleanBuyerNat && cleanAffNat === cleanBuyerNat);

  if (isSelfReferral) {
    return {
      fraudCheckStatus: 'BLOCKED_SELF_REFERRAL',
      payoutStatus: 'BLOCKED',
      commissionAmountToman: 0,
      noteFa: 'تقلب خودخریدی (Self-Referral) شناسایی و پورسانت مسدود شد: موبایل یا کد ملی خریدار با بازاریاب یکسان است.',
    };
  }

  const commission = Math.round(
    (Math.max(0, input.orderNetAmountToman) * Math.max(0, input.commissionPercent)) / 100
  );
  return {
    fraudCheckStatus: 'PASSED',
    payoutStatus: 'APPROVED_PAYABLE',
    commissionAmountToman: commission,
    noteFa: 'اسناد خرید مستقل تایید شد و پورسانت همکاری در فروش محاسبه گردید.',
  };
}

export function buildAffiliateReferralLink(params: {
  universalLinkDomain: string;
  affiliateCode: string;
  targetPath?: string;
}): string {
  const base = params.universalLinkDomain.replace(/\/+$/, '');
  const path = (params.targetPath || '/').startsWith('/')
    ? params.targetPath || '/'
    : `/${params.targetPath}`;
  const sep = path.includes('?') ? '&' : '?';
  return `${base}${path}${sep}aff=${encodeURIComponent(params.affiliateCode)}`;
}

// ---------- Zod Schemas ----------
export const registerVendorSchema = z
  .object({
    shopNameFa: z.string().min(3, 'نام فروشگاه فروشنده باید حداقل ۳ کاراکتر باشد.'),
    ownerNameFa: z.string().min(3, 'نام مدیر یا صاحب امتیاز الزامی است.'),
    entityType: z.enum(['REAL_PERSON', 'LEGAL_COMPANY']),
    nationalOrLegalId: z
      .string()
      .transform((v) => normalizePersianDigits(v).replace(/[\s-]/g, '')),
    mobile: z
      .string()
      .transform((v) => validateIranianMobile(v).normalized)
      .refine((v) => /^09\d{9}$/.test(v), 'شماره موبایل فروشنده معتبر نیست.'),
    shebaNumber: z
      .string()
      .transform((v) => validateIranianSheba(v).normalized)
      .refine((v) => validateIranianSheba(v).valid, 'شماره شبا فروشنده در الگوریتم ISO-7064 رد شد.'),
    primaryCategorySlug: z.string().min(2),
    cityFa: z.string().min(2, 'شهر مبدا ارسال فروشنده الزامی است.'),
    customCommissionPercent: z.coerce.number().int().min(1).max(40).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.entityType === 'LEGAL_COMPANY') {
      if (!validateIranianLegalNationalId(val.nationalOrLegalId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'شناسه ملی ۱۱ رقمی حقوقی فروشنده نامعتبر است.',
          path: ['nationalOrLegalId'],
        });
      }
    } else if (!validateIranianNationalCode(val.nationalOrLegalId).valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'کد ملی ۱۰ رقمی صاحب فروشگاه نامعتبر است.',
        path: ['nationalOrLegalId'],
      });
    }
  });

export const reviewVendorSchema = z.object({
  vendorId: z.coerce.number().int().positive(),
  status: z.enum(['APPROVED', 'SUSPENDED', 'PENDING']),
  customCommissionPercent: z.coerce.number().int().min(1).max(40).nullable().optional(),
});

export const updateCommissionRuleSchema = z.object({
  categorySlug: z.string().min(2),
  commissionPercent: z.coerce.number().int().min(1).max(35),
  paymentGatewayFeePercent: z.coerce.number().min(0).max(5),
  commissionVatPercent: z.coerce.number().int().min(0).max(20),
  settlementCycleDays: z.coerce.number().int().min(1).max(45),
});

export const recordMarketplaceSaleSchema = z.object({
  vendorCode: z.string().min(2),
  orderNumber: z.string().min(3),
  categorySlug: z.string().min(2),
  grossAmountToman: z.coerce.number().int().min(10000),
});

export const settleVendorLedgerSchema = z.object({
  entryId: z.coerce.number().int().positive(),
});

export const registerAffiliateSchema = z.object({
  partnerNameFa: z.string().min(3, 'نام همکار فروش الزامی است.'),
  affiliateCode: z
    .string()
    .transform((v) => normalizePersianDigits(v).trim().toUpperCase())
    .refine((v) => /^[A-Z0-9_-]{4,16}$/.test(v), 'کد اختصاصی همکاری باید ۴ تا ۱۶ کاراکتر لاتین یا عدد باشد.'),
  mobile: z
    .string()
    .transform((v) => validateIranianMobile(v).normalized)
    .refine((v) => /^09\d{9}$/.test(v), 'شماره موبایل همکار معتبر نیست.'),
  nationalCode: z
    .string()
    .transform((v) => normalizePersianDigits(v).replace(/[\s-]/g, ''))
    .refine((v) => validateIranianNationalCode(v).valid, 'کد ملی همکار نامعتبر است.'),
  shebaNumber: z
    .string()
    .transform((v) => validateIranianSheba(v).normalized)
    .refine((v) => validateIranianSheba(v).valid, 'شماره شبا همکار در الگوریتم بانکی نامعتبر است.'),
  channelTitleFa: z.string().min(3, 'نام رسانه یا کانال معرفی الزامی است.'),
  commissionPercent: z.coerce.number().int().min(1).max(25),
});

export const recordAffiliateConversionSchema = z.object({
  affiliateCode: z.string().min(3),
  orderNumber: z.string().min(3),
  buyerMobile: z
    .string()
    .transform((v) => validateIranianMobile(v).normalized)
    .refine((v) => /^09\d{9}$/.test(v), 'شماره موبایل خریدار معتبر نیست.'),
  buyerNationalCode: z.string().optional().default(''),
  orderNetAmountToman: z.coerce.number().int().min(10000),
});

export const payoutAffiliateEventSchema = z.object({
  eventId: z.coerce.number().int().positive(),
});

export const updateMobileConfigSchema = z.object({
  androidLatestVersion: z.string().regex(/^\d+\.\d+\.\d+$/, 'فرمت نسخه اندروید باید مانند 1.4.0 باشد.'),
  androidMinSupportedVersion: z.string().regex(/^\d+\.\d+\.\d+$/, 'فرمت حداقل نسخه اندروید نامعتبر است.'),
  iosLatestVersion: z.string().regex(/^\d+\.\d+\.\d+$/, 'فرمت نسخه iOS باید مانند 1.4.0 باشد.'),
  iosMinSupportedVersion: z.string().regex(/^\d+\.\d+\.\d+$/, 'فرمت حداقل نسخه iOS نامعتبر است.'),
  deepLinkScheme: z.string().min(4),
  universalLinkDomain: z.string().url('دامنه لینک یونیورسال باید آدرس کامل https باشد.'),
  mobileApiEnabled: z.boolean(),
  pushNotificationsEnabled: z.boolean(),
  forceUpdateMessageFa: z.string().min(5),
});
