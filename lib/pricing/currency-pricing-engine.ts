import { z } from 'zod';

export type SupportedCurrencyCode = 'USD' | 'EUR' | 'AED' | 'CNY';

export type RoundingStrategy = 'CEIL_STEP' | 'NEAREST_STEP' | 'CHARM_990';

export type CostBasisMode =
  | 'MAX_OF_WEIGHTED_AND_REPLACEMENT'
  | 'REPLACEMENT_ONLY'
  | 'WEIGHTED_AVG_ONLY';

export const SUPPORTED_CURRENCY_META: Record<
  SupportedCurrencyCode,
  { code: SupportedCurrencyCode; titleFa: string; symbol: string; defaultRateToman: number }
> = {
  USD: {
    code: 'USD',
    titleFa: 'دلار آمریکا (بازار آزاد)',
    symbol: '$',
    defaultRateToman: 68500,
  },
  EUR: {
    code: 'EUR',
    titleFa: 'یورو اروپا (تامین ابزار صنعتی)',
    symbol: '€',
    defaultRateToman: 74200,
  },
  AED: {
    code: 'AED',
    titleFa: 'درهم امارات (حواله دبی)',
    symbol: 'AED',
    defaultRateToman: 18650,
  },
  CNY: {
    code: 'CNY',
    titleFa: 'یوان چین (خرید مستقیم کارخانه)',
    symbol: '¥',
    defaultRateToman: 9450,
  },
};

export const ALLOWED_ROUNDING_STEPS = [10000, 50000, 100000, 250000, 500000] as const;

export const manualRateUpdateSchema = z.object({
  currencyCode: z.enum(['USD', 'EUR', 'AED', 'CNY']),
  rateToman: z.number().int().min(1000).max(50000000),
  safetyBufferPercent: z.number().min(0).max(30).default(1.5),
  noteFa: z.string().trim().min(2).max(240).optional(),
});

export const pricingRulesUpdateSchema = z.object({
  roundingStepToman: z.number().int().min(1000).max(1000000),
  roundingStrategy: z.enum(['CEIL_STEP', 'NEAREST_STEP', 'CHARM_990']),
  enforceHardFloorLock: z.boolean(),
  costBasisMode: z.enum([
    'MAX_OF_WEIGHTED_AND_REPLACEMENT',
    'REPLACEMENT_ONLY',
    'WEIGHTED_AVG_ONLY',
  ]),
  maxPriceJumpWarnPercent: z.number().min(5).max(200),
  b2bDiscountPercent: z.number().min(0).max(40),
  allowedTelegramChatIds: z.array(z.string().trim().min(3).max(32)).max(25),
  telegramBotUsername: z.string().trim().min(3).max(64),
});

export interface ParsedSupplierRow {
  rowNumber: number;
  sku: string;
  rawAmount: number;
  inputUnit: 'TOMAN' | SupportedCurrencyCode;
  replacementCostToman?: number;
  noteFa?: string;
}

export interface FloorEvaluationResult {
  minAllowedPriceToman: number;
  computedMarginPercent: number;
  priceChangePercent: number;
  isFloorViolation: boolean;
  isJumpWarning: boolean;
  validationNoteFa: string;
}

/**
 * تبدیل ارقام فارسی و عربی به لاتین برای پردازش امن اعداد ورودی از اکسل، CSV و تلگرام
 */
export function normalizeNumericString(raw: string): string {
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  let out = raw;
  for (let i = 0; i < 10; i += 1) {
    out = out.replaceAll(persian[i], String(i)).replaceAll(arabic[i], String(i));
  }
  return out;
}

/**
 * خنثی‌سازی تزریق فرمول اکسل (CSV Formula Injection: = + - @ \t \r)
 */
export function sanitizeSpreadsheetCell(value: string): string {
  const trimmed = value.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return '';
  const strippedLeading = trimmed.replace(/^[\t\r\n]+/, '');
  if (/^[=+\-@]/.test(strippedLeading)) {
    return strippedLeading.replace(/^[=+\-@]+/, '').trim();
  }
  return strippedLeading;
}

/**
 * رندسازی هوشمند قیمت به تومان مطابق قانون انتخاب‌شده توسط مدیر قیمت‌گذاری
 */
