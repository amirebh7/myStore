import { z } from 'zod';

export type CompetitorSourceChannel =
  | 'TOROB'
  | 'EMALLS'
  | 'CUSTOM_SITE'
  | 'CSV_FEED';

export type RepricingStrategyMode =
  | 'UNDERCUT_FIXED'
  | 'MATCH_LOWEST'
  | 'MANUAL_LOCK';

export type RepricingDraftStatus = 'PENDING_APPROVAL' | 'APPLIED' | 'REJECTED';

export type CompetitorPositionStatus =
  | 'WINNING_CHEAPEST'
  | 'PARITY'
  | 'OVERPRICED'
  | 'COMPETITOR_BELOW_FLOOR'
  | 'NO_DATA';

export const SOURCE_CHANNEL_LABELS_FA: Record<CompetitorSourceChannel, string> = {
  TOROB: 'ترب (Torob)',
  EMALLS: 'ایمالز (Emalls)',
  CUSTOM_SITE: 'وب‌سایت منتخب رقیب',
  CSV_FEED: 'فید / فایل CSV',
};

export const STRATEGY_MODE_LABELS_FA: Record<RepricingStrategyMode, string> = {
  UNDERCUT_FIXED: 'پله زیر ارزان‌ترین رقیب مجاز',
  MATCH_LOWEST: 'هم‌ترازی دقیق با کمترین قیمت رقیب',
  MANUAL_LOCK: 'قفل دستی (توقف تغییر قیمت)',
};

export const POSITION_STATUS_LABELS_FA: Record<
  CompetitorPositionStatus,
  string
> = {
  WINNING_CHEAPEST: 'جایگاه اول (برنده قیمتی)',
  PARITY: 'هم‌سطح ارزان‌ترین رقیب',
  OVERPRICED: 'گران‌تر از رقیب (نیازمند اصلاح)',
  COMPETITOR_BELOW_FLOOR: 'رقیب زیر کف سود (قفل خط قرمز)',
  NO_DATA: 'بدون داده رقیب',
};

export interface MonitoredSkuCatalogItem {
  variantId: number;
  sku: string;
  titleFa: string;
  currentPriceToman: number;
  replacementCostToman: number;
  sellableQty: number;
}

export interface CompetitorMonitorTargetRecord {
  id: number;
  targetCode: string;
  variantId: number;
  sku: string;
  sourceChannel: CompetitorSourceChannel;
  competitorNameFa: string;
  targetUrl: string;
  hostname: string;
  priceSelectorHint: string;
  isDomainApproved: boolean;
  isActive: boolean;
  lastScrapedAt: string | null;
  lastScrapeStatus: 'SUCCESS' | 'SIMULATED' | 'FAILED' | 'PENDING';
  createdByUid: string;
  createdAt: string;
}

export interface CompetitorPriceSnapshotRecord {
  id: number;
  snapshotCode: string;
  targetCode: string;
  variantId: number;
  sku: string;
  sourceChannel: CompetitorSourceChannel;
  sellerNameFa: string;
  observedPriceToman: number;
  inStock: boolean;
  captureMethod: 'URL_SCRAPE' | 'CSV_FEED' | 'MANUAL';
  scrapeMode: 'LIVE_FETCH' | 'SANDBOX_SIMULATED' | 'FEED_IMPORT';
  sourceUrl: string;
  capturedByUid: string;
  capturedAt: string;
}

export interface RepricingRuleRecord {
  id: number;
  variantId: number;
  sku: string;
  strategyMode: RepricingStrategyMode;
  undercutStepToman: number;
  roundingStepToman: number;
  minMarginPercent: number;
  requireManagerApproval: boolean;
  ignoreOutOfStockCompetitors: boolean;
  isActive: boolean;
  updatedByUid: string;
  updatedAt: string;
}

