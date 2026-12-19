import { z } from 'zod';
import { validateIranianMobile } from '../validators/iranian-zod.ts';

export type RfmSegmentCode =
  | 'CHAMPIONS'
  | 'LOYAL'
  | 'POTENTIAL'
  | 'AT_RISK'
  | 'HIBERNATING';

export type AutomationTriggerType =
  | 'ABANDONED_CART_2H'
  | 'BIRTHDAY_GREETING'
  | 'RFM_CHURN_WINBACK'
  | 'RESTOCK_ALERT';

export type BackInStockStatus = 'WAITING' | 'NOTIFIED' | 'CONVERTED';

export const RFM_SEGMENT_META: Record<
  RfmSegmentCode,
  { titleFa: string; actionHintFa: string }
> = {
  CHAMPIONS: {
    titleFa: 'مشتریان قهرمان (VIP)',
    actionHintFa: 'دسترسی زودهنگام به محصولات جدید و امتیاز مضاعف باشگاه',
  },
  LOYAL: {
    titleFa: 'وفادار و تکرارشونده',
    actionHintFa: 'پیشنهاد کالاهای مکمل و کیت‌های تخصصی',
  },
  POTENTIAL: {
    titleFa: 'امیدبخش و تازه‌وارد',
    actionHintFa: 'تبدیل به خریدار دائمی با کوپن خرید دوم',
  },
  AT_RISK: {
    titleFa: 'در معرض ریزش (هشدار)',
    actionHintFa: 'ارسال پیامک بازگشت همراه با کد تخفیف اختصاصی',
  },
  HIBERNATING: {
    titleFa: 'خفته / غیرفعال',
    actionHintFa: 'کمپین یادآوری فصلی و تخفیف احیای حساب',
  },
};

export const TRIGGER_TYPE_LABELS_FA: Record<AutomationTriggerType, string> = {
  ABANDONED_CART_2H: 'سبد خرید رهاشده (۲ ساعت پس از انقضا)',
  BIRTHDAY_GREETING: 'تبریک تولد و هدیه باشگاه',
  RFM_CHURN_WINBACK: 'بازگشت مشتریان در حال ریزش (RFM)',
  RESTOCK_ALERT: 'اطلاع‌رسانی «موجود شد خبرم کن»',
};

export interface CrmCustomerSummaryRecord {
  id: number;
  customerCode: string;
  fullNameFa: string;
  mobilePhone: string;
  birthdayJalaliFa: string;
  cityFa: string;
  totalOrdersCount: number;
  totalSpendToman: number;
  lastOrderDaysAgo: number;
  rScore: number;
  fScore: number;
  mScore: number;
  rfmSegment: RfmSegmentCode;
  loyaltyPoints: number;
  loyaltyTierFa: string;
  abandonedCartHoursAgo: number | null;
  abandonedCartSku: string | null;
  abandonedCartValueToman: number;
  updatedAt: string;
}

export interface LoyaltyLedgerRecord {
  id: number;
  txCode: string;
  customerId: number;
  customerCode: string;
  deltaPoints: number;
  reasonFa: string;
  couponCodeIssued: string | null;
  actorUid: string;
  createdAt: string;
}

export interface CrmCustomerNoteRecord {
  id: number;
  customerId: number;
  customerCode: string;
  noteTextFa: string;
  categoryFa: string;
  authorUid: string;
  createdAt: string;
}

export interface MarketingAutomationLogRecord {
  id: number;
  logCode: string;
  idempotencyKey: string;
  triggerType: AutomationTriggerType;
  customerCode: string;
  mobilePhone: string;
  discountCode: string | null;
  messageFa: string;
  deliveryStatus: 'SENT_LIVE' | 'SIMULATED';
  actorUid: string;
  createdAt: string;
}

export interface BackInStockAlertRecord {
  id: number;
  alertCode: string;
  variantId: number;
  sku: string;
  productTitleFa: string;
  customerNameFa: string;
  mobilePhone: string;
  status: BackInStockStatus;
  notifiedAt: string | null;
  createdAt: string;
}

export interface ProductComplementRuleRecord {
  id: number;
  ruleCode: string;
  sourceVariantId: number;
  sourceSku: string;
  sourceTitleFa: string;
  targetVariantId: number;
  targetSku: string;
  targetTitleFa: string;
  reasonFa: string;
  bundleDiscountPercent: number;
  coOccurrenceRatePercent: number;
  isActive: boolean;
  updatedByUid: string;
  updatedAt: string;
}

