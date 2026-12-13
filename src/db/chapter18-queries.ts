import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminReportExports,
  affiliateCommissionEvents,
  affiliatePartners,
  auditLogs,
  categoryCommissionRules,
  mobileAppConfigs,
  users,
  vendorApplications,
  vendorLedgerEntries,
  vendors,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import {
  buildRtlExcelXml,
  type ExcelColumnSpec,
} from '../../lib/reports/excel-exporter.ts';
import { formatJalaliDate } from '../../lib/jalali.ts';
import {
  AFFILIATE_PAYOUT_LABELS_FA,
  buildAffiliateReferralLink,
  computeAffiliateAttribution,
  computeMultiVendorOrderSplit,
  payoutAffiliateEventSchema,
  recordAffiliateConversionSchema,
  recordMarketplaceSaleSchema,
  registerAffiliateSchema,
  registerVendorSchema,
  reviewVendorSchema,
  settleVendorLedgerSchema,
  updateCommissionRuleSchema,
  updateMobileConfigSchema,
  VENDOR_PAYOUT_LABELS_FA,
  VENDOR_STATUS_LABELS_FA,
  type AffiliateCommissionEventRecord,
  type AffiliateFraudStatus,
  type AffiliatePartnerRecord,
  type AffiliatePartnerStatus,
  type AffiliatePayoutStatus,
  type CategoryCommissionRuleRecord,
  type ChapterEighteenSnapshot,
  type MobileAppConfigRecord,
  type VendorApplicationRecord,
  type VendorApplicationStatus,
  type VendorEntityType,
  type VendorLedgerEntryRecord,
  type VendorPayoutStatus,
} from '../../lib/ecosystem/marketplace-affiliate-engine.ts';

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
    fullNameFa: 'مدیر فروش عمده و فروشندگان همکار',
    roles: ['B2B_MANAGER'],
    allowedWarehouseIds: [],
  },
  'STAFF-FIN-01': {
    uid: 'STAFF-FIN-01',
    fullNameFa: 'کارشناس مالی و تسویه شبا',
    roles: ['FINANCE_SPECIALIST'],
    allowedWarehouseIds: [],
  },
  'STAFF-SEO-01': {
    uid: 'STAFF-SEO-01',
    fullNameFa: 'کارشناس سئو، Affiliate و کمپین',
    roles: ['SEO_MARKETING_SPECIALIST'],
    allowedWarehouseIds: [],
  },
  'STAFF-WH-TOOLS-01': {
    uid: 'STAFF-WH-TOOLS-01',
    fullNameFa: 'مدیر انبار ابزارآلات صنعتی',
    roles: ['WAREHOUSE_MANAGER'],
    allowedWarehouseIds: [1],
  },
};

interface ChapterEighteenFallbackStore {
  vendors: VendorApplicationRecord[];
  commissionRules: CategoryCommissionRuleRecord[];
  vendorLedger: VendorLedgerEntryRecord[];
  affiliates: AffiliatePartnerRecord[];
  affiliateEvents: AffiliateCommissionEventRecord[];
  mobileConfig: MobileAppConfigRecord;
  nextId: number;
}

declare global {
  var _fgChapter18Fallback: ChapterEighteenFallbackStore | undefined;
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
    combined.includes('Cloud SQL') ||
    combined.includes('Connection terminated')
  );
}