export function applySmartRounding(
  rawPriceToman: number,
  stepToman: number,
  strategy: RoundingStrategy
): number {
  const safeRaw = Math.max(0, Math.round(rawPriceToman));
  const safeStep = Math.max(1000, Math.round(stepToman));
  if (safeRaw === 0) return 0;

  if (strategy === 'NEAREST_STEP') {
    const rounded = Math.round(safeRaw / safeStep) * safeStep;
    return Math.max(safeStep, rounded);
  }

  if (strategy === 'CHARM_990') {
    const ceilStep = Math.ceil(safeRaw / safeStep) * safeStep;
    const charmOffset = safeStep >= 100000 ? 10000 : 1000;
    return Math.max(1000, ceilStep - charmOffset);
  }

  // CEIL_STEP (پیش‌فرض ایمن برای بازارهای پرتورم و نوسان ارز)
  return Math.ceil(safeRaw / safeStep) * safeStep;
}

/**
 * تعیین مبنای بهای تمام‌شده (حداکثر میانگین موزون و قیمت جایگزینی جهت حفظ سرمایه در تورم)
 */
export function computeCostBasisToman(
  weightedAvgCostToman: number,
  replacementCostToman: number,
  mode: CostBasisMode
): number {
  const weighted = Math.max(0, Math.round(weightedAvgCostToman));
  const replacement = Math.max(0, Math.round(replacementCostToman));
  if (mode === 'WEIGHTED_AVG_ONLY') return weighted;
  if (mode === 'REPLACEMENT_ONLY') return replacement;
  return Math.max(weighted, replacement);
}

/**
 * ارزیابی حاشیه سود واقعی، حداقل قیمت مجاز (قفل سخت کف سود) و هشدار جهش قیمتی
 */
export function evaluateFloorMarginAndMetrics(params: {
  proposedPriceToman: number;
  costBasisToman: number;
  floorMarginPercent: number;
  oldPriceToman: number;
  maxPriceJumpWarnPercent: number;
}): FloorEvaluationResult {
  const proposed = Math.max(1, Math.round(params.proposedPriceToman));
  const cost = Math.max(0, Math.round(params.costBasisToman));
  const floorPct = Math.min(85, Math.max(0, Number(params.floorMarginPercent)));
  const oldPrice = Math.max(1, Math.round(params.oldPriceToman));

  const minAllowedPriceToman =
    cost > 0 ? Math.ceil(cost / (1 - floorPct / 100)) : 0;

  const rawMargin = ((proposed - cost) / proposed) * 100;
  const computedMarginPercent = Number(rawMargin.toFixed(2));

  const rawChange = ((proposed - oldPrice) / oldPrice) * 100;
  const priceChangePercent = Number(rawChange.toFixed(2));

  const isFloorViolation =
    cost > 0 && (proposed < minAllowedPriceToman || computedMarginPercent < floorPct);

  const isJumpWarning =
    Math.abs(priceChangePercent) >= Math.max(5, params.maxPriceJumpWarnPercent);

  let validationNoteFa = 'تاییدشده — حاشیه سود بالاتر از کف سود مجاز است.';
  if (isFloorViolation) {
    const deficit = Math.max(0, minAllowedPriceToman - proposed);
    validationNoteFa = `مسدود توسط قفل کف سود: سود محاسبه‌شده (${computedMarginPercent}٪) کمتر از کف مجاز (${floorPct}٪) است؛ حداقل ${deficit.toLocaleString('fa-IR')} تومان افزایش قیمت یا لغو انتخاب لازم است.`;
  } else if (isJumpWarning) {
    validationNoteFa = `هشدار جهش قیمتی (${priceChangePercent > 0 ? '+' : ''}${priceChangePercent}٪) — نیازمند بررسی دقیق مدیر پیش از انتشار.`;
  }

  return {
    minAllowedPriceToman,
    computedMarginPercent,
    priceChangePercent,
    isFloorViolation,
    isJumpWarning,
    validationNoteFa,
  };
}

/**
 * محاسبه قیمت عمده‌فروشی B2B با رعایت کف سود محافظه‌کارانه
 */
export function computeB2bPriceToman(
  proposedRetailToman: number,
  b2bDiscountPercent: number,
  costBasisToman: number
): number {
  const discounted = Math.round(
    proposedRetailToman * (1 - Math.min(40, Math.max(0, b2bDiscountPercent)) / 100)
  );
  const safeMinB2b = Math.round(costBasisToman * 1.05);
  return Math.max(safeMinB2b, Math.round(discounted / 10000) * 10000);
}

