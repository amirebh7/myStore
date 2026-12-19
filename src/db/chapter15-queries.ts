import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminReportExports,
  auditLogs,
  backInStockAlerts,
  campaignFormSubmissions,
  campaignLandingPages,
  crmCustomerNotes,
  crmCustomerProfiles,
  discountCodes,
  loyaltyPointLedgers,
  marketingAutomationLogs,
  productComplements,
  users,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import { validateIranianMobile } from '../../lib/validators/iranian-zod.ts';
import {
  buildRtlExcelXml,
  type ExcelColumnSpec,
} from '../../lib/reports/excel-exporter.ts';
import { formatJalaliDate } from '../../lib/jalali.ts';
import {
  campaignLeadSubmitSchema,
  campaignPageCreateSchema,
  complementUpsertSchema,
  computeLoyaltyCouponConversion,
  computeRfmScoreAndSegment,
  crmNoteAddSchema,
  loyaltyRedeemSchema,
  registerWaitlistSchema,
  restockNotifySchema,
  RFM_SEGMENT_META,
  runSmsAutomationSchema,
  TRIGGER_TYPE_LABELS_FA,
  type AutomationTriggerType,
  type BackInStockAlertRecord,
  type CampaignLandingPageRecord,
  type CampaignSubmissionRecord,
  type ChapterFifteenSnapshot,
  type ChapterFifteenVariantStockItem,
  type CrmCustomerLazyDetail,
  type CrmCustomerNoteRecord,
  type CrmCustomerSummaryRecord,
  type LoyaltyLedgerRecord,
  type MarketingAutomationLogRecord,
  type ProductComplementRuleRecord,
  type RfmSegmentCode,
} from '../../lib/crm/rfm-crm-engine.ts';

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
  'STAFF-SEO-01': {
    uid: 'STAFF-SEO-01',
    fullNameFa: 'کارشناس ارشد سئو، باشگاه مشتریان و کمپین (SEO/CRM)',
    roles: ['SEO_MARKETING_SPECIALIST'],
    allowedWarehouseIds: [],
  },
  'STAFF-SUPPORT-01': {
    uid: 'STAFF-SUPPORT-01',
    fullNameFa: 'کارشناس پشتیبانی و امور مشتریان (RMA)',
    roles: ['SUPPORT_RMA_SPECIALIST'],
    allowedWarehouseIds: [],
  },
  'STAFF-WH-TOOLS-01': {
    uid: 'STAFF-WH-TOOLS-01',
    fullNameFa: 'مدیر انبار ابزارآلات صنعتی',
    roles: ['WAREHOUSE_MANAGER'],
    allowedWarehouseIds: [1],
  },
};

interface ChapterFifteenFallbackStore {
  customers: CrmCustomerSummaryRecord[];
  loyaltyLedgers: LoyaltyLedgerRecord[];
  notes: CrmCustomerNoteRecord[];
  automationLogs: MarketingAutomationLogRecord[];
  waitlistAlerts: BackInStockAlertRecord[];
  complementRules: ProductComplementRuleRecord[];
  campaigns: CampaignLandingPageRecord[];
  submissions: CampaignSubmissionRecord[];
  variants: ChapterFifteenVariantStockItem[];
  issuedCouponCodes: Set<string>;
  nextId: number;
}