function buildInitialFallbackStore(): ChapterEighteenFallbackStore {
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const threeHoursAgo = new Date(now.getTime() - 3 * 60 * 60 * 1000);

  const mobileConfig: MobileAppConfigRecord = {
    id: 1,
    configKey: 'DEFAULT_MOBILE_CONFIG',
    androidLatestVersion: '1.4.0',
    androidMinSupportedVersion: '1.2.0',
    iosLatestVersion: '1.4.0',
    iosMinSupportedVersion: '1.2.0',
    deepLinkScheme: 'fajrgostar://',
    universalLinkDomain: 'https://fajrgostar.ir',
    mobileApiEnabled: true,
    pushNotificationsEnabled: true,
    forceUpdateMessageFa:
      'نسخه جدید اپلیکیشن ابزار و کمپینگ فجر گستر با قابلیت اسکن بارکد و پیگیری مرسوله منتشر شد.',
    updatedByUid: 'STAFF-SEO-01',
    updatedAt: oneDayAgo.toISOString(),
  };

  const commissionRules: CategoryCommissionRuleRecord[] = [
    {
      id: 1,
      categorySlug: 'power-tools',
      categoryTitleFa: 'ابزارآلات برقی و شارژی صنعتی',
      domainType: 'CONSTRUCTION_TOOLS',
      commissionPercent: 8,
      paymentGatewayFeePercent: 1.2,
      commissionVatPercent: 10,
      settlementCycleDays: 7,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: oneDayAgo.toISOString(),
    },
    {
      id: 2,
      categorySlug: 'laser-measuring',
      categoryTitleFa: 'تجهیزات اندازه‌گیری و تراز لیزری',
      domainType: 'CONSTRUCTION_TOOLS',
      commissionPercent: 10,
      paymentGatewayFeePercent: 1.2,
      commissionVatPercent: 10,
      settlementCycleDays: 7,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: oneDayAgo.toISOString(),
    },
    {
      id: 3,
      categorySlug: 'tents-shelters',
      categoryTitleFa: 'چادر کوهنوردی و تجهیزات کمپینگ',
      domainType: 'CAMPING_GEAR',
      commissionPercent: 12,
      paymentGatewayFeePercent: 1.2,
      commissionVatPercent: 10,
      settlementCycleDays: 10,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: oneDayAgo.toISOString(),
    },
    {
      id: 4,
      categorySlug: 'camp-stoves',
      categoryTitleFa: 'سرشعله و اجاق سفری فوق‌سبک',
      domainType: 'CAMPING_GEAR',
      commissionPercent: 11,
      paymentGatewayFeePercent: 1.2,
      commissionVatPercent: 10,
      settlementCycleDays: 7,
      updatedByUid: 'STAFF-B2B-01',
      updatedAt: oneDayAgo.toISOString(),
    },
  ];

  const vendorsList: VendorApplicationRecord[] = [
    {
      id: 1,
      vendorCode: 'VND-1404-01',
      linkedVendorId: 2,
      shopNameFa: 'پخش ابزار صنعتی توس (فروشنده تاییدشده)',
      ownerNameFa: 'مهندس جواد حسینی',
      entityType: 'LEGAL_COMPANY',
      nationalOrLegalId: '10320845122',
      mobile: '09153124578',
      shebaNumber: 'IR910170000001002345678901',
      primaryCategorySlug: 'power-tools',
      cityFa: 'مشهد',
      customCommissionPercent: null,
      status: 'APPROVED',
      reviewedByUid: 'STAFF-B2B-01',
      reviewedAt: oneDayAgo.toISOString(),
      createdAt: oneDayAgo.toISOString(),
    },
    {
      id: 2,
      vendorCode: 'VND-1404-02',
      linkedVendorId: 3,
      shopNameFa: 'خانه کوهنوردی دماوند',
      ownerNameFa: 'سهراب مرادی',
      entityType: 'REAL_PERSON',
      nationalOrLegalId: '0921456786',
      mobile: '09128451234',
      shebaNumber: 'IR670120000000008451234567',
      primaryCategorySlug: 'tents-shelters',
      cityFa: 'تهران',
      customCommissionPercent: 11,
      status: 'APPROVED',
      reviewedByUid: 'STAFF-B2B-01',
      reviewedAt: threeHoursAgo.toISOString(),
      createdAt: oneDayAgo.toISOString(),
    },
    {
      id: 3,
      vendorCode: 'VND-1404-03',
      linkedVendorId: null,
      shopNameFa: 'تجهیزات برش دقیق سپاهان',
      ownerNameFa: 'حسین رضوان',
      entityType: 'REAL_PERSON',
      nationalOrLegalId: '0013579241',
      mobile: '09134567890',
      shebaNumber: 'IR420570028180010012345678',
      primaryCategorySlug: 'laser-measuring',
      cityFa: 'اصفهان',
      customCommissionPercent: null,
      status: 'PENDING',
      reviewedByUid: null,
      reviewedAt: null,
      createdAt: threeHoursAgo.toISOString(),
    },
  ];

  const split1 = computeMultiVendorOrderSplit({
    grossAmountToman: 12900000,
    commissionPercent: 8,
    paymentGatewayFeePercent: 1.2,
    commissionVatPercent: 10,
  });

  const split2 = computeMultiVendorOrderSplit({
    grossAmountToman: 8900000,
    commissionPercent: 11,
    paymentGatewayFeePercent: 1.2,
    commissionVatPercent: 10,
  });

  const vendorLedger: VendorLedgerEntryRecord[] = [
    {
      id: 1,
      entryCode: 'VLD-1404-301',
      vendorCode: 'VND-1404-01',
      vendorNameFa: 'پخش ابزار صنعتی توس (فروشنده تاییدشده)',
      orderNumber: 'ORD-1404-9101',
      categorySlug: 'power-tools',
      grossAmountToman: split1.grossAmountToman,
      commissionRatePercent: 8,
      marketplaceCommissionToman: split1.marketplaceCommissionToman,
      commissionVatToman: split1.commissionVatToman,
      gatewayFeeToman: split1.gatewayFeeToman,
      netVendorPayoutToman: split1.netVendorPayoutToman,
      payoutStatus: 'AVAILABLE_FOR_PAYOUT',
      payoutReferenceCode: null,
      settledByUid: null,
      settledAt: null,
      createdAt: threeHoursAgo.toISOString(),
    },
    {
      id: 2,
      entryCode: 'VLD-1404-302',
      vendorCode: 'VND-1404-02',
      vendorNameFa: 'خانه کوهنوردی دماوند',
      orderNumber: 'ORD-1404-9094',
      categorySlug: 'tents-shelters',
      grossAmountToman: split2.grossAmountToman,
      commissionRatePercent: 11,
      marketplaceCommissionToman: split2.marketplaceCommissionToman,
      commissionVatToman: split2.commissionVatToman,
      gatewayFeeToman: split2.gatewayFeeToman,
      netVendorPayoutToman: split2.netVendorPayoutToman,
      payoutStatus: 'SETTLED',
      payoutReferenceCode: 'SHB-PAY-948210',
      settledByUid: 'STAFF-FIN-01',
      settledAt: oneDayAgo.toISOString(),
      createdAt: oneDayAgo.toISOString(),
    },
  ];

  const affiliates: AffiliatePartnerRecord[] = [
    {
      id: 1,
      affiliateCode: 'CAMPPRO5',
      partnerNameFa: 'کانال بررسی تجهیزات طبیعت‌گردی ایران‌کمپ',
      mobile: '09127778899',
      nationalCode: '0074185292',
      shebaNumber: 'IR670120000000008451234567',
      channelTitleFa: 'اینستاگرام و یوتیوب ایران‌کمپ',
      commissionPercent: 5,
      clicksCount: 1420,
      conversionsCount: 18,
      totalEarnedToman: 4250000,
      paidOutToman: 2500000,
      status: 'ACTIVE',
      referralLinkSample: buildAffiliateReferralLink({
        universalLinkDomain: mobileConfig.universalLinkDomain,
        affiliateCode: 'CAMPPRO5',
        targetPath: '/products/tent-4s-pro',
      }),
      createdByUid: 'STAFF-SEO-01',
      createdAt: oneDayAgo.toISOString(),
    },
    {
      id: 2,
      affiliateCode: 'ABZARTV',
      partnerNameFa: 'رسانه تخصصی تست ابزار کارگاهی',
      mobile: '09356667788',
      nationalCode: '0013579241',
      shebaNumber: 'IR420570028180010012345678',
      channelTitleFa: 'کانال آپارات و تلگرام ابزارتی‌وی',
      commissionPercent: 4,
      clicksCount: 980,
      conversionsCount: 12,
      totalEarnedToman: 3120000,
      paidOutToman: 1200000,
      status: 'ACTIVE',
      referralLinkSample: buildAffiliateReferralLink({
        universalLinkDomain: mobileConfig.universalLinkDomain,
        affiliateCode: 'ABZARTV',
        targetPath: '/products/drill-bl20-18v',
      }),
      createdByUid: 'STAFF-SEO-01',
      createdAt: oneDayAgo.toISOString(),
    },
  ];

  const affiliateEvents: AffiliateCommissionEventRecord[] = [
    {
      id: 1,
      eventCode: 'AFF-EVT-701',
      affiliateCode: 'CAMPPRO5',
      partnerNameFa: affiliates[0].partnerNameFa,
      orderNumber: 'ORD-1404-9101',
      buyerMobile: '09159990011',
      orderNetAmountToman: 8900000,
      commissionPercent: 5,
      commissionAmountToman: 445000,
      fraudCheckStatus: 'PASSED',
      payoutStatus: 'APPROVED_PAYABLE',
      payoutReferenceCode: null,
      noteFa: 'سفارش تاییدشده با لینک رفرال کمپینگ',
      actorUid: 'STAFF-SEO-01',
      createdAt: threeHoursAgo.toISOString(),
    },
    {
      id: 2,
      eventCode: 'AFF-EVT-702',
      affiliateCode: 'ABZARTV',
      partnerNameFa: affiliates[1].partnerNameFa,
      orderNumber: 'ORD-1404-9098',
      buyerMobile: '09356667788',
      orderNetAmountToman: 6450000,
      commissionPercent: 4,
      commissionAmountToman: 0,
      fraudCheckStatus: 'BLOCKED_SELF_REFERRAL',
      payoutStatus: 'BLOCKED',
      payoutReferenceCode: null,
      noteFa: 'تقلب خودخریدی شناسایی شد: شماره موبایل خریدار با بازاریاب یکسان بود.',
      actorUid: 'STAFF-SEO-01',
      createdAt: oneDayAgo.toISOString(),
    },
  ];

  return {
    vendors: vendorsList,
    commissionRules,
    vendorLedger,
    affiliates,
    affiliateEvents,
    mobileConfig,
    nextId: 30,
  };
}

function getFallbackStore(): ChapterEighteenFallbackStore {
  if (!global._fgChapter18Fallback) {
    global._fgChapter18Fallback = buildInitialFallbackStore();
  }
  return global._fgChapter18Fallback;
}

async function ensureRbacForChapter18(params: {
  actorUid: string;
  permissionCode: 'APPROVE_B2B_PARTNER' | 'SETTLE_RMA_WALLET' | 'MANAGE_SEO_BLOG';
}) {
  let userRoles: string[] = [];
  let allowedWarehouseIds: number[] = [];

  try {
    const [u] = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.actorUid))
      .limit(1);
    if (u) {
      userRoles = Array.isArray(u.roles) ? u.roles : [];
      allowedWarehouseIds = Array.isArray(u.allowedWarehouseIds)
        ? u.allowedWarehouseIds
        : [];
    }
  } catch {
    // ادامه با دایرکتوری Fallback
  }

  if (userRoles.length === 0) {
    const fallback = FALLBACK_STAFF_DIRECTORY[params.actorUid];
    if (fallback) {
      userRoles = fallback.roles;
      allowedWarehouseIds = fallback.allowedWarehouseIds;
    }
  }

  const evalRes = evaluateRbacAccess({
    userRoles,
    allowedWarehouseIds,
    permissionCode: params.permissionCode,
  });

  if (!evalRes.allowed) {
    throw new Error(evalRes.reasonFa);
  }
}

