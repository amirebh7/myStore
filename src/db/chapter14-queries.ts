import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminReportExports,
  auditLogs,
  b2bCreditInstallments,
  b2bPartners,
  b2bPriceTiers,
  b2bProformaInvoices,
  bnplCreditTransactions,
  productBundleItems,
  productBundles,
  users,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import {
  validateIranianMobile,
  validateIranianNationalCode,
  validateIranianSheba,
} from '../../lib/validators/iranian-zod.ts';
import {
  buildRtlExcelXml,
  type ExcelColumnSpec,
} from '../../lib/reports/excel-exporter.ts';
import { formatJalaliDate } from '../../lib/jalali.ts';
import {
  b2bInstallmentSettleSchema,
  b2bPartnerUpsertSchema,
  b2bPartnerVerifySchema,
  b2bProformaCreateSchema,
  b2bTierUpsertSchema,
  BNPL_GATEWAY_CATALOG,
  bnplCheckoutCreateSchema,
  bundleOrderExecuteSchema,
  computeBnplSchedule,
  computeBundleAvailabilityAndPricing,
  computeTieredWholesalePrice,
  productBundleCreateSchema,
  validateSafeBnplApiUrl,
  type B2bCreditInstallmentRecord,
  type B2bPartnerRecord,
  type B2bPriceTierRecord,
  type B2bProformaItemRecord,
  type B2bProformaRecord,
  type B2bTierLevel,
  type B2bVerificationStatus,
  type BnplCreditTransactionRecord,
  type BnplGatewayCode,
  type BundlePricingMode,
  type ChapterFourteenSnapshot,
  type ChapterFourteenVariantStockSummary,
  type ProductBundleRecord,
} from '../../lib/b2b/b2b-bundle-bnpl-engine.ts';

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
  'STAFF-B2B-01': {
    uid: 'STAFF-B2B-01',
    fullNameFa: 'مدیر فروش عمده و همکاران (B2B)',
    roles: ['B2B_MANAGER'],
    allowedWarehouseIds: [1, 2],
  },
  'STAFF-FIN-01': {
    uid: 'STAFF-FIN-01',
    fullNameFa: 'کارشناس مالی و اعتبارات',
    roles: ['FINANCE_SPECIALIST'],
    allowedWarehouseIds: [],
  },
  'STAFF-CONTENT-01': {
    uid: 'STAFF-CONTENT-01',
    fullNameFa: 'مدیر کاتالوگ و بسته‌های ترکیبی',
    roles: ['CONTENT_MANAGER'],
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
};

interface FallbackVariantStock {
  variantId: number;
  sku: string;
  titleFa: string;
  retailPriceToman: number;
  replacementCostToman: number;
  warehouses: Array<{
    warehouseId: number;
    warehouseNameFa: string;
    onHand: number;
    reserved: number;
  }>;
}

interface RawTierSeed {
  id: number;
  variantId: number;
  sku: string;
  productTitleFa: string;
  minQty: number;
  maxQty: number | null;
  discountPercentTenths: number;
  overrideUnitPriceToman: number;
  floorMarginPercent: number;
  isActive: boolean;
  updatedByUid: string;
  updatedAt: string;
}