export interface RepricingDraftRecord {
  id: number;
  draftCode: string;
  variantId: number;
  sku: string;
  productTitleFa: string;
  currentPriceToman: number;
  lowestCompetitorPriceToman: number;
  lowestCompetitorSourceFa: string;
  replacementCostToman: number;
  floorPriceToman: number;
  proposedPriceToman: number;
  floorLockTriggered: boolean;
  status: RepricingDraftStatus;
  reasonFa: string;
  createdByUid: string;
  reviewedByUid: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface CompetitorUnfairAlertRecord {
  id: number;
  alertCode: string;
  variantId: number;
  sku: string;
  productTitleFa: string;
  competitorSellerFa: string;
  sourceChannel: CompetitorSourceChannel;
  competitorPriceToman: number;
  floorPriceToman: number;
  gapBelowFloorToman: number;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'DISMISSED';
  noteFa: string;
  resolvedByUid: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface CompetitorSkuComparisonRow {
  variantId: number;
  sku: string;
  titleFa: string;
  currentPriceToman: number;
  replacementCostToman: number;
  floorPriceToman: number;
  currentMarginPercent: number;
  lowestCompetitorPriceToman: number | null;
  lowestCompetitorSellerFa: string | null;
  lowestCompetitorChannel: CompetitorSourceChannel | null;
  priceDiffToman: number | null;
  priceDiffPercent: number | null;
  positionStatus: CompetitorPositionStatus;
  rule: RepricingRuleRecord;
  targetsCount: number;
  snapshotsCount: number;
}

export interface ChapterSixteenSnapshot {
  catalog: MonitoredSkuCatalogItem[];
  comparisons: CompetitorSkuComparisonRow[];
  targets: CompetitorMonitorTargetRecord[];
  snapshots: CompetitorPriceSnapshotRecord[];
  drafts: RepricingDraftRecord[];
  unfairAlerts: CompetitorUnfairAlertRecord[];
  approvedCustomDomains: string[];
}

const DEFAULT_AGGREGATOR_DOMAINS = [
  'torob.com',
  'www.torob.com',
  'emalls.ir',
  'www.emalls.ir',
];

/**
 * تشخیص آدرس‌های IP خصوصی، حلقه بازگشت و متادیتای ابری برای جلوگیری کامل از SSRF
 */
export function isPrivateOrReservedIp(ipOrHost: string): boolean {
  const clean = ipOrHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    clean === 'localhost' ||
    clean === '0.0.0.0' ||
    clean === '::1' ||
    clean === '::' ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    clean.endsWith('.localhost')
  ) {
    return true;
  }

  // IPv4 literal check
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    const c = Number(ipv4Match[3]);
    const d = Number(ipv4Match[4]);
    if (a > 255 || b > 255 || c > 255 || d > 255) return true;
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 10) return true; // Private 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
    if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
    if (a === 169 && b === 254) return true; // Cloud metadata / link-local 169.254.0.0/16
    if (a === 0) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  }

  // IPv6 ULA / link-local / mapped IPv4
  if (
    clean.startsWith('fc') ||
    clean.startsWith('fd') ||
    clean.startsWith('fe80') ||
    clean.startsWith('::ffff:127.') ||
    clean.startsWith('::ffff:10.') ||
    clean.startsWith('::ffff:192.168.') ||
    clean.startsWith('::ffff:169.254.')
  ) {
    return true;
  }

  return false;
}

/**
 * اعتبارسنجی امن URL هدف برای پایش/اسکرپ ترب، ایمالز یا سایت‌های تاییدشده توسط مدیر
 */
