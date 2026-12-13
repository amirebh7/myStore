import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  currencyExchangeRates,
  currencyRateHistory,
  priceUpdateDraftItems,
  priceUpdateDrafts,
  pricingEngineRules,
  products,
  productVariants,
  telegramPricingIngestions,
  users,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import {
  applySmartRounding,
  computeB2bPriceToman,
  computeCostBasisToman,
  evaluateFloorMarginAndMetrics,
  manualRateUpdateSchema,
  pricingRulesUpdateSchema,
  SUPPORTED_CURRENCY_META,
  type ChapterElevenCurrencyRateDTO,
  type ChapterElevenDraftDTO,
  type ChapterElevenPricingRuleDTO,
  type ChapterElevenPricingSnapshot,
  type ChapterElevenRateHistoryDTO,
  type ChapterElevenTelegramIngestionDTO,
  type CostBasisMode,
  type ParsedSupplierRow,
  type RoundingStrategy,
  type SupportedCurrencyCode,
} from '../../lib/pricing/currency-pricing-engine.ts';
import { fetchLiveCurrencyRatesFromApi } from '../../lib/pricing/xlsx-and-api-server.ts';

async function assertPricingManagerAccess(actorUid: string) {
  const [staff] = await db
    .select()
    .from(users)
    .where(eq(users.uid, actorUid))
    .limit(1);

  if (!staff) {
    throw new Error(`اپراتور با شناسه «${actorUid}» در سیستم یافت نشد.`);
  }

  const check = evaluateRbacAccess({
    userRoles: Array.isArray(staff.roles) ? staff.roles : [],
    allowedWarehouseIds: Array.isArray(staff.allowedWarehouseIds)
      ? staff.allowedWarehouseIds
      : [],
    permissionCode: 'APPROVE_TELEGRAM_PRICE',
  });

  if (!check.allowed) {
    throw new Error(check.reasonFa);
  }

  return staff;
}

async function getOrCreateDefaultPricingRule() {
  const existing = await db
    .select()
    .from(pricingEngineRules)
    .where(eq(pricingEngineRules.ruleKey, 'DEFAULT_PRICING_ENGINE'))
    .limit(1);

  if (existing[0]) return existing[0];

  const [created] = await db
    .insert(pricingEngineRules)
    .values({
      ruleKey: 'DEFAULT_PRICING_ENGINE',
      roundingStepToman: 50000,
      roundingStrategy: 'CEIL_STEP',
      enforceHardFloorLock: true,
      costBasisMode: 'MAX_OF_WEIGHTED_AND_REPLACEMENT',
      maxPriceJumpWarnPercent: 25,
      b2bDiscountPercent: 10,
      allowedTelegramChatIdsJson: ['104920188', '509812344'],
      telegramBotUsername: 'FooladGhollehPricingBot',
      updatedByUid: 'STAFF-SUPER-01',
    })
    .onConflictDoNothing()
    .returning();

  if (created) return created;

  const [fallback] = await db
    .select()
    .from(pricingEngineRules)
    .where(eq(pricingEngineRules.ruleKey, 'DEFAULT_PRICING_ENGINE'))
    .limit(1);
  return fallback;
}

/**
 * تزریق داده‌های پایه فصل ۱۱ به صورت Idempotent:
 * - ۴ نرخ ارز فعال (USD, EUR, AED, CNY) + تاریخچه اولیه
 * - قوانین موتور رندسازی و قفل سخت کف سود
 * - ۱ پیش‌نویس آماده بررسی مدیر (دارای ۱ ردیف عمدی زیر کف سود برای نمایش عملکرد واقعی قفل سخت)
 * - ۱ لاگ دریافت موفق از ربات تلگرام تامین‌کننده
 */