interface RawBundleSeed {
  id: number;
  bundleCode: string;
  slug: string;
  titleFa: string;
  categoryFa: string;
  descriptionFa: string;
  pricingMode: BundlePricingMode;
  bundleDiscountPercentTenths: number;
  fixedBundlePriceToman: number;
  isActive: boolean;
  items: Array<{
    id: number;
    bundleId: number;
    variantId: number;
    sku: string;
    titleFa: string;
    qtyPerBundle: number;
    unitRetailPriceToman: number;
    replacementCostToman: number;
  }>;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

interface ChapterFourteenRuntimeFallbackStore {
  partners: B2bPartnerRecord[];
  tiers: RawTierSeed[];
  proformas: B2bProformaRecord[];
  bundles: RawBundleSeed[];
  bnplTransactions: BnplCreditTransactionRecord[];
  variants: FallbackVariantStock[];
  nextId: number;
}

declare global {
  var _fgChapter14Fallback: ChapterFourteenRuntimeFallbackStore | undefined;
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

function isGatewayLiveConfigured(gatewayCode: BnplGatewayCode): boolean {
  if (gatewayCode === 'INTERNAL_B2B_CREDIT') return true;
  if (gatewayCode === 'SNAPP_PAY') {
    const key = process.env.SNAPPPAY_API_KEY?.trim();
    const url = process.env.SNAPPPAY_API_URL?.trim();
    return Boolean(key && url && validateSafeBnplApiUrl(url, 'SNAPP_PAY').valid);
  }
  if (gatewayCode === 'TARA') {
    const key = process.env.TARA_API_KEY?.trim();
    const url = process.env.TARA_API_URL?.trim();
    return Boolean(key && url && validateSafeBnplApiUrl(url, 'TARA').valid);
  }
  const key = process.env.DIGIPAY_API_KEY?.trim();
  const url = process.env.DIGIPAY_API_URL?.trim();
  return Boolean(key && url && validateSafeBnplApiUrl(url, 'DIGIPAY').valid);
}

function createInitialFallbackStore(): ChapterFourteenRuntimeFallbackStore {
  const variants: FallbackVariantStock[] = [
    {
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      titleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      retailPriceToman: 11820000,
      replacementCostToman: 9318400,
      warehouses: [
        {
          warehouseId: 1,
          warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
          onHand: 18,
          reserved: 2,
        },
        {
          warehouseId: 2,
          warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
          onHand: 4,
          reserved: 0,
        },
      ],
    },
    {
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      titleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      retailPriceToman: 9100000,
      replacementCostToman: 7155200,
      warehouses: [
        {
          warehouseId: 1,
          warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
          onHand: 12,
          reserved: 1,
        },
      ],
    },
    {
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      titleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      retailPriceToman: 5000000,
      replacementCostToman: 3827200,
      warehouses: [
        {
          warehouseId: 2,
          warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
          onHand: 24,
          reserved: 3,
        },
        {
          warehouseId: 1,
          warehouseNameFa: 'انبار ابزارآلات صنعتی (مشهد)',
          onHand: 3,
          reserved: 0,
        },
      ],
    },
    {
      variantId: 4,
      sku: 'FG-STV-TIT-3200',
      titleFa: 'سرشعله تیتانیومی کمپینگ ۳۲۰۰ وات تاشو قله',
      retailPriceToman: 1850000,
      replacementCostToman: 1414400,
      warehouses: [
        {
          warehouseId: 2,
          warehouseNameFa: 'انبار لوازم کمپینگ و کوهنوردی (تهران)',
          onHand: 42,
          reserved: 4,
        },
      ],
    },
  ];

  const partners: B2bPartnerRecord[] = [
    {
      id: 1,
      partnerCode: 'B2B-1404-101',
      companyNameFa: 'شرکت فنی و مهندسی البرز ابزار توس',
      contactNameFa: 'مهندس رضا محمدی',
      mobilePhone: '09151112233',
      nationalId: '0921849301',
      economicCode: '411592837461',
      shebaNumber: 'IR640170000000109283746501',
      guildLicenseCode: 'GLD-MSH-8842',
      tierLevel: 'GOLD',
      verificationStatus: 'APPROVED',
      creditLimitToman: 650000000,
      creditUsedToman: 112000000,
      creditAvailableToman: 538000000,
      creditTermDays: 45,
      notesFa: 'پیمانکار دائمی تجهیزات کارگاهی با تسویه منظم ماهانه',
      verifiedByUid: 'STAFF-B2B-01',
      verifiedAt: '2026-12-01T08:30:00.000Z',
      createdAt: '2026-11-28T09:00:00.000Z',
      updatedAt: '2026-12-01T08:30:00.000Z',
    },
    {
      id: 2,
      partnerCode: 'B2B-1404-102',
      companyNameFa: 'فروشگاه تجهیزات کوهنوردی قله‌نوردان البرز',
      contactNameFa: 'سارا حسینی',
      mobilePhone: '09123456789',
      nationalId: '0084920137',
      economicCode: '411601928374',
      shebaNumber: 'IR140560081580001928374101',
      guildLicenseCode: 'GLD-TEH-3910',
      tierLevel: 'SILVER',
      verificationStatus: 'PENDING',
      creditLimitToman: 250000000,
      creditUsedToman: 0,
      creditAvailableToman: 250000000,
      creditTermDays: 30,
      notesFa: 'مدارک جواز کسب و شبا بارگذاری شده؛ منتظر تایید مدیر B2B',
      verifiedByUid: null,
      verifiedAt: null,
      createdAt: '2026-12-09T11:20:00.000Z',
      updatedAt: '2026-12-09T11:20:00.000Z',
    },
    {
      id: 3,
      partnerCode: 'B2B-1404-103',
      companyNameFa: 'کارگاه تاسیسات و سازه فولاد سپاهان',
      contactNameFa: 'امیرحسین شریفی',
      mobilePhone: '09132004455',
      nationalId: '1284920152',
      economicCode: '411482910384',
      shebaNumber: 'IR820190000000301928374612',
      guildLicenseCode: 'GLD-ISF-7715',
      tierLevel: 'BRONZE',
      verificationStatus: 'APPROVED',
      creditLimitToman: 180000000,
      creditUsedToman: 42000000,
      creditAvailableToman: 138000000,
      creditTermDays: 30,
      notesFa: 'خریدار دوره‌ای بسته‌های ابزارآلات و ترازهای لیزری',
      verifiedByUid: 'STAFF-SUPER-01',
      verifiedAt: '2026-12-04T14:10:00.000Z',
      createdAt: '2026-12-02T10:00:00.000Z',
      updatedAt: '2026-12-04T14:10:00.000Z',
    },
  ];

  const tiers: RawTierSeed[] = [
    {
      id: 1,
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      productTitleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      minQty: 3,
      maxQty: 9,
      discountPercentTenths: 60, // 6.0%
      overrideUnitPriceToman: 0,
      floorMarginPercent: 10,
      isActive: true,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 2,
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      productTitleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      minQty: 10,
      maxQty: null,
      discountPercentTenths: 110, // 11.0%
      overrideUnitPriceToman: 0,
      floorMarginPercent: 10,
      isActive: true,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 3,
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      productTitleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      minQty: 5,
      maxQty: null,
      discountPercentTenths: 80, // 8.0%
      overrideUnitPriceToman: 0,
      floorMarginPercent: 10,
      isActive: true,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 4,
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      productTitleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      minQty: 5,
      maxQty: 14,
      discountPercentTenths: 70, // 7.0%
      overrideUnitPriceToman: 0,
      floorMarginPercent: 10,
      isActive: true,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 5,
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      productTitleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      minQty: 15,
      maxQty: null,
      discountPercentTenths: 120, // 12.0%
      overrideUnitPriceToman: 0,
      floorMarginPercent: 10,
      isActive: true,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 6,
      variantId: 4,
      sku: 'FG-STV-TIT-3200',
      productTitleFa: 'سرشعله تیتانیومی کمپینگ ۳۲۰۰ وات تاشو قله',
      minQty: 10,
      maxQty: null,
      discountPercentTenths: 100, // 10.0%
      overrideUnitPriceToman: 0,
      floorMarginPercent: 10,
      isActive: true,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: '2026-12-05T09:00:00.000Z',
    },
  ];

  const bundles: RawBundleSeed[] = [
    {
      id: 1,
      bundleCode: 'BND-1404-PROKIT',
      slug: 'pro-workshop-drill-laser-kit',
      titleFa: 'پکیج کامل کارگاه حرفه‌ای (دریل شارژی + تراز لیزری ۴ بعدی)',
      categoryFa: 'کیت‌های ابزارآلات صنعتی',
      descriptionFa:
        'ست کامل نصب و اندازه‌گیری مهندسی شامل یک دستگاه دریل چکشی براشلس ۲۰ ولت و یک تراز لیزری ۱۶ خط نور سبز با کسر خودکار موجودی هر دو قلم.',
      pricingMode: 'SUM_MINUS_PERCENT',
      bundleDiscountPercentTenths: 75, // 7.5%
      fixedBundlePriceToman: 0,
      isActive: true,
      items: [
        {
          id: 1,
          bundleId: 1,
          variantId: 1,
          sku: 'FG-DRL-20V-PRO',
          titleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
          qtyPerBundle: 1,
          unitRetailPriceToman: 11820000,
          replacementCostToman: 9318400,
        },
        {
          id: 2,
          bundleId: 1,
          variantId: 2,
          sku: 'FG-LSR-16L-4D',
          titleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
          qtyPerBundle: 1,
          unitRetailPriceToman: 9100000,
          replacementCostToman: 7155200,
        },
      ],
      createdByUid: 'STAFF-CONTENT-01',
      createdAt: '2026-12-02T10:00:00.000Z',
      updatedAt: '2026-12-08T10:00:00.000Z',
    },
    {
      id: 2,
      bundleCode: 'BND-1404-ALPCAMP',
      slug: 'alpine-4season-camp-bundle',
      titleFa: 'پک صعود و کمپینگ ۴ فصل قله (چادر دوپوش + ۲ عدد سرشعله تیتانیوم)',
      categoryFa: 'کیت‌های کمپینگ و کوهنوردی',
      descriptionFa:
        'پکیج ویژه تیم‌های کوهنوردی شامل ۱ چادر ۴ فصل آلومینیومی و ۲ عدد سرشعله تیتانیومی ۳۲۰۰ وات با محاسبه لحظه‌ای گلوگاه انبار.',
      pricingMode: 'SUM_MINUS_PERCENT',
      bundleDiscountPercentTenths: 90, // 9.0%
      fixedBundlePriceToman: 0,
      isActive: true,
      items: [
        {
          id: 3,
          bundleId: 2,
          variantId: 3,
          sku: 'FG-TNT-ALP-4S',
          titleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
          qtyPerBundle: 1,
          unitRetailPriceToman: 5000000,
          replacementCostToman: 3827200,
        },
        {
          id: 4,
          bundleId: 2,
          variantId: 4,
          sku: 'FG-STV-TIT-3200',
          titleFa: 'سرشعله تیتانیومی کمپینگ ۳۲۰۰ وات تاشو قله',
          qtyPerBundle: 2,
          unitRetailPriceToman: 1850000,
          replacementCostToman: 1414400,
        },
      ],
      createdByUid: 'STAFF-CONTENT-01',
      createdAt: '2026-12-03T12:00:00.000Z',
      updatedAt: '2026-12-08T12:00:00.000Z',
    },
  ];

  const proformas: B2bProformaRecord[] = [
    {
      id: 1,
      proformaCode: 'PF-1404-9001',
      partnerId: 1,
      partnerCode: 'B2B-1404-101',
      companyNameFa: 'شرکت فنی و مهندسی البرز ابزار توس',
      itemsJson: [
        {
          variantId: 1,
          sku: 'FG-DRL-20V-PRO',
          titleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
          qty: 10,
          retailUnitPriceToman: 11820000,
          wholesaleUnitPriceToman: 10290000,
          discountPercent: 12.9,
          lineTotalToman: 102900000,
        },
        {
          variantId: 2,
          sku: 'FG-LSR-16L-4D',
          titleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
          qty: 5,
          retailUnitPriceToman: 9100000,
          wholesaleUnitPriceToman: 8190000,
          discountPercent: 10.0,
          lineTotalToman: 40950000,
        },
      ],
      subtotalRetailToman: 163700000,
      totalWholesaleToman: 143850000,
      totalDiscountToman: 19850000,
      paymentMode: 'INTERNAL_B2B_CREDIT',
      status: 'ISSUED',
      validUntilJalaliFa: '۱۴۰۴/۱۰/۰۵',
      notesFa: 'سفارش تجهیز پروژه خط ۲ مترو مشهد با تسویه ۴۵ روزه',
      createdByUid: 'STAFF-B2B-01',
      createdAt: '2026-12-09T10:15:00.000Z',
    },
  ];

  const bnplTransactions: BnplCreditTransactionRecord[] = [
    {
      id: 1,
      txCode: 'BNPL-1404-7001',
      idempotencyKey: 'SEED-BNPL-7001',
      referenceCode: 'PF-1404-9001',
      partnerId: 1,
      partnerCode: 'B2B-1404-101',
      customerNameFa: 'شرکت فنی و مهندسی البرز ابزار توس',
      gatewayCode: 'INTERNAL_B2B_CREDIT',
      gatewayTitleFa: BNPL_GATEWAY_CATALOG.INTERNAL_B2B_CREDIT.titleFa,
      totalAmountToman: 160000000,
      downPaymentToman: 48000000,
      financedAmountToman: 112000000,
      installmentsCount: 2,
      feePercentTenths: 0,
      feeAmountToman: 0,
      monthlyInstallmentToman: 56000000,
      status: 'APPROVED_ACTIVE',
      gatewayRefCode: 'CRD-INT-991042',
      executionMode: 'SANDBOX_SIMULATION',
      installments: [
        {
          id: 1,
          installmentCode: 'INST-7001-1',
          txId: 1,
          txCode: 'BNPL-1404-7001',
          partnerId: 1,
          partnerCode: 'B2B-1404-101',
          installmentNumber: 1,
          dueDateJalaliFa: '۱۴۰۴/۱۰/۱۵',
          amountToman: 56000000,
          status: 'UPCOMING',
          paidAt: null,
          settledByUid: null,
        },
        {
          id: 2,
          installmentCode: 'INST-7001-2',
          txId: 1,
          txCode: 'BNPL-1404-7001',
          partnerId: 1,
          partnerCode: 'B2B-1404-101',
          installmentNumber: 2,
          dueDateJalaliFa: '۱۴۰۴/۱۱/۱۵',
          amountToman: 56000000,
          status: 'UPCOMING',
          paidAt: null,
          settledByUid: null,
        },
      ],
      actorUid: 'STAFF-B2B-01',
      createdAt: '2026-12-08T11:30:00.000Z',
      updatedAt: '2026-12-08T11:30:00.000Z',
    },
    {
      id: 2,
      txCode: 'BNPL-1404-7002',
      idempotencyKey: 'SEED-BNPL-7002',
      referenceCode: 'BND-1404-PROKIT',
      partnerId: null,
      partnerCode: null,
      customerNameFa: 'مهندس سهراب رضایی (خریدار کیت کارگاهی)',
      gatewayCode: 'SNAPP_PAY',
      gatewayTitleFa: BNPL_GATEWAY_CATALOG.SNAPP_PAY.titleFa,
      totalAmountToman: 19350000,
      downPaymentToman: 4837500,
      financedAmountToman: 14512500,
      installmentsCount: 4,
      feePercentTenths: 0,
      feeAmountToman: 0,
      monthlyInstallmentToman: 3628125,
      status: 'APPROVED_ACTIVE',
      gatewayRefCode: 'SNP-4092817',
      executionMode: 'SANDBOX_SIMULATION',
      installments: [
        {
          id: 3,
          installmentCode: 'INST-7002-1',
          txId: 2,
          txCode: 'BNPL-1404-7002',
          partnerId: null,
          partnerCode: null,
          installmentNumber: 1,
          dueDateJalaliFa: '۱۴۰۴/۱۰/۰۱',
          amountToman: 3628125,
          status: 'PAID',
          paidAt: '2026-12-10T09:00:00.000Z',
          settledByUid: 'STAFF-FIN-01',
        },
        {
          id: 4,
          installmentCode: 'INST-7002-2',
          txId: 2,
          txCode: 'BNPL-1404-7002',
          partnerId: null,
          partnerCode: null,
          installmentNumber: 2,
          dueDateJalaliFa: '۱۴۰۴/۱۱/۰۱',
          amountToman: 3628125,
          status: 'UPCOMING',
          paidAt: null,
          settledByUid: null,
        },
        {
          id: 5,
          installmentCode: 'INST-7002-3',
          txId: 2,
          txCode: 'BNPL-1404-7002',
          partnerId: null,
          partnerCode: null,
          installmentNumber: 3,
          dueDateJalaliFa: '۱۴۰۴/۱۲/۰۱',
          amountToman: 3628125,
          status: 'UPCOMING',
          paidAt: null,
          settledByUid: null,
        },
        {
          id: 6,
          installmentCode: 'INST-7002-4',
          txId: 2,
          txCode: 'BNPL-1404-7002',
          partnerId: null,
          partnerCode: null,
          installmentNumber: 4,
          dueDateJalaliFa: '۱۴۰۵/۰۱/۰۱',
          amountToman: 3628125,
          status: 'UPCOMING',
          paidAt: null,
          settledByUid: null,
        },
      ],
      actorUid: 'STAFF-FIN-01',
      createdAt: '2026-12-09T14:20:00.000Z',
      updatedAt: '2026-12-10T09:00:00.000Z',
    },
  ];

  return {
    partners,
    tiers,
    proformas,
    bundles,
    bnplTransactions,
    variants,
    nextId: 500,
  };
}

function getFallbackStore(): ChapterFourteenRuntimeFallbackStore {
  if (!global._fgChapter14Fallback) {
    global._fgChapter14Fallback = createInitialFallbackStore();
  }
  return global._fgChapter14Fallback;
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

function buildVariantStockSummaries(
  store: ChapterFourteenRuntimeFallbackStore
): ChapterFourteenVariantStockSummary[] {
  return store.variants.map((v) => {
    let totalOnHand = 0;
    let totalReserved = 0;
    let totalSellable = 0;
    const warehouses = v.warehouses.map((w) => {
      const sellable = Math.max(0, w.onHand - w.reserved);
      totalOnHand += w.onHand;
      totalReserved += w.reserved;
      totalSellable += sellable;
      return {
        warehouseId: w.warehouseId,
        warehouseNameFa: w.warehouseNameFa,
        onHand: w.onHand,
        reserved: w.reserved,
        sellable,
      };
    });
    return {
      variantId: v.variantId,
      sku: v.sku,
      titleFa: v.titleFa,
      retailPriceToman: v.retailPriceToman,
      replacementCostToman: v.replacementCostToman,
      totalOnHand,
      totalReserved,
      totalSellable,
      warehouses,
    };
  });
}

function computePriceTiersForSnapshot(
  store: ChapterFourteenRuntimeFallbackStore
): B2bPriceTierRecord[] {
  const variantById = new Map(store.variants.map((v) => [v.variantId, v]));
  return store.tiers.map((tier) => {
    const v = variantById.get(tier.variantId);
    const retail = v?.retailPriceToman ?? 5000000;
    const repl = v?.replacementCostToman ?? 3800000;
    const calc = computeTieredWholesalePrice({
      retailPriceToman: retail,
      replacementCostToman: repl,
      quantity: tier.minQty,
      tiers: [tier],
      partnerTierLevel: 'BRONZE',
      defaultFloorMarginPercent: tier.floorMarginPercent,
    });
    return {
      ...tier,
      retailPriceToman: retail,
      replacementCostToman: repl,
      computedUnitPriceToman: calc.unitWholesalePriceToman,
      floorPriceToman: calc.floorPriceToman,
      floorGuardTriggered: calc.floorGuardTriggered,
    };
  });
}

function computeBundlesForSnapshot(
  store: ChapterFourteenRuntimeFallbackStore
): ProductBundleRecord[] {
  const summaries = buildVariantStockSummaries(store);
  const summaryById = new Map(summaries.map((s) => [s.variantId, s]));

  return store.bundles.map((bundle) => {
    const enrichedItems = bundle.items.map((item) => {
      const vSum = summaryById.get(item.variantId);
      return {
        id: item.id,
        bundleId: bundle.id,
        variantId: item.variantId,
        sku: item.sku,
        titleFa: item.titleFa,
        qtyPerBundle: item.qtyPerBundle,
        unitRetailPriceToman: vSum?.retailPriceToman ?? item.unitRetailPriceToman,
        replacementCostToman:
          vSum?.replacementCostToman ?? item.replacementCostToman,
        warehouseSellableTotal: vSum?.totalSellable ?? 0,
      };
    });

    const computed = computeBundleAvailabilityAndPricing({
      pricingMode: bundle.pricingMode,
      bundleDiscountPercentTenths: bundle.bundleDiscountPercentTenths,
      fixedBundlePriceToman: bundle.fixedBundlePriceToman,
      items: enrichedItems,
      floorMarginPercent: 8,
    });

    return {
      id: bundle.id,
      bundleCode: bundle.bundleCode,
      slug: bundle.slug,
      titleFa: bundle.titleFa,
      categoryFa: bundle.categoryFa,
      descriptionFa: bundle.descriptionFa,
      pricingMode: bundle.pricingMode,
      bundleDiscountPercentTenths: bundle.bundleDiscountPercentTenths,
      fixedBundlePriceToman: bundle.fixedBundlePriceToman,
      sumRetailPriceToman: computed.sumRetailPriceToman,
      sumReplacementCostToman: computed.sumReplacementCostToman,
      finalBundlePriceToman: computed.finalBundlePriceToman,
      savingsToman: computed.savingsToman,
      savingsPercent: computed.savingsPercent,
      sellableBundleQty: computed.sellableBundleQty,
      limitingSku: computed.limitingSku,
      limitingTitleFa: computed.limitingTitleFa,
      floorPriceToman: computed.floorPriceToman,
      floorGuardTriggered: computed.floorGuardTriggered,
      isActive: bundle.isActive,
      items: computed.items,
      createdByUid: bundle.createdByUid,
      createdAt: bundle.createdAt,
      updatedAt: bundle.updatedAt,
    };
  });
}

function buildJalaliDueDates(count: number): string[] {
  const baseMonths = [
    '۱۴۰۴/۱۰/۱۵',
    '۱۴۰۴/۱۱/۱۵',
    '۱۴۰۴/۱۲/۱۵',
    '۱۴۰۵/۰۱/۱۵',
    '۱۴۰۵/۰۲/۱۵',
    '۱۴۰۵/۰۳/۱۵',
    '۱۴۰۵/۰۴/۱۵',
    '۱۴۰۵/۰۵/۱۵',
    '۱۴۰۵/۰۶/۱۵',
    '۱۴۰۵/۰۷/۱۵',
    '۱۴۰۵/۰۸/۱۵',
    '۱۴۰۵/۰۹/۱۵',
  ];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(baseMonths[i % baseMonths.length]);
  }
  return out;
}

export async function getChapterFourteenSnapshot(): Promise<ChapterFourteenSnapshot> {
  const store = getFallbackStore();

  try {
    const [dbPartners] = await Promise.all([
      db.select().from(b2bPartners).orderBy(desc(b2bPartners.id)).limit(20),
    ]);
    if (dbPartners.length > 0 && store.partners.length === 0) {
      store.partners = dbPartners.map((p) => ({
        id: p.id,
        partnerCode: p.partnerCode,
        companyNameFa: p.companyNameFa,
        contactNameFa: p.contactNameFa,
        mobilePhone: p.mobilePhone,
        nationalId: p.nationalId,
        economicCode: p.economicCode,
        shebaNumber: p.shebaNumber,
        guildLicenseCode: p.guildLicenseCode,
        tierLevel: (p.tierLevel as B2bTierLevel) || 'BRONZE',
        verificationStatus:
          (p.verificationStatus as B2bVerificationStatus) || 'PENDING',
        creditLimitToman: p.creditLimitToman,
        creditUsedToman: p.creditUsedToman,
        creditAvailableToman: Math.max(
          0,
          p.creditLimitToman - p.creditUsedToman
        ),
        creditTermDays: p.creditTermDays,
        notesFa: p.notesFa,
        verifiedByUid: p.verifiedByUid,
        verifiedAt: p.verifiedAt ? p.verifiedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      }));
    }
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  return {
    partners: store.partners.map((p) => ({
      ...p,
      creditAvailableToman: Math.max(0, p.creditLimitToman - p.creditUsedToman),
    })),
    priceTiers: computePriceTiersForSnapshot(store),
    proformas: [...store.proformas].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    bundles: computeBundlesForSnapshot(store),
    bnplTransactions: [...store.bnplTransactions].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    variantStocks: buildVariantStockSummaries(store),
    gatewayLiveStatus: {
      SNAPP_PAY: isGatewayLiveConfigured('SNAPP_PAY'),
      TARA: isGatewayLiveConfigured('TARA'),
      DIGIPAY: isGatewayLiveConfigured('DIGIPAY'),
      INTERNAL_B2B_CREDIT: true,
    },
    bnplWebhookSecretConfigured: Boolean(
      process.env.BNPL_WEBHOOK_SECRET?.trim()
    ),
  };
}

export async function upsertB2bPartner(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}) {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_B2B_PARTNER',
  ]);
  const parsed = b2bPartnerUpsertSchema.parse(params.payload);