export function validateCompetitorTargetUrl(params: {
  rawUrl: string;
  sourceChannel: 'TOROB' | 'EMALLS' | 'CUSTOM_SITE';
  approvedCustomDomains?: string[];
  allowUnregisteredCustomHostForRegistration?: boolean;
}): {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  reasonFa?: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(params.rawUrl.trim());
  } catch {
    return {
      valid: false,
      reasonFa: 'فرمت آدرس URL نامعتبر است. آدرس کامل با https:// وارد کنید.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      reasonFa: 'فقط پروتکل‌های وب (https یا http) مجاز هستند.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      reasonFa: 'وجود نام کاربری یا رمز عبور درون URL مجاز نیست.',
    };
  }

  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') {
    return {
      valid: false,
      reasonFa: 'پورت‌های غیرمتعارف شبکه برای اسکرپ قیمت مسدود هستند.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes('.') || isPrivateOrReservedIp(host)) {
    return {
      valid: false,
      reasonFa:
        'دسترسی مسدود شد (SSRF Guard): آدرس‌های داخلی، IP مستقیم، localhost و متادیتای ابری مجاز نیستند.',
    };
  }

  // مسدودسازی مستقیم رنج‌های عددی IP حتی در حالت hex/int
  if (/^\d+$/.test(host) || /^[\d.]+$/.test(host)) {
    return {
      valid: false,
      reasonFa: 'استفاده از IP مستقیم به جای دامنه رسمی سایت مجاز نیست.',
    };
  }

  if (params.sourceChannel === 'TOROB') {
    if (host !== 'torob.com' && !host.endsWith('.torob.com')) {
      return {
        valid: false,
        reasonFa: 'برای کانال ترب، دامنه باید زیرمجموعه رسمی torob.com باشد.',
      };
    }
  } else if (params.sourceChannel === 'EMALLS') {
    if (host !== 'emalls.ir' && !host.endsWith('.emalls.ir')) {
      return {
        valid: false,
        reasonFa: 'برای کانال ایمالز، دامنه باید زیرمجموعه رسمی emalls.ir باشد.',
      };
    }
  } else if (!params.allowUnregisteredCustomHostForRegistration) {
    const approved = new Set(
      [...DEFAULT_AGGREGATOR_DOMAINS, ...(params.approvedCustomDomains || [])].map(
        (d) => d.toLowerCase()
      )
    );
    const isMatched = Array.from(approved).some(
      (d) => host === d || host.endsWith(`.${d}`)
    );
    if (!isMatched) {
      return {
        valid: false,
        reasonFa: `دامنه «${host}» هنوز در فهرست سایت‌های رقیب تاییدشده ثبت نشده است.`,
      };
    }
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    hostname: host,
  };
}

/**
 * تبدیل ارقام فارسی و عربی به انگلیسی و استخراج عدد صحیح قیمت
 */