async function recordCh18AuditLog(params: {
  actorUid: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  ipAddress: string;
}) {
  try {
    const actorRole =
      FALLBACK_STAFF_DIRECTORY[params.actorUid]?.roles.join('+') || 'STAFF';
    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      diffJson: params.details,
      ipAddress: params.ipAddress,
    });
  } catch {
    // ادامه بدون توقف
  }
}

function computeKpis(store: {
  vendors: VendorApplicationRecord[];
  vendorLedger: VendorLedgerEntryRecord[];
  affiliates: AffiliatePartnerRecord[];
  affiliateEvents: AffiliateCommissionEventRecord[];
}): ChapterEighteenSnapshot['kpis'] {
  return {
    activeVendorsCount: store.vendors.filter((v) => v.status === 'APPROVED').length,
    pendingVendorsCount: store.vendors.filter((v) => v.status === 'PENDING').length,
    marketplaceGmvToman: store.vendorLedger.reduce(
      (sum, e) => sum + e.grossAmountToman,
      0
    ),
    marketplaceCommissionEarnedToman: store.vendorLedger.reduce(
      (sum, e) => sum + e.marketplaceCommissionToman,
      0
    ),
    vendorPayableBalanceToman: store.vendorLedger
      .filter((e) => e.payoutStatus !== 'SETTLED')
      .reduce((sum, e) => sum + e.netVendorPayoutToman, 0),
    activeAffiliatesCount: store.affiliates.filter((a) => a.status === 'ACTIVE').length,
    affiliateCommissionPayableToman: store.affiliateEvents
      .filter((e) => e.payoutStatus === 'APPROVED_PAYABLE')
      .reduce((sum, e) => sum + e.commissionAmountToman, 0),
    blockedSelfReferralCount: store.affiliateEvents.filter(
      (e) => e.fraudCheckStatus === 'BLOCKED_SELF_REFERRAL'
    ).length,
  };
}

function buildSnapshotFromFallback(
  store: ChapterEighteenFallbackStore
): ChapterEighteenSnapshot {
  return {
    vendors: store.vendors,
    commissionRules: store.commissionRules,
    vendorLedger: store.vendorLedger,
    affiliates: store.affiliates,
    affiliateEvents: store.affiliateEvents,
    mobileConfig: store.mobileConfig,
    kpis: computeKpis(store),
    generatedAtIso: new Date().toISOString(),
  };
}

async function seedChapterEighteenInDbIfEmpty() {
  const fallback = buildInitialFallbackStore();

  const existingMobile = await db.select().from(mobileAppConfigs).limit(1);
  if (existingMobile.length === 0) {
    await db
      .insert(mobileAppConfigs)
      .values({
        configKey: fallback.mobileConfig.configKey,
        androidLatestVersion: fallback.mobileConfig.androidLatestVersion,
        androidMinSupportedVersion: fallback.mobileConfig.androidMinSupportedVersion,
        iosLatestVersion: fallback.mobileConfig.iosLatestVersion,
        iosMinSupportedVersion: fallback.mobileConfig.iosMinSupportedVersion,
        deepLinkScheme: fallback.mobileConfig.deepLinkScheme,
        universalLinkDomain: fallback.mobileConfig.universalLinkDomain,
        mobileApiEnabled: fallback.mobileConfig.mobileApiEnabled,
        pushNotificationsEnabled: fallback.mobileConfig.pushNotificationsEnabled,
        forceUpdateMessageFa: fallback.mobileConfig.forceUpdateMessageFa,
        updatedByUid: fallback.mobileConfig.updatedByUid,
      })
      .onConflictDoNothing();
  }

  const existingRules = await db.select().from(categoryCommissionRules).limit(1);
  if (existingRules.length === 0) {
    for (const r of fallback.commissionRules) {
      await db
        .insert(categoryCommissionRules)
        .values({
          categorySlug: r.categorySlug,
          categoryTitleFa: r.categoryTitleFa,
          domainType: r.domainType,
          commissionPercent: r.commissionPercent,
          paymentGatewayFeePercent: r.paymentGatewayFeePercent,
          commissionVatPercent: r.commissionVatPercent,
          settlementCycleDays: r.settlementCycleDays,
          updatedByUid: r.updatedByUid,
        })
        .onConflictDoNothing();
    }
  }

  const existingVendors = await db.select().from(vendorApplications).limit(1);
  if (existingVendors.length === 0) {
    for (const v of fallback.vendors) {
      await db
        .insert(vendorApplications)
        .values({
          vendorCode: v.vendorCode,
          linkedVendorId: v.linkedVendorId,
          shopNameFa: v.shopNameFa,
          ownerNameFa: v.ownerNameFa,
          entityType: v.entityType,
          nationalOrLegalId: v.nationalOrLegalId,
          mobile: v.mobile,
          shebaNumber: v.shebaNumber,
          primaryCategorySlug: v.primaryCategorySlug,
          cityFa: v.cityFa,
          customCommissionPercent: v.customCommissionPercent,
          status: v.status,
          reviewedByUid: v.reviewedByUid,
          reviewedAt: v.reviewedAt ? new Date(v.reviewedAt) : null,
        })
        .onConflictDoNothing();
    }
  }

  const existingLedger = await db.select().from(vendorLedgerEntries).limit(1);
  if (existingLedger.length === 0) {
    for (const e of fallback.vendorLedger) {
      await db
        .insert(vendorLedgerEntries)
        .values({
          entryCode: e.entryCode,
          vendorCode: e.vendorCode,
          vendorNameFa: e.vendorNameFa,
          orderNumber: e.orderNumber,
          categorySlug: e.categorySlug,
          grossAmountToman: e.grossAmountToman,
          commissionRatePercent: e.commissionRatePercent,
          marketplaceCommissionToman: e.marketplaceCommissionToman,
          commissionVatToman: e.commissionVatToman,
          gatewayFeeToman: e.gatewayFeeToman,
          netVendorPayoutToman: e.netVendorPayoutToman,
          payoutStatus: e.payoutStatus,
          payoutReferenceCode: e.payoutReferenceCode,
          settledByUid: e.settledByUid,
          settledAt: e.settledAt ? new Date(e.settledAt) : null,
        })
        .onConflictDoNothing();
    }
  }

  const existingAff = await db.select().from(affiliatePartners).limit(1);
  if (existingAff.length === 0) {
    for (const a of fallback.affiliates) {
      await db
        .insert(affiliatePartners)
        .values({
          affiliateCode: a.affiliateCode,
          partnerNameFa: a.partnerNameFa,
          mobile: a.mobile,
          nationalCode: a.nationalCode,
          shebaNumber: a.shebaNumber,
          channelTitleFa: a.channelTitleFa,
          commissionPercent: a.commissionPercent,
          clicksCount: a.clicksCount,
          conversionsCount: a.conversionsCount,
          totalEarnedToman: a.totalEarnedToman,
          paidOutToman: a.paidOutToman,
          status: a.status,
          createdByUid: a.createdByUid,
        })
        .onConflictDoNothing();
    }

    for (const ev of fallback.affiliateEvents) {
      await db
        .insert(affiliateCommissionEvents)
        .values({
          eventCode: ev.eventCode,
          affiliateCode: ev.affiliateCode,
          partnerNameFa: ev.partnerNameFa,
          orderNumber: ev.orderNumber,
          buyerMobile: ev.buyerMobile,
          orderNetAmountToman: ev.orderNetAmountToman,
          commissionPercent: ev.commissionPercent,
          commissionAmountToman: ev.commissionAmountToman,
          fraudCheckStatus: ev.fraudCheckStatus,
          payoutStatus: ev.payoutStatus,
          payoutReferenceCode: ev.payoutReferenceCode,
          noteFa: ev.noteFa,
          actorUid: ev.actorUid,
        })
        .onConflictDoNothing();
    }
  }
}

