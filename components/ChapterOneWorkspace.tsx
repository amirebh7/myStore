'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { signOut, onAuthStateChanged, User } from 'firebase/auth';
import {
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ShoppingBag,
  ShieldCheck,
  Lock,
  Unlock,
  LogIn,
  LogOut,
  Search,
  ArrowLeft,
  PackageCheck,
  Smartphone,
  KeyRound,
  UserCheck,
  HardDrive,
  ShieldAlert,
  FileText,
  Layers,
  Scale,
  PhoneCall,
  Video,
  ZoomIn,
  PlusCircle,
  Sparkles,
  SlidersHorizontal,
  Barcode,
  ArrowLeftRight,
  ClipboardCheck,
  AlertTriangle,
  Award,
} from 'lucide-react';
import { auth } from '../src/lib/firebase.ts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  validateIranianBankCard,
  validateIranianMobile,
  validateIranianNationalCode,
  validateIranianPostalCode,
  validateIranianSheba,
} from '../lib/validators/iranian-zod.ts';
import {
  OFFICIAL_RBAC_ROLES,
  PERMISSION_ACTIONS,
} from '../lib/security/rbac-roles.ts';
import {
  extractDynamicAttributeFacets,
  runSmartCatalogSearch,
} from '../lib/search/persian-smart-search.ts';
import { useBarcodeScanner } from '../hooks/use-barcode-scanner.ts';
import {
  formatJalaliDate,
  formatJalaliDateTime,
  formatToman,
} from '../lib/jalali.ts';
import type { ActivePrintPayload } from './ChapterEightAdminPanelHub.tsx';
import {
  A4SalesInvoiceSheet,
  A5ShippingLabelSheet,
  resolvePrintCssFont,
} from './ChapterEightPrintSheets.tsx';
import type { ChapterTenVariantOption } from './ChapterTenLaunchOpsHub.tsx';
import StorefrontTrustFooter from './StorefrontTrustFooter.tsx';

const HubLoadingFallback = () => (
  <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500">
    در حال بارگذاری ماژول...
  </div>
);