export function parseLocalizedDigitsToInt(raw: string): number | null {
  const mapped = raw
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 1632))
    .replace(/[,٬\s_]/g, '');
  const match = /\d{4,12}/.exec(mapped);
  if (!match) return null;
  const val = Number(match[0]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function escapeRegExpLiteral(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * استخراج ایمن قیمت و وضعیت موجودی از HTML صفحه رقیب (JSON-LD، متاتگ و انتخابگر سفارشی)
 */
export function extractCompetitorPriceFromHtml(
  html: string,
  customHintSelector = ''
): {
  found: boolean;
  priceToman: number | null;
  inStock: boolean;
  matchedStrategy: 'JSON_LD' | 'META_TAG' | 'SELECTOR_HINT' | 'NONE';
} {
  const safeSlice = html.slice(0, 300000);
  const inStock =
    !/OutOfStock|ناموجود|اتمام موجودی/i.test(safeSlice.slice(0, 120000));

  // ۱. بررسی اسکریپت‌های ساختاریافته JSON-LD
  const ldRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = ldRegex.exec(safeSlice)) !== null) {
    try {
      const parsed = JSON.parse(ldMatch[1].trim()) as unknown;
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const obj = node as Record<string, unknown>;
        const offersRaw = obj.offers ?? obj;
        const offersList = Array.isArray(offersRaw) ? offersRaw : [offersRaw];
        for (const off of offersList) {
          if (!off || typeof off !== 'object') continue;
          const offer = off as Record<string, unknown>;
          const rawPrice =
            offer.lowPrice ?? offer.price ?? obj.price ?? obj.lowPrice;
          if (rawPrice !== undefined && rawPrice !== null) {
            const num = parseLocalizedDigitsToInt(String(rawPrice));
            if (num) {
              const currency = String(
                offer.priceCurrency || obj.priceCurrency || 'IRT'
              ).toUpperCase();
              const priceToman =
                currency === 'IRR' && num >= 100000 ? Math.round(num / 10) : num;
              return {
                found: true,
                priceToman,
                inStock: !String(offer.availability || '').includes('OutOfStock'),
                matchedStrategy: 'JSON_LD',
              };
            }
          }
        }
      }
    } catch {
      // ادامه به بلوک بعدی
    }
  }

  // ۲. بررسی متاتگ‌های استاندارد قیمت فروشگاه‌های ایرانی (ترب / ایمالز / OpenGraph)
  const metaPatterns = [
    /<meta[^>]+name=["']product_price["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+property=["']product:price:amount["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+property=["']og:price:amount["'][^>]+content=["']([^"']+)["']/i,
    /itemprop=["']price["'][^>]+content=["']([^"']+)["']/i,
  ];
  for (const re of metaPatterns) {
    const m = re.exec(safeSlice);
    if (m?.[1]) {
      const num = parseLocalizedDigitsToInt(m[1]);
      if (num) {
        return {
          found: true,
          priceToman: num,
          inStock,
          matchedStrategy: 'META_TAG',
        };
      }
    }
  }

  // ۳. بررسی انتخابگر سفارشی معرفی‌شده توسط مدیر (id / class / کلیدواژه قیمت)
  const cleanHint = customHintSelector
    .trim()
    .replace(/^[.#]/, '')
    .slice(0, 64);
  if (cleanHint) {
    const escaped = escapeRegExpLiteral(cleanHint);
    const hintRe = new RegExp(
      `${escaped}[^>]{0,120}>([\\s\\S]{1,120}?)<`,
      'i'
    );
    const hm = hintRe.exec(safeSlice);
    if (hm?.[1]) {
      const num = parseLocalizedDigitsToInt(hm[1]);
      if (num) {
        return {
          found: true,
          priceToman: num,
          inStock,
          matchedStrategy: 'SELECTOR_HINT',
        };
      }
    }
  }

  return {
    found: false,
    priceToman: null,
    inStock,
    matchedStrategy: 'NONE',
  };
}

/**
 * محاسبه قیمت کف سود جایگزینی و پیشنهاد بازقیمت‌گذاری هوشمند (Repricing)
 */
export function computeFloorAndRepriceProposal(params: {
  currentPriceToman: number;
  replacementCostToman: number;
  minMarginPercent: number;
  roundingStepToman: number;
  strategyMode: RepricingStrategyMode;
  undercutStepToman: number;
  lowestCompetitorPriceToman: number | null;
}): {
  floorPriceToman: number;
  proposedPriceToman: number;
  floorLockTriggered: boolean;
  unfairCompetitionDetected: boolean;
  reasonFa: string;
} {
  const step = Math.max(1000, params.roundingStepToman || 10000);
  const rawFloor =
    params.replacementCostToman * (1 + Math.max(0, params.minMarginPercent) / 100);
  const floorPriceToman = Math.ceil(rawFloor / step) * step;

  if (
    params.lowestCompetitorPriceToman === null ||
    params.lowestCompetitorPriceToman <= 0
  ) {
    return {
      floorPriceToman,
      proposedPriceToman: Math.max(params.currentPriceToman, floorPriceToman),
      floorLockTriggered: params.currentPriceToman < floorPriceToman,
      unfairCompetitionDetected: false,
      reasonFa: 'داده فعالی از رقبا ثبت نشده است؛ قیمت فعلی حفظ می‌شود.',
    };
  }

  const unfairCompetitionDetected =
    params.lowestCompetitorPriceToman < floorPriceToman;

  if (params.strategyMode === 'MANUAL_LOCK') {
    const lockedCurrent = Math.max(params.currentPriceToman, floorPriceToman);
    return {
      floorPriceToman,
      proposedPriceToman: lockedCurrent,
      floorLockTriggered: params.currentPriceToman < floorPriceToman,
      unfairCompetitionDetected,
      reasonFa: 'استراتژی این کالا روی «قفل دستی» تنظیم شده است.',
    };
  }

  const rawTarget =
    params.strategyMode === 'UNDERCUT_FIXED'
      ? params.lowestCompetitorPriceToman - Math.max(0, params.undercutStepToman)
      : params.lowestCompetitorPriceToman;

  const roundedTarget = Math.max(
    step,
    Math.floor(rawTarget / step) * step
  );

  if (roundedTarget < floorPriceToman) {
    return {
      floorPriceToman,
      proposedPriceToman: floorPriceToman,
      floorLockTriggered: true,
      unfairCompetitionDetected: true,
      reasonFa: `قفل سخت کف سود فعال شد: قیمت رقیب (${params.lowestCompetitorPriceToman.toLocaleString('fa-IR')} تومان) یا هدف پله‌ای پایین‌تر از خط قرمز کف سود جایگزینی (${floorPriceToman.toLocaleString('fa-IR')} تومان) است.`,
    };
  }

  return {
    floorPriceToman,
    proposedPriceToman: roundedTarget,
    floorLockTriggered: false,
    unfairCompetitionDetected,
    reasonFa:
      params.strategyMode === 'UNDERCUT_FIXED'
        ? `تنظیم هوشمند ${params.undercutStepToman.toLocaleString('fa-IR')} تومان زیر کمترین قیمت رقیب با حفظ حاشیه سود مجاز.`
        : 'هم‌ترازی دقیق با کمترین قیمت رقیب در محدوده بالاتر از کف سود.',
  };
}

/**
 * پارس CSV ورودی مشاهدات قیمت رقبا با فرمت: sku,sourceChannel,sellerNameFa,priceToman,inStock
 */
export function parseCompetitorCsvFeed(csvText: string): Array<{
  rowNumber: number;
  sku: string;
  sourceChannel: CompetitorSourceChannel;
  sellerNameFa: string;
  observedPriceToman: number;
  inStock: boolean;
}> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 100);

  const parsedRows: Array<{
    rowNumber: number;
    sku: string;
    sourceChannel: CompetitorSourceChannel;
    sellerNameFa: string;
    observedPriceToman: number;
    inStock: boolean;
  }> = [];

  lines.forEach((line, idx) => {
    if (
      idx === 0 &&
      (line.toLowerCase().startsWith('sku,') || line.includes('قیمت'))
    ) {
      return;
    }
    const cols = line.split(/[,;\t]/).map((c) => c.trim().replace(/^['"=+\-@]+/, ''));
    if (cols.length < 4) return;
    const sku = cols[0].toUpperCase();
    const rawChannel = cols[1].toUpperCase();
    const sourceChannel: CompetitorSourceChannel =
      rawChannel === 'TOROB' ||
      rawChannel === 'EMALLS' ||
      rawChannel === 'CUSTOM_SITE'
        ? rawChannel
        : 'CSV_FEED';
    const sellerNameFa = cols[2] || 'فروشنده فید';
    const price = parseLocalizedDigitsToInt(cols[3]);
    const inStock = cols[4] ? !/false|0|no|ناموجود/i.test(cols[4]) : true;

    if (sku.length >= 3 && price && price >= 10000) {
      parsedRows.push({
        rowNumber: idx + 1,
        sku,
        sourceChannel,
        sellerNameFa,
        observedPriceToman: price,
        inStock,
      });
    }
  });

  return parsedRows;
}

export const registerTargetSchema = z.object({
  variantId: z.number().int().positive(),
  sourceChannel: z.enum(['TOROB', 'EMALLS', 'CUSTOM_SITE']),
  competitorNameFa: z.string().trim().min(2).max(120),
  targetUrl: z.string().trim().min(10).max(500),
  priceSelectorHint: z.string().trim().max(64).optional().default(''),
});

export const scrapeTargetSchema = z.object({
  targetCode: z.string().trim().min(3).max(60),
  simulatedHtml: z.string().max(120000).optional(),
});

export const manualPriceSnapshotSchema = z.object({
  variantId: z.number().int().positive(),
  sourceChannel: z.enum(['TOROB', 'EMALLS', 'CUSTOM_SITE', 'CSV_FEED']),
  sellerNameFa: z.string().trim().min(2).max(120),
  observedPriceToman: z.number().int().min(10000).max(500000000),
  inStock: z.boolean().default(true),
});

export const csvImportSchema = z.object({
  csvText: z.string().trim().min(8).max(50000),
});

export const repricingRuleUpdateSchema = z.object({
  variantId: z.number().int().positive(),
  strategyMode: z.enum(['UNDERCUT_FIXED', 'MATCH_LOWEST', 'MANUAL_LOCK']),
  undercutStepToman: z.number().int().min(0).max(2000000),
  roundingStepToman: z.number().int().min(1000).max(500000),
  minMarginPercent: z.number().int().min(0).max(60),
  requireManagerApproval: z.boolean(),
  ignoreOutOfStockCompetitors: z.boolean(),
  isActive: z.boolean(),
});

export const runRepricingEngineSchema = z.object({
  variantId: z.number().int().positive().optional(),
  autoApplyWhenUnlockedAndNoApproval: z.boolean().default(false),
});

export const reviewDraftSchema = z.object({
  draftCode: z.string().trim().min(3).max(60),
  decision: z.enum(['APPROVE', 'REJECT']),
});

export const resolveAlertSchema = z.object({
  alertCode: z.string().trim().min(3).max(60),
  status: z.enum(['ACKNOWLEDGED', 'DISMISSED']),
  noteFa: z.string().trim().min(2).max(240),
});