declare global {
  var _fgChapter15Fallback: ChapterFifteenFallbackStore | undefined;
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

function isSmsLiveProviderConfigured(): boolean {
  const kavenegar = process.env.KAVENEGAR_API_KEY?.trim();
  const meli = process.env.MELIPAYAMAK_TOKEN?.trim();
  const smsir = process.env.SMSIR_API_KEY?.trim();
  return Boolean(kavenegar || meli || smsir);
}

function getTodayJalaliMonthDay(): string {
  const full = formatJalaliDate(new Date(), 'yyyy/MM/dd');
  const parts = full.split('/');
  if (parts.length === 3) {
    return `${parts[1]}/${parts[2]}`;
  }
  return '09/21';
}

function buildSeedCustomers(): CrmCustomerSummaryRecord[] {
  const todayMonthDay = getTodayJalaliMonthDay();

  const rawSeeds: Array<
    Omit<
      CrmCustomerSummaryRecord,
      'rScore' | 'fScore' | 'mScore' | 'rfmSegment' | 'loyaltyTierFa'
    >
  > = [
    {
      id: 1,
      customerCode: 'CRM-1404-101',
      fullNameFa: 'مهندس امیرحسین رضایی (پروژه سازه توس)',
      mobilePhone: '09121112233',
      birthdayJalaliFa: `1369/${todayMonthDay}`,
      cityFa: 'تهران',
      totalOrdersCount: 11,
      totalSpendToman: 78500000,
      lastOrderDaysAgo: 6,
      loyaltyPoints: 1850,
      abandonedCartHoursAgo: null,
      abandonedCartSku: null,
      abandonedCartValueToman: 0,
      updatedAt: '2026-12-10T09:00:00.000Z',
    },
    {
      id: 2,
      customerCode: 'CRM-1404-102',
      fullNameFa: 'سارا کاظمی (تیم کوهنوردی قله دماوند)',
      mobilePhone: '09152223344',
      birthdayJalaliFa: '1373/04/18',
      cityFa: 'مشهد',
      totalOrdersCount: 5,
      totalSpendToman: 31200000,
      lastOrderDaysAgo: 18,
      loyaltyPoints: 920,
      abandonedCartHoursAgo: 3,
      abandonedCartSku: 'FG-STV-TIT-3500',
      abandonedCartValueToman: 3750000,
      updatedAt: '2026-12-10T10:30:00.000Z',
    },
    {
      id: 3,
      customerCode: 'CRM-1404-103',
      fullNameFa: 'محسن شریفی (کارگاه نجاری مدرن)',
      mobilePhone: '09133334455',
      birthdayJalaliFa: '1365/11/02',
      cityFa: 'اصفهان',
      totalOrdersCount: 4,
      totalSpendToman: 26400000,
      lastOrderDaysAgo: 82,
      loyaltyPoints: 640,
      abandonedCartHoursAgo: 4,
      abandonedCartSku: 'FG-LSR-16L-4D',
      abandonedCartValueToman: 9100000,
      updatedAt: '2026-12-09T14:20:00.000Z',
    },
    {
      id: 4,
      customerCode: 'CRM-1404-104',
      fullNameFa: 'الهام مرادی',
      mobilePhone: '09354445566',
      birthdayJalaliFa: '1376/07/25',
      cityFa: 'شیراز',
      totalOrdersCount: 2,
      totalSpendToman: 11820000,
      lastOrderDaysAgo: 22,
      loyaltyPoints: 380,
      abandonedCartHoursAgo: 1,
      abandonedCartSku: 'FG-DRL-20V-PRO',
      abandonedCartValueToman: 11820000,
      updatedAt: '2026-12-11T08:15:00.000Z',
    },
    {
      id: 5,
      customerCode: 'CRM-1404-105',
      fullNameFa: 'حمیدرضا کریمی (پیمانکاری تاسیسات غرب)',
      mobilePhone: '09125556677',
      birthdayJalaliFa: '1362/02/12',
      cityFa: 'کرج',
      totalOrdersCount: 3,
      totalSpendToman: 29800000,
      lastOrderDaysAgo: 96,
      loyaltyPoints: 710,
      abandonedCartHoursAgo: null,
      abandonedCartSku: null,
      abandonedCartValueToman: 0,
      updatedAt: '2026-12-07T16:40:00.000Z',
    },
    {
      id: 6,
      customerCode: 'CRM-1404-106',
      fullNameFa: 'پویا نصیری',
      mobilePhone: '09196667788',
      birthdayJalaliFa: '1378/09/03',
      cityFa: 'تبریز',
      totalOrdersCount: 1,
      totalSpendToman: 4200000,
      lastOrderDaysAgo: 145,
      loyaltyPoints: 220,
      abandonedCartHoursAgo: null,
      abandonedCartSku: null,
      abandonedCartValueToman: 0,
      updatedAt: '2026-12-01T11:00:00.000Z',
    },
  ];

  return rawSeeds.map((seed) => {
    const scored = computeRfmScoreAndSegment({
      lastOrderDaysAgo: seed.lastOrderDaysAgo,
      totalOrdersCount: seed.totalOrdersCount,
      totalSpendToman: seed.totalSpendToman,
      loyaltyPoints: seed.loyaltyPoints,
    });
    return {
      ...seed,
      ...scored,
    };
  });
}

function createInitialFallbackStore(): ChapterFifteenFallbackStore {
  const customers = buildSeedCustomers();

  const variants: ChapterFifteenVariantStockItem[] = [
    {
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      titleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      retailPriceToman: 11820000,
      sellableQty: 16,
    },
    {
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      titleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      retailPriceToman: 9100000,
      sellableQty: 11,
    },
    {
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      titleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      retailPriceToman: 14500000,
      sellableQty: 9,
    },
    {
      variantId: 4,
      sku: 'FG-STV-TIT-3500',
      titleFa: 'سرشعله تیتانیومی کوهنوردی ۳۵۰۰ وات فوق‌سبک',
      retailPriceToman: 1850000,
      sellableQty: 24,
    },
    {
      variantId: 5,
      sku: 'FG-BAT-20V-4AH',
      titleFa: 'پک باتری لیتیومی ۲۰ ولت ۴ آمپرساعت (سری صنعتی)',
      retailPriceToman: 2450000,
      sellableQty: 0,
    },
  ];

  const loyaltyLedgers: LoyaltyLedgerRecord[] = [
    {
      id: 1,
      txCode: 'LYL-1404-1001',
      customerId: 1,
      customerCode: 'CRM-1404-101',
      deltaPoints: 450,
      reasonFa: 'پاداش خرید کیت ابزار کارگاهی پرو و ثبت نظر تاییدشده',
      couponCodeIssued: null,
      actorUid: 'STAFF-SEO-01',
      createdAt: '2026-12-08T10:15:00.000Z',
    },
    {
      id: 2,
      txCode: 'LYL-1404-1002',
      customerId: 1,
      customerCode: 'CRM-1404-101',
      deltaPoints: -200,
      reasonFa: 'تبدیل امتیاز باشگاه مشتریان به کد تخفیف ۲۰۰,۰۰۰ تومانی',
      couponCodeIssued: 'CLUB-101-200K',
      actorUid: 'STAFF-SEO-01',
      createdAt: '2026-12-09T14:20:00.000Z',
    },
    {
      id: 3,
      txCode: 'LYL-1404-1003',
      customerId: 2,
      customerCode: 'CRM-1404-102',
      deltaPoints: 320,
      reasonFa: 'امتیاز سفارش تجهیزات صعود زمستانی دماوند',
      couponCodeIssued: null,
      actorUid: 'STAFF-SEO-01',
      createdAt: '2026-12-06T09:10:00.000Z',
    },
    {
      id: 4,
      txCode: 'LYL-1404-1004',
      customerId: 3,
      customerCode: 'CRM-1404-103',
      deltaPoints: 240,
      reasonFa: 'پاداش معرفی همکار جدید به فروشگاه فولاد و قله',
      couponCodeIssued: null,
      actorUid: 'STAFF-SEO-01',
      createdAt: '2026-11-28T13:05:00.000Z',
    },
  ];

  const notes: CrmCustomerNoteRecord[] = [
    {
      id: 1,
      customerId: 1,
      customerCode: 'CRM-1404-101',
      noteTextFa:
        'مشتری VIP پروژه برج‌های شرق تهران؛ تمایل به دریافت پیش‌اطلاع موجودی باتری‌های ۴ آمپر دارد.',
      categoryFa: 'پیگیری فروش VIP',
      authorUid: 'STAFF-SEO-01',
      createdAt: '2026-12-09T11:30:00.000Z',
    },
    {
      id: 2,
      customerId: 2,
      customerCode: 'CRM-1404-102',
      noteTextFa:
        'سرپرست برنامه صعود بهمن‌ماه؛ نیازمند راهنمای انتخاب سرشعله تیتانیومی و کپسول پیچی است.',
      categoryFa: 'مشاوره فنی',
      authorUid: 'STAFF-SUPPORT-01',
      createdAt: '2026-12-10T08:45:00.000Z',
    },
    {
      id: 3,
      customerId: 3,
      customerCode: 'CRM-1404-103',
      noteTextFa:
        'در تماس تلفنی اعلام کرد پس از تجهیز کارگاه جدید در دی‌ماه سفارش تراز لیزری را نهایی می‌کند.',
      categoryFa: 'جلوگیری از ریزش',
      authorUid: 'STAFF-SEO-01',
      createdAt: '2026-12-08T16:10:00.000Z',
    },
    {
      id: 4,
      customerId: 5,
      customerCode: 'CRM-1404-105',
      noteTextFa:
        'آخرین خرید ۹۶ روز پیش بوده؛ ارسال کد تخفیف بازگشت ۱۵٪ در اولویت کمپین پاییزی است.',
      categoryFa: 'کمپین بازگشت RFM',
      authorUid: 'STAFF-SEO-01',
      createdAt: '2026-12-07T17:00:00.000Z',
    },
  ];

  const automationLogs: MarketingAutomationLogRecord[] = [
    {
      id: 1,
      logCode: 'AUT-1404-5001',
      idempotencyKey: 'SEED-ABANDONED_CART_2H-1404-09-W2-CRM-1404-104',
      triggerType: 'ABANDONED_CART_2H',
      customerCode: 'CRM-1404-104',
      mobilePhone: '09354445566',
      discountCode: 'CART-104-W2',
      messageFa:
        'الهام مرادی عزیز، سبد خرید دریل چکشی شما ۲ ساعت پس از انقضا همچنان آماده تکمیل است. با کد CART-104-W2 از ۵٪ تخفیف بازگشت استفاده کنید.',
      deliveryStatus: 'SIMULATED',
      actorUid: 'STAFF-SEO-01',
      createdAt: '2026-12-05T15:30:00.000Z',
    },
    {
      id: 2,
      logCode: 'AUT-1404-5002',
      idempotencyKey: 'SEED-RFM_CHURN_WINBACK-1404-09-W2-CRM-1404-106',
      triggerType: 'RFM_CHURN_WINBACK',
      customerCode: 'CRM-1404-106',
      mobilePhone: '09196667788',
      discountCode: 'WIN-106-W2',
      messageFa:
        'پویا نصیری گرامی، دلتنگ حضور شما در باشگاه مشتریان فولاد و قله هستیم! کد هدیه ۱۵٪ بازگشت WIN-106-W2 تا ۷۲ ساعت برای شما فعال شد.',
      deliveryStatus: 'SIMULATED',
      actorUid: 'STAFF-SEO-01',
      createdAt: '2026-12-06T11:00:00.000Z',
    },
  ];

  const waitlistAlerts: BackInStockAlertRecord[] = [
    {
      id: 1,
      alertCode: 'BIS-1404-2001',
      variantId: 5,
      sku: 'FG-BAT-20V-4AH',
      productTitleFa: 'پک باتری لیتیومی ۲۰ ولت ۴ آمپرساعت (سری صنعتی)',
      customerNameFa: 'مهندس امیرحسین رضایی',
      mobilePhone: '09121112233',
      status: 'WAITING',
      notifiedAt: null,
      createdAt: '2026-12-09T09:15:00.000Z',
    },
    {
      id: 2,
      alertCode: 'BIS-1404-2002',
      variantId: 5,
      sku: 'FG-BAT-20V-4AH',
      productTitleFa: 'پک باتری لیتیومی ۲۰ ولت ۴ آمپرساعت (سری صنعتی)',
      customerNameFa: 'محسن شریفی',
      mobilePhone: '09133334455',
      status: 'WAITING',
      notifiedAt: null,
      createdAt: '2026-12-09T14:50:00.000Z',
    },
    {
      id: 3,
      alertCode: 'BIS-1404-2003',
      variantId: 5,
      sku: 'FG-BAT-20V-4AH',
      productTitleFa: 'پک باتری لیتیومی ۲۰ ولت ۴ آمپرساعت (سری صنعتی)',
      customerNameFa: 'داوود جلالی',
      mobilePhone: '09117778899',
      status: 'WAITING',
      notifiedAt: null,
      createdAt: '2026-12-10T08:10:00.000Z',
    },
    {
      id: 4,
      alertCode: 'BIS-1404-2004',
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      productTitleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      customerNameFa: 'سارا کاظمی',
      mobilePhone: '09152223344',
      status: 'NOTIFIED',
      notifiedAt: '2026-12-08T12:00:00.000Z',
      createdAt: '2026-12-04T10:00:00.000Z',
    },
  ];

  const complementRules: ProductComplementRuleRecord[] = [
    {
      id: 1,
      ruleCode: 'CMP-1404-301',
      sourceVariantId: 1,
      sourceSku: 'FG-DRL-20V-PRO',
      sourceTitleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      targetVariantId: 5,
      targetSku: 'FG-BAT-20V-4AH',
      targetTitleFa: 'پک باتری لیتیومی ۲۰ ولت ۴ آمپرساعت (سری صنعتی)',
      reasonFa:
        'افزایش ۲ برابری زمان کارکرد مداوم در پروژه‌های عمرانی بدون توقف شارژ',
      bundleDiscountPercent: 8,
      coOccurrenceRatePercent: 68,
      isActive: true,
      updatedByUid: 'STAFF-SEO-01',
      updatedAt: '2026-12-08T12:00:00.000Z',
    },
    {
      id: 2,
      ruleCode: 'CMP-1404-302',
      sourceVariantId: 1,
      sourceSku: 'FG-DRL-20V-PRO',
      sourceTitleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      targetVariantId: 2,
      targetSku: 'FG-LSR-16L-4D',
      targetTitleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      reasonFa:
        'پکیج نصب و ترازبندی هم‌زمان کابینت، کناف و سازه‌های فلزی',
      bundleDiscountPercent: 6,
      coOccurrenceRatePercent: 54,
      isActive: true,
      updatedByUid: 'STAFF-SEO-01',
      updatedAt: '2026-12-08T12:15:00.000Z',
    },
    {
      id: 3,
      ruleCode: 'CMP-1404-303',
      sourceVariantId: 3,
      sourceSku: 'FG-TNT-ALP-4S',
      sourceTitleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      targetVariantId: 4,
      targetSku: 'FG-STV-TIT-3500',
      targetTitleFa: 'سرشعله تیتانیومی کوهنوردی ۳۵۰۰ وات فوق‌سبک',
      reasonFa:
        'تکمیل ست کمپ ارتفاع با کاهش ۷۵۰ گرمی وزن کوله‌پشتی زمستانی',
      bundleDiscountPercent: 10,
      coOccurrenceRatePercent: 74,
      isActive: true,
      updatedByUid: 'STAFF-SEO-01',
      updatedAt: '2026-12-09T09:00:00.000Z',
    },
  ];

  const campaigns: CampaignLandingPageRecord[] = [
    {
      id: 1,
      campaignCode: 'CMPG-1404-01',
      slug: 'autumn-workshop-festival',
      titleFa: 'جشنواره تجهیز کارگاه صنعتی پاییز ۱۴۰۴',
      subtitleFa:
        'تامین ابزارهای براشلس ۲۰ ولت و ترازهای لیزری صنعتی با گارانتی تعویض ۳۶ ماهه و کد هدیه ویژه باشگاه مشتریان.',
      heroCtaLabelFa: 'دریافت کد تخفیف و مشاوره کارگاهی',
      discountCode: 'WORKSHOP15',
      featuredSkusJson: ['FG-DRL-20V-PRO', 'FG-LSR-16L-4D'],
      benefitsJson: [
        'ارسال فوری از انبار مرکزی با بیمه کامل مرسوله',
        '۳۰۰ امتیاز باشگاه مشتریان بلافاصله پس از ثبت درخواست',
        'گارانتی اصالت سریال‌محور و تامین قطعات یدکی ۵ ساله',
      ],
      formFieldsJson: [
        {
          key: 'city',
          labelFa: 'شهر یا استان پروژه',
          type: 'text',
          required: true,
        },
        {
          key: 'tool_interest',
          labelFa: 'دسته تجهیز مورد نیاز',
          type: 'select',
          required: true,
          options: [
            'دریل و ابزار شارژی ۲۰ ولت',
            'تراز لیزری و اندازه‌گیری',
            'تجهیز کامل کارگاه B2B',
          ],
        },
      ],
      status: 'PUBLISHED',
      submissionsCount: 1,
      createdByUid: 'STAFF-SEO-01',
      createdAt: '2026-12-04T10:00:00.000Z',
    },
    {
      id: 2,
      campaignCode: 'CMPG-1404-02',
      slug: 'alpine-camp-vip',
      titleFa: 'پکیج ویژه صعود زمستانی باشگاه قله',
      subtitleFa:
        'چادرهای ۴ فصل آلومینیومی و سرشعله‌های تیتانیومی ویژه اعضای باشگاه و سرپرستان تیم‌های کوهنوردی.',
      heroCtaLabelFa: 'عضویت در قرعه‌کشی و دریافت کد تخفیف کمپ',
      discountCode: 'QOLLEH20',
      featuredSkusJson: ['FG-TNT-ALP-4S', 'FG-STV-TIT-3500'],
      benefitsJson: [
        'تست مقاومت باد و تست نشت‌سنجی پیش از ارسال',
        'تخفیف ترکیبی ۱۰٪ هنگام خرید هم‌زمان چادر و سرشعله',
      ],
      formFieldsJson: [
        {
          key: 'club_name',
          labelFa: 'نام باشگاه یا گروه کوهنوردی',
          type: 'text',
          required: false,
        },
        {
          key: 'elevation',
          labelFa: 'بازه ارتفاع صعود برنامه‌ریزی‌شده',
          type: 'select',
          required: true,
          options: ['کمپ جنگلی و تا ۳۰۰۰ متر', 'صعود بالای ۴۰۰۰ متر و زمستانی'],
        },
      ],
      status: 'PUBLISHED',
      submissionsCount: 1,
      createdByUid: 'STAFF-SEO-01',
      createdAt: '2026-12-06T11:30:00.000Z',
    },
  ];

  const submissions: CampaignSubmissionRecord[] = [
    {
      id: 1,
      submissionCode: 'LEAD-1404-801',
      campaignCode: 'CMPG-1404-01',
      slug: 'autumn-workshop-festival',
      customerNameFa: 'مهندس امیرحسین رضایی (پروژه سازه توس)',
      mobilePhone: '09121112233',
      answersJson: {
        city: 'تهران',
        tool_interest: 'دریل و ابزار شارژی ۲۰ ولت',
      },
      linkedCustomerCode: 'CRM-1404-101',
      createdAt: '2026-12-08T13:15:00.000Z',
    },
    {
      id: 2,
      submissionCode: 'LEAD-1404-802',
      campaignCode: 'CMPG-1404-02',
      slug: 'alpine-camp-vip',
      customerNameFa: 'سارا کاظمی (تیم کوهنوردی قله دماوند)',
      mobilePhone: '09152223344',
      answersJson: {
        club_name: 'باشگاه قله خراسان',
        elevation: 'صعود بالای ۴۰۰۰ متر و زمستانی',
      },
      linkedCustomerCode: 'CRM-1404-102',
      createdAt: '2026-12-09T10:45:00.000Z',
    },
  ];

  return {
    customers,
    loyaltyLedgers,
    notes,
    automationLogs,
    waitlistAlerts,
    complementRules,
    campaigns,
    submissions,
    variants,
    issuedCouponCodes: new Set([
      'CLUB-101-200K',
      'CART-104-W2',
      'WIN-106-W2',
      'WORKSHOP15',
      'QOLLEH20',
    ]),
    nextId: 500,
  };
}

function getFallbackStore(): ChapterFifteenFallbackStore {
  if (!global._fgChapter15Fallback) {
    global._fgChapter15Fallback = createInitialFallbackStore();
  }
  return global._fgChapter15Fallback;
}

async function resolveStaffActor(actorUid: string): Promise<FallbackStaffRecord> {
  const cleanUid = actorUid.trim() || 'STAFF-SUPER-01';
  try {
    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.uid, cleanUid))
      .limit(1);
    if (dbUser) {
      return {
        uid: dbUser.uid,
        fullNameFa: dbUser.fullNameFa || dbUser.uid,
        roles: Array.isArray(dbUser.roles) ? dbUser.roles : [],
        allowedWarehouseIds: Array.isArray(dbUser.allowedWarehouseIds)
          ? dbUser.allowedWarehouseIds
          : [],
      };
    }
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const fallback = FALLBACK_STAFF_DIRECTORY[cleanUid];
  if (!fallback) {
    throw new Error(`اپراتور با شناسه «${cleanUid}» در سیستم یافت نشد.`);
  }
  return fallback;
}