export interface CampaignFormFieldSpec {
  key: string;
  labelFa: string;
  type: 'text' | 'tel' | 'select';
  required: boolean;
  options?: string[];
}

export interface CampaignLandingPageRecord {
  id: number;
  campaignCode: string;
  slug: string;
  titleFa: string;
  subtitleFa: string;
  heroCtaLabelFa: string;
  discountCode: string;
  featuredSkusJson: string[];
  benefitsJson: string[];
  formFieldsJson: CampaignFormFieldSpec[];
  status: 'PUBLISHED' | 'DRAFT';
  submissionsCount: number;
  createdByUid: string;
  createdAt: string;
}

export interface CampaignSubmissionRecord {
  id: number;
  submissionCode: string;
  campaignCode: string;
  slug: string;
  customerNameFa: string;
  mobilePhone: string;
  answersJson: Record<string, string>;
  linkedCustomerCode: string;
  createdAt: string;
}

export interface CrmCustomerLazyDetail {
  profile: CrmCustomerSummaryRecord;
  loyaltyLedgers: LoyaltyLedgerRecord[];
  notes: CrmCustomerNoteRecord[];
  automationLogs: MarketingAutomationLogRecord[];
  waitlistAlerts: BackInStockAlertRecord[];
  campaignSubmissions: CampaignSubmissionRecord[];
}

export interface ChapterFifteenVariantStockItem {
  variantId: number;
  sku: string;
  titleFa: string;
  retailPriceToman: number;
  sellableQty: number;
}

export interface ChapterFifteenSnapshot {
  customers: CrmCustomerSummaryRecord[];
  segmentCounts: Record<RfmSegmentCode, number>;
  automationLogs: MarketingAutomationLogRecord[];
  waitlistAlerts: BackInStockAlertRecord[];
  complementRules: ProductComplementRuleRecord[];
  campaigns: CampaignLandingPageRecord[];
  recentSubmissions: CampaignSubmissionRecord[];
  variantCatalog: ChapterFifteenVariantStockItem[];
  smsLiveConfigured: boolean;
}

/**
 * محاسبه امتیازهای RFM (۱ تا ۵) و تعیین سگمنت مشتری و سطح باشگاه
 */
export function computeRfmScoreAndSegment(params: {
  lastOrderDaysAgo: number;
  totalOrdersCount: number;
  totalSpendToman: number;
  loyaltyPoints: number;
}): {
  rScore: number;
  fScore: number;
  mScore: number;
  rfmSegment: RfmSegmentCode;
  loyaltyTierFa: string;
} {
  const days = Math.max(0, Math.floor(params.lastOrderDaysAgo));
  const orders = Math.max(0, Math.floor(params.totalOrdersCount));
  const spend = Math.max(0, Math.round(params.totalSpendToman));

  const rScore =
    days <= 14 ? 5 : days <= 35 ? 4 : days <= 65 ? 3 : days <= 110 ? 2 : 1;
  const fScore =
    orders >= 8 ? 5 : orders >= 5 ? 4 : orders >= 3 ? 3 : orders >= 2 ? 2 : 1;
  const mScore =
    spend >= 50000000
      ? 5
      : spend >= 25000000
        ? 4
        : spend >= 12000000
          ? 3
          : spend >= 5000000
            ? 2
            : 1;

  let rfmSegment: RfmSegmentCode = 'POTENTIAL';
  if (rScore >= 4 && fScore >= 4 && mScore >= 4) {
    rfmSegment = 'CHAMPIONS';
  } else if (rScore >= 3 && fScore >= 3) {
    rfmSegment = 'LOYAL';
  } else if (rScore <= 2 && (fScore >= 2 || mScore >= 3)) {
    rfmSegment = 'AT_RISK';
  } else if (rScore === 1 && fScore === 1) {
    rfmSegment = 'HIBERNATING';
  }

  const pts = Math.max(0, Math.floor(params.loyaltyPoints));
  const loyaltyTierFa =
    pts >= 1500 ? 'طلایی (VIP)' : pts >= 600 ? 'نقره‌ای' : 'برنزی';

  return { rScore, fScore, mScore, rfmSegment, loyaltyTierFa };
}

/**
 * تبدیل امتیاز باشگاه مشتریان به کد تخفیف (هر ۱ امتیاز = ۱,۰۰۰ تومان اعتبار کوپن)
 */