  const mobile = validateIranianMobile(parsed.mobilePhone).normalized;
  const sheba = validateIranianSheba(parsed.shebaNumber).normalized;
  const nationalCheck = validateIranianNationalCode(parsed.nationalId);
  const normalizedNationalId = nationalCheck.valid
    ? nationalCheck.normalized
    : parsed.nationalId.trim();

  const store = getFallbackStore();
  const now = new Date();
  const nowIso = now.toISOString();
  const partnerCode = `B2B-1404-${100 + store.partners.length + 1}`;
  const newId = ++store.nextId;

  const created: B2bPartnerRecord = {
    id: newId,
    partnerCode,
    companyNameFa: parsed.companyNameFa,
    contactNameFa: parsed.contactNameFa,
    mobilePhone: mobile,
    nationalId: normalizedNationalId,
    economicCode: parsed.economicCode,
    shebaNumber: sheba,
    guildLicenseCode: parsed.guildLicenseCode,
    tierLevel: parsed.tierLevel,
    verificationStatus: 'PENDING',
    creditLimitToman: parsed.creditLimitToman,
    creditUsedToman: 0,
    creditAvailableToman: parsed.creditLimitToman,
    creditTermDays: parsed.creditTermDays,
    notesFa: parsed.notesFa,
    verifiedByUid: null,
    verifiedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.partners.unshift(created);

  try {
    await db.insert(b2bPartners).values({
      partnerCode: created.partnerCode,
      companyNameFa: created.companyNameFa,
      contactNameFa: created.contactNameFa,
      mobilePhone: created.mobilePhone,
      nationalId: created.nationalId,
      economicCode: created.economicCode,
      shebaNumber: created.shebaNumber,
      guildLicenseCode: created.guildLicenseCode,
      tierLevel: created.tierLevel,
      verificationStatus: created.verificationStatus,
      creditLimitToman: created.creditLimitToman,
      creditUsedToman: 0,
      creditTermDays: created.creditTermDays,
      notesFa: created.notesFa,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'B2B_PARTNER_REGISTERED',
    entityType: 'b2b_partners',
    entityId: created.partnerCode,
    ipAddress: params.ipAddress,
    diffJson: {
      companyNameFa: created.companyNameFa,
      tierLevel: created.tierLevel,
      creditLimitToman: created.creditLimitToman,
    },
  });

  return {
    partner: created,
    messageFa: `پرونده همکار جدید «${created.companyNameFa}» با کد ${created.partnerCode} در صف تایید مدارک ثبت شد.`,
  };
}

export async function verifyB2bPartner(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}) {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_B2B_PARTNER',
  ]);
  const parsed = b2bPartnerVerifySchema.parse(params.payload);

  const store = getFallbackStore();
  const idx = store.partners.findIndex(
    (p) => p.partnerCode === parsed.partnerCode
  );
  if (idx === -1) {
    throw new Error(`همکار با کد ${parsed.partnerCode} یافت نشد.`);
  }

  const existing = store.partners[idx];
  if (parsed.creditLimitToman < existing.creditUsedToman) {
    throw new Error(
      `سقف اعتبار جدید نمی‌تواند کمتر از اعتبار مصرف‌شده فعلی (${existing.creditUsedToman.toLocaleString('fa-IR')} تومان) باشد.`
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const updated: B2bPartnerRecord = {
    ...existing,
    verificationStatus: parsed.verificationStatus,
    tierLevel: parsed.tierLevel,
    creditLimitToman: parsed.creditLimitToman,
    creditAvailableToman: Math.max(
      0,
      parsed.creditLimitToman - existing.creditUsedToman
    ),
    creditTermDays: parsed.creditTermDays,
    notesFa: parsed.notesFa || existing.notesFa,
    verifiedByUid:
      parsed.verificationStatus === 'APPROVED' ? staff.uid : existing.verifiedByUid,
    verifiedAt:
      parsed.verificationStatus === 'APPROVED' ? nowIso : existing.verifiedAt,
    updatedAt: nowIso,
  };

  store.partners[idx] = updated;

  try {
    await db
      .update(b2bPartners)
      .set({
        verificationStatus: updated.verificationStatus,
        tierLevel: updated.tierLevel,
        creditLimitToman: updated.creditLimitToman,
        creditTermDays: updated.creditTermDays,
        notesFa: updated.notesFa,
        verifiedByUid: updated.verifiedByUid,
        verifiedAt: updated.verifiedAt ? new Date(updated.verifiedAt) : null,
        updatedAt: now,
      })
      .where(eq(b2bPartners.partnerCode, updated.partnerCode));
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'B2B_PARTNER_VERIFIED_UPDATED',
    entityType: 'b2b_partners',
    entityId: updated.partnerCode,
    ipAddress: params.ipAddress,
    diffJson: {
      verificationStatus: updated.verificationStatus,
      tierLevel: updated.tierLevel,
      creditLimitToman: updated.creditLimitToman,
    },
  });

  return {
    partner: updated,
    messageFa: `وضعیت همکار «${updated.companyNameFa}» به «${updated.verificationStatus === 'APPROVED' ? 'تاییدشده' : updated.verificationStatus === 'SUSPENDED' ? 'تعلیق‌شده' : 'در انتظار'}» با سقف اعتبار ${updated.creditLimitToman.toLocaleString('fa-IR')} تومان به‌روزرسانی شد.`,
  };
}