const ChapterFiveCartHub = dynamic(() => import('./ChapterFiveCartHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterSixLogisticsPaymentHub = dynamic(() => import('./ChapterSixLogisticsPaymentHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterSevenRmaWalletHub = dynamic(() => import('./ChapterSevenRmaWalletHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterEightAdminPanelHub = dynamic(() => import('./ChapterEightAdminPanelHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterNineStorefrontSeoHub = dynamic(() => import('./ChapterNineStorefrontSeoHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterTenLaunchOpsHub = dynamic(() => import('./ChapterTenLaunchOpsHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterElevenPricingHub = dynamic(() => import('./ChapterElevenPricingHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterTwelveAccountingHub = dynamic(() => import('./ChapterTwelveAccountingHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterThirteenMarketplaceHub = dynamic(() => import('./ChapterThirteenMarketplaceHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterFourteenB2bBundleBnplHub = dynamic(() => import('./ChapterFourteenB2bBundleBnplHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterFifteenCrmMarketingHub = dynamic(() => import('./ChapterFifteenCrmMarketingHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterSixteenRepricingHub = dynamic(() => import('./ChapterSixteenRepricingHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterSeventeenTaxShippingHub = dynamic(() => import('./ChapterSeventeenTaxShippingHub.tsx'), {
  loading: HubLoadingFallback,
});
const ChapterEighteenEcosystemHub = dynamic(() => import('./ChapterEighteenEcosystemHub.tsx'), {
  loading: HubLoadingFallback,
});
const FloatingSupportWidget = dynamic(() => import('./FloatingSupportWidget.tsx'), {
  ssr: false,
});
import { getCatalogImageUrl } from '../lib/media/catalog-images.ts';
import { ADMIN_NAV_GROUPS, findAdminNavSection } from '../lib/admin/navigation.ts';
import type { ChapterTenLaunchSnapshot } from '../lib/launch/trust-and-backup.ts';
import type { ChapterElevenPricingSnapshot } from '../lib/pricing/currency-pricing-engine.ts';
import type { ChapterTwelveAccountingSnapshot } from '../lib/accounting/cost-and-pricing-engine.ts';
import type { ChapterThirteenMarketplaceSnapshot } from '../lib/marketplace/channel-sync-engine.ts';
import type { ChapterFourteenSnapshot } from '../lib/b2b/b2b-bundle-bnpl-engine.ts';
import type { ChapterFifteenSnapshot } from '../lib/crm/rfm-crm-engine.ts';
import type { ChapterSixteenSnapshot } from '../lib/pricing/competitor-repricing-engine.ts';
import type { ChapterSeventeenSnapshot } from '../lib/tax-shipping/moadian-postex-engine.ts';
import type { ChapterEighteenSnapshot } from '../lib/ecosystem/marketplace-affiliate-engine.ts';


const PRODUCT_IMAGE_MAP: Record<string, string> = {
  drill: getCatalogImageUrl('drill'),
  tent: getCatalogImageUrl('tent'),
  laser: getCatalogImageUrl('laser'),
  stove: getCatalogImageUrl('stove'),
};

const WORKSPACE_NAV_GROUPS = [
  {
    title: 'فروشگاه و محصولات',
    links: [
      ['storefront', 'نمای کلی فروشگاه'],
      ['chapter-3-hub', 'محصولات و کاتالوگ'],
      ['chapter-8-hub', 'سفارش‌ها و گزارش‌ها'],
      ['chapter-9-hub', 'محتوا و سئو'],
    ],
  },
  {
    title: 'سفارش، ارسال و انبار',
    links: [
      ['chapter-5-hub', 'سبد خرید و سفارش'],
      ['chapter-6-hub', 'ارسال و پرداخت'],
      ['chapter-7-hub', 'مرجوعی و کیف پول'],
      ['chapter-4-hub', 'موجودی و انبار'],
    ],
  },
  {
    title: 'مدیریت و رشد',
    links: [
      ['chapter-2-hub', 'کاربران و دسترسی‌ها'],
      ['launch-ops', 'راه‌اندازی و پشتیبان‌گیری'],
      ['currency-pricing-hub', 'قیمت‌گذاری'],
      ['accounting-hub', 'حسابداری'],
      ['marketplace-hub', 'فروش در بازارگاه‌ها'],
      ['b2b-bnpl-hub', 'فروش سازمانی'],
      ['crm-marketing-hub', 'مشتریان و بازاریابی'],
      ['competitor-repricing-hub', 'پایش قیمت رقبا'],
      ['tax-shipping-hub', 'مالیات و ارسال'],
      ['ecosystem-hub', 'فروشندگان و همکاری در فروش'],
    ],
  },
  {
    title: 'ابزارهای پیشرفته',
    links: [
      ['zod-lab', 'بررسی اعتبار اطلاعات'],
      ['schema-inspector', 'ساختار سامانه'],
      ['roadmap', 'نقشهٔ راه'],
    ],
  },
] as const;

const WORKSPACE_NAV_LINKS: ReadonlyArray<readonly [string, string]> = [
  ...WORKSPACE_NAV_GROUPS[0].links,
  ...WORKSPACE_NAV_GROUPS[1].links,
  ...WORKSPACE_NAV_GROUPS[2].links,
  ...WORKSPACE_NAV_GROUPS[3].links,
] as ReadonlyArray<readonly [string, string]>;

export interface FoundationSnapshot {
  vendors: Array<{
    id: number;
    code: string;
    nameFa: string;
    isDefault: boolean;
    commissionRatePercent: number;
    status: string;
    createdAt: string;
  }>;
  warehouses: Array<{
    id: number;
    code: string;
    nameFa: string;
    cityFa: string;
    isDefault: boolean;
    isMergedInChannels: boolean;
    priority: number;
    createdAt: string;
  }>;
  categories: Array<{
    id: number;
    slug: string;
    nameFa: string;
    domainType: string;
    requiresSerialTracking: boolean;
  }>;
  products: Array<{
    id: number;
    vendorId: number;
    categoryId: number;
    skuBase: string;
    titleFa: string;
    slug: string;
    brandFa: string;
    currencyCode: string;
    baseCurrencyPrice: number;
    floorMarginPercent: number;
    isReturnable: boolean;
    requiresSerial: boolean;
    isInquireOnly: boolean;
    weightGrams: number;
    dimensionsCm: string;
    imageKey: string;
    unboxingVideoUrl?: string | null;
    catalogPdfUrl?: string | null;
    searchKeywordsFa?: string | null;
    specsJson: Record<string, string>;
    syncTorob: boolean;
    syncDigikala: boolean;
    syncBasalam: boolean;
    createdAt: string;
  }>;
  variants: Array<{
    id: number;
    productId: number;
    vendorId: number;
    sku: string;
    colorFa: string;
    sizeOrModelFa: string;
    warrantyFa: string;
    priceToman: number;
    b2bPriceToman: number;
    weightedAvgCostToman: number;
    replacementCostToman: number;
  }>;
  stocks: Array<{
    id: number;
    variantId: number;
    warehouseId: number;
    vendorId: number;
    onHand: number;
    reserved: number;
    reorderPoint: number;
    updatedAt: string;
  }>;
  orders: Array<{
    id: number;
    orderNumber: string;
    userId: number | null;
    vendorId: number;
    warehouseId: number;
    affiliateCode: string | null;
    salesChannel: string;
    status: string;
    shippingCarrier: string;
    trackingCode: string | null;
    totalAmountToman: number;
    reservedUntil: string | null;
    recipientNameFa?: string | null;
    recipientPhone?: string | null;
    recipientCityFa?: string | null;
    recipientAddressFa?: string | null;
    recipientPostalCode?: string | null;
    packageWeightGrams?: number | null;
    itemsSummaryJson?: Array<{
      sku: string;
      titleFa: string;
      qty: number;
      unitPriceToman: number;
      serialCode?: string | null;
    }> | null;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: number;
    actorUid: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    diffJson: Record<string, unknown>;
    ipAddress: string | null;
    createdAt: string;
  }>;
  users?: Array<{
    id: number;
    uid: string;
    email: string;
    phone: string | null;
    fullNameFa: string | null;
    nationalCode: string | null;
    shebaNumber: string | null;
    roles: string[];
    allowedWarehouseIds: number[];
    isB2bPartner: boolean;
    b2bTier: string;
    walletBalanceToman: number;
    lastLoginAt: string | null;
    createdAt: string;
  }>;
  otpRequests?: Array<{
    id: number;
    phone: string;
    codeHash: string;
    sandboxCodePreview: string;
    smsProvider: string;
    patternName: string;
    ipAddress: string;
    verifyAttempts: number;
    status: string;
    expiresAt: string;
    createdAt: string;
  }>;
  authSessions?: Array<{
    id: number;
    sessionTokenId: string;
    userId: number;
    phone: string;
    ipAddress: string;
    userAgent: string;
    refreshCount: number;
    isRevoked: boolean;
    expiresAt: string;
    createdAt: string;
  }>;
  mediaAssets?: Array<{
    id: number;
    titleFa: string;
    fileName: string;
    mediaCategory: string;
    storageMode: string;
    volumePathOrS3Key: string;
    publicOrSignedUrl: string;
    mimeType: string;
    sizeBytes: number;
    sha256Checksum: string;
    uploadedByUid: string;
    createdAt: string;
  }>;
  priceInquiries?: Array<{
    id: number;
    productId: number;
    vendorId?: number;
    customerNameFa: string;
    phone: string;
    companyNameFa: string | null;
    requestedQty: number;
    projectNoteFa: string | null;
    status: string;
    quotedPriceToman: number | null;
    createdAt: string;
  }>;
  serialNumbers?: Array<{
    id: number;
    serialCode: string;
    variantId: number;
    productId: number;
    warehouseId: number;
    vendorId: number;
    status: string;
    batchNumber: string;
    boundOrderNumber: string | null;
    warrantyCardCode: string | null;
    warrantyExpiresAt: string | null;
    scannedByUid: string;
    inboundScannedAt: string;
    boundAt: string | null;
  }>;
  warehouseTransfers?: Array<{
    id: number;
    transferNumber: string;
    variantId: number;
    sourceWarehouseId: number;
    targetWarehouseId: number;
    quantity: number;
    serialCode: string | null;
    reasonFa: string;
    status: string;
    initiatedByUid: string;
    receivedByUid: string | null;
    createdAt: string;
    completedAt: string | null;
  }>;
  inventoryAdjustments?: Array<{
    id: number;
    adjustmentNumber: string;
    variantId: number;
    warehouseId: number;
    adjustmentType: string;
    quantityDelta: number;
    previousOnHand: number;
    newOnHand: number;
    reasonFa: string;
    actorUid: string;
    createdAt: string;
  }>;
  cartSessions?: Array<{
    id: number;
    sessionKey: string;
    userId: number | null;
    mergedPhone: string | null;
    status: string;
    appliedDiscountCode: string | null;
    discountAmountToman: number;
    subtotalToman: number;
    payableToman: number;
    reservedUntil: string | null;
    abandonedReminderAt: string | null;
    updatedAt: string;
    createdAt: string;
  }>;
  cartItems?: Array<{
    id: number;
    cartSessionId: number;
    variantId: number;
    warehouseId: number;
    quantity: number;
    unitPriceToman: number;
    reservationState: string;
    createdAt: string;
  }>;
  discountCodes?: Array<{
    id: number;
    code: string;
    titleFa: string;
    discountType: string;
    discountValue: number;
    maxDiscountToman: number | null;
    minCartToman: number;
    allowedDomainType: string;
    firstOrderOnly: boolean;
    usageLimit: number;
    usedCount: number;
    isActive: boolean;
    expiresAt: string;
    createdAt: string;
  }>;
  bullmqReservationJobs?: Array<{
    id: number;
    jobId: string;
    queueName: string;
    cartSessionId: number;
    sessionKey: string;
    status: string;
    delayMinutes: number;
    totalReservedUnits: number;
    scheduledFor: string;
    processedAt: string | null;
    resultSummaryFa: string | null;
    createdAt: string;
  }>;
  shippingConfigs?: Array<{
    id: number;
    configKey: string;
    marginPercent: number;
    freeShippingThresholdToman: number;
    postBaseToman: number;
    postPerKgToman: number;
    tipaxBaseToman: number;
    tipaxPerKgToman: number;
    mashhadCourierBaseToman: number;
    mashhadCourierPerKgToman: number;
    mashhadCourierEnabled: boolean;
    updatedByUid: string;
    updatedAt: string;
  }>;
  paymentTransactions?: Array<{
    id: number;
    transactionNumber: string;
    orderNumber: string;
    cartSessionKey: string;
    gatewayCode: string;
    authorityToken: string;
    shaparakRefId: string | null;
    destinationCityFa: string;
    shippingCarrier: string;
    chargeableWeightGrams: number;
    baseCarrierToman: number;
    marginPercentApplied: number;
    marginAmountToman: number;
    isFreeShippingApplied: boolean;
    shippingCostToman: number;
    cartPayableToman: number;
    totalGatewayPayableToman: number;
    customerPhone: string;
    status: string;
    createdAt: string;
    verifiedAt: string | null;
  }>;
  shipmentSmsLogs?: Array<{
    id: number;
    orderNumber: string;
    recipientPhone: string;
    shippingCarrier: string;
    stage: string;
    patternCode: string;
    trackingCode: string | null;
    trackingUrl: string | null;
    deliveryPinCode: string | null;
    reviewInviteScheduledFor: string | null;
    messageBodyFa: string;
    createdAt: string;
  }>;
  rmaRequests?: Array<{
    id: number;
    rmaCode: string | null;
    orderNumber: string;
    userId: number | null;
    customerNameFa: string;
    customerPhone: string;
    productId: number;
    variantId: number;
    warehouseId: number;
    serialCode: string | null;
    quantity: number;
    refundAmountToman: number;
    reasonCode: string;
    shippingCostPayer: string;
    customerNoteFa: string;
    evidenceFilesJson: Array<{
      titleFa: string;
      fileName: string;
      mediaType: 'IMAGE' | 'VIDEO';
    }>;
    refundMethod: string;
    refundCardNumber: string | null;
    refundShebaNumber: string | null;
    status: string;
    returnWarehouseAddressFa: string | null;
    trackingDeadlineAt: string | null;
    returnCarrier: string | null;
    returnTrackingCode: string | null;
    returnReceiptRef: string | null;
    inspectionOutcome: string;
    inspectionNoteFa: string | null;
    apiIrVerificationId: number | null;
    reviewedByUid: string | null;
    inspectedByUid: string | null;
    settledByUid: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  walletTransactions?: Array<{
    id: number;
    transactionNumber: string;
    userId: number;
    txType: string;
    amountToman: number;
    balanceAfterToman: number;
    referenceCode: string | null;
    destinationCardNumber: string | null;
    destinationSheba: string | null;
    apiIrVerificationId: number | null;
    status: string;
    descriptionFa: string;
    actorUid: string;
    createdAt: string;
  }>;
  apiIrVerifications?: Array<{
    id: number;
    verificationCode: string;
    userId: number | null;
    phone: string;
    nationalCode: string;
    cardNumber: string;
    shebaNumber: string;
    executionMode: string;
    mobileNationalMatched: boolean;
    cardNationalMatched: boolean;
    isFullyVerified: boolean;
    providerMessageFa: string;
    verifiedAt: string;
    expiresAt: string;
  }>;
  apiIrLiveTokenConfigured?: boolean;
  printTemplates?: Array<{
    id: number;
    templateKey: 'A5_SHIPPING_LABEL' | 'A4_SALES_INVOICE';
    titleFa: string;
    paperSize: string;
    fontFamily: string;
    baseFontSizePx: number;
    headingFontSizePx: number;
    marginMm: number;
    storeTitleFa: string;
    senderPhone: string;
    senderAddressFa: string;
    senderPostalCode: string;
    showBarcode: boolean;
    showSerialWarranty: boolean;
    showOrderNote: boolean;
    footerNoteFa: string;
    updatedByUid: string;
    updatedAt: string;
  }>;
  adminReportExports?: Array<{
    id: number;
    exportCode: string;
    reportType: string;
    exportFormat: string;
    jalaliDateRangeFa: string;
    recordCount: number;
    actorUid: string;
    summaryFa: string;
    createdAt: string;
  }>;
  productReviews?: Array<{
    id: number;
    reviewCode: string;
    productId: number;
    authorNameFa: string;
    authorPhone: string | null;
    isVerifiedBuyer: boolean;
    overallRating: number;
    buildQualityRating: number;
    valueForMoneyRating: number;
    ergonomicsDurabilityRating: number;
    titleFa: string;
    bodyFa: string;
    prosJson: string[];
    consJson: string[];
    helpfulCount: number;
    status: string;
    moderatedByUid: string | null;
    moderationNoteFa: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  productQuestions?: Array<{
    id: number;
    questionCode: string;
    productId: number;
    askerNameFa: string;
    questionFa: string;
    answerFa: string | null;
    answeredByNameFa: string | null;
    answeredByUid: string | null;
    status: string;
    answeredAt: string | null;
    createdAt: string;
  }>;
  blogPosts?: Array<{
    id: number;
    slug: string;
    titleFa: string;
    categoryFa: string;
    excerptFa: string;
    contentParagraphsJson: string[];
    metaTitleFa: string;
    metaDescriptionFa: string;
    focusKeywordFa: string;
    readingTimeMinutes: number;
    relatedProductIdsJson: number[];
    authorNameFa: string;
    authorUid: string;
    status: string;
    publishedAt: string;
    createdAt: string;
    updatedAt: string;
  }>;
}

const ROADMAP_CHAPTERS = [
  {
    ch: 1,
    phase: 1,
    title: 'زیرساخت پایه، اسکیمای آینده‌نگر PostgreSQL و موتور اعتبارسنجی ایرانی (Zod)',
    desc: 'تعبیه کلیدهای vendor_id، warehouse_id و affiliate_code از روز اول، نرمال‌سازی اعداد فارسی/عربی و الگوریتم‌های کد ملی، شبا، کارت و موبایل.',
    done: true,
  },
  {
    ch: 2,
    phase: 1,
    title: 'احراز هویت OTP با Rate Limit/IP، لایه BFF با کوکی امن، RBAC چندنقشی و آپلود دوحالته',
    desc: 'ورود پیامکی با نمایشگر زنده OTP، کوکی HttpOnly، ماتریس ۸ نقش با تفکیک دسترسی انبارها و ذخیره‌سازی دوحالته والیوم رانفلر/لیارا و S3.',
    done: true,
  },
  {
    ch: 3,
    phase: 1,
    title: 'کاتالوگ ماتریسی (رنگ/سایز/گارانتی)، مشخصات فنی، ویدیو/PDF و جستجوی هوشمند',
    desc: 'تنوع ترکیبی، جدول مشخصات فنی استاندارد ابزارآلات و کمپینگ، ابزار مقایسه، دکمه استعلام قیمت و تصحیح غلط املایی.',
    done: true,
  },
  {
    ch: 4,
    phase: 1,
    title: 'ماژول چندانباری، حواله انتقال بین‌انباری، انبارگردانی و ردیابی شماره سریال',
    desc: 'اسکن بارکد/سریال در ورود به انبار و بسته‌بندی، اتصال سریال به فاکتور و کارت گارانتی، و نقطه سفارش مجدد به تفکیک انبار.',
    done: true,
  },
  {
    ch: 5,
    phase: 1,
    title: 'سبد خرید مهمان + ادغام OTP، رزرو بی‌سروصدا و قفل ۳۰ دقیقه‌ای',
    desc: 'فرمول sellable = on_hand - reserved با قفل تراکنشی PostgreSQL و آزادسازی خودکار پس از ۳۰ دقیقه بدون نمایش پیام قفل به سایر کاربران.',
    done: true,
  },
  {
    ch: 6,
    phase: 1,
    title: 'محاسبه‌گر ارسال پست/تیپاکس (+ درصد حاشیه)، پیک شهری مشهد و پیامک ۳ مرحله‌ای',
    desc: 'ارسال رایگان شرطی، پیک موتوری سریع شهری مشهد، درگاه شاپرکی و تفکیک اطلاع‌رسانی پیامکی خط خدماتی برای پست و تیپاکس در ۳ مرحله با پین ۴ رقمی تحویل.',
    done: true,
  },
  {
    ch: 7,
    phase: 1,
    title: 'فرآیند جامع مرجوعی کالا (RMA)، کیف پول داخلی و احراز هویت مقطعی api.ir',
    desc: 'صدور کد RMA، الزام ثبت کد رهگیری پستی توسط مشتری در مهلت ۷۲ ساعته، کارشناسی انبار و تطابق کارت/کد ملی/موبایل هنگام تسویه.',
    done: true,
  },
  {
    ch: 8,
    phase: 1,
    title: 'پنل مدیریت فارسی، تقویم شمسی، چاپ دسته‌ای لیبل A5 و گزارش‌های Excel/PDF',
    desc: 'چاپ فاکتور A4 و لیبل آدرس A5 با فونت قابل تغییر توسط مدیر و گزارش‌های فروش بازه‌ای، کالاهای رو به اتمام و بسته‌های روزانه.',
    done: true,
  },
  {
    ch: 9,
    phase: 1,
    title: 'فرانت‌اند Mobile-First، نظرات چندمعیاره، وبلاگ سئومحور و اتصال به ترب/ایمالز',
    desc: 'اسکیمای JSON-LD، لینک‌دهی مستقیم مقالات وبلاگ به کارت محصولات، برچسب خریدار محصول و متاتگ‌های اختصاصی خزنده ترب.',
    done: true,
  },
  {
    ch: 10,
    phase: 1,
    title: 'تست هم‌زمانی، بکاپ خودکار مستقل، چت آنلاین/واتساپ و مجوزهای اینماد/شامد',
    desc: 'تست بار روی رزرو موجودی، سیاست بکاپ‌گیری روی فضای ابری مجزا و آماده‌سازی کامل برای لانچ رسمی فاز اول.',
    done: true,
  },
  {
    ch: 11,
    phase: 2,
    title: 'موتور قیمت‌گذاری ارزی، ربات تلگرام (Excel/CSV)، پیش‌نویس مدیر و کف سود',
    desc: 'دریافت نرخ ارز از API یا دستی، خواندن لیست قیمت از ربات تلگرام، ایجاد پیش‌نویس (Human-in-the-Loop)، رندسازی هوشمند و قفل کف سود.',
    done: true,
  },
  {
    ch: 12,
    phase: 2,
    title: 'حسابداری داخلی کامل، قیمت‌گذاری اختیاری ارزی و تحلیل سود واقعی (ADR-002)',
    desc: 'قیمت‌گذاری اختیاری دوحالته (ثابت دستی تومانی یا پایه + فاکتور دلار API زمان‌بندی‌شده)، COGS سریالی/میانگین موزون، سربار ۳ لایه و ۴ خروجی Excel راست‌به‌چپ.',
    done: true,
  },
  {
    ch: 13,
    phase: 2,
    title: 'همگام‌سازی دوطرفه دیجی‌کالا و باسلام، فرمول جبران کمیسیون و مغایرت‌گیری تسویه',
    desc: 'نگاشت انتخابی محصولات، فرمول Gross-Up کمیسیون + قیمت دستی، موجودی تجمیعی با بافر ایمنی ضد بیش‌فروشی، کسر اتمیک سفارش‌ها و اکسل مغایرت‌گیری تسویه.',
    done: true,
  },
  {
    ch: 14,
    phase: 2,
    title: 'فروش همکاری (B2B)، تخفیف پلکانی، بسته‌های ترکیبی (Bundle/Kit) و خرید اقساطی',
    desc: 'احراز هویت همکاران، پله‌های تعداد و پیش‌فاکتور، کسر خودکار موجودی تک‌تک اجزای کیت و اتصال ماژولار به درگاه‌های اعتباری (اسنپ‌پی/تارا/دیجی‌پی) و خط اعتبار B2B.',
    done: true,
  },
  {
    ch: 15,
    phase: 2,
    title: 'تحلیل RFM خودکار، باشگاه مشتریان، Mini-CRM تب‌بندی‌شده و صفحه‌ساز کمپین',
    desc: 'محاسبه خودکار RFM، تبدیل امتیاز وفاداری به کوپن، پیامک سبد رهاشده ۲ ساعته و تولد، صف «موجود شد خبرم کن»، توصیه‌گر مکمل، Mini-CRM با بارگذاری تنبل و صفحه‌ساز/فرم‌ساز کمپین.',
    done: true,
  },
  {
    ch: 16,
    phase: 3,
    title: 'داشبورد پایش قیمت رقبا در ترب، ایمالز و سایت‌های منتخب و Repricing ضدضرر',
    desc: 'رصد قیمت رقبا از فید CSV، ثبت دستی، بررسی لینک ترب و ایمالز و اسکرپ سایت‌های تاییدشده، همراه با صف تایید مدیر و قفل سخت کف حاشیه سود جایگزینی.',
    done: true,
  },
  {
    ch: 17,
    phase: 3,
    title: 'ماژول مالیات، فاکتور رسمی، سامانه مودیان و چاپ دسته‌ای لیبل پست/تیپاکس/پستکس',
    desc: 'تفکیک فاکتور رسمی حقوقی و حقیقی با ارزش‌افزوده و شناسه ۱۳ رقمی کالا، تولید شماره مالیاتی ۲۲ کاراکتری و ارسال به کارپوشه سامانه مودیان، صدور بارکد API و چاپ دسته‌ای لیبل A5 با رهگیری.',
    done: true,
  },
  {
    ch: 18,
    phase: 3,
    title: 'فعال‌سازی کامل مارکت‌پلیس چندفروشندگی (Multi-Vendor)، همکاری در فروش و API موبایل',
    desc: 'پنل ثبت‌نام و تایید فروشندگان همکار با کنترل شبا، محاسبه خودکار کمیسیون هر دسته و تقسیم وجه سفارش، تسویه شبا، لینک‌های Affiliate با گارد ضدخودخریدی و API آماده‌سازی موبایل.',
    done: true,
  },
];

export default function ChapterOneWorkspace({
  initialSnapshot,
  initialLaunchOps = null,
  initialPricing = null,
  initialAccounting = null,
  initialMarketplace = null,
  initialB2bBnpl = null,
  initialCrmMarketing = null,
  initialCompetitorRepricing = null,
  initialTaxShipping = null,
  initialEcosystem = null,
  activeSection,
  onSelectSection,
  embeddedInAdminShell = false,
}: {
  initialSnapshot: FoundationSnapshot;
  initialLaunchOps?: ChapterTenLaunchSnapshot | null;
  initialPricing?: ChapterElevenPricingSnapshot | null;
  initialAccounting?: ChapterTwelveAccountingSnapshot | null;
  initialMarketplace?: ChapterThirteenMarketplaceSnapshot | null;
  initialB2bBnpl?: ChapterFourteenSnapshot | null;
  initialCrmMarketing?: ChapterFifteenSnapshot | null;
  initialCompetitorRepricing?: ChapterSixteenSnapshot | null;
  initialTaxShipping?: ChapterSeventeenSnapshot | null;
  initialEcosystem?: ChapterEighteenSnapshot | null;
  activeSection?: string;
  onSelectSection?: (sectionId: string) => void;
  embeddedInAdminShell?: boolean;
}) {
  const [snapshot, setSnapshot] = useState<FoundationSnapshot>(initialSnapshot);
  const [launchOps, setLaunchOps] = useState<ChapterTenLaunchSnapshot | null>(
    initialLaunchOps
  );
  const chapterElevenStaffOptions = useMemo(
    () =>
      (snapshot.users || []).map((u) => ({
        uid: u.uid,
        fullNameFa: u.fullNameFa || u.uid,
        roles: u.roles || [],
      })),
    [snapshot.users]
  );
  const chapterElevenSampleSkus = useMemo(
    () => snapshot.variants.slice(0, 6).map((v) => v.sku),
    [snapshot.variants]
  );
  const [loadingDb, setLoadingDb] = useState(false);
  const [internalWorkspaceSection, setInternalWorkspaceSection] = useState('overview');
  const activeWorkspaceSection = activeSection ?? internalWorkspaceSection;
  const setActiveWorkspaceSection = useCallback(
    (nextSection: string) => {
      if (onSelectSection) {
        onSelectSection(nextSection);
      } else {
        setInternalWorkspaceSection(nextSection);
      }
    },
    [onSelectSection]
  );
  const activeNavSectionMeta = useMemo(
    () => findAdminNavSection(activeWorkspaceSection),
    [activeWorkspaceSection]
  );
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [activePrintPayload, setActivePrintPayload] =
    useState<ActivePrintPayload | null>(null);

  const chapterTenVariantOptions = useMemo<ChapterTenVariantOption[]>(() => {
    const productById = new Map(snapshot.products.map((p) => [p.id, p]));
    const variantById = new Map(snapshot.variants.map((v) => [v.id, v]));
    const warehouseById = new Map(snapshot.warehouses.map((w) => [w.id, w]));

    return snapshot.stocks
      .map((st) => {
        const variant = variantById.get(st.variantId);
        const warehouse = warehouseById.get(st.warehouseId);
        if (!variant || !warehouse) return null;
        const product = productById.get(variant.productId);
        return {
          id: variant.id,
          sku: variant.sku,
          productTitleFa: product?.titleFa || variant.sku,
          warehouseId: warehouse.id,
          warehouseNameFa: warehouse.nameFa,
          sellable: Math.max(0, st.onHand - st.reserved),
        };
      })
      .filter((item): item is ChapterTenVariantOption => item !== null);
  }, [snapshot.products, snapshot.stocks, snapshot.variants, snapshot.warehouses]);

  const handleTriggerPrintJob = useCallback((payload: ActivePrintPayload) => {
    setActivePrintPayload(payload);
    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.print();
      }
    }, 120);
  }, []);

  // Firebase Auth User & In-Memory Token
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [idTokenInMemory, setIdTokenInMemory] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const foundationQuery = useQuery<FoundationSnapshot>({
    queryKey: ['dashboard', 'foundation'],
    initialData: initialSnapshot,
    enabled: false,
    queryFn: async () => {
      const res = await fetch('/api/foundation', {
        credentials: 'include',
        headers: idTokenInMemory
          ? { Authorization: `Bearer ${idTokenInMemory}` }
          : undefined,
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error || 'دریافت تازهٔ اطلاعات پنل ناموفق بود.');
      }
      return json.data as FoundationSnapshot;
    },
  });

  const refetchFoundation = foundationQuery.refetch;
  const handleReloadFoundationSnapshot = useCallback(async () => {
    const result = await refetchFoundation();
    if (result.data) setSnapshot(result.data);
  }, [refetchFoundation]);

  // Storefront & Chapter 3 Smart Search / Matrix Controls
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [priceMode, setPriceMode] = useState<'RETAIL' | 'B2B'>('RETAIL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSpecFilter, setActiveSpecFilter] = useState<{
    specKey: string;
    value: string;
  } | null>(null);
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<
    Record<number, number>
  >({});
  const [cartReservedCount, setCartReservedCount] = useState<number>(0);

  // Chapter 3 Interactive Hub State
  const [activeCh3Tab, setActiveCh3Tab] = useState<
    'MATRIX_INSPECTOR' | 'COMPARISON_TABLE' | 'PRICE_INQUIRY'
  >('MATRIX_INSPECTOR');
  const [inspectedProductId, setInspectedProductId] = useState<number>(
    initialSnapshot.products[0]?.id || 1
  );
  const [zoomActive, setZoomActive] = useState<boolean>(false);
  const [compareProductIds, setCompareProductIds] = useState<number[]>(() =>
    initialSnapshot.products.slice(0, 3).map((p) => p.id)
  );

  // Chapter 3: Add Matrix Variant Form State
  const [newVariantProductId, setNewVariantProductId] = useState<number>(
    initialSnapshot.products[0]?.id || 1
  );
  const [newVariantSku, setNewVariantSku] = useState<string>(
    'TL-DRL-20V-PRO-3B'
  );
  const [newVariantColorFa, setNewVariantColorFa] = useState<string>(
    'زرد صنعتی / مشکی'
  );
  const [newVariantSizeFa, setNewVariantSizeFa] = useState<string>(
    'پک ۳ باتری ۵ آمپرساعت + کیف BMC ضدضربه'
  );
  const [newVariantWarrantyFa, setNewVariantWarrantyFa] = useState<string>(
    '۳۶ ماه گارانتی طلایی تعویض موتور فولاد ابزار'
  );
  const [newVariantPriceToman, setNewVariantPriceToman] =
    useState<number>(11200000);
  const [newVariantB2bPriceToman, setNewVariantB2bPriceToman] =
    useState<number>(9950000);
  const [submittingCatalog, setSubmittingCatalog] = useState<boolean>(false);

  // Chapter 3: Price Inquiry ("استعلام قیمت / تماس بگیرید") Form State
  const [inquiryProductId, setInquiryProductId] = useState<number>(() => {
    const inquireProd = initialSnapshot.products.find((p) => p.isInquireOnly);
    return inquireProd?.id || initialSnapshot.products[0]?.id || 1;
  });
  const [inquiryCustomerName, setInquiryCustomerName] = useState<string>(
    'مهندس فرهاد کاظمی'
  );
  const [inquiryPhone, setInquiryPhone] = useState<string>('۰۹۱۲۳۴۵۶۷۸۹');
  const [inquiryCompany, setInquiryCompany] = useState<string>(
    'شرکت عمران و ابنیه پارس'
  );
  const [inquiryQty, setInquiryQty] = useState<number>(2);
  const [inquiryNote, setInquiryNote] = useState<string>(
    'درخواست پیش‌فاکتور رسمی حقوقی به همراه گواهی اصالت و تحویل در سایت کارگاهی عسلویه'
  );

  // Chapter 4 Multi-Warehouse & Barcode Serial Operations State
  const [activeCh4Tab, setActiveCh4Tab] = useState<
    'BARCODE_SERIALS' | 'WAREHOUSE_TRANSFERS' | 'STOCKTAKING_REORDER'
  >('BARCODE_SERIALS');
  const [ch4OperatorUserId, setCh4OperatorUserId] = useState<number>(
    initialSnapshot.users?.[0]?.id || 1
  );
  const [scannerMode, setScannerMode] = useState<'INBOUND' | 'PACKING'>(
    'INBOUND'
  );
  const [inboundSerialInput, setInboundSerialInput] = useState<string>(
    'SN-VM20V-1404-8809'
  );
  const [inboundVariantId, setInboundVariantId] = useState<number>(
    initialSnapshot.variants[0]?.id || 1
  );
  const [inboundWarehouseId, setInboundWarehouseId] = useState<number>(
    initialSnapshot.warehouses[0]?.id || 1
  );
  const [inboundBatchNo, setInboundBatchNo] = useState<string>(
    'BATCH-1404-DRL02'
  );
  const [packingSerialInput, setPackingSerialInput] = useState<string>(
    'SN-VM20V-1404-8802'
  );
  const [packingOrderNumber, setPackingOrderNumber] = useState<string>(
    'ORD-1404-1001'
  );
  const [packingWarrantyMonths, setPackingWarrantyMonths] =
    useState<number>(24);
  const [transferVariantId, setTransferVariantId] = useState<number>(
    initialSnapshot.variants[0]?.id || 1
  );
  const [transferSourceWhId, setTransferSourceWhId] = useState<number>(
    initialSnapshot.warehouses[0]?.id || 1
  );
  const [transferTargetWhId, setTransferTargetWhId] = useState<number>(
    initialSnapshot.warehouses[1]?.id || 2
  );
  const [transferQty, setTransferQty] = useState<number>(1);
  const [transferSerialCode, setTransferSerialCode] = useState<string>(
    'SN-VM20V-1404-8803'
  );
  const [transferReasonFa, setTransferReasonFa] = useState<string>(
    'تجمیع سفارش چندانباری (Split Shipment) در انبار مبدا ارسال جهت تحویل یک بسته واحد به مشتری'
  );
  const [stocktakingStockId, setStocktakingStockId] = useState<number>(
    initialSnapshot.stocks[0]?.id || 1
  );
  const [stocktakingType, setStocktakingType] = useState<
    'SURPLUS' | 'DEFICIT' | 'REORDER_THRESHOLD_UPDATE'
  >('SURPLUS');
  const [stocktakingAmount, setStocktakingAmount] = useState<number>(2);
  const [stocktakingReasonFa, setStocktakingReasonFa] = useState<string>(
    'شمارش فیزیکی انبارگردانی دوره‌ای و تطبیق موجودی قفسه با بارکدخوان'
  );
  const [warehouseBusy, setWarehouseBusy] = useState<boolean>(false);
  const warehouseMutation = useMutation({
    mutationKey: ['warehouse', 'operation'],
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/bff/warehouse', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
          ...(idTokenInMemory ? { Authorization: `Bearer ${idTokenInMemory}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'عملیات انبار ناموفق بود.');
      }
      return json as unknown;
    },
    onMutate: () => {
      setWarehouseBusy(true);
      setActionMessage(null);
    },
    onSuccess: (result) => {
      const data = (result as { data?: FoundationSnapshot }).data;
      if (data) {
        setSnapshot(data);
        queryClient.setQueryData(['dashboard', 'foundation'], data);
      }
    },
    onSettled: () => setWarehouseBusy(false),
  });
  const mutateWarehouse = warehouseMutation.mutateAsync;

  // Chapter 2 Control Center Tabs
  const [activeCh2Tab, setActiveCh2Tab] = useState<
    'OTP_BFF' | 'RBAC_MATRIX' | 'DUAL_STORAGE'
  >('OTP_BFF');

  // Chapter 2 Tab 1: OTP & BFF Session State
  const [otpPhoneInput, setOtpPhoneInput] = useState('۰۹۱۲۱۱۱۲۲۳۳');
  const [smsProvider, setSmsProvider] = useState<
    'KAVENEGAR' | 'MELIPAYAMAK' | 'SMSIR'
  >('KAVENEGAR');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [activeBffSession, setActiveBffSession] = useState<{
    sessionTokenId: string;
    phone: string;
    refreshCount: number;
    expiresAt: string;
  } | null>(null);

  // Chapter 2 Tab 2: Multi-Role RBAC & Warehouse Guard State
  const [selectedGuardUserId, setSelectedGuardUserId] = useState<number>(
    initialSnapshot.users?.[1]?.id || initialSnapshot.users?.[0]?.id || 1
  );
  const [selectedPermissionCode, setSelectedPermissionCode] = useState<string>(
    'WAREHOUSE_STOCK_OP'
  );
  const [selectedTargetWarehouseId, setSelectedTargetWarehouseId] =
    useState<number>(initialSnapshot.warehouses[0]?.id || 1);
  const [guardDecision, setGuardDecision] = useState<{
    allowed: boolean;
    matchedRoles: string[];
    reasonFa: string;
  } | null>(null);

  // Upload original media bytes directly to the persistent disk volume.
  const [mediaTitleFa, setMediaTitleFa] = useState('تصویر کالای فروشگاه');
  const [mediaCategory, setMediaCategory] = useState<
    'PRODUCT_IMAGE' | 'UNBOXING_VIDEO' | 'TECHNICAL_PDF'
  >('PRODUCT_IMAGE');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Schema Inspector Tab & Roadmap Phase Filter
  const [activeSchemaTab, setActiveSchemaTab] = useState<
    'INVENTORY' | 'PRODUCTS' | 'ORDERS' | 'AUDIT'
  >('INVENTORY');
  const [roadmapPhase, setRoadmapPhase] = useState<number>(0);

  // Iranian Zod Validator Lab State
  const [fullNameFa, setFullNameFa] = useState('مهندس امیرمحمد رادمنش');
  const [mobileInput, setMobileInput] = useState('۰۹۱۲۳۴۵۶۷۸۹');
  const [nationalCodeInput, setNationalCodeInput] = useState('۰۰۷۹۰۲۶۹۴۵');
  const [shebaInput, setShebaInput] = useState('IR۰۶۲۹۶۰۰۰۰۰۰۱۰۰۳۲۴۲۰۰۰۱');
  const [bankCardInput, setBankCardInput] = useState('۶۰۳۷۹۹۷۵۵۴۴۰۱۰۸۹');
  const [postalCodeInput, setPostalCodeInput] = useState('۱۴۱۵۸۹۳۸۱۱');
  const [serverVerifyResult, setServerVerifyResult] = useState<{
    checkedAt: string;
    allValid: boolean;
    normalizedPayload: Record<string, string> | null;
  } | null>(null);
  const [verifyingServer, setVerifyingServer] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          const token = await user.getIdToken();
          setIdTokenInMemory(token);
          await fetch('/api/auth/sync', {
            method: 'POST',
            credentials: 'include',
            headers: {
              Authorization: `Bearer ${token}`,
              'X-Requested-With': 'BFF-Client',
            },
          });
        } catch (err) {
          console.error('Failed to sync auth token:', err);
        }
      } else {
        setIdTokenInMemory(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    await signOut(auth);
    setIdTokenInMemory(null);
    setActionMessage({
      type: 'success',
      text: 'خروج از حساب کاربری انجام شد.',
    });
  };

  const triggerDbAction = useCallback(
    async (
      action: 'RESEED' | 'RESERVE_ONE' | 'RELEASE_ONE',
      stockId?: number
    ) => {
      setLoadingDb(true);
      setActionMessage(null);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        };
        if (idTokenInMemory) {
          headers.Authorization = `Bearer ${idTokenInMemory}`;
        }

        const res = await fetch('/api/foundation', {
          method: 'POST',
          headers,
          body: JSON.stringify({ action, stockId }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'خطا در اجرای عملیات دیتابیس.');
        }

        setSnapshot(json.data);
        if (action === 'RESERVE_ONE') {
          setCartReservedCount((c) => c + 1);
          setActionMessage({
            type: 'success',
            text: '۱ واحد کالا به‌صورت بی‌سروصدا (Silent Reservation) در PostgreSQL رزرو شد و در Audit Log ثبت گردید.',
          });
        } else if (action === 'RELEASE_ONE') {
          setCartReservedCount((c) => Math.max(0, c - 1));
          setActionMessage({
            type: 'success',
            text: '۱ واحد از موجودی رزروشده آزاد شد و به موجودی قابل فروش (Sellable) بازگشت.',
          });
        } else {
          setActionMessage({
            type: 'success',
            text: 'داده‌های پایه فصل ۱، ۲ و ۳ با موفقیت در دیتابیس PostgreSQL بازنشانی و همگام‌سازی شد.',
          });
        }
      } catch (err) {
        setActionMessage({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'خطا در ارتباط با سرور دیتابیس.',
        });
      } finally {
        setLoadingDb(false);
      }
    },
    [idTokenInMemory]
  );

  // Chapter 3 Handler: Toggle product in Comparison List (2 to 4 items)
  const handleToggleCompareProduct = (productId: number) => {
    setCompareProductIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 4) {
        setActionMessage({
          type: 'error',
          text: 'حداکثر ۴ محصول را می‌توانید به‌طور هم‌زمان در جدول مقایسه فنی قرار دهید.',
        });
        return prev;
      }
      return [...prev, productId];
    });
  };

  // Chapter 3 Handler: Submit Price Inquiry ("استعلام قیمت / تماس بگیرید")
  const handleSubmitPriceInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingCatalog(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/bff/catalog', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
          ...(idTokenInMemory
            ? { Authorization: `Bearer ${idTokenInMemory}` }
            : {}),
        },
        body: JSON.stringify({
          action: 'SUBMIT_PRICE_INQUIRY',
          productId: inquiryProductId,
          customerNameFa: inquiryCustomerName,
          phone: inquiryPhone,
          companyNameFa: inquiryCompany,
          requestedQty: inquiryQty,
          projectNoteFa: inquiryNote,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ثبت استعلام قیمت.');
      }

      setSnapshot(json.data);
      setActionMessage({
        type: 'success',
        text: `درخواست استعلام قیمت و پیش‌فاکتور برای «${inquiryCustomerName}» با موفقیت در جدول price_inquiries ثبت شد.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در ثبت درخواست استعلام قیمت.',
      });
    } finally {
      setSubmittingCatalog(false);
    }
  };

  // Chapter 3 Handler: Add New Matrix Variant (Color + Size/Model + Warranty)
  const handleAddMatrixVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingCatalog(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/bff/catalog', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
          ...(idTokenInMemory
            ? { Authorization: `Bearer ${idTokenInMemory}` }
            : {}),
        },
        body: JSON.stringify({
          action: 'ADD_MATRIX_VARIANT',
          productId: newVariantProductId,
          sku: newVariantSku,
          colorFa: newVariantColorFa,
          sizeOrModelFa: newVariantSizeFa,
          warrantyFa: newVariantWarrantyFa,
          priceToman: newVariantPriceToman,
          b2bPriceToman: newVariantB2bPriceToman,
          warehouseId: snapshot.warehouses[0]?.id || 1,
          initialOnHand: 12,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در افزودن تنوع ماتریسی جدید.');
      }

      setSnapshot(json.data);
      if (json.createdVariant?.id) {
        setSelectedVariantByProduct((prev) => ({
          ...prev,
          [newVariantProductId]: json.createdVariant.id,
        }));
      }
      setActionMessage({
        type: 'success',
        text: `تنوع ماتریسی جدید (${newVariantSku} — ${newVariantColorFa} / ${newVariantSizeFa}) به همراه موجودی اولیه در PostgreSQL ثبت شد.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در ثبت تنوع ماتریسی جدید.',
      });
    } finally {
      setSubmittingCatalog(false);
    }
  };

  // Chapter 4 Handler: Inbound Serial Scan (Stage 1: IN_STOCK)
  const executeInboundSerialScan = useCallback(
    async (serialCodeToScan: string) => {
      setActionMessage(null);
      try {
        const json = (await mutateWarehouse({
          action: 'SCAN_INBOUND_SERIAL',
          serialCode: serialCodeToScan,
          variantId: inboundVariantId,
          warehouseId: inboundWarehouseId,
          batchNumber: inboundBatchNo,
        })) as { createdSerial: { serialCode: string } };
        setPackingSerialInput(json.createdSerial.serialCode);
        setActionMessage({
          type: 'success',
          text: `اسکن بارکد ورود موفق: سریال ${json.createdSerial.serialCode} در انبار #${inboundWarehouseId} ثبت شد و موجودی فیزیکی (on_hand) ۱ واحد افزایش یافت.`,
        });
      } catch (err) {
        setActionMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'خطا در اسکن ورود شماره سریال.',
        });
      }
    },
    [mutateWarehouse, inboundVariantId, inboundWarehouseId, inboundBatchNo]
  );

  // Chapter 4 Handler: Packing & Warranty Binding Scan (Stage 2: SOLD_BOUND)
  const executePackingWarrantyScan = useCallback(
    async (serialCodeToBind: string) => {
      setActionMessage(null);
      try {
        const json = (await mutateWarehouse({
          action: 'BIND_SERIAL_TO_ORDER',
          serialCode: serialCodeToBind,
          orderNumber: packingOrderNumber,
          warrantyMonths: packingWarrantyMonths,
        })) as {
          boundSerial: { serialCode: string; boundOrderNumber: string; warrantyCardCode: string };
        };
        setActionMessage({
          type: 'success',
          text: `اسکن بسته‌بندی موفق: سریال ${json.boundSerial.serialCode} به فاکتور ${json.boundSerial.boundOrderNumber} متصل شد و کارت گارانتی دیجیتال «${json.boundSerial.warrantyCardCode}» صادر گردید.`,
        });
      } catch (err) {
        setActionMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'خطا در اتصال سریال به فاکتور.',
        });
      }
    },
    [mutateWarehouse, packingOrderNumber, packingWarrantyMonths]
  );

  // Chapter 4 Hardware & Simulated Burst Barcode Scanner Hook
  const { isListeningHardware, lastScanEvent, triggerSimulatedBurstScan } =
    useBarcodeScanner({
      enabled: true,
      onScan: (evt) => {
        if (scannerMode === 'INBOUND') {
          setInboundSerialInput(evt.code);
          void executeInboundSerialScan(evt.code);
        } else {
          setPackingSerialInput(evt.code);
          void executePackingWarrantyScan(evt.code);
        }
      },
    });

  // Chapter 4 Handler: Initiate 2-Stage Inter-Warehouse Transfer (Stage 1: IN_TRANSIT)
  const handleInitiateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMessage(null);
    try {
      const json = (await mutateWarehouse({
        action: 'INITIATE_TRANSFER',
        variantId: transferVariantId,
        sourceWarehouseId: transferSourceWhId,
        targetWarehouseId: transferTargetWhId,
        quantity: transferQty,
        serialCode: transferSerialCode.trim() || undefined,
        reasonFa: transferReasonFa,
      })) as { createdTransfer: { transferNumber: string } };
      setTransferSerialCode('');
      setActionMessage({
        type: 'success',
        text: `حواله انتقال ۲ مرحله‌ای ${json.createdTransfer.transferNumber} صادر شد (وضعیت: IN_TRANSIT). اکنون مدیر انبار مقصد می‌تواند دریافت بسته را تایید کند.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در صدور حواله انتقال بین‌انباری.',
      });
    }
  };

  // Chapter 4 Handler: Confirm Receipt of Inter-Warehouse Transfer (Stage 2: COMPLETED)
  const handleReceiveTransfer = async (transferId: number) => {
    setActionMessage(null);
    try {
      const json = (await mutateWarehouse({
        action: 'RECEIVE_TRANSFER',
        transferId,
      })) as { completedTransfer: { transferNumber: string } };
      setActionMessage({
        type: 'success',
        text: `دریافت حواله ${json.completedTransfer.transferNumber} در انبار مقصد تایید شد و موجودی جهت ارسال بسته واحد تجمیع گردید.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در تایید دریافت حواله انتقال.',
      });
    }
  };

  // Chapter 4 Handler: Record Stocktaking (SURPLUS / DEFICIT) or Reorder Point Update
  const handleRecordStocktaking = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMessage(null);
    try {
      const json = (await mutateWarehouse({
        action: 'RECORD_STOCKTAKING',
        stockId: stocktakingStockId,
        adjustmentType: stocktakingType,
        quantityOrThreshold: stocktakingAmount,
        reasonFa: stocktakingReasonFa,
      })) as { createdAdjustment: { adjustmentNumber: string } };
      setActionMessage({
        type: 'success',
        text: `سند انبارگردانی ${json.createdAdjustment.adjustmentNumber} با موفقیت در PostgreSQL ثبت شد و موجودی/نقطه سفارش به‌روز گردید.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در ثبت سند انبارگردانی.',
      });
    }
  };

  // Chapter 2 Handler: Request OTP or Simulate Flood Attack
  const handleRequestOtp = async (simulateFloodAttack = false) => {
    setOtpBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'REQUEST_OTP',
          phone: otpPhoneInput,
          smsProvider,
          simulateFloodAttack,
        }),
      });
      const json = await res.json();
      if (json.data) {
        setSnapshot(json.data);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ارسال کد تایید پیامکی.');
      }

      const previewCode = json.otpResult?.otpRequest?.sandboxCodePreview || '';
      setOtpCodeInput(previewCode);
      setActionMessage({
        type: 'success',
        text: `پیامک خدماتی (پترن Lookup درگاه ${smsProvider}) تولید شد. کد ۵ رقمی (${previewCode}) در صندوق پیامک زنده قرار گرفت.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در درخواست ارسال کد تایید.',
      });
    } finally {
      setOtpBusy(false);
    }
  };

  // Chapter 2 Handler: Verify OTP & Issue BFF HttpOnly Cookie
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'VERIFY_OTP',
          phone: otpPhoneInput,
          otpCode: otpCodeInput,
        }),
      });
      const json = await res.json();
      if (json.data) {
        setSnapshot(json.data);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'کد تایید نامعتبر است.');
      }

      setActiveBffSession({
        sessionTokenId: json.bffSession.sessionTokenId,
        phone: json.authenticatedUser.phone || otpPhoneInput,
        refreshCount: 0,
        expiresAt: json.bffSession.expiresAt,
      });

      setActionMessage({
        type: 'success',
        text: `احراز هویت OTP موفق! توکن نشست در کوکی امن HttpOnly لایه BFF ذخیره شد (بدون ذخیره JWT در localStorage).`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در تایید کد OTP.',
      });
    } finally {
      setOtpBusy(false);
    }
  };

  // Chapter 2 Handler: Silent Refresh BFF Cookie
  const handleSilentRefresh = async () => {
    setOtpBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'SILENT_REFRESH',
        }),
      });
      const json = await res.json();
      if (json.data) {
        setSnapshot(json.data);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در نوسازی بی‌صدای نشست.');
      }

      setActiveBffSession({
        sessionTokenId: json.bffSession.sessionTokenId,
        phone: json.bffSession.phone,
        refreshCount: json.bffSession.refreshCount,
        expiresAt: json.bffSession.expiresAt,
      });
      setActionMessage({
        type: 'success',
        text: `نوسازی بی‌صدای توکن (Silent Refresh #${json.bffSession.refreshCount}) در لایه BFF انجام شد و مهلت کوکی HttpOnly تمدید گردید.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در نوسازی بی‌صدای کوکی BFF.',
      });
    } finally {
      setOtpBusy(false);
    }
  };

  // Chapter 2 Handler: Toggle Role or Allowed Warehouse for a Staff User
  const handleToggleUserRoleOrWarehouse = async (
    targetUser: NonNullable<FoundationSnapshot['users']>[number],
    roleCodeToToggle?: string,
    warehouseIdToToggle?: number
  ) => {
    setLoadingDb(true);
    setActionMessage(null);
    try {
      let nextRoles = [...(targetUser.roles || [])];
      let nextWarehouses = [...(targetUser.allowedWarehouseIds || [])];

      if (roleCodeToToggle) {
        if (nextRoles.includes(roleCodeToToggle)) {
          nextRoles = nextRoles.filter((r) => r !== roleCodeToToggle);
        } else {
          nextRoles.push(roleCodeToToggle);
        }
      }

      if (typeof warehouseIdToToggle === 'number') {
        if (nextWarehouses.includes(warehouseIdToToggle)) {
          nextWarehouses = nextWarehouses.filter(
            (id) => id !== warehouseIdToToggle
          );
        } else {
          nextWarehouses.push(warehouseIdToToggle);
        }
      }

      const res = await fetch('/api/bff/rbac', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
          ...(idTokenInMemory
            ? { Authorization: `Bearer ${idTokenInMemory}` }
            : {}),
        },
        body: JSON.stringify({
          action: 'UPDATE_USER_RBAC',
          targetUserId: targetUser.id,
          roles: nextRoles,
          allowedWarehouseIds: nextWarehouses,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در به‌روزرسانی نقش کارمند.');
      }

      setSnapshot(json.data);
      setActionMessage({
        type: 'success',
        text: `سطح دسترسی چندنقشی و انبارهای مجاز «${targetUser.fullNameFa || targetUser.email}» در PostgreSQL به‌روزرسانی و در Audit Log ثبت شد.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در تغییر نقش‌های کارمند.',
      });
    } finally {
      setLoadingDb(false);
    }
  };

  // Chapter 2 Handler: Evaluate Multi-Role + Warehouse Scope Guard
  const handleEvaluateGuard = async () => {
    const userList = snapshot.users || [];
    const targetUser =
      userList.find((u) => u.id === selectedGuardUserId) || userList[0];
    if (!targetUser) return;

    try {
      const res = await fetch('/api/bff/rbac', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'EVALUATE_GUARD',
          userRoles: targetUser.roles,
          allowedWarehouseIds: targetUser.allowedWarehouseIds,
          permissionCode: selectedPermissionCode,
          targetWarehouseId: selectedTargetWarehouseId,
        }),
      });
      const json = await res.json();
      if (json.ok && json.decision) {
        setGuardDecision(json.decision);
      }
    } catch (err) {
      console.error('Guard evaluation error:', err);
    }
  };

  // Chapter 2 Handler: validate, optimize, and store actual uploaded bytes on the mounted volume.
  const handleDualModeUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaFile) {
      setActionMessage({ type: 'error', text: 'ابتدا فایل واقعی را انتخاب کنید.' });
      return;
    }
    setUploadingMedia(true);
    setActionMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', mediaFile);
      formData.append('titleFa', mediaTitleFa);
      formData.append('mediaCategory', mediaCategory);
      const res = await fetch('/api/bff/media', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'BFF-Client',
          ...(idTokenInMemory ? { Authorization: `Bearer ${idTokenInMemory}` } : {}),
        },
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'آپلود رسانه ناموفق بود.');

      setSnapshot(json.data);
      setMediaFile(null);
      setActionMessage({
        type: 'success',
        text: `فایل واقعی با موفقیت روی والیوم پایدار ذخیره شد: ${json.createdAsset.volumePathOrS3Key}`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در آپلود فایل روی والیوم.',
      });
    } finally {
      setUploadingMedia(false);
    }
  };

  // اعتبارسنجی لحظه‌ای سمت کلاینت با پکیج مشترک Zod
  const nationalReport = validateIranianNationalCode(nationalCodeInput);
  const mobileReport = validateIranianMobile(mobileInput);
  const shebaReport = validateIranianSheba(shebaInput);
  const bankCardReport = validateIranianBankCard(bankCardInput);
  const postalReport = validateIranianPostalCode(postalCodeInput);

  const handleServerZodVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyingServer(true);
    try {
      const res = await fetch('/api/validators/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullNameFa,
          mobile: mobileInput,
          nationalCode: nationalCodeInput,
          sheba: shebaInput,
          bankCard: bankCardInput,
          postalCode: postalCodeInput,
        }),
      });
      const json = await res.json();
      setServerVerifyResult({
        checkedAt: formatJalaliDateTime(new Date()),
        allValid: Boolean(json.allValid),
        normalizedPayload: json.normalizedPayload,
      });
    } catch (err) {
      console.error('Server validation error:', err);
    } finally {
      setVerifyingServer(false);
    }
  };

  const applyValidPersianPreset = () => {
    setFullNameFa('مهندس امیرمحمد رادمنش');
    setMobileInput('۰۹۱۲۳۴۵۶۷۸۹');
    setNationalCodeInput('۰۰۷۹۰۲۶۹۴۵');
    setShebaInput('IR۰۶۲۹۶۰۰۰۰۰۰۱۰۰۳۲۴۲۰۰۰۱');
    setBankCardInput('۶۰۳۷۹۹۷۵۵۴۴۰۱۰۸۹');
    setPostalCodeInput('۱۴۱۵۸۹۳۸۱۱');
    setServerVerifyResult(null);
  };

  const applyInvalidChecksumPreset = () => {
    setFullNameFa('کاربر آزمایشی خطا');
    setMobileInput('۰۹۱۲۳۴۵۶۷۸');
    setNationalCodeInput('۰۰۷۹۰۲۶۹۴۱');
    setShebaInput('IR۰۹۲۹۶۰۰۰۰۰۰۱۰۰۳۲۴۲۰۰۰۱');
    setBankCardInput('۶۰۳۷۹۹۷۵۵۴۴۰۱۰۸۲');
    setPostalCodeInput('۱۲۲۵۸۹۳۸۱۱');
    setServerVerifyResult(null);
  };

  // محاسبه شاخص‌های کلیدی از دیتابیس واقعی
  const totalOnHand = snapshot.stocks.reduce((acc, s) => acc + s.onHand, 0);
  const totalReserved = snapshot.stocks.reduce((acc, s) => acc + s.reserved, 0);
  const totalSellable = totalOnHand - totalReserved;

  // فیلتر دسته‌بندی اول
  const categoryFilteredProducts = useMemo(() => {
    return snapshot.products.filter((prod) => {
      const category = snapshot.categories.find(
        (c) => c.id === prod.categoryId
      );
      if (
        selectedCategory !== 'ALL' &&
        category?.domainType !== selectedCategory
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot.products, snapshot.categories, selectedCategory]);

  // استخراج فیلترهای پویا بر اساس ویژگی‌های تخصصی دسته انتخاب‌شده (Chapter 3 Dynamic Facets)
  const dynamicFacets = useMemo(
    () => extractDynamicAttributeFacets(categoryFilteredProducts),
    [categoryFilteredProducts]
  );

  // اجرای موتور جستجوی هوشمند فارسی با تصحیح غلط املایی (Chapter 3 Smart Search)
  const smartSearchOutput = useMemo(
    () => runSmartCatalogSearch(categoryFilteredProducts, searchQuery),
    [categoryFilteredProducts, searchQuery]
  );

  const filteredProducts = useMemo(() => {
    let list = smartSearchOutput.items;
    if (activeSpecFilter) {
      list = list.filter(
        (p) => p.specsJson?.[activeSpecFilter.specKey] === activeSpecFilter.value
      );
    }
    return list;
  }, [smartSearchOutput.items, activeSpecFilter]);

  const filteredChapters = ROADMAP_CHAPTERS.filter((item) =>
    roadmapPhase === 0 ? true : item.phase === roadmapPhase
  );

  const staffList = snapshot.users || [];
  const otpList = snapshot.otpRequests || [];
  const mediaList = snapshot.mediaAssets || [];
  const inquiryList = snapshot.priceInquiries || [];
  const serialList = snapshot.serialNumbers || [];
  const transferList = snapshot.warehouseTransfers || [];
  const adjustmentList = snapshot.inventoryAdjustments || [];
  const cartSessionList = snapshot.cartSessions || [];
  const cartItemList = snapshot.cartItems || [];
  const discountCodeList = snapshot.discountCodes || [];
  const bullmqJobList = snapshot.bullmqReservationJobs || [];
  const lowStockAlerts = snapshot.stocks.filter(
    (s) => s.onHand - s.reserved <= s.reorderPoint
  );

  // Chapter 5 Interactive Hub State (Guest Cart + Browser Sync + OTP Merge + Max Discount Wins + BullMQ 30m Queue)
  const [activeCh5Tab, setActiveCh5Tab] = useState<
    'GUEST_CART_OTP' | 'DISCOUNT_ENGINE' | 'BULLMQ_QUEUE'
  >('GUEST_CART_OTP');
  const [activeCartSessionKey, setActiveCartSessionKey] = useState<string>(
    'GUEST-CART-1404-001'
  );
  const [cartQuickVariantId, setCartQuickVariantId] = useState<number>(
    initialSnapshot.variants[0]?.id || 1
  );
  const [cartQuickWarehouseId, setCartQuickWarehouseId] = useState<number>(
    initialSnapshot.warehouses[0]?.id || 1
  );
  const [checkoutOtpPhone, setCheckoutOtpPhone] =
    useState<string>('۰۹۱۲۳۴۵۶۷۸۹');
  const [checkoutOtpCode, setCheckoutOtpCode] = useState<string>('۸۴۹۲۰۱');
  const [discountCandidateInput, setDiscountCandidateInput] =
    useState<string>('FOOLAD15');
  const [forceReplaceDiscount, setForceReplaceDiscount] =
    useState<boolean>(false);
  const [lastDiscountComparison, setLastDiscountComparison] = useState<{
    candidateCode: string;
    candidateDiscountToman: number;
    previousCode: string | null;
    previousDiscountToman: number;
    winningCode: string;
    winningDiscountToman: number;
    explanationFa: string;
  } | null>(null);
  const [cartBusy, setCartBusy] = useState<boolean>(false);

  const activeCartSession =
    cartSessionList.find((c) => c.sessionKey === activeCartSessionKey) ||
    cartSessionList[0] ||
    null;

  const activeCartItems = useMemo(() => {
    if (!activeCartSession) return [];
    const items = snapshot.cartItems || [];
    return items.filter(
      (item) => item.cartSessionId === activeCartSession.id
    );
  }, [activeCartSession, snapshot.cartItems]);

  const activeCartTotalUnits = useMemo(() => {
    return activeCartItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [activeCartItems]);

  const activeCartBullMqJob = useMemo(() => {
    if (!activeCartSession) return null;
    const jobs = snapshot.bullmqReservationJobs || [];
    return (
      jobs.find(
        (j) =>
          j.cartSessionId === activeCartSession.id &&
          j.status === 'WAITING_DELAY'
      ) ||
      jobs.find((j) => j.cartSessionId === activeCartSession.id) ||
      null
    );
  }, [activeCartSession, snapshot.bullmqReservationJobs]);

  // همگام‌سازی هم‌زمان سبد خرید مهمان در مرورگر (localStorage) و دیتابیس ابری PostgreSQL
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && activeCartSession) {
        window.localStorage.setItem(
          'fg_guest_cart_mirror_v5',
          JSON.stringify({
            sessionKey: activeCartSession.sessionKey,
            status: activeCartSession.status,
            appliedDiscountCode: activeCartSession.appliedDiscountCode,
            payableToman: activeCartSession.payableToman,
            reservedUntil: activeCartSession.reservedUntil,
            itemsCount: activeCartTotalUnits,
            syncedAt: new Date().toISOString(),
          })
        );
      }
    } catch {
      // Ignore storage quota errors in sandboxed iframes
    }
  }, [activeCartSession, activeCartTotalUnits]);

  const handleCartAddOrUpdateItem = async (
    variantId: number,
    warehouseId: number,
    quantityDelta: number,
    customSessionKey?: string
  ) => {
    setCartBusy(true);
    try {
      const targetKey =
        customSessionKey ||
        activeCartSession?.sessionKey ||
        activeCartSessionKey;
      const res = await fetch('/api/bff/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'ADD_OR_UPDATE_ITEM',
          sessionKey: targetKey,
          variantId,
          warehouseId,
          quantityDelta,
          actorUid: currentUser?.uid || 'GUEST-BROWSER-SESSION',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در رزرو بی‌سروصدای سبد خرید.');
      }
      setSnapshot(json.snapshot);
      if (quantityDelta > 0) {
        setCartReservedCount((c) => c + quantityDelta);
      }
      setActionMessage({
        type: 'success',
        text: json.messageFa,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در به‌روزرسانی سبد خرید مهمان.',
      });
    } finally {
      setCartBusy(false);
    }
  };

  const handleSendCheckoutOtpForCart = async () => {
    setCartBusy(true);
    try {
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'REQUEST_OTP',
          phone: checkoutOtpPhone,
          smsProvider: 'KAVENEGAR',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ارسال کد تایید OTP.');
      }
      if (json.data) {
        setSnapshot(json.data);
      }
      const previewCode: string =
        json.otpResult?.otpRequest?.sandboxCodePreview || '';
      if (previewCode) {
        setCheckoutOtpCode(previewCode);
      }
      setActionMessage({
        type: 'success',
        text: previewCode
          ? `کد تایید OTP تسویه‌حساب ارسال و در کادر قرار گرفت (${previewCode}). اکنون دکمه «تایید OTP و ادغام خودکار سبد مهمان» را بزنید.`
          : 'کد تایید OTP تسویه‌حساب ارسال شد. اکنون دکمه «تایید OTP و ادغام خودکار سبد مهمان» را بزنید.',
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'خطا در ارسال پیامک OTP.',
      });
    } finally {
      setCartBusy(false);
    }
  };

  const handleMergeGuestCartWithOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setCartBusy(true);
    try {
      const targetKey =
        activeCartSession?.sessionKey || activeCartSessionKey;
      const res = await fetch('/api/bff/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'MERGE_WITH_OTP',
          sessionKey: targetKey,
          phone: checkoutOtpPhone,
          otpCode: checkoutOtpCode,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ادغام سبد خرید مهمان با OTP.');
      }
      setSnapshot(json.snapshot);
      setActionMessage({
        type: 'success',
        text: json.messageFa,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در تایید OTP و ادغام سبد مهمان.',
      });
    } finally {
      setCartBusy(false);
    }
  };

  const handleApplyDiscountWithMaxWins = async (codeToTest?: string) => {
    const candidate = codeToTest || discountCandidateInput;
    setCartBusy(true);
    try {
      const targetKey =
        activeCartSession?.sessionKey || activeCartSessionKey;
      const res = await fetch('/api/bff/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'APPLY_DISCOUNT',
          sessionKey: targetKey,
          discountCode: candidate,
          forceReplace: forceReplaceDiscount,
          actorUid: currentUser?.uid || 'GUEST-BROWSER-SESSION',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'کد تخفیف واجد شرایط سبد فعلی نیست.');
      }
      setSnapshot(json.snapshot);
      if (json.result) {
        setLastDiscountComparison({
          candidateCode: json.result.candidateCode,
          candidateDiscountToman: json.result.candidateDiscountToman,
          previousCode: json.result.previousCode,
          previousDiscountToman: json.result.previousDiscountToman,
          winningCode: json.result.winningCode,
          winningDiscountToman: json.result.winningDiscountToman,
          explanationFa: json.result.explanationFa,
        });
      }
      setActionMessage({
        type: 'success',
        text: json.messageFa,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در ارزیابی کد تخفیف شرطی.',
      });
    } finally {
      setCartBusy(false);
    }
  };

  const handleTriggerBullMq30MinExpiry = async (customSessionKey?: string) => {
    setCartBusy(true);
    try {
      const targetKey =
        customSessionKey ||
        activeCartSession?.sessionKey ||
        activeCartSessionKey;
      const res = await fetch('/api/bff/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'TRIGGER_BULLMQ_EXPIRY',
          sessionKey: targetKey,
          actorUid: currentUser?.uid || 'BULLMQ-WORKER-SIMULATOR',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(
          json.error || 'خطا در اجرای شبیه‌ساز انقضای ۳۰ دقیقه‌ای BullMQ.'
        );
      }
      setSnapshot(json.snapshot);
      setActionMessage({
        type: 'success',
        text: json.messageFa,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در آزادسازی قفل ۳۰ دقیقه‌ای BullMQ.',
      });
    } finally {
      setCartBusy(false);
    }
  };

  const handleRevalidateAbandonedCart = async (customSessionKey?: string) => {
    setCartBusy(true);
    try {
      const targetKey =
        customSessionKey ||
        activeCartSession?.sessionKey ||
        activeCartSessionKey;
      const res = await fetch('/api/bff/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'REVALIDATE_ABANDONED_CART',
          sessionKey: targetKey,
          actorUid: currentUser?.uid || 'RETURNING-CUSTOMER',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(
          json.error || 'خطا در استعلام مجدد موجودی سبد رهاشده.'
        );
      }
      setSnapshot(json.snapshot);
      setActiveCartSessionKey(targetKey);
      setActionMessage({
        type: 'success',
        text: json.messageFa,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در احیای رزرو سبد رهاشده.',
      });
    } finally {
      setCartBusy(false);
    }
  };

  // محصول انتخاب‌شده در بازرس فنی فصل ۳
  const inspectedProduct =
    snapshot.products.find((p) => p.id === inspectedProductId) ||
    snapshot.products[0];
  const inspectedProductVariants = snapshot.variants.filter(
    (v) => v.productId === inspectedProduct?.id
  );
  const activeInspectedVariantId =
    (inspectedProduct && selectedVariantByProduct[inspectedProduct.id]) ||
    inspectedProductVariants[0]?.id;
  const activeInspectedVariant =
    inspectedProductVariants.find((v) => v.id === activeInspectedVariantId) ||
    inspectedProductVariants[0];

  // لیست محصولات انتخاب‌شده برای جدول مقایسه کنار هم (Side-by-Side Comparison)
  const comparedProducts = snapshot.products.filter((p) =>
    compareProductIds.includes(p.id)
  );
  const allComparisonSpecKeys = useMemo(() => {
    const keySet = new Set<string>();
    for (const prod of comparedProducts) {
      Object.keys(prod.specsJson || {}).forEach((k) => keySet.add(k));
    }
    return Array.from(keySet);
  }, [comparedProducts]);

  return (
    <>
    <div className="min-h-screen flex flex-col bg-brand-canvas text-slate-900 print:hidden">
      {!embeddedInAdminShell && (
      <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 px-3 sm:px-6 lg:px-12 py-3 bg-white md:bg-white/95 md:backdrop-blur-sm border-b border-slate-200">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setActiveWorkspaceSection('overview')}
          className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          فولاد و قله
        </button>

        {/* Responsive, grouped navigation for every operational area */}
        <details className="relative order-3 w-full md:order-2 md:w-auto">
          <summary className="flex min-h-10 cursor-pointer list-none items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:border-brand-primary hover:text-brand-primary [&::-webkit-details-marker]:hidden">
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>{activeWorkspaceSection === 'overview' ? 'نمای کلی مدیریت' : (WORKSPACE_NAV_LINKS.find(([id]) => id === activeWorkspaceSection)?.[1] || 'رفتن به بخش')}</span>
            <span aria-hidden="true" className="text-xs">⌄</span>
          </summary>
          <nav aria-label="ناوبری پنل مدیریت" className="absolute right-0 top-[calc(100%+0.5rem)] z-50 grid max-h-[min(70vh,36rem)] w-[min(94vw,48rem)] grid-cols-1 gap-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:grid-cols-2">
            <button
              type="button"
              aria-current={activeWorkspaceSection === 'overview' ? 'page' : undefined}
              onClick={() => {
                setActiveWorkspaceSection('overview');
                document.querySelector('main[data-workspace-main]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                document.querySelector('header details')?.removeAttribute('open');
              }}
              className={`rounded-lg px-3 py-2 text-right text-sm font-bold focus-visible:outline-2 focus-visible:outline-brand-primary ${activeWorkspaceSection === 'overview' ? 'bg-brand-primary-soft text-brand-primary' : 'text-slate-700 hover:bg-brand-primary-soft hover:text-brand-primary'}`}
            >
              نمای کلی داشبورد
            </button>
            {WORKSPACE_NAV_GROUPS.map((group) => (
              <section key={group.title} className="space-y-2">
                <h2 className="border-b border-slate-100 pb-2 text-xs font-extrabold text-slate-500">{group.title}</h2>
                <div className="grid grid-cols-1 gap-1">
                  {group.links.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-current={activeWorkspaceSection === id ? 'page' : undefined}
                      onClick={() => {
                        setActiveWorkspaceSection(id);
                        document.querySelector('main[data-workspace-main]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        document.querySelector('header details')?.removeAttribute('open');
                      }}
                      className={`w-full rounded-lg px-3 py-2 text-right text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary ${activeWorkspaceSection === id ? 'bg-brand-primary-soft text-brand-primary' : 'text-slate-700 hover:bg-brand-primary-soft hover:text-brand-primary'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </nav>
        </details>

        {/* Zone 3: 1 primary action */}
        <div className="order-2 ml-auto flex shrink-0 items-center md:order-3">
          {currentUser ? (
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج ({currentUser.email?.split('@')[0]})</span>
            </button>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-brand-on-primary bg-brand-primary rounded-lg hover:bg-brand-primary-hover transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>ورود / ثبت‌نام</span>
            </Link>
          )}
        </div>
      </header>
      )}

      {/* Action Notification Banner */}
      {actionMessage && (
        <div
          className={`px-6 lg:px-12 py-3 text-xs font-medium border-b flex items-center justify-between gap-4 ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-red-50 text-red-900 border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button
            onClick={() => setActionMessage(null)}
            className="text-xs underline whitespace-nowrap shrink-0"
          >
            بستن پیام
          </button>
        </div>
      )}

      <main data-workspace-main onClick={(event) => { const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]'); if (!anchor) return; const id = anchor.getAttribute('href')?.slice(1); if (!id) return; const direct = WORKSPACE_NAV_LINKS.find(([sectionId]) => sectionId === id); if (!direct) return; event.preventDefault(); setActiveWorkspaceSection(id); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex-1 max-w-[1280px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6 min-w-0">
        {embeddedInAdminShell && activeWorkspaceSection !== 'overview' && activeNavSectionMeta && (
          <div className="flex flex-col gap-3 rounded-2xl border border-brand-border bg-brand-surface px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-brand-primary">
                {activeNavSectionMeta.group.title}
              </div>
              <h1 className="text-base sm:text-lg font-extrabold text-brand-ink truncate">
                {activeNavSectionMeta.item.title}
              </h1>
              <p className="text-xs text-brand-ink-muted">
                {activeNavSectionMeta.item.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveWorkspaceSection('overview')}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-brand-border bg-brand-surface-subtle px-3.5 py-2 text-xs font-bold text-brand-ink hover:bg-brand-surface-hover cursor-pointer whitespace-nowrap"
            >
              <span>بازگشت به پیشخوان</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeWorkspaceSection === 'overview' ? (
          <section aria-labelledby="workspace-title" className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl space-y-1.5">
                  <p className="text-xs font-bold text-brand-primary">پیشخوان مدیریت فروشگاه</p>
                  <h1 id="workspace-title" className="text-xl sm:text-2xl font-extrabold text-slate-900">همه بخش‌های مدیریتی در یک نگاه</h1>
                  <p className="text-xs sm:text-sm leading-6 text-slate-600">هر بخش را انتخاب کنید یا از منوی کناری (در موبایل دکمه «منو» بالا) مستقیم به صفحه دلخواه بروید.</p>
                </div>
                <div className="grid w-full grid-cols-2 sm:grid-cols-4 gap-2.5 lg:w-auto lg:min-w-[26rem]">
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-center"><p className="text-lg font-extrabold tabular-nums text-slate-900">{snapshot.products.length}</p><p className="text-[11px] text-slate-500">محصول</p></div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-center"><p className="text-lg font-extrabold tabular-nums text-slate-900">{snapshot.orders.length}</p><p className="text-[11px] text-slate-500">سفارش</p></div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-center"><p className="text-lg font-extrabold tabular-nums text-slate-900">{snapshot.categories.length}</p><p className="text-[11px] text-slate-500">دسته</p></div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-center"><p className="text-lg font-extrabold tabular-nums text-slate-900">{snapshot.warehouses.length}</p><p className="text-[11px] text-slate-500">انبار</p></div>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              {ADMIN_NAV_GROUPS.filter((g) => g.id !== 'dashboard' && !g.isTechnical).map((group) => (
                <div key={group.id} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <h2 className="text-sm font-extrabold text-slate-800">{group.title}</h2>
                    <span className="text-[11px] font-medium text-slate-500 tabular-nums">{group.items.length} بخش</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {group.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveWorkspaceSection(item.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="group rounded-2xl border border-slate-200 bg-white p-4 text-right shadow-xs transition hover:-translate-y-0.5 hover:border-brand-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-primary cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <span className="block text-sm font-extrabold text-slate-900 group-hover:text-brand-primary transition-colors">{item.title}</span>
                            <span className="block text-xs leading-5 text-slate-600">{item.description}</span>
                          </div>
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-primary-soft text-brand-primary" aria-hidden="true">
                            <ArrowLeft className="h-4 w-4" />
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* SECTION 1: Storefront Foundation, Split Hero & Chapter 3 Matrix Catalog */}
        {activeWorkspaceSection === 'storefront' && (
        <section id="storefront" className="space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Hero Text Column */}
            <div className="lg:col-span-7 flex flex-col justify-between p-8 lg:p-10 bg-slate-900 text-white rounded-2xl">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span>فصل ۱ تا ۸ تکمیل‌شده</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-mono" suppressHydrationWarning>
                    تقویم شمسی: {formatJalaliDate(new Date())}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>پنل مدیریت فارسی + چاپ دسته‌ای A5/A4 + گزارش Excel/PDF</span>
                </div>

                <h1
                  className="text-3xl lg:text-4xl font-bold leading-tight tracking-tight text-white"
                  style={{ textWrap: 'balance' }}
                >
                  مرجع تخصصی ابزارآلات صنعتی ساختمانی و تجهیزات اکسپدیشن کمپینگ
                </h1>

                <p className="text-sm lg:text-base text-slate-300 leading-relaxed max-w-2xl">
                  مجهز به پنل ادمین فارسی با تقویم شمسی تعاملی، کارگاه چاپ
                  دسته‌ای لیبل آدرس A5 و فاکتور فروش A4 با فونت قابل تغییر و
                  ذخیره‌سازی در دیتابیس، مدیریت گروهی بسته‌های روزانه، هشدار
                  کالاهای کم‌موجود و خروجی واقعی Excel و PDF.
                </p>
              </div>

              <div className="pt-8 mt-8 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <a
                    href="#chapter-8-hub"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>ورود به پنل ادمین فصل ۸ (تقویم شمسی / چاپ A5 و A4 / اکسل)</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="#chapter-7-hub"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-200 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>فصل ۷ (مرجوعی RMA و کیف پول)</span>
                  </a>
                </div>

                <div className="text-xs text-slate-300 tabular-nums">
                  <span>سبد فعال ({activeCartSession?.sessionKey || 'مهمان'}): </span>
                  <strong className="text-white font-mono">
                    {formatToman(activeCartTotalUnits)}
                  </strong>
                  <span> واحد (قفل ۳۰ دقیقه‌ای)</span>
                </div>
              </div>
            </div>

            {/* Hero Media Column */}
            <div className="lg:col-span-5 relative min-h-[320px] lg:min-h-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200">
              <Image
                src={getCatalogImageUrl('hero')}
                alt="ابزارآلات ساختمانی صنعتی و تجهیزات حرفه‌ای کمپینگ"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 42vw"
                referrerPolicy="no-referrer"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent flex flex-col justify-end p-6 text-white">
                <div className="text-xs text-slate-300">
                  <span>تنوع ترکیبی رنگ / سایز / گارانتی</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>کالاهای صنعتی استعلامی (تماس بگیرید)</span>
                </div>
                <p className="text-sm font-semibold mt-1">
                  پشتیبانی هم‌زمان از فروش تکی (B2C)، قیمت همکاری (B2B) و پیش‌فاکتور پروژه‌ای
                </p>
              </div>
            </div>
          </div>

          {/* Full-Width 4-Column KPI Strip Below Hero */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-xs text-slate-500">
                تنوع‌های ماتریسی فعال (رنگ / مدل / گارانتی)
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatToman(snapshot.products.length)} کالا ·{' '}
                {formatToman(snapshot.variants.length)} تنوع SKU
              </div>
              <div className="mt-1 text-xs text-slate-500">
                همراه با ویدیوی آنباکسینگ و کاتالوگ PDF
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-xs text-slate-500">
                موجودی قابل فروش (Sellable = OnHand - Reserved)
              </div>
              <div className="mt-2 text-2xl font-bold text-blue-600 font-mono tabular-nums">
                {formatToman(totalSellable)} واحد
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                فیزیکی کل: {formatToman(totalOnHand)} · رزرو بی‌سروصدا:{' '}
                {formatToman(totalReserved)}
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-xs text-slate-500">
                سبد خرید فعال و کدهای تخفیف شرطی (فصل ۵)
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatToman(activeCartTotalUnits)} واحد در سبد
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                کدهای تخفیف فعال: {formatToman(discountCodeList.length)} · صف BullMQ:{' '}
                {formatToman(
                  bullmqJobList.filter((j) => j.status === 'WAITING_DELAY').length
                )}{' '}
                Job
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-xs text-slate-500">
                پیشرفت نقشه راه ۱۸ فصلی
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                فصل ۵ / ۱۸
              </div>
              <div className="mt-1 text-xs text-emerald-700 font-medium">
                سبد مهمان، ادغام OTP و صف ۳۰ دقیقه‌ای BullMQ مستقر شد
              </div>
            </div>
          </div>

          {/* Chapter 3 Smart Persian Search & Dynamic Facet Filter Bar */}
          <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center p-1 bg-white border border-slate-200 rounded-lg">
                  <button
                    onClick={() => {
                      setSelectedCategory('ALL');
                      setActiveSpecFilter(null);
                    }}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === 'ALL'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    همه دسته‌ها ({formatToman(snapshot.products.length)})
                  </button>
                  <button
                    onClick={() => {
                      setSelectedCategory('CONSTRUCTION_TOOLS');
                      setActiveSpecFilter(null);
                    }}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === 'CONSTRUCTION_TOOLS'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ابزارآلات ساختمانی
                  </button>
                  <button
                    onClick={() => {
                      setSelectedCategory('CAMPING_GEAR');
                      setActiveSpecFilter(null);
                    }}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === 'CAMPING_GEAR'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    تجهیزات کمپینگ
                  </button>
                </div>

                {/* Retail vs B2B Pricing Toggle */}
                <div className="inline-flex items-center p-1 bg-white border border-slate-200 rounded-lg">
                  <button
                    onClick={() => setPriceMode('RETAIL')}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      priceMode === 'RETAIL'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    قیمت تک‌فروشی
                  </button>
                  <button
                    onClick={() => setPriceMode('B2B')}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      priceMode === 'B2B'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    قیمت همکاری (B2B)
                  </button>
                </div>
              </div>

              {/* Smart Persian Search Input with Typo Tolerance */}
              <div className="relative w-full lg:w-96">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجوی هوشمند (تست غلط املایی: دریل شارزی، چادر کوهنردی)..."
                  className="w-full pr-10 pl-16 py-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-500 hover:text-slate-900"
                  >
                    پاک کردن
                  </button>
                )}
              </div>
            </div>

            {/* One-Click Typo Tolerance Test Buttons & Did You Mean Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500 inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>تست سریع تصحیح غلط املایی و حروف عربی/فارسی:</span>
                </span>
                {[
                  { label: '«دریل شارزی» (غلط املایی)', q: 'دریل شارزی' },
                  { label: '«چادر کوهنردی» (غلط املایی)', q: 'چادر کوهنردی' },
                  { label: '«تراز لبزری» (غلط املایی)', q: 'تراز لبزری' },
                  { label: '«كوهنوردي» (ی و ک عربی)', q: 'كوهنوردي' },
                ].map((sample) => (
                  <button
                    key={sample.q}
                    type="button"
                    onClick={() => setSearchQuery(sample.q)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                      searchQuery === sample.q
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                    }`}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              {smartSearchOutput.hasTypoCorrection && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-amber-50 border border-amber-300 text-amber-900 text-xs">
                  <span>آیا منظور شما</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSearchQuery(smartSearchOutput.correctedQuery)
                    }
                    className="font-bold underline text-blue-700"
                  >
                    «{smartSearchOutput.correctedQuery}»
                  </button>
                  <span>بود؟ (نتایج تصحیح‌شده نمایش داده شد)</span>
                </div>
              )}
            </div>

            {/* Dynamic Category Attribute Facets */}
            {dynamicFacets.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 text-xs">
                <span className="text-slate-500 inline-flex items-center gap-1">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                  <span>فیلتر پویا بر اساس مشخصات فنی دسته:</span>
                </span>
                {dynamicFacets.slice(0, 4).map((facet) =>
                  facet.values.map((val) => {
                    const isSelected =
                      activeSpecFilter?.specKey === facet.specKey &&
                      activeSpecFilter?.value === val;
                    return (
                      <button
                        key={`${facet.specKey}-${val}`}
                        type="button"
                        onClick={() =>
                          setActiveSpecFilter(
                            isSelected
                              ? null
                              : { specKey: facet.specKey, value: val }
                          )
                        }
                        className={`px-2.5 py-1 rounded border text-[11px] transition-colors ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {facet.specKey}: {val}
                      </button>
                    );
                  })
                )}
                {activeSpecFilter && (
                  <button
                    type="button"
                    onClick={() => setActiveSpecFilter(null)}
                    className="text-[11px] text-red-600 underline mr-1"
                  >
                    حذف فیلتر فنی
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Product Cards Grid with Matrix Variant Selector, Comparison Toggle & Price Inquiry Button */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => {
              const productVariants = snapshot.variants.filter(
                (v) => v.productId === product.id
              );
              const selectedVarId =
                selectedVariantByProduct[product.id] || productVariants[0]?.id;
              const variant =
                productVariants.find((v) => v.id === selectedVarId) ||
                productVariants[0];

              const stock = snapshot.stocks.find(
                (s) => s.variantId === variant?.id
              );
              const warehouse = snapshot.warehouses.find(
                (w) => w.id === stock?.warehouseId
              );
              const sellable = stock ? stock.onHand - stock.reserved : 0;
              const isOutOfStock = sellable <= 0;
              const imgSrc =
                PRODUCT_IMAGE_MAP[product.imageKey] || getCatalogImageUrl('drill');
              const activePrice =
                priceMode === 'B2B'
                  ? variant?.b2bPriceToman
                  : variant?.priceToman;
              const isCompared = compareProductIds.includes(product.id);

              return (
                <article
                  key={product.id}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all duration-150"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-100">
                      <Image
                        src={imgSrc}
                        alt={product.titleFa}
                        fill
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 320px"
                        referrerPolicy="no-referrer"
                        className="object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                      <div className="absolute top-3 right-3 left-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleCompareProduct(product.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold backdrop-blur transition-colors ${
                            isCompared
                              ? 'bg-blue-600 text-white'
                              : 'bg-white/90 text-slate-800 hover:bg-white'
                          }`}
                        >
                          {isCompared ? '✓ در لیست مقایسه فنی' : '+ مقایسه فنی'}
                        </button>

                        {product.isInquireOnly && (
                          <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-500 text-slate-950">
                            فروش استعلامی / پروژه‌ای
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-slate-500">
                        <div>
                          <span>{product.brandFa}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">
                            {variant?.sku || product.skuBase}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">
                          {productVariants.length} تنوع ماتریسی
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-900 leading-snug min-h-[2.5rem]">
                        {product.titleFa}
                      </h3>

                      {/* Matrix Variant Selector directly on Card */}
                      {productVariants.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-slate-100">
                          <label className="block text-[11px] font-semibold text-slate-700">
                            انتخاب تنوع ماتریسی (رنگ + سایز/مدل + گارانتی):
                          </label>
                          <select
                            value={variant?.id || ''}
                            onChange={(e) =>
                              setSelectedVariantByProduct((prev) => ({
                                ...prev,
                                [product.id]: Number(e.target.value),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 text-slate-800"
                          >
                            {productVariants.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.colorFa} — {v.sizeOrModelFa} ({v.warrantyFa})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Key Technical Specs Preview */}
                      <div className="text-xs text-slate-600 space-y-1 pt-1">
                        {Object.entries(product.specsJson || {})
                          .slice(0, 2)
                          .map(([k, val]) => (
                            <div
                              key={k}
                              className="flex items-center justify-between text-[11px]"
                            >
                              <span className="text-slate-500">{k}:</span>
                              <span className="font-medium text-slate-800 truncate max-w-[180px]">
                                {val}
                              </span>
                            </div>
                          ))}
                      </div>

                      {/* Quick Action Links: Inspect Zoom/Specs + Video/PDF */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                        <a
                          href="#chapter-3-hub"
                          onClick={() => {
                            setInspectedProductId(product.id);
                            setActiveCh3Tab('MATRIX_INSPECTOR');
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>جدول مشخصات، زوم و ویدیو/PDF</span>
                        </a>
                        <span className="text-slate-500">
                          وزن: {formatToman(product.weightGrams)} گرم
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 pt-3 border-t border-slate-100 bg-slate-50/50 space-y-3">
                    {product.isInquireOnly ? (
                      <>
                        <div className="flex items-baseline justify-between">
                          <span className="text-xs text-slate-500">
                            وضعیت قیمت‌گذاری:
                          </span>
                          <div className="text-sm font-bold text-amber-800">
                            استعلام قیمت روز (ارزی / پروژه‌ای)
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>
                            ارز مبنا: {product.baseCurrencyPrice}{' '}
                            {product.currencyCode}
                          </span>
                          <span>تحویل با شماره سریال و برگ گمرکی</span>
                        </div>

                        <a
                          href="#chapter-3-hub"
                          onClick={() => {
                            setInquiryProductId(product.id);
                            setActiveCh3Tab('PRICE_INQUIRY');
                          }}
                          className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          <span>ثبت استعلام قیمت و پیش‌فاکتور (تماس بگیرید)</span>
                        </a>
                      </>
                    ) : (
                      <>
                        <div className="flex items-baseline justify-between">
                          <span className="text-xs text-slate-500">
                            {priceMode === 'B2B'
                              ? 'قیمت همکار:'
                              : 'قیمت مصرف‌کننده:'}
                          </span>
                          <div className="text-base font-bold text-slate-900 font-mono tabular-nums">
                            {formatToman(activePrice)}{' '}
                            <span className="text-xs font-normal text-slate-600">
                              تومان
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500 truncate max-w-[150px]">
                            {warehouse?.cityFa || 'تهران'} ({warehouse?.code})
                          </span>
                          {isOutOfStock ? (
                            <span className="font-semibold text-red-600">
                              ناموجود
                            </span>
                          ) : (
                            <span className="font-medium text-emerald-700 tabular-nums">
                              موجود قابل فروش: {formatToman(sellable)} عدد
                            </span>
                          )}
                        </div>

                        <button
                          onClick={() =>
                            stock && triggerDbAction('RESERVE_ONE', stock.id)
                          }
                          disabled={isOutOfStock || loadingDb || !stock}
                          className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                            isOutOfStock
                              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                              : 'bg-slate-900 text-white hover:bg-blue-600'
                          }`}
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>
                            {isOutOfStock
                              ? 'اتمام موجودی قابل فروش'
                              : 'رزرو بی‌سروصدا در سبد (۳۰ دقیقه)'}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
        )}

        {/* CHAPTER 18 HUB: Multi-Vendor Marketplace, Category Commissions, Vendor Ledger Payouts, Affiliate Program & Mobile Readiness */}
        {activeWorkspaceSection === 'ecosystem-hub' && (
          <div id="ecosystem-hub" className="scroll-mt-24">
            <ChapterEighteenEcosystemHub initialData={initialEcosystem} />
          </div>
        )}

        {/* CHAPTER 17 HUB: Tax, Official Legal/Natural Invoices, Moadian 22-Char TaxID & Post/Tipax/Postex Batch A5 Labels */}
        {activeWorkspaceSection === 'tax-shipping-hub' && (
          <div id="tax-shipping-hub" className="scroll-mt-24">
            <ChapterSeventeenTaxShippingHub initialData={initialTaxShipping} />
          </div>
        )}

        {/* CHAPTER 16 HUB: Competitor Price Monitoring (Torob, Emalls, Approved Custom Sites), CSV Feed & Floor-Locked Repricing */}
        {activeWorkspaceSection === 'competitor-repricing-hub' && (
          <div id="competitor-repricing-hub" className="scroll-mt-24">
            <ChapterSixteenRepricingHub initialData={initialCompetitorRepricing} />
          </div>
        )}

        {/* CHAPTER 15 HUB: RFM Segmentation, Loyalty Club, SMS Automation (2h Cart/Birthday/Churn), Back-in-Stock, Complements, Lazy Mini-CRM & Campaign Builder */}
        {activeWorkspaceSection === 'crm-marketing-hub' && (
          <div id="crm-marketing-hub" className="scroll-mt-24">
            <ChapterFifteenCrmMarketingHub initialData={initialCrmMarketing} />
          </div>
        )}

        {/* CHAPTER 14 HUB: B2B Wholesale Partners, Tiered Pricing, Proforma Invoices, Dynamic Bundles (Atomic Deduction) & BNPL / Credit Line */}
        {activeWorkspaceSection === 'b2b-bnpl-hub' && (
          <div id="b2b-bnpl-hub" className="scroll-mt-24">
            <ChapterFourteenB2bBundleBnplHub initialData={initialB2bBnpl} />
          </div>
        )}

        {/* CHAPTER 13 HUB: Two-Way Digikala & Basalam Marketplace Sync, Channel Pricing, Safety Buffer Stock & Settlement Reconciliation */}
        {activeWorkspaceSection === 'marketplace-hub' && (
          <div id="marketplace-hub" className="scroll-mt-24">
            <ChapterThirteenMarketplaceHub
              initialMarketplace={initialMarketplace}
            />
          </div>
        )}

        {/* CHAPTER 12 HUB: Full Internal Accounting, Optional Dual-Mode USD Pricing, Hybrid COGS, 3-Tier Overhead & RTL Excel Exports */}
        {activeWorkspaceSection === 'accounting-hub' && (
          <div id="accounting-hub" className="scroll-mt-24">
            <ChapterTwelveAccountingHub initialAccounting={initialAccounting} />
          </div>
        )}

        {/* CHAPTER 11 HUB: Currency Pricing Engine, Telegram Excel/CSV Bot, Human-in-the-Loop Drafts & Floor-Margin Lock */}
        {activeWorkspaceSection === 'currency-pricing-hub' && (
          <div id="currency-pricing-hub" className="scroll-mt-24">
            <ChapterElevenPricingHub
              initialPricing={initialPricing}
              staffOptions={chapterElevenStaffOptions}
              sampleSkus={chapterElevenSampleSkus}
              onActionMessage={setActionMessage}
              onCatalogPricesPublished={handleReloadFoundationSnapshot}
            />
          </div>
        )}

        {/* CHAPTER 10 HUB: Atomic Concurrency Test, AES-256-GCM Encrypted Backups, Enamad/Samandehi Trust Seals & SSR Legal Pages */}
        {activeWorkspaceSection === 'launch-ops' && (
          <div id="launch-ops" className="scroll-mt-24">
            <ChapterTenLaunchOpsHub
              variantOptions={chapterTenVariantOptions}
              initialLaunchOps={launchOps}
              onLaunchOpsChange={setLaunchOps}
              onActionMessage={setActionMessage}
            />
          </div>
        )}

        {/* CHAPTER 9 HUB: Mobile-First Storefront, Multi-Criteria Reviews & Q&A, SEO Blog, JSON-LD & Torob/Emalls Feeds */}
        {activeWorkspaceSection === 'chapter-9-hub' && (
          <div id="storefront-seo-hub" className="scroll-mt-24">
            <ChapterNineStorefrontSeoHub
              snapshot={snapshot}
              onSnapshotUpdate={setSnapshot}
              onActionMessage={setActionMessage}
            />
          </div>
        )}

        {/* CHAPTER 8 HUB: Persian Admin Panel, Jalali Range Calendar, Batch A5/A4 Print Designer & Excel/PDF Reports */}
        {activeWorkspaceSection === 'chapter-8-hub' && (
          <div data-workspace-section="chapter-8-hub" className="scroll-mt-24">
            <ChapterEightAdminPanelHub
              snapshot={snapshot}
              onSnapshotUpdate={setSnapshot}
              onActionMessage={setActionMessage}
              onTriggerPrintJob={handleTriggerPrintJob}
            />
          </div>
        )}

        {/* CHAPTER 7 HUB: 5-Stage RMA Workflow, Internal Wallet Ledger & Just-in-Time api.ir KYC */}
        {activeWorkspaceSection === 'chapter-7-hub' && (
          <div data-workspace-section="chapter-7-hub" className="scroll-mt-24">
            <ChapterSevenRmaWalletHub
              snapshot={snapshot}
              onSnapshotUpdate={setSnapshot}
              onActionMessage={setActionMessage}
            />
          </div>
        )}

        {/* CHAPTER 6 HUB: Smart Shipping Calculator (Post/Tipax + Margin%), Mashhad City Courier, Shaparak Payment Adapter & 3-Stage SMS */}
        {activeWorkspaceSection === 'chapter-6-hub' && (
          <div data-workspace-section="chapter-6-hub" className="scroll-mt-24">
            <ChapterSixLogisticsPaymentHub
              snapshot={snapshot}
              onSnapshotUpdate={setSnapshot}
              onActionMessage={setActionMessage}
            />
          </div>
        )}

        {/* CHAPTER 5 HUB: Guest Cart, 30-Minute Silent Reservation Lock, OTP Cart Merge, Conditional Discount Engine & BullMQ Delayed Queue */}
        {activeWorkspaceSection === 'chapter-5-hub' && (
          <div data-workspace-section="chapter-5-hub" className="scroll-mt-24">
            <ChapterFiveCartHub
              snapshot={snapshot}
              onSnapshotUpdate={setSnapshot}
              onActionMessage={setActionMessage}
            />
          </div>
        )}

        {/* SECTION 2 (NEW): CHAPTER 4 MULTI-WAREHOUSE, BARCODE SERIAL & WARRANTY CARD OPERATIONS CENTER */}
        {activeWorkspaceSection === 'chapter-4-hub' && (
        <section
          id="chapter-4-hub"
          className="space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>ماژول‌های اجرایی فصل ۴</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">
                  /api/bff/warehouse · hooks/use-barcode-scanner.ts
                </span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۱. مرکز عملیات انبارداری فصل ۴: بارکدخوان سریال، کارت گارانتی، حواله ۲ مرحله‌ای و انبارگردانی
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                در این بخش می‌توانید اسکن ۲ مرحله‌ای شماره سریال (ورود به انبار و
                اتصال خودکار به کارت گارانتی فاکتور)، حواله انتقال بین‌انباری ۲
                مرحله‌ای با کنترل دسترسی RBAC انبار مجاز و ثبت کسری/اضافی
                انبارگردانی همراه با رادار هشدار نقطه سفارش مجدد را به‌صورت زنده
                آزمایش کنید.
              </p>
            </div>

            {/* Segmented Tab Controls for Chapter 4 Modules */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                onClick={() => setActiveCh4Tab('BARCODE_SERIALS')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh4Tab === 'BARCODE_SERIALS'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Barcode className="w-3.5 h-3.5" />
                <span>
                  ۱. بارکدخوان سریال و کارت گارانتی ({formatToman(serialList.length)})
                </span>
              </button>
              <button
                onClick={() => setActiveCh4Tab('WAREHOUSE_TRANSFERS')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh4Tab === 'WAREHOUSE_TRANSFERS'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>
                  ۲. حواله انتقال بین‌انباری ۲ مرحله‌ای ({formatToman(transferList.length)})
                </span>
              </button>
              <button
                onClick={() => setActiveCh4Tab('STOCKTAKING_REORDER')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh4Tab === 'STOCKTAKING_REORDER'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>
                  ۳. انبارگردانی و هشدار نقطه سفارش ({formatToman(lowStockAlerts.length)}{' '}
                  هشدار)
                </span>
              </button>
            </div>
          </div>

          {/* Active RBAC Operator Selector & Hardware Barcode Scanner Status Bar */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-slate-900">
                اپراتور اقدام‌کننده در انبار (اعمال گارد RBAC انبارهای مجاز):
              </span>
              <select
                value={ch4OperatorUserId}
                onChange={(e) => setCh4OperatorUserId(Number(e.target.value))}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-medium text-slate-900 focus:outline-none focus:border-blue-600"
              >
                {staffList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullNameFa || u.email} — [انبارهای مجاز:{' '}
                    {(u.allowedWarehouseIds || []).length > 0
                      ? u.allowedWarehouseIds.map((id) => `#${id}`).join('، ')
                      : 'هیچ‌کدام'}
                    ]
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-emerald-800 font-semibold">
                <Barcode className="w-4 h-4 text-emerald-600" />
                <span>
                  {isListeningHardware
                    ? 'شنود بارکدخوان سخت‌افزاری USB/Bluetooth فعال (<38ms)'
                    : 'بارکدخوان غیرفعال'}
                </span>
              </span>
              {lastScanEvent && (
                <span
                  className="px-2.5 py-1 rounded bg-white border border-slate-200 font-mono text-[11px] text-slate-800"
                  dir="ltr"
                >
                  Last Scan: {lastScanEvent.code} ({lastScanEvent.source} ·{' '}
                  {lastScanEvent.interKeyAvgMs}ms)
                </span>
              )}
            </div>
          </div>

          {/* CHAPTER 4 TAB 1: Two-Stage Barcode Serial Tracking & Automatic Warranty Card Binding */}
          {activeCh4Tab === 'BARCODE_SERIALS' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left/Right Column: Stage 1 (Inbound Scan) & Stage 2 (Packing & Warranty Binding) */}
              <div className="lg:col-span-5 space-y-6">
                {/* Stage 1 Card: Inbound Serial Scan */}
                <div className="p-6 rounded-xl border border-slate-200 bg-white space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        مرحله ۱: اسکن بارکد سریال هنگام ورود کالا به انبار (IN_STOCK)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        ثبت سریال یکتا در انبار هدف و افزایش خودکار موجودی فیزیکی
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setScannerMode('INBOUND');
                        const randomSerial = `SN-VM20V-1404-${Math.floor(
                          1000 + Math.random() * 8900
                        )}`;
                        setInboundSerialInput(randomSerial);
                        triggerSimulatedBurstScan(randomSerial);
                      }}
                      disabled={warehouseBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Barcode className="w-3.5 h-3.5" />
                      <span>شبیه‌ساز اسکن لیزری ورود</span>
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          تنوع کالا (SKU)
                        </label>
                        <select
                          value={inboundVariantId}
                          onChange={(e) =>
                            setInboundVariantId(Number(e.target.value))
                          }
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                        >
                          {snapshot.variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.sku} ({v.colorFa})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          انبار مقصد ورود کالا
                        </label>
                        <select
                          value={inboundWarehouseId}
                          onChange={(e) =>
                            setInboundWarehouseId(Number(e.target.value))
                          }
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                        >
                          {snapshot.warehouses.map((w) => (
                            <option key={w.id} value={w.id}>
                              انبار #{w.id}: {w.code}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          کد سریال بارکد (Serial / IMEI)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={inboundSerialInput}
                          onFocus={() => setScannerMode('INBOUND')}
                          onChange={(e) =>
                            setInboundSerialInput(e.target.value)
                          }
                          className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          شماره بچ / پارت ورود
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={inboundBatchNo}
                          onChange={(e) => setInboundBatchNo(e.target.value)}
                          className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={warehouseBusy}
                      onClick={() =>
                        executeInboundSerialScan(inboundSerialInput)
                      }
                      className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 transition-colors"
                    >
                      ثبت اسکن ورود سریال به انبار و افزایش موجودی فیزیکی
                    </button>
                  </div>
                </div>

                {/* Stage 2 Card: Packing Scan & Automatic Warranty Card Binding */}
                <div className="p-6 rounded-xl border border-slate-200 bg-slate-50 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>
                          مرحله ۲: اسکن بسته‌بندی سفارش و صدور کارت گارانتی (SOLD_BOUND)
                        </span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        اتصال سریال موجود در انبار به فاکتور مشتری و صدور کد کارت گارانتی
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setScannerMode('PACKING');
                        const availableInStockSerial =
                          serialList.find((s) => s.status === 'IN_STOCK')
                            ?.serialCode || packingSerialInput;
                        setPackingSerialInput(availableInStockSerial);
                        triggerSimulatedBurstScan(availableInStockSerial);
                      }}
                      disabled={warehouseBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Barcode className="w-3.5 h-3.5" />
                      <span>شبیه‌ساز اسکن میز بسته‌بندی</span>
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        شماره سریال آماده بسته‌بندی (با وضعیت IN_STOCK)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={packingSerialInput}
                        onFocus={() => setScannerMode('PACKING')}
                        onChange={(e) => setPackingSerialInput(e.target.value)}
                        className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          شماره سفارش / فاکتور مشتری
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={packingOrderNumber}
                          onChange={(e) =>
                            setPackingOrderNumber(e.target.value)
                          }
                          className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          مدت اعتبار کارت گارانتی (ماه)
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          value={packingWarrantyMonths}
                          onChange={(e) =>
                            setPackingWarrantyMonths(Number(e.target.value))
                          }
                          className="w-full px-3 py-2 font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={warehouseBusy}
                      onClick={() =>
                        executePackingWarrantyScan(packingSerialInput)
                      }
                      className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      اتصال سریال به فاکتور و صدور خودکار کارت گارانتی دیجیتال
                    </button>
                  </div>
                </div>
              </div>

              {/* Right/Left Column: Live Serial Numbers & Warranty Card Registry Table */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      دفتر ثبت شماره سریال‌ها و کارت‌های گارانتی صادرشده (
                      <span className="font-mono">serial_numbers</span>)
                    </h4>
                    <p className="text-xs text-slate-500">
                      کلیک روی هر سریال آزاد (`IN_STOCK`) آن را در فرم میز
                      بسته‌بندی قرار می‌دهد.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3 px-4">شماره سریال و بچ ورود</th>
                        <th className="py-3 px-4">کالا / انبار فعلی</th>
                        <th className="py-3 px-4">وضعیت چرخه سریال</th>
                        <th className="py-3 px-4">
                          فاکتور و کارت گارانتی متصل‌شده
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {serialList.map((sr) => {
                        const variant = snapshot.variants.find(
                          (v) => v.id === sr.variantId
                        );
                        const wh = snapshot.warehouses.find(
                          (w) => w.id === sr.warehouseId
                        );
                        return (
                          <tr
                            key={sr.id}
                            onClick={() => {
                              if (sr.status === 'IN_STOCK') {
                                setPackingSerialInput(sr.serialCode);
                                setTransferSerialCode(sr.serialCode);
                              }
                            }}
                            className="hover:bg-slate-50/80 cursor-pointer"
                          >
                            <td className="py-3.5 px-4">
                              <div
                                className="font-mono font-bold text-slate-900"
                                dir="ltr"
                              >
                                {sr.serialCode}
                              </div>
                              <div
                                className="font-mono text-[11px] text-slate-500 mt-0.5"
                                dir="ltr"
                              >
                                {sr.batchNumber}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-mono font-semibold text-slate-800">
                                {variant?.sku}
                              </div>
                              <div className="text-slate-500 mt-0.5">
                                انبار #{sr.warehouseId} ({wh?.code})
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`font-semibold ${
                                  sr.status === 'SOLD_BOUND'
                                    ? 'text-blue-700'
                                    : sr.status === 'IN_TRANSIT'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {sr.status === 'SOLD_BOUND'
                                  ? 'فروخته‌شده و دارای گارانتی'
                                  : sr.status === 'IN_TRANSIT'
                                  ? 'در ترانزیت بین‌انباری'
                                  : 'موجود در انبار (آماده بسته‌بندی)'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums">
                              {sr.boundOrderNumber ? (
                                <div>
                                  <div className="font-bold text-slate-900">
                                    فاکتور: {sr.boundOrderNumber}
                                  </div>
                                  <div className="text-emerald-700 font-semibold">
                                    گارانتی: {sr.warrantyCardCode}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    انقضا:{' '}
                                    {formatJalaliDate(sr.warrantyExpiresAt)}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-400">
                                  هنوز به فاکتوری متصل نشده
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CHAPTER 4 TAB 2: Two-Stage Inter-Warehouse Transfer & Split-Shipment Consolidation */}
          {activeCh4Tab === 'WAREHOUSE_TRANSFERS' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={handleInitiateTransfer}
                className="lg:col-span-5 p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-4"
              >
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <h3 className="text-base font-bold text-slate-900">
                    صدور حواله انتقال بین‌انباری ۲ مرحله‌ای (Split Shipment Consolidation)
                  </h3>
                  <p className="text-xs text-slate-500">
                    جابه‌جایی کالا بین انبارهای تهران جهت تجمیع سفارش چندانباری و
                    ارسال یک بسته واحد به مشتری
                  </p>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      تنوع کالای انتقالی (SKU)
                    </label>
                    <select
                      value={transferVariantId}
                      onChange={(e) =>
                        setTransferVariantId(Number(e.target.value))
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      {snapshot.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.sku} — {v.colorFa} ({v.sizeOrModelFa})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        انبار مبدا (کسر موجودی)
                      </label>
                      <select
                        value={transferSourceWhId}
                        onChange={(e) =>
                          setTransferSourceWhId(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                      >
                        {snapshot.warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            انبار #{w.id}: {w.code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        انبار مقصد (تجمیع بسته)
                      </label>
                      <select
                        value={transferTargetWhId}
                        onChange={(e) =>
                          setTransferTargetWhId(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                      >
                        {snapshot.warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            انبار #{w.id}: {w.code}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        تعداد انتقالی
                      </label>
                      <input
                        type="number"
                        min={1}
                        dir="ltr"
                        value={transferQty}
                        onChange={(e) => setTransferQty(Number(e.target.value))}
                        className="w-full px-3 py-2 font-mono tabular-nums border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        شماره سریال (اختیاری)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={transferSerialCode}
                        onChange={(e) => setTransferSerialCode(e.target.value)}
                        placeholder="مثلاً SN-VM20V-1404-8803"
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      علت انتقال / شماره سفارش چندانباری
                    </label>
                    <input
                      type="text"
                      value={transferReasonFa}
                      onChange={(e) => setTransferReasonFa(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={warehouseBusy}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 transition-colors"
                >
                  ثبت مرحله ۱: ارسال حواله از انبار مبدا (IN_TRANSIT)
                </button>
              </form>

              {/* Warehouse Transfers Table with Stage 2 Receive Confirmation Button */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      فهرست حواله‌های انتقال بین‌انباری (
                      <span className="font-mono">warehouse_transfers</span>)
                    </h4>
                    <p className="text-xs text-slate-500">
                      حواله‌های در وضعیت <span className="font-mono">IN_TRANSIT</span>{' '}
                      با تایید مدیر انبار مقصد تکمیل می‌شوند.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3 px-4">شماره حواله و کالا</th>
                        <th className="py-3 px-4">مسیر انتقال (مبدا ← مقصد)</th>
                        <th className="py-3 px-4">تعداد و سریال</th>
                        <th className="py-3 px-4">وضعیت و تایید مرحله ۲</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {transferList.map((trf) => {
                        const variant = snapshot.variants.find(
                          (v) => v.id === trf.variantId
                        );
                        const srcWh = snapshot.warehouses.find(
                          (w) => w.id === trf.sourceWarehouseId
                        );
                        const dstWh = snapshot.warehouses.find(
                          (w) => w.id === trf.targetWarehouseId
                        );
                        return (
                          <tr key={trf.id} className="hover:bg-slate-50/80">
                            <td className="py-3.5 px-4">
                              <div className="font-mono font-bold text-slate-900">
                                {trf.transferNumber}
                              </div>
                              <div className="font-mono text-slate-500 mt-0.5">
                                {variant?.sku}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-800">
                                از #{trf.sourceWarehouseId} ({srcWh?.code}) ← به #
                                {trf.targetWarehouseId} ({dstWh?.code})
                              </div>
                              <div className="text-slate-500 truncate max-w-xs mt-0.5">
                                {trf.reasonFa}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums">
                              <div className="font-bold text-slate-900">
                                {formatToman(trf.quantity)} واحد
                              </div>
                              {trf.serialCode && (
                                <div className="text-blue-700 text-[11px]" dir="ltr">
                                  {trf.serialCode}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              {trf.status === 'IN_TRANSIT' ? (
                                <button
                                  type="button"
                                  disabled={warehouseBusy}
                                  onClick={() => handleReceiveTransfer(trf.id)}
                                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors whitespace-nowrap"
                                >
                                  تایید دریافت در انبار #{trf.targetWarehouseId}
                                </button>
                              ) : (
                                <div>
                                  <span className="font-semibold text-emerald-700">
                                    دریافت و تجمیع شد ✓
                                  </span>
                                  <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                                    توسط: {trf.receivedByUid}
                                  </div>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CHAPTER 4 TAB 3: Stocktaking (Surplus / Deficit) & Per-Warehouse Reorder Point Radar */}
          {activeCh4Tab === 'STOCKTAKING_REORDER' && (
            <div className="space-y-6">
              {/* Reorder Point Alert Strip */}
              <div className="p-5 rounded-xl border border-amber-300 bg-amber-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      رادار هشدار نقطه سفارش مجدد به تفکیک انبار (Sellable ≤
                      Reorder Point) — {formatToman(lowStockAlerts.length)} ردیف نیازمند
                      تامین یا حواله
                    </span>
                  </div>
                </div>

                {lowStockAlerts.length === 0 ? (
                  <p className="text-xs text-emerald-800">
                    تمامی اقلام در همه انبارها بالاتر از نقطه سفارش مجدد قرار
                    دارند.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {lowStockAlerts.map((st) => {
                      const variant = snapshot.variants.find(
                        (v) => v.id === st.variantId
                      );
                      const wh = snapshot.warehouses.find(
                        (w) => w.id === st.warehouseId
                      );
                      const sellable = st.onHand - st.reserved;
                      return (
                        <div
                          key={st.id}
                          className="p-3 rounded-lg bg-white border border-amber-300 text-xs flex items-center justify-between"
                        >
                          <div>
                            <div className="font-mono font-bold text-slate-900">
                              {variant?.sku}
                            </div>
                            <div className="text-slate-600">
                              انبار #{st.warehouseId} ({wh?.code})
                            </div>
                          </div>
                          <div className="text-left font-mono tabular-nums">
                            <div className="font-bold text-red-600">
                              قابل فروش: {formatToman(sellable)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              نقطه سفارش: {formatToman(st.reorderPoint)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Stocktaking & Reorder Point Form */}
                <form
                  onSubmit={handleRecordStocktaking}
                  className="lg:col-span-5 p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-4"
                >
                  <div className="space-y-1 border-b border-slate-100 pb-4">
                    <h3 className="text-base font-bold text-slate-900">
                      ثبت سند انبارگردانی (کسری / اضافی) و نقطه سفارش مجدد
                    </h3>
                    <p className="text-xs text-slate-500">
                      تعدیل رسمی موجودی فیزیکی انبار پس از شمارش دوره‌ای با ثبت در{' '}
                      <span className="font-mono">inventory_adjustments</span>
                    </p>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        انتخاب ردیف موجودی انبار (کالا + انبار)
                      </label>
                      <select
                        value={stocktakingStockId}
                        onChange={(e) =>
                          setStocktakingStockId(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                      >
                        {snapshot.stocks.map((s) => {
                          const v = snapshot.variants.find(
                            (vr) => vr.id === s.variantId
                          );
                          const w = snapshot.warehouses.find(
                            (wh) => wh.id === s.warehouseId
                          );
                          return (
                            <option key={s.id} value={s.id}>
                              انبار #{s.warehouseId} ({w?.code}) — {v?.sku} [فیزیکی:{' '}
                              {s.onHand} | نقطه سفارش: {s.reorderPoint}]
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          نوع سند انبارگردانی
                        </label>
                        <select
                          value={stocktakingType}
                          onChange={(e) =>
                            setStocktakingType(
                              e.target.value as
                                | 'SURPLUS'
                                | 'DEFICIT'
                                | 'REORDER_THRESHOLD_UPDATE'
                            )
                          }
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                        >
                          <option value="SURPLUS">
                            اضافی انبارگردانی (+ افزایش موجودی)
                          </option>
                          <option value="DEFICIT">
                            کسری انبارگردانی (- کاهش موجودی)
                          </option>
                          <option value="REORDER_THRESHOLD_UPDATE">
                            تغییر نقطه سفارش مجدد (Reorder Point)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          {stocktakingType === 'REORDER_THRESHOLD_UPDATE'
                            ? 'حد آستانه جدید نقطه سفارش'
                            : 'تعداد اختلاف شمارش (واحد)'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          dir="ltr"
                          value={stocktakingAmount}
                          onChange={(e) =>
                            setStocktakingAmount(Number(e.target.value))
                          }
                          className="w-full px-3 py-2 font-mono tabular-nums border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        شرح صورت‌جلسه انبارگردانی
                      </label>
                      <input
                        type="text"
                        value={stocktakingReasonFa}
                        onChange={(e) => setStocktakingReasonFa(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={warehouseBusy}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 transition-colors"
                  >
                    ثبت رسمی سند انبارگردانی در PostgreSQL
                  </button>
                </form>

                {/* Inventory Adjustments History Table */}
                <div className="lg:col-span-7 rounded-xl border border-slate-200 overflow-hidden bg-white">
                  <div className="p-4 bg-slate-50 border-b border-slate-200">
                    <h4 className="text-sm font-bold text-slate-900">
                      اسناد ثبت‌شده انبارگردانی و تعدیلات موجودی (
                      <span className="font-mono">inventory_adjustments</span>)
                    </h4>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-3 px-4">شماره سند و نوع</th>
                          <th className="py-3 px-4">کالا و انبار</th>
                          <th className="py-3 px-4">تغییر موجودی فیزیکی</th>
                          <th className="py-3 px-4">شرح و زمان ثبت</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {adjustmentList.map((adj) => {
                          const variant = snapshot.variants.find(
                            (v) => v.id === adj.variantId
                          );
                          const wh = snapshot.warehouses.find(
                            (w) => w.id === adj.warehouseId
                          );
                          return (
                            <tr key={adj.id} className="hover:bg-slate-50/80">
                              <td className="py-3.5 px-4">
                                <div className="font-mono font-bold text-slate-900">
                                  {adj.adjustmentNumber}
                                </div>
                                <span
                                  className={`font-semibold ${
                                    adj.adjustmentType === 'SURPLUS'
                                      ? 'text-emerald-700'
                                      : adj.adjustmentType === 'DEFICIT'
                                      ? 'text-red-700'
                                      : 'text-blue-700'
                                  }`}
                                >
                                  {adj.adjustmentType === 'SURPLUS'
                                    ? 'اضافی انبارگردانی'
                                    : adj.adjustmentType === 'DEFICIT'
                                    ? 'کسری انبارگردانی'
                                    : 'بروزرسانی نقطه سفارش'}
                                </span>
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-mono font-semibold text-slate-800">
                                  {variant?.sku}
                                </div>
                                <div className="text-slate-500">
                                  انبار #{adj.warehouseId} ({wh?.code})
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-mono tabular-nums">
                                <div className="font-bold text-slate-900">
                                  {formatToman(adj.previousOnHand)} ←{' '}
                                  {formatToman(adj.newOnHand)} واحد
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Delta:{' '}
                                  {adj.quantityDelta > 0
                                    ? `+${adj.quantityDelta}`
                                    : adj.quantityDelta}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="text-slate-700 max-w-xs truncate">
                                  {adj.reasonFa}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                                  {adj.actorUid} ·{' '}
                                  {formatJalaliDateTime(adj.createdAt)}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
        )}

        {/* SECTION 3: CHAPTER 3 INTERACTIVE STUDIO — MATRIX CATALOG, ZOOM/VIDEO/PDF, COMPARISON & PRICE INQUIRY */}
        {activeWorkspaceSection === 'chapter-3-hub' && (
        <section
          id="chapter-3-hub"
          className="space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>ماژول‌های اجرایی فصل ۳</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">
                  /api/bff/catalog · lib/search/persian-smart-search.ts
                </span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۱. استودیوی فصل ۳: کاتالوگ ماتریسی، گالری زوم و ویدیو/PDF، جدول مقایسه فنی و استعلام قیمت
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                در این بخش می‌توانید تنوع‌های ترکیبی (رنگ/سایز/گارانتی) هر محصول،
                بزرگ‌نمایی تصویر (Zoom 2.2x)، ویدیوی آنباکسینگ و کاتالوگ PDF،
                جدول مقایسه کنار هم و ثبت استعلام قیمت پروژه‌ای در جدول{' '}
                <span className="font-mono">price_inquiries</span> را به‌صورت زنده
                آزمایش کنید.
              </p>
            </div>

            {/* Segmented Tab Controls for Chapter 3 Modules */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                onClick={() => setActiveCh3Tab('MATRIX_INSPECTOR')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh3Tab === 'MATRIX_INSPECTOR'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>۱. بازرس فنی، گالری زوم و افزودن تنوع ماتریسی</span>
              </button>
              <button
                onClick={() => setActiveCh3Tab('COMPARISON_TABLE')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh3Tab === 'COMPARISON_TABLE'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                <span>
                  ۲. جدول مقایسه فنی کنار هم ({formatToman(comparedProducts.length)}{' '}
                  کالا)
                </span>
              </button>
              <button
                onClick={() => setActiveCh3Tab('PRICE_INQUIRY')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh3Tab === 'PRICE_INQUIRY'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>
                  ۳. استعلام قیمت پروژه‌ای ({formatToman(inquiryList.length)})
                </span>
              </button>
            </div>
          </div>

          {/* CHAPTER 3 TAB 1: Product Technical Specs, High-Res Zoom, Video/PDF & Live Matrix Variant Creator */}
          {activeCh3Tab === 'MATRIX_INSPECTOR' && inspectedProduct && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left/Right Column: Product Selector, Zoom Gallery, Video/PDF & Technical Specs Table */}
              <div className="lg:col-span-7 p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1">
                      انتخاب کالا جهت بررسی ماتریس تنوع، زوم و جدول مشخصات فنی:
                    </label>
                    <select
                      value={inspectedProduct.id}
                      onChange={(e) =>
                        setInspectedProductId(Number(e.target.value))
                      }
                      className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 font-semibold text-slate-900"
                    >
                      {snapshot.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.titleFa} ({p.skuBase})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setZoomActive((z) => !z)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      zoomActive
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>
                      {zoomActive ? 'بزرگ‌نمایی فعال (۲.۲ برابر)' : 'فعال‌سازی ذره‌بین زوم (2.2x)'}
                    </span>
                  </button>
                </div>

                {/* High-Res Image Zoom Box + Media Attachments (Video & PDF) */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-stretch">
                  <div
                    onClick={() => setZoomActive((z) => !z)}
                    className="sm:col-span-6 relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-zoom-in"
                  >
                    <Image
                      src={
                        PRODUCT_IMAGE_MAP[inspectedProduct.imageKey] || getCatalogImageUrl('drill')
                      }
                      alt={inspectedProduct.titleFa}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 420px"
                      referrerPolicy="no-referrer"
                      className={`object-cover transition-transform duration-300 ${
                        zoomActive ? 'scale-[2.15]' : 'scale-100 hover:scale-105'
                      }`}
                    />
                    <div className="absolute bottom-2.5 right-2.5 left-2.5 px-2.5 py-1 rounded bg-slate-900/80 text-white text-[11px] flex items-center justify-between">
                      <span>کلیک جهت تغییر بزرگ‌نمایی (Zoom)</span>
                      <span className="font-mono">
                        {zoomActive ? '2.2x' : '1.0x'}
                      </span>
                    </div>
                  </div>

                  <div className="sm:col-span-6 flex flex-col justify-between p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                    <div className="space-y-2">
                      <div className="font-bold text-slate-900">
                        پیوست‌های چندرسانه‌ای و فنی محصول
                      </div>
                      <p className="text-slate-600 leading-relaxed">
                        ویدیوی آنباکسینگ/تست عملی ابزار و کاتالوگ PDF راهنمای
                        فنی مستقیماً از موتور رسانه دوحالته (والیوم رانفلر/لیارا
                        و S3) بارگذاری می‌شوند:
                      </p>
                    </div>

                    <div className="space-y-2">
                      {inspectedProduct.unboxingVideoUrl && (
                        <a
                          href={inspectedProduct.unboxingVideoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 text-white font-semibold flex items-center justify-between hover:bg-blue-600 transition-colors"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Video className="w-3.5 h-3.5" />
                            <span>پخش ویدیوی آنباکسینگ و تست عملی (MP4)</span>
                          </span>
                          <span className="font-mono text-[10px]">STREAM</span>
                        </a>
                      )}

                      {inspectedProduct.catalogPdfUrl && (
                        <a
                          href={inspectedProduct.catalogPdfUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold flex items-center justify-between hover:border-blue-600 transition-colors"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-blue-600" />
                            <span>دریافت کاتالوگ PDF و دفترچه راهنما</span>
                          </span>
                          <span className="font-mono text-[10px]">PDF</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Matrix Variants Selection Chips */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-900">
                    ماتریس تنوع‌های موجود این کالا ({formatToman(inspectedProductVariants.length)} ترکیب رنگ + سایز/مدل + گارانتی):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {inspectedProductVariants.map((v) => {
                      const isSelected = activeInspectedVariant?.id === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() =>
                            setSelectedVariantByProduct((prev) => ({
                              ...prev,
                              [inspectedProduct.id]: v.id,
                            }))
                          }
                          className={`p-3 rounded-lg border text-right text-xs transition-colors space-y-1 ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/40 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono font-bold">
                            <span>{v.sku}</span>
                            <span className="text-blue-700">
                              {inspectedProduct.isInquireOnly
                                ? 'استعلامی'
                                : `${formatToman(v.priceToman)} تومان`}
                            </span>
                          </div>
                          <div className="font-semibold">
                            {v.colorFa} — {v.sizeOrModelFa}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {v.warrantyFa}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Standardized Technical Specifications Table */}
                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-900 flex items-center justify-between">
                    <span>جدول مشخصات فنی استاندارد (ابزارآلات و کمپینگ)</span>
                    <span className="font-mono text-slate-500">
                      ابعاد بسته: {inspectedProduct.dimensionsCm} cm · وزن:{' '}
                      {formatToman(inspectedProduct.weightGrams)} گرم
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <tbody className="divide-y divide-slate-200">
                      {Object.entries(inspectedProduct.specsJson || {}).map(
                        ([specKey, specVal]) => (
                          <tr key={specKey} className="hover:bg-slate-50/60">
                            <th className="py-2.5 px-4 bg-slate-50/50 font-semibold text-slate-700 w-48">
                              {specKey}
                            </th>
                            <td className="py-2.5 px-4 text-slate-900 font-medium">
                              {specVal}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                  </div>
                </div>
              </div>

              {/* Right/Left Column: Live Add Matrix Variant Form (BFF Catalog API) */}
              <form
                onSubmit={handleAddMatrixVariant}
                className="lg:col-span-5 p-6 lg:p-8 rounded-xl border border-slate-200 bg-slate-50 space-y-5"
              >
                <div className="space-y-1 border-b border-slate-200 pb-4">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <PlusCircle className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>افزودن زنده تنوع ماتریسی جدید به PostgreSQL</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    ثبت ترکیب جدید (رنگ + سایز/مدل/باتری + گارانتی) در جدول{' '}
                    <span className="font-mono">product_variants</span> همراه با
                    موجودی اولیه انبار
                  </p>
                </div>

                <div className="space-y-3.5 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      محصول هدف
                    </label>
                    <select
                      value={newVariantProductId}
                      onChange={(e) =>
                        setNewVariantProductId(Number(e.target.value))
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {snapshot.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.titleFa} ({p.skuBase})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        کد یکتای تنوع (SKU)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={newVariantSku}
                        onChange={(e) => setNewVariantSku(e.target.value)}
                        className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        رنگ / پوشش بدنه
                      </label>
                      <input
                        type="text"
                        value={newVariantColorFa}
                        onChange={(e) => setNewVariantColorFa(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      سایز / مدل / ظرفیت باتری یا متعلقات پک
                    </label>
                    <input
                      type="text"
                      value={newVariantSizeFa}
                      onChange={(e) => setNewVariantSizeFa(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      شرایط گارانتی و اصالت
                    </label>
                    <input
                      type="text"
                      value={newVariantWarrantyFa}
                      onChange={(e) => setNewVariantWarrantyFa(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        قیمت مصرف‌کننده (تومان)
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        value={newVariantPriceToman}
                        onChange={(e) =>
                          setNewVariantPriceToman(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        قیمت همکاری B2B (تومان)
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        value={newVariantB2bPriceToman}
                        onChange={(e) =>
                          setNewVariantB2bPriceToman(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submittingCatalog}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                >
                  {submittingCatalog
                    ? 'در حال ثبت تنوع ماتریسی در PostgreSQL...'
                    : 'ثبت تنوع ماتریسی جدید + شارژ موجودی اولیه (۱۲ واحد)'}
                </button>
              </form>
            </div>
          )}

          {/* CHAPTER 3 TAB 2: Side-by-Side Technical Comparison Matrix */}
          {activeCh3Tab === 'COMPARISON_TABLE' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-800">
                    انتخاب کالاها برای مقایسه فنی کنار هم (حداکثر ۴ کالا):
                  </span>
                  {snapshot.products.map((p) => {
                    const active = compareProductIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleToggleCompareProduct(p.id)}
                        className={`px-3 py-1.5 rounded-md border font-medium transition-colors ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {p.brandFa} ({p.skuBase})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                      <tr>
                        <th className="py-4 px-4 w-52 font-bold">
                          ویژگی / مشخصه فنی
                        </th>
                        {comparedProducts.map((prod) => (
                          <th key={prod.id} className="py-4 px-4 min-w-[230px]">
                            <div className="font-bold text-slate-900 text-sm">
                              {prod.titleFa}
                            </div>
                            <div className="font-mono text-slate-500 mt-1">
                              {prod.brandFa} · {prod.skuBase}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <th className="py-3 px-4 bg-slate-50/60 font-semibold text-slate-700">
                          قیمت پایه / وضعیت فروش
                        </th>
                        {comparedProducts.map((prod) => {
                          const firstVar = snapshot.variants.find(
                            (v) => v.productId === prod.id
                          );
                          return (
                            <td
                              key={prod.id}
                              className="py-3 px-4 font-mono tabular-nums font-bold text-slate-900"
                            >
                              {prod.isInquireOnly ? (
                                <span className="text-amber-700">
                                  استعلام قیمت پروژه‌ای (تماس بگیرید)
                                </span>
                              ) : (
                                `${formatToman(firstVar?.priceToman)} تومان`
                              )}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <th className="py-3 px-4 bg-slate-50/60 font-semibold text-slate-700">
                          وزن و ابعاد بسته‌بندی
                        </th>
                        {comparedProducts.map((prod) => (
                          <td
                            key={prod.id}
                            className="py-3 px-4 font-mono tabular-nums text-slate-700"
                          >
                            {formatToman(prod.weightGrams)} گرم ·{' '}
                            {prod.dimensionsCm} cm
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-3 px-4 bg-slate-50/60 font-semibold text-slate-700">
                          شرایط مرجوعی و ردیابی سریال
                        </th>
                        {comparedProducts.map((prod) => (
                          <td key={prod.id} className="py-3 px-4 text-slate-700">
                            {prod.isReturnable
                              ? 'قابل مرجوعی (۷ روز)'
                              : 'غیرقابل مرجوعی (پلمپ ایمنی)'}{' '}
                            ·{' '}
                            {prod.requiresSerial
                              ? 'الزام اسکن سریال'
                              : 'بدون سریال'}
                          </td>
                        ))}
                      </tr>
                      {allComparisonSpecKeys.map((specKey) => (
                        <tr key={specKey} className="hover:bg-slate-50/60">
                          <th className="py-3 px-4 bg-slate-50/60 font-semibold text-slate-700">
                            {specKey}
                          </th>
                          {comparedProducts.map((prod) => (
                            <td
                              key={prod.id}
                              className="py-3 px-4 text-slate-900 font-medium"
                            >
                              {prod.specsJson?.[specKey] || '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CHAPTER 3 TAB 3: Price Inquiry ("استعلام قیمت / تماس بگیرید") Form & Live PostgreSQL Inquiries Table */}
          {activeCh3Tab === 'PRICE_INQUIRY' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={handleSubmitPriceInquiry}
                className="lg:col-span-5 p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-4"
              >
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <h3 className="text-base font-bold text-slate-900">
                    ثبت درخواست «استعلام قیمت / پیش‌فاکتور پروژه‌ای»
                  </h3>
                  <p className="text-xs text-slate-500">
                    ویژه تجهیزات سنگین صنعتی یا اقلام دارای نوسان ارزی (ثبت
                    مستقیم در جدول <span className="font-mono">price_inquiries</span>)
                  </p>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      انتخاب کالا جهت استعلام قیمت
                    </label>
                    <select
                      value={inquiryProductId}
                      onChange={(e) =>
                        setInquiryProductId(Number(e.target.value))
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {snapshot.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.isInquireOnly ? '★ [استعلامی] ' : ''}
                          {p.titleFa} ({p.skuBase})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        نام و نام خانوادگی درخواست‌کننده
                      </label>
                      <input
                        type="text"
                        value={inquiryCustomerName}
                        onChange={(e) => setInquiryCustomerName(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        شماره موبایل (اعتبارسنجی Zod)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={inquiryPhone}
                        onChange={(e) => setInquiryPhone(e.target.value)}
                        className="w-full px-3 py-2 font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        نام شرکت / پروژه عمرانی یا گروه کوهنوردی
                      </label>
                      <input
                        type="text"
                        value={inquiryCompany}
                        onChange={(e) => setInquiryCompany(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        تعداد درخواستی
                      </label>
                      <input
                        type="number"
                        min={1}
                        dir="ltr"
                        value={inquiryQty}
                        onChange={(e) => setInquiryQty(Number(e.target.value))}
                        className="w-full px-3 py-2 font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      توضیحات فنی یا شرایط تحویل پروژه
                    </label>
                    <textarea
                      rows={2}
                      value={inquiryNote}
                      onChange={(e) => setInquiryNote(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submittingCatalog}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-slate-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  {submittingCatalog
                    ? 'در حال ثبت در دیتابیس...'
                    : 'ثبت رسمی درخواست استعلام قیمت در PostgreSQL'}
                </button>
              </form>

              {/* Price Inquiries Table */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      درخواست‌های ثبت‌شده در جدول{' '}
                      <span className="font-mono">price_inquiries</span>
                    </h4>
                    <p className="text-xs text-slate-500">
                      آماده بررسی و صدور پیش‌فاکتور توسط کارشناس فروش B2B
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3 px-4">کالای مورد استعلام</th>
                        <th className="py-3 px-4">مشتری / شرکت</th>
                        <th className="py-3 px-4">تعداد و توضیحات پروژه</th>
                        <th className="py-3 px-4">وضعیت و زمان ثبت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {inquiryList.map((inq) => {
                        const prod = snapshot.products.find(
                          (p) => p.id === inq.productId
                        );
                        return (
                          <tr key={inq.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-slate-900">
                                {prod?.titleFa || `کالا #${inq.productId}`}
                              </div>
                              <div className="font-mono text-slate-500 mt-0.5">
                                {prod?.skuBase}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900">
                                {inq.customerNameFa}
                              </div>
                              <div className="text-slate-500">
                                {inq.companyNameFa || 'حقیقی'} ·{' '}
                                <span className="font-mono" dir="ltr">
                                  {inq.phone}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 max-w-xs">
                              <div className="font-mono font-bold text-blue-700 tabular-nums">
                                تعداد: {formatToman(inq.requestedQty)} دستگاه
                              </div>
                              <div className="text-slate-600 truncate mt-0.5">
                                {inq.projectNoteFa || '—'}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums">
                              <span className="font-semibold text-amber-700">
                                {inq.status === 'PENDING'
                                  ? 'در انتظار صدور پیش‌فاکتور'
                                  : inq.status}
                              </span>
                              <div className="text-slate-500 mt-0.5">
                                {formatJalaliDateTime(inq.createdAt)}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
        )}

        {/* SECTION 3: CHAPTER 2 INTERACTIVE HUB — OTP/BFF, 8-ROLE RBAC & DUAL-MODE STORAGE */}
        {activeWorkspaceSection === 'chapter-2-hub' && (
        <section
          id="chapter-2-hub"
          className="space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>ماژول‌های اجرایی فصل ۲</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">
                  /api/bff/auth/otp · /api/bff/rbac · /api/bff/media
                </span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۲. مرکز کنترل فصل ۲: احراز هویت OTP، لایه BFF، ماتریس ۸ نقش RBAC و آپلود دوحالته
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                در این بخش می‌توانید ارسال پیامک خدماتی (کاوه‌نگار، ملی‌پیامک،
                SMS.ir) به همراه سد ضدتقلب (Rate Limit)، نشست امن کوکی{' '}
                <span className="font-mono">HttpOnly</span>، تفکیک دسترسی مدیر
                انبار به انبارهای مجاز و آپلود دوحالته روی والیوم رانفلر/لیارا و
                S3 را به‌صورت زنده آزمایش کنید.
              </p>
            </div>

            {/* Segmented Tab Controls for Chapter 2 Modules */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                onClick={() => setActiveCh2Tab('OTP_BFF')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh2Tab === 'OTP_BFF'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>۱. ورود OTP، ضدتقلب و کوکی BFF</span>
              </button>
              <button
                onClick={() => setActiveCh2Tab('RBAC_MATRIX')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh2Tab === 'RBAC_MATRIX'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>۲. ماتریس ۸ نقش RBAC و تفکیک انبار</span>
              </button>
              <button
                onClick={() => setActiveCh2Tab('DUAL_STORAGE')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh2Tab === 'DUAL_STORAGE'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>۳. آپلود دوحالته (والیوم رانفلر/لیارا + S3)</span>
              </button>
            </div>
          </div>

          {/* CHAPTER 2 TAB 1: OTP Lookup + Sandbox SMS Inbox + Rate Limit + BFF HttpOnly Session */}
          {activeCh2Tab === 'OTP_BFF' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left/Right Form: Send & Verify OTP */}
              <div className="lg:col-span-6 p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-6">
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <h3 className="text-base font-bold text-slate-900">
                    درخواست پیامک خدماتی (Lookup Pattern) و ورود به نشست BFF
                  </h3>
                  <p className="text-xs text-slate-500">
                    پشتیبانی از اعداد فارسی و محدودیت ۳ درخواست در ۱۰ دقیقه برای
                    مقابله با SMS Bombing
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      انتخاب درگاه پیامکی خط خدماتی (آداپتور ماژولار)
                    </label>
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      {(['KAVENEGAR', 'MELIPAYAMAK', 'SMSIR'] as const).map(
                        (prov) => (
                          <button
                            key={prov}
                            type="button"
                            onClick={() => setSmsProvider(prov)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                              smsProvider === prov
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {prov === 'KAVENEGAR'
                              ? 'کاوه‌نگار (Lookup)'
                              : prov === 'MELIPAYAMAK'
                              ? 'ملی‌پیامک (پترن خدماتی)'
                              : 'SMS.ir (UltraFast)'}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      شماره موبایل مشتری یا کارمند (با ارقام فارسی یا انگلیسی)
                    </label>
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={otpPhoneInput}
                        onChange={(e) => setOtpPhoneInput(e.target.value)}
                        placeholder="09121112233"
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => handleRequestOtp(false)}
                        disabled={otpBusy}
                        className="px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 transition-colors whitespace-nowrap shrink-0"
                      >
                        ارسال کد ۵ رقمی OTP
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestOtp(true)}
                        disabled={otpBusy}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>تست سد ضدتقلب (Rate Limit)</span>
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={handleVerifyOtp}
                    className="pt-4 border-t border-slate-100 space-y-3"
                  >
                    <label className="block text-xs font-semibold text-slate-800">
                      کد تایید ۵ رقمی (تایید و صدور کوکی امن HttpOnly در لایه BFF)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={otpCodeInput}
                        onChange={(e) => setOtpCodeInput(e.target.value)}
                        placeholder="کد ۵ رقمی صندوق پیامک..."
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={otpBusy || !otpCodeInput}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap shrink-0"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>تایید کد و ایجاد نشست BFF</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Active BFF Session Box */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      وضعیت نشست لایه BFF (HttpOnly Cookie Session)
                    </span>
                    <button
                      type="button"
                      onClick={handleSilentRefresh}
                      disabled={otpBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>تست نوسازی بی‌صدا (Silent Refresh)</span>
                    </button>
                  </div>

                  {activeBffSession || snapshot.authSessions?.[0] ? (
                    <div className="text-xs space-y-1.5 text-slate-700">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">شناسه توکن نشست:</span>
                        <span
                          className="font-mono font-semibold text-slate-900 tabular-nums"
                          dir="ltr"
                        >
                          {(
                            activeBffSession || snapshot.authSessions?.[0]
                          )?.sessionTokenId.slice(0, 24)}
                          ...
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">موبایل احرازشده:</span>
                        <span
                          className="font-mono font-semibold text-slate-900 tabular-nums"
                          dir="ltr"
                        >
                          {(activeBffSession || snapshot.authSessions?.[0])?.phone}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">
                          تعداد نوسازی بی‌صدا (Refresh Count):
                        </span>
                        <span className="font-mono font-bold text-emerald-700 tabular-nums">
                          {formatToman(
                            (activeBffSession || snapshot.authSessions?.[0])
                              ?.refreshCount ?? 0
                          )}{' '}
                          مرتبه
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">انقضای کوکی (شمسی):</span>
                        <span className="font-mono tabular-nums">
                          {formatJalaliDateTime(
                            (activeBffSession || snapshot.authSessions?.[0])
                              ?.expiresAt
                          )}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      هنوز نشستی ثبت نشده است؛ یک کد OTP ارسال و تایید کنید تا
                      کوکی امن صادر شود.
                    </p>
                  )}
                </div>
              </div>

              {/* Sandbox OTP Inbox (Live SMS Preview Table) */}
              <div className="lg:col-span-6 p-6 lg:p-8 rounded-xl border border-slate-200 bg-slate-50 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      صندوق پیامک زنده محیط تست (Sandbox OTP Inbox)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      نمایش لحظه‌ای پیامک‌های پترن ارسالی و وضعیت سد ضدتقلب در
                      جدول <span className="font-mono">otp_requests</span>
                    </p>
                  </div>
                </div>

                {otpList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 bg-white rounded-lg border border-slate-200">
                    هنوز پیامکی ارسال نشده است. روی دکمه «ارسال کد ۵ رقمی OTP»
                    کلیک کنید تا پیامک در این صندوق ظاهر شود.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {otpList.slice(0, 5).map((otp) => (
                      <div
                        key={otp.id}
                        className={`p-4 rounded-lg border bg-white text-xs space-y-2 ${
                          otp.status === 'BLOCKED'
                            ? 'border-red-300 bg-red-50/40'
                            : otp.status === 'VERIFIED'
                            ? 'border-emerald-300'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="font-mono font-bold text-slate-900 tabular-nums">
                            گیرنده: {otp.phone} · درگاه: {otp.smsProvider}
                          </div>
                          <span
                            className={`font-semibold ${
                              otp.status === 'BLOCKED'
                                ? 'text-red-700'
                                : otp.status === 'VERIFIED'
                                ? 'text-emerald-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {otp.status === 'BLOCKED'
                              ? 'مسدودشده توسط Rate Limit'
                              : otp.status === 'VERIFIED'
                              ? 'مصرف و تاییدشده'
                              : 'در انتظار تایید (۲ دقیقه)'}
                          </span>
                        </div>

                        {otp.status === 'BLOCKED' ? (
                          <p className="text-red-700 leading-relaxed">
                            هشدار امنیتی: ارسال پیامک به دلیل عبور از سقف مجاز ۳
                            درخواست در ۱۰ دقیقه توسط سد ضدتقلب مسدود شد.
                          </p>
                        ) : (
                          <div className="p-2.5 rounded bg-slate-50 border border-slate-200/80 text-slate-800 flex items-center justify-between">
                            <span>
                              فولاد و قله — کد تایید ورود شما (پترن{' '}
                              <span className="font-mono">{otp.patternName}</span>
                              ):
                            </span>
                            <button
                              type="button"
                              onClick={() => setOtpCodeInput(otp.sandboxCodePreview)}
                              className="font-mono text-sm font-bold text-blue-600 hover:underline tabular-nums"
                            >
                              {otp.sandboxCodePreview} (کلیک جهت کپی در فرم)
                            </button>
                          </div>
                        )}

                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                          <span>IP: {otp.ipAddress} · تلاش خطا: {otp.verifyAttempts}/5</span>
                          <span>انقضا: {formatJalaliDateTime(otp.expiresAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CHAPTER 2 TAB 2: 8-Role Multi-Role RBAC Matrix & Warehouse Scope Guard Simulator */}
          {activeCh2Tab === 'RBAC_MATRIX' && (
            <div className="space-y-8">
              {/* Guard Simulator Panel */}
              <div className="p-6 lg:p-8 rounded-xl border border-slate-200 bg-slate-50 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      شبیه‌ساز زنده گارد دسترسی چندنقشی و محدوده انبار مجاز (RBAC Guard Tester)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      یک کارمند، یک عملیات و یک انبار هدف را انتخاب کنید تا هسته
                      RBAC سمت سرور اجازه یا رد دسترسی را بررسی کند.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleEvaluateGuard}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    بررسی مجوز دسترسی در سرور (BFF Guard)
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      ۱. انتخاب کارمند (دارای یک یا چند نقش هم‌زمان)
                    </label>
                    <select
                      value={selectedGuardUserId}
                      onChange={(e) =>
                        setSelectedGuardUserId(Number(e.target.value))
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {staffList.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullNameFa || u.email} — [{u.roles.join(' + ')}]
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      ۲. عملیات درخواستی در پنل مدیریت / انبار
                    </label>
                    <select
                      value={selectedPermissionCode}
                      onChange={(e) => setSelectedPermissionCode(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {PERMISSION_ACTIONS.map((act) => (
                        <option key={act.code} value={act.code}>
                          {act.titleFa}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      ۳. انبار هدف (برای عملیات انبارداری)
                    </label>
                    <select
                      value={selectedTargetWarehouseId}
                      onChange={(e) =>
                        setSelectedTargetWarehouseId(Number(e.target.value))
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {snapshot.warehouses.map((wh) => (
                        <option key={wh.id} value={wh.id}>
                          انبار #{wh.id}: {wh.nameFa} ({wh.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {guardDecision && (
                  <div
                    className={`p-4 rounded-lg border text-xs flex items-center justify-between gap-4 ${
                      guardDecision.allowed
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {guardDecision.allowed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                      <span className="font-medium">{guardDecision.reasonFa}</span>
                    </div>
                    <span className="font-mono font-bold shrink-0">
                      {guardDecision.allowed ? '200 OK ALLOWED' : '403 FORBIDDEN'}
                    </span>
                  </div>
                )}
              </div>

              {/* Live Multi-Role Staff Matrix Table */}
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      ماتریس تعاملی کارمندان، ۸ نقش سازمانی و تفکیک انبارهای مجاز
                    </h4>
                    <p className="text-xs text-slate-500">
                      با کلیک روی هر نقش یا انبار، دسترسی کارمند به‌صورت زنده در
                      جدول <span className="font-mono">users</span> دیتابیس
                      PostgreSQL تغییر می‌کند.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3.5 px-4">کارمند / مشخصات</th>
                        <th className="py-3.5 px-4">
                          تخصیص هم‌زمان از میان ۸ نقش سند (Multi-Role RBAC)
                        </th>
                        <th className="py-3.5 px-4">
                          انبارهای مجاز (ویژه نقش مدیر انبار)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {staffList.map((staff) => (
                        <tr key={staff.id} className="hover:bg-slate-50/60">
                          <td className="py-4 px-4 align-top w-64">
                            <div className="font-bold text-slate-900">
                              {staff.fullNameFa || staff.email}
                            </div>
                            <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                              {staff.phone || staff.uid}
                            </div>
                          </td>

                          <td className="py-4 px-4 align-top">
                            <div className="flex flex-wrap gap-1.5">
                              {OFFICIAL_RBAC_ROLES.map((roleDef) => {
                                const hasRole = staff.roles.includes(
                                  roleDef.code
                                );
                                return (
                                  <button
                                    key={roleDef.code}
                                    type="button"
                                    disabled={loadingDb}
                                    onClick={() =>
                                      handleToggleUserRoleOrWarehouse(
                                        staff,
                                        roleDef.code,
                                        undefined
                                      )
                                    }
                                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                                      hasRole
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                                    }`}
                                    title={roleDef.scopeDescriptionFa}
                                  >
                                    {hasRole ? '✓ ' : '+ '}
                                    {roleDef.titleFa}
                                  </button>
                                );
                              })}
                            </div>
                          </td>

                          <td className="py-4 px-4 align-top w-80">
                            <div className="flex flex-col gap-1.5">
                              {snapshot.warehouses.map((wh) => {
                                const isWhAllowed = (
                                  staff.allowedWarehouseIds || []
                                ).includes(wh.id);
                                return (
                                  <button
                                    key={wh.id}
                                    type="button"
                                    disabled={loadingDb}
                                    onClick={() =>
                                      handleToggleUserRoleOrWarehouse(
                                        staff,
                                        undefined,
                                        wh.id
                                      )
                                    }
                                    className={`px-3 py-1.5 text-xs font-medium rounded-md border text-right transition-colors flex items-center justify-between ${
                                      isWhAllowed
                                        ? 'bg-blue-50 text-blue-900 border-blue-300'
                                        : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
                                    }`}
                                  >
                                    <span className="truncate">
                                      انبار #{wh.id}: {wh.code}
                                    </span>
                                    <span className="font-semibold shrink-0 mr-2">
                                      {isWhAllowed ? 'مجاز ✓' : 'غیرمجاز'}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CHAPTER 2 TAB 3: Dual-Mode Media Uploader (Runflare/Liara Persistent Volume + S3 Presigned URL) */}
          {activeCh2Tab === 'DUAL_STORAGE' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Upload / Presign Form */}
              <form
                onSubmit={handleDualModeUpload}
                className="lg:col-span-5 p-4 sm:p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-5"
              >
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <h3 className="text-base font-bold text-slate-900">آپلود رسانه روی والیوم پایدار</h3>
                  <p className="text-xs leading-5 text-slate-500">
                    فایل واقعی در دیسک مونت‌شده ذخیره می‌شود؛ در دیتابیس فقط مسیر و مشخصات فایل ثبت خواهد شد. تصاویر به WebP فشرده می‌شوند.
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">
                  <div className="flex items-center gap-2 font-bold"><HardDrive className="h-4 w-4 shrink-0" /> ذخیره‌سازی فقط روی VOLUME_STORAGE_PATH</div>
                  <p className="mt-1">در محیط production، مسیر باید به یک والیوم پایدار mount شده باشد.</p>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-800">نوع فایل</label>
                  <select
                    value={mediaCategory}
                    onChange={(e) => {
                      setMediaCategory(e.target.value as 'PRODUCT_IMAGE' | 'UNBOXING_VIDEO' | 'TECHNICAL_PDF');
                      setMediaFile(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:outline-none focus:border-blue-600"
                  >
                    <option value="PRODUCT_IMAGE">تصویر محصول (بهینه‌سازی خودکار WebP)</option>
                    <option value="UNBOXING_VIDEO">ویدیوی آنباکسینگ (MP4، حداکثر ۵۰ مگابایت)</option>
                    <option value="TECHNICAL_PDF">کاتالوگ یا دفترچه (PDF، حداکثر ۲۵ مگابایت)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-800">عنوان فایل</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={mediaTitleFa}
                    onChange={(e) => setMediaTitleFa(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-800">انتخاب فایل واقعی</label>
                  <input
                    type="file"
                    required
                    accept={mediaCategory === 'PRODUCT_IMAGE' ? 'image/jpeg,image/png,image/webp,image/avif' : mediaCategory === 'UNBOXING_VIDEO' ? 'video/mp4' : 'application/pdf'}
                    onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                    className="block min-h-11 w-full cursor-pointer rounded-lg border border-slate-300 bg-slate-50 p-2 text-xs file:ml-3 file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                  />
                  {mediaFile && <p className="mt-1 text-[11px] text-slate-500">{mediaFile.name} · {(mediaFile.size / (1024 * 1024)).toFixed(2)} مگابایت</p>}
                </div>

                <button
                  type="submit"
                  disabled={uploadingMedia || !mediaFile}
                  className="w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {uploadingMedia ? 'در حال آپلود و بهینه‌سازی...' : 'آپلود فایل روی والیوم پایدار'}
                </button>
              </form>

              {/* Media Assets Table */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      فهرست فایل‌های ثبت‌شده در جدول{' '}
                      <span className="font-mono">media_assets</span>
                    </h4>
                    <p className="text-xs text-slate-500">
                      شامل مسیرهای والیوم پایدار رانفلر/لیارا و کلیدهای امضاشده
                      باکت S3 به همراه چک‌سام SHA-256
                    </p>
                  </div>
                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3 px-4">عنوان و نام فایل</th>
                        <th className="py-3 px-4">حالت ذخیره‌سازی</th>
                        <th className="py-3 px-4">
                          مسیر والیوم یا لینک امضاشده S3
                        </th>
                        <th className="py-3 px-4">حجم و چک‌سام SHA-256</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {mediaList.map((asset) => (
                        <tr key={asset.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">
                              {asset.titleFa}
                            </div>
                            <div className="font-mono text-slate-500 mt-0.5" dir="ltr">
                              {asset.fileName}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`font-semibold ${
                                asset.storageMode === 'LIARA_RUNFLARE_VOLUME'
                                  ? 'text-emerald-700'
                                  : 'text-blue-700'
                              }`}
                            >
                              {asset.storageMode === 'LIARA_RUNFLARE_VOLUME'
                                ? 'والیوم پایدار (رانفلر/لیارا)'
                                : 'S3 Presigned URL (AWS V4)'}
                            </span>
                            <div className="text-slate-500 mt-0.5">
                              {asset.mediaCategory} · {asset.mimeType}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 max-w-xs">
                            <div
                              className="font-mono text-[11px] text-slate-800 truncate"
                              dir="ltr"
                              title={asset.volumePathOrS3Key}
                            >
                              {asset.volumePathOrS3Key}
                            </div>
                            {asset.storageMode === 'LIARA_RUNFLARE_VOLUME' ? (
                              <a
                                href={asset.publicOrSignedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-blue-600 hover:underline inline-block mt-0.5"
                              >
                                مشاهده محتوای فایل از والیوم دیسک
                              </a>
                            ) : (
                              <div
                                className="font-mono text-[10px] text-slate-500 truncate mt-0.5"
                                dir="ltr"
                                title={asset.publicOrSignedUrl}
                              >
                                {asset.publicOrSignedUrl}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-600">
                            <div>{formatToman(asset.sizeBytes)} بایت</div>
                            <div className="text-[10px] text-slate-400" dir="ltr">
                              SHA256: {asset.sha256Checksum.slice(0, 12)}...
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
        )}

        {/* SECTION 4: Interactive Iranian Zod Validator Lab */}
        {activeWorkspaceSection === 'zod-lab' && (
        <section
          id="zod-lab"
          className="space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>پکیج مشترک اعتبارسنجی (فصل ۱)</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">lib/validators/iranian-zod.ts</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>کلاینت + سرور BFF</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۳. آزمایشگاه زنده اعتبارسنج‌های الگوریتمی ایران (Zod)
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                تمامی ورودی‌ها ابتدا از لایه نرمال‌ساز اعداد فارسی (`۰-۹`) و عربی
                (`٠-٩`) عبور کرده و سپس با الگوریتم‌های ریاضی کد ملی (Mod-11)،
                شماره شبا (ISO-7064 Mod 97-10)، کارت بانکی شتاب (Luhn Mod-10) و
                کد پستی ۱۰ رقمی پیش از ارسال به درگاه یا استعلام مقطعی{' '}
                <span className="font-mono">api.ir</span> اعتبارسنجی می‌شوند.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={applyValidPersianPreset}
                className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                پر کردن با نمونه معتبر (ارقام فارسی)
              </button>
              <button
                type="button"
                onClick={applyInvalidChecksumPreset}
                className="px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
              >
                تست نمونه دارای خطای رقم کنترل
              </button>
            </div>
          </div>

          <form
            onSubmit={handleServerZodVerification}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <div className="lg:col-span-7 p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    شماره موبایل (پشتیبانی از ۰۹، +98 و ارقام فارسی)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={mobileInput}
                    onChange={(e) => setMobileInput(e.target.value)}
                    className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                      mobileReport.valid
                        ? 'border-slate-300 focus:border-blue-600'
                        : 'border-red-400 bg-red-50/30'
                    }`}
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={
                        mobileReport.valid ? 'text-emerald-700' : 'text-red-600'
                      }
                    >
                      {mobileReport.reasonFa}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    کد ملی ۱۰ رقمی (الگوریتم رقم کنترل Modulo-11)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={nationalCodeInput}
                    onChange={(e) => setNationalCodeInput(e.target.value)}
                    className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                      nationalReport.valid
                        ? 'border-slate-300 focus:border-blue-600'
                        : 'border-red-400 bg-red-50/30'
                    }`}
                  />
                  <div className="text-xs">
                    <span
                      className={
                        nationalReport.valid
                          ? 'text-emerald-700'
                          : 'text-red-600'
                      }
                    >
                      {nationalReport.reasonFa}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-800">
                  شماره شبا ۲۶ کاراکتری (استاندارد بانکی ISO 7064 Mod 97-10)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={shebaInput}
                  onChange={(e) => setShebaInput(e.target.value)}
                  className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                    shebaReport.valid
                      ? 'border-slate-300 focus:border-blue-600'
                      : 'border-red-400 bg-red-50/30'
                  }`}
                />
                <div className="text-xs">
                  <span
                    className={
                      shebaReport.valid ? 'text-emerald-700' : 'text-red-600'
                    }
                  >
                    {shebaReport.reasonFa}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    شماره کارت ۱۶ رقمی شتاب (الگوریتم Luhn Mod-10)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={bankCardInput}
                    onChange={(e) => setBankCardInput(e.target.value)}
                    className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                      bankCardReport.valid
                        ? 'border-slate-300 focus:border-blue-600'
                        : 'border-red-400 bg-red-50/30'
                    }`}
                  />
                  <div className="text-xs">
                    <span
                      className={
                        bankCardReport.valid
                          ? 'text-emerald-700'
                          : 'text-red-600'
                      }
                    >
                      {bankCardReport.reasonFa}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    کد پستی ۱۰ رقمی (استاندارد شرکت ملی پست ایران)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={postalCodeInput}
                    onChange={(e) => setPostalCodeInput(e.target.value)}
                    className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                      postalReport.valid
                        ? 'border-slate-300 focus:border-blue-600'
                        : 'border-red-400 bg-red-50/30'
                    }`}
                  />
                  <div className="text-xs">
                    <span
                      className={
                        postalReport.valid ? 'text-emerald-700' : 'text-red-600'
                      }
                    >
                      {postalReport.reasonFa}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
                <div className="text-xs text-slate-500">
                  آماده ارسال به لایه BFF جهت تایید نهایی سمت سرور
                </div>
                <button
                  type="submit"
                  disabled={verifyingServer}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                >
                  {verifyingServer
                    ? 'در حال بررسی در سرور BFF...'
                    : 'اجرای اعتبارسنجی هم‌زمان در سرور (BFF)'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 p-6 lg:p-8 rounded-xl border border-slate-200 bg-slate-50 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    خروجی نرمال‌سازی‌شده (Latin Normalized Output)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    مقادیر استانداردشده پیش از ذخیره در PostgreSQL یا ارسال به{' '}
                    <span className="font-mono">api.ir</span>
                  </p>
                </div>
                <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between py-2 border-b border-slate-200/80">
                  <span className="text-slate-600">موبایل استاندارد:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums" dir="ltr">
                    {mobileReport.normalized || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-200/80">
                  <span className="text-slate-600">کد ملی + رقم کنترل Mod-11:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums" dir="ltr">
                    {nationalReport.normalized || '—'} (Check:{' '}
                    {nationalReport.expectedCheckDigit ?? '—'})
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-200/80">
                  <span className="text-slate-600">شبا + باقیمانده Mod-97:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums" dir="ltr">
                    {shebaReport.normalized.slice(0, 10)}... (Mod97:{' '}
                    {shebaReport.mod97Remainder ?? '—'})
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-200/80">
                  <span className="text-slate-600">تشخیص بانک از پیش‌شماره کارت:</span>
                  <span className="font-semibold text-slate-900">
                    {bankCardReport.bankNameFa}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-600">کد پستی استاندارد:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums" dir="ltr">
                    {postalReport.normalized || '—'}
                  </span>
                </div>
              </div>

              {serverVerifyResult && (
                <div
                  className={`p-4 rounded-lg border text-xs space-y-2 ${
                    serverVerifyResult.allValid
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <div className="font-bold flex items-center justify-between">
                    <span>
                      {serverVerifyResult.allValid
                        ? 'تایید نهایی اسکیمای Zod در لایه سرور (BFF)'
                        : 'رد درخواست در لایه سرور به دلیل خطای الگوریتمی'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {serverVerifyResult.checkedAt}
                    </span>
                  </div>
                  {serverVerifyResult.normalizedPayload && (
                    <div className="font-mono text-[11px] bg-white/80 p-2.5 rounded border border-emerald-200/60 overflow-x-auto" dir="ltr">
                      {JSON.stringify(serverVerifyResult.normalizedPayload)}
                    </div>
                  )}
                </div>
              )}
            </div>
          </form>
        </section>
        )}

        {/* SECTION 5: Future-Proof PostgreSQL Schema & Silent Reservation Inspector */}
        {activeWorkspaceSection === 'schema-inspector' && (
        <section
          id="schema-inspector"
          className="space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>دیتابیس رابطه‌ای PostgreSQL (Cloud SQL)</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">src/db/schema.ts</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>۱۳ جدول فعال در فصل ۱، ۲ و ۳</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۴. کاوشگر زنده جداول PostgreSQL و شبیه‌ساز رزرو بی‌سروصدا
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                در جدول زیر می‌توانید رکوردهای واقعی ثبت‌شده در دیتابیس
                PostgreSQL را بررسی کرده و فرمول{' '}
                <span className="font-mono">sellable = on_hand - reserved</span>{' '}
                و تاریخچه کامل <span className="font-mono">Audit Logs</span> را
                مشاهده کنید.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => triggerDbAction('RESEED')}
                disabled={loadingDb}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingDb ? 'animate-spin' : ''}`}
                />
                <span>همگام‌سازی مجدد داده‌های پایه فصل ۱ تا ۳</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              onClick={() => setActiveSchemaTab('INVENTORY')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSchemaTab === 'INVENTORY'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              موجودی چندانباری و رزرو بی‌سروصدا ({formatToman(snapshot.stocks.length)})
            </button>
            <button
              onClick={() => setActiveSchemaTab('PRODUCTS')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSchemaTab === 'PRODUCTS'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              تنوع‌های ماتریسی و بهای تمام‌شده ({formatToman(snapshot.variants.length)})
            </button>
            <button
              onClick={() => setActiveSchemaTab('ORDERS')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSchemaTab === 'ORDERS'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              سفارش‌ها و کلیدهای آینده‌نگر (vendor / warehouse / affiliate)
            </button>
            <button
              onClick={() => setActiveSchemaTab('AUDIT')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSchemaTab === 'AUDIT'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              تاریخچه ممیزی (Audit Logs — {formatToman(snapshot.auditLogs.length)})
            </button>
          </div>

          {activeSchemaTab === 'INVENTORY' && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3.5 px-4">کد تنوع (SKU) و نام کالا</th>
                      <th className="py-3.5 px-4">کلید انبار (warehouse_id)</th>
                      <th className="py-3.5 px-4">فروشنده (vendor_id)</th>
                      <th className="py-3.5 px-4">فیزیکی (on_hand)</th>
                      <th className="py-3.5 px-4">رزرو قفل‌شده (reserved)</th>
                      <th className="py-3.5 px-4">قابل فروش (sellable)</th>
                      <th className="py-3.5 px-4">نقطه سفارش مجدد</th>
                      <th className="py-3.5 px-4 text-left">
                        عملیات تست رزرو بی‌سروصدا
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.stocks.map((stock) => {
                      const variant = snapshot.variants.find(
                        (v) => v.id === stock.variantId
                      );
                      const product = snapshot.products.find(
                        (p) => p.id === variant?.productId
                      );
                      const warehouse = snapshot.warehouses.find(
                        (w) => w.id === stock.warehouseId
                      );
                      const sellable = stock.onHand - stock.reserved;
                      const isLowStock = sellable <= stock.reorderPoint;

                      return (
                        <tr
                          key={stock.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">
                              {product?.titleFa}
                            </div>
                            <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                              {variant?.sku} · {variant?.colorFa} —{' '}
                              {variant?.sizeOrModelFa}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                            #{stock.warehouseId} ({warehouse?.code})
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                            #{stock.vendorId} (MAIN_STORE)
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-slate-900">
                            {formatToman(stock.onHand)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-amber-700">
                            {formatToman(stock.reserved)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums">
                            <span
                              className={`font-bold ${
                                sellable <= 0
                                  ? 'text-red-600'
                                  : isLowStock
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {formatToman(sellable)} واحد
                            </span>
                            {isLowStock && sellable > 0 && (
                              <span className="mr-2 text-[11px] text-amber-700">
                                (نزدیک به نقطه سفارش)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-600">
                            {formatToman(stock.reorderPoint)} واحد
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() =>
                                  triggerDbAction('RESERVE_ONE', stock.id)
                                }
                                disabled={loadingDb || sellable <= 0}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded hover:bg-blue-600 disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap shrink-0"
                              >
                                <Lock className="w-3 h-3" />
                                <span>+ رزرو ۱ واحد</span>
                              </button>
                              <button
                                onClick={() =>
                                  triggerDbAction('RELEASE_ONE', stock.id)
                                }
                                disabled={loadingDb || stock.reserved <= 0}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                              >
                                <Unlock className="w-3 h-3" />
                                <span>آزادسازی</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSchemaTab === 'PRODUCTS' && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3.5 px-4">کد SKU و تنوع ماتریسی</th>
                      <th className="py-3.5 px-4">قیمت تک‌فروشی (تومان)</th>
                      <th className="py-3.5 px-4">قیمت همکاری B2B (تومان)</th>
                      <th className="py-3.5 px-4">
                        بهای تمام‌شده میانگین موزون
                      </th>
                      <th className="py-3.5 px-4">
                        قیمت جایگزینی ارزی روز (Replacement)
                      </th>
                      <th className="py-3.5 px-4">
                        سود واقعی پس از جایگزینی ارزی
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.variants.map((v) => {
                      const realMarginToman =
                        v.priceToman - v.replacementCostToman;
                      const accountingMarginToman =
                        v.priceToman - v.weightedAvgCostToman;
                      return (
                        <tr key={v.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4">
                            <div className="font-mono font-semibold text-slate-900">
                              {v.sku}
                            </div>
                            <div className="text-slate-500 mt-0.5">
                              {v.colorFa} · {v.sizeOrModelFa}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-slate-900">
                            {v.priceToman > 0 ? formatToman(v.priceToman) : 'استعلامی'}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-blue-700 font-semibold">
                            {v.b2bPriceToman > 0
                              ? formatToman(v.b2bPriceToman)
                              : 'استعلامی'}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                            {formatToman(v.weightedAvgCostToman)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                            {formatToman(v.replacementCostToman)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums">
                            {v.priceToman > 0 ? (
                              <>
                                <span className="font-bold text-emerald-700">
                                  +{formatToman(realMarginToman)} تومان
                                </span>
                                <span className="block text-[11px] text-slate-500">
                                  (سود حسابداری: +{formatToman(accountingMarginToman)})
                                </span>
                              </>
                            ) : (
                              <span className="text-amber-700 font-semibold">
                                محاسبه در پیش‌فاکتور ارزی روز
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSchemaTab === 'ORDERS' && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3.5 px-4">شماره سفارش</th>
                      <th className="py-3.5 px-4">فروشنده (vendor_id)</th>
                      <th className="py-3.5 px-4">انبار مبدا (warehouse_id)</th>
                      <th className="py-3.5 px-4">
                        کد معرف (affiliate_code)
                      </th>
                      <th className="py-3.5 px-4">کانال فروش و حامل</th>
                      <th className="py-3.5 px-4">مبلغ کل (تومان)</th>
                      <th className="py-3.5 px-4">
                        انقضای قفل ۳۰ دقیقه‌ای (شمسی)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.orders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900 tabular-nums">
                          {ord.orderNumber}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                          vendor_id: #{ord.vendorId}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                          warehouse_id: #{ord.warehouseId}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-blue-700">
                          {ord.affiliateCode || '—'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span>{ord.salesChannel}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>{ord.shippingCarrier}</span>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-slate-900">
                          {formatToman(ord.totalAmountToman)}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                          {formatJalaliDateTime(ord.reservedUntil)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSchemaTab === 'AUDIT' && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3.5 px-4">شناسه</th>
                      <th className="py-3.5 px-4">کاربر عمل‌کننده و نقش</th>
                      <th className="py-3.5 px-4">نوع رویداد (Action)</th>
                      <th className="py-3.5 px-4">موجودیت هدف</th>
                      <th className="py-3.5 px-4">جزئیات تغییرات (Diff JSON)</th>
                      <th className="py-3.5 px-4">زمان ثبت (تقویم شمسی)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500">
                          #{log.id}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-mono font-semibold text-slate-900">
                            {log.actorUid}
                          </span>
                          <span className="mx-1.5 text-slate-400">·</span>
                          <span className="text-slate-600">{log.actorRole}</span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-blue-700 font-medium">
                          {log.action}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-700">
                          {log.entityType} ({log.entityId})
                        </td>
                        <td
                          className="py-3.5 px-4 font-mono text-[11px] text-slate-600 max-w-xs truncate"
                          dir="ltr"
                        >
                          {JSON.stringify(log.diffJson)}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                          {formatJalaliDateTime(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
        )}

        {/* SECTION 6: 18-Chapter Roadmap & Architecture Blueprint */}
        {activeWorkspaceSection === 'roadmap' && (
        <section
          id="roadmap"
          className="space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>زنجیره هدایت پروژه</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">docs/PROGRESS.md</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>فصل ۱ تا ۸ تکمیل‌شده</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۵. نقشه راه فازبندی‌شده ۱۸ فصلی پروژه
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                فصل‌های ۱ تا ۸ به‌طور کامل روی دیتابیس PostgreSQL پیاده‌سازی و
                تست شده‌اند. در گام بعدی آماده ورود به فصل نهم (فرانت‌اند
                Mobile-First، نظرات چندمعیاره و پرسش‌وپاسخ، وبلاگ سئومحور،
                JSON-LD و اتصال به ترب و ایمالز) هستیم.
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                onClick={() => setRoadmapPhase(0)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roadmapPhase === 0
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                همه ۱۸ فصل
              </button>
              <button
                onClick={() => setRoadmapPhase(1)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roadmapPhase === 1
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                فاز ۱: MVP (فصل ۱ تا ۱۰)
              </button>
              <button
                onClick={() => setRoadmapPhase(2)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roadmapPhase === 2
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                فاز ۲: اتوماسیون و مالی (۱۱ تا ۱۵)
              </button>
              <button
                onClick={() => setRoadmapPhase(3)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roadmapPhase === 3
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                فاز ۳: مارکت‌پلیس (۱۶ تا ۱۸)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredChapters.map((item) => (
              <div
                key={item.ch}
                className={`p-5 rounded-xl border transition-colors flex flex-col justify-between gap-4 ${
                  item.done
                    ? 'border-blue-600 bg-blue-50/20'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-500 tabular-nums">
                      فصل {formatToman(item.ch)} · فاز {formatToman(item.phase)}
                    </span>
                    {item.done ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                        <PackageCheck className="w-3.5 h-3.5" />
                        <span>تکمیل و مستقرشده</span>
                      </span>
                    ) : (
                      <span className="text-slate-400">در نوبت ساخت</span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
        )}
      </main>

      {/* Storefront Trust Footer (hidden when embedded in Admin ERP Shell) */}
      {!embeddedInAdminShell && (
      <div className="mt-16">
        <StorefrontTrustFooter settings={launchOps?.settings} />
      </div>
      )}

      {/* Floating Omnichannel Support Widget (Live Chat, WhatsApp, Telegram) */}
      <FloatingSupportWidget settings={launchOps?.settings} />
    </div>

    {/* Dedicated Print-Only Batch A5 Labels / A4 Invoices / Sales PDF Report Sheet */}
    {activePrintPayload && (
      <div className="hidden print:block bg-white text-slate-950 p-4 space-y-6">
        {activePrintPayload.mode === 'A5_SHIPPING_LABEL' &&
          activePrintPayload.orders.map((ord) => (
            <A5ShippingLabelSheet
              key={ord.id}
              order={ord}
              template={activePrintPayload.template}
              warehouseNameFa={
                activePrintPayload.warehouseNameById[ord.warehouseId] ||
                `انبار #${ord.warehouseId}`
              }
              isPrintMode
            />
          ))}

        {activePrintPayload.mode === 'A4_SALES_INVOICE' &&
          activePrintPayload.orders.map((ord) => (
            <A4SalesInvoiceSheet
              key={ord.id}
              order={ord}
              template={activePrintPayload.template}
              warehouseNameFa={
                activePrintPayload.warehouseNameById[ord.warehouseId] ||
                `انبار #${ord.warehouseId}`
              }
              isPrintMode
            />
          ))}

        {activePrintPayload.mode === 'SALES_REPORT_PDF' && (
          <div
            dir="rtl"
            className="w-[200mm] mx-auto p-6 space-y-4"
            style={{
              fontFamily: resolvePrintCssFont(
                activePrintPayload.template.fontFamily
              ),
              fontSize: `${activePrintPayload.template.baseFontSizePx}px`,
            }}
          >
            <div className="pb-3 border-b-2 border-slate-900 flex items-center justify-between">
              <div>
                <h1 className="text-lg font-bold">
                  گزارش فروش بازه‌ای — فروشگاه فولاد و قله
                </h1>
                <div className="text-xs text-slate-600 mt-1">
                  بازه گزارش شمسی: {activePrintPayload.jalaliRangeLabelFa}
                </div>
              </div>
              <div className="text-left font-mono text-xs">
                <div>تاریخ چاپ: {formatJalaliDate(new Date())}</div>
                <div>
                  تعداد سفارش: {formatToman(activePrintPayload.orders.length)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-2 px-2 border border-slate-900">شماره سفارش</th>
                  <th className="py-2 px-2 border border-slate-900">تاریخ شمسی</th>
                  <th className="py-2 px-2 border border-slate-900">خریدار / شهر</th>
                  <th className="py-2 px-2 border border-slate-900">کانال</th>
                  <th className="py-2 px-2 border border-slate-900">ناوگان</th>
                  <th className="py-2 px-2 border border-slate-900">وضعیت</th>
                  <th className="py-2 px-2 border border-slate-900">مبلغ (تومان)</th>
                </tr>
              </thead>
              <tbody>
                {activePrintPayload.orders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-2 px-2 border border-slate-300 font-mono">
                      {ord.orderNumber}
                    </td>
                    <td className="py-2 px-2 border border-slate-300 font-mono">
                      {formatJalaliDateTime(ord.createdAt)}
                    </td>
                    <td className="py-2 px-2 border border-slate-300">
                      {ord.recipientNameFa || 'مشتری'} (
                      {ord.recipientCityFa || 'مشهد'})
                    </td>
                    <td className="py-2 px-2 border border-slate-300 font-mono">
                      {ord.salesChannel}
                    </td>
                    <td className="py-2 px-2 border border-slate-300">
                      {ord.shippingCarrier}
                    </td>
                    <td className="py-2 px-2 border border-slate-300">
                      {ord.status}
                    </td>
                    <td className="py-2 px-2 border border-slate-300 font-mono font-bold tabular-nums">
                      {formatToman(ord.totalAmountToman)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            <div className="pt-3 border-t-2 border-slate-900 flex items-center justify-between font-bold text-sm">
              <span>جمع کل فروش بازه انتخاب‌شده:</span>
              <span className="font-mono tabular-nums">
                {formatToman(
                  activePrintPayload.orders.reduce(
                    (sum, o) => sum + o.totalAmountToman,
                    0
                  )
                )}{' '}
                تومان
              </span>
            </div>
          </div>
        )}
      </div>
    )}
    </>
  );
}