export async function getChapterEighteenSnapshot(): Promise<ChapterEighteenSnapshot> {
  const fallback = getFallbackStore();
  try {
    await seedChapterEighteenInDbIfEmpty();

    const [mobileRow] = await db
      .select()
      .from(mobileAppConfigs)
      .where(eq(mobileAppConfigs.configKey, 'DEFAULT_MOBILE_CONFIG'))
      .limit(1);
    const ruleRows = await db.select().from(categoryCommissionRules);
    const vendorRows = await db
      .select()
      .from(vendorApplications)
      .orderBy(desc(vendorApplications.id));
    const ledgerRows = await db
      .select()
      .from(vendorLedgerEntries)
      .orderBy(desc(vendorLedgerEntries.id));
    const affRows = await db
      .select()
      .from(affiliatePartners)
      .orderBy(desc(affiliatePartners.id));
    const eventRows = await db
      .select()
      .from(affiliateCommissionEvents)
      .orderBy(desc(affiliateCommissionEvents.id));

    const mobileConfig: MobileAppConfigRecord = mobileRow
      ? {
          id: mobileRow.id,
          configKey: mobileRow.configKey,
          androidLatestVersion: mobileRow.androidLatestVersion,
          androidMinSupportedVersion: mobileRow.androidMinSupportedVersion,
          iosLatestVersion: mobileRow.iosLatestVersion,
          iosMinSupportedVersion: mobileRow.iosMinSupportedVersion,
          deepLinkScheme: mobileRow.deepLinkScheme,
          universalLinkDomain: mobileRow.universalLinkDomain,
          mobileApiEnabled: mobileRow.mobileApiEnabled,
          pushNotificationsEnabled: mobileRow.pushNotificationsEnabled,
          forceUpdateMessageFa: mobileRow.forceUpdateMessageFa,
          updatedByUid: mobileRow.updatedByUid,
          updatedAt: mobileRow.updatedAt.toISOString(),
        }
      : fallback.mobileConfig;

    const vendorsList: VendorApplicationRecord[] = vendorRows.map((v) => ({
      id: v.id,
      vendorCode: v.vendorCode,
      linkedVendorId: v.linkedVendorId,
      shopNameFa: v.shopNameFa,
      ownerNameFa: v.ownerNameFa,
      entityType: v.entityType as VendorEntityType,
      nationalOrLegalId: v.nationalOrLegalId,
      mobile: v.mobile,
      shebaNumber: v.shebaNumber,
      primaryCategorySlug: v.primaryCategorySlug,
      cityFa: v.cityFa,
      customCommissionPercent: v.customCommissionPercent,
      status: v.status as VendorApplicationStatus,
      reviewedByUid: v.reviewedByUid,
      reviewedAt: v.reviewedAt ? v.reviewedAt.toISOString() : null,
      createdAt: v.createdAt.toISOString(),
    }));

    const commissionRules: CategoryCommissionRuleRecord[] = ruleRows.map((r) => ({
      id: r.id,
      categorySlug: r.categorySlug,
      categoryTitleFa: r.categoryTitleFa,
      domainType: r.domainType as 'CONSTRUCTION_TOOLS' | 'CAMPING_GEAR',
      commissionPercent: r.commissionPercent,
      paymentGatewayFeePercent: r.paymentGatewayFeePercent,
      commissionVatPercent: r.commissionVatPercent,
      settlementCycleDays: r.settlementCycleDays,
      updatedByUid: r.updatedByUid,
      updatedAt: r.updatedAt.toISOString(),
    }));

    const vendorLedger: VendorLedgerEntryRecord[] = ledgerRows.map((e) => ({
      id: e.id,
      entryCode: e.entryCode,
      vendorCode: e.vendorCode,
      vendorNameFa: e.vendorNameFa,
      orderNumber: e.orderNumber,
      categorySlug: e.categorySlug,
      grossAmountToman: e.grossAmountToman,
      commissionRatePercent: e.commissionRatePercent,
      marketplaceCommissionToman: e.marketplaceCommissionToman,
      commissionVatToman: e.commissionVatToman,
      gatewayFeeToman: e.gatewayFeeToman,
      netVendorPayoutToman: e.netVendorPayoutToman,
      payoutStatus: e.payoutStatus as VendorPayoutStatus,
      payoutReferenceCode: e.payoutReferenceCode,
      settledByUid: e.settledByUid,
      settledAt: e.settledAt ? e.settledAt.toISOString() : null,
      createdAt: e.createdAt.toISOString(),
    }));

    const affiliates: AffiliatePartnerRecord[] = affRows.map((a) => ({
      id: a.id,
      affiliateCode: a.affiliateCode,
      partnerNameFa: a.partnerNameFa,
      mobile: a.mobile,
      nationalCode: a.nationalCode,
      shebaNumber: a.shebaNumber,
      channelTitleFa: a.channelTitleFa,
      commissionPercent: a.commissionPercent,
      clicksCount: a.clicksCount,
      conversionsCount: a.conversionsCount,
      totalEarnedToman: a.totalEarnedToman,
      paidOutToman: a.paidOutToman,
      status: a.status as AffiliatePartnerStatus,
      referralLinkSample: buildAffiliateReferralLink({
        universalLinkDomain: mobileConfig.universalLinkDomain,
        affiliateCode: a.affiliateCode,
        targetPath: '/products/drill-bl20-18v',
      }),
      createdByUid: a.createdByUid,
      createdAt: a.createdAt.toISOString(),
    }));

    const affiliateEvents: AffiliateCommissionEventRecord[] = eventRows.map((ev) => ({
      id: ev.id,
      eventCode: ev.eventCode,
      affiliateCode: ev.affiliateCode,
      partnerNameFa: ev.partnerNameFa,
      orderNumber: ev.orderNumber,
      buyerMobile: ev.buyerMobile,
      orderNetAmountToman: ev.orderNetAmountToman,
      commissionPercent: ev.commissionPercent,
      commissionAmountToman: ev.commissionAmountToman,
      fraudCheckStatus: ev.fraudCheckStatus as AffiliateFraudStatus,
      payoutStatus: ev.payoutStatus as AffiliatePayoutStatus,
      payoutReferenceCode: ev.payoutReferenceCode,
      noteFa: ev.noteFa,
      actorUid: ev.actorUid,
      createdAt: ev.createdAt.toISOString(),
    }));

    return {
      vendors: vendorsList,
      commissionRules,
      vendorLedger,
      affiliates,
      affiliateEvents,
      mobileConfig,
      kpis: computeKpis({
        vendors: vendorsList,
        vendorLedger,
        affiliates,
        affiliateEvents,
      }),
      generatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      return buildSnapshotFromFallback(fallback);
    }
    throw error;
  }
}