export async function upsertB2bPriceTier(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}) {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_B2B_PARTNER',
    'APPROVE_TELEGRAM_PRICE',
  ]);
  const parsed = b2bTierUpsertSchema.parse(params.payload);

  if (parsed.maxQty !== null && parsed.maxQty < parsed.minQty) {
    throw new Error('حداکثر تعداد در پله قیمتی نمی‌تواند کمتر از حداقل تعداد باشد.');
  }

  const store = getFallbackStore();
  const variant = store.variants.find((v) => v.variantId === parsed.variantId);
  if (!variant) {
    throw new Error(`تنوع کالا با شناسه #${parsed.variantId} یافت نشد.`);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const discountTenths = Math.round(parsed.discountPercent * 10);

  const existingIdx = store.tiers.findIndex(
    (t) => t.variantId === parsed.variantId && t.minQty === parsed.minQty
  );

  let savedTier: RawTierSeed;
  if (existingIdx >= 0) {
    savedTier = {
      ...store.tiers[existingIdx],
      maxQty: parsed.maxQty,
      discountPercentTenths: discountTenths,
      overrideUnitPriceToman: parsed.overrideUnitPriceToman,
      floorMarginPercent: parsed.floorMarginPercent,
      isActive: parsed.isActive,
      updatedByUid: staff.uid,
      updatedAt: nowIso,
    };
    store.tiers[existingIdx] = savedTier;
  } else {
    savedTier = {
      id: ++store.nextId,
      variantId: variant.variantId,
      sku: variant.sku,
      productTitleFa: variant.titleFa,
      minQty: parsed.minQty,
      maxQty: parsed.maxQty,
      discountPercentTenths: discountTenths,
      overrideUnitPriceToman: parsed.overrideUnitPriceToman,
      floorMarginPercent: parsed.floorMarginPercent,
      isActive: parsed.isActive,
      updatedByUid: staff.uid,
      updatedAt: nowIso,
    };
    store.tiers.push(savedTier);
  }

  try {
    await db.insert(b2bPriceTiers).values({
      variantId: savedTier.variantId,
      sku: savedTier.sku,
      productTitleFa: savedTier.productTitleFa,
      minQty: savedTier.minQty,
      maxQty: savedTier.maxQty,
      discountPercentTenths: savedTier.discountPercentTenths,
      overrideUnitPriceToman: savedTier.overrideUnitPriceToman,
      floorMarginPercent: savedTier.floorMarginPercent,
      isActive: savedTier.isActive,
      updatedByUid: staff.uid,
      updatedAt: now,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'B2B_PRICE_TIER_UPSERTED',
    entityType: 'b2b_price_tiers',
    entityId: `${savedTier.sku}:${savedTier.minQty}`,
    ipAddress: params.ipAddress,
    diffJson: {
      minQty: savedTier.minQty,
      maxQty: savedTier.maxQty,
      discountPercent: parsed.discountPercent,
      floorMarginPercent: parsed.floorMarginPercent,
    },
  });

  return {
    tier: computePriceTiersForSnapshot(store).find(
      (t) => t.variantId === savedTier.variantId && t.minQty === savedTier.minQty
    ),
    messageFa: `پله قیمتی عمده برای ${savedTier.sku} از تعداد ${savedTier.minQty} عدد ثبت/به‌روزرسانی شد.`,
  };
}

export async function createB2bProformaInvoice(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}) {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_B2B_PARTNER',
  ]);
  const parsed = b2bProformaCreateSchema.parse(params.payload);

  const store = getFallbackStore();
  const partner = store.partners.find(
    (p) => p.partnerCode === parsed.partnerCode
  );
  if (!partner) {
    throw new Error(`همکار تجاری با کد ${parsed.partnerCode} یافت نشد.`);
  }
  if (partner.verificationStatus !== 'APPROVED') {
    throw new Error(
      `امکان صدور پیش‌فاکتور وجود ندارد؛ وضعیت مدارک «${partner.companyNameFa}» هنوز تایید نشده است.`
    );
  }

  const proformaItems: B2bProformaItemRecord[] = [];
  let subtotalRetailToman = 0;
  let totalWholesaleToman = 0;

  for (const itemReq of parsed.items) {
    const variant = store.variants.find((v) => v.variantId === itemReq.variantId);
    if (!variant) {
      throw new Error(`تنوع کالا با شناسه #${itemReq.variantId} یافت نشد.`);
    }
    const tiers = store.tiers.filter((t) => t.variantId === variant.variantId);
    const pricing = computeTieredWholesalePrice({
      retailPriceToman: variant.retailPriceToman,
      replacementCostToman: variant.replacementCostToman,
      quantity: itemReq.qty,
      tiers,
      partnerTierLevel: partner.tierLevel,
    });

    subtotalRetailToman += pricing.retailLineTotalToman;
    totalWholesaleToman += pricing.lineTotalToman;

    proformaItems.push({
      variantId: variant.variantId,
      sku: variant.sku,
      titleFa: variant.titleFa,
      qty: itemReq.qty,
      retailUnitPriceToman: variant.retailPriceToman,
      wholesaleUnitPriceToman: pricing.unitWholesalePriceToman,
      discountPercent: pricing.effectiveDiscountPercent,
      lineTotalToman: pricing.lineTotalToman,
    });
  }

  const totalDiscountToman = Math.max(
    0,
    subtotalRetailToman - totalWholesaleToman
  );

  if (parsed.paymentMode === 'INTERNAL_B2B_CREDIT') {
    const avail = Math.max(0, partner.creditLimitToman - partner.creditUsedToman);
    if (totalWholesaleToman > avail) {
      throw new Error(
        `مبلغ پیش‌فاکتور (${totalWholesaleToman.toLocaleString('fa-IR')} تومان) از مانده اعتبار آزاد همکار (${avail.toLocaleString('fa-IR')} تومان) بیشتر است.`
      );
    }
  }

  const now = new Date();
  const proformaCode = `PF-1404-${9000 + store.proformas.length + 1}`;
  const validDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const validUntilJalaliFa = formatJalaliDate(validDate);

  const created: B2bProformaRecord = {
    id: ++store.nextId,
    proformaCode,
    partnerId: partner.id,
    partnerCode: partner.partnerCode,
    companyNameFa: partner.companyNameFa,
    itemsJson: proformaItems,
    subtotalRetailToman,
    totalWholesaleToman,
    totalDiscountToman,
    paymentMode: parsed.paymentMode,
    status: 'ISSUED',
    validUntilJalaliFa,
    notesFa: parsed.notesFa,
    createdByUid: staff.uid,
    createdAt: now.toISOString(),
  };

  store.proformas.unshift(created);

  try {
    await db.insert(b2bProformaInvoices).values({
      proformaCode: created.proformaCode,
      partnerId: created.partnerId,
      partnerCode: created.partnerCode,
      companyNameFa: created.companyNameFa,
      itemsJson: created.itemsJson,
      subtotalRetailToman: created.subtotalRetailToman,
      totalWholesaleToman: created.totalWholesaleToman,
      totalDiscountToman: created.totalDiscountToman,
      paymentMode: created.paymentMode,
      status: created.status,
      validUntilJalaliFa: created.validUntilJalaliFa,
      notesFa: created.notesFa,
      createdByUid: staff.uid,
      createdAt: now,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'B2B_PROFORMA_ISSUED',
    entityType: 'b2b_proforma_invoices',
    entityId: created.proformaCode,
    ipAddress: params.ipAddress,
    diffJson: {
      partnerCode: created.partnerCode,
      totalWholesaleToman: created.totalWholesaleToman,
      totalDiscountToman: created.totalDiscountToman,
      paymentMode: created.paymentMode,
    },
  });

  return {
    proforma: created,
    messageFa: `پیش‌فاکتور رسمی ${created.proformaCode} برای «${created.companyNameFa}» به مبلغ خالص ${created.totalWholesaleToman.toLocaleString('fa-IR')} تومان صادر شد.`,
  };
}