export function computeLoyaltyCouponConversion(params: {
  availablePoints: number;
  pointsToRedeem: number;
}): {
  valid: boolean;
  couponValueToman: number;
  remainingPoints: number;
  reasonFa?: string;
} {
  const available = Math.max(0, Math.floor(params.availablePoints));
  const redeem = Math.floor(params.pointsToRedeem);
  if (redeem < 100 || redeem % 50 !== 0) {
    return {
      valid: false,
      couponValueToman: 0,
      remainingPoints: available,
      reasonFa: 'حداقل امتیاز قابل تبدیل ۱۰۰ امتیاز (مضرب ۵۰) است.',
    };
  }
  if (redeem > available) {
    return {
      valid: false,
      couponValueToman: 0,
      remainingPoints: available,
      reasonFa: `امتیاز موجودی مشتری (${available}) کمتر از مقدار درخواستی است.`,
    };
  }
  return {
    valid: true,
    couponValueToman: redeem * 1000,
    remainingPoints: available - redeem,
  };
}

/**
 * فیلتر و مرتب‌سازی کالاهای مکمل پیشنهادی
 */
export function recommendComplementaryProducts(
  sourceVariantId: number,
  rules: ProductComplementRuleRecord[]
): ProductComplementRuleRecord[] {
  return rules
    .filter((r) => r.isActive && r.sourceVariantId === sourceVariantId)
    .sort((a, b) => b.coOccurrenceRatePercent - a.coOccurrenceRatePercent);
}

export const loyaltyRedeemSchema = z.object({
  customerCode: z.string().trim().min(3).max(40),
  pointsToRedeem: z.number().int().min(100).max(50000),
});

export const runSmsAutomationSchema = z.object({
  triggerType: z.enum([
    'ABANDONED_CART_2H',
    'BIRTHDAY_GREETING',
    'RFM_CHURN_WINBACK',
  ]),
  cycleTag: z.string().trim().min(2).max(40).default('1404-09-W3'),
});

export const registerWaitlistSchema = z.object({
  variantId: z.number().int().positive(),
  customerNameFa: z.string().trim().min(2).max(100),
  mobilePhone: z
    .string()
    .trim()
    .refine((v) => validateIranianMobile(v).valid, {
      message: 'شماره موبایل معتبر ایران وارد کنید.',
    }),
});

export const restockNotifySchema = z.object({
  variantId: z.number().int().positive(),
  addedQty: z.number().int().min(1).max(500),
});

export const complementUpsertSchema = z.object({
  sourceVariantId: z.number().int().positive(),
  targetVariantId: z.number().int().positive(),
  reasonFa: z.string().trim().min(4).max(200),
  bundleDiscountPercent: z.number().int().min(0).max(30),
  coOccurrenceRatePercent: z.number().int().min(5).max(99),
});

export const crmNoteAddSchema = z.object({
  customerCode: z.string().trim().min(3).max(40),
  categoryFa: z.string().trim().min(2).max(50),
  noteTextFa: z.string().trim().min(4).max(400),
});

export const campaignPageCreateSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'اسلاگ صفحه باید فقط حروف کوچک انگلیسی، عدد و خط تیره باشد.'),
  titleFa: z.string().trim().min(4).max(140),
  subtitleFa: z.string().trim().min(6).max(260),
  heroCtaLabelFa: z.string().trim().min(2).max(60),
  discountCode: z.string().trim().max(32).optional().default(''),
  featuredSkus: z.array(z.string().trim().min(2)).max(6).default([]),
  benefits: z.array(z.string().trim().min(3).max(140)).min(1).max(6),
  formFields: z
    .array(
      z.object({
        key: z.string().trim().min(2).max(40).regex(/^[a-zA-Z0-9_]+$/),
        labelFa: z.string().trim().min(2).max(80),
        type: z.enum(['text', 'tel', 'select']),
        required: z.boolean(),
        options: z.array(z.string().trim().min(1)).optional(),
      })
    )
    .min(1)
    .max(8),
});

export const campaignLeadSubmitSchema = z.object({
  slug: z.string().trim().min(3).max(64),
  customerNameFa: z.string().trim().min(2).max(100),
  mobilePhone: z
    .string()
    .trim()
    .refine((v) => validateIranianMobile(v).valid, {
      message: 'شماره موبایل معتبر ایران وارد کنید.',
    }),
  answers: z.record(z.string(), z.string().trim().max(200)).default({}),
});
