import dns from 'node:dns/promises';
import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminReportExports,
  auditLogs,
  competitorMonitorTargets,
  competitorPriceSnapshots,
  competitorUnfairAlerts,
  repricingDrafts,
  repricingRules,
  users,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import {
  buildRtlExcelXml,
  type ExcelColumnSpec,
} from '../../lib/reports/excel-exporter.ts';
import { formatJalaliDate } from '../../lib/jalali.ts';
import {
  computeFloorAndRepriceProposal,
  csvImportSchema,
  extractCompetitorPriceFromHtml,
  isPrivateOrReservedIp,
  manualPriceSnapshotSchema,
  parseCompetitorCsvFeed,
  POSITION_STATUS_LABELS_FA,
  registerTargetSchema,
  repricingRuleUpdateSchema,
  resolveAlertSchema,
  reviewDraftSchema,
  runRepricingEngineSchema,
  scrapeTargetSchema,
  SOURCE_CHANNEL_LABELS_FA,
  STRATEGY_MODE_LABELS_FA,
  validateCompetitorTargetUrl,
  type ChapterSixteenSnapshot,
  type CompetitorMonitorTargetRecord,
  type CompetitorPositionStatus,
  type CompetitorPriceSnapshotRecord,
  type CompetitorSkuComparisonRow,
  type CompetitorSourceChannel,
  type CompetitorUnfairAlertRecord,
  type MonitoredSkuCatalogItem,
  type RepricingDraftRecord,
  type RepricingDraftStatus,
  type RepricingRuleRecord,
  type RepricingStrategyMode,
} from '../../lib/pricing/competitor-repricing-engine.ts';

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
    fullNameFa: 'مدیر قیمت‌گذاری و کانال‌ها (Pricing Manager)',
    roles: ['PRICING_MANAGER'],
    allowedWarehouseIds: [],
  },
  'STAFF-FIN-01': {
    uid: 'STAFF-FIN-01',
    fullNameFa: 'کارشناس مالی و حسابداری',
    roles: ['FINANCE_SPECIALIST'],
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

interface ChapterSixteenFallbackStore {
  catalog: MonitoredSkuCatalogItem[];
  targets: CompetitorMonitorTargetRecord[];
  snapshots: CompetitorPriceSnapshotRecord[];
  rules: RepricingRuleRecord[];
  drafts: RepricingDraftRecord[];
  unfairAlerts: CompetitorUnfairAlertRecord[];
  nextId: number;
}

declare global {
  var _fgChapter16Fallback: ChapterSixteenFallbackStore | undefined;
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

function createInitialFallbackStore(): ChapterSixteenFallbackStore {
  const catalog: MonitoredSkuCatalogItem[] = [
    {
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      titleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      currentPriceToman: 11820000,
      replacementCostToman: 9318400,
      sellableQty: 16,
    },
    {
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      titleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      currentPriceToman: 9100000,
      replacementCostToman: 7155200,
      sellableQty: 11,
    },
    {
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      titleFa: 'چادر کوهنوردی دوپوش ۴ فصل قله (۲ نفره آلومینیومی)',
      currentPriceToman: 14500000,
      replacementCostToman: 11800000,
      sellableQty: 9,
    },
    {
      variantId: 4,
      sku: 'FG-STV-TIT-3500',
      titleFa: 'سرشعله تیتانیومی کوهنوردی ۳۵۰۰ وات فوق‌سبک',
      currentPriceToman: 1850000,
      replacementCostToman: 1414400,
      sellableQty: 24,
    },
    {
      variantId: 5,
      sku: 'FG-BAT-20V-4AH',
      titleFa: 'پک باتری لیتیومی ۲۰ ولت ۴ آمپرساعت (سری صنعتی)',
      currentPriceToman: 2450000,
      replacementCostToman: 1920000,
      sellableQty: 12,
    },
  ];

  const targets: CompetitorMonitorTargetRecord[] = [
    {
      id: 1,
      targetCode: 'TGT-1404-101',
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      sourceChannel: 'TOROB',
      competitorNameFa: 'ترب — ابزار سنتر پایتخت',
      targetUrl: 'https://torob.com/p/fg-drl-20v-pro',
      hostname: 'torob.com',
      priceSelectorHint: '.price-value',
      isDomainApproved: true,
      isActive: true,
      lastScrapedAt: '2026-12-11T09:15:00.000Z',
      lastScrapeStatus: 'SIMULATED',
      createdByUid: 'STAFF-PRICE-01',
      createdAt: '2026-12-08T10:00:00.000Z',
    },
    {
      id: 2,
      targetCode: 'TGT-1404-102',
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      sourceChannel: 'CUSTOM_SITE',
      competitorNameFa: 'فروشگاه ابزارپرو توس (سایت منتخب)',
      targetUrl: 'https://abzar-pro.example.ir/product/drl-20v',
      hostname: 'abzar-pro.example.ir',
      priceSelectorHint: '#final-price',
      isDomainApproved: true,
      isActive: true,
      lastScrapedAt: '2026-12-11T09:20:00.000Z',
      lastScrapeStatus: 'SIMULATED',
      createdByUid: 'STAFF-PRICE-01',
      createdAt: '2026-12-08T10:15:00.000Z',
    },
    {
      id: 3,
      targetCode: 'TGT-1404-103',
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      sourceChannel: 'EMALLS',
      competitorNameFa: 'ایمالز — لیزر مارکت ایران',
      targetUrl: 'https://emalls.ir/Specs/fg-lsr-16l-4d',
      hostname: 'emalls.ir',
      priceSelectorHint: '.emalls-price',
      isDomainApproved: true,
      isActive: true,
      lastScrapedAt: '2026-12-11T09:25:00.000Z',
      lastScrapeStatus: 'SIMULATED',
      createdByUid: 'STAFF-PRICE-01',
      createdAt: '2026-12-08T11:00:00.000Z',
    },
    {
      id: 4,
      targetCode: 'TGT-1404-104',
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      sourceChannel: 'CUSTOM_SITE',
      competitorNameFa: 'کمپ ایران استور (سایت منتخب)',
      targetUrl: 'https://camp-iran.example.ir/items/alpine-tent-4s',
      hostname: 'camp-iran.example.ir',
      priceSelectorHint: '.product_price',
      isDomainApproved: true,
      isActive: true,
      lastScrapedAt: '2026-12-11T09:30:00.000Z',
      lastScrapeStatus: 'SIMULATED',
      createdByUid: 'STAFF-PRICE-01',
      createdAt: '2026-12-09T08:00:00.000Z',
    },
    {
      id: 5,
      targetCode: 'TGT-1404-105',
      variantId: 4,
      sku: 'FG-STV-TIT-3500',
      sourceChannel: 'TOROB',
      competitorNameFa: 'ترب — تجهیزات صعود البرز',
      targetUrl: 'https://torob.com/p/fg-stv-tit-3500',
      hostname: 'torob.com',
      priceSelectorHint: '.price-value',
      isDomainApproved: true,
      isActive: true,
      lastScrapedAt: '2026-12-11T09:35:00.000Z',
      lastScrapeStatus: 'SIMULATED',
      createdByUid: 'STAFF-PRICE-01',
      createdAt: '2026-12-09T09:00:00.000Z',
    },
  ];

  const snapshots: CompetitorPriceSnapshotRecord[] = [
    {
      id: 1,
      snapshotCode: 'SNP-1404-401',
      targetCode: 'TGT-1404-101',
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      sourceChannel: 'TOROB',
      sellerNameFa: 'ابزار سنتر پایتخت (ترب)',
      observedPriceToman: 11590000,
      inStock: true,
      captureMethod: 'URL_SCRAPE',
      scrapeMode: 'SANDBOX_SIMULATED',
      sourceUrl: 'https://torob.com/p/fg-drl-20v-pro',
      capturedByUid: 'STAFF-PRICE-01',
      capturedAt: '2026-12-11T09:15:00.000Z',
    },
    {
      id: 2,
      snapshotCode: 'SNP-1404-402',
      targetCode: 'TGT-1404-102',
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      sourceChannel: 'CUSTOM_SITE',
      sellerNameFa: 'فروشگاه ابزارپرو توس',
      observedPriceToman: 11750000,
      inStock: true,
      captureMethod: 'URL_SCRAPE',
      scrapeMode: 'SANDBOX_SIMULATED',
      sourceUrl: 'https://abzar-pro.example.ir/product/drl-20v',
      capturedByUid: 'STAFF-PRICE-01',
      capturedAt: '2026-12-11T09:20:00.000Z',
    },
    {
      id: 3,
      snapshotCode: 'SNP-1404-403',
      targetCode: 'TGT-1404-103',
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      sourceChannel: 'EMALLS',
      sellerNameFa: 'لیزر مارکت ایران (ایمالز)',
      observedPriceToman: 7490000,
      inStock: true,
      captureMethod: 'URL_SCRAPE',
      scrapeMode: 'SANDBOX_SIMULATED',
      sourceUrl: 'https://emalls.ir/Specs/fg-lsr-16l-4d',
      capturedByUid: 'STAFF-PRICE-01',
      capturedAt: '2026-12-11T09:25:00.000Z',
    },
    {
      id: 4,
      snapshotCode: 'SNP-1404-404',
      targetCode: 'TGT-1404-104',
      variantId: 3,
      sku: 'FG-TNT-ALP-4S',
      sourceChannel: 'CUSTOM_SITE',
      sellerNameFa: 'کمپ ایران استور',
      observedPriceToman: 14950000,
      inStock: true,
      captureMethod: 'URL_SCRAPE',
      scrapeMode: 'SANDBOX_SIMULATED',
      sourceUrl: 'https://camp-iran.example.ir/items/alpine-tent-4s',
      capturedByUid: 'STAFF-PRICE-01',
      capturedAt: '2026-12-11T09:30:00.000Z',
    },
    {
      id: 5,
      snapshotCode: 'SNP-1404-405',
      targetCode: 'TGT-1404-105',
      variantId: 4,
      sku: 'FG-STV-TIT-3500',
      sourceChannel: 'TOROB',
      sellerNameFa: 'تجهیزات صعود البرز (ترب)',
      observedPriceToman: 1850000,
      inStock: true,
      captureMethod: 'URL_SCRAPE',
      scrapeMode: 'SANDBOX_SIMULATED',
      sourceUrl: 'https://torob.com/p/fg-stv-tit-3500',
      capturedByUid: 'STAFF-PRICE-01',
      capturedAt: '2026-12-11T09:35:00.000Z',
    },
  ];

  const rules: RepricingRuleRecord[] = catalog.map((item, idx) => ({
    id: idx + 1,
    variantId: item.variantId,
    sku: item.sku,
    strategyMode: item.variantId === 4 ? 'MATCH_LOWEST' : 'UNDERCUT_FIXED',
    undercutStepToman: item.variantId <= 3 ? 50000 : 20000,
    roundingStepToman: 10000,
    minMarginPercent: 12,
    requireManagerApproval: true,
    ignoreOutOfStockCompetitors: true,
    isActive: true,
    updatedByUid: 'STAFF-PRICE-01',
    updatedAt: '2026-12-10T12:00:00.000Z',
  }));

  const drafts: RepricingDraftRecord[] = [
    {
      id: 1,
      draftCode: 'RPR-1404-701',
      variantId: 1,
      sku: 'FG-DRL-20V-PRO',
      productTitleFa: 'دریل چکشی شارژی ۲۰ ولت براشلس فولاد (دو باتری)',
      currentPriceToman: 11820000,
      lowestCompetitorPriceToman: 11590000,
      lowestCompetitorSourceFa: 'ابزار سنتر پایتخت (ترب)',
      replacementCostToman: 9318400,
      floorPriceToman: 10440000,
      proposedPriceToman: 11540000,
      floorLockTriggered: false,
      status: 'PENDING_APPROVAL',
      reasonFa:
        'تنظیم هوشمند ۵۰,۰۰۰ تومان زیر کمترین قیمت رقیب با حفظ حاشیه سود مجاز.',
      createdByUid: 'STAFF-PRICE-01',
      reviewedByUid: null,
      reviewedAt: null,
      createdAt: '2026-12-11T09:40:00.000Z',
    },
  ];

  const unfairAlerts: CompetitorUnfairAlertRecord[] = [
    {
      id: 1,
      alertCode: 'ALR-1404-901',
      variantId: 2,
      sku: 'FG-LSR-16L-4D',
      productTitleFa: 'تراز لیزری ۱۶ خط ۴ بعدی نور سبز صنعتی',
      competitorSellerFa: 'لیزر مارکت ایران (ایمالز)',
      sourceChannel: 'EMALLS',
      competitorPriceToman: 7490000,
      floorPriceToman: 8020000,
      gapBelowFloorToman: 530000,
      status: 'OPEN',
      noteFa:
        'قیمت رقیب در ایمالز ۵۳۰,۰۰۰ تومان پایین‌تر از خط قرمز کف سود جایگزینی (۱۲٪) است؛ تغییر قیمت روی کف مجاز قفل شد.',
      resolvedByUid: null,
      resolvedAt: null,
      createdAt: '2026-12-11T09:30:00.000Z',
    },
  ];

  return {
    catalog,
    targets,
    snapshots,
    rules,
    drafts,
    unfairAlerts,
    nextId: 500,
  };
}

function getFallbackStore(): ChapterSixteenFallbackStore {
  if (!global._fgChapter16Fallback) {
    global._fgChapter16Fallback = createInitialFallbackStore();
  }
  return global._fgChapter16Fallback;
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
  allowedPermissions: string[]
): Promise<{ staff: FallbackStaffRecord; matchedRole: string }> {
  const staff = await resolveStaffActor(actorUid);
  for (const permissionCode of allowedPermissions) {
    const check = evaluateRbacAccess({
      userRoles: staff.roles,
      allowedWarehouseIds: staff.allowedWarehouseIds,
      permissionCode,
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

async function ensureChapter16SeededInDb() {
  const existing = await db
    .select({ id: repricingRules.id })
    .from(repricingRules)
    .limit(1);
  if (existing.length > 0) return;

  const seed = createInitialFallbackStore();

  for (const t of seed.targets) {
    await db
      .insert(competitorMonitorTargets)
      .values({
        targetCode: t.targetCode,
        variantId: t.variantId,
        sku: t.sku,
        sourceChannel: t.sourceChannel,
        competitorNameFa: t.competitorNameFa,
        targetUrl: t.targetUrl,
        hostname: t.hostname,
        priceSelectorHint: t.priceSelectorHint,
        isDomainApproved: t.isDomainApproved,
        isActive: t.isActive,
        lastScrapedAt: t.lastScrapedAt ? new Date(t.lastScrapedAt) : null,
        lastScrapeStatus: t.lastScrapeStatus,
        createdByUid: t.createdByUid,
      })
      .onConflictDoNothing();
  }

  for (const s of seed.snapshots) {
    await db
      .insert(competitorPriceSnapshots)
      .values({
        snapshotCode: s.snapshotCode,
        targetCode: s.targetCode,
        variantId: s.variantId,
        sku: s.sku,
        sourceChannel: s.sourceChannel,
        sellerNameFa: s.sellerNameFa,
        observedPriceToman: s.observedPriceToman,
        inStock: s.inStock,
        captureMethod: s.captureMethod,
        scrapeMode: s.scrapeMode,
        sourceUrl: s.sourceUrl,
        capturedByUid: s.capturedByUid,
      })
      .onConflictDoNothing();
  }

  for (const r of seed.rules) {
    await db
      .insert(repricingRules)
      .values({
        variantId: r.variantId,
        sku: r.sku,
        strategyMode: r.strategyMode,
        undercutStepToman: r.undercutStepToman,
        roundingStepToman: r.roundingStepToman,
        minMarginPercent: r.minMarginPercent,
        requireManagerApproval: r.requireManagerApproval,
        ignoreOutOfStockCompetitors: r.ignoreOutOfStockCompetitors,
        isActive: r.isActive,
        updatedByUid: r.updatedByUid,
      })
      .onConflictDoNothing();
  }

  for (const d of seed.drafts) {
    await db
      .insert(repricingDrafts)
      .values({
        draftCode: d.draftCode,
        variantId: d.variantId,
        sku: d.sku,
        productTitleFa: d.productTitleFa,
        currentPriceToman: d.currentPriceToman,
        lowestCompetitorPriceToman: d.lowestCompetitorPriceToman,
        lowestCompetitorSourceFa: d.lowestCompetitorSourceFa,
        replacementCostToman: d.replacementCostToman,
        floorPriceToman: d.floorPriceToman,
        proposedPriceToman: d.proposedPriceToman,
        floorLockTriggered: d.floorLockTriggered,
        status: d.status,
        reasonFa: d.reasonFa,
        createdByUid: d.createdByUid,
      })
      .onConflictDoNothing();
  }

  for (const a of seed.unfairAlerts) {
    await db
      .insert(competitorUnfairAlerts)
      .values({
        alertCode: a.alertCode,
        variantId: a.variantId,
        sku: a.sku,
        productTitleFa: a.productTitleFa,
        competitorSellerFa: a.competitorSellerFa,
        sourceChannel: a.sourceChannel,
        competitorPriceToman: a.competitorPriceToman,
        floorPriceToman: a.floorPriceToman,
        gapBelowFloorToman: a.gapBelowFloorToman,
        status: a.status,
        noteFa: a.noteFa,
      })
      .onConflictDoNothing();
  }
}

function buildComparisons(params: {
  catalog: MonitoredSkuCatalogItem[];
  targets: CompetitorMonitorTargetRecord[];
  snapshots: CompetitorPriceSnapshotRecord[];
  rules: RepricingRuleRecord[];
}): CompetitorSkuComparisonRow[] {
  return params.catalog.map((item) => {
    const rule =
      params.rules.find((r) => r.variantId === item.variantId) || {
        id: item.variantId,
        variantId: item.variantId,
        sku: item.sku,
        strategyMode: 'UNDERCUT_FIXED' as RepricingStrategyMode,
        undercutStepToman: 50000,
        roundingStepToman: 10000,
        minMarginPercent: 12,
        requireManagerApproval: true,
        ignoreOutOfStockCompetitors: true,
        isActive: true,
        updatedByUid: 'STAFF-PRICE-01',
        updatedAt: new Date().toISOString(),
      };

    const skuTargets = params.targets.filter(
      (t) => t.variantId === item.variantId && t.isActive
    );
    const skuSnapshots = params.snapshots.filter(
      (s) => s.variantId === item.variantId
    );
    const eligibleSnapshots = skuSnapshots.filter((s) =>
      rule.ignoreOutOfStockCompetitors ? s.inStock : true
    );

    const sortedLowest = [...eligibleSnapshots].sort(
      (a, b) => a.observedPriceToman - b.observedPriceToman
    );
    const lowest = sortedLowest[0] || null;

    const proposal = computeFloorAndRepriceProposal({
      currentPriceToman: item.currentPriceToman,
      replacementCostToman: item.replacementCostToman,
      minMarginPercent: rule.minMarginPercent,
      roundingStepToman: rule.roundingStepToman,
      strategyMode: rule.strategyMode,
      undercutStepToman: rule.undercutStepToman,
      lowestCompetitorPriceToman: lowest ? lowest.observedPriceToman : null,
    });

    const currentMarginPercent =
      item.replacementCostToman > 0
        ? Number(
            (
              ((item.currentPriceToman - item.replacementCostToman) /
                item.replacementCostToman) *
              100
            ).toFixed(1)
          )
        : 0;

    let positionStatus: CompetitorPositionStatus = 'NO_DATA';
    let priceDiffToman: number | null = null;
    let priceDiffPercent: number | null = null;

    if (lowest) {
      priceDiffToman = item.currentPriceToman - lowest.observedPriceToman;
      priceDiffPercent = Number(
        ((priceDiffToman / lowest.observedPriceToman) * 100).toFixed(1)
      );
      if (lowest.observedPriceToman < proposal.floorPriceToman) {
        positionStatus = 'COMPETITOR_BELOW_FLOOR';
      } else if (priceDiffToman < -1000) {
        positionStatus = 'WINNING_CHEAPEST';
      } else if (Math.abs(priceDiffToman) <= 1000) {
        positionStatus = 'PARITY';
      } else {
        positionStatus = 'OVERPRICED';
      }
    }

    return {
      variantId: item.variantId,
      sku: item.sku,
      titleFa: item.titleFa,
      currentPriceToman: item.currentPriceToman,
      replacementCostToman: item.replacementCostToman,
      floorPriceToman: proposal.floorPriceToman,
      currentMarginPercent,
      lowestCompetitorPriceToman: lowest ? lowest.observedPriceToman : null,
      lowestCompetitorSellerFa: lowest ? lowest.sellerNameFa : null,
      lowestCompetitorChannel: lowest ? lowest.sourceChannel : null,
      priceDiffToman,
      priceDiffPercent,
      positionStatus,
      rule,
      targetsCount: skuTargets.length,
      snapshotsCount: skuSnapshots.length,
    };
  });
}

async function assertHostnameResolvesPublicIp(hostname: string) {
  try {
    const records = await dns.lookup(hostname, { all: true });
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error(
          `درخواست مسدود شد (SSRF Guard): دامنه «${hostname}» به آدرس IP غیرعمومی (${rec.address}) اشاره می‌کند.`
        );
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('SSRF Guard')) {
      throw error;
    }
    // در دامنه‌های آزمایشی آفلاین (.example.ir) یا شبکه بسته، خطای DNS مانع ادامه کنترل‌شده نمی‌شود
  }
}

export async function getChapterSixteenSnapshot(): Promise<ChapterSixteenSnapshot> {
  const store = getFallbackStore();

  try {
    await ensureChapter16SeededInDb();
    const [targetRows, snapshotRows, ruleRows, draftRows, alertRows] =
      await Promise.all([
        db
          .select()
          .from(competitorMonitorTargets)
          .orderBy(desc(competitorMonitorTargets.id)),
        db
          .select()
          .from(competitorPriceSnapshots)
          .orderBy(desc(competitorPriceSnapshots.id))
          .limit(60),
        db.select().from(repricingRules).orderBy(repricingRules.variantId),
        db
          .select()
          .from(repricingDrafts)
          .orderBy(desc(repricingDrafts.id))
          .limit(40),
        db
          .select()
          .from(competitorUnfairAlerts)
          .orderBy(desc(competitorUnfairAlerts.id))
          .limit(40),
      ]);

    const targets: CompetitorMonitorTargetRecord[] = targetRows.map((t) => ({
      id: t.id,
      targetCode: t.targetCode,
      variantId: t.variantId,
      sku: t.sku,
      sourceChannel: t.sourceChannel as CompetitorSourceChannel,
      competitorNameFa: t.competitorNameFa,
      targetUrl: t.targetUrl,
      hostname: t.hostname,
      priceSelectorHint: t.priceSelectorHint,
      isDomainApproved: t.isDomainApproved,
      isActive: t.isActive,
      lastScrapedAt: t.lastScrapedAt ? t.lastScrapedAt.toISOString() : null,
      lastScrapeStatus: t.lastScrapeStatus as
        | 'SUCCESS'
        | 'SIMULATED'
        | 'FAILED'
        | 'PENDING',
      createdByUid: t.createdByUid,
      createdAt: t.createdAt.toISOString(),
    }));

    const snapshots: CompetitorPriceSnapshotRecord[] = snapshotRows.map(
      (s) => ({
        id: s.id,
        snapshotCode: s.snapshotCode,
        targetCode: s.targetCode,
        variantId: s.variantId,
        sku: s.sku,
        sourceChannel: s.sourceChannel as CompetitorSourceChannel,
        sellerNameFa: s.sellerNameFa,
        observedPriceToman: s.observedPriceToman,
        inStock: s.inStock,
        captureMethod: s.captureMethod as 'URL_SCRAPE' | 'CSV_FEED' | 'MANUAL',
        scrapeMode: s.scrapeMode as
          | 'LIVE_FETCH'
          | 'SANDBOX_SIMULATED'
          | 'FEED_IMPORT',
        sourceUrl: s.sourceUrl,
        capturedByUid: s.capturedByUid,
        capturedAt: s.capturedAt.toISOString(),
      })
    );

    const rules: RepricingRuleRecord[] = ruleRows.map((r) => ({
      id: r.id,
      variantId: r.variantId,
      sku: r.sku,
      strategyMode: r.strategyMode as RepricingStrategyMode,
      undercutStepToman: r.undercutStepToman,
      roundingStepToman: r.roundingStepToman,
      minMarginPercent: r.minMarginPercent,
      requireManagerApproval: r.requireManagerApproval,
      ignoreOutOfStockCompetitors: r.ignoreOutOfStockCompetitors,
      isActive: r.isActive,
      updatedByUid: r.updatedByUid,
      updatedAt: r.updatedAt.toISOString(),
    }));

    const drafts: RepricingDraftRecord[] = draftRows.map((d) => ({
      id: d.id,
      draftCode: d.draftCode,
      variantId: d.variantId,
      sku: d.sku,
      productTitleFa: d.productTitleFa,
      currentPriceToman: d.currentPriceToman,
      lowestCompetitorPriceToman: d.lowestCompetitorPriceToman,
      lowestCompetitorSourceFa: d.lowestCompetitorSourceFa,
      replacementCostToman: d.replacementCostToman,
      floorPriceToman: d.floorPriceToman,
      proposedPriceToman: d.proposedPriceToman,
      floorLockTriggered: d.floorLockTriggered,
      status: d.status as RepricingDraftStatus,
      reasonFa: d.reasonFa,
      createdByUid: d.createdByUid,
      reviewedByUid: d.reviewedByUid,
      reviewedAt: d.reviewedAt ? d.reviewedAt.toISOString() : null,
      createdAt: d.createdAt.toISOString(),
    }));

    const unfairAlerts: CompetitorUnfairAlertRecord[] = alertRows.map((a) => ({
      id: a.id,
      alertCode: a.alertCode,
      variantId: a.variantId,
      sku: a.sku,
      productTitleFa: a.productTitleFa,
      competitorSellerFa: a.competitorSellerFa,
      sourceChannel: a.sourceChannel as CompetitorSourceChannel,
      competitorPriceToman: a.competitorPriceToman,
      floorPriceToman: a.floorPriceToman,
      gapBelowFloorToman: a.gapBelowFloorToman,
      status: a.status as 'OPEN' | 'ACKNOWLEDGED' | 'DISMISSED',
      noteFa: a.noteFa,
      resolvedByUid: a.resolvedByUid,
      resolvedAt: a.resolvedAt ? a.resolvedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
    }));

    const approvedCustomDomains = Array.from(
      new Set(
        targets
          .filter((t) => t.sourceChannel === 'CUSTOM_SITE' && t.isDomainApproved)
          .map((t) => t.hostname)
      )
    );

    return {
      catalog: [...store.catalog],
      comparisons: buildComparisons({
        catalog: store.catalog,
        targets,
        snapshots,
        rules,
      }),
      targets,
      snapshots,
      drafts,
      unfairAlerts,
      approvedCustomDomains,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const approvedCustomDomains = Array.from(
    new Set(
      store.targets
        .filter((t) => t.sourceChannel === 'CUSTOM_SITE' && t.isDomainApproved)
        .map((t) => t.hostname)
    )
  );

  return {
    catalog: [...store.catalog],
    comparisons: buildComparisons({
      catalog: store.catalog,
      targets: store.targets,
      snapshots: store.snapshots,
      rules: store.rules,
    }),
    targets: [...store.targets],
    snapshots: [...store.snapshots],
    drafts: [...store.drafts],
    unfairAlerts: [...store.unfairAlerts],
    approvedCustomDomains,
  };
}

async function maybeCreateUnfairAlert(params: {
  variantId: number;
  sellerNameFa: string;
  sourceChannel: CompetitorSourceChannel;
  observedPriceToman: number;
}) {
  const store = getFallbackStore();
  const item = store.catalog.find((c) => c.variantId === params.variantId);
  if (!item) return;

  const snap = await getChapterSixteenSnapshot();
  const compRow = snap.comparisons.find((c) => c.variantId === params.variantId);
  const floorPriceToman = compRow
    ? compRow.floorPriceToman
    : Math.ceil((item.replacementCostToman * 1.12) / 10000) * 10000;

  if (params.observedPriceToman >= floorPriceToman) return;

  const gapBelowFloorToman = floorPriceToman - params.observedPriceToman;
  const alertCode = `ALR-1404-${Date.now().toString().slice(-5)}`;
  const noteFa = `قیمت مشاهده‌شده رقیب «${params.sellerNameFa}» (${params.observedPriceToman.toLocaleString('fa-IR')} تومان) به میزان ${gapBelowFloorToman.toLocaleString('fa-IR')} تومان زیر کف سود جایگزینی است.`;

  try {
    await ensureChapter16SeededInDb();
    await db.insert(competitorUnfairAlerts).values({
      alertCode,
      variantId: item.variantId,
      sku: item.sku,
      productTitleFa: item.titleFa,
      competitorSellerFa: params.sellerNameFa,
      sourceChannel: params.sourceChannel,
      competitorPriceToman: params.observedPriceToman,
      floorPriceToman,
      gapBelowFloorToman,
      status: 'OPEN',
      noteFa,
    });
    return;
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  store.unfairAlerts.unshift({
    id: store.nextId++,
    alertCode,
    variantId: item.variantId,
    sku: item.sku,
    productTitleFa: item.titleFa,
    competitorSellerFa: params.sellerNameFa,
    sourceChannel: params.sourceChannel,
    competitorPriceToman: params.observedPriceToman,
    floorPriceToman,
    gapBelowFloorToman,
    status: 'OPEN',
    noteFa,
    resolvedByUid: null,
    resolvedAt: null,
    createdAt: new Date().toISOString(),
  });
}

export async function registerCompetitorTarget(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ target: CompetitorMonitorTargetRecord; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
  ]);
  const parsed = registerTargetSchema.parse(params.payload);
  const store = getFallbackStore();

  const item = store.catalog.find((c) => c.variantId === parsed.variantId);
  if (!item) {
    throw new Error(`کالای شماره #${parsed.variantId} یافت نشد.`);
  }

  const urlCheck = validateCompetitorTargetUrl({
    rawUrl: parsed.targetUrl,
    sourceChannel: parsed.sourceChannel,
    allowUnregisteredCustomHostForRegistration: true,
  });
  if (!urlCheck.valid || !urlCheck.normalizedUrl || !urlCheck.hostname) {
    throw new Error(urlCheck.reasonFa || 'آدرس هدف پایش معتبر نیست.');
  }

  await assertHostnameResolvesPublicIp(urlCheck.hostname);

  const targetCode = `TGT-1404-${Date.now().toString().slice(-5)}`;

  try {
    await ensureChapter16SeededInDb();
    const [inserted] = await db
      .insert(competitorMonitorTargets)
      .values({
        targetCode,
        variantId: item.variantId,
        sku: item.sku,
        sourceChannel: parsed.sourceChannel,
        competitorNameFa: parsed.competitorNameFa,
        targetUrl: urlCheck.normalizedUrl,
        hostname: urlCheck.hostname,
        priceSelectorHint: parsed.priceSelectorHint,
        isDomainApproved: true,
        isActive: true,
        lastScrapeStatus: 'PENDING',
        createdByUid: staff.uid,
      })
      .returning();

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH16_REGISTER_COMPETITOR_TARGET',
      entityType: 'competitor_monitor_targets',
      entityId: inserted.targetCode,
      ipAddress: params.ipAddress,
      diffJson: {
        sku: item.sku,
        hostname: urlCheck.hostname,
        sourceChannel: parsed.sourceChannel,
      },
    });

    return {
      target: {
        id: inserted.id,
        targetCode: inserted.targetCode,
        variantId: inserted.variantId,
        sku: inserted.sku,
        sourceChannel: inserted.sourceChannel as CompetitorSourceChannel,
        competitorNameFa: inserted.competitorNameFa,
        targetUrl: inserted.targetUrl,
        hostname: inserted.hostname,
        priceSelectorHint: inserted.priceSelectorHint,
        isDomainApproved: inserted.isDomainApproved,
        isActive: inserted.isActive,
        lastScrapedAt: null,
        lastScrapeStatus: 'PENDING',
        createdByUid: inserted.createdByUid,
        createdAt: inserted.createdAt.toISOString(),
      },
      messageFa: `لینک پایش «${parsed.competitorNameFa}» روی دامنه تاییدشده ${urlCheck.hostname} ثبت شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const record: CompetitorMonitorTargetRecord = {
    id: store.nextId++,
    targetCode,
    variantId: item.variantId,
    sku: item.sku,
    sourceChannel: parsed.sourceChannel,
    competitorNameFa: parsed.competitorNameFa,
    targetUrl: urlCheck.normalizedUrl,
    hostname: urlCheck.hostname,
    priceSelectorHint: parsed.priceSelectorHint,
    isDomainApproved: true,
    isActive: true,
    lastScrapedAt: null,
    lastScrapeStatus: 'PENDING',
    createdByUid: staff.uid,
    createdAt: new Date().toISOString(),
  };
  store.targets.unshift(record);

  return {
    target: record,
    messageFa: `لینک پایش «${parsed.competitorNameFa}» روی دامنه تاییدشده ${urlCheck.hostname} ثبت شد.`,
  };
}

export async function scrapeCompetitorTarget(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ snapshot: CompetitorPriceSnapshotRecord; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
  ]);
  const parsed = scrapeTargetSchema.parse(params.payload);
  const store = getFallbackStore();
  const currentSnap = await getChapterSixteenSnapshot();

  const target = currentSnap.targets.find(
    (t) => t.targetCode === parsed.targetCode
  );
  if (!target) {
    throw new Error(`هدف پایش با کد «${parsed.targetCode}» یافت نشد.`);
  }

  const urlCheck = validateCompetitorTargetUrl({
    rawUrl: target.targetUrl,
    sourceChannel: target.sourceChannel as 'TOROB' | 'EMALLS' | 'CUSTOM_SITE',
    approvedCustomDomains: currentSnap.approvedCustomDomains,
  });
  if (!urlCheck.valid || !urlCheck.normalizedUrl || !urlCheck.hostname) {
    throw new Error(urlCheck.reasonFa || 'آدرس هدف اسکرپ نامعتبر است.');
  }

  await assertHostnameResolvesPublicIp(urlCheck.hostname);

  const item = store.catalog.find((c) => c.variantId === target.variantId);
  let observedPriceToman = 0;
  let inStock = true;
  let scrapeMode: 'LIVE_FETCH' | 'SANDBOX_SIMULATED' = 'SANDBOX_SIMULATED';
  let matchedNote = '';

  if (parsed.simulatedHtml && parsed.simulatedHtml.trim()) {
    const ext = extractCompetitorPriceFromHtml(
      parsed.simulatedHtml,
      target.priceSelectorHint
    );
    if (!ext.found || !ext.priceToman) {
      throw new Error(
        'ساختار HTML دریافتی فاقد قیمت معتبر (JSON-LD، متاتگ قیمت یا انتخابگر معرفی‌شده) بود.'
      );
    }
    observedPriceToman = ext.priceToman;
    inStock = ext.inStock;
    scrapeMode = 'SANDBOX_SIMULATED';
    matchedNote = `استخراج آزمایشی (${ext.matchedStrategy})`;
  } else {
    let liveExtracted = false;
    try {
      const res = await fetch(urlCheck.normalizedUrl, {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
        headers: {
          'User-Agent': 'FooladGholleh-PriceMonitor/1.0',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (res.ok) {
        const html = await res.text();
        const ext = extractCompetitorPriceFromHtml(
          html,
          target.priceSelectorHint
        );
        if (ext.found && ext.priceToman) {
          observedPriceToman = ext.priceToman;
          inStock = ext.inStock;
          scrapeMode = 'LIVE_FETCH';
          matchedNote = `اسکرپ زنده از سایت (${ext.matchedStrategy})`;
          liveExtracted = true;
        }
      }
    } catch {
      // ادامه به کنترل حالت پیش‌نمایش
    }

    if (!liveExtracted) {
      const isSeededDemoHost =
        urlCheck.hostname.endsWith('.example.ir') ||
        urlCheck.hostname === 'torob.com' ||
        urlCheck.hostname === 'emalls.ir';
      if (!isSeededDemoHost) {
        throw new Error(
          `دریافت یا استخراج خودکار قیمت از «${urlCheck.hostname}» ناموفق بود. انتخابگر قیمت (CSS Selector) را بررسی کنید یا HTML نمونه / CSV ثبت نمایید.`
        );
      }
      const base = item?.currentPriceToman ?? 10000000;
      const offset =
        target.sourceChannel === 'TOROB'
          ? -180000
          : target.sourceChannel === 'EMALLS'
            ? -260000
            : -90000;
      observedPriceToman = Math.max(100000, base + offset);
      inStock = true;
      scrapeMode = 'SANDBOX_SIMULATED';
      matchedNote = 'شبیه‌ساز پایش لینک در محیط پیش‌نمایش';
    }
  }

  const snapshotCode = `SNP-1404-${Date.now().toString().slice(-5)}`;
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();

  await maybeCreateUnfairAlert({
    variantId: target.variantId,
    sellerNameFa: target.competitorNameFa,
    sourceChannel: target.sourceChannel,
    observedPriceToman,
  });

  try {
    await ensureChapter16SeededInDb();
    const [inserted] = await db
      .insert(competitorPriceSnapshots)
      .values({
        snapshotCode,
        targetCode: target.targetCode,
        variantId: target.variantId,
        sku: target.sku,
        sourceChannel: target.sourceChannel,
        sellerNameFa: target.competitorNameFa,
        observedPriceToman,
        inStock,
        captureMethod: 'URL_SCRAPE',
        scrapeMode,
        sourceUrl: target.targetUrl,
        capturedByUid: staff.uid,
      })
      .returning();

    await db
      .update(competitorMonitorTargets)
      .set({
        lastScrapedAt: nowDate,
        lastScrapeStatus: scrapeMode === 'LIVE_FETCH' ? 'SUCCESS' : 'SIMULATED',
      })
      .where(eq(competitorMonitorTargets.targetCode, target.targetCode));

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH16_SCRAPE_COMPETITOR_TARGET',
      entityType: 'competitor_price_snapshots',
      entityId: inserted.snapshotCode,
      ipAddress: params.ipAddress,
      diffJson: {
        targetCode: target.targetCode,
        observedPriceToman,
        scrapeMode,
      },
    });

    return {
      snapshot: {
        id: inserted.id,
        snapshotCode: inserted.snapshotCode,
        targetCode: inserted.targetCode,
        variantId: inserted.variantId,
        sku: inserted.sku,
        sourceChannel: inserted.sourceChannel as CompetitorSourceChannel,
        sellerNameFa: inserted.sellerNameFa,
        observedPriceToman: inserted.observedPriceToman,
        inStock: inserted.inStock,
        captureMethod: 'URL_SCRAPE',
        scrapeMode,
        sourceUrl: inserted.sourceUrl,
        capturedByUid: inserted.capturedByUid,
        capturedAt: inserted.capturedAt.toISOString(),
      },
      messageFa: `قیمت رقیب «${target.competitorNameFa}» (${observedPriceToman.toLocaleString('fa-IR')} تومان) از طریق ${matchedNote} ثبت شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const snapshotRecord: CompetitorPriceSnapshotRecord = {
    id: store.nextId++,
    snapshotCode,
    targetCode: target.targetCode,
    variantId: target.variantId,
    sku: target.sku,
    sourceChannel: target.sourceChannel,
    sellerNameFa: target.competitorNameFa,
    observedPriceToman,
    inStock,
    captureMethod: 'URL_SCRAPE',
    scrapeMode,
    sourceUrl: target.targetUrl,
    capturedByUid: staff.uid,
    capturedAt: nowIso,
  };
  store.snapshots.unshift(snapshotRecord);
  const tIdx = store.targets.findIndex(
    (t) => t.targetCode === target.targetCode
  );
  if (tIdx >= 0) {
    store.targets[tIdx].lastScrapedAt = nowIso;
    store.targets[tIdx].lastScrapeStatus =
      scrapeMode === 'LIVE_FETCH' ? 'SUCCESS' : 'SIMULATED';
  }

  return {
    snapshot: snapshotRecord,
    messageFa: `قیمت رقیب «${target.competitorNameFa}» (${observedPriceToman.toLocaleString('fa-IR')} تومان) از طریق ${matchedNote} ثبت شد.`,
  };
}

export async function recordManualCompetitorPrice(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ snapshot: CompetitorPriceSnapshotRecord; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
  ]);
  const parsed = manualPriceSnapshotSchema.parse(params.payload);
  const store = getFallbackStore();

  const item = store.catalog.find((c) => c.variantId === parsed.variantId);
  if (!item) {
    throw new Error(`کالای شماره #${parsed.variantId} یافت نشد.`);
  }

  const snapshotCode = `SNP-MAN-${Date.now().toString().slice(-5)}`;
  await maybeCreateUnfairAlert({
    variantId: item.variantId,
    sellerNameFa: parsed.sellerNameFa,
    sourceChannel: parsed.sourceChannel,
    observedPriceToman: parsed.observedPriceToman,
  });

  try {
    await ensureChapter16SeededInDb();
    const [inserted] = await db
      .insert(competitorPriceSnapshots)
      .values({
        snapshotCode,
        targetCode: 'MANUAL-ENTRY',
        variantId: item.variantId,
        sku: item.sku,
        sourceChannel: parsed.sourceChannel,
        sellerNameFa: parsed.sellerNameFa,
        observedPriceToman: parsed.observedPriceToman,
        inStock: parsed.inStock,
        captureMethod: 'MANUAL',
        scrapeMode: 'FEED_IMPORT',
        sourceUrl: '',
        capturedByUid: staff.uid,
      })
      .returning();

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH16_RECORD_MANUAL_COMPETITOR_PRICE',
      entityType: 'competitor_price_snapshots',
      entityId: inserted.snapshotCode,
      ipAddress: params.ipAddress,
      diffJson: {
        sku: item.sku,
        observedPriceToman: parsed.observedPriceToman,
      },
    });

    return {
      snapshot: {
        id: inserted.id,
        snapshotCode: inserted.snapshotCode,
        targetCode: inserted.targetCode,
        variantId: inserted.variantId,
        sku: inserted.sku,
        sourceChannel: inserted.sourceChannel as CompetitorSourceChannel,
        sellerNameFa: inserted.sellerNameFa,
        observedPriceToman: inserted.observedPriceToman,
        inStock: inserted.inStock,
        captureMethod: 'MANUAL',
        scrapeMode: 'FEED_IMPORT',
        sourceUrl: '',
        capturedByUid: inserted.capturedByUid,
        capturedAt: inserted.capturedAt.toISOString(),
      },
      messageFa: `مشاهده قیمتی رقیب «${parsed.sellerNameFa}» (${parsed.observedPriceToman.toLocaleString('fa-IR')} تومان) برای ${item.sku} ثبت شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const record: CompetitorPriceSnapshotRecord = {
    id: store.nextId++,
    snapshotCode,
    targetCode: 'MANUAL-ENTRY',
    variantId: item.variantId,
    sku: item.sku,
    sourceChannel: parsed.sourceChannel,
    sellerNameFa: parsed.sellerNameFa,
    observedPriceToman: parsed.observedPriceToman,
    inStock: parsed.inStock,
    captureMethod: 'MANUAL',
    scrapeMode: 'FEED_IMPORT',
    sourceUrl: '',
    capturedByUid: staff.uid,
    capturedAt: new Date().toISOString(),
  };
  store.snapshots.unshift(record);

  return {
    snapshot: record,
    messageFa: `مشاهده قیمتی رقیب «${parsed.sellerNameFa}» (${parsed.observedPriceToman.toLocaleString('fa-IR')} تومان) برای ${item.sku} ثبت شد.`,
  };
}

export async function importCompetitorCsvFeed(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ importedCount: number; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
  ]);
  const parsed = csvImportSchema.parse(params.payload);
  const rows = parseCompetitorCsvFeed(parsed.csvText);
  if (rows.length === 0) {
    throw new Error(
      'هیچ ردیف معتبری با فرمت sku,channel,seller,price,inStock در متن CSV یافت نشد.'
    );
  }

  const store = getFallbackStore();
  let importedCount = 0;

  for (const row of rows) {
    const item = store.catalog.find((c) => c.sku === row.sku);
    if (!item) continue;

    await maybeCreateUnfairAlert({
      variantId: item.variantId,
      sellerNameFa: row.sellerNameFa,
      sourceChannel: row.sourceChannel,
      observedPriceToman: row.observedPriceToman,
    });

    const snapshotCode = `SNP-CSV-${Date.now().toString().slice(-4)}${row.rowNumber}`;
    try {
      await ensureChapter16SeededInDb();
      await db.insert(competitorPriceSnapshots).values({
        snapshotCode,
        targetCode: 'CSV-FEED',
        variantId: item.variantId,
        sku: item.sku,
        sourceChannel: row.sourceChannel,
        sellerNameFa: row.sellerNameFa,
        observedPriceToman: row.observedPriceToman,
        inStock: row.inStock,
        captureMethod: 'CSV_FEED',
        scrapeMode: 'FEED_IMPORT',
        sourceUrl: '',
        capturedByUid: staff.uid,
      });
    } catch (error) {
      if (!isDatabaseConnectivityError(error)) {
        throw error;
      }
      store.snapshots.unshift({
        id: store.nextId++,
        snapshotCode,
        targetCode: 'CSV-FEED',
        variantId: item.variantId,
        sku: item.sku,
        sourceChannel: row.sourceChannel,
        sellerNameFa: row.sellerNameFa,
        observedPriceToman: row.observedPriceToman,
        inStock: row.inStock,
        captureMethod: 'CSV_FEED',
        scrapeMode: 'FEED_IMPORT',
        sourceUrl: '',
        capturedByUid: staff.uid,
        capturedAt: new Date().toISOString(),
      });
    }
    importedCount += 1;
  }

  if (importedCount === 0) {
    throw new Error('کد کالاهای (SKU) موجود در فید با کاتالوگ فروشگاه مطابقت نداشت.');
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'CH16_IMPORT_COMPETITOR_CSV',
    entityType: 'competitor_price_snapshots',
    entityId: `CSV-BATCH-${importedCount}`,
    ipAddress: params.ipAddress,
    diffJson: { importedCount },
  });

  return {
    importedCount,
    messageFa: `${importedCount} ردیف قیمت رقیب از فید CSV با موفقیت در پایش بازار ثبت شد.`,
  };
}

export async function updateRepricingRule(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ rule: RepricingRuleRecord; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
  ]);
  const parsed = repricingRuleUpdateSchema.parse(params.payload);
  const store = getFallbackStore();

  const item = store.catalog.find((c) => c.variantId === parsed.variantId);
  if (!item) {
    throw new Error(`کالای شماره #${parsed.variantId} یافت نشد.`);
  }

  const nowIso = new Date().toISOString();

  try {
    await ensureChapter16SeededInDb();
    await db
      .insert(repricingRules)
      .values({
        variantId: item.variantId,
        sku: item.sku,
        strategyMode: parsed.strategyMode,
        undercutStepToman: parsed.undercutStepToman,
        roundingStepToman: parsed.roundingStepToman,
        minMarginPercent: parsed.minMarginPercent,
        requireManagerApproval: parsed.requireManagerApproval,
        ignoreOutOfStockCompetitors: parsed.ignoreOutOfStockCompetitors,
        isActive: parsed.isActive,
        updatedByUid: staff.uid,
      })
      .onConflictDoUpdate({
        target: repricingRules.variantId,
        set: {
          strategyMode: parsed.strategyMode,
          undercutStepToman: parsed.undercutStepToman,
          roundingStepToman: parsed.roundingStepToman,
          minMarginPercent: parsed.minMarginPercent,
          requireManagerApproval: parsed.requireManagerApproval,
          ignoreOutOfStockCompetitors: parsed.ignoreOutOfStockCompetitors,
          isActive: parsed.isActive,
          updatedByUid: staff.uid,
          updatedAt: new Date(),
        },
      });

    const [row] = await db
      .select()
      .from(repricingRules)
      .where(eq(repricingRules.variantId, item.variantId))
      .limit(1);

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH16_UPDATE_REPRICING_RULE',
      entityType: 'repricing_rules',
      entityId: item.sku,
      ipAddress: params.ipAddress,
      diffJson: parsed,
    });

    return {
      rule: {
        id: row.id,
        variantId: row.variantId,
        sku: row.sku,
        strategyMode: row.strategyMode as RepricingStrategyMode,
        undercutStepToman: row.undercutStepToman,
        roundingStepToman: row.roundingStepToman,
        minMarginPercent: row.minMarginPercent,
        requireManagerApproval: row.requireManagerApproval,
        ignoreOutOfStockCompetitors: row.ignoreOutOfStockCompetitors,
        isActive: row.isActive,
        updatedByUid: row.updatedByUid,
        updatedAt: row.updatedAt.toISOString(),
      },
      messageFa: `قانون Repricing برای «${item.sku}» (${STRATEGY_MODE_LABELS_FA[parsed.strategyMode]}، حداقل سود ${parsed.minMarginPercent}٪) ذخیره شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const idx = store.rules.findIndex((r) => r.variantId === item.variantId);
  const updatedRule: RepricingRuleRecord = {
    id: idx >= 0 ? store.rules[idx].id : store.nextId++,
    variantId: item.variantId,
    sku: item.sku,
    strategyMode: parsed.strategyMode,
    undercutStepToman: parsed.undercutStepToman,
    roundingStepToman: parsed.roundingStepToman,
    minMarginPercent: parsed.minMarginPercent,
    requireManagerApproval: parsed.requireManagerApproval,
    ignoreOutOfStockCompetitors: parsed.ignoreOutOfStockCompetitors,
    isActive: parsed.isActive,
    updatedByUid: staff.uid,
    updatedAt: nowIso,
  };
  if (idx >= 0) {
    store.rules[idx] = updatedRule;
  } else {
    store.rules.push(updatedRule);
  }

  return {
    rule: updatedRule,
    messageFa: `قانون Repricing برای «${item.sku}» (${STRATEGY_MODE_LABELS_FA[parsed.strategyMode]}، حداقل سود ${parsed.minMarginPercent}٪) ذخیره شد.`,
  };
}

export async function runRepricingEngineCreateDrafts(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{
  createdDraftsCount: number;
  autoAppliedCount: number;
  floorLockedCount: number;
  messageFa: string;
}> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
  ]);
  const parsed = runRepricingEngineSchema.parse(params.payload);
  const store = getFallbackStore();
  const snap = await getChapterSixteenSnapshot();

  const rows = parsed.variantId
    ? snap.comparisons.filter((c) => c.variantId === parsed.variantId)
    : snap.comparisons;

  let createdDraftsCount = 0;
  let autoAppliedCount = 0;
  let floorLockedCount = 0;

  for (const comp of rows) {
    if (!comp.rule.isActive || comp.lowestCompetitorPriceToman === null) {
      continue;
    }

    const proposal = computeFloorAndRepriceProposal({
      currentPriceToman: comp.currentPriceToman,
      replacementCostToman: comp.replacementCostToman,
      minMarginPercent: comp.rule.minMarginPercent,
      roundingStepToman: comp.rule.roundingStepToman,
      strategyMode: comp.rule.strategyMode,
      undercutStepToman: comp.rule.undercutStepToman,
      lowestCompetitorPriceToman: comp.lowestCompetitorPriceToman,
    });

    if (proposal.floorLockTriggered) {
      floorLockedCount += 1;
    }

    if (proposal.proposedPriceToman === comp.currentPriceToman) {
      continue;
    }

    // جلوگیری از ساخت پیش‌نویس تکراری برای قیمت پیشنهادی یکسان
    const alreadyPending = snap.drafts.some(
      (d) =>
        d.variantId === comp.variantId &&
        d.status === 'PENDING_APPROVAL' &&
        d.proposedPriceToman === proposal.proposedPriceToman
    );
    if (alreadyPending) continue;

    const shouldAutoApply =
      parsed.autoApplyWhenUnlockedAndNoApproval &&
      !comp.rule.requireManagerApproval &&
      !proposal.floorLockTriggered;

    const status: RepricingDraftStatus = shouldAutoApply
      ? 'APPLIED'
      : 'PENDING_APPROVAL';
    const draftCode = `RPR-1404-${Date.now().toString().slice(-4)}${comp.variantId}`;
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();

    if (shouldAutoApply) {
      const catItem = store.catalog.find((c) => c.variantId === comp.variantId);
      if (catItem) {
        catItem.currentPriceToman = proposal.proposedPriceToman;
      }
      autoAppliedCount += 1;
    } else {
      createdDraftsCount += 1;
    }

    try {
      await ensureChapter16SeededInDb();
      await db.insert(repricingDrafts).values({
        draftCode,
        variantId: comp.variantId,
        sku: comp.sku,
        productTitleFa: comp.titleFa,
        currentPriceToman: comp.currentPriceToman,
        lowestCompetitorPriceToman: comp.lowestCompetitorPriceToman,
        lowestCompetitorSourceFa:
          comp.lowestCompetitorSellerFa || 'فروشنده رقیب',
        replacementCostToman: comp.replacementCostToman,
        floorPriceToman: proposal.floorPriceToman,
        proposedPriceToman: proposal.proposedPriceToman,
        floorLockTriggered: proposal.floorLockTriggered,
        status,
        reasonFa: proposal.reasonFa,
        createdByUid: staff.uid,
        reviewedByUid: shouldAutoApply ? staff.uid : null,
        reviewedAt: shouldAutoApply ? nowDate : null,
      });
    } catch (error) {
      if (!isDatabaseConnectivityError(error)) {
        throw error;
      }
      store.drafts.unshift({
        id: store.nextId++,
        draftCode,
        variantId: comp.variantId,
        sku: comp.sku,
        productTitleFa: comp.titleFa,
        currentPriceToman: comp.currentPriceToman,
        lowestCompetitorPriceToman: comp.lowestCompetitorPriceToman,
        lowestCompetitorSourceFa:
          comp.lowestCompetitorSellerFa || 'فروشنده رقیب',
        replacementCostToman: comp.replacementCostToman,
        floorPriceToman: proposal.floorPriceToman,
        proposedPriceToman: proposal.proposedPriceToman,
        floorLockTriggered: proposal.floorLockTriggered,
        status,
        reasonFa: proposal.reasonFa,
        createdByUid: staff.uid,
        reviewedByUid: shouldAutoApply ? staff.uid : null,
        reviewedAt: shouldAutoApply ? nowIso : null,
        createdAt: nowIso,
      });
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action: 'CH16_RUN_REPRICING_ENGINE',
    entityType: 'repricing_drafts',
    entityId: parsed.variantId ? `VAR-${parsed.variantId}` : 'ALL_SKUS',
    ipAddress: params.ipAddress,
    diffJson: { createdDraftsCount, autoAppliedCount, floorLockedCount },
  });

  return {
    createdDraftsCount,
    autoAppliedCount,
    floorLockedCount,
    messageFa:
      createdDraftsCount + autoAppliedCount > 0
        ? `موتور Repricing اجرا شد: ${createdDraftsCount} پیش‌نویس در صف تایید مدیر، ${autoAppliedCount} تغییر خودکار اعمال‌شده، و ${floorLockedCount} مورد قفل‌شده در خط قرمز کف سود.`
        : `قیمت‌های فعلی با قوانین رقابت و کف سود هماهنگ هستند (${floorLockedCount} مورد در کف سود قفل باقی ماند).`,
  };
}

export async function reviewRepricingDraft(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ draft: RepricingDraftRecord; messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
  ]);
  const parsed = reviewDraftSchema.parse(params.payload);
  const store = getFallbackStore();
  const snap = await getChapterSixteenSnapshot();

  const draft = snap.drafts.find((d) => d.draftCode === parsed.draftCode);
  if (!draft) {
    throw new Error(`پیش‌نویس تغییر قیمت «${parsed.draftCode}» یافت نشد.`);
  }
  if (draft.status !== 'PENDING_APPROVAL') {
    throw new Error(
      `پیش‌نویس «${parsed.draftCode}» پیش‌تر تعیین تکلیف شده است.`
    );
  }

  if (
    parsed.decision === 'APPROVE' &&
    draft.proposedPriceToman < draft.floorPriceToman
  ) {
    throw new Error(
      `قفل سخت کف سود: قیمت پیشنهادی (${draft.proposedPriceToman.toLocaleString('fa-IR')}) کمتر از کف سود مجاز (${draft.floorPriceToman.toLocaleString('fa-IR')}) است.`
    );
  }

  const nextStatus: RepricingDraftStatus =
    parsed.decision === 'APPROVE' ? 'APPLIED' : 'REJECTED';
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();

  if (nextStatus === 'APPLIED') {
    const catItem = store.catalog.find((c) => c.variantId === draft.variantId);
    if (catItem) {
      catItem.currentPriceToman = draft.proposedPriceToman;
    }
  }

  try {
    await ensureChapter16SeededInDb();
    await db
      .update(repricingDrafts)
      .set({
        status: nextStatus,
        reviewedByUid: staff.uid,
        reviewedAt: nowDate,
      })
      .where(eq(repricingDrafts.draftCode, draft.draftCode));
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
    const idx = store.drafts.findIndex((d) => d.draftCode === draft.draftCode);
    if (idx >= 0) {
      store.drafts[idx].status = nextStatus;
      store.drafts[idx].reviewedByUid = staff.uid;
      store.drafts[idx].reviewedAt = nowIso;
    }
  }

  await writeAuditLogSafely({
    actorUid: staff.uid,
    actorRole: matchedRole,
    action:
      nextStatus === 'APPLIED'
        ? 'CH16_APPROVE_REPRICING_DRAFT'
        : 'CH16_REJECT_REPRICING_DRAFT',
    entityType: 'repricing_drafts',
    entityId: draft.draftCode,
    ipAddress: params.ipAddress,
    diffJson: {
      sku: draft.sku,
      oldPriceToman: draft.currentPriceToman,
      proposedPriceToman: draft.proposedPriceToman,
      status: nextStatus,
    },
  });

  return {
    draft: {
      ...draft,
      status: nextStatus,
      reviewedByUid: staff.uid,
      reviewedAt: nowIso,
    },
    messageFa:
      nextStatus === 'APPLIED'
        ? `پیش‌نویس ${draft.draftCode} تایید شد و قیمت فروش «${draft.sku}» به ${draft.proposedPriceToman.toLocaleString('fa-IR')} تومان به‌روزرسانی گردید.`
        : `پیش‌نویس ${draft.draftCode} توسط مدیر رد شد و قیمت فعلی حفظ گردید.`,
  };
}

export async function resolveUnfairCompetitionAlert(params: {
  payload: unknown;
  actorUid: string;
  ipAddress: string;
}): Promise<{ messageFa: string }> {
  const { staff, matchedRole } = await assertPermission(params.actorUid, [
    'APPROVE_TELEGRAM_PRICE',
    'SETTLE_RMA_WALLET',
  ]);
  const parsed = resolveAlertSchema.parse(params.payload);
  const store = getFallbackStore();
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();

  try {
    await ensureChapter16SeededInDb();
    const [existing] = await db
      .select()
      .from(competitorUnfairAlerts)
      .where(eq(competitorUnfairAlerts.alertCode, parsed.alertCode))
      .limit(1);
    if (!existing) {
      throw new Error(`هشدار «${parsed.alertCode}» یافت نشد.`);
    }

    await db
      .update(competitorUnfairAlerts)
      .set({
        status: parsed.status,
        noteFa: parsed.noteFa,
        resolvedByUid: staff.uid,
        resolvedAt: nowDate,
      })
      .where(eq(competitorUnfairAlerts.alertCode, parsed.alertCode));

    await writeAuditLogSafely({
      actorUid: staff.uid,
      actorRole: matchedRole,
      action: 'CH16_RESOLVE_UNFAIR_ALERT',
      entityType: 'competitor_unfair_alerts',
      entityId: parsed.alertCode,
      ipAddress: params.ipAddress,
      diffJson: { status: parsed.status },
    });

    return {
      messageFa: `وضعیت هشدار ${parsed.alertCode} ثبت و بایگانی شد.`,
    };
  } catch (error) {
    if (!isDatabaseConnectivityError(error)) {
      throw error;
    }
  }

  const idx = store.unfairAlerts.findIndex(
    (a) => a.alertCode === parsed.alertCode
  );
  if (idx === -1) {
    throw new Error(`هشدار «${parsed.alertCode}» یافت نشد.`);
  }
  store.unfairAlerts[idx].status = parsed.status;
  store.unfairAlerts[idx].noteFa = parsed.noteFa;
  store.unfairAlerts[idx].resolvedByUid = staff.uid;
  store.unfairAlerts[idx].resolvedAt = nowIso;

  return {
    messageFa: `وضعیت هشدار ${parsed.alertCode} ثبت و بایگانی شد.`,
  };
}

export type ChapterSixteenExcelReportType =
  | 'COMPETITOR_MATRIX'
  | 'REPRICING_DRAFTS_ALERTS';

export async function generateChapterSixteenExcelReport(params: {
  reportType: ChapterSixteenExcelReportType;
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
    'APPROVE_TELEGRAM_PRICE',
    'SETTLE_RMA_WALLET',
  ]);
  const snap = await getChapterSixteenSnapshot();
  const jalaliNow = formatJalaliDate(new Date(), 'yyyy/MM/dd');
  const exportCode = `RPT-CH16-${Date.now().toString().slice(-5)}`;

  let columns: ExcelColumnSpec[] = [];
  let rows: Array<Record<string, string | number | null | undefined>> = [];
  let sheetNameFa = '';
  let reportTitleFa = '';
  let fileName = '';

  if (params.reportType === 'COMPETITOR_MATRIX') {
    sheetNameFa = 'ماتریس پایش رقبا';
    reportTitleFa = 'گزارش مقایسه قیمت فروشگاه با ترب، ایمالز و سایت‌های رقیب (فصل ۱۶)';
    fileName = `Competitor-Matrix-${jalaliNow.replace(/\//g, '-')}.xls`;
    columns = [
      { headerFa: 'کد کالا (SKU)', key: 'sku', widthPx: 130, type: 'String' },
      { headerFa: 'عنوان کالا', key: 'titleFa', widthPx: 230, type: 'String' },
      { headerFa: 'قیمت فعلی ما (تومان)', key: 'currentPrice', widthPx: 140, type: 'Number' },
      { headerFa: 'بهای جایگزینی', key: 'replacementCost', widthPx: 130, type: 'Number' },
      { headerFa: 'خط قرمز کف سود', key: 'floorPrice', widthPx: 130, type: 'Number' },
      { headerFa: 'کمترین قیمت رقیب', key: 'lowestComp', widthPx: 140, type: 'Number' },
      { headerFa: 'فروشنده / کانال رقیب', key: 'sellerFa', widthPx: 180, type: 'String' },
      { headerFa: 'جایگاه رقابتی', key: 'positionFa', widthPx: 180, type: 'String' },
    ];
    rows = snap.comparisons.map((c) => ({
      sku: c.sku,
      titleFa: c.titleFa,
      currentPrice: c.currentPriceToman,
      replacementCost: c.replacementCostToman,
      floorPrice: c.floorPriceToman,
      lowestComp: c.lowestCompetitorPriceToman ?? 0,
      sellerFa: c.lowestCompetitorSellerFa
        ? `${c.lowestCompetitorSellerFa} (${c.lowestCompetitorChannel ? SOURCE_CHANNEL_LABELS_FA[c.lowestCompetitorChannel] : ''})`
        : '—',
      positionFa: POSITION_STATUS_LABELS_FA[c.positionStatus],
    }));
  } else {
    sheetNameFa = 'پیش‌نویس و هشدارها';
    reportTitleFa = 'گزارش پیش‌نویس‌های Repricing و هشدارهای رقابت زیر کف سود (فصل ۱۶)';
    fileName = `Repricing-Drafts-Alerts-${jalaliNow.replace(/\//g, '-')}.xls`;
    columns = [
      { headerFa: 'کد سند', key: 'docCode', widthPx: 130, type: 'String' },
      { headerFa: 'نوع سند', key: 'docType', widthPx: 140, type: 'String' },
      { headerFa: 'کد کالا', key: 'sku', widthPx: 120, type: 'String' },
      { headerFa: 'قیمت فعلی / رقیب', key: 'refPrice', widthPx: 130, type: 'Number' },
      { headerFa: 'پیشنهادی / کف سود', key: 'targetPrice', widthPx: 130, type: 'Number' },
      { headerFa: 'وضعیت', key: 'statusFa', widthPx: 130, type: 'String' },
      { headerFa: 'شرح تحلیل', key: 'noteFa', widthPx: 260, type: 'String' },
    ];
    const draftRows = snap.drafts.map((d) => ({
      docCode: d.draftCode,
      docType: d.floorLockTriggered ? 'پیش‌نویس (قفل کف سود)' : 'پیش‌نویس Repricing',
      sku: d.sku,
      refPrice: d.currentPriceToman,
      targetPrice: d.proposedPriceToman,
      statusFa: d.status,
      noteFa: d.reasonFa,
    }));
    const alertRows = snap.unfairAlerts.map((a) => ({
      docCode: a.alertCode,
      docType: 'هشدار رقابت زیر کف',
      sku: a.sku,
      refPrice: a.competitorPriceToman,
      targetPrice: a.floorPriceToman,
      statusFa: a.status,
      noteFa: a.noteFa,
    }));
    rows = [...draftRows, ...alertRows];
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
    action: 'CH16_EXPORT_EXCEL_REPORT',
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