export async function createProductBundle(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}) {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'EDIT_CATALOG',
    'APPROVE_B2B_PARTNER',
  ]);
  const parsed = productBundleCreateSchema.parse(params.payload);

  const uniqueVariantIds = new Set(parsed.items.map((i) => i.variantId));
  if (uniqueVariantIds.size !== parsed.items.length) {
    throw new Error('هر تنوع کالا فقط یک‌بار می‌تواند در ترکیب یک بسته ثبت شود.');
  }

  const store = getFallbackStore();
  const bundleId = ++store.nextId;
  const bundleCode = `BND-1404-${300 + store.bundles.length + 1}`;
  const slug = `bundle-${bundleCode.toLowerCase()}-${crypto.randomInt(100, 999)}`;
  const now = new Date();
  const nowIso = now.toISOString();

  const bundleItems = parsed.items.map((item) => {
    const v = store.variants.find((vr) => vr.variantId === item.variantId);
    if (!v) {
      throw new Error(`تنوع کالا با شناسه #${item.variantId} یافت نشد.`);
    }
    return {
      id: ++store.nextId,
      bundleId,
      variantId: v.variantId,
      sku: v.sku,
      titleFa: v.titleFa,
      qtyPerBundle: item.qtyPerBundle,
      unitRetailPriceToman: v.retailPriceToman,
      replacementCostToman: v.replacementCostToman,
    };
  });

  const newBundle: RawBundleSeed = {
    id: bundleId,
    bundleCode,
    slug,
    titleFa: parsed.titleFa,
    categoryFa: parsed.categoryFa,
    descriptionFa: parsed.descriptionFa,
    pricingMode: parsed.pricingMode,
    bundleDiscountPercentTenths: Math.round(parsed.bundleDiscountPercent * 10),
    fixedBundlePriceToman: parsed.fixedBundlePriceToman,
    isActive: true,
    items: bundleItems,
    createdByUid: staff.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.bundles.unshift(newBundle);

  try {
    const [dbBundle] = await db
      .insert(productBundles)
      .values({
        bundleCode: newBundle.bundleCode,
        slug: newBundle.slug,
        titleFa: newBundle.titleFa,
        categoryFa: newBundle.categoryFa,
        descriptionFa: newBundle.descriptionFa,
        pricingMode: newBundle.pricingMode,
        bundleDiscountPercentTenths: newBundle.bundleDiscountPercentTenths,
        fixedBundlePriceToman: newBundle.fixedBundlePriceToman,
        isActive: true,
        createdByUid: staff.uid,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (dbBundle) {
      await db.insert(productBundleItems).values(
        bundleItems.map((it) => ({
          bundleId: dbBundle.id,
          variantId: it.variantId,
          sku: it.sku,
          titleFa: it.titleFa,
          qtyPerBundle: it.qtyPerBundle,
          unitRetailPriceToman: it.unitRetailPriceToman,
          replacementCostToman: it.replacementCostToman,
        }))
      );
    }
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'BUNDLE_KIT_CREATED',
    entityType: 'product_bundles',
    entityId: newBundle.bundleCode,
    ipAddress: params.ipAddress,
    diffJson: {
      titleFa: newBundle.titleFa,
      itemsCount: bundleItems.length,
    },
  });

  const computedBundle = computeBundlesForSnapshot(store).find(
    (b) => b.bundleCode === newBundle.bundleCode
  );

  return {
    bundle: computedBundle,
    messageFa: `بسته ترکیبی «${newBundle.titleFa}» (${newBundle.bundleCode}) با موجودی زنده ${computedBundle?.sellableBundleQty ?? 0} ست ایجاد شد.`,
  };
}

export async function executeBundleOrderWithAtomicDeduction(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}) {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'WAREHOUSE_STOCK_OP',
    'APPROVE_B2B_PARTNER',
    'SETTLE_RMA_WALLET',
  ]);
  const parsed = bundleOrderExecuteSchema.parse(params.payload);

  const store = getFallbackStore();
  const computedBundles = computeBundlesForSnapshot(store);
  const targetBundle = computedBundles.find(
    (b) => b.bundleCode === parsed.bundleCode
  );
  if (!targetBundle) {
    throw new Error(`بسته ترکیبی با کد ${parsed.bundleCode} یافت نشد.`);
  }

  if (parsed.quantity > targetBundle.sellableBundleQty) {
    throw new Error(
      `موجودی گلوگاه بسته کافی نیست: حداکثر ${targetBundle.sellableBundleQty} ست قابل فروش است (محدودیت روی ${targetBundle.limitingSku}).`
    );
  }

  const totalOrderAmount = targetBundle.finalBundlePriceToman * parsed.quantity;
  let linkedPartner: B2bPartnerRecord | undefined;

  if (parsed.paymentMode === 'INTERNAL_B2B_CREDIT') {
    if (!parsed.partnerCode) {
      throw new Error('برای پرداخت از خط اعتبار داخلی، انتخاب کد همکار B2B الزامی است.');
    }
    linkedPartner = store.partners.find(
      (p) => p.partnerCode === parsed.partnerCode
    );
    if (!linkedPartner) {
      throw new Error(`همکار تجاری با کد ${parsed.partnerCode} یافت نشد.`);
    }
    if (linkedPartner.verificationStatus !== 'APPROVED') {
      throw new Error('حساب همکار انتخاب‌شده هنوز تایید نشده است.');
    }
    const avail = Math.max(
      0,
      linkedPartner.creditLimitToman - linkedPartner.creditUsedToman
    );
    const creditNeeded = Math.round(totalOrderAmount * 0.7); // 30% پیش‌پرداخت + ۷۰٪ اعتبار
    if (creditNeeded > avail) {
      throw new Error(
        `مانده اعتبار آزاد همکار (${avail.toLocaleString('fa-IR')} تومان) برای پوشش بخش اعتباری سفارش (${creditNeeded.toLocaleString('fa-IR')} تومان) کافی نیست.`
      );
    }
  }

  // کسر اتمیک موجودی تک‌تک قطعات سازنده بسته از انبارهای دارای موجودی قابل فروش
  const deductions: Array<{
    sku: string;
    warehouseId: number;
    deductedQty: number;
  }> = [];

  for (const item of targetBundle.items) {
    const variant = store.variants.find((v) => v.variantId === item.variantId);
    if (!variant) {
      throw new Error(`قطعه ${item.sku} در انبار یافت نشد.`);
    }
    let remainingToDeduct = item.qtyPerBundle * parsed.quantity;
    const sortedWh = [...variant.warehouses].sort(
      (a, b) => b.onHand - b.reserved - (a.onHand - a.reserved)
    );
    for (const wh of sortedWh) {
      if (remainingToDeduct <= 0) break;
      const sellable = Math.max(0, wh.onHand - wh.reserved);
      if (sellable <= 0) continue;
      const take = Math.min(sellable, remainingToDeduct);
      wh.onHand -= take;
      remainingToDeduct -= take;
      deductions.push({
        sku: item.sku,
        warehouseId: wh.warehouseId,
        deductedQty: take,
      });
    }
    if (remainingToDeduct > 0) {
      throw new Error(
        `عدم موجودی کافی برای کسر اتمیک قطعه ${item.sku} در حین تراکنش.`
      );
    }
  }

  const orderCode = `BND-ORD-${crypto.randomInt(10000, 99999)}`;
  let createdBnplTx: BnplCreditTransactionRecord | null = null;

  if (
    parsed.paymentMode === 'INTERNAL_B2B_CREDIT' ||
    parsed.paymentMode === 'BNPL_INSTALLMENT'
  ) {
    const gw: BnplGatewayCode =
      parsed.paymentMode === 'INTERNAL_B2B_CREDIT'
        ? 'INTERNAL_B2B_CREDIT'
        : parsed.gatewayCode || 'SNAPP_PAY';
    const gwMeta = BNPL_GATEWAY_CATALOG[gw];
    const bnplRes = await createBnplOrCreditCheckout({
      payload: {
        idempotencyKey: `BUNDLE-${orderCode}`,
        referenceCode: orderCode,
        partnerCode: linkedPartner?.partnerCode,
        customerNameFa: linkedPartner
          ? linkedPartner.companyNameFa
          : parsed.customerNameFa,
        gatewayCode: gw,
        totalAmountToman: totalOrderAmount,
        downPaymentPercent: gwMeta.defaultDownPaymentPercent,
        installmentsCount: gwMeta.defaultInstallments,
      },
      actorUid: staff.uid,
      ipAddress: params.ipAddress,
    });
    createdBnplTx = bnplRes.transaction;
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'BUNDLE_ORDER_EXECUTED_ATOMIC',
    entityType: 'product_bundles',
    entityId: orderCode,
    ipAddress: params.ipAddress,
    diffJson: {
      bundleCode: targetBundle.bundleCode,
      quantity: parsed.quantity,
      totalOrderAmount,
      deductions,
      paymentMode: parsed.paymentMode,
    },
  });

  const refreshedBundle = computeBundlesForSnapshot(store).find(
    (b) => b.bundleCode === targetBundle.bundleCode
  );

  return {
    orderCode,
    deductions,
    transaction: createdBnplTx,
    updatedSellableBundleQty: refreshedBundle?.sellableBundleQty ?? 0,
    messageFa: `سفارش بسته «${targetBundle.titleFa}» (${parsed.quantity} ست) با کد ${orderCode} ثبت شد و موجودی تمام ${targetBundle.items.length} جزء سازنده به‌صورت اتمیک کسر گردید.`,
  };
}