async function assertPermission(
  actorUid: string,
  allowedPermissions: string[],
  targetWarehouseId?: number
): Promise<{ staff: FallbackStaffRecord; matchedRole: string }> {
  const staff = await resolveStaffActor(actorUid);
  for (const permissionCode of allowedPermissions) {
    const check = evaluateRbacAccess({
      userRoles: staff.roles,
      allowedWarehouseIds: staff.allowedWarehouseIds,
      permissionCode,
      targetWarehouseId,
    });
    if (check.allowed) {
      return {
        staff,
        matchedRole: check.matchedRoles[0] || staff.roles[0] || 'STAFF',
      };
    }
  }

  const primary = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: allowedPermissions[0],
    targetWarehouseId,
  });
  throw new Error(primary.reasonFa);
}

async function writeAuditLogSafely(params: {
  actorUid: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress: string;
  diffJson: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      ipAddress: params.ipAddress,
      diffJson: params.diffJson,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }
}

async function ensureChapter15SeededInDb() {
  const existing = await db
    .select({ id: crmCustomerProfiles.id })
    .from(crmCustomerProfiles)
    .limit(1);
  if (existing.length > 0) return;

  const seed = createInitialFallbackStore();

  const insertedCustomers = await db
    .insert(crmCustomerProfiles)
    .values(
      seed.customers.map((c) => ({
        customerCode: c.customerCode,
        fullNameFa: c.fullNameFa,
        mobilePhone: c.mobilePhone,
        birthdayJalaliFa: c.birthdayJalaliFa,
        cityFa: c.cityFa,
        totalOrdersCount: c.totalOrdersCount,
        totalSpendToman: c.totalSpendToman,
        lastOrderDaysAgo: c.lastOrderDaysAgo,
        rScore: c.rScore,
        fScore: c.fScore,
        mScore: c.mScore,
        rfmSegment: c.rfmSegment,
        loyaltyPoints: c.loyaltyPoints,
        loyaltyTierFa: c.loyaltyTierFa,
        abandonedCartHoursAgo: c.abandonedCartHoursAgo,
        abandonedCartSku: c.abandonedCartSku,
        abandonedCartValueToman: c.abandonedCartValueToman,
      }))
    )
    .returning();

  const idByCode = new Map<string, number>();
  for (const row of insertedCustomers) {
    idByCode.set(row.customerCode, row.id);
  }

  for (const ledger of seed.loyaltyLedgers) {
    const cid = idByCode.get(ledger.customerCode);
    if (!cid) continue;
    await db
      .insert(loyaltyPointLedgers)
      .values({
        txCode: ledger.txCode,
        customerId: cid,
        customerCode: ledger.customerCode,
        deltaPoints: ledger.deltaPoints,
        reasonFa: ledger.reasonFa,
        couponCodeIssued: ledger.couponCodeIssued,
        actorUid: ledger.actorUid,
      })
      .onConflictDoNothing();
  }

  for (const note of seed.notes) {
    const cid = idByCode.get(note.customerCode);
    if (!cid) continue;
    await db.insert(crmCustomerNotes).values({
      customerId: cid,
      customerCode: note.customerCode,
      noteTextFa: note.noteTextFa,
      categoryFa: note.categoryFa,
      authorUid: note.authorUid,
    });
  }

  for (const log of seed.automationLogs) {
    await db
      .insert(marketingAutomationLogs)
      .values({
        logCode: log.logCode,
        idempotencyKey: log.idempotencyKey,
        triggerType: log.triggerType,
        customerCode: log.customerCode,
        mobilePhone: log.mobilePhone,
        discountCode: log.discountCode,
        messageFa: log.messageFa,
        deliveryStatus: log.deliveryStatus,
        actorUid: log.actorUid,
      })
      .onConflictDoNothing();
  }

  for (const alert of seed.waitlistAlerts) {
    await db
      .insert(backInStockAlerts)
      .values({
        alertCode: alert.alertCode,
        variantId: alert.variantId,
        sku: alert.sku,
        productTitleFa: alert.productTitleFa,
        customerNameFa: alert.customerNameFa,
        mobilePhone: alert.mobilePhone,
        status: alert.status,
        notifiedAt: alert.notifiedAt ? new Date(alert.notifiedAt) : null,
      })
      .onConflictDoNothing();
  }

  for (const rule of seed.complementRules) {
    await db
      .insert(productComplements)
      .values({
        ruleCode: rule.ruleCode,
        sourceVariantId: rule.sourceVariantId,
        sourceSku: rule.sourceSku,
        sourceTitleFa: rule.sourceTitleFa,
        targetVariantId: rule.targetVariantId,
        targetSku: rule.targetSku,
        targetTitleFa: rule.targetTitleFa,
        reasonFa: rule.reasonFa,
        bundleDiscountPercent: rule.bundleDiscountPercent,
        coOccurrenceRatePercent: rule.coOccurrenceRatePercent,
        isActive: rule.isActive,
        updatedByUid: rule.updatedByUid,
      })
      .onConflictDoNothing();
  }

  for (const page of seed.campaigns) {
    await db
      .insert(campaignLandingPages)
      .values({
        campaignCode: page.campaignCode,
        slug: page.slug,
        titleFa: page.titleFa,
        subtitleFa: page.subtitleFa,
        heroCtaLabelFa: page.heroCtaLabelFa,
        discountCode: page.discountCode,
        featuredSkusJson: page.featuredSkusJson,
        benefitsJson: page.benefitsJson,
        formFieldsJson: page.formFieldsJson,
        status: page.status,
        submissionsCount: page.submissionsCount,
        createdByUid: page.createdByUid,
      })
      .onConflictDoNothing();
  }

  for (const sub of seed.submissions) {
    await db
      .insert(campaignFormSubmissions)
      .values({
        submissionCode: sub.submissionCode,
        campaignCode: sub.campaignCode,
        slug: sub.slug,
        customerNameFa: sub.customerNameFa,
        mobilePhone: sub.mobilePhone,
        answersJson: sub.answersJson,
        linkedCustomerCode: sub.linkedCustomerCode,
      })
      .onConflictDoNothing();
  }
}

function buildSegmentCounts(
  customers: CrmCustomerSummaryRecord[]
): Record<RfmSegmentCode, number> {
  const counts: Record<RfmSegmentCode, number> = {
    CHAMPIONS: 0,
    LOYAL: 0,
    POTENTIAL: 0,
    AT_RISK: 0,
    HIBERNATING: 0,
  };
  for (const c of customers) {
    counts[c.rfmSegment] = (counts[c.rfmSegment] || 0) + 1;
  }
  return counts;
}