export async function registerMarketplaceVendor(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterEighteenSnapshot; vendor: VendorApplicationRecord; messageFa: string }> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'APPROVE_B2B_PARTNER',
  });
  const parsed = registerVendorSchema.parse(params.payload);
  const fallback = getFallbackStore();
  const seq = 1 + fallback.vendors.length + fallback.nextId;
  fallback.nextId += 1;
  const vendorCode = `VND-1404-${String(seq).padStart(2, '0')}`;
  const now = new Date();

  const newVendor: VendorApplicationRecord = {
    id: fallback.nextId,
    vendorCode,
    linkedVendorId: null,
    shopNameFa: parsed.shopNameFa.trim(),
    ownerNameFa: parsed.ownerNameFa.trim(),
    entityType: parsed.entityType,
    nationalOrLegalId: parsed.nationalOrLegalId,
    mobile: parsed.mobile,
    shebaNumber: parsed.shebaNumber,
    primaryCategorySlug: parsed.primaryCategorySlug,
    cityFa: parsed.cityFa.trim(),
    customCommissionPercent: parsed.customCommissionPercent ?? null,
    status: 'PENDING',
    reviewedByUid: null,
    reviewedAt: null,
    createdAt: now.toISOString(),
  };

  try {
    await seedChapterEighteenInDbIfEmpty();
    const [inserted] = await db
      .insert(vendorApplications)
      .values({
        vendorCode: newVendor.vendorCode,
        linkedVendorId: null,
        shopNameFa: newVendor.shopNameFa,
        ownerNameFa: newVendor.ownerNameFa,
        entityType: newVendor.entityType,
        nationalOrLegalId: newVendor.nationalOrLegalId,
        mobile: newVendor.mobile,
        shebaNumber: newVendor.shebaNumber,
        primaryCategorySlug: newVendor.primaryCategorySlug,
        cityFa: newVendor.cityFa,
        customCommissionPercent: newVendor.customCommissionPercent,
        status: 'PENDING',
      })
      .returning();

    await recordCh18AuditLog({
      actorUid: params.actorUid,
      action: 'CH18_REGISTER_VENDOR',
      entityType: 'vendor_applications',
      entityId: inserted.vendorCode,
      details: { shopNameFa: inserted.shopNameFa, shebaNumber: inserted.shebaNumber },
      ipAddress: params.ipAddress,
    });

    const snap = await getChapterEighteenSnapshot();
    const created = snap.vendors.find((v) => v.id === inserted.id) ?? { ...newVendor, id: inserted.id };
    return {
      snapshot: snap,
      vendor: created,
      messageFa: `درخواست فروشنده «${created.shopNameFa}» با کد ${created.vendorCode} و تایید بانکی شبا ثبت شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      fallback.vendors.unshift(newVendor);
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        vendor: newVendor,
        messageFa: `درخواست فروشنده «${newVendor.shopNameFa}» با کد ${newVendor.vendorCode} و تایید بانکی شبا ثبت شد.`,
      };
    }
    throw error;
  }
}

export async function reviewMarketplaceVendor(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterEighteenSnapshot; messageFa: string }> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'APPROVE_B2B_PARTNER',
  });
  const parsed = reviewVendorSchema.parse(params.payload);
  const fallback = getFallbackStore();
  const now = new Date();

  const applyToFallback = () => {
    const v = fallback.vendors.find((item) => item.id === parsed.vendorId);
    if (!v) throw new Error('فروشنده مورد نظر یافت نشد.');
    v.status = parsed.status;
    if (parsed.customCommissionPercent !== undefined) {
      v.customCommissionPercent = parsed.customCommissionPercent;
    }
    if (parsed.status === 'APPROVED' && !v.linkedVendorId) {
      v.linkedVendorId = 10 + v.id;
    }
    v.reviewedByUid = params.actorUid;
    v.reviewedAt = now.toISOString();
    return v;
  };

  try {
    await seedChapterEighteenInDbIfEmpty();
    const [existing] = await db
      .select()
      .from(vendorApplications)
      .where(eq(vendorApplications.id, parsed.vendorId))
      .limit(1);
    if (!existing) throw new Error('فروشنده مورد نظر یافت نشد.');

    let linkedVendorId = existing.linkedVendorId;
    if (parsed.status === 'APPROVED' && !linkedVendorId) {
      const [createdCoreVendor] = await db
        .insert(vendors)
        .values({
          code: existing.vendorCode,
          nameFa: existing.shopNameFa,
          isDefault: false,
          commissionRatePercent:
            parsed.customCommissionPercent ?? existing.customCommissionPercent ?? 8,
          status: 'ACTIVE',
        })
        .onConflictDoNothing()
        .returning();
      if (createdCoreVendor) {
        linkedVendorId = createdCoreVendor.id;
      }
    }

    await db
      .update(vendorApplications)
      .set({
        status: parsed.status,
        linkedVendorId,
        customCommissionPercent:
          parsed.customCommissionPercent !== undefined
            ? parsed.customCommissionPercent
            : existing.customCommissionPercent,
        reviewedByUid: params.actorUid,
        reviewedAt: now,
      })
      .where(eq(vendorApplications.id, existing.id));

    await recordCh18AuditLog({
      actorUid: params.actorUid,
      action: 'CH18_REVIEW_VENDOR',
      entityType: 'vendor_applications',
      entityId: existing.vendorCode,
      details: { status: parsed.status, linkedVendorId },
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterEighteenSnapshot(),
      messageFa: `وضعیت فروشنده «${existing.shopNameFa}» به «${VENDOR_STATUS_LABELS_FA[parsed.status]}» تغییر یافت.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      const v = applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `وضعیت فروشنده «${v.shopNameFa}» به «${VENDOR_STATUS_LABELS_FA[parsed.status]}» تغییر یافت.`,
      };
    }
    throw error;
  }
}