export async function createBnplOrCreditCheckout(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}) {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
    'APPROVE_B2B_PARTNER',
    'WAREHOUSE_STOCK_OP',
  ]);
  const parsed = bnplCheckoutCreateSchema.parse(params.payload);

  const store = getFallbackStore();
  const duplicate = store.bnplTransactions.find(
    (t) => t.idempotencyKey === parsed.idempotencyKey
  );
  if (duplicate) {
    return {
      transaction: duplicate,
      deduplicated: true,
      messageFa: `تراکنش تکراری با کلید یکتا (${parsed.idempotencyKey}) مسدود و رکورد قبلی ${duplicate.txCode} بازگردانده شد.`,
    };
  }

  const gwCatalog = BNPL_GATEWAY_CATALOG[parsed.gatewayCode];
  const schedule = computeBnplSchedule({
    totalAmountToman: parsed.totalAmountToman,
    downPaymentPercent: parsed.downPaymentPercent,
    installmentsCount: parsed.installmentsCount,
    feePercentTenths: gwCatalog.defaultFeePercentTenths,
  });

  let partner: B2bPartnerRecord | undefined;
  if (parsed.gatewayCode === 'INTERNAL_B2B_CREDIT' || parsed.partnerCode) {
    if (parsed.partnerCode) {
      partner = store.partners.find(
        (p) => p.partnerCode === parsed.partnerCode
      );
    }
    if (parsed.gatewayCode === 'INTERNAL_B2B_CREDIT') {
      if (!partner) {
        throw new Error(
          'برای استفاده از خط اعتبار داخلی B2B، انتخاب همکار تاییدشده الزامی است.'
        );
      }
      if (partner.verificationStatus !== 'APPROVED') {
        throw new Error(
          `خط اعتبار همکار «${partner.companyNameFa}» به دلیل عدم تایید مدارک فعال نیست.`
        );
      }
      const available = Math.max(
        0,
        partner.creditLimitToman - partner.creditUsedToman
      );
      if (schedule.financedWithFeeToman > available) {
        throw new Error(
          `مبلغ اعتباری (${schedule.financedWithFeeToman.toLocaleString('fa-IR')} تومان) از سقف اعتبار آزاد همکار (${available.toLocaleString('fa-IR')} تومان) بیشتر است.`
        );
      }
      partner.creditUsedToman += schedule.financedWithFeeToman;
      partner.creditAvailableToman = Math.max(
        0,
        partner.creditLimitToman - partner.creditUsedToman
      );
      partner.updatedAt = new Date().toISOString();
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const txId = ++store.nextId;
  const txCode = `BNPL-1404-${7000 + store.bnplTransactions.length + 1}`;
  const dueDates = buildJalaliDueDates(schedule.installmentAmounts.length);
  const liveConfigured = isGatewayLiveConfigured(parsed.gatewayCode);

  const prefix =
    parsed.gatewayCode === 'SNAPP_PAY'
      ? 'SNP'
      : parsed.gatewayCode === 'TARA'
        ? 'TAR'
        : parsed.gatewayCode === 'DIGIPAY'
          ? 'DGP'
          : 'CRD';
  const gatewayRefCode = `${prefix}-${crypto.randomInt(1000000, 9999999)}`;

  const installments: B2bCreditInstallmentRecord[] =
    schedule.installmentAmounts.map((amt, index) => ({
      id: ++store.nextId,
      installmentCode: `INST-${txCode.slice(-4)}-${index + 1}`,
      txId,
      txCode,
      partnerId: partner?.id ?? null,
      partnerCode: partner?.partnerCode ?? null,
      installmentNumber: index + 1,
      dueDateJalaliFa: dueDates[index],
      amountToman: amt,
      status: 'UPCOMING',
      paidAt: null,
      settledByUid: null,
    }));

  const createdTx: BnplCreditTransactionRecord = {
    id: txId,
    txCode,
    idempotencyKey: parsed.idempotencyKey,
    referenceCode: parsed.referenceCode,
    partnerId: partner?.id ?? null,
    partnerCode: partner?.partnerCode ?? null,
    customerNameFa: parsed.customerNameFa,
    gatewayCode: parsed.gatewayCode,
    gatewayTitleFa: gwCatalog.titleFa,
    totalAmountToman: schedule.totalAmountToman,
    downPaymentToman: schedule.downPaymentToman,
    financedAmountToman: schedule.financedWithFeeToman,
    installmentsCount: installments.length,
    feePercentTenths: gwCatalog.defaultFeePercentTenths,
    feeAmountToman: schedule.feeAmountToman,
    monthlyInstallmentToman: schedule.monthlyInstallmentToman,
    status: 'APPROVED_ACTIVE',
    gatewayRefCode,
    executionMode: liveConfigured ? 'LIVE_API' : 'SANDBOX_SIMULATION',
    installments,
    actorUid: staff.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.bnplTransactions.unshift(createdTx);

  try {
    if (partner) {
      await db
        .update(b2bPartners)
        .set({
          creditUsedToman: partner.creditUsedToman,
          updatedAt: now,
        })
        .where(eq(b2bPartners.partnerCode, partner.partnerCode));
    }

    const [dbTx] = await db
      .insert(bnplCreditTransactions)
      .values({
        txCode: createdTx.txCode,
        idempotencyKey: createdTx.idempotencyKey,
        referenceCode: createdTx.referenceCode,
        partnerId: createdTx.partnerId,
        partnerCode: createdTx.partnerCode,
        customerNameFa: createdTx.customerNameFa,
        gatewayCode: createdTx.gatewayCode,
        totalAmountToman: createdTx.totalAmountToman,
        downPaymentToman: createdTx.downPaymentToman,
        financedAmountToman: createdTx.financedAmountToman,
        installmentsCount: createdTx.installmentsCount,
        feePercentTenths: createdTx.feePercentTenths,
        feeAmountToman: createdTx.feeAmountToman,
        monthlyInstallmentToman: createdTx.monthlyInstallmentToman,
        status: createdTx.status,
        gatewayRefCode: createdTx.gatewayRefCode,
        executionMode: createdTx.executionMode,
        actorUid: staff.uid,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (dbTx) {
      await db.insert(b2bCreditInstallments).values(
        installments.map((ins) => ({
          installmentCode: ins.installmentCode,
          txId: dbTx.id,
          txCode: createdTx.txCode,
          partnerId: ins.partnerId,
          partnerCode: ins.partnerCode,
          installmentNumber: ins.installmentNumber,
          dueDateJalaliFa: ins.dueDateJalaliFa,
          amountToman: ins.amountToman,
          status: ins.status,
        }))
      );
    }
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'BNPL_OR_B2B_CREDIT_CREATED',
    entityType: 'bnpl_credit_transactions',
    entityId: createdTx.txCode,
    ipAddress: params.ipAddress,
    diffJson: {
      gatewayCode: createdTx.gatewayCode,
      totalAmountToman: createdTx.totalAmountToman,
      financedAmountToman: createdTx.financedAmountToman,
      installmentsCount: createdTx.installmentsCount,
      partnerCode: createdTx.partnerCode,
    },
  });

  return {
    transaction: createdTx,
    deduplicated: false,
    messageFa: `طرح اقساطی ${createdTx.txCode} از طریق «${gwCatalog.titleFa}» (${createdTx.installmentsCount} قسط ${createdTx.monthlyInstallmentToman.toLocaleString('fa-IR')} تومانی) ثبت و تایید شد.`,
  };
}

export async function settleB2bCreditInstallment(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}) {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
    'APPROVE_B2B_PARTNER',
  ]);
  const parsed = b2bInstallmentSettleSchema.parse(params.payload);

  const store = getFallbackStore();
  let foundTx: BnplCreditTransactionRecord | undefined;
  let foundInst: B2bCreditInstallmentRecord | undefined;

  for (const tx of store.bnplTransactions) {
    const inst = tx.installments.find(
      (i) => i.installmentCode === parsed.installmentCode
    );
    if (inst) {
      foundTx = tx;
      foundInst = inst;
      break;
    }
  }

  if (!foundTx || !foundInst) {
    throw new Error(`قسط با کد ${parsed.installmentCode} یافت نشد.`);
  }
  if (foundInst.status === 'PAID') {
    return {
      transaction: foundTx,
      installment: foundInst,
      alreadyPaid: true,
      messageFa: `قسط ${foundInst.installmentCode} قبلاً تسویه شده است.`,
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  foundInst.status = 'PAID';
  foundInst.paidAt = nowIso;
  foundInst.settledByUid = staff.uid;

  const allPaid = foundTx.installments.every((i) => i.status === 'PAID');
  if (allPaid) {
    foundTx.status = 'SETTLED';
  }
  foundTx.updatedAt = nowIso;

  let releasedCreditToman = 0;
  if (foundTx.gatewayCode === 'INTERNAL_B2B_CREDIT' && foundTx.partnerCode) {
    const partner = store.partners.find(
      (p) => p.partnerCode === foundTx?.partnerCode
    );
    if (partner) {
      releasedCreditToman = Math.min(
        partner.creditUsedToman,
        foundInst.amountToman
      );
      partner.creditUsedToman = Math.max(
        0,
        partner.creditUsedToman - foundInst.amountToman
      );
      partner.creditAvailableToman = Math.max(
        0,
        partner.creditLimitToman - partner.creditUsedToman
      );
      partner.updatedAt = nowIso;
    }
  }

  try {
    await db
      .update(b2bCreditInstallments)
      .set({
        status: 'PAID',
        paidAt: now,
        settledByUid: staff.uid,
      })
      .where(eq(b2bCreditInstallments.installmentCode, foundInst.installmentCode));

    if (allPaid) {
      await db
        .update(bnplCreditTransactions)
        .set({ status: 'SETTLED', updatedAt: now })
        .where(eq(bnplCreditTransactions.txCode, foundTx.txCode));
    }
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'B2B_INSTALLMENT_SETTLED',
    entityType: 'b2b_credit_installments',
    entityId: foundInst.installmentCode,
    ipAddress: params.ipAddress,
    diffJson: {
      txCode: foundTx.txCode,
      amountToman: foundInst.amountToman,
      releasedCreditToman,
      txFullySettled: allPaid,
    },
  });

  return {
    transaction: foundTx,
    installment: foundInst,
    alreadyPaid: false,
    messageFa: `قسط شماره ${foundInst.installmentNumber} (${foundInst.installmentCode}) به مبلغ ${foundInst.amountToman.toLocaleString('fa-IR')} تومان وصول و تسویه شد.${releasedCreditToman > 0 ? ' سقف اعتبار همکار آزادسازی گردید.' : ''}`,
  };
}

export async function confirmBnplWebhookCallback(params: {
  payload: unknown;
  ipAddress: string;
}) {
  const body = (params.payload || {}) as Record<string, unknown>;
  const txCode = String(body.txCode || '').trim();
  const gatewayRefCode = String(body.gatewayRefCode || '').trim();
  const statusInput = String(body.status || 'APPROVED_ACTIVE').trim();

  if (!txCode) {
    throw new Error('شناسه تراکنش (txCode) در وب‌هوک الزامی است.');
  }

  const store = getFallbackStore();
  const tx = store.bnplTransactions.find((t) => t.txCode === txCode);
  if (!tx) {
    throw new Error(`تراکنش اعتباری ${txCode} یافت نشد.`);
  }

  const allowedStatuses = new Set(['PENDING_GATEWAY', 'APPROVED_ACTIVE', 'SETTLED', 'CANCELLED']);
  if (!allowedStatuses.has(statusInput)) {
    throw new Error('وضعیت ارسالی در وب‌هوک درگاه اقساطی معتبر نیست.');
  }

  const expectedAmount = tx.totalAmountToman;
  if (body.amountToman !== undefined) {
    const incomingAmount = Number(body.amountToman);
    if (!Number.isFinite(incomingAmount) || Math.round(incomingAmount) !== expectedAmount) {
      throw new Error('مبلغ اعلام‌شده در وب‌هوک با مبلغ مرجع تراکنش مطابقت ندارد.');
    }
  }

  if (tx.status === statusInput) {
    return {
      deduplicated: true,
      transaction: tx,
      messageFa: `تراکنش ${tx.txCode} پیش‌تر در وضعیت ${tx.status} ثبت شده بود.`,
    };
  }

  const ALLOWED_TRANSITIONS: Record<string, string[]> = {
    PENDING_GATEWAY: ['APPROVED_ACTIVE', 'CANCELLED'],
    APPROVED_ACTIVE: ['SETTLED', 'CANCELLED'],
    SETTLED: [],
    CANCELLED: [],
  };
  const permittedNext = ALLOWED_TRANSITIONS[tx.status] || [];
  if (!permittedNext.includes(statusInput)) {
    throw new Error(
      `انتقال وضعیت غیرمجاز از ${tx.status} به ${statusInput} برای تراکنش ${tx.txCode}.`
    );
  }

  tx.status = statusInput as typeof tx.status;
  if (gatewayRefCode) {
    tx.gatewayRefCode = gatewayRefCode;
  }
  tx.updatedAt = new Date().toISOString();

  await writeAuditLogSafely({
    actorUid: 'WEBHOOK-BNPL-GATEWAY',
    actorRole: 'SYSTEM_WEBHOOK',
    action: 'BNPL_WEBHOOK_CONFIRMED',
    entityType: 'bnpl_credit_transactions',
    entityId: tx.txCode,
    ipAddress: params.ipAddress,
    diffJson: { status: tx.status, gatewayRefCode: tx.gatewayRefCode },
  });

  return {
    deduplicated: false,
    transaction: tx,
    messageFa: `وضعیت تراکنش ${tx.txCode} از طریق وب‌هوک درگاه به ${tx.status} به‌روزرسانی شد.`,
  };
}

export type ChapterFourteenExcelReportType =
  | 'B2B_CREDIT_AND_INSTALLMENTS'
  | 'BUNDLE_STOCK_AND_PROFORMAS';

export async function generateChapterFourteenExcelReport(params: {
  reportType: ChapterFourteenExcelReportType;
  actorUid: string;
  ipAddress: string;
}) {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'SETTLE_RMA_WALLET',
    'APPROVE_B2B_PARTNER',
  ]);

  const snap = await getChapterFourteenSnapshot();
  const jalaliRangeFa = formatJalaliDate(new Date());

  let sheetNameFa = 'گزارش B2B و اقساط';
  let reportTitleFa = 'دفترچه همکاران تجاری، سقف اعتبار و اقساط BNPL';
  let fileName = 'foolad-gholleh-ch14-b2b-credit-rtl.xls';
  let columns: ExcelColumnSpec[] = [];
  let rows: Array<Record<string, string | number | null | undefined>> = [];

  if (params.reportType === 'BUNDLE_STOCK_AND_PROFORMAS') {
    sheetNameFa = 'موجودی بسته‌ها و پیش‌فاکتور';
    reportTitleFa =
      'گزارش بسته‌های ترکیبی (موجودی گلوگاه اجزا) و پیش‌فاکتورهای B2B';
    fileName = 'foolad-gholleh-ch14-bundles-proformas-rtl.xls';
    columns = [
      { headerFa: 'کد رکورد', key: 'code', widthPx: 120, type: 'String' },
      { headerFa: 'نوع', key: 'kind', widthPx: 110, type: 'String' },
      { headerFa: 'عنوان / شرکت همکار', key: 'title', widthPx: 230, type: 'String' },
      { headerFa: 'تعداد قابل فروش / اقلام', key: 'qtyInfo', widthPx: 130, type: 'Number' },
      { headerFa: 'گلوگاه / شیوه پرداخت', key: 'note', widthPx: 170, type: 'String' },
      { headerFa: 'مبلغ خالص (تومان)', key: 'amount', widthPx: 135, type: 'Number' },
      { headerFa: 'صرفه‌جویی / تخفیف (تومان)', key: 'savings', widthPx: 135, type: 'Number' },
    ];
    rows = [
      ...snap.bundles.map((b) => ({
        code: b.bundleCode,
        kind: 'بسته ترکیبی',
        title: b.titleFa,
        qtyInfo: b.sellableBundleQty,
        note: `گلوگاه: ${b.limitingSku}`,
        amount: b.finalBundlePriceToman,
        savings: b.savingsToman,
      })),
      ...snap.proformas.map((pf) => ({
        code: pf.proformaCode,
        kind: 'پیش‌فاکتور B2B',
        title: pf.companyNameFa,
        qtyInfo: pf.itemsJson.reduce((s, it) => s + it.qty, 0),
        note: pf.paymentMode,
        amount: pf.totalWholesaleToman,
        savings: pf.totalDiscountToman,
      })),
    ];
  } else {
    columns = [
      { headerFa: 'کد تراکنش', key: 'txCode', widthPx: 125, type: 'String' },
      { headerFa: 'درگاه / شیوه اعتباری', key: 'gateway', widthPx: 165, type: 'String' },
      { headerFa: 'خریدار / شرکت همکار', key: 'customer', widthPx: 195, type: 'String' },
      { headerFa: 'مبلغ کل (تومان)', key: 'total', widthPx: 130, type: 'Number' },
      { headerFa: 'پیش‌پرداخت (تومان)', key: 'down', widthPx: 120, type: 'Number' },
      { headerFa: 'مبلغ اعتباری (تومان)', key: 'financed', widthPx: 130, type: 'Number' },
      { headerFa: 'تعداد قسط', key: 'count', widthPx: 85, type: 'Number' },
      { headerFa: 'اقساط پرداخت‌شده', key: 'paidCount', widthPx: 105, type: 'Number' },
      { headerFa: 'وضعیت', key: 'status', widthPx: 115, type: 'String' },
    ];
    rows = snap.bnplTransactions.map((tx) => ({
      txCode: tx.txCode,
      gateway: tx.gatewayTitleFa,
      customer: tx.customerNameFa,
      total: tx.totalAmountToman,
      down: tx.downPaymentToman,
      financed: tx.financedAmountToman,
      count: tx.installmentsCount,
      paidCount: tx.installments.filter((i) => i.status === 'PAID').length,
      status: tx.status,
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
      exportCode: `EXP-CH14-${Date.now()}`,
      reportType: params.reportType,
      exportFormat: 'EXCEL_RTL_XML',
      jalaliDateRangeFa: jalaliRangeFa,
      recordCount: rows.length,
      actorUid: staff.uid,
      summaryFa: reportTitleFa,
    });
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'CH14_EXCEL_EXPORTED',
    entityType: 'admin_report_exports',
    entityId: params.reportType,
    ipAddress: params.ipAddress,
    diffJson: { rowCount: rows.length, fileName },
  });

  return {
    fileName,
    excelXml,
    rowCount: rows.length,
    messageFa: `فایل اکسل راست‌به‌چپ (${rows.length} ردیف) با موفقیت تولید شد.`,
  };
}