function parseAmountToken(token: string): number {
  const normalized = normalizeNumericString(token)
    .replaceAll(',', '')
    .replaceAll('،', '')
    .replaceAll('_', '')
    .replace(/[^\d.]/g, '');
  const val = Number(normalized);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function detectCurrencyToken(rawToken?: string): 'TOMAN' | SupportedCurrencyCode {
  if (!rawToken) return 'TOMAN';
  const upper = rawToken.trim().toUpperCase();
  if (upper === 'USD' || upper === '$' || upper.includes('دلار')) return 'USD';
  if (upper === 'EUR' || upper === '€' || upper.includes('یورو')) return 'EUR';
  if (upper === 'AED' || upper.includes('درهم')) return 'AED';
  if (upper === 'CNY' || upper === 'RMB' || upper.includes('یوان')) return 'CNY';
  return 'TOMAN';
}

/**
 * تجزیه خطوط CSV (با جداکننده , یا ; یا Tab) و یا متن مستقیم پیام ربات تلگرام (SKU=PRICE)
 */
export function parseSupplierTextOrCsvLines(rawText: string): {
  rows: ParsedSupplierRow[];
  skippedLines: number;
} {
  const cleanText = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const rawLines = cleanText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  const rows: ParsedSupplierRow[] = [];
  let skippedLines = 0;

  for (let idx = 0; idx < rawLines.length && rows.length < 500; idx += 1) {
    const line = rawLines[idx];

    // حالت پیام متنی ربات تلگرام: TL-DRL-20V-PRO-YLW-2B = 12650000 یا TL-DRL-20V-PRO-YLW-2B: 155 USD
    if (line.includes('=') || (line.includes(':') && !line.includes(',') && !line.includes(';'))) {
      const sep = line.includes('=') ? '=' : ':';
      const [left, ...rest] = line.split(sep);
      const sku = sanitizeSpreadsheetCell(left || '').toUpperCase();
      const rightRaw = sanitizeSpreadsheetCell(rest.join(sep));
      const parts = rightRaw.split(/\s+/).filter(Boolean);
      const amount = parseAmountToken(parts[0] || rightRaw);
      const unit = detectCurrencyToken(parts[1] || rightRaw);

      if (sku.length >= 3 && amount > 0) {
        rows.push({
          rowNumber: idx + 1,
          sku,
          rawAmount: amount,
          inputUnit: unit,
        });
      } else {
        skippedLines += 1;
      }
      continue;
    }

    // حالت CSV استاندارد (comma / semicolon / tab)
    const delimiter = line.includes('\t')
      ? '\t'
      : line.includes(';')
      ? ';'
      : ',';
    const cells = line
      .split(delimiter)
      .map((cell) => sanitizeSpreadsheetCell(cell.replace(/^"|"$/g, '')));

    const firstLower = (cells[0] || '').toLowerCase();
    if (
      idx === 0 &&
      (firstLower.includes('sku') ||
        firstLower.includes('کد') ||
        firstLower.includes('code'))
    ) {
      continue;
    }

    const sku = (cells[0] || '').toUpperCase();
    const amount = parseAmountToken(cells[1] || '');
    const unit = detectCurrencyToken(cells[2]);
    const replacementCost = parseAmountToken(cells[3] || '');
    const noteFa = cells[4] ? sanitizeSpreadsheetCell(cells[4]).slice(0, 160) : undefined;

    if (sku.length >= 3 && amount > 0) {
      rows.push({
        rowNumber: idx + 1,
        sku,
        rawAmount: amount,
        inputUnit: unit,
        replacementCostToman: replacementCost > 0 ? Math.round(replacementCost) : undefined,
        noteFa,
      });
    } else {
      skippedLines += 1;
    }
  }

  return { rows, skippedLines };
}

/**
 * تبدیل آرایه سطرهای خام استخراج‌شده از اکسل (.xlsx) به ParsedSupplierRow
 */
export function normalizeSpreadsheetMatrixToRows(
  matrix: string[][]
): { rows: ParsedSupplierRow[]; skippedLines: number } {
  const rows: ParsedSupplierRow[] = [];
  let skippedLines = 0;

  for (let idx = 0; idx < matrix.length && rows.length < 500; idx += 1) {
    const rawRow = matrix[idx].map((c) => sanitizeSpreadsheetCell(String(c ?? '')));
    if (rawRow.every((c) => !c)) continue;

    const firstLower = (rawRow[0] || '').toLowerCase();
    if (
      idx === 0 &&
      (firstLower.includes('sku') ||
        firstLower.includes('کد') ||
        firstLower.includes('code'))
    ) {
      continue;
    }

    const sku = (rawRow[0] || '').toUpperCase();
    const amount = parseAmountToken(rawRow[1] || '');
    const unit = detectCurrencyToken(rawRow[2]);
    const replacementCost = parseAmountToken(rawRow[3] || '');
    const noteFa = rawRow[4] ? rawRow[4].slice(0, 160) : undefined;

    if (sku.length >= 3 && amount > 0) {
      rows.push({
        rowNumber: idx + 1,
        sku,
        rawAmount: amount,
        inputUnit: unit,
        replacementCostToman: replacementCost > 0 ? Math.round(replacementCost) : undefined,
        noteFa,
      });
    } else {
      skippedLines += 1;
    }
  }

  return { rows, skippedLines };
}

export interface ChapterElevenCurrencyRateDTO {
  id: number;
  currencyCode: string;
  titleFa: string;
  rateToman: number;
  previousRateToman: number;
  safetyBufferPercent: number;
  sourceMode: string;
  providerLabelFa: string;
  updatedByUid: string;
  updatedAt: string;
}

export interface ChapterElevenRateHistoryDTO {
  id: number;
  currencyCode: string;
  previousRateToman: number;
  newRateToman: number;
  deltaPercent: number;
  sourceMode: string;
  noteFa: string;
  actorUid: string;
  recordedAt: string;
}

export interface ChapterElevenPricingRuleDTO {
  id: number;
  ruleKey: string;
  roundingStepToman: number;
  roundingStrategy: RoundingStrategy;
  enforceHardFloorLock: boolean;
  costBasisMode: CostBasisMode;
  maxPriceJumpWarnPercent: number;
  b2bDiscountPercent: number;
  allowedTelegramChatIdsJson: string[];
  telegramBotUsername: string;
  updatedByUid: string;
  updatedAt: string;
}

export interface ChapterElevenDraftItemDTO {
  id: number;
  draftId: number;
  variantId: number;
  productId: number;
  sku: string;
  productTitleFa: string;
  variantLabelFa: string;
  currencyCode: string;
  oldPriceToman: number;
  rawComputedPriceToman: number;
  proposedPriceToman: number;
  proposedB2bPriceToman: number;
  proposedReplacementCostToman: number;
  costBasisToman: number;
  floorMarginPercent: number;
  minAllowedPriceToman: number;
  computedMarginPercent: number;
  priceChangePercent: number;
  isFloorViolation: boolean;
  isJumpWarning: boolean;
  isSelectedForPublish: boolean;
  validationNoteFa: string;
  updatedAt: string;
}

export interface ChapterElevenDraftDTO {
  id: number;
  draftCode: string;
  sourceType: string;
  titleFa: string;
  sourceDetailFa: string;
  currencyCode: string | null;
  appliedRateToman: number | null;
  roundingStrategySnapshot: string;
  roundingStepSnapshot: number;
  totalItemsCount: number;
  matchedItemsCount: number;
  unmatchedSkusJson: string[];
  floorViolationCount: number;
  jumpWarningCount: number;
  status: string;
  createdByUid: string;
  reviewedByUid: string | null;
  reviewNoteFa: string | null;
  publishedAt: string | null;
  createdAt: string;
  items: ChapterElevenDraftItemDTO[];
}

export interface ChapterElevenTelegramIngestionDTO {
  id: number;
  ingestionCode: string;
  telegramChatId: string;
  senderNameFa: string;
  payloadKind: string;
  fileName: string | null;
  rawLinesCount: number;
  matchedCount: number;
  unmatchedCount: number;
  draftId: number | null;
  draftCode: string | null;
  status: string;
  summaryFa: string;
  createdAt: string;
}

export interface ChapterElevenPricingSnapshot {
  currencyRates: ChapterElevenCurrencyRateDTO[];
  currencyRateHistory: ChapterElevenRateHistoryDTO[];
  pricingRule: ChapterElevenPricingRuleDTO | null;
  priceUpdateDrafts: ChapterElevenDraftDTO[];
  telegramIngestions: ChapterElevenTelegramIngestionDTO[];
  liveApiConfigured: boolean;
  telegramWebhookSecretConfigured: boolean;
}