export async function seedChapterElevenFoundation() {
  const existingRates = await db.select().from(currencyExchangeRates);
  if (existingRates.length < 4) {
    const codes: SupportedCurrencyCode[] = ['USD', 'EUR', 'AED', 'CNY'];
    for (const code of codes) {
      const meta = SUPPORTED_CURRENCY_META[code];
      const prevRate = Math.round((meta.defaultRateToman * 0.985) / 50) * 50;
      await db
        .insert(currencyExchangeRates)
        .values({
          currencyCode: code,
          titleFa: meta.titleFa,
          rateToman: meta.defaultRateToman,
          previousRateToman: prevRate,
          safetyBufferPercent: code === 'EUR' ? 2.0 : 1.5,
          sourceMode: 'MANUAL_OVERRIDE',
          providerLabelFa: 'ثبت مرجع اولیه فصل ۱۱ (بازار آزاد)',
          updatedByUid: 'STAFF-WH2-PRC-03',
        })
        .onConflictDoNothing();
    }
  }

  const existingHistory = await db
    .select()
    .from(currencyRateHistory)
    .limit(1);
  if (existingHistory.length === 0) {
    await db.insert(currencyRateHistory).values([
      {
        currencyCode: 'USD',
        previousRateToman: 67500,
        newRateToman: 68500,
        deltaPercent: 1.48,
        sourceMode: 'API_SYNC',
        noteFa: 'به‌روزرسانی نوبت صبح نرخ دلار آزاد جهت بازبینی کاتالوگ ابزارآلات',
        actorUid: 'STAFF-WH2-PRC-03',
      },
      {
        currencyCode: 'EUR',
        previousRateToman: 73100,
        newRateToman: 74200,
        deltaPercent: 1.5,
        sourceMode: 'MANUAL_OVERRIDE',
        noteFa: 'اعمال نرخ حواله یورو برای ترازهای لیزری لایکا',
        actorUid: 'STAFF-SUPER-01',
      },
      {
        currencyCode: 'AED',
        previousRateToman: 18400,
        newRateToman: 18650,
        deltaPercent: 1.36,
        sourceMode: 'API_SYNC',
        noteFa: 'ثبت نرخ حواله درهم دبی برای تامین‌کنندگان کمپینگ',
        actorUid: 'STAFF-WH2-PRC-03',
      },
    ]);
  }

  const rule = await getOrCreateDefaultPricingRule();

  const existingDrafts = await db.select().from(priceUpdateDrafts).limit(1);
  if (existingDrafts.length === 0) {
    const allProducts = await db.select().from(products);
    const allVariants = await db.select().from(productVariants);
    const productById = new Map(allProducts.map((p) => [p.id, p]));

    const sampleTargets = allVariants.slice(0, 4);
    if (sampleTargets.length > 0) {
      const draftCode = 'PRC-1404-301';
      const draftItemsPayload: Array<typeof priceUpdateDraftItems.$inferInsert> = [];
      let floorViolationCount = 0;
      let jumpWarningCount = 0;

      for (let i = 0; i < sampleTargets.length; i += 1) {
        const variant = sampleTargets[i];
        const prod = productById.get(variant.productId);
        if (!prod) continue;

        const costBasis = computeCostBasisToman(
          variant.weightedAvgCostToman,
          variant.replacementCostToman,
          rule.costBasisMode as CostBasisMode
        );

        // ردیف دوم به عمد با قیمت زیر کف سود از لیست تامین‌کننده می‌آید تا قفل سخت کف سود عملاً تست و دیده شود
        const isIntentionalViolation = i === 1;
        const rawComputed = isIntentionalViolation
          ? Math.round(costBasis * 1.04)
          : Math.round(variant.priceToman * 1.045);

        const proposedPrice = applySmartRounding(
          rawComputed,
          rule.roundingStepToman,
          rule.roundingStrategy as RoundingStrategy
        );

        const evalRes = evaluateFloorMarginAndMetrics({
          proposedPriceToman: proposedPrice,
          costBasisToman: costBasis,
          floorMarginPercent: prod.floorMarginPercent,
          oldPriceToman: variant.priceToman,
          maxPriceJumpWarnPercent: rule.maxPriceJumpWarnPercent,
        });

        if (evalRes.isFloorViolation) floorViolationCount += 1;
        if (evalRes.isJumpWarning) jumpWarningCount += 1;

        draftItemsPayload.push({
          draftId: 0, // replaced after draft insert
          variantId: variant.id,
          productId: prod.id,
          sku: variant.sku,
          productTitleFa: prod.titleFa,
          variantLabelFa: `${variant.colorFa} — ${variant.sizeOrModelFa}`,
          currencyCode: prod.currencyCode,
          oldPriceToman: variant.priceToman,
          rawComputedPriceToman: rawComputed,
          proposedPriceToman: proposedPrice,
          proposedB2bPriceToman: computeB2bPriceToman(
            proposedPrice,
            rule.b2bDiscountPercent,
            costBasis
          ),
          proposedReplacementCostToman: variant.replacementCostToman,
          costBasisToman: costBasis,
          floorMarginPercent: prod.floorMarginPercent,
          minAllowedPriceToman: evalRes.minAllowedPriceToman,
          computedMarginPercent: evalRes.computedMarginPercent,
          priceChangePercent: evalRes.priceChangePercent,
          isFloorViolation: evalRes.isFloorViolation,
          isJumpWarning: evalRes.isJumpWarning,
          isSelectedForPublish: true,
          validationNoteFa: evalRes.validationNoteFa,
        });
      }

      const [draft] = await db
        .insert(priceUpdateDrafts)
        .values({
          draftCode,
          sourceType: 'TELEGRAM_BOT',
          titleFa: 'لیست قیمت صبحگاهی تامین‌کننده ابزارآلات (ربات تلگرام — نیازمند تایید مدیر)',
          sourceDetailFa:
            'دریافت‌شده از چت مجاز 104920188 (تامین‌کننده ولت‌مستر و آلپاین) — ۱ ردیف زیر کف سود مسدود شده است.',
          currencyCode: 'USD',
          appliedRateToman: 68500,
          roundingStrategySnapshot: rule.roundingStrategy,
          roundingStepSnapshot: rule.roundingStepToman,
          totalItemsCount: draftItemsPayload.length + 1,
          matchedItemsCount: draftItemsPayload.length,
          unmatchedSkusJson: ['SUP-UNKNOWN-9981'],
          floorViolationCount,
          jumpWarningCount,
          status: 'PENDING_APPROVAL',
          createdByUid: 'STAFF-WH2-PRC-03',
        })
        .onConflictDoNothing()
        .returning();

      if (draft && draftItemsPayload.length > 0) {
        await db.insert(priceUpdateDraftItems).values(
          draftItemsPayload.map((item) => ({
            ...item,
            draftId: draft.id,
          }))
        );

        await db
          .insert(telegramPricingIngestions)
          .values({
            ingestionCode: 'TG-PRC-1404-101',
            telegramChatId: '104920188',
            senderNameFa: 'مهندس سارا نادری (تامین ابزار مرکزی)',
            payloadKind: 'CSV_DOCUMENT',
            fileName: 'supplier-prices-1404-09.csv',
            rawLinesCount: draftItemsPayload.length + 1,
            matchedCount: draftItemsPayload.length,
            unmatchedCount: 1,
            draftId: draft.id,
            draftCode: draft.draftCode,
            status: 'DRAFT_CREATED',
            summaryFa: `فایل لیست قیمت تامین‌کننده دریافت شد؛ ${draftItemsPayload.length} تنوع تطبیق یافت و پیش‌نویس ${draft.draftCode} (با ${floorViolationCount} خطای کف سود) ایجاد گردید.`,
          })
          .onConflictDoNothing();
      }
    }
  }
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

function buildFallbackChapterElevenSnapshot(): ChapterElevenPricingSnapshot {
  const nowIso = new Date().toISOString();
  const codes: SupportedCurrencyCode[] = ['USD', 'EUR', 'AED', 'CNY'];
  const currencyRates: ChapterElevenCurrencyRateDTO[] = codes.map(
    (code, idx) => {
      const meta = SUPPORTED_CURRENCY_META[code];
      const prevRate = Math.round((meta.defaultRateToman * 0.985) / 50) * 50;
      return {
        id: idx + 1,
        currencyCode: code,
        titleFa: meta.titleFa,
        rateToman: meta.defaultRateToman,
        previousRateToman: prevRate,
        safetyBufferPercent: code === 'EUR' ? 2.0 : 1.5,
        sourceMode: 'MANUAL_OVERRIDE',
        providerLabelFa: 'ثبت مرجع اولیه فصل ۱۱ (بازار آزاد)',
        updatedByUid: 'STAFF-WH2-PRC-03',
        updatedAt: nowIso,
      };
    }
  );

  const pricingRule: ChapterElevenPricingRuleDTO = {
    id: 1,
    ruleKey: 'DEFAULT_PRICING_ENGINE',
    roundingStepToman: 50000,
    roundingStrategy: 'CEIL_STEP',
    enforceHardFloorLock: true,
    costBasisMode: 'MAX_OF_WEIGHTED_AND_REPLACEMENT',
    maxPriceJumpWarnPercent: 25,
    b2bDiscountPercent: 10,
    allowedTelegramChatIdsJson: ['104920188', '509812344'],
    telegramBotUsername: 'FooladGhollehPricingBot',
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: nowIso,
  };

  const sampleEvalOk = evaluateFloorMarginAndMetrics({
    proposedPriceToman: 10300000,
    costBasisToman: 7400000,
    floorMarginPercent: 15,
    oldPriceToman: 9850000,
    maxPriceJumpWarnPercent: 25,
  });
  const sampleEvalFloor = evaluateFloorMarginAndMetrics({
    proposedPriceToman: 12100000,
    costBasisToman: 11800000,
    floorMarginPercent: 15,
    oldPriceToman: 16400000,
    maxPriceJumpWarnPercent: 25,
  });

  return {
    currencyRates,
    currencyRateHistory: [
      {
        id: 1,
        currencyCode: 'USD',
        previousRateToman: 67500,
        newRateToman: 68500,
        deltaPercent: 1.48,
        sourceMode: 'API_SYNC',
        noteFa: 'به‌روزرسانی نوبت صبح نرخ دلار آزاد جهت بازبینی کاتالوگ ابزارآلات',
        actorUid: 'STAFF-WH2-PRC-03',
        recordedAt: nowIso,
      },
      {
        id: 2,
        currencyCode: 'EUR',
        previousRateToman: 73100,
        newRateToman: 74200,
        deltaPercent: 1.5,
        sourceMode: 'MANUAL_OVERRIDE',
        noteFa: 'اعمال نرخ حواله یورو برای ترازهای لیزری لایکا',
        actorUid: 'STAFF-SUPER-01',
        recordedAt: nowIso,
      },
      {
        id: 3,
        currencyCode: 'AED',
        previousRateToman: 18400,
        newRateToman: 18650,
        deltaPercent: 1.36,
        sourceMode: 'API_SYNC',
        noteFa: 'ثبت نرخ حواله درهم دبی برای تامین‌کنندگان کمپینگ',
        actorUid: 'STAFF-WH2-PRC-03',
        recordedAt: nowIso,
      },
    ],
    pricingRule,
    priceUpdateDrafts: [
      {
        id: 1,
        draftCode: 'PRC-1404-301',
        sourceType: 'TELEGRAM_BOT',
        titleFa:
          'لیست قیمت صبحگاهی تامین‌کننده ابزارآلات (ربات تلگرام — نیازمند تایید مدیر)',
        sourceDetailFa:
          'دریافت‌شده از چت مجاز 104920188 — ۱ ردیف زیر کف سود مسدود شده است.',
        currencyCode: 'USD',
        appliedRateToman: 68500,
        roundingStrategySnapshot: 'CEIL_STEP',
        roundingStepSnapshot: 50000,
        totalItemsCount: 3,
        matchedItemsCount: 2,
        unmatchedSkusJson: ['SUP-UNKNOWN-9981'],
        floorViolationCount: 1,
        jumpWarningCount: sampleEvalFloor.isJumpWarning ? 1 : 0,
        status: 'PENDING_APPROVAL',
        createdByUid: 'STAFF-WH2-PRC-03',
        reviewedByUid: null,
        reviewNoteFa: null,
        publishedAt: null,
        createdAt: nowIso,
        items: [
          {
            id: 1,
            draftId: 1,
            variantId: 1,
            productId: 1,
            sku: 'FG-DRL-20V-BLK-2A',
            productTitleFa: 'دریل شارژی چکشی براش‌لس ۲۰ ولت صنعتی ولت‌مستر',
            variantLabelFa: 'مشکی-نارنجی صنعتی — پک ۲ باتری ۲ آمپر + کیف BMC',
            currencyCode: 'USD',
            oldPriceToman: 9850000,
            rawComputedPriceToman: 10293000,
            proposedPriceToman: 10300000,
            proposedB2bPriceToman: computeB2bPriceToman(10300000, 10, 7400000),
            proposedReplacementCostToman: 7400000,
            costBasisToman: 7400000,
            floorMarginPercent: 15,
            minAllowedPriceToman: sampleEvalOk.minAllowedPriceToman,
            computedMarginPercent: sampleEvalOk.computedMarginPercent,
            priceChangePercent: sampleEvalOk.priceChangePercent,
            isFloorViolation: sampleEvalOk.isFloorViolation,
            isJumpWarning: sampleEvalOk.isJumpWarning,
            isSelectedForPublish: true,
            validationNoteFa: sampleEvalOk.validationNoteFa,
            updatedAt: nowIso,
          },
          {
            id: 2,
            draftId: 1,
            variantId: 2,
            productId: 2,
            sku: 'FG-TNT-4S-ORG-3P',
            productTitleFa:
              'چادر کوهنوردی ۴ فصل ژئودزیک دوپوش آلپاین پرو (۳ نفره)',
            variantLabelFa: 'نارنجی برفی — ۳ نفره + زیرانداز ضخیم',
            currencyCode: 'USD',
            oldPriceToman: 16400000,
            rawComputedPriceToman: 12080000,
            proposedPriceToman: 12100000,
            proposedB2bPriceToman: computeB2bPriceToman(12100000, 10, 11800000),
            proposedReplacementCostToman: 11800000,
            costBasisToman: 11800000,
            floorMarginPercent: 15,
            minAllowedPriceToman: sampleEvalFloor.minAllowedPriceToman,
            computedMarginPercent: sampleEvalFloor.computedMarginPercent,
            priceChangePercent: sampleEvalFloor.priceChangePercent,
            isFloorViolation: sampleEvalFloor.isFloorViolation,
            isJumpWarning: sampleEvalFloor.isJumpWarning,
            isSelectedForPublish: true,
            validationNoteFa: sampleEvalFloor.validationNoteFa,
            updatedAt: nowIso,
          },
        ],
      },
    ],
    telegramIngestions: [
      {
        id: 1,
        ingestionCode: 'TG-PRC-1404-101',
        telegramChatId: '104920188',
        senderNameFa: 'مهندس سارا نادری (تامین ابزار مرکزی)',
        payloadKind: 'CSV_DOCUMENT',
        fileName: 'supplier-prices-1404-09.csv',
        rawLinesCount: 3,
        matchedCount: 2,
        unmatchedCount: 1,
        draftId: 1,
        draftCode: 'PRC-1404-301',
        status: 'DRAFT_CREATED',
        summaryFa:
          'فایل لیست قیمت تامین‌کننده دریافت شد؛ ۲ تنوع تطبیق یافت و پیش‌نویس PRC-1404-301 (با ۱ خطای کف سود) ایجاد گردید.',
        createdAt: nowIso,
      },
    ],
    liveApiConfigured: Boolean(
      (process.env.CURRENCY_API_URL || '').trim() &&
        (process.env.CURRENCY_API_KEY || '').trim()
    ),
    telegramWebhookSecretConfigured: Boolean(
      (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim()
    ),
  };
}

export async function getChapterElevenPricingSnapshot(): Promise<ChapterElevenPricingSnapshot> {
  try {
    await seedChapterElevenFoundation();

    const [rates, history, rules, drafts, draftItems, ingestions] =
      await Promise.all([
        db
          .select()
          .from(currencyExchangeRates)
          .orderBy(currencyExchangeRates.id),
        db
          .select()
          .from(currencyRateHistory)
          .orderBy(desc(currencyRateHistory.recordedAt))
          .limit(20),
        db
          .select()
          .from(pricingEngineRules)
          .where(eq(pricingEngineRules.ruleKey, 'DEFAULT_PRICING_ENGINE'))
          .limit(1),
        db
          .select()
          .from(priceUpdateDrafts)
          .orderBy(desc(priceUpdateDrafts.createdAt))
          .limit(12),
        db
          .select()
          .from(priceUpdateDraftItems)
          .orderBy(priceUpdateDraftItems.id),
        db
          .select()
          .from(telegramPricingIngestions)
          .orderBy(desc(telegramPricingIngestions.createdAt))
          .limit(15),
      ]);

    const itemsByDraft = new Map<number, typeof draftItems>();
    for (const item of draftItems) {
      const arr = itemsByDraft.get(item.draftId) ?? [];
      arr.push(item);
      itemsByDraft.set(item.draftId, arr);
    }

    return {
      currencyRates: rates.map((r) => ({
        ...r,
        updatedAt: r.updatedAt.toISOString(),
      })) as ChapterElevenCurrencyRateDTO[],
      currencyRateHistory: history.map((h) => ({
        ...h,
        recordedAt: h.recordedAt.toISOString(),
      })) as ChapterElevenRateHistoryDTO[],
      pricingRule: rules[0]
        ? ({
            ...rules[0],
            roundingStrategy: rules[0].roundingStrategy as RoundingStrategy,
            costBasisMode: rules[0].costBasisMode as CostBasisMode,
            updatedAt: rules[0].updatedAt.toISOString(),
          } as ChapterElevenPricingRuleDTO)
        : null,
      priceUpdateDrafts: drafts.map((d) => ({
        ...d,
        publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null,
        createdAt: d.createdAt.toISOString(),
        items: (itemsByDraft.get(d.id) ?? []).map((it) => ({
          ...it,
          updatedAt: it.updatedAt.toISOString(),
        })),
      })) as ChapterElevenDraftDTO[],
      telegramIngestions: ingestions.map((ing) => ({
        ...ing,
        createdAt: ing.createdAt.toISOString(),
      })) as ChapterElevenTelegramIngestionDTO[],
      liveApiConfigured: Boolean(
        (process.env.CURRENCY_API_URL || '').trim() &&
          (process.env.CURRENCY_API_KEY || '').trim()
      ),
      telegramWebhookSecretConfigured: Boolean(
        (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim()
      ),
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      return buildFallbackChapterElevenSnapshot();
    }
    throw error;
  }
}

/**
 * همگام‌سازی نرخ چهار ارز (USD, EUR, AED, CNY) از API سرور
 */
export async function syncCurrencyRatesFromApi(params: {
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await assertPricingManagerAccess(params.actorUid);
  await seedChapterElevenFoundation();

  const existing = await db.select().from(currencyExchangeRates);
  const currentMap: Record<SupportedCurrencyCode, number> = {
    USD: 68500,
    EUR: 74200,
    AED: 18650,
    CNY: 9450,
  };
  for (const row of existing) {
    if (
      row.currencyCode === 'USD' ||
      row.currencyCode === 'EUR' ||
      row.currencyCode === 'AED' ||
      row.currencyCode === 'CNY'
    ) {
      currentMap[row.currencyCode] = row.rateToman;
    }
  }

  const syncRes = await fetchLiveCurrencyRatesFromApi(currentMap);
  const codes: SupportedCurrencyCode[] = ['USD', 'EUR', 'AED', 'CNY'];

  await db.transaction(async (tx) => {
    for (const code of codes) {
      const prev = currentMap[code];
      const next = syncRes.rates[code];
      const deltaPct =
        prev > 0 ? Number((((next - prev) / prev) * 100).toFixed(2)) : 0;

      await tx
        .update(currencyExchangeRates)
        .set({
          previousRateToman: prev,
          rateToman: next,
          sourceMode: 'API_SYNC',
          providerLabelFa: syncRes.providerLabelFa,
          updatedByUid: staff.uid,
          updatedAt: new Date(),
        })
        .where(eq(currencyExchangeRates.currencyCode, code));

      await tx.insert(currencyRateHistory).values({
        currencyCode: code,
        previousRateToman: prev,
        newRateToman: next,
        deltaPercent: deltaPct,
        sourceMode: 'API_SYNC',
        noteFa: syncRes.noteFa,
        actorUid: staff.uid,
      });
    }

    await tx.insert(auditLogs).values({
      actorUid: staff.uid,
      actorRole: staff.roles[0] || 'PRICING_MANAGER',
      action: 'CH11_CURRENCY_API_SYNC',
      entityType: 'CURRENCY_EXCHANGE_RATE',
      entityId: 'USD_EUR_AED_CNY',
      diffJson: {
        usedExternalApi: syncRes.usedExternalApi,
        rates: syncRes.rates,
      },
      ipAddress: params.ipAddress,
    });
  });

  return {
    messageFa: syncRes.noteFa,
    usedExternalApi: syncRes.usedExternalApi,
  };
}

/**
 * ثبت دستی نرخ ارز همراه با ضریب حاشیه اطمینان نوسان و ثبت تاریخچه
 */
export async function setManualCurrencyRate(params: {
  currencyCode: SupportedCurrencyCode;
  rateToman: number;
  safetyBufferPercent: number;
  noteFa?: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await assertPricingManagerAccess(params.actorUid);
  const parsed = manualRateUpdateSchema.parse({
    currencyCode: params.currencyCode,
    rateToman: params.rateToman,
    safetyBufferPercent: params.safetyBufferPercent,
    noteFa: params.noteFa,
  });

  const [existing] = await db
    .select()
    .from(currencyExchangeRates)
    .where(eq(currencyExchangeRates.currencyCode, parsed.currencyCode))
    .limit(1);

  if (!existing) {
    throw new Error(`ارز ${parsed.currencyCode} در جدول نرخ‌ها یافت نشد.`);
  }

  const prev = existing.rateToman;
  const deltaPercent =
    prev > 0 ? Number((((parsed.rateToman - prev) / prev) * 100).toFixed(2)) : 0;
  const noteFa =
    parsed.noteFa ||
    `ثبت دستی نرخ ${parsed.currencyCode} به مبلغ ${parsed.rateToman.toLocaleString('fa-IR')} تومان (حاشیه نوسان ${parsed.safetyBufferPercent}٪)`;

  await db.transaction(async (tx) => {
    await tx
      .update(currencyExchangeRates)
      .set({
        previousRateToman: prev,
        rateToman: parsed.rateToman,
        safetyBufferPercent: parsed.safetyBufferPercent,
        sourceMode: 'MANUAL_OVERRIDE',
        providerLabelFa: `ثبت دستی توسط ${staff.fullNameFa || staff.uid}`,
        updatedByUid: staff.uid,
        updatedAt: new Date(),
      })
      .where(eq(currencyExchangeRates.currencyCode, parsed.currencyCode));

    await tx.insert(currencyRateHistory).values({
      currencyCode: parsed.currencyCode,
      previousRateToman: prev,
      newRateToman: parsed.rateToman,
      deltaPercent,
      sourceMode: 'MANUAL_OVERRIDE',
      noteFa,
      actorUid: staff.uid,
    });

    await tx.insert(auditLogs).values({
      actorUid: staff.uid,
      actorRole: staff.roles[0] || 'PRICING_MANAGER',
      action: 'CH11_CURRENCY_MANUAL_OVERRIDE',
      entityType: 'CURRENCY_EXCHANGE_RATE',
      entityId: parsed.currencyCode,
      diffJson: {
        previousRateToman: prev,
        newRateToman: parsed.rateToman,
        safetyBufferPercent: parsed.safetyBufferPercent,
      },
      ipAddress: params.ipAddress,
    });
  });

  return {
    messageFa: `نرخ ${parsed.currencyCode} با موفقیت به ${parsed.rateToman.toLocaleString('fa-IR')} تومان تغییر یافت و در تاریخچه ثبت شد.`,
  };
}

/**
 * بازگشت (Rollback) نرخ ارز به یک رکورد قبلی از تاریخچه
 */
export async function rollbackCurrencyRate(params: {
  historyId: number;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await assertPricingManagerAccess(params.actorUid);
  const [hist] = await db
    .select()
    .from(currencyRateHistory)
    .where(eq(currencyRateHistory.id, params.historyId))
    .limit(1);

  if (!hist) {
    throw new Error('رکورد تاریخچه نرخ ارز یافت نشد.');
  }

  const [current] = await db
    .select()
    .from(currencyExchangeRates)
    .where(eq(currencyExchangeRates.currencyCode, hist.currencyCode))
    .limit(1);

  if (!current) {
    throw new Error(`ارز ${hist.currencyCode} در جدول فعال یافت نشد.`);
  }

  const targetRate = hist.previousRateToman;
  const deltaPercent =
    current.rateToman > 0
      ? Number(
          (((targetRate - current.rateToman) / current.rateToman) * 100).toFixed(2)
        )
      : 0;

  await db.transaction(async (tx) => {
    await tx
      .update(currencyExchangeRates)
      .set({
        previousRateToman: current.rateToman,
        rateToman: targetRate,
        sourceMode: 'ROLLBACK',
        providerLabelFa: `بازگشت (Rollback) به رکورد تاریخچه #${hist.id}`,
        updatedByUid: staff.uid,
        updatedAt: new Date(),
      })
      .where(eq(currencyExchangeRates.currencyCode, hist.currencyCode));

    await tx.insert(currencyRateHistory).values({
      currencyCode: hist.currencyCode,
      previousRateToman: current.rateToman,
      newRateToman: targetRate,
      deltaPercent,
      sourceMode: 'ROLLBACK',
      noteFa: `بازگشت دستی نرخ ${hist.currencyCode} به مقدار پیشین (${targetRate.toLocaleString('fa-IR')} تومان) از رکورد #${hist.id}`,
      actorUid: staff.uid,
    });

    await tx.insert(auditLogs).values({
      actorUid: staff.uid,
      actorRole: staff.roles[0] || 'PRICING_MANAGER',
      action: 'CH11_CURRENCY_ROLLBACK',
      entityType: 'CURRENCY_EXCHANGE_RATE',
      entityId: hist.currencyCode,
      diffJson: {
        fromRateToman: current.rateToman,
        restoredRateToman: targetRate,
        historyId: hist.id,
      },
      ipAddress: params.ipAddress,
    });
  });

  return {
    messageFa: `نرخ ${hist.currencyCode} با موفقیت به ${targetRate.toLocaleString('fa-IR')} تومان بازگردانده شد.`,
  };
}

/**
 * ذخیره تنظیمات رندسازی هوشمند، قفل سخت کف سود و فهرست چت‌های مجاز ربات تلگرام
 */
export async function updatePricingEngineRules(params: {
  roundingStepToman: number;
  roundingStrategy: RoundingStrategy;
  enforceHardFloorLock: boolean;
  costBasisMode: CostBasisMode;
  maxPriceJumpWarnPercent: number;
  b2bDiscountPercent: number;
  allowedTelegramChatIds: string[];
  telegramBotUsername: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await assertPricingManagerAccess(params.actorUid);
  const parsed = pricingRulesUpdateSchema.parse(params);
  await getOrCreateDefaultPricingRule();

  const [updated] = await db
    .update(pricingEngineRules)
    .set({
      roundingStepToman: parsed.roundingStepToman,
      roundingStrategy: parsed.roundingStrategy,
      enforceHardFloorLock: parsed.enforceHardFloorLock,
      costBasisMode: parsed.costBasisMode,
      maxPriceJumpWarnPercent: parsed.maxPriceJumpWarnPercent,
      b2bDiscountPercent: parsed.b2bDiscountPercent,
      allowedTelegramChatIdsJson: parsed.allowedTelegramChatIds,
      telegramBotUsername: parsed.telegramBotUsername,
      updatedByUid: staff.uid,
      updatedAt: new Date(),
    })
    .where(eq(pricingEngineRules.ruleKey, 'DEFAULT_PRICING_ENGINE'))
    .returning();

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: staff.roles[0] || 'PRICING_MANAGER',
    action: 'CH11_PRICING_RULES_UPDATED',
    entityType: 'PRICING_ENGINE_RULE',
    entityId: 'DEFAULT_PRICING_ENGINE',
    diffJson: parsed,
    ipAddress: params.ipAddress,
  });

  return {
    rule: updated,
    messageFa:
      'قوانین رندسازی هوشمند، قفل سخت کف سود و فهرست چت‌های مجاز تلگرام با موفقیت ذخیره شد.',
  };
}

/**
 * تولید خودکار پیش‌نویس تغییر قیمت از روی نرخ ارز فعال (USD / EUR / AED / CNY / ALL)
 */
export async function generateCurrencyRecalcDraft(params: {
  currencyCode: 'ALL' | SupportedCurrencyCode;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await assertPricingManagerAccess(params.actorUid);
  const rule = await getOrCreateDefaultPricingRule();
  const [rates, allProducts, allVariants] = await Promise.all([
    db.select().from(currencyExchangeRates),
    db.select().from(products),
    db.select().from(productVariants),
  ]);

  const rateByCode = new Map(rates.map((r) => [r.currencyCode, r]));
  const productById = new Map(allProducts.map((p) => [p.id, p]));

  const targetVariants = allVariants.filter((variant) => {
    const prod = productById.get(variant.productId);
    if (!prod || prod.currencyCode === 'IRT') return false;
    if (params.currencyCode === 'ALL') return true;
    return prod.currencyCode === params.currencyCode;
  });

  if (targetVariants.length === 0) {
    throw new Error(
      `هیچ تنوع کالایی با ارز مبنای «${params.currencyCode}» در کاتالوگ یافت نشد.`
    );
  }

  // محاسبه نرخ مرجع مبنا نسبت به نرخ پایه ۶۸,۵۰۰ برای حفظ نسبت تنوع‌های مختلف هر محصول
  const baselineRateMap: Record<string, number> = {
    USD: 68500,
    EUR: 74200,
    AED: 18650,
    CNY: 9450,
  };

  const draftCode = `PRC-1404-${crypto.randomInt(400, 999)}`;
  const itemsToInsert: Array<Omit<typeof priceUpdateDraftItems.$inferInsert, 'draftId'>> = [];
  let floorViolationCount = 0;
  let jumpWarningCount = 0;

  for (const variant of targetVariants) {
    const prod = productById.get(variant.productId);
    if (!prod) continue;
    const rateRow = rateByCode.get(prod.currencyCode);
    if (!rateRow) continue;

    const effectiveRate =
      rateRow.rateToman * (1 + rateRow.safetyBufferPercent / 100);
    const baselineRate = baselineRateMap[prod.currencyCode] || rateRow.rateToman;
    const ratio = effectiveRate / baselineRate;

    // قیمت خام جدید بر اساس نسبت نرخ ارز جدید به نرخ پایه (برای حفظ اختلاف قیمتی پک‌های مختلف هر محصول)
    const rawComputed = Math.round(variant.priceToman * ratio);
    const updatedReplacement = Math.round(variant.replacementCostToman * ratio);
    const costBasis = computeCostBasisToman(
      variant.weightedAvgCostToman,
      updatedReplacement,
      rule.costBasisMode as CostBasisMode
    );

    const proposedPrice = applySmartRounding(
      rawComputed,
      rule.roundingStepToman,
      rule.roundingStrategy as RoundingStrategy
    );

    const evalRes = evaluateFloorMarginAndMetrics({
      proposedPriceToman: proposedPrice,
      costBasisToman: costBasis,
      floorMarginPercent: prod.floorMarginPercent,
      oldPriceToman: variant.priceToman,
      maxPriceJumpWarnPercent: rule.maxPriceJumpWarnPercent,
    });

    if (evalRes.isFloorViolation) floorViolationCount += 1;
    if (evalRes.isJumpWarning) jumpWarningCount += 1;

    itemsToInsert.push({
      variantId: variant.id,
      productId: prod.id,
      sku: variant.sku,
      productTitleFa: prod.titleFa,
      variantLabelFa: `${variant.colorFa} — ${variant.sizeOrModelFa}`,
      currencyCode: prod.currencyCode,
      oldPriceToman: variant.priceToman,
      rawComputedPriceToman: rawComputed,
      proposedPriceToman: proposedPrice,
      proposedB2bPriceToman: computeB2bPriceToman(
        proposedPrice,
        rule.b2bDiscountPercent,
        costBasis
      ),
      proposedReplacementCostToman: updatedReplacement,
      costBasisToman: costBasis,
      floorMarginPercent: prod.floorMarginPercent,
      minAllowedPriceToman: evalRes.minAllowedPriceToman,
      computedMarginPercent: evalRes.computedMarginPercent,
      priceChangePercent: evalRes.priceChangePercent,
      isFloorViolation: evalRes.isFloorViolation,
      isJumpWarning: evalRes.isJumpWarning,
      isSelectedForPublish: true,
      validationNoteFa: evalRes.validationNoteFa,
    });
  }

  const appliedRateToman =
    params.currencyCode !== 'ALL'
      ? rateByCode.get(params.currencyCode)?.rateToman ?? null
      : rateByCode.get('USD')?.rateToman ?? null;

  const createdDraft = await db.transaction(async (tx) => {
    const [draft] = await tx
      .insert(priceUpdateDrafts)
      .values({
        draftCode,
        sourceType: 'CURRENCY_RECALC',
        titleFa:
          params.currencyCode === 'ALL'
            ? 'بازمحاسبه خودکار کل کاتالوگ ارزی (USD / EUR / AED / CNY)'
            : `بازمحاسبه قیمت کالاهای ارزی (${params.currencyCode}) با نرخ روز`,
        sourceDetailFa: `تولیدشده از نرخ‌های فعال با رندسازی ${rule.roundingStrategy} (گام ${rule.roundingStepToman.toLocaleString('fa-IR')} تومان)`,
        currencyCode: params.currencyCode === 'ALL' ? 'MIXED' : params.currencyCode,
        appliedRateToman,
        roundingStrategySnapshot: rule.roundingStrategy,
        roundingStepSnapshot: rule.roundingStepToman,
        totalItemsCount: itemsToInsert.length,
        matchedItemsCount: itemsToInsert.length,
        unmatchedSkusJson: [],
        floorViolationCount,
        jumpWarningCount,
        status: 'PENDING_APPROVAL',
        createdByUid: staff.uid,
      })
      .returning();

    await tx.insert(priceUpdateDraftItems).values(
      itemsToInsert.map((item) => ({
        ...item,
        draftId: draft.id,
      }))
    );

    await tx.insert(auditLogs).values({
      actorUid: staff.uid,
      actorRole: staff.roles[0] || 'PRICING_MANAGER',
      action: 'CH11_CURRENCY_RECALC_DRAFT_CREATED',
      entityType: 'PRICE_UPDATE_DRAFT',
      entityId: draft.draftCode,
      diffJson: {
        currencyCode: params.currencyCode,
        itemsCount: itemsToInsert.length,
        floorViolationCount,
      },
      ipAddress: params.ipAddress,
    });

    return draft;
  });

  return {
    draftCode: createdDraft.draftCode,
    draftId: createdDraft.id,
    messageFa: `پیش‌نویس ${createdDraft.draftCode} برای ${itemsToInsert.length} تنوع کالا با موفقیت تولید شد (در انتظار بررسی و تایید مدیر).`,
  };
}

/**
 * ایجاد پیش‌نویس تغییر قیمت از ردیف‌های استخراج‌شده از Excel/CSV یا ربات تلگرام
 */
export async function createDraftFromSupplierSheet(params: {
  sourceType: 'EXCEL_CSV_UPLOAD' | 'TELEGRAM_BOT';
  titleFa: string;
  sourceDetailFa: string;
  rows: ParsedSupplierRow[];
  telegramMeta?: {
    telegramChatId: string;
    senderNameFa: string;
    payloadKind: 'CSV_DOCUMENT' | 'XLSX_DOCUMENT' | 'TEXT_LIST';
    fileName?: string | null;
  };
  actorUid: string;
  ipAddress: string;
  bypassRbacForWebhook?: boolean;
}) {
  if (!params.bypassRbacForWebhook) {
    await assertPricingManagerAccess(params.actorUid);
  }

  if (params.rows.length === 0) {
    throw new Error(
      'هیچ ردیف معتبری با فرمت (SKU, قیمت) در فایل یا پیام ارسالی یافت نشد.'
    );
  }

  const rule = await getOrCreateDefaultPricingRule();
  const [rates, allProducts, allVariants] = await Promise.all([
    db.select().from(currencyExchangeRates),
    db.select().from(products),
    db.select().from(productVariants),
  ]);

  const rateByCode = new Map(rates.map((r) => [r.currencyCode, r]));
  const productById = new Map(allProducts.map((p) => [p.id, p]));
  const variantBySkuUpper = new Map(
    allVariants.map((v) => [v.sku.trim().toUpperCase(), v])
  );

  const seenSkus = new Set<string>();
  const unmatchedSkus: string[] = [];
  const itemsToInsert: Array<Omit<typeof priceUpdateDraftItems.$inferInsert, 'draftId'>> = [];
  let floorViolationCount = 0;
  let jumpWarningCount = 0;

  for (const row of params.rows) {
    const skuKey = row.sku.trim().toUpperCase();
    if (seenSkus.has(skuKey)) continue;
    seenSkus.add(skuKey);

    const variant = variantBySkuUpper.get(skuKey);
    if (!variant) {
      unmatchedSkus.push(skuKey);
      continue;
    }

    const prod = productById.get(variant.productId);
    if (!prod) {
      unmatchedSkus.push(skuKey);
      continue;
    }

    let rawComputedToman = Math.round(row.rawAmount);
    if (row.inputUnit !== 'TOMAN') {
      const rateRow = rateByCode.get(row.inputUnit);
      const effectiveRate = rateRow
        ? rateRow.rateToman * (1 + rateRow.safetyBufferPercent / 100)
        : SUPPORTED_CURRENCY_META[row.inputUnit].defaultRateToman;
      rawComputedToman = Math.round(row.rawAmount * effectiveRate);
    }

    const proposedReplacement =
      row.replacementCostToman && row.replacementCostToman > 0
        ? row.replacementCostToman
        : variant.replacementCostToman;

    const costBasis = computeCostBasisToman(
      variant.weightedAvgCostToman,
      proposedReplacement,
      rule.costBasisMode as CostBasisMode
    );

    const proposedPrice = applySmartRounding(
      rawComputedToman,
      rule.roundingStepToman,
      rule.roundingStrategy as RoundingStrategy
    );

    const evalRes = evaluateFloorMarginAndMetrics({
      proposedPriceToman: proposedPrice,
      costBasisToman: costBasis,
      floorMarginPercent: prod.floorMarginPercent,
      oldPriceToman: variant.priceToman,
      maxPriceJumpWarnPercent: rule.maxPriceJumpWarnPercent,
    });

    if (evalRes.isFloorViolation) floorViolationCount += 1;
    if (evalRes.isJumpWarning) jumpWarningCount += 1;

    itemsToInsert.push({
      variantId: variant.id,
      productId: prod.id,
      sku: variant.sku,
      productTitleFa: prod.titleFa,
      variantLabelFa: `${variant.colorFa} — ${variant.sizeOrModelFa}`,
      currencyCode: row.inputUnit === 'TOMAN' ? prod.currencyCode : row.inputUnit,
      oldPriceToman: variant.priceToman,
      rawComputedPriceToman: rawComputedToman,
      proposedPriceToman: proposedPrice,
      proposedB2bPriceToman: computeB2bPriceToman(
        proposedPrice,
        rule.b2bDiscountPercent,
        costBasis
      ),
      proposedReplacementCostToman: proposedReplacement,
      costBasisToman: costBasis,
      floorMarginPercent: prod.floorMarginPercent,
      minAllowedPriceToman: evalRes.minAllowedPriceToman,
      computedMarginPercent: evalRes.computedMarginPercent,
      priceChangePercent: evalRes.priceChangePercent,
      isFloorViolation: evalRes.isFloorViolation,
      isJumpWarning: evalRes.isJumpWarning,
      isSelectedForPublish: true,
      validationNoteFa: row.noteFa
        ? `${evalRes.validationNoteFa} | یادداشت تامین‌کننده: ${row.noteFa}`
        : evalRes.validationNoteFa,
    });
  }

  if (itemsToInsert.length === 0) {
    if (params.telegramMeta) {
      await recordTelegramIngestionLog({
        telegramChatId: params.telegramMeta.telegramChatId,
        senderNameFa: params.telegramMeta.senderNameFa,
        payloadKind: params.telegramMeta.payloadKind,
        fileName: params.telegramMeta.fileName || null,
        rawLinesCount: params.rows.length,
        matchedCount: 0,
        unmatchedCount: unmatchedSkus.length,
        status: 'PARSE_ERROR',
        summaryFa: `هیچ SKU معتبری از ${params.rows.length} ردیف با کاتالوگ فروشگاه تطبیق نیافت.`,
      });
    }
    throw new Error(
      `هیچ‌یک از کدهای SKU ورودی (${unmatchedSkus.slice(0, 4).join('، ')}) با کاتالوگ فعلی فروشگاه مطابقت نداشت.`
    );
  }

  const draftCode = `PRC-1404-${crypto.randomInt(400, 999)}`;

  const createdDraft = await db.transaction(async (tx) => {
    const [draft] = await tx
      .insert(priceUpdateDrafts)
      .values({
        draftCode,
        sourceType: params.sourceType,
        titleFa: params.titleFa,
        sourceDetailFa: params.sourceDetailFa,
        currencyCode: 'MIXED',
        appliedRateToman: rateByCode.get('USD')?.rateToman ?? null,
        roundingStrategySnapshot: rule.roundingStrategy,
        roundingStepSnapshot: rule.roundingStepToman,
        totalItemsCount: params.rows.length,
        matchedItemsCount: itemsToInsert.length,
        unmatchedSkusJson: unmatchedSkus,
        floorViolationCount,
        jumpWarningCount,
        status: 'PENDING_APPROVAL',
        createdByUid: params.actorUid,
      })
      .returning();

    await tx.insert(priceUpdateDraftItems).values(
      itemsToInsert.map((item) => ({
        ...item,
        draftId: draft.id,
      }))
    );

    if (params.telegramMeta) {
      const ingestionCode = `TG-PRC-1404-${crypto.randomInt(200, 999)}`;
      await tx.insert(telegramPricingIngestions).values({
        ingestionCode,
        telegramChatId: params.telegramMeta.telegramChatId,
        senderNameFa: params.telegramMeta.senderNameFa,
        payloadKind: params.telegramMeta.payloadKind,
        fileName: params.telegramMeta.fileName || null,
        rawLinesCount: params.rows.length,
        matchedCount: itemsToInsert.length,
        unmatchedCount: unmatchedSkus.length,
        draftId: draft.id,
        draftCode: draft.draftCode,
        status: 'DRAFT_CREATED',
        summaryFa: `دریافت موفق از چت ${params.telegramMeta.telegramChatId} — ${itemsToInsert.length} SKU تطبیق یافت، ${unmatchedSkus.length} نامنطبق، ${floorViolationCount} خطای کف سود.`,
      });
    }

    await tx.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: params.bypassRbacForWebhook ? 'TELEGRAM_BOT' : 'PRICING_MANAGER',
      action: `CH11_DRAFT_IMPORT_${params.sourceType}`,
      entityType: 'PRICE_UPDATE_DRAFT',
      entityId: draft.draftCode,
      diffJson: {
        matchedCount: itemsToInsert.length,
        unmatchedCount: unmatchedSkus.length,
        floorViolationCount,
      },
      ipAddress: params.ipAddress,
    });

    return draft;
  });

  return {
    draftId: createdDraft.id,
    draftCode: createdDraft.draftCode,
    matchedCount: itemsToInsert.length,
    unmatchedSkus,
    floorViolationCount,
    messageFa: `پیش‌نویس ${createdDraft.draftCode} با ${itemsToInsert.length} کالای منطبق (${unmatchedSkus.length} SKU نامنطبق و ${floorViolationCount} مورد زیر کف سود) آماده بررسی مدیر شد.`,
  };
}

export async function recordTelegramIngestionLog(params: {
  telegramChatId: string;
  senderNameFa: string;
  payloadKind: 'CSV_DOCUMENT' | 'XLSX_DOCUMENT' | 'TEXT_LIST';
  fileName: string | null;
  rawLinesCount: number;
  matchedCount: number;
  unmatchedCount: number;
  status: 'REJECTED_UNAUTHORIZED' | 'PARSE_ERROR';
  summaryFa: string;
}) {
  const ingestionCode = `TG-PRC-1404-${crypto.randomInt(200, 999)}`;
  await db.insert(telegramPricingIngestions).values({
    ingestionCode,
    telegramChatId: params.telegramChatId,
    senderNameFa: params.senderNameFa,
    payloadKind: params.payloadKind,
    fileName: params.fileName,
    rawLinesCount: params.rawLinesCount,
    matchedCount: params.matchedCount,
    unmatchedCount: params.unmatchedCount,
    status: params.status,
    summaryFa: params.summaryFa,
  });
}

/**
 * ویرایش دستی قیمت پیشنهادی یا انتخاب/عدم انتخاب یک ردیف در پیش‌نویس پیش از انتشار
 */
export async function updateDraftItemProposal(params: {
  draftItemId: number;
  proposedPriceToman?: number;
  isSelectedForPublish?: boolean;
  actorUid: string;
  ipAddress: string;
}) {
  await assertPricingManagerAccess(params.actorUid);

  const [item] = await db
    .select()
    .from(priceUpdateDraftItems)
    .where(eq(priceUpdateDraftItems.id, params.draftItemId))
    .limit(1);

  if (!item) {
    throw new Error('ردیف پیش‌نویس قیمت یافت نشد.');
  }

  const [draft] = await db
    .select()
    .from(priceUpdateDrafts)
    .where(eq(priceUpdateDrafts.id, item.draftId))
    .limit(1);

  if (!draft || draft.status !== 'PENDING_APPROVAL') {
    throw new Error('فقط پیش‌نویس‌های در انتظار تایید قابل ویرایش هستند.');
  }

  const rule = await getOrCreateDefaultPricingRule();
  const nextProposed =
    typeof params.proposedPriceToman === 'number' && params.proposedPriceToman > 0
      ? Math.round(params.proposedPriceToman)
      : item.proposedPriceToman;
  const nextSelected =
    typeof params.isSelectedForPublish === 'boolean'
      ? params.isSelectedForPublish
      : item.isSelectedForPublish;

  const evalRes = evaluateFloorMarginAndMetrics({
    proposedPriceToman: nextProposed,
    costBasisToman: item.costBasisToman,
    floorMarginPercent: item.floorMarginPercent,
    oldPriceToman: item.oldPriceToman,
    maxPriceJumpWarnPercent: rule.maxPriceJumpWarnPercent,
  });

  const nextB2b = computeB2bPriceToman(
    nextProposed,
    rule.b2bDiscountPercent,
    item.costBasisToman
  );

  await db.transaction(async (tx) => {
    await tx
      .update(priceUpdateDraftItems)
      .set({
        proposedPriceToman: nextProposed,
        proposedB2bPriceToman: nextB2b,
        minAllowedPriceToman: evalRes.minAllowedPriceToman,
        computedMarginPercent: evalRes.computedMarginPercent,
        priceChangePercent: evalRes.priceChangePercent,
        isFloorViolation: evalRes.isFloorViolation,
        isJumpWarning: evalRes.isJumpWarning,
        isSelectedForPublish: nextSelected,
        validationNoteFa: evalRes.validationNoteFa,
        updatedAt: new Date(),
      })
      .where(eq(priceUpdateDraftItems.id, item.id));

    const siblingItems = await tx
      .select()
      .from(priceUpdateDraftItems)
      .where(eq(priceUpdateDraftItems.draftId, item.draftId));

    const violationCount = siblingItems.filter(
      (s) => s.isSelectedForPublish && s.isFloorViolation
    ).length;
    const jumpCount = siblingItems.filter(
      (s) => s.isSelectedForPublish && s.isJumpWarning
    ).length;

    await tx
      .update(priceUpdateDrafts)
      .set({
        floorViolationCount: violationCount,
        jumpWarningCount: jumpCount,
      })
      .where(eq(priceUpdateDrafts.id, item.draftId));
  });

  return {
    messageFa: `ردیف ${item.sku} به‌روزرسانی شد (${evalRes.isFloorViolation ? 'همچنان زیر کف سود مجاز' : 'مطابق کف سود مجاز'}).`,
  };
}

/**
 * تایید نهایی و انتشار اتمیک پیش‌نویس قیمت در کاتالوگ (با اجرای سخت‌گیرانه قفل کف سود روی سرور) یا رد پیش‌نویس
 */
export async function publishOrRejectPriceDraft(params: {
  draftId: number;
  decision: 'APPROVE' | 'REJECT';
  reviewNoteFa?: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await assertPricingManagerAccess(params.actorUid);

  return db.transaction(async (tx) => {
    const [draft] = await tx
      .select()
      .from(priceUpdateDrafts)
      .where(eq(priceUpdateDrafts.id, params.draftId))
      .limit(1);

    if (!draft) {
      throw new Error('پیش‌نویس تغییر قیمت یافت نشد.');
    }

    if (draft.status !== 'PENDING_APPROVAL') {
      throw new Error(
        `این پیش‌نویس قبلاً با وضعیت «${draft.status}» تعیین تکلیف شده است.`
      );
    }

    if (params.decision === 'REJECT') {
      await tx
        .update(priceUpdateDrafts)
        .set({
          status: 'REJECTED',
          reviewedByUid: staff.uid,
          reviewNoteFa:
            params.reviewNoteFa?.trim() ||
            'پیش‌نویس توسط مدیر قیمت‌گذاری رد شد و هیچ تغییری در فروشگاه اعمال نگردید.',
        })
        .where(eq(priceUpdateDrafts.id, draft.id));

      await tx.insert(auditLogs).values({
        actorUid: staff.uid,
        actorRole: staff.roles[0] || 'PRICING_MANAGER',
        action: 'CH11_PRICE_DRAFT_REJECTED',
        entityType: 'PRICE_UPDATE_DRAFT',
        entityId: draft.draftCode,
        diffJson: { reviewNoteFa: params.reviewNoteFa || null },
        ipAddress: params.ipAddress,
      });

      return {
        updatedCount: 0,
        messageFa: `پیش‌نویس ${draft.draftCode} رد شد و قیمت‌های فروشگاه بدون تغییر باقی ماندند.`,
      };
    }

    const [rule] = await tx
      .select()
      .from(pricingEngineRules)
      .where(eq(pricingEngineRules.ruleKey, 'DEFAULT_PRICING_ENGINE'))
      .limit(1);

    const enforceHardFloorLock = rule ? rule.enforceHardFloorLock : true;
    const costBasisMode = (rule?.costBasisMode ||
      'MAX_OF_WEIGHTED_AND_REPLACEMENT') as CostBasisMode;

    const draftItems = await tx
      .select()
      .from(priceUpdateDraftItems)
      .where(eq(priceUpdateDraftItems.draftId, draft.id));

    const selectedItems = draftItems.filter((it) => it.isSelectedForPublish);
    if (selectedItems.length === 0) {
      throw new Error(
        'حداقل یک ردیف باید برای انتشار در فروشگاه انتخاب شده باشد.'
      );
    }

    // ارزیابی مجدد قفل سخت کف سود درون تراکنش دیتابیس (Server-Side Hard Floor-Margin Lock)
    const violatingSkus: string[] = [];
    for (const item of selectedItems) {
      const [liveVariant] = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, item.variantId))
        .limit(1);
      const [liveProduct] = await tx
        .select()
        .from(products)
        .where(eq(products.id, item.productId))
        .limit(1);

      if (!liveVariant || !liveProduct) continue;

      const liveCostBasis = computeCostBasisToman(
        liveVariant.weightedAvgCostToman,
        Math.max(liveVariant.replacementCostToman, item.proposedReplacementCostToman),
        costBasisMode
      );

      const recheck = evaluateFloorMarginAndMetrics({
        proposedPriceToman: item.proposedPriceToman,
        costBasisToman: liveCostBasis,
        floorMarginPercent: liveProduct.floorMarginPercent,
        oldPriceToman: liveVariant.priceToman,
        maxPriceJumpWarnPercent: rule?.maxPriceJumpWarnPercent ?? 25,
      });

      if (enforceHardFloorLock && recheck.isFloorViolation) {
        violatingSkus.push(
          `${item.sku} (سود ${recheck.computedMarginPercent}٪ < کف ${liveProduct.floorMarginPercent}٪)`
        );
      }
    }

    if (violatingSkus.length > 0) {
      throw new Error(
        `انتشار توسط قفل سخت کف سود مسدود شد! ردیف‌های زیر حاشیه سود کمتر از کف مجاز دارند؛ ابتدا قیمت آن‌ها را اصلاح کنید یا تیک انتشار آن‌ها را بردارید: ${violatingSkus.join(' | ')}`
      );
    }

    // انتشار اتمیک قیمت‌های تاییدشده روی product_variants
    for (const item of selectedItems) {
      await tx
        .update(productVariants)
        .set({
          priceToman: item.proposedPriceToman,
          b2bPriceToman: item.proposedB2bPriceToman,
          replacementCostToman: item.proposedReplacementCostToman,
        })
        .where(eq(productVariants.id, item.variantId));
    }

    await tx
      .update(priceUpdateDrafts)
      .set({
        status: 'APPROVED_PUBLISHED',
        reviewedByUid: staff.uid,
        reviewNoteFa:
          params.reviewNoteFa?.trim() ||
          `تایید نهایی و انتشار هم‌زمان ${selectedItems.length} تنوع در ویترین فروشگاه و فید ترب.`,
        publishedAt: new Date(),
      })
      .where(eq(priceUpdateDrafts.id, draft.id));

    await tx.insert(auditLogs).values({
      actorUid: staff.uid,
      actorRole: staff.roles[0] || 'PRICING_MANAGER',
      action: 'CH11_PRICE_DRAFT_APPROVED_PUBLISHED',
      entityType: 'PRICE_UPDATE_DRAFT',
      entityId: draft.draftCode,
      diffJson: {
        publishedVariantsCount: selectedItems.length,
        skus: selectedItems.map((s) => s.sku),
      },
      ipAddress: params.ipAddress,
    });

    return {
      updatedCount: selectedItems.length,
      messageFa: `پیش‌نویس ${draft.draftCode} با موفقیت تایید شد و قیمت ${selectedItems.length} تنوع کالا در فروشگاه و فید ترب به‌روزرسانی گردید.`,
    };
  });
}

export async function getAuthorizedTelegramChatIds(): Promise<string[]> {
  const rule = await getOrCreateDefaultPricingRule();
  return Array.isArray(rule.allowedTelegramChatIdsJson)
    ? rule.allowedTelegramChatIdsJson.map((id) => String(id).trim())
    : [];
}