export async function updateCategoryCommissionRule(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterEighteenSnapshot; messageFa: string }> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'APPROVE_B2B_PARTNER',
  });
  const parsed = updateCommissionRuleSchema.parse(params.payload);
  const fallback = getFallbackStore();
  const now = new Date();

  const applyToFallback = () => {
    const r = fallback.commissionRules.find(
      (item) => item.categorySlug === parsed.categorySlug
    );
    if (!r) throw new Error('دسته‌بندی انتخاب‌شده یافت نشد.');
    r.commissionPercent = parsed.commissionPercent;
    r.paymentGatewayFeePercent = parsed.paymentGatewayFeePercent;
    r.commissionVatPercent = parsed.commissionVatPercent;
    r.settlementCycleDays = parsed.settlementCycleDays;
    r.updatedByUid = params.actorUid;
    r.updatedAt = now.toISOString();
    return r;
  };

  try {
    await seedChapterEighteenInDbIfEmpty();
    const [existing] = await db
      .select()
      .from(categoryCommissionRules)
      .where(eq(categoryCommissionRules.categorySlug, parsed.categorySlug))
      .limit(1);
    if (!existing) throw new Error('دسته‌بندی انتخاب‌شده یافت نشد.');

    await db
      .update(categoryCommissionRules)
      .set({
        commissionPercent: parsed.commissionPercent,
        paymentGatewayFeePercent: parsed.paymentGatewayFeePercent,
        commissionVatPercent: parsed.commissionVatPercent,
        settlementCycleDays: parsed.settlementCycleDays,
        updatedByUid: params.actorUid,
        updatedAt: now,
      })
      .where(eq(categoryCommissionRules.categorySlug, parsed.categorySlug));

    await recordCh18AuditLog({
      actorUid: params.actorUid,
      action: 'CH18_UPDATE_COMMISSION_RULE',
      entityType: 'category_commission_rules',
      entityId: parsed.categorySlug,
      details: parsed,
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterEighteenSnapshot(),
      messageFa: `نرخ کمیسیون دسته «${existing.categoryTitleFa}» به ${parsed.commissionPercent}% به‌روزرسانی شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      const r = applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `نرخ کمیسیون دسته «${r.categoryTitleFa}» به ${parsed.commissionPercent}% به‌روزرسانی شد.`,
      };
    }
    throw error;
  }
}

export async function recordMarketplaceOrderSplit(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterEighteenSnapshot; messageFa: string }> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'APPROVE_B2B_PARTNER',
  });
  const parsed = recordMarketplaceSaleSchema.parse(params.payload);
  const snap = await getChapterEighteenSnapshot();
  const vendor = snap.vendors.find((v) => v.vendorCode === parsed.vendorCode);
  if (!vendor) throw new Error('فروشنده مورد نظر یافت نشد.');
  if (vendor.status !== 'APPROVED') {
    throw new Error('ثبت فروش صرفاً برای فروشندگان تاییدشده و فعال (APPROVED) مجاز است.');
  }
  const rule = snap.commissionRules.find(
    (r) => r.categorySlug === parsed.categorySlug
  );
  if (!rule) throw new Error('قانون کمیسیون دسته‌بندی یافت نشد.');

  const effectivePercent = vendor.customCommissionPercent ?? rule.commissionPercent;
  const split = computeMultiVendorOrderSplit({
    grossAmountToman: parsed.grossAmountToman,
    commissionPercent: effectivePercent,
    paymentGatewayFeePercent: rule.paymentGatewayFeePercent,
    commissionVatPercent: rule.commissionVatPercent,
  });

  const fallback = getFallbackStore();
  const entryCode = `VLD-1404-${String(301 + snap.vendorLedger.length + fallback.nextId)}`;
  fallback.nextId += 1;
  const now = new Date();

  const newEntry: VendorLedgerEntryRecord = {
    id: fallback.nextId,
    entryCode,
    vendorCode: vendor.vendorCode,
    vendorNameFa: vendor.shopNameFa,
    orderNumber: parsed.orderNumber,
    categorySlug: parsed.categorySlug,
    grossAmountToman: split.grossAmountToman,
    commissionRatePercent: effectivePercent,
    marketplaceCommissionToman: split.marketplaceCommissionToman,
    commissionVatToman: split.commissionVatToman,
    gatewayFeeToman: split.gatewayFeeToman,
    netVendorPayoutToman: split.netVendorPayoutToman,
    payoutStatus: 'AVAILABLE_FOR_PAYOUT',
    payoutReferenceCode: null,
    settledByUid: null,
    settledAt: null,
    createdAt: now.toISOString(),
  };

  try {
    await seedChapterEighteenInDbIfEmpty();
    await db.insert(vendorLedgerEntries).values({
      entryCode: newEntry.entryCode,
      vendorCode: newEntry.vendorCode,
      vendorNameFa: newEntry.vendorNameFa,
      orderNumber: newEntry.orderNumber,
      categorySlug: newEntry.categorySlug,
      grossAmountToman: newEntry.grossAmountToman,
      commissionRatePercent: newEntry.commissionRatePercent,
      marketplaceCommissionToman: newEntry.marketplaceCommissionToman,
      commissionVatToman: newEntry.commissionVatToman,
      gatewayFeeToman: newEntry.gatewayFeeToman,
      netVendorPayoutToman: newEntry.netVendorPayoutToman,
      payoutStatus: 'AVAILABLE_FOR_PAYOUT',
    });

    await recordCh18AuditLog({
      actorUid: params.actorUid,
      action: 'CH18_RECORD_VENDOR_SPLIT',
      entityType: 'vendor_ledger_entries',
      entityId: entryCode,
      details: split,
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterEighteenSnapshot(),
      messageFa: `تقسیم وجه سفارش ${parsed.orderNumber} ثبت شد: کمیسیون ${effectivePercent}% و خالص بستانکاری فروشنده محاسبه گردید.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      fallback.vendorLedger.unshift(newEntry);
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `تقسیم وجه سفارش ${parsed.orderNumber} ثبت شد: کمیسیون ${effectivePercent}% و خالص بستانکاری فروشنده محاسبه گردید.`,
      };
    }
    throw error;
  }
}

export async function settleVendorLedgerPayout(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterEighteenSnapshot; messageFa: string }> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'SETTLE_RMA_WALLET',
  });
  const parsed = settleVendorLedgerSchema.parse(params.payload);
  const fallback = getFallbackStore();
  const refCode = `SHB-PAY-${String(Math.floor(100000 + Math.random() * 899999))}`;
  const now = new Date();

  const applyToFallback = () => {
    const entry = fallback.vendorLedger.find((e) => e.id === parsed.entryId);
    if (!entry) throw new Error('سند تسویه فروشنده یافت نشد.');
    entry.payoutStatus = 'SETTLED';
    entry.payoutReferenceCode = refCode;
    entry.settledByUid = params.actorUid;
    entry.settledAt = now.toISOString();
    return entry;
  };

  try {
    await seedChapterEighteenInDbIfEmpty();
    const [existing] = await db
      .select()
      .from(vendorLedgerEntries)
      .where(eq(vendorLedgerEntries.id, parsed.entryId))
      .limit(1);
    if (!existing) throw new Error('سند تسویه فروشنده یافت نشد.');

    await db
      .update(vendorLedgerEntries)
      .set({
        payoutStatus: 'SETTLED',
        payoutReferenceCode: refCode,
        settledByUid: params.actorUid,
        settledAt: now,
      })
      .where(eq(vendorLedgerEntries.id, existing.id));

    await recordCh18AuditLog({
      actorUid: params.actorUid,
      action: 'CH18_SETTLE_VENDOR_PAYOUT',
      entityType: 'vendor_ledger_entries',
      entityId: existing.entryCode,
      details: { refCode, netVendorPayoutToman: existing.netVendorPayoutToman },
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterEighteenSnapshot(),
      messageFa: `سند ${existing.entryCode} برای فروشنده «${existing.vendorNameFa}» با شناسه شبا ${refCode} تسویه شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      const entry = applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `سند ${entry.entryCode} برای فروشنده «${entry.vendorNameFa}» با شناسه شبا ${refCode} تسویه شد.`,
      };
    }
    throw error;
  }
}

export async function registerAffiliatePartner(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterEighteenSnapshot; messageFa: string }> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'MANAGE_SEO_BLOG',
  });
  const parsed = registerAffiliateSchema.parse(params.payload);
  const snap = await getChapterEighteenSnapshot();
  if (snap.affiliates.some((a) => a.affiliateCode === parsed.affiliateCode)) {
    throw new Error('این کد همکاری در فروش قبلاً ثبت شده است.');
  }

  const fallback = getFallbackStore();
  fallback.nextId += 1;
  const now = new Date();
  const newPartner: AffiliatePartnerRecord = {
    id: fallback.nextId,
    affiliateCode: parsed.affiliateCode,
    partnerNameFa: parsed.partnerNameFa.trim(),
    mobile: parsed.mobile,
    nationalCode: parsed.nationalCode,
    shebaNumber: parsed.shebaNumber,
    channelTitleFa: parsed.channelTitleFa.trim(),
    commissionPercent: parsed.commissionPercent,
    clicksCount: 0,
    conversionsCount: 0,
    totalEarnedToman: 0,
    paidOutToman: 0,
    status: 'ACTIVE',
    referralLinkSample: buildAffiliateReferralLink({
      universalLinkDomain: snap.mobileConfig.universalLinkDomain,
      affiliateCode: parsed.affiliateCode,
      targetPath: '/products/drill-bl20-18v',
    }),
    createdByUid: params.actorUid,
    createdAt: now.toISOString(),
  };

  try {
    await seedChapterEighteenInDbIfEmpty();
    await db.insert(affiliatePartners).values({
      affiliateCode: newPartner.affiliateCode,
      partnerNameFa: newPartner.partnerNameFa,
      mobile: newPartner.mobile,
      nationalCode: newPartner.nationalCode,
      shebaNumber: newPartner.shebaNumber,
      channelTitleFa: newPartner.channelTitleFa,
      commissionPercent: newPartner.commissionPercent,
      status: 'ACTIVE',
      createdByUid: params.actorUid,
    });

    await recordCh18AuditLog({
      actorUid: params.actorUid,
      action: 'CH18_REGISTER_AFFILIATE',
      entityType: 'affiliate_partners',
      entityId: newPartner.affiliateCode,
      details: { commissionPercent: newPartner.commissionPercent },
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterEighteenSnapshot(),
      messageFa: `لینک و پنل همکار فروش «${newPartner.partnerNameFa}» با کد ${newPartner.affiliateCode} فعال شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      fallback.affiliates.unshift(newPartner);
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `لینک و پنل همکار فروش «${newPartner.partnerNameFa}» با کد ${newPartner.affiliateCode} فعال شد.`,
      };
    }
    throw error;
  }
}