function mapCustomerRow(
  row: typeof crmCustomerProfiles.$inferSelect
): CrmCustomerSummaryRecord {
  const segment = (
    ['CHAMPIONS', 'LOYAL', 'POTENTIAL', 'AT_RISK', 'HIBERNATING'].includes(
      row.rfmSegment
    )
      ? row.rfmSegment
      : 'POTENTIAL'
  ) as RfmSegmentCode;

  return {
    id: row.id,
    customerCode: row.customerCode,
    fullNameFa: row.fullNameFa,
    mobilePhone: row.mobilePhone,
    birthdayJalaliFa: row.birthdayJalaliFa,
    cityFa: row.cityFa,
    totalOrdersCount: row.totalOrdersCount,
    totalSpendToman: row.totalSpendToman,
    lastOrderDaysAgo: row.lastOrderDaysAgo,
    rScore: row.rScore,
    fScore: row.fScore,
    mScore: row.mScore,
    rfmSegment: segment,
    loyaltyPoints: row.loyaltyPoints,
    loyaltyTierFa: row.loyaltyTierFa,
    abandonedCartHoursAgo: row.abandonedCartHoursAgo,
    abandonedCartSku: row.abandonedCartSku,
    abandonedCartValueToman: row.abandonedCartValueToman,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function issueCouponSafely(params: {
  code: string;
  titleFa: string;
  discountType: 'PERCENTAGE' | 'FIXED_TOMAN';
  discountValue: number;
  maxDiscountToman: number | null;
  minCartToman: number;
}) {
  const store = getFallbackStore();
  store.issuedCouponCodes.add(params.code);

  try {
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    await db
      .insert(discountCodes)
      .values({
        code: params.code,
        titleFa: params.titleFa,
        discountType: params.discountType,
        discountValue: params.discountValue,
        maxDiscountToman: params.maxDiscountToman,
        minCartToman: params.minCartToman,
        allowedDomainType: 'ALL',
        firstOrderOnly: false,
        usageLimit: 1,
        usedCount: 0,
        isActive: true,
        expiresAt,
      })
      .onConflictDoNothing();
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }
}

async function dispatchSmsOrSimulate(params: {
  mobilePhone: string;
  messageFa: string;
}): Promise<'SENT_LIVE' | 'SIMULATED'> {
  const kavenegarKey = process.env.KAVENEGAR_API_KEY?.trim();
  if (!kavenegarKey) {
    return 'SIMULATED';
  }
  try {
    const url = new URL(
      `https://api.kavenegar.com/v1/${encodeURIComponent(kavenegarKey)}/sms/send.json`
    );
    const body = new URLSearchParams({
      receptor: params.mobilePhone,
      message: params.messageFa,
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url.toString(), {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      return 'SENT_LIVE';
    }
  } catch {
    // بازگشت امن به حالت شبیه‌سازی تاییدشده در صورت خطای موقت شبکه
  }
  return 'SIMULATED';
}

export async function getChapterFifteenSnapshot(): Promise<ChapterFifteenSnapshot> {
  const store = getFallbackStore();
  const smsLiveConfigured = isSmsLiveProviderConfigured();

  try {
    await ensureChapter15SeededInDb();

    const [
      customerRows,
      logRows,
      waitlistRows,
      complementRows,
      campaignRows,
      submissionRows,
    ] = await Promise.all([
      db.select().from(crmCustomerProfiles).orderBy(desc(crmCustomerProfiles.id)),
      db
        .select()
        .from(marketingAutomationLogs)
        .orderBy(desc(marketingAutomationLogs.id))
        .limit(40),
      db.select().from(backInStockAlerts).orderBy(desc(backInStockAlerts.id)),
      db.select().from(productComplements).orderBy(desc(productComplements.id)),
      db.select().from(campaignLandingPages).orderBy(desc(campaignLandingPages.id)),
      db
        .select()
        .from(campaignFormSubmissions)
        .orderBy(desc(campaignFormSubmissions.id))
        .limit(30),
    ]);

    const customers = customerRows.map(mapCustomerRow);

    const automationLogs: MarketingAutomationLogRecord[] = logRows.map((l) => ({
      id: l.id,
      logCode: l.logCode,
      idempotencyKey: l.idempotencyKey,
      triggerType: l.triggerType as AutomationTriggerType,
      customerCode: l.customerCode,
      mobilePhone: l.mobilePhone,
      discountCode: l.discountCode,
      messageFa: l.messageFa,
      deliveryStatus:
        l.deliveryStatus === 'SENT_LIVE' ? 'SENT_LIVE' : 'SIMULATED',
      actorUid: l.actorUid,
      createdAt: l.createdAt.toISOString(),
    }));

    const waitlistAlerts: BackInStockAlertRecord[] = waitlistRows.map((w) => ({
      id: w.id,
      alertCode: w.alertCode,
      variantId: w.variantId,
      sku: w.sku,
      productTitleFa: w.productTitleFa,
      customerNameFa: w.customerNameFa,
      mobilePhone: w.mobilePhone,
      status:
        w.status === 'NOTIFIED' || w.status === 'CONVERTED'
          ? w.status
          : 'WAITING',
      notifiedAt: w.notifiedAt ? w.notifiedAt.toISOString() : null,
      createdAt: w.createdAt.toISOString(),
    }));

    const complementRules: ProductComplementRuleRecord[] = complementRows.map(
      (r) => ({
        id: r.id,
        ruleCode: r.ruleCode,
        sourceVariantId: r.sourceVariantId,
        sourceSku: r.sourceSku,
        sourceTitleFa: r.sourceTitleFa,
        targetVariantId: r.targetVariantId,
        targetSku: r.targetSku,
        targetTitleFa: r.targetTitleFa,
        reasonFa: r.reasonFa,
        bundleDiscountPercent: r.bundleDiscountPercent,
        coOccurrenceRatePercent: r.coOccurrenceRatePercent,
        isActive: r.isActive,
        updatedByUid: r.updatedByUid,
        updatedAt: r.updatedAt.toISOString(),
      })
    );

    const campaigns: CampaignLandingPageRecord[] = campaignRows.map((p) => ({
      id: p.id,
      campaignCode: p.campaignCode,
      slug: p.slug,
      titleFa: p.titleFa,
      subtitleFa: p.subtitleFa,
      heroCtaLabelFa: p.heroCtaLabelFa,
      discountCode: p.discountCode,
      featuredSkusJson: Array.isArray(p.featuredSkusJson)
        ? p.featuredSkusJson
        : [],
      benefitsJson: Array.isArray(p.benefitsJson) ? p.benefitsJson : [],
      formFieldsJson: Array.isArray(p.formFieldsJson) ? p.formFieldsJson : [],
      status: p.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      submissionsCount: p.submissionsCount,
      createdByUid: p.createdByUid,
      createdAt: p.createdAt.toISOString(),
    }));

    const recentSubmissions: CampaignSubmissionRecord[] = submissionRows.map(
      (s) => ({
        id: s.id,
        submissionCode: s.submissionCode,
        campaignCode: s.campaignCode,
        slug: s.slug,
        customerNameFa: s.customerNameFa,
        mobilePhone: s.mobilePhone,
        answersJson: s.answersJson || {},
        linkedCustomerCode: s.linkedCustomerCode,
        createdAt: s.createdAt.toISOString(),
      })
    );

    return {
      customers,
      segmentCounts: buildSegmentCounts(customers),
      automationLogs,
      waitlistAlerts,
      complementRules,
      campaigns,
      recentSubmissions,
      variantCatalog: [...store.variants],
      smsLiveConfigured,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  return {
    customers: [...store.customers],
    segmentCounts: buildSegmentCounts(store.customers),
    automationLogs: [...store.automationLogs],
    waitlistAlerts: [...store.waitlistAlerts],
    complementRules: [...store.complementRules],
    campaigns: [...store.campaigns],
    recentSubmissions: [...store.submissions],
    variantCatalog: [...store.variants],
    smsLiveConfigured,
  };
}

/**
 * بارگذاری تنبل (Lazy Loading) جزئیات پروفایل مشتری در Mini-CRM
 */
export async function getCrmCustomerLazyDetail(
  customerCode: string
): Promise<CrmCustomerLazyDetail> {
  const cleanCode = customerCode.trim();
  if (!cleanCode) {
    throw new Error('کد مشتری برای بارگذاری پروفایل الزامی است.');
  }

  const store = getFallbackStore();

  try {
    await ensureChapter15SeededInDb();
    const [custRow] = await db
      .select()
      .from(crmCustomerProfiles)
      .where(eq(crmCustomerProfiles.customerCode, cleanCode))
      .limit(1);
    if (!custRow) {
      throw new Error(`مشتری با کد «${cleanCode}» یافت نشد.`);
    }

    const profile = mapCustomerRow(custRow);
    const [ledgerRows, noteRows, logRows, alertRows, subRows] =
      await Promise.all([
        db
          .select()
          .from(loyaltyPointLedgers)
          .where(eq(loyaltyPointLedgers.customerCode, cleanCode))
          .orderBy(desc(loyaltyPointLedgers.id)),
        db
          .select()
          .from(crmCustomerNotes)
          .where(eq(crmCustomerNotes.customerCode, cleanCode))
          .orderBy(desc(crmCustomerNotes.id)),
        db
          .select()
          .from(marketingAutomationLogs)
          .where(eq(marketingAutomationLogs.customerCode, cleanCode))
          .orderBy(desc(marketingAutomationLogs.id)),
        db
          .select()
          .from(backInStockAlerts)
          .where(eq(backInStockAlerts.mobilePhone, profile.mobilePhone))
          .orderBy(desc(backInStockAlerts.id)),
        db
          .select()
          .from(campaignFormSubmissions)
          .where(eq(campaignFormSubmissions.linkedCustomerCode, cleanCode))
          .orderBy(desc(campaignFormSubmissions.id)),
      ]);

    return {
      profile,
      loyaltyLedgers: ledgerRows.map((l) => ({
        id: l.id,
        txCode: l.txCode,
        customerId: l.customerId,
        customerCode: l.customerCode,
        deltaPoints: l.deltaPoints,
        reasonFa: l.reasonFa,
        couponCodeIssued: l.couponCodeIssued,
        actorUid: l.actorUid,
        createdAt: l.createdAt.toISOString(),
      })),
      notes: noteRows.map((n) => ({
        id: n.id,
        customerId: n.customerId,
        customerCode: n.customerCode,
        noteTextFa: n.noteTextFa,
        categoryFa: n.categoryFa,
        authorUid: n.authorUid,
        createdAt: n.createdAt.toISOString(),
      })),
      automationLogs: logRows.map((l) => ({
        id: l.id,
        logCode: l.logCode,
        idempotencyKey: l.idempotencyKey,
        triggerType: l.triggerType as AutomationTriggerType,
        customerCode: l.customerCode,
        mobilePhone: l.mobilePhone,
        discountCode: l.discountCode,
        messageFa: l.messageFa,
        deliveryStatus:
          l.deliveryStatus === 'SENT_LIVE' ? 'SENT_LIVE' : 'SIMULATED',
        actorUid: l.actorUid,
        createdAt: l.createdAt.toISOString(),
      })),
      waitlistAlerts: alertRows.map((w) => ({
        id: w.id,
        alertCode: w.alertCode,
        variantId: w.variantId,
        sku: w.sku,
        productTitleFa: w.productTitleFa,
        customerNameFa: w.customerNameFa,
        mobilePhone: w.mobilePhone,
        status:
          w.status === 'NOTIFIED' || w.status === 'CONVERTED'
            ? w.status
            : 'WAITING',
        notifiedAt: w.notifiedAt ? w.notifiedAt.toISOString() : null,
        createdAt: w.createdAt.toISOString(),
      })),
      campaignSubmissions: subRows.map((s) => ({
        id: s.id,
        submissionCode: s.submissionCode,
        campaignCode: s.campaignCode,
        slug: s.slug,
        customerNameFa: s.customerNameFa,
        mobilePhone: s.mobilePhone,
        answersJson: s.answersJson || {},
        linkedCustomerCode: s.linkedCustomerCode,
        createdAt: s.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const profile = store.customers.find((c) => c.customerCode === cleanCode);
  if (!profile) {
    throw new Error(`مشتری با کد «${cleanCode}» یافت نشد.`);
  }

  return {
    profile,
    loyaltyLedgers: store.loyaltyLedgers.filter(
      (l) => l.customerCode === cleanCode
    ),
    notes: store.notes.filter((n) => n.customerCode === cleanCode),
    automationLogs: store.automationLogs.filter(
      (l) => l.customerCode === cleanCode
    ),
    waitlistAlerts: store.waitlistAlerts.filter(
      (w) => w.mobilePhone === profile.mobilePhone
    ),
    campaignSubmissions: store.submissions.filter(
      (s) => s.linkedCustomerCode === cleanCode
    ),
  };
}

export async function getPublishedCampaignSlugs(): Promise<
  Array<{ slug: string; lastModified: Date }>
> {
  try {
    const rows = await db
      .select({ slug: campaignLandingPages.slug, createdAt: campaignLandingPages.createdAt })
      .from(campaignLandingPages)
      .where(eq(campaignLandingPages.status, 'PUBLISHED'));
    return rows.map((row) => ({ slug: row.slug, lastModified: row.createdAt }));
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) throw error;
    return getFallbackStore().campaigns
      .filter((campaign) => campaign.status === 'PUBLISHED')
      .map((campaign) => ({
        slug: campaign.slug,
        lastModified: new Date(campaign.createdAt),
      }));
  }
}

export async function getCampaignLandingBySlug(slug: string): Promise<{
  campaign: CampaignLandingPageRecord | null;
  featuredVariants: ChapterFifteenVariantStockItem[];
}> {
  const cleanSlug = slug.trim().toLowerCase();
  const snap = await getChapterFifteenSnapshot();
  const campaign =
    snap.campaigns.find((c) => c.slug.toLowerCase() === cleanSlug) || null;
  if (!campaign) {
    return { campaign: null, featuredVariants: [] };
  }
  const featuredVariants = snap.variantCatalog.filter((v) =>
    campaign.featuredSkusJson.includes(v.sku)
  );
  return { campaign, featuredVariants };
}

export async function recalculateAllRfmSegments(params: {
  actorUid: string;
  ipAddress: string;
}): Promise<{ updatedCount: number; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'MANAGE_SEO_BLOG',
  ]);
  const store = getFallbackStore();
  const nowIso = new Date().toISOString();
  let updatedCount = 0;

  try {
    await ensureChapter15SeededInDb();
    const rows = await db.select().from(crmCustomerProfiles);
    for (const row of rows) {
      const scored = computeRfmScoreAndSegment({
        lastOrderDaysAgo: row.lastOrderDaysAgo,
        totalOrdersCount: row.totalOrdersCount,
        totalSpendToman: row.totalSpendToman,
        loyaltyPoints: row.loyaltyPoints,
      });
      await db
        .update(crmCustomerProfiles)
        .set({
          rScore: scored.rScore,
          fScore: scored.fScore,
          mScore: scored.mScore,
          rfmSegment: scored.rfmSegment,
          loyaltyTierFa: scored.loyaltyTierFa,
          updatedAt: new Date(),
        })
        .where(eq(crmCustomerProfiles.id, row.id));
      updatedCount += 1;
    }

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH15_RECALCULATE_RFM',
      entityType: 'crm_customer_profiles',
      entityId: 'BATCH',
      ipAddress: params.ipAddress,
      diffJson: { updatedCount },
    });

    return {
      updatedCount,
      messageFa: `محاسبه خودکار امتیازهای RFM و سطح وفاداری برای ${updatedCount} مشتری با موفقیت به‌روزرسانی شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  store.customers = store.customers.map((c) => {
    const scored = computeRfmScoreAndSegment({
      lastOrderDaysAgo: c.lastOrderDaysAgo,
      totalOrdersCount: c.totalOrdersCount,
      totalSpendToman: c.totalSpendToman,
      loyaltyPoints: c.loyaltyPoints,
    });
    updatedCount += 1;
    return {
      ...c,
      ...scored,
      updatedAt: nowIso,
    };
  });

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'CH15_RECALCULATE_RFM',
    entityType: 'crm_customer_profiles',
    entityId: 'BATCH',
    ipAddress: params.ipAddress,
    diffJson: { updatedCount },
  });

  return {
    updatedCount,
    messageFa: `محاسبه خودکار امتیازهای RFM و سطح وفاداری برای ${updatedCount} مشتری با موفقیت به‌روزرسانی شد.`,
  };
}

export async function redeemLoyaltyPointsToCoupon(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  couponCode: string;
  couponValueToman: number;
  remainingPoints: number;
  messageFa: string;
}> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'MANAGE_SEO_BLOG',
  ]);
  const parsed = loyaltyRedeemSchema.parse(params.payload);
  const store = getFallbackStore();

  const randSuffix = crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase();
  const couponCode = `CLB-${parsed.customerCode.slice(-3)}-${randSuffix}`;
  const txCode = `LYL-1404-${Date.now().toString().slice(-5)}${randSuffix.slice(0, 2)}`;

  try {
    await ensureChapter15SeededInDb();
    const [cust] = await db
      .select()
      .from(crmCustomerProfiles)
      .where(eq(crmCustomerProfiles.customerCode, parsed.customerCode))
      .limit(1);
    if (!cust) {
      throw new Error(`مشتری با کد «${parsed.customerCode}» یافت نشد.`);
    }

    const conv = computeLoyaltyCouponConversion({
      availablePoints: cust.loyaltyPoints,
      pointsToRedeem: parsed.pointsToRedeem,
    });
    if (!conv.valid) {
      throw new Error(conv.reasonFa || 'خطا در تبدیل امتیاز باشگاه.');
    }

    const scored = computeRfmScoreAndSegment({
      lastOrderDaysAgo: cust.lastOrderDaysAgo,
      totalOrdersCount: cust.totalOrdersCount,
      totalSpendToman: cust.totalSpendToman,
      loyaltyPoints: conv.remainingPoints,
    });

    await db
      .update(crmCustomerProfiles)
      .set({
        loyaltyPoints: conv.remainingPoints,
        loyaltyTierFa: scored.loyaltyTierFa,
        updatedAt: new Date(),
      })
      .where(eq(crmCustomerProfiles.id, cust.id));

    await db.insert(loyaltyPointLedgers).values({
      txCode,
      customerId: cust.id,
      customerCode: cust.customerCode,
      deltaPoints: -parsed.pointsToRedeem,
      reasonFa: `تبدیل ${parsed.pointsToRedeem} امتیاز باشگاه مشتریان به کد تخفیف نقدی`,
      couponCodeIssued: couponCode,
      actorUid: staff.uid,
    });

    await issueCouponSafely({
      code: couponCode,
      titleFa: `کد تخفیف باشگاه مشتریان برای ${cust.fullNameFa}`,
      discountType: 'FIXED_TOMAN',
      discountValue: conv.couponValueToman,
      maxDiscountToman: conv.couponValueToman,
      minCartToman: conv.couponValueToman * 2,
    });

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH15_REDEEM_LOYALTY_COUPON',
      entityType: 'loyalty_point_ledgers',
      entityId: couponCode,
      ipAddress: params.ipAddress,
      diffJson: {
        customerCode: cust.customerCode,
        pointsRedeemed: parsed.pointsToRedeem,
        couponValueToman: conv.couponValueToman,
        remainingPoints: conv.remainingPoints,
      },
    });

    return {
      couponCode,
      couponValueToman: conv.couponValueToman,
      remainingPoints: conv.remainingPoints,
      messageFa: `کد تخفیف ${couponCode} به ارزش ${conv.couponValueToman.toLocaleString('fa-IR')} تومان با کسر ${parsed.pointsToRedeem} امتیاز صادر شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const target = store.customers.find(
    (c) => c.customerCode === parsed.customerCode
  );
  if (!target) {
    throw new Error(`مشتری با کد «${parsed.customerCode}» یافت نشد.`);
  }

  const conv = computeLoyaltyCouponConversion({
    availablePoints: target.loyaltyPoints,
    pointsToRedeem: parsed.pointsToRedeem,
  });
  if (!conv.valid) {
    throw new Error(conv.reasonFa || 'خطا در تبدیل امتیاز باشگاه.');
  }

  const scored = computeRfmScoreAndSegment({
    lastOrderDaysAgo: target.lastOrderDaysAgo,
    totalOrdersCount: target.totalOrdersCount,
    totalSpendToman: target.totalSpendToman,
    loyaltyPoints: conv.remainingPoints,
  });

  target.loyaltyPoints = conv.remainingPoints;
  target.loyaltyTierFa = scored.loyaltyTierFa;
  target.updatedAt = new Date().toISOString();

  store.loyaltyLedgers.unshift({
    id: store.nextId++,
    txCode,
    customerId: target.id,
    customerCode: target.customerCode,
    deltaPoints: -parsed.pointsToRedeem,
    reasonFa: `تبدیل ${parsed.pointsToRedeem} امتیاز باشگاه مشتریان به کد تخفیف نقدی`,
    couponCodeIssued: couponCode,
    actorUid: staff.uid,
    createdAt: new Date().toISOString(),
  });

  await issueCouponSafely({
    code: couponCode,
    titleFa: `کد تخفیف باشگاه مشتریان برای ${target.fullNameFa}`,
    discountType: 'FIXED_TOMAN',
    discountValue: conv.couponValueToman,
    maxDiscountToman: conv.couponValueToman,
    minCartToman: conv.couponValueToman * 2,
  });

  return {
    couponCode,
    couponValueToman: conv.couponValueToman,
    remainingPoints: conv.remainingPoints,
    messageFa: `کد تخفیف ${couponCode} به ارزش ${conv.couponValueToman.toLocaleString('fa-IR')} تومان با کسر ${parsed.pointsToRedeem} امتیاز صادر شد.`,
  };
}

export async function runMarketingSmsAutomation(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  sentCount: number;
  skippedIdempotentCount: number;
  logs: MarketingAutomationLogRecord[];
  messageFa: string;
}> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'MANAGE_SEO_BLOG',
  ]);
  const parsed = runSmsAutomationSchema.parse(params.payload);
  const store = getFallbackStore();
  const todayMonthDay = getTodayJalaliMonthDay();

  const matchesTrigger = (c: CrmCustomerSummaryRecord): boolean => {
    if (parsed.triggerType === 'ABANDONED_CART_2H') {
      return (
        typeof c.abandonedCartHoursAgo === 'number' &&
        c.abandonedCartHoursAgo >= 2
      );
    }
    if (parsed.triggerType === 'BIRTHDAY_GREETING') {
      return c.birthdayJalaliFa.endsWith(todayMonthDay);
    }
    return c.rfmSegment === 'AT_RISK' || c.rfmSegment === 'HIBERNATING';
  };

  const buildOffer = (c: CrmCustomerSummaryRecord, seq: number) => {
    const cleanCycle = parsed.cycleTag.replace(/[^a-zA-Z0-9]/g, '').slice(-6);
    const shortCust = c.customerCode.slice(-3);
    if (parsed.triggerType === 'ABANDONED_CART_2H') {
      const code = `CART-${shortCust}-${cleanCycle}-${seq}`;
      const messageFa = `${c.fullNameFa} عزیز، کالای «${c.abandonedCartSku || 'سبد خرید'}» بیش از ${c.abandonedCartHoursAgo} ساعت است در سبد رها شده منتظر شماست. با کد ${code} از ۵٪ تخفیف تکمیل سفارش استفاده کنید.`;
      return { code, pct: 5, messageFa };
    }
    if (parsed.triggerType === 'BIRTHDAY_GREETING') {
      const code = `HBD-${shortCust}-${cleanCycle}-${seq}`;
      const messageFa = `${c.fullNameFa} گرامی، زادروزتان مبارک! هدیه باشگاه مشتریان فولاد و قله با کد ${code} (۱۰٪ تخفیف ویژه تولد) تا ۷ روز برای شما فعال است.`;
      return { code, pct: 10, messageFa };
    }
    const code = `WIN-${shortCust}-${cleanCycle}-${seq}`;
    const messageFa = `${c.fullNameFa} عزیز، جای شما در فروشگاه تخصصی فولاد و قله خالی است. با کد بازگشت ${code} از ۱۵٪ تخفیف ویژه (${RFM_SEGMENT_META[c.rfmSegment].titleFa}) بهره‌مند شوید.`;
    return { code, pct: 15, messageFa };
  };

  const createdLogs: MarketingAutomationLogRecord[] = [];
  let skippedIdempotentCount = 0;

  try {
    await ensureChapter15SeededInDb();
    const allCustomers = (await db.select().from(crmCustomerProfiles)).map(
      mapCustomerRow
    );
    const existingLogs = await db.select().from(marketingAutomationLogs);
    const existingKeys = new Set(existingLogs.map((l) => l.idempotencyKey));

    const eligible = allCustomers.filter(matchesTrigger);
    let seq = 1;
    for (const c of eligible) {
      const idempotencyKey = `${parsed.triggerType}-${parsed.cycleTag}-${c.customerCode}`;
      if (existingKeys.has(idempotencyKey)) {
        skippedIdempotentCount += 1;
        continue;
      }

      const offer = buildOffer(c, seq++);
      const deliveryStatus = await dispatchSmsOrSimulate({
        mobilePhone: c.mobilePhone,
        messageFa: offer.messageFa,
      });

      await issueCouponSafely({
        code: offer.code,
        titleFa: `کوپن خودکار ${TRIGGER_TYPE_LABELS_FA[parsed.triggerType]}`,
        discountType: 'PERCENTAGE',
        discountValue: offer.pct,
        maxDiscountToman: 1500000,
        minCartToman: 1000000,
      });

      const logCode = `AUT-1404-${Date.now().toString().slice(-4)}${seq}`;
      const [inserted] = await db
        .insert(marketingAutomationLogs)
        .values({
          logCode,
          idempotencyKey,
          triggerType: parsed.triggerType,
          customerCode: c.customerCode,
          mobilePhone: c.mobilePhone,
          discountCode: offer.code,
          messageFa: offer.messageFa,
          deliveryStatus,
          actorUid: staff.uid,
        })
        .returning();

      existingKeys.add(idempotencyKey);
      createdLogs.push({
        id: inserted.id,
        logCode: inserted.logCode,
        idempotencyKey: inserted.idempotencyKey,
        triggerType: parsed.triggerType,
        customerCode: inserted.customerCode,
        mobilePhone: inserted.mobilePhone,
        discountCode: inserted.discountCode,
        messageFa: inserted.messageFa,
        deliveryStatus,
        actorUid: inserted.actorUid,
        createdAt: inserted.createdAt.toISOString(),
      });
    }

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH15_RUN_SMS_AUTOMATION',
      entityType: 'marketing_automation_logs',
      entityId: `${parsed.triggerType}:${parsed.cycleTag}`,
      ipAddress: params.ipAddress,
      diffJson: {
        sentCount: createdLogs.length,
        skippedIdempotentCount,
      },
    });

    return {
      sentCount: createdLogs.length,
      skippedIdempotentCount,
      logs: createdLogs,
      messageFa:
        createdLogs.length > 0
          ? `${createdLogs.length} پیامک اتوماسیون (${TRIGGER_TYPE_LABELS_FA[parsed.triggerType]}) با کد تخفیف اختصاصی ارسال شد.`
          : `ارسال تکراری مسدود شد (${skippedIdempotentCount} پیامک قبلاً در چرخه «${parsed.cycleTag}» ارسال شده بود).`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const eligible = store.customers.filter(matchesTrigger);
  const existingKeys = new Set(store.automationLogs.map((l) => l.idempotencyKey));
  let seq = 1;
  for (const c of eligible) {
    const idempotencyKey = `${parsed.triggerType}-${parsed.cycleTag}-${c.customerCode}`;
    if (existingKeys.has(idempotencyKey)) {
      skippedIdempotentCount += 1;
      continue;
    }

    const offer = buildOffer(c, seq++);
    const deliveryStatus = await dispatchSmsOrSimulate({
      mobilePhone: c.mobilePhone,
      messageFa: offer.messageFa,
    });

    await issueCouponSafely({
      code: offer.code,
      titleFa: `کوپن خودکار ${TRIGGER_TYPE_LABELS_FA[parsed.triggerType]}`,
      discountType: 'PERCENTAGE',
      discountValue: offer.pct,
      maxDiscountToman: 1500000,
      minCartToman: 1000000,
    });

    const record: MarketingAutomationLogRecord = {
      id: store.nextId++,
      logCode: `AUT-1404-${store.nextId}`,
      idempotencyKey,
      triggerType: parsed.triggerType,
      customerCode: c.customerCode,
      mobilePhone: c.mobilePhone,
      discountCode: offer.code,
      messageFa: offer.messageFa,
      deliveryStatus,
      actorUid: staff.uid,
      createdAt: new Date().toISOString(),
    };
    store.automationLogs.unshift(record);
    existingKeys.add(idempotencyKey);
    createdLogs.push(record);
  }

  return {
    sentCount: createdLogs.length,
    skippedIdempotentCount,
    logs: createdLogs,
    messageFa:
      createdLogs.length > 0
        ? `${createdLogs.length} پیامک اتوماسیون (${TRIGGER_TYPE_LABELS_FA[parsed.triggerType]}) با کد تخفیف اختصاصی ارسال شد.`
        : `ارسال تکراری مسدود شد (${skippedIdempotentCount} پیامک قبلاً در چرخه «${parsed.cycleTag}» ارسال شده بود).`,
  };
}

export async function registerBackInStockAlert(params: {
  payload: unknown;
  ipAddress: string;
}): Promise<{ alert: BackInStockAlertRecord; messageFa: string }> {
  const parsed = registerWaitlistSchema.parse(params.payload);
  const mobileRes = validateIranianMobile(parsed.mobilePhone);
  if (!mobileRes.valid || !mobileRes.normalized) {
    throw new Error(mobileRes.reasonFa || 'شماره موبایل نامعتبر است.');
  }
  const normalizedPhone = mobileRes.normalized;
  const store = getFallbackStore();

  const variant = store.variants.find((v) => v.variantId === parsed.variantId);
  if (!variant) {
    throw new Error(`تنوع کالا با شناسه #${parsed.variantId} یافت نشد.`);
  }

  const alertCode = `BIS-1404-${Date.now().toString().slice(-5)}`;

  try {
    await ensureChapter15SeededInDb();
    const existing = await db
      .select()
      .from(backInStockAlerts)
      .where(eq(backInStockAlerts.variantId, variant.variantId));

    const dup = existing.find(
      (a) => a.mobilePhone === normalizedPhone && a.status === 'WAITING'
    );
    if (dup) {
      return {
        alert: {
          id: dup.id,
          alertCode: dup.alertCode,
          variantId: dup.variantId,
          sku: dup.sku,
          productTitleFa: dup.productTitleFa,
          customerNameFa: dup.customerNameFa,
          mobilePhone: dup.mobilePhone,
          status: 'WAITING',
          notifiedAt: null,
          createdAt: dup.createdAt.toISOString(),
        },
        messageFa: `شماره ${normalizedPhone} پیش‌تر در صف انتظار «موجود شد خبرم کن» برای ${variant.sku} ثبت شده است.`,
      };
    }

    const [inserted] = await db
      .insert(backInStockAlerts)
      .values({
        alertCode,
        variantId: variant.variantId,
        sku: variant.sku,
        productTitleFa: variant.titleFa,
        customerNameFa: parsed.customerNameFa,
        mobilePhone: normalizedPhone,
        status: 'WAITING',
      })
      .returning();

    await writeAuditLogSafely({
      actorUid: 'PUBLIC_WAITLIST',
      actorRole: 'CUSTOMER',
      action: 'CH15_REGISTER_BACK_IN_STOCK',
      entityType: 'back_in_stock_alerts',
      entityId: inserted.alertCode,
      ipAddress: params.ipAddress,
      diffJson: { sku: variant.sku, mobilePhone: normalizedPhone },
    });

    return {
      alert: {
        id: inserted.id,
        alertCode: inserted.alertCode,
        variantId: inserted.variantId,
        sku: inserted.sku,
        productTitleFa: inserted.productTitleFa,
        customerNameFa: inserted.customerNameFa,
        mobilePhone: inserted.mobilePhone,
        status: 'WAITING',
        notifiedAt: null,
        createdAt: inserted.createdAt.toISOString(),
      },
      messageFa: `درخواست «موجود شد خبرم کن» برای ${variant.titleFa} با کد پیگیری ${inserted.alertCode} ثبت شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const dupFallback = store.waitlistAlerts.find(
    (a) =>
      a.variantId === variant.variantId &&
      a.mobilePhone === normalizedPhone &&
      a.status === 'WAITING'
  );
  if (dupFallback) {
    return {
      alert: dupFallback,
      messageFa: `شماره ${normalizedPhone} پیش‌تر در صف انتظار «موجود شد خبرم کن» برای ${variant.sku} ثبت شده است.`,
    };
  }

  const record: BackInStockAlertRecord = {
    id: store.nextId++,
    alertCode,
    variantId: variant.variantId,
    sku: variant.sku,
    productTitleFa: variant.titleFa,
    customerNameFa: parsed.customerNameFa,
    mobilePhone: normalizedPhone,
    status: 'WAITING',
    notifiedAt: null,
    createdAt: new Date().toISOString(),
  };
  store.waitlistAlerts.unshift(record);

  return {
    alert: record,
    messageFa: `درخواست «موجود شد خبرم کن» برای ${variant.titleFa} با کد پیگیری ${record.alertCode} ثبت شد.`,
  };
}

export async function restockVariantAndNotifyWaitlist(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  variantId: number;
  newSellableQty: number;
  notifiedCount: number;
  messageFa: string;
}> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'WAREHOUSE_STOCK_OP',
    'MANAGE_SEO_BLOG',
  ]);
  const parsed = restockNotifySchema.parse(params.payload);
  const store = getFallbackStore();

  const variant = store.variants.find((v) => v.variantId === parsed.variantId);
  if (!variant) {
    throw new Error(`تنوع کالا با شناسه #${parsed.variantId} یافت نشد.`);
  }

  variant.sellableQty += parsed.addedQty;
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  let notifiedCount = 0;

  try {
    await ensureChapter15SeededInDb();
    const waiting = await db
      .select()
      .from(backInStockAlerts)
      .where(eq(backInStockAlerts.variantId, variant.variantId));

    for (const item of waiting) {
      if (item.status !== 'WAITING') continue;
      const msg = `${item.customerNameFa} عزیز، کالای «${variant.titleFa}» (${variant.sku}) هم‌اکنون در انبار فولاد و قله شارژ شد. موجودی جدید: ${variant.sellableQty} عدد.`;
      const deliveryStatus = await dispatchSmsOrSimulate({
        mobilePhone: item.mobilePhone,
        messageFa: msg,
      });

      await db
        .update(backInStockAlerts)
        .set({ status: 'NOTIFIED', notifiedAt: nowDate })
        .where(eq(backInStockAlerts.id, item.id));

      const idem = `RESTOCK_ALERT-${item.alertCode}-${nowDate.toISOString().slice(0, 10)}`;
      await db
        .insert(marketingAutomationLogs)
        .values({
          logCode: `RST-${item.alertCode.slice(-4)}-${Date.now().toString().slice(-3)}`,
          idempotencyKey: idem,
          triggerType: 'RESTOCK_ALERT',
          customerCode: item.alertCode,
          mobilePhone: item.mobilePhone,
          discountCode: null,
          messageFa: msg,
          deliveryStatus,
          actorUid: staff.uid,
        })
        .onConflictDoNothing();

      notifiedCount += 1;
    }

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH15_RESTOCK_AND_NOTIFY_WAITLIST',
      entityType: 'back_in_stock_alerts',
      entityId: variant.sku,
      ipAddress: params.ipAddress,
      diffJson: {
        addedQty: parsed.addedQty,
        newSellableQty: variant.sellableQty,
        notifiedCount,
      },
    });

    return {
      variantId: variant.variantId,
      newSellableQty: variant.sellableQty,
      notifiedCount,
      messageFa: `موجودی ${variant.titleFa} به ${variant.sellableQty} عدد افزایش یافت و به ${notifiedCount} نفر در صف انتظار پیامک اطلاع‌رسانی ارسال شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  for (const item of store.waitlistAlerts) {
    if (item.variantId === variant.variantId && item.status === 'WAITING') {
      const msg = `${item.customerNameFa} عزیز، کالای «${variant.titleFa}» (${variant.sku}) هم‌اکنون در انبار فولاد و قله شارژ شد. موجودی جدید: ${variant.sellableQty} عدد.`;
      const deliveryStatus = await dispatchSmsOrSimulate({
        mobilePhone: item.mobilePhone,
        messageFa: msg,
      });

      item.status = 'NOTIFIED';
      item.notifiedAt = nowIso;
      notifiedCount += 1;

      store.automationLogs.unshift({
        id: store.nextId++,
        logCode: `RST-${store.nextId}`,
        idempotencyKey: `RESTOCK_ALERT-${item.alertCode}-${nowIso.slice(0, 10)}`,
        triggerType: 'RESTOCK_ALERT',
        customerCode: item.alertCode,
        mobilePhone: item.mobilePhone,
        discountCode: null,
        messageFa: msg,
        deliveryStatus,
        actorUid: staff.uid,
        createdAt: nowIso,
      });
    }
  }

  return {
    variantId: variant.variantId,
    newSellableQty: variant.sellableQty,
    notifiedCount,
    messageFa: `موجودی ${variant.titleFa} به ${variant.sellableQty} عدد افزایش یافت و به ${notifiedCount} نفر در صف انتظار پیامک اطلاع‌رسانی ارسال شد.`,
  };
}

export async function upsertProductComplement(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ rule: ProductComplementRuleRecord; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'MANAGE_SEO_BLOG',
  ]);
  const parsed = complementUpsertSchema.parse(params.payload);
  if (parsed.sourceVariantId === parsed.targetVariantId) {
    throw new Error('کالای مبدا و کالای مکمل نمی‌توانند یکسان باشند.');
  }

  const store = getFallbackStore();
  const source = store.variants.find(
    (v) => v.variantId === parsed.sourceVariantId
  );
  const target = store.variants.find(
    (v) => v.variantId === parsed.targetVariantId
  );
  if (!source || !target) {
    throw new Error('کالای مبدا یا کالای مکمل انتخاب‌شده یافت نشد.');
  }

  const ruleCode = `CMP-1404-${Date.now().toString().slice(-4)}`;

  try {
    await ensureChapter15SeededInDb();
    const [inserted] = await db
      .insert(productComplements)
      .values({
        ruleCode,
        sourceVariantId: source.variantId,
        sourceSku: source.sku,
        sourceTitleFa: source.titleFa,
        targetVariantId: target.variantId,
        targetSku: target.sku,
        targetTitleFa: target.titleFa,
        reasonFa: parsed.reasonFa,
        bundleDiscountPercent: parsed.bundleDiscountPercent,
        coOccurrenceRatePercent: parsed.coOccurrenceRatePercent,
        isActive: true,
        updatedByUid: staff.uid,
      })
      .returning();

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH15_UPSERT_COMPLEMENT_RULE',
      entityType: 'product_complements',
      entityId: inserted.ruleCode,
      ipAddress: params.ipAddress,
      diffJson: {
        sourceSku: source.sku,
        targetSku: target.sku,
        bundleDiscountPercent: parsed.bundleDiscountPercent,
      },
    });

    return {
      rule: {
        id: inserted.id,
        ruleCode: inserted.ruleCode,
        sourceVariantId: inserted.sourceVariantId,
        sourceSku: inserted.sourceSku,
        sourceTitleFa: inserted.sourceTitleFa,
        targetVariantId: inserted.targetVariantId,
        targetSku: inserted.targetSku,
        targetTitleFa: inserted.targetTitleFa,
        reasonFa: inserted.reasonFa,
        bundleDiscountPercent: inserted.bundleDiscountPercent,
        coOccurrenceRatePercent: inserted.coOccurrenceRatePercent,
        isActive: inserted.isActive,
        updatedByUid: inserted.updatedByUid,
        updatedAt: inserted.updatedAt.toISOString(),
      },
      messageFa: `قاعده پیشنهاد مکمل «${target.titleFa}» برای «${source.titleFa}» ثبت شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const record: ProductComplementRuleRecord = {
    id: store.nextId++,
    ruleCode,
    sourceVariantId: source.variantId,
    sourceSku: source.sku,
    sourceTitleFa: source.titleFa,
    targetVariantId: target.variantId,
    targetSku: target.sku,
    targetTitleFa: target.titleFa,
    reasonFa: parsed.reasonFa,
    bundleDiscountPercent: parsed.bundleDiscountPercent,
    coOccurrenceRatePercent: parsed.coOccurrenceRatePercent,
    isActive: true,
    updatedByUid: staff.uid,
    updatedAt: new Date().toISOString(),
  };
  store.complementRules.unshift(record);

  return {
    rule: record,
    messageFa: `قاعده پیشنهاد مکمل «${target.titleFa}» برای «${source.titleFa}» ثبت شد.`,
  };
}

export async function addCrmCustomerNote(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ note: CrmCustomerNoteRecord; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'MANAGE_SEO_BLOG',
    'MODERATE_REVIEWS_RMA',
  ]);
  const parsed = crmNoteAddSchema.parse(params.payload);
  const store = getFallbackStore();

  try {
    await ensureChapter15SeededInDb();
    const [cust] = await db
      .select()
      .from(crmCustomerProfiles)
      .where(eq(crmCustomerProfiles.customerCode, parsed.customerCode))
      .limit(1);
    if (!cust) {
      throw new Error(`مشتری با کد «${parsed.customerCode}» یافت نشد.`);
    }

    const [inserted] = await db
      .insert(crmCustomerNotes)
      .values({
        customerId: cust.id,
        customerCode: cust.customerCode,
        noteTextFa: parsed.noteTextFa,
        categoryFa: parsed.categoryFa,
        authorUid: staff.uid,
      })
      .returning();

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH15_ADD_CRM_NOTE',
      entityType: 'crm_customer_notes',
      entityId: `${cust.customerCode}:${inserted.id}`,
      ipAddress: params.ipAddress,
      diffJson: { categoryFa: parsed.categoryFa },
    });

    return {
      note: {
        id: inserted.id,
        customerId: inserted.customerId,
        customerCode: inserted.customerCode,
        noteTextFa: inserted.noteTextFa,
        categoryFa: inserted.categoryFa,
        authorUid: inserted.authorUid,
        createdAt: inserted.createdAt.toISOString(),
      },
      messageFa: `یادداشت جدید در پرونده CRM مشتری «${cust.fullNameFa}» ثبت شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const cust = store.customers.find(
    (c) => c.customerCode === parsed.customerCode
  );
  if (!cust) {
    throw new Error(`مشتری با کد «${parsed.customerCode}» یافت نشد.`);
  }

  const note: CrmCustomerNoteRecord = {
    id: store.nextId++,
    customerId: cust.id,
    customerCode: cust.customerCode,
    noteTextFa: parsed.noteTextFa,
    categoryFa: parsed.categoryFa,
    authorUid: staff.uid,
    createdAt: new Date().toISOString(),
  };
  store.notes.unshift(note);

  return {
    note,
    messageFa: `یادداشت جدید در پرونده CRM مشتری «${cust.fullNameFa}» ثبت شد.`,
  };
}

export async function createCampaignLandingPage(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ campaign: CampaignLandingPageRecord; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'MANAGE_SEO_BLOG',
  ]);
  const parsed = campaignPageCreateSchema.parse(params.payload);
  const store = getFallbackStore();

  const campaignCode = `CMPG-1404-${Date.now().toString().slice(-4)}`;
  const discountCode =
    parsed.discountCode.trim().toUpperCase() ||
    `CMP${Date.now().toString().slice(-4)}`;

  try {
    await ensureChapter15SeededInDb();
    const existing = await db
      .select({ id: campaignLandingPages.id })
      .from(campaignLandingPages)
      .where(eq(campaignLandingPages.slug, parsed.slug))
      .limit(1);
    if (existing.length > 0) {
      throw new Error(`اسلاگ «${parsed.slug}» پیش‌تر برای کمپین دیگری ثبت شده است.`);
    }

    const [inserted] = await db
      .insert(campaignLandingPages)
      .values({
        campaignCode,
        slug: parsed.slug,
        titleFa: parsed.titleFa,
        subtitleFa: parsed.subtitleFa,
        heroCtaLabelFa: parsed.heroCtaLabelFa,
        discountCode,
        featuredSkusJson: parsed.featuredSkus,
        benefitsJson: parsed.benefits,
        formFieldsJson: parsed.formFields,
        status: 'PUBLISHED',
        submissionsCount: 0,
        createdByUid: staff.uid,
      })
      .returning();

    await issueCouponSafely({
      code: discountCode,
      titleFa: `کد کمپین ${parsed.titleFa}`,
      discountType: 'PERCENTAGE',
      discountValue: 10,
      maxDiscountToman: 2000000,
      minCartToman: 1500000,
    });

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH15_CREATE_CAMPAIGN_PAGE',
      entityType: 'campaign_landing_pages',
      entityId: inserted.slug,
      ipAddress: params.ipAddress,
      diffJson: { campaignCode, discountCode },
    });

    return {
      campaign: {
        id: inserted.id,
        campaignCode: inserted.campaignCode,
        slug: inserted.slug,
        titleFa: inserted.titleFa,
        subtitleFa: inserted.subtitleFa,
        heroCtaLabelFa: inserted.heroCtaLabelFa,
        discountCode: inserted.discountCode,
        featuredSkusJson: inserted.featuredSkusJson,
        benefitsJson: inserted.benefitsJson,
        formFieldsJson: inserted.formFieldsJson,
        status: 'PUBLISHED',
        submissionsCount: inserted.submissionsCount,
        createdByUid: inserted.createdByUid,
        createdAt: inserted.createdAt.toISOString(),
      },
      messageFa: `صفحه کمپین «${inserted.titleFa}» در آدرس /campaigns/${inserted.slug} منتشر شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  if (store.campaigns.some((c) => c.slug === parsed.slug)) {
    throw new Error(`اسلاگ «${parsed.slug}» پیش‌تر برای کمپین دیگری ثبت شده است.`);
  }

  const campaign: CampaignLandingPageRecord = {
    id: store.nextId++,
    campaignCode,
    slug: parsed.slug,
    titleFa: parsed.titleFa,
    subtitleFa: parsed.subtitleFa,
    heroCtaLabelFa: parsed.heroCtaLabelFa,
    discountCode,
    featuredSkusJson: parsed.featuredSkus,
    benefitsJson: parsed.benefits,
    formFieldsJson: parsed.formFields,
    status: 'PUBLISHED',
    submissionsCount: 0,
    createdByUid: staff.uid,
    createdAt: new Date().toISOString(),
  };
  store.campaigns.unshift(campaign);

  await issueCouponSafely({
    code: discountCode,
    titleFa: `کد کمپین ${parsed.titleFa}`,
    discountType: 'PERCENTAGE',
    discountValue: 10,
    maxDiscountToman: 2000000,
    minCartToman: 1500000,
  });

  return {
    campaign,
    messageFa: `صفحه کمپین «${campaign.titleFa}» در آدرس /campaigns/${campaign.slug} منتشر شد.`,
  };
}

export async function submitCampaignLeadForm(params: {
  payload: unknown;
  ipAddress: string;
}): Promise<{
  submission: CampaignSubmissionRecord;
  linkedCustomerCode: string;
  discountCode: string;
  bonusPointsAwarded: number;
  messageFa: string;
}> {
  const parsed = campaignLeadSubmitSchema.parse(params.payload);
  const mobileRes = validateIranianMobile(parsed.mobilePhone);
  if (!mobileRes.valid || !mobileRes.normalized) {
    throw new Error(mobileRes.reasonFa || 'شماره موبایل نامعتبر است.');
  }
  const normalizedPhone = mobileRes.normalized;
  const store = getFallbackStore();

  const validateRequiredAnswers = (campaign: CampaignLandingPageRecord) => {
    for (const field of campaign.formFieldsJson) {
      if (field.required) {
        const val = (parsed.answers[field.key] || '').trim();
        if (!val) {
          throw new Error(`تکمیل فیلد «${field.labelFa}» الزامی است.`);
        }
      }
    }
  };

  const bonusPointsAwarded = 150;
  const submissionCode = `LEAD-1404-${Date.now().toString().slice(-5)}`;

  try {
    await ensureChapter15SeededInDb();
    const [campaignRow] = await db
      .select()
      .from(campaignLandingPages)
      .where(eq(campaignLandingPages.slug, parsed.slug))
      .limit(1);
    if (!campaignRow || campaignRow.status !== 'PUBLISHED') {
      throw new Error(`صفحه کمپین «${parsed.slug}» یافت نشد یا منتشر نشده است.`);
    }

    const campaign: CampaignLandingPageRecord = {
      id: campaignRow.id,
      campaignCode: campaignRow.campaignCode,
      slug: campaignRow.slug,
      titleFa: campaignRow.titleFa,
      subtitleFa: campaignRow.subtitleFa,
      heroCtaLabelFa: campaignRow.heroCtaLabelFa,
      discountCode: campaignRow.discountCode,
      featuredSkusJson: campaignRow.featuredSkusJson,
      benefitsJson: campaignRow.benefitsJson,
      formFieldsJson: campaignRow.formFieldsJson,
      status: 'PUBLISHED',
      submissionsCount: campaignRow.submissionsCount,
      createdByUid: campaignRow.createdByUid,
      createdAt: campaignRow.createdAt.toISOString(),
    };

    validateRequiredAnswers(campaign);

    const [existingCust] = await db
      .select()
      .from(crmCustomerProfiles)
      .where(eq(crmCustomerProfiles.mobilePhone, normalizedPhone))
      .limit(1);

    let linkedCustomerId: number;
    let linkedCustomerCode: string;

    if (existingCust) {
      const nextPoints = existingCust.loyaltyPoints + bonusPointsAwarded;
      const scored = computeRfmScoreAndSegment({
        lastOrderDaysAgo: existingCust.lastOrderDaysAgo,
        totalOrdersCount: existingCust.totalOrdersCount,
        totalSpendToman: existingCust.totalSpendToman,
        loyaltyPoints: nextPoints,
      });
      await db
        .update(crmCustomerProfiles)
        .set({
          loyaltyPoints: nextPoints,
          loyaltyTierFa: scored.loyaltyTierFa,
          updatedAt: new Date(),
        })
        .where(eq(crmCustomerProfiles.id, existingCust.id));
      linkedCustomerId = existingCust.id;
      linkedCustomerCode = existingCust.customerCode;
    } else {
      linkedCustomerCode = `CRM-1404-${Date.now().toString().slice(-4)}`;
      const scored = computeRfmScoreAndSegment({
        lastOrderDaysAgo: 0,
        totalOrdersCount: 0,
        totalSpendToman: 0,
        loyaltyPoints: bonusPointsAwarded,
      });
      const [newCust] = await db
        .insert(crmCustomerProfiles)
        .values({
          customerCode: linkedCustomerCode,
          fullNameFa: parsed.customerNameFa,
          mobilePhone: normalizedPhone,
          birthdayJalaliFa: '',
          cityFa: parsed.answers.city || 'تهران',
          totalOrdersCount: 0,
          totalSpendToman: 0,
          lastOrderDaysAgo: 0,
          rScore: scored.rScore,
          fScore: scored.fScore,
          mScore: scored.mScore,
          rfmSegment: scored.rfmSegment,
          loyaltyPoints: bonusPointsAwarded,
          loyaltyTierFa: scored.loyaltyTierFa,
          abandonedCartHoursAgo: null,
          abandonedCartSku: null,
          abandonedCartValueToman: 0,
        })
        .returning();
      linkedCustomerId = newCust.id;
    }

    await db.insert(loyaltyPointLedgers).values({
      txCode: `LYL-${Date.now().toString().slice(-6)}`,
      customerId: linkedCustomerId,
      customerCode: linkedCustomerCode,
      deltaPoints: bonusPointsAwarded,
      reasonFa: `پاداش ثبت فرم کمپین «${campaign.titleFa}»`,
      couponCodeIssued: campaign.discountCode || null,
      actorUid: 'CAMPAIGN_FORM',
    });

    const [insertedSub] = await db
      .insert(campaignFormSubmissions)
      .values({
        submissionCode,
        campaignCode: campaign.campaignCode,
        slug: campaign.slug,
        customerNameFa: parsed.customerNameFa,
        mobilePhone: normalizedPhone,
        answersJson: parsed.answers,
        linkedCustomerCode,
      })
      .returning();

    await db
      .update(campaignLandingPages)
      .set({ submissionsCount: campaignRow.submissionsCount + 1 })
      .where(eq(campaignLandingPages.id, campaignRow.id));

    await writeAuditLogSafely({
      actorUid: 'CAMPAIGN_FORM',
      actorRole: 'CUSTOMER',
      action: 'CH15_SUBMIT_CAMPAIGN_LEAD',
      entityType: 'campaign_form_submissions',
      entityId: insertedSub.submissionCode,
      ipAddress: params.ipAddress,
      diffJson: { slug: campaign.slug, linkedCustomerCode },
    });

    return {
      submission: {
        id: insertedSub.id,
        submissionCode: insertedSub.submissionCode,
        campaignCode: insertedSub.campaignCode,
        slug: insertedSub.slug,
        customerNameFa: insertedSub.customerNameFa,
        mobilePhone: insertedSub.mobilePhone,
        answersJson: insertedSub.answersJson || {},
        linkedCustomerCode: insertedSub.linkedCustomerCode,
        createdAt: insertedSub.createdAt.toISOString(),
      },
      linkedCustomerCode,
      discountCode: campaign.discountCode,
      bonusPointsAwarded,
      messageFa: `ثبت‌نام شما با موفقیت در Mini-CRM (${linkedCustomerCode}) ثبت شد و ${bonusPointsAwarded} امتیاز باشگاه مشتریان دریافت کردید.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const campaign = store.campaigns.find(
    (c) => c.slug === parsed.slug && c.status === 'PUBLISHED'
  );
  if (!campaign) {
    throw new Error(`صفحه کمپین «${parsed.slug}» یافت نشد یا منتشر نشده است.`);
  }
  validateRequiredAnswers(campaign);

  let cust = store.customers.find((c) => c.mobilePhone === normalizedPhone);
  if (cust) {
    cust.loyaltyPoints += bonusPointsAwarded;
    const scored = computeRfmScoreAndSegment({
      lastOrderDaysAgo: cust.lastOrderDaysAgo,
      totalOrdersCount: cust.totalOrdersCount,
      totalSpendToman: cust.totalSpendToman,
      loyaltyPoints: cust.loyaltyPoints,
    });
    cust.loyaltyTierFa = scored.loyaltyTierFa;
    cust.updatedAt = new Date().toISOString();
  } else {
    const newCode = `CRM-1404-${store.nextId++}`;
    const scored = computeRfmScoreAndSegment({
      lastOrderDaysAgo: 0,
      totalOrdersCount: 0,
      totalSpendToman: 0,
      loyaltyPoints: bonusPointsAwarded,
    });
    cust = {
      id: store.nextId++,
      customerCode: newCode,
      fullNameFa: parsed.customerNameFa,
      mobilePhone: normalizedPhone,
      birthdayJalaliFa: '',
      cityFa: parsed.answers.city || 'تهران',
      totalOrdersCount: 0,
      totalSpendToman: 0,
      lastOrderDaysAgo: 0,
      ...scored,
      loyaltyPoints: bonusPointsAwarded,
      abandonedCartHoursAgo: null,
      abandonedCartSku: null,
      abandonedCartValueToman: 0,
      updatedAt: new Date().toISOString(),
    };
    store.customers.unshift(cust);
  }

  store.loyaltyLedgers.unshift({
    id: store.nextId++,
    txCode: `LYL-${store.nextId}`,
    customerId: cust.id,
    customerCode: cust.customerCode,
    deltaPoints: bonusPointsAwarded,
    reasonFa: `پاداش ثبت فرم کمپین «${campaign.titleFa}»`,
    couponCodeIssued: campaign.discountCode || null,
    actorUid: 'CAMPAIGN_FORM',
    createdAt: new Date().toISOString(),
  });

  const sub: CampaignSubmissionRecord = {
    id: store.nextId++,
    submissionCode,
    campaignCode: campaign.campaignCode,
    slug: campaign.slug,
    customerNameFa: parsed.customerNameFa,
    mobilePhone: normalizedPhone,
    answersJson: parsed.answers,
    linkedCustomerCode: cust.customerCode,
    createdAt: new Date().toISOString(),
  };
  store.submissions.unshift(sub);
  campaign.submissionsCount += 1;

  return {
    submission: sub,
    linkedCustomerCode: cust.customerCode,
    discountCode: campaign.discountCode,
    bonusPointsAwarded,
    messageFa: `ثبت‌نام شما با موفقیت در Mini-CRM (${cust.customerCode}) ثبت شد و ${bonusPointsAwarded} امتیاز باشگاه مشتریان دریافت کردید.`,
  };
}

export type ChapterFifteenExcelReportType =
  | 'RFM_CUSTOMERS'
  | 'AUTOMATION_WAITLIST';

export async function generateChapterFifteenExcelReport(params: {
  reportType: ChapterFifteenExcelReportType;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  exportCode: string;
  fileName: string;
  xml: string;
  recordCount: number;
  summaryFa: string;
}> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'MANAGE_SEO_BLOG',
    'MODERATE_REVIEWS_RMA',
  ]);
  const snap = await getChapterFifteenSnapshot();
  const jalaliNow = formatJalaliDate(new Date(), 'yyyy/MM/dd');
  const exportCode = `RPT-CH15-${Date.now().toString().slice(-5)}`;

  let columns: ExcelColumnSpec[] = [];
  let rows: Array<Record<string, string | number | null | undefined>> = [];
  let sheetNameFa = '';
  let reportTitleFa = '';
  let fileName = '';

  if (params.reportType === 'RFM_CUSTOMERS') {
    sheetNameFa = 'تحلیل RFM و باشگاه';
    reportTitleFa = 'گزارش سگمنت‌بندی RFM، امتیاز وفاداری و سبدهای رهاشده (فصل ۱۵)';
    fileName = `RFM-Loyalty-${jalaliNow.replace(/\//g, '-')}.xls`;
    columns = [
      { headerFa: 'کد مشتری', key: 'customerCode', widthPx: 120, type: 'String' },
      { headerFa: 'نام و نام خانوادگی', key: 'fullNameFa', widthPx: 220, type: 'String' },
      { headerFa: 'موبایل', key: 'mobilePhone', widthPx: 120, type: 'String' },
      { headerFa: 'سگمنت RFM', key: 'segmentFa', widthPx: 170, type: 'String' },
      { headerFa: 'امتیاز R/F/M', key: 'rfmTriple', widthPx: 100, type: 'String' },
      { headerFa: 'تعداد سفارش', key: 'totalOrdersCount', widthPx: 100, type: 'Number' },
      { headerFa: 'جمع خرید (تومان)', key: 'totalSpendToman', widthPx: 150, type: 'Number' },
      { headerFa: 'امتیاز باشگاه', key: 'loyaltyPoints', widthPx: 110, type: 'Number' },
      { headerFa: 'سطح باشگاه', key: 'loyaltyTierFa', widthPx: 120, type: 'String' },
    ];
    rows = snap.customers.map((c) => ({
      customerCode: c.customerCode,
      fullNameFa: c.fullNameFa,
      mobilePhone: c.mobilePhone,
      segmentFa: RFM_SEGMENT_META[c.rfmSegment].titleFa,
      rfmTriple: `${c.rScore}-${c.fScore}-${c.mScore}`,
      totalOrdersCount: c.totalOrdersCount,
      totalSpendToman: c.totalSpendToman,
      loyaltyPoints: c.loyaltyPoints,
      loyaltyTierFa: c.loyaltyTierFa,
    }));
  } else {
    sheetNameFa = 'پیامک و خبرم کن';
    reportTitleFa = 'گزارش اتوماسیون پیامکی و صف انتظار موجودی (فصل ۱۵)';
    fileName = `Automation-Waitlist-${jalaliNow.replace(/\//g, '-')}.xls`;
    columns = [
      { headerFa: 'نوع رویداد / کد', key: 'refCode', widthPx: 130, type: 'String' },
      { headerFa: 'عنوان رویداد', key: 'titleFa', widthPx: 220, type: 'String' },
      { headerFa: 'مشتری / کد', key: 'customerRef', widthPx: 160, type: 'String' },
      { headerFa: 'شماره موبایل', key: 'mobilePhone', widthPx: 120, type: 'String' },
      { headerFa: 'کد تخفیف / SKU', key: 'extraCode', widthPx: 140, type: 'String' },
      { headerFa: 'وضعیت', key: 'statusFa', widthPx: 130, type: 'String' },
    ];
    const logRows = snap.automationLogs.map((l) => ({
      refCode: l.logCode,
      titleFa: TRIGGER_TYPE_LABELS_FA[l.triggerType],
      customerRef: l.customerCode,
      mobilePhone: l.mobilePhone,
      extraCode: l.discountCode || '—',
      statusFa: l.deliveryStatus === 'SENT_LIVE' ? 'ارسال واقعی' : 'شبیه‌سازی تاییدشده',
    }));
    const waitRows = snap.waitlistAlerts.map((w) => ({
      refCode: w.alertCode,
      titleFa: `خبرم کن: ${w.productTitleFa}`,
      customerRef: w.customerNameFa,
      mobilePhone: w.mobilePhone,
      extraCode: w.sku,
      statusFa: w.status === 'WAITING' ? 'در صف انتظار' : 'اطلاع‌رسانی‌شده',
    }));
    rows = [...logRows, ...waitRows];
  }

  const xml = buildRtlExcelXml({
    sheetNameFa,
    reportTitleFa,
    jalaliRangeFa: `تاریخ تهیه: ${jalaliNow}`,
    columns,
    rows,
  });

  const summaryFa = `خروجی اکسل راست‌به‌چپ «${reportTitleFa}» با ${rows.length} ردیف صادر شد.`;

  try {
    await db.insert(adminReportExports).values({
      exportCode,
      reportType: params.reportType,
      exportFormat: 'EXCEL_XLS',
      jalaliDateRangeFa: jalaliNow,
      recordCount: rows.length,
      actorUid: staff.uid,
      summaryFa,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'CH15_EXPORT_EXCEL_REPORT',
    entityType: 'admin_report_exports',
    entityId: exportCode,
    ipAddress: params.ipAddress,
    diffJson: { reportType: params.reportType, recordCount: rows.length },
  });

  return {
    exportCode,
    fileName,
    xml,
    recordCount: rows.length,
    summaryFa,
  };
}