export async function recordAffiliateConversion(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{
  snapshot: ChapterEighteenSnapshot;
  event: AffiliateCommissionEventRecord;
  messageFa: string;
}> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'MANAGE_SEO_BLOG',
  });
  const parsed = recordAffiliateConversionSchema.parse(params.payload);
  const code = parsed.affiliateCode.trim().toUpperCase();
  const snap = await getChapterEighteenSnapshot();
  const partner = snap.affiliates.find((a) => a.affiliateCode === code);
  if (!partner) throw new Error('کد همکار فروش یافت نشد.');

  const attribution = computeAffiliateAttribution({
    affiliateMobile: partner.mobile,
    affiliateNationalCode: partner.nationalCode,
    buyerMobile: parsed.buyerMobile,
    buyerNationalCode: parsed.buyerNationalCode,
    orderNetAmountToman: parsed.orderNetAmountToman,
    commissionPercent: partner.commissionPercent,
  });

  const fallback = getFallbackStore();
  fallback.nextId += 1;
  const eventCode = `AFF-EVT-${String(700 + snap.affiliateEvents.length + fallback.nextId)}`;
  const now = new Date();

  const newEvent: AffiliateCommissionEventRecord = {
    id: fallback.nextId,
    eventCode,
    affiliateCode: partner.affiliateCode,
    partnerNameFa: partner.partnerNameFa,
    orderNumber: parsed.orderNumber,
    buyerMobile: parsed.buyerMobile,
    orderNetAmountToman: parsed.orderNetAmountToman,
    commissionPercent: partner.commissionPercent,
    commissionAmountToman: attribution.commissionAmountToman,
    fraudCheckStatus: attribution.fraudCheckStatus,
    payoutStatus: attribution.payoutStatus,
    payoutReferenceCode: null,
    noteFa: attribution.noteFa,
    actorUid: params.actorUid,
    createdAt: now.toISOString(),
  };

  const applyToFallback = () => {
    fallback.affiliateEvents.unshift(newEvent);
    const p = fallback.affiliates.find((a) => a.affiliateCode === partner.affiliateCode);
    if (p) {
      p.clicksCount += 1;
      if (attribution.fraudCheckStatus === 'PASSED') {
        p.conversionsCount += 1;
        p.totalEarnedToman += attribution.commissionAmountToman;
      }
    }
  };

  try {
    await seedChapterEighteenInDbIfEmpty();
    const [inserted] = await db
      .insert(affiliateCommissionEvents)
      .values({
        eventCode: newEvent.eventCode,
        affiliateCode: newEvent.affiliateCode,
        partnerNameFa: newEvent.partnerNameFa,
        orderNumber: newEvent.orderNumber,
        buyerMobile: newEvent.buyerMobile,
        orderNetAmountToman: newEvent.orderNetAmountToman,
        commissionPercent: newEvent.commissionPercent,
        commissionAmountToman: newEvent.commissionAmountToman,
        fraudCheckStatus: newEvent.fraudCheckStatus,
        payoutStatus: newEvent.payoutStatus,
        noteFa: newEvent.noteFa,
        actorUid: params.actorUid,
      })
      .returning();

    await db
      .update(affiliatePartners)
      .set({
        clicksCount: partner.clicksCount + 1,
        conversionsCount:
          attribution.fraudCheckStatus === 'PASSED'
            ? partner.conversionsCount + 1
            : partner.conversionsCount,
        totalEarnedToman:
          attribution.fraudCheckStatus === 'PASSED'
            ? partner.totalEarnedToman + attribution.commissionAmountToman
            : partner.totalEarnedToman,
      })
      .where(eq(affiliatePartners.affiliateCode, partner.affiliateCode));

    await recordCh18AuditLog({
      actorUid: params.actorUid,
      action: 'CH18_AFFILIATE_CONVERSION',
      entityType: 'affiliate_commission_events',
      entityId: inserted.eventCode,
      details: {
        fraudCheckStatus: attribution.fraudCheckStatus,
        commissionAmountToman: attribution.commissionAmountToman,
      },
      ipAddress: params.ipAddress,
    });

    const nextSnap = await getChapterEighteenSnapshot();
    const created =
      nextSnap.affiliateEvents.find((e) => e.id === inserted.id) ??
      { ...newEvent, id: inserted.id };
    return {
      snapshot: nextSnap,
      event: created,
      messageFa: attribution.noteFa,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        event: newEvent,
        messageFa: attribution.noteFa,
      };
    }
    throw error;
  }
}

export async function payoutAffiliateCommissionEvent(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterEighteenSnapshot; messageFa: string }> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'SETTLE_RMA_WALLET',
  });
  const parsed = payoutAffiliateEventSchema.parse(params.payload);
  const fallback = getFallbackStore();
  const refCode = `AFF-SHB-${String(Math.floor(100000 + Math.random() * 899999))}`;

  const applyToFallback = () => {
    const ev = fallback.affiliateEvents.find((e) => e.id === parsed.eventId);
    if (!ev) throw new Error('رویداد پورسانت یافت نشد.');
    if (ev.fraudCheckStatus === 'BLOCKED_SELF_REFERRAL') {
      throw new Error('پرداخت پورسانت مسدودشده به دلیل خودخریدی غیرمجاز است.');
    }
    ev.payoutStatus = 'PAID';
    ev.payoutReferenceCode = refCode;
    const p = fallback.affiliates.find((a) => a.affiliateCode === ev.affiliateCode);
    if (p) {
      p.paidOutToman += ev.commissionAmountToman;
    }
    return ev;
  };

  try {
    await seedChapterEighteenInDbIfEmpty();
    const [existing] = await db
      .select()
      .from(affiliateCommissionEvents)
      .where(eq(affiliateCommissionEvents.id, parsed.eventId))
      .limit(1);
    if (!existing) throw new Error('رویداد پورسانت یافت نشد.');
    if (existing.fraudCheckStatus === 'BLOCKED_SELF_REFERRAL') {
      throw new Error('پرداخت پورسانت مسدودشده به دلیل خودخریدی غیرمجاز است.');
    }

    await db
      .update(affiliateCommissionEvents)
      .set({
        payoutStatus: 'PAID',
        payoutReferenceCode: refCode,
      })
      .where(eq(affiliateCommissionEvents.id, existing.id));

    const [partner] = await db
      .select()
      .from(affiliatePartners)
      .where(eq(affiliatePartners.affiliateCode, existing.affiliateCode))
      .limit(1);
    if (partner) {
      await db
        .update(affiliatePartners)
        .set({
          paidOutToman: partner.paidOutToman + existing.commissionAmountToman,
        })
        .where(eq(affiliatePartners.id, partner.id));
    }

    await recordCh18AuditLog({
      actorUid: params.actorUid,
      action: 'CH18_PAYOUT_AFFILIATE',
      entityType: 'affiliate_commission_events',
      entityId: existing.eventCode,
      details: { refCode },
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterEighteenSnapshot(),
      messageFa: `پورسانت همکار ${existing.affiliateCode} با شناسه واریز ${refCode} پرداخت شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      const ev = applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `پورسانت همکار ${ev.affiliateCode} با شناسه واریز ${refCode} پرداخت شد.`,
      };
    }
    throw error;
  }
}

export async function updateMobileAppConfig(params: {
  actorUid: string;
  ipAddress: string;
  payload: unknown;
}): Promise<{ snapshot: ChapterEighteenSnapshot; messageFa: string }> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'MANAGE_SEO_BLOG',
  });
  const parsed = updateMobileConfigSchema.parse(params.payload);
  const fallback = getFallbackStore();
  const now = new Date();

  const applyToFallback = () => {
    fallback.mobileConfig = {
      ...fallback.mobileConfig,
      ...parsed,
      updatedByUid: params.actorUid,
      updatedAt: now.toISOString(),
    };
  };

  try {
    await seedChapterEighteenInDbIfEmpty();
    await db
      .update(mobileAppConfigs)
      .set({
        ...parsed,
        updatedByUid: params.actorUid,
        updatedAt: now,
      })
      .where(eq(mobileAppConfigs.configKey, 'DEFAULT_MOBILE_CONFIG'));

    await recordCh18AuditLog({
      actorUid: params.actorUid,
      action: 'CH18_UPDATE_MOBILE_CONFIG',
      entityType: 'mobile_app_configs',
      entityId: 'DEFAULT_MOBILE_CONFIG',
      details: parsed,
      ipAddress: params.ipAddress,
    });

    return {
      snapshot: await getChapterEighteenSnapshot(),
      messageFa: `تنظیمات API و نسخه‌های اپلیکیشن موبایل (${parsed.androidLatestVersion} / iOS ${parsed.iosLatestVersion}) ذخیره شد.`,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      applyToFallback();
      return {
        snapshot: buildSnapshotFromFallback(fallback),
        messageFa: `تنظیمات API و نسخه‌های اپلیکیشن موبایل (${parsed.androidLatestVersion} / iOS ${parsed.iosLatestVersion}) ذخیره شد.`,
      };
    }
    throw error;
  }
}

export type ChapterEighteenExcelReportType =
  | 'VENDOR_SETTLEMENTS'
  | 'AFFILIATE_COMMISSIONS';

export async function generateChapterEighteenExcelReport(params: {
  actorUid: string;
  ipAddress: string;
  reportType: ChapterEighteenExcelReportType;
}): Promise<{ filename: string; contentXml: string; rowCount: number }> {
  await ensureRbacForChapter18({
    actorUid: params.actorUid,
    permissionCode: 'SETTLE_RMA_WALLET',
  });

  const snap = await getChapterEighteenSnapshot();
  const todayJalali = formatJalaliDate(new Date());

  let sheetNameFa = 'تسویه فروشندگان مارکت‌پلیس';
  let reportTitleFa = 'گزارش دفتر کل مالی چندفروشندگی و کمیسیون دسته‌بندی (فصل ۱۸)';
  let columns: ExcelColumnSpec[] = [];
  let rows: Array<Record<string, string | number | null | undefined>> = [];

  if (params.reportType === 'VENDOR_SETTLEMENTS') {
    columns = [
      { headerFa: 'کد سند', key: 'entryCode', widthPx: 130 },
      { headerFa: 'فروشنده همکار', key: 'vendorNameFa', widthPx: 220 },
      { headerFa: 'شماره سفارش', key: 'orderNumber', widthPx: 130 },
      { headerFa: 'مبلغ ناخالص (تومان)', key: 'grossAmountToman', widthPx: 130, type: 'Number' },
      { headerFa: 'کمیسیون (%)', key: 'commissionRatePercent', widthPx: 100, type: 'Number' },
      { headerFa: 'سهم سکّو (تومان)', key: 'marketplaceCommissionToman', widthPx: 130, type: 'Number' },
      { headerFa: 'کارمزد شاپرک (تومان)', key: 'gatewayFeeToman', widthPx: 120, type: 'Number' },
      { headerFa: 'خالص قابل تسویه فروشنده', key: 'netVendorPayoutToman', widthPx: 150, type: 'Number' },
      { headerFa: 'وضعیت تسویه', key: 'statusFa', widthPx: 170 },
      { headerFa: 'شناسه واریز شبا', key: 'payoutReferenceCode', widthPx: 140 },
    ];
    rows = snap.vendorLedger.map((e) => ({
      entryCode: e.entryCode,
      vendorNameFa: e.vendorNameFa,
      orderNumber: e.orderNumber,
      grossAmountToman: e.grossAmountToman,
      commissionRatePercent: e.commissionRatePercent,
      marketplaceCommissionToman: e.marketplaceCommissionToman,
      gatewayFeeToman: e.gatewayFeeToman,
      netVendorPayoutToman: e.netVendorPayoutToman,
      statusFa: VENDOR_PAYOUT_LABELS_FA[e.payoutStatus],
      payoutReferenceCode: e.payoutReferenceCode || '—',
    }));
  } else {
    sheetNameFa = 'پورسانت همکاری در فروش';
    reportTitleFa = 'گزارش رویدادهای پورسانت Affiliate و گارد ضدخودخریدی (فصل ۱۸)';
    columns = [
      { headerFa: 'کد رویداد', key: 'eventCode', widthPx: 130 },
      { headerFa: 'کد همکار', key: 'affiliateCode', widthPx: 120 },
      { headerFa: 'نام همکار', key: 'partnerNameFa', widthPx: 220 },
      { headerFa: 'سفارش', key: 'orderNumber', widthPx: 130 },
      { headerFa: 'مبلغ سفارش (تومان)', key: 'orderNetAmountToman', widthPx: 140, type: 'Number' },
      { headerFa: 'پورسانت (تومان)', key: 'commissionAmountToman', widthPx: 130, type: 'Number' },
      { headerFa: 'وضعیت تقلب/خودخریدی', key: 'fraudCheckStatus', widthPx: 170 },
      { headerFa: 'وضعیت پرداخت', key: 'statusFa', widthPx: 170 },
      { headerFa: 'شناسه واریز', key: 'payoutReferenceCode', widthPx: 130 },
    ];
    rows = snap.affiliateEvents.map((ev) => ({
      eventCode: ev.eventCode,
      affiliateCode: ev.affiliateCode,
      partnerNameFa: ev.partnerNameFa,
      orderNumber: ev.orderNumber,
      orderNetAmountToman: ev.orderNetAmountToman,
      commissionAmountToman: ev.commissionAmountToman,
      fraudCheckStatus:
        ev.fraudCheckStatus === 'BLOCKED_SELF_REFERRAL'
          ? 'مسدود (خودخریدی)'
          : 'تاییدشده',
      statusFa: AFFILIATE_PAYOUT_LABELS_FA[ev.payoutStatus],
      payoutReferenceCode: ev.payoutReferenceCode || '—',
    }));
  }

  const contentXml = buildRtlExcelXml({
    sheetNameFa,
    reportTitleFa,
    jalaliRangeFa: `تاریخ گزارش: ${todayJalali}`,
    columns,
    rows,
  });

  try {
    await db.insert(adminReportExports).values({
      exportCode: `RPT-18-${String(Date.now()).slice(-7)}`,
      reportType: `CH18_${params.reportType}`,
      exportFormat: 'EXCEL_XLS',
      jalaliDateRangeFa: todayJalali,
      recordCount: rows.length,
      actorUid: params.actorUid,
      summaryFa: reportTitleFa,
    });
  } catch {
    // ادامه در حالت Fallback
  }

  return {
    filename: `fajrgostar-ch18-${params.reportType.toLowerCase()}.xls`,
    contentXml,
    rowCount: rows.length,
  };
}
