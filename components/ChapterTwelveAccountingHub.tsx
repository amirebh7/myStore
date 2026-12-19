'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Building2,
  Calculator,
  Calendar,
  CheckCircle2,
  Coins,
  DollarSign,
  FileSpreadsheet,
  Layers,
  Lock,
  PackageCheck,
  Percent,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Warehouse,
} from 'lucide-react';
import JalaliRangeCalendar, {
  type JalaliDateRange,
} from './JalaliRangeCalendar.tsx';
import {
  formatJalaliDate,
  formatJalaliDateTime,
  formatToman,
} from '../lib/jalali.ts';
import {
  ALLOWED_SYNC_INTERVALS,
  calculateMovingWeightedAverage,
  CHANNEL_LABELS_FA,
  computeOptionalVariantPrice,
  computePnlSummary,
  OVERHEAD_CATEGORY_LABELS_FA,
  type ChapterTwelveAccountingSnapshot,
  type ChannelRuleRecord,
  type OverheadCategory,
  type SalesChannelCode,
  type VariantPricingMode,
  type VariantPricingRuleRecord,
} from '../lib/accounting/cost-and-pricing-engine.ts';

interface ChapterTwelveAccountingHubProps {
  initialAccounting: ChapterTwelveAccountingSnapshot | null;
}

type AccountingTabKey =
  | 'PNL_AND_ILLUSION'
  | 'PRICING_AND_COGS'
  | 'OVERHEAD_AND_CHANNELS'
  | 'VALUATION_AND_EXCEL';

const STAFF_OPERATORS = [
  { uid: 'STAFF-SUPER-01', labelFa: 'مدیرکل (SUPER_ADMIN) — دسترسی کامل' },
  { uid: 'STAFF-FIN-01', labelFa: 'کارشناس مالی (FINANCE_SPECIALIST) — مجاز' },
  {
    uid: 'STAFF-PRICE-01',
    labelFa: 'مدیر قیمت‌گذاری (PRICING_MANAGER) — فقط نرخ ارز و قیمت',
  },
  {
    uid: 'STAFF-WH-TOOLS-01',
    labelFa: 'مدیر انبار (WAREHOUSE_MANAGER) — تست مسدودیت ۴۰۳',
  },
  {
    uid: 'STAFF-SUPPORT-01',
    labelFa: 'کارشناس پشتیبانی (SUPPORT_RMA) — تست مسدودیت ۴۰۳',
  },
];

const INITIAL_JALALI_RANGE: JalaliDateRange = {
  from: new Date('2026-11-22T00:00:00.000Z'),
  to: new Date('2026-12-12T20:29:59.999Z'),
  labelFa: 'بازه جاری آذر ۱۴۰۴ (کل سفارش‌های ثبت‌شده)',
};

const SYNC_INTERVAL_LABELS_FA: Record<number, string> = {
  15: 'هر ۱۵ دقیقه (نوسان شدید بازار)',
  60: 'هر ۱ ساعت (استاندارد پیشنهادی)',
  240: 'هر ۴ ساعت',
  1440: 'روزانه (هر ۲۴ ساعت)',
};

function triggerExcelDownload(fileName: string, excelXml: string) {
  const blob = new Blob([excelXml], {
    type: 'application/vnd.ms-excel;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function ChapterTwelveAccountingHub({
  initialAccounting,
}: ChapterTwelveAccountingHubProps) {
  const [accounting, setAccounting] =
    useState<ChapterTwelveAccountingSnapshot | null>(initialAccounting);
  const [activeTab, setActiveTab] =
    useState<AccountingTabKey>('PNL_AND_ILLUSION');
  const [actorUid, setActorUid] = useState<string>('STAFF-SUPER-01');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // فیلترهای تب P&L
  const [jalaliRange, setJalaliRange] =
    useState<JalaliDateRange>(INITIAL_JALALI_RANGE);
  const [showCalendar, setShowCalendar] = useState<boolean>(false);
  const [channelFilter, setChannelFilter] = useState<string>('ALL');

  // تنظیمات فید نرخ دلار API
  const [fxRateInput, setFxRateInput] = useState<string>(
    String(initialAccounting?.fxConfig.usdRateToman ?? 83200)
  );
  const [fxAutoSync, setFxAutoSync] = useState<boolean>(
    initialAccounting?.fxConfig.autoSyncEnabled ?? true
  );
  const [fxIntervalMinutes, setFxIntervalMinutes] = useState<number>(
    initialAccounting?.fxConfig.syncIntervalMinutes ?? 60
  );
  const [fxRoundingStep, setFxRoundingStep] = useState<number>(
    initialAccounting?.fxConfig.roundingStepToman ?? 10000
  );

  // ویرایشگر قاعده قیمت‌گذاری اختیاری هر کالا
  const [editingVariantId, setEditingVariantId] = useState<number>(
    initialAccounting?.pricingRules[0]?.variantId ?? 1
  );
  const [editPricingMode, setEditPricingMode] = useState<VariantPricingMode>(
    initialAccounting?.pricingRules[0]?.pricingMode ?? 'BASE_PLUS_USD_FACTOR'
  );
  const [editFixedOrBaseToman, setEditFixedOrBaseToman] = useState<string>(
    String(initialAccounting?.pricingRules[0]?.fixedOrBaseToman ?? 5000000)
  );
  const [editUsdFactor, setEditUsdFactor] = useState<string>(
    String((initialAccounting?.pricingRules[0]?.usdFactorCents ?? 8200) / 100)
  );
  const [editReplacementUsdFactor, setEditReplacementUsdFactor] =
    useState<string>(
      String(
        (initialAccounting?.pricingRules[0]?.replacementUsdFactorCents ??
          11200) / 100
      )
    );
  const [editFloorMargin, setEditFloorMargin] = useState<string>(
    String(initialAccounting?.pricingRules[0]?.floorMarginPercent ?? 14)
  );

  // فرم ثبت سند خرید (میانگین موزون / سریال)
  const [receiptVariantId, setReceiptVariantId] = useState<number>(1);
  const [receiptWarehouseId, setReceiptWarehouseId] = useState<number>(1);
  const [receiptCostingMethod, setReceiptCostingMethod] = useState<
    'SERIAL_SPECIFIC' | 'WEIGHTED_AVERAGE'
  >('SERIAL_SPECIFIC');
  const [receiptQty, setReceiptQty] = useState<string>('6');
  const [receiptUnitPurchase, setReceiptUnitPurchase] =
    useState<string>('8400000');
  const [receiptLandedOverhead, setReceiptLandedOverhead] =
    useState<string>('180000');
  const [receiptReplacementCost, setReceiptReplacementCost] =
    useState<string>('9450000');
  const [receiptBatchSerial, setReceiptBatchSerial] = useState<string>(
    'SN-DRL-20V-9101 تا SN-DRL-20V-9106'
  );
  const [receiptSupplier, setReceiptSupplier] = useState<string>(
    'تامین صنعتی فولاد تجارت خراسان'
  );

  // فرم ثبت هزینه سربار عملیاتی
  const [expenseTitle, setExpenseTitle] = useState<string>('');
  const [expenseCategory, setExpenseCategory] =
    useState<OverheadCategory>('MARKETING_ADS');
  const [expenseWarehouseId, setExpenseWarehouseId] = useState<string>('ALL');
  const [expenseAmount, setExpenseAmount] = useState<string>('850000');
  const [expenseAllocation, setExpenseAllocation] = useState<
    'REVENUE_SHARE_PRO_RATA' | 'PER_ORDER_FIXED'
  >('REVENUE_SHARE_PRO_RATA');
  const [expensePeriod, setExpensePeriod] = useState<string>('آذر ۱۴۰۴');
  const [expenseNotes, setExpenseNotes] = useState<string>('');

  // ویرایشگر قواعد کانال فروش
  const [channelDrafts, setChannelDrafts] = useState<
    Record<
      SalesChannelCode,
      {
        commissionPercent: string;
        packagingCostPerOrderToman: string;
        shippingSubsidyOrDiffToman: string;
        paymentGatewayFeePercent: string;
      }
    >
  >(() => {
    const initial: Record<
      string,
      {
        commissionPercent: string;
        packagingCostPerOrderToman: string;
        shippingSubsidyOrDiffToman: string;
        paymentGatewayFeePercent: string;
      }
    > = {};
    for (const c of initialAccounting?.channelRules ?? []) {
      initial[c.channelCode] = {
        commissionPercent: String(c.commissionPercentTenths / 10),
        packagingCostPerOrderToman: String(c.packagingCostPerOrderToman),
        shippingSubsidyOrDiffToman: String(c.shippingSubsidyOrDiffToman),
        paymentGatewayFeePercent: String(c.paymentGatewayFeePercentTenths / 10),
      };
    }
    return initial as Record<
      SalesChannelCode,
      {
        commissionPercent: string;
        packagingCostPerOrderToman: string;
        shippingSubsidyOrDiffToman: string;
        paymentGatewayFeePercent: string;
      }
    >;
  });

  // فیلتر انبار در تب ارزش‌گذاری
  const [valuationWarehouseFilter, setValuationWarehouseFilter] =
    useState<string>('ALL');

  const hydrateFormsFromSnapshot = (snap: ChapterTwelveAccountingSnapshot) => {
    setFxRateInput(String(snap.fxConfig.usdRateToman));
    setFxAutoSync(snap.fxConfig.autoSyncEnabled);
    setFxIntervalMinutes(snap.fxConfig.syncIntervalMinutes);
    setFxRoundingStep(snap.fxConfig.roundingStepToman);

    const nextDrafts: Record<
      string,
      {
        commissionPercent: string;
        packagingCostPerOrderToman: string;
        shippingSubsidyOrDiffToman: string;
        paymentGatewayFeePercent: string;
      }
    > = {};
    for (const c of snap.channelRules) {
      nextDrafts[c.channelCode] = {
        commissionPercent: String(c.commissionPercentTenths / 10),
        packagingCostPerOrderToman: String(c.packagingCostPerOrderToman),
        shippingSubsidyOrDiffToman: String(c.shippingSubsidyOrDiffToman),
        paymentGatewayFeePercent: String(c.paymentGatewayFeePercentTenths / 10),
      };
    }
    setChannelDrafts(
      nextDrafts as Record<
        SalesChannelCode,
        {
          commissionPercent: string;
          packagingCostPerOrderToman: string;
          shippingSubsidyOrDiffToman: string;
          paymentGatewayFeePercent: string;
        }
      >
    );
  };

  useEffect(() => {
    if (initialAccounting) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/bff/accounting', { cache: 'no-store' });
        const data = (await res.json()) as {
          ok?: boolean;
          accounting?: ChapterTwelveAccountingSnapshot;
        };
        if (active && data.ok && data.accounting) {
          setAccounting(data.accounting);
          hydrateFormsFromSnapshot(data.accounting);
        }
      } catch {
        // خطای شبکه در حالت بارگذاری اولیه بی‌سروصدا مدیریت می‌شود
      }
    })();
    return () => {
      active = false;
    };
  }, [initialAccounting]);

  const selectRuleForEditing = (rule: VariantPricingRuleRecord) => {
    setEditingVariantId(rule.variantId);
    setEditPricingMode(rule.pricingMode);
    setEditFixedOrBaseToman(String(rule.fixedOrBaseToman));
    setEditUsdFactor(String(rule.usdFactorCents / 100));
    setEditReplacementUsdFactor(String(rule.replacementUsdFactorCents / 100));
    setEditFloorMargin(String(rule.floorMarginPercent));
  };

  const callAccountingBff = async (
    action: string,
    payload: Record<string, unknown> = {}
  ) => {
    setBusyAction(action);
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/accounting', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action,
          actorUid,
          ...payload,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        accounting?: ChapterTwelveAccountingSnapshot;
        fileName?: string;
        excelXml?: string;
      };

      if (!res.ok || !data.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'اجرای عملیات حسابداری با خطا مواجه شد.',
        });
        return null;
      }

      if (data.accounting) {
        setAccounting(data.accounting);
        hydrateFormsFromSnapshot(data.accounting);
      }

      if (data.message) {
        setFeedback({ type: 'success', text: data.message });
      }
      return data;
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطا در برقراری ارتباط با سرویس حسابداری فصل ۱۲.',
      });
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefresh = async () => {
    setBusyAction('REFRESH');
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/accounting', { cache: 'no-store' });
      const data = (await res.json()) as {
        ok?: boolean;
        accounting?: ChapterTwelveAccountingSnapshot;
      };
      if (data.ok && data.accounting) {
        setAccounting(data.accounting);
        hydrateFormsFromSnapshot(data.accounting);
        setFeedback({
          type: 'success',
          text: 'آخرین داده‌های موتور حسابداری، نرخ دلار و دفتر سود سفارش‌ها بارگذاری شد.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const filteredLedgers = useMemo(() => {
    if (!accounting) return [];
    const fromMs = jalaliRange.from.getTime();
    const toMs = jalaliRange.to.getTime();
    return accounting.orderLedgers.filter((l) => {
      if (channelFilter !== 'ALL' && l.salesChannel !== channelFilter) {
        return false;
      }
      const orderMs = Date.parse(l.orderCreatedAt);
      if (Number.isFinite(orderMs)) {
        if (orderMs < fromMs || orderMs > toMs) return false;
      }
      return true;
    });
  }, [accounting, channelFilter, jalaliRange]);

  const filteredPnl = useMemo(() => {
    if (!accounting) return null;
    return computePnlSummary(filteredLedgers, accounting.overheadExpenses);
  }, [accounting, filteredLedgers]);

  const filteredValuations = useMemo(() => {
    if (!accounting) return [];
    if (valuationWarehouseFilter === 'ALL') return accounting.warehouseValuations;
    return accounting.warehouseValuations.filter(
      (v) => String(v.warehouseId) === valuationWarehouseFilter
    );
  }, [accounting, valuationWarehouseFilter]);

  const valuationTotals = useMemo(() => {
    return filteredValuations.reduce(
      (acc, row) => ({
        onHand: acc.onHand + row.onHand,
        weighted: acc.weighted + row.totalWeightedCostValueToman,
        replacement: acc.replacement + row.totalReplacementValueToman,
        retail: acc.retail + row.totalRetailValueToman,
        unrealized: acc.unrealized + row.unrealizedRealProfitToman,
      }),
      { onHand: 0, weighted: 0, replacement: 0, retail: 0, unrealized: 0 }
    );
  }, [filteredValuations]);

  // پیش‌نمایش زنده قیمت‌گذاری اختیاری کالا
  const livePricingPreview = useMemo(() => {
    const usdRate = accounting?.fxConfig.usdRateToman ?? 83200;
    const roundingStep = accounting?.fxConfig.roundingStepToman ?? 10000;
    const selectedRule = accounting?.pricingRules.find(
      (r) => r.variantId === editingVariantId
    );
    return computeOptionalVariantPrice({
      pricingMode: editPricingMode,
      fixedOrBaseToman: Number(editFixedOrBaseToman) || 0,
      usdFactorCents:
        editPricingMode === 'BASE_PLUS_USD_FACTOR'
          ? Math.round((Number(editUsdFactor) || 0) * 100)
          : 0,
      replacementUsdFactorCents: Math.round(
        (Number(editReplacementUsdFactor) || 0) * 100
      ),
      floorMarginPercent: Number(editFloorMargin) || 0,
      liveUsdRateToman: usdRate,
      roundingStepToman: roundingStep,
      fallbackReplacementCostToman: selectedRule?.weightedAvgCostToman ?? 0,
    });
  }, [
    accounting,
    editingVariantId,
    editPricingMode,
    editFixedOrBaseToman,
    editUsdFactor,
    editReplacementUsdFactor,
    editFloorMargin,
  ]);

  // پیش‌نمایش زنده میانگین موزون سند خرید
  const liveWeightedAvgPreview = useMemo(() => {
    if (!accounting) return null;
    const rule = accounting.pricingRules.find(
      (r) => r.variantId === receiptVariantId
    );
    const stock = accounting.warehouseValuations.find(
      (v) => v.variantId === receiptVariantId
    );
    const currentQty = stock?.onHand ?? 0;
    const currentAvg = rule?.weightedAvgCostToman ?? 0;
    const inboundQty = Math.max(1, Number(receiptQty) || 1);
    const unitLanded =
      (Number(receiptUnitPurchase) || 0) + (Number(receiptLandedOverhead) || 0);
    const nextAvg = calculateMovingWeightedAverage({
      currentQty,
      currentWeightedAvgToman: currentAvg,
      inboundQty,
      inboundUnitLandedCostToman: unitLanded,
    });
    return {
      currentQty,
      currentAvg,
      unitLanded,
      nextAvg,
    };
  }, [
    accounting,
    receiptVariantId,
    receiptQty,
    receiptUnitPurchase,
    receiptLandedOverhead,
  ]);

  const handleSavePricingRule = async (e: React.FormEvent) => {
    e.preventDefault();
    await callAccountingBff('UPDATE_VARIANT_PRICING_RULE', {
      rule: {
        variantId: editingVariantId,
        pricingMode: editPricingMode,
        fixedOrBaseToman: Number(editFixedOrBaseToman) || 0,
        usdFactor:
          editPricingMode === 'BASE_PLUS_USD_FACTOR'
            ? Number(editUsdFactor) || 0
            : 0,
        replacementUsdFactor: Number(editReplacementUsdFactor) || 0,
        floorMarginPercent: Number(editFloorMargin) || 0,
      },
    });
  };

  const handleCreatePurchaseReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    await callAccountingBff('RECORD_PURCHASE_RECEIPT', {
      receipt: {
        variantId: receiptVariantId,
        warehouseId: receiptWarehouseId,
        costingMethod: receiptCostingMethod,
        quantity: Number(receiptQty) || 1,
        unitPurchaseToman: Number(receiptUnitPurchase) || 0,
        landedOverheadPerUnitToman: Number(receiptLandedOverhead) || 0,
        replacementCostToman: Number(receiptReplacementCost) || 0,
        batchOrSerialListFa: receiptBatchSerial,
        supplierNameFa: receiptSupplier,
      },
    });
  };

  const handleCreateOverheadExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callAccountingBff('RECORD_OVERHEAD_EXPENSE', {
      expense: {
        titleFa: expenseTitle,
        category: expenseCategory,
        warehouseId:
          expenseWarehouseId === 'ALL' ? null : Number(expenseWarehouseId),
        amountToman: Number(expenseAmount) || 0,
        allocationMethod: expenseAllocation,
        jalaliPeriodFa: expensePeriod,
        notesFa: expenseNotes,
      },
    });
    if (res) {
      setExpenseTitle('');
      setExpenseNotes('');
    }
  };

  const handleSaveChannelRule = async (channel: ChannelRuleRecord) => {
    const draft = channelDrafts[channel.channelCode];
    if (!draft) return;
    await callAccountingBff('UPDATE_CHANNEL_RULE', {
      channelRule: {
        channelCode: channel.channelCode,
        commissionPercent: Number(draft.commissionPercent) || 0,
        packagingCostPerOrderToman:
          Number(draft.packagingCostPerOrderToman) || 0,
        shippingSubsidyOrDiffToman:
          Number(draft.shippingSubsidyOrDiffToman) || 0,
        paymentGatewayFeePercent: Number(draft.paymentGatewayFeePercent) || 0,
      },
    });
  };

  const handleDownloadExcel = async (
    reportType:
      | 'PNL_SUMMARY'
      | 'ORDER_PROFIT_ANALYSIS'
      | 'INVENTORY_VALUATION'
      | 'OVERHEAD_AND_RECEIPTS'
  ) => {
    const res = await callAccountingBff('DOWNLOAD_ACCOUNTING_EXCEL', {
      reportType,
      fromIso: jalaliRange.from.toISOString(),
      toIso: jalaliRange.to.toISOString(),
      jalaliRangeLabelFa: jalaliRange.labelFa,
    });
    if (res?.fileName && res?.excelXml) {
      triggerExcelDownload(res.fileName, res.excelXml);
    }
  };

  if (!accounting || !filteredPnl) {
    return (
      <section
        id="accounting"
        dir="rtl"
        className="rounded-xl border border-slate-200 bg-white p-6 text-right"
      >
        <div className="flex items-center gap-3 text-slate-600">
          <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
          <span className="text-sm font-medium">
            در حال بارگذاری موتور حسابداری داخلی و قیمت‌گذاری اختیاری فصل ۱۲...
          </span>
        </div>
      </section>
    );
  }

  return (
    <section
      id="accounting"
      dir="rtl"
      className="rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xs"
    >
      {/* نوار عنوان و کنترل‌های ارزی و RBAC */}
      <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
              <Calculator className="h-4 w-4" />
              <span>فصل ۱۲ — حسابداری داخلی کامل، قیمت‌گذاری اختیاری ارزی و گزارش‌های مالی</span>
            </div>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              موتور سود و زیان واقعی (ADR-002)، قیمت‌گذاری دوحالته و سربار عملیاتی
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              تفکیک کالاهای با قیمت ثابت دستی از کالاهای وابسته به نرخ دلار API، ردیابی COGS سریالی/میانگین موزون، سرشکن سربار ۳ لایه و خروجی اکسل راست‌به‌چپ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2">
              <DollarSign className="h-4 w-4 text-emerald-600" />
              <div>
                <div className="text-[11px] text-slate-500">
                  نرخ مرجع دلار ({accounting.fxConfig.autoSyncEnabled ? `آپدیت هر ${accounting.fxConfig.syncIntervalMinutes} دقیقه` : 'آپدیت دستی'})
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                  {formatToman(accounting.fxConfig.usdRateToman)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                callAccountingBff('SYNC_USD_FX_RATE', {
                  mode: 'API_FETCH',
                  autoSyncEnabled: fxAutoSync,
                  syncIntervalMinutes: fxIntervalMinutes,
                  roundingStepToman: fxRoundingStep,
                })
              }
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  busyAction === 'SYNC_USD_FX_RATE' ? 'animate-spin' : ''
                }`}
              />
              <span>دریافت آنی نرخ دلار API</span>
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  busyAction === 'REFRESH' ? 'animate-spin' : ''
                }`}
              />
              <span>بروزرسانی</span>
            </button>
          </div>
        </div>

        {/* انتخابگر اپراتور RBAC برای راستی‌آزمایی مجوزهای مالی و قیمت‌گذاری */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <Lock className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-medium text-slate-700">اپراتور فعال (RBAC):</span>
            <select
              value={actorUid}
              onChange={(e) => setActorUid(e.target.value)}
              aria-label="انتخاب اپراتور حسابداری"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {STAFF_OPERATORS.map((op) => (
                <option key={op.uid} value={op.uid}>
                  {op.labelFa}
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-slate-500">
            آخرین همگام‌سازی دلار:{' '}
            <span className="font-mono font-medium text-slate-700">
              {formatJalaliDateTime(accounting.fxConfig.lastSyncedAt)}
            </span>{' '}
            | همگام‌سازی بعدی:{' '}
            <span className="font-mono font-medium text-slate-700">
              {formatJalaliDateTime(accounting.fxConfig.nextSyncAt)}
            </span>
          </div>
        </div>
      </div>

      {/* پیام وضعیت اجرای عملیات */}
      {feedback && (
        <div
          className={`mx-5 mt-4 flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm sm:mx-6 ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* نوار تب‌های اصلی فصل ۱۲ */}
      <div className="border-b border-slate-200 px-5 pt-3 sm:px-6">
        <div className="flex flex-wrap gap-1">
          {[
            {
              key: 'PNL_AND_ILLUSION' as AccountingTabKey,
              label: 'صورت سود و زیان (P&L) و توهم سود',
              icon: TrendingUp,
            },
            {
              key: 'PRICING_AND_COGS' as AccountingTabKey,
              label: 'قیمت‌گذاری اختیاری کالا و اسناد خرید',
              icon: Coins,
            },
            {
              key: 'OVERHEAD_AND_CHANNELS' as AccountingTabKey,
              label: 'سربار عملیاتی و کمیسیون کانال‌ها',
              icon: Percent,
            },
            {
              key: 'VALUATION_AND_EXCEL' as AccountingTabKey,
              label: 'ارزش‌گذاری انبارها و خروجی Excel',
              icon: FileSpreadsheet,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm ${
                  isActive
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* محتوای تب‌ها */}
      <div className="p-5 sm:p-6">
        {/* ================= تب ۱: صورت سود و زیان و توهم سود ارزی ================= */}
        {activeTab === 'PNL_AND_ILLUSION' && (
          <div className="space-y-6">
            {/* فیلتر بازه شمسی و کانال فروش */}
            <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowCalendar((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Calendar className="h-4 w-4 text-blue-600" />
                  <span>بازه تقویم شمسی: {jalaliRange.labelFa}</span>
                </button>

                <select
                  value={channelFilter}
                  onChange={(e) => setChannelFilter(e.target.value)}
                  aria-label="فیلتر کانال فروش"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">همه کانال‌های فروش</option>
                  <option value="WEBSITE">وب‌سایت مستقیم فولاد و قله</option>
                  <option value="DIGIKALA">دیجی‌کالا</option>
                  <option value="BASALAM">باسلام</option>
                  <option value="B2B_PARTNER">فروش همکاری (B2B)</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => callAccountingBff('RECALCULATE_PROFIT_LEDGERS')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Calculator className="h-3.5 w-3.5 text-blue-600" />
                  <span>بازمحاسبه کل دفتر سود</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadExcel('PNL_SUMMARY')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                  <span>اکسل P&L راست‌به‌چپ</span>
                </button>
              </div>
            </div>

            {showCalendar && (
              <div className="max-w-md rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <JalaliRangeCalendar
                  range={jalaliRange}
                  onChange={(next) => {
                    setJalaliRange(next);
                    setShowCalendar(false);
                  }}
                />
              </div>
            )}

            {/* ۴ شاخص کلیدی سود و توهم سود ارزی */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">
                  درآمد خالص فروش دوره ({filteredPnl.orderCount} سفارش)
                </div>
                <div className="mt-2 font-mono text-xl font-bold tabular-nums text-slate-900">
                  {formatToman(filteredPnl.netRevenueToman)}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  تخفیف‌های کسرشده: {formatToman(filteredPnl.totalDiscountsToman)}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">
                  سود خالص حسابداری (بهای خرید / میانگین موزون)
                </div>
                <div className="mt-2 font-mono text-xl font-bold tabular-nums text-slate-900">
                  {formatToman(filteredPnl.nominalNetProfitToman)}
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  حاشیه سود اسمی:{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {filteredPnl.nominalNetMarginPercent}%
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">
                  سود خالص واقعی (مبنای جایگزینی ارزی ADR-002)
                </div>
                <div
                  className={`mt-2 font-mono text-xl font-bold tabular-nums ${
                    filteredPnl.realReplacementNetProfitToman >= 0
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}
                >
                  {formatToman(filteredPnl.realReplacementNetProfitToman)}
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  حاشیه سود واقعی:{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {filteredPnl.realNetMarginPercent}%
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
                  <span>شکاف توهم سود ارزی (Inflation Illusion)</span>
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                </div>
                <div className="mt-2 font-mono text-xl font-bold tabular-nums text-amber-900">
                  {formatToman(filteredPnl.totalInflationIllusionGapToman)}
                </div>
                <div className="mt-1 text-xs text-amber-800">
                  {filteredPnl.illusionWarningOrderCount} سفارش دارای هشدار توهم سود |{' '}
                  {filteredPnl.lossOrderCount} سفارش زیان‌ده
                </div>
              </div>
            </div>

            {/* جدول آبشاری صورت سود و زیان مقایسه‌ای */}
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                <h3 className="text-sm font-bold text-slate-900">
                  صورت سود و زیان مقایسه‌ای دوره (حسابداری ریالی در برابر جایگزینی روز ارزی)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">سرفصل مالی</th>
                      <th className="px-4 py-2.5 font-semibold">
                        مبنای حسابداری (سریال + میانگین موزون)
                      </th>
                      <th className="px-4 py-2.5 font-semibold">
                        مبنای جایگزینی ارزی روز (ADR-002)
                      </th>
                      <th className="px-4 py-2.5 font-semibold">توضیح تحلیلی</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        فروش ناخالص دوره
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        {formatToman(filteredPnl.grossRevenueToman)}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        {formatToman(filteredPnl.grossRevenueToman)}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        مجموع مبلغ کل فاکتورهای دوره انتخابی
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-700">
                        کسر می‌شود: تخفیف‌ها و کدهای کمپین
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalDiscountsToman)})
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalDiscountsToman)})
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        تخفیف‌های مستقیم و کوپن‌های مشتری
                      </td>
                    </tr>
                    <tr className="bg-slate-50/60 font-semibold">
                      <td className="px-4 py-2.5 text-slate-900">
                        درآمد خالص فروش (Net Revenue)
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-900">
                        {formatToman(filteredPnl.netRevenueToman)}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-900">
                        {formatToman(filteredPnl.netRevenueToman)}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-normal text-slate-500">
                        مبنای سرشکن هزینه‌های سربار
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-700">
                        بهای تمام‌شده کالای فروش‌رفته (COGS)
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalAccountingCogsToman)})
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalReplacementCogsToman)})
                      </td>
                      <td className="px-4 py-2.5 text-xs text-amber-800">
                        تفاوت جایگزینی:{' '}
                        {formatToman(
                          filteredPnl.totalReplacementCogsToman -
                            filteredPnl.totalAccountingCogsToman
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-700">
                        لایه ۱ سربار: کمیسیون کانال‌های فروش
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalChannelCommissionsToman)})
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalChannelCommissionsToman)})
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        دیجی‌کالا، باسلام و پورسانت B2B
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-700">
                        لایه ۲ سربار: بسته‌بندی، مابه‌التفاوت ارسال و درگاه
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalPackagingAndGatewayToman)})
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalPackagingAndGatewayToman)})
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        کارتن، پلمپ سریال و کارمزد شاپرک
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-700">
                        لایه ۳ سربار: هزینه‌های ثابت ماهانه سرشکن‌شده
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalAllocatedOverheadToman)})
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-red-700">
                        ({formatToman(filteredPnl.totalAllocatedOverheadToman)})
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        اجاره انبار، حقوق عملیات و تبلیغات
                      </td>
                    </tr>
                    <tr className="bg-slate-900 font-bold text-white">
                      <td className="px-4 py-3">سود خالص نهایی دوره (Net Profit)</td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {formatToman(filteredPnl.nominalNetProfitToman)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-emerald-300">
                        {formatToman(filteredPnl.realReplacementNetProfitToman)}
                      </td>
                      <td className="px-4 py-3 text-xs font-normal text-amber-200">
                        شکاف توهم سود ارزی:{' '}
                        {formatToman(filteredPnl.totalInflationIllusionGapToman)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* جدول دفتر سود و زیان تفکیکی هر سفارش */}
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <h3 className="text-sm font-bold text-slate-900">
                  دفتر سود و زیان تفکیکی سفارش‌ها (تشخیص خودکار توهم سود)
                </h3>
                <span className="text-xs text-slate-500">
                  {filteredLedgers.length} سفارش در بازه و کانال انتخاب‌شده
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">سفارش / تاریخ</th>
                      <th className="px-3 py-2.5 font-semibold">کانال و روش COGS</th>
                      <th className="px-3 py-2.5 font-semibold">فروش خالص</th>
                      <th className="px-3 py-2.5 font-semibold">COGS حسابداری</th>
                      <th className="px-3 py-2.5 font-semibold">COGS جایگزینی</th>
                      <th className="px-3 py-2.5 font-semibold">جمع سربار ۳ لایه</th>
                      <th className="px-3 py-2.5 font-semibold">سود اسمی</th>
                      <th className="px-3 py-2.5 font-semibold">سود واقعی جایگزینی</th>
                      <th className="px-3 py-2.5 font-semibold">وضعیت سلامت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLedgers.map((row) => {
                      const totalOverhead =
                        row.channelCommissionToman +
                        row.packagingAndGatewayToman +
                        row.allocatedFixedOverheadToman;
                      return (
                        <tr
                          key={row.orderNumber}
                          className={
                            row.profitStatus === 'INFLATION_ILLUSION_WARNING'
                              ? 'bg-amber-50/40'
                              : row.profitStatus === 'NET_LOSS'
                                ? 'bg-red-50/40'
                                : 'bg-white'
                          }
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-bold text-slate-900">
                              {row.orderNumber}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {formatJalaliDate(row.orderCreatedAt)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-800">
                              {CHANNEL_LABELS_FA[row.salesChannel] ||
                                row.salesChannel}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {row.costingMethod === 'SERIAL_SPECIFIC'
                                ? 'ردیابی سریال اختصاصی'
                                : row.costingMethod === 'HYBRID_MIXED'
                                  ? 'ترکیبی (سریال + موزون)'
                                  : 'میانگین موزون متحرک'}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-900">
                            {formatToman(row.netRevenueToman)}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700">
                            {formatToman(row.accountingCogsToman)}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700">
                            {formatToman(row.replacementCogsToman)}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600">
                            {formatToman(totalOverhead)}
                          </td>
                          <td className="px-3 py-2.5 font-mono font-semibold tabular-nums text-slate-900">
                            {formatToman(row.nominalNetProfitToman)}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-mono font-bold tabular-nums ${
                              row.realReplacementNetProfitToman >= 0
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            {formatToman(row.realReplacementNetProfitToman)}
                          </td>
                          <td className="px-3 py-2.5">
                            {row.profitStatus === 'INFLATION_ILLUSION_WARNING' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                هشدار توهم سود ارزی
                              </span>
                            ) : row.profitStatus === 'NET_LOSS' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                                <TrendingDown className="h-3.5 w-3.5" />
                                زیان خالص
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                سود واقعی ({(row.realNetMarginPercentTenths / 10).toFixed(1)}%)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredLedgers.length === 0 && (
                      <tr>
                        <td
                          colSpan={9}
                          className="px-4 py-8 text-center text-sm text-slate-500"
                        >
                          سفارشی در بازه تاریخی و کانال انتخاب‌شده یافت نشد.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= تب ۲: قیمت‌گذاری اختیاری کالا و اسناد خرید ================= */}
        {activeTab === 'PRICING_AND_COGS' && (
          <div className="space-y-6">
            {/* کارت تنظیمات فید نرخ دلار API و زمان‌بندی آپدیت خودکار */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    تنظیمات فید نرخ دلار (API) و زمان‌بندی بروزرسانی کالاهای ارزی
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    بروزرسانی نرخ دلار <strong>فقط</strong> روی کالاهایی اعمال می‌شود که در حالت «پایه تومانی + فاکتور نرخ دلار» هستند؛ کالاهای با قیمت ثابت دستی بدون تغییر باقی می‌مانند.
                  </p>
                </div>
                <div className="text-xs font-medium text-slate-600">
                  منبع فعلی: <span className="text-slate-900">{accounting.fxConfig.providerLabelFa}</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    نرخ دلار مرجع (تومان)
                  </label>
                  <input
                    type="number"
                    min={10000}
                    max={5000000}
                    value={fxRateInput}
                    onChange={(e) => setFxRateInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    بازه زمان‌بندی آپدیت API
                  </label>
                  <select
                    value={fxIntervalMinutes}
                    onChange={(e) => setFxIntervalMinutes(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {ALLOWED_SYNC_INTERVALS.map((m) => (
                      <option key={m} value={m}>
                        {SYNC_INTERVAL_LABELS_FA[m]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    گام رندسازی قیمت نهایی (تومان)
                  </label>
                  <select
                    value={fxRoundingStep}
                    onChange={(e) => setFxRoundingStep(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value={1000}>۱,۰۰۰ تومان</option>
                    <option value={10000}>۱۰,۰۰۰ تومان (پیشنهادی)</option>
                    <option value={50000}>۵۰,۰۰۰ تومان</option>
                    <option value={100000}>۱۰۰,۰۰۰ تومان</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={fxAutoSync}
                      onChange={(e) => setFxAutoSync(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>آپدیت زمان‌بندی‌شده API فعال باشد</span>
                  </label>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    callAccountingBff('SYNC_USD_FX_RATE', {
                      mode: 'API_FETCH',
                      autoSyncEnabled: fxAutoSync,
                      syncIntervalMinutes: fxIntervalMinutes,
                      roundingStepToman: fxRoundingStep,
                    })
                  }
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>دریافت نرخ زنده از API و آپدیت کالاهای ارزی</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    callAccountingBff('SYNC_USD_FX_RATE', {
                      mode: 'MANUAL_OVERRIDE',
                      manualUsdRateToman: Number(fxRateInput) || 83200,
                      autoSyncEnabled: fxAutoSync,
                      syncIntervalMinutes: fxIntervalMinutes,
                      roundingStepToman: fxRoundingStep,
                    })
                  }
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>اعمال نرخ دستی واردشده و ذخیره زمان‌بندی</span>
                </button>
              </div>
            </div>

            {/* جدول ماتریس قیمت‌گذاری اختیاری محصولات + ویرایشگر زنده */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="overflow-hidden rounded-lg border border-slate-200 xl:col-span-7">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    وضعیت قیمت‌گذاری اختیاری محصولات (ثابت دستی در برابر پایه + فاکتور دلار)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">کالا / SKU</th>
                        <th className="px-3 py-2.5 font-semibold">حالت و فرمول قیمت</th>
                        <th className="px-3 py-2.5 font-semibold">قیمت فروش نهایی</th>
                        <th className="px-3 py-2.5 font-semibold">بهای جایگزینی روز</th>
                        <th className="px-3 py-2.5 font-semibold">عملیات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {accounting.pricingRules.map((rule) => {
                        const isSelected = rule.variantId === editingVariantId;
                        return (
                          <tr
                            key={rule.variantId}
                            className={isSelected ? 'bg-blue-50/50' : 'bg-white'}
                          >
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-slate-900">
                                {rule.titleFa}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                                {rule.sku}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              {rule.pricingMode === 'FIXED_TOMAN' ? (
                                <div>
                                  <div className="font-semibold text-slate-800">
                                    قیمت ثابت دستی ادمین
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    مصون از نوسان خودکار دلار
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div className="font-semibold text-blue-700">
                                    پایه تومانی + فاکتور دلار API
                                  </div>
                                  <div className="font-mono text-[11px] text-slate-600">
                                    {formatToman(rule.fixedOrBaseToman)} + $
                                    {(rule.usdFactorCents / 100).toFixed(2)}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-mono font-bold tabular-nums text-slate-900">
                                {formatToman(rule.computedPriceToman)}
                              </div>
                              {rule.floorGuardTriggered && (
                                <div className="text-[10px] font-semibold text-amber-700">
                                  محافظت کف سود {rule.floorMarginPercent}% فعال
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700">
                              {formatToman(rule.computedReplacementCostToman)}
                            </td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => selectRuleForEditing(rule)}
                                className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                                  isSelected
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                تنظیم قیمت
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* فرم ویرایش قاعده قیمت‌گذاری اختیاری کالای انتخاب‌شده */}
              <form
                onSubmit={handleSavePricingRule}
                className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-5"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  تنظیم حالت قیمت‌گذاری کالای انتخاب‌شده
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  انتخاب کنید این کالا قیمت ثابت دستی داشته باشد یا با فرمول «مبلغ پایه تومانی + فاکتور دلار API» به‌صورت دوره‌ای آپدیت شود.
                </p>

                <div className="mt-3 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      انتخاب کالا
                    </label>
                    <select
                      value={editingVariantId}
                      onChange={(e) => {
                        const target = accounting.pricingRules.find(
                          (r) => r.variantId === Number(e.target.value)
                        );
                        if (target) selectRuleForEditing(target);
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                    >
                      {accounting.pricingRules.map((r) => (
                        <option key={r.variantId} value={r.variantId}>
                          {r.titleFa} ({r.sku})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setEditPricingMode('FIXED_TOMAN')}
                      className={`rounded-lg border px-3 py-2.5 text-right text-xs transition ${
                        editPricingMode === 'FIXED_TOMAN'
                          ? 'border-slate-900 bg-slate-900 font-bold text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div>قیمت ثابت دستی تومانی</div>
                      <div
                        className={`mt-0.5 text-[11px] font-normal ${
                          editPricingMode === 'FIXED_TOMAN'
                            ? 'text-slate-200'
                            : 'text-slate-500'
                        }`}
                      >
                        تغییر فقط توسط ادمین
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditPricingMode('BASE_PLUS_USD_FACTOR')}
                      className={`rounded-lg border px-3 py-2.5 text-right text-xs transition ${
                        editPricingMode === 'BASE_PLUS_USD_FACTOR'
                          ? 'border-blue-600 bg-blue-600 font-bold text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div>پایه تومانی + فاکتور دلار API</div>
                      <div
                        className={`mt-0.5 text-[11px] font-normal ${
                          editPricingMode === 'BASE_PLUS_USD_FACTOR'
                            ? 'text-blue-100'
                            : 'text-slate-500'
                        }`}
                      >
                        آپدیت خودکار با نرخ ارز
                      </div>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        {editPricingMode === 'FIXED_TOMAN'
                          ? 'قیمت ثابت دستی (تومان)'
                          : 'مبلغ پایه تومانی (تومان)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editFixedOrBaseToman}
                        onChange={(e) => setEditFixedOrBaseToman(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        فاکتور دلاری فروش (USD)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        disabled={editPricingMode === 'FIXED_TOMAN'}
                        value={
                          editPricingMode === 'FIXED_TOMAN' ? '0' : editUsdFactor
                        }
                        onChange={(e) => setEditUsdFactor(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        فاکتور دلاری بهای جایگزینی (USD)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={editReplacementUsdFactor}
                        onChange={(e) =>
                          setEditReplacementUsdFactor(e.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        کف حاشیه سود مجاز (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={150}
                        value={editFloorMargin}
                        onChange={(e) => setEditFloorMargin(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900"
                      />
                    </div>
                  </div>

                  {/* پیش‌نمایش زنده فرمول قیمت نهایی */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">پیش‌نمایش قیمت فروش نهایی:</span>
                      <span className="font-mono text-base font-bold tabular-nums text-slate-900">
                        {formatToman(livePricingPreview.computedPriceToman)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        بهای جایگزینی محاسبه‌شده:{' '}
                        {formatToman(
                          livePricingPreview.computedReplacementCostToman
                        )}
                      </span>
                      <span>
                        کف قیمت مجاز: {formatToman(livePricingPreview.floorPriceToman)}
                      </span>
                    </div>
                    {livePricingPreview.floorGuardTriggered && (
                      <div className="mt-1.5 font-semibold text-amber-800">
                        هشدار محافظت حاشیه سود: قیمت زیر کف سود مجاز نسبت به بهای جایگزینی روز قرار دارد.
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    <span>ذخیره و اعمال قاعده قیمت‌گذاری</span>
                  </button>
                </div>
              </form>
            </div>

            {/* ثبت سند خرید بار (میانگین موزون متحرک و سریال) + تاریخچه */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <form
                onSubmit={handleCreatePurchaseReceipt}
                className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-5"
              >
                <div className="flex items-center gap-2">
                  <PackageCheck className="h-4 w-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    ثبت سند خرید و ورود بار (بروزرسانی خودکار میانگین موزون / سریال)
                  </h3>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      کالای وارده به انبار
                    </label>
                    <select
                      value={receiptVariantId}
                      onChange={(e) => {
                        const vid = Number(e.target.value);
                        setReceiptVariantId(vid);
                        const rule = accounting.pricingRules.find(
                          (r) => r.variantId === vid
                        );
                        if (rule) {
                          setReceiptCostingMethod(
                            rule.requiresSerial
                              ? 'SERIAL_SPECIFIC'
                              : 'WEIGHTED_AVERAGE'
                          );
                          setReceiptWarehouseId(rule.requiresSerial ? 1 : 2);
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                    >
                      {accounting.pricingRules.map((r) => (
                        <option key={r.variantId} value={r.variantId}>
                          {r.titleFa} ({r.sku})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      روش بهای تمام‌شده (COGS)
                    </label>
                    <select
                      value={receiptCostingMethod}
                      onChange={(e) =>
                        setReceiptCostingMethod(
                          e.target.value === 'SERIAL_SPECIFIC'
                            ? 'SERIAL_SPECIFIC'
                            : 'WEIGHTED_AVERAGE'
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="SERIAL_SPECIFIC">
                        ردیابی سریال اختصاصی (ابزار صنعتی)
                      </option>
                      <option value="WEIGHTED_AVERAGE">
                        میانگین موزون متحرک (سایر کالاها)
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      انبار مقصد
                    </label>
                    <select
                      value={receiptWarehouseId}
                      onChange={(e) =>
                        setReceiptWarehouseId(Number(e.target.value))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value={1}>انبار ابزارآلات صنعتی (مشهد)</option>
                      <option value={2}>انبار لوازم کمپینگ (تهران)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      تعداد وارده
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={receiptQty}
                      onChange={(e) => setReceiptQty(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      قیمت خرید هر واحد (تومان)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      value={receiptUnitPurchase}
                      onChange={(e) => setReceiptUnitPurchase(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      هزینه حمل/گمرک هر واحد (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={receiptLandedOverhead}
                      onChange={(e) => setReceiptLandedOverhead(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      بهای جایگزینی روز هر واحد (تومان)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      value={receiptReplacementCost}
                      onChange={(e) => setReceiptReplacementCost(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      بازه شماره سریال یا کد پارت (Batch)
                    </label>
                    <input
                      type="text"
                      value={receiptBatchSerial}
                      onChange={(e) => setReceiptBatchSerial(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      نام تامین‌کننده / واردکننده
                    </label>
                    <input
                      type="text"
                      value={receiptSupplier}
                      onChange={(e) => setReceiptSupplier(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>

                {liveWeightedAvgPreview && (
                  <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/60 p-3 text-xs">
                    <div className="font-semibold text-blue-900">
                      پیش‌نمایش فرمول میانگین موزون متحرک:
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-slate-700">
                      <span>
                        بهای تمام‌شده پارت جدید:{' '}
                        <strong className="font-mono">
                          {formatToman(liveWeightedAvgPreview.unitLanded)}
                        </strong>
                      </span>
                      <span>
                        میانگین موزون:{' '}
                        <strong className="font-mono text-slate-600">
                          {formatToman(liveWeightedAvgPreview.currentAvg)}
                        </strong>{' '}
                        ←{' '}
                        <strong className="font-mono text-blue-800">
                          {formatToman(liveWeightedAvgPreview.nextAvg)}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>ثبت سند خرید و بازمحاسبه سود</span>
                </button>
              </form>

              <div className="overflow-hidden rounded-lg border border-slate-200 xl:col-span-7">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    تاریخچه اسناد خرید و ورود بار انبارها
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">کد سند / تاریخ</th>
                        <th className="px-3 py-2.5 font-semibold">کالا و پارت/سریال</th>
                        <th className="px-3 py-2.5 font-semibold">تعداد</th>
                        <th className="px-3 py-2.5 font-semibold">بهای تمام‌شده واحد</th>
                        <th className="px-3 py-2.5 font-semibold">میانگین موزون جدید</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {accounting.costReceipts.map((r) => (
                        <tr key={r.receiptCode}>
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-bold text-slate-900">
                              {r.receiptCode}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {formatJalaliDate(r.createdAt)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-900">
                              {r.titleFa}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {r.batchOrSerialListFa} — {r.supplierNameFa}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono font-semibold tabular-nums">
                            {r.quantity} عدد
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-800">
                            {formatToman(r.unitLandedCostToman)}
                          </td>
                          <td className="px-3 py-2.5 font-mono font-bold tabular-nums text-blue-700">
                            {formatToman(r.newWeightedAvgToman)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= تب ۳: سربار عملیاتی و کمیسیون کانال‌ها ================= */}
        {activeTab === 'OVERHEAD_AND_CHANNELS' && (
          <div className="space-y-6">
            {/* جدول ویرایش قواعد کمیسیون و کسورات کانال‌های فروش */}
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                <h3 className="text-sm font-bold text-slate-900">
                  قواعد لایه ۱ و ۲: کمیسیون کانال فروش، بسته‌بندی، مابه‌التفاوت ارسال و کارمزد درگاه
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">کانال فروش</th>
                      <th className="px-3 py-2.5 font-semibold">کمیسیون کانال (%)</th>
                      <th className="px-3 py-2.5 font-semibold">بسته‌بندی هر سفارش (تومان)</th>
                      <th className="px-3 py-2.5 font-semibold">سوبسید/تفاوت ارسال (تومان)</th>
                      <th className="px-3 py-2.5 font-semibold">کارمزد درگاه (%)</th>
                      <th className="px-3 py-2.5 font-semibold">ذخیره</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {accounting.channelRules.map((ch) => {
                      const draft = channelDrafts[ch.channelCode] ?? {
                        commissionPercent: String(
                          ch.commissionPercentTenths / 10
                        ),
                        packagingCostPerOrderToman: String(
                          ch.packagingCostPerOrderToman
                        ),
                        shippingSubsidyOrDiffToman: String(
                          ch.shippingSubsidyOrDiffToman
                        ),
                        paymentGatewayFeePercent: String(
                          ch.paymentGatewayFeePercentTenths / 10
                        ),
                      };
                      return (
                        <tr key={ch.channelCode}>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {ch.titleFa}
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              max={40}
                              value={draft.commissionPercent}
                              onChange={(e) =>
                                setChannelDrafts((prev) => ({
                                  ...prev,
                                  [ch.channelCode]: {
                                    ...draft,
                                    commissionPercent: e.target.value,
                                  },
                                }))
                              }
                              className="w-20 rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min={0}
                              value={draft.packagingCostPerOrderToman}
                              onChange={(e) =>
                                setChannelDrafts((prev) => ({
                                  ...prev,
                                  [ch.channelCode]: {
                                    ...draft,
                                    packagingCostPerOrderToman: e.target.value,
                                  },
                                }))
                              }
                              className="w-28 rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min={0}
                              value={draft.shippingSubsidyOrDiffToman}
                              onChange={(e) =>
                                setChannelDrafts((prev) => ({
                                  ...prev,
                                  [ch.channelCode]: {
                                    ...draft,
                                    shippingSubsidyOrDiffToman: e.target.value,
                                  },
                                }))
                              }
                              className="w-28 rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              max={10}
                              value={draft.paymentGatewayFeePercent}
                              onChange={(e) =>
                                setChannelDrafts((prev) => ({
                                  ...prev,
                                  [ch.channelCode]: {
                                    ...draft,
                                    paymentGatewayFeePercent: e.target.value,
                                  },
                                }))
                              }
                              className="w-20 rounded border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => handleSaveChannelRule(ch)}
                              disabled={busyAction !== null}
                              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                              <Save className="h-3.5 w-3.5" />
                              <span>ذخیره</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ثبت هزینه سربار ثابت ماهانه + لیست هزینه‌ها */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <form
                onSubmit={handleCreateOverheadExpense}
                className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-5"
              >
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    ثبت هزینه سربار عملیاتی ماهانه (لایه ۳ سرشکن سود)
                  </h3>
                </div>

                <div className="mt-3 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      عنوان هزینه
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="مثلاً: هزینه کمپین تبلیغاتی آذر یا اجاره انبار"
                      value={expenseTitle}
                      onChange={(e) => setExpenseTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        سرفصل هزینه
                      </label>
                      <select
                        value={expenseCategory}
                        onChange={(e) =>
                          setExpenseCategory(e.target.value as OverheadCategory)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        {(
                          Object.keys(
                            OVERHEAD_CATEGORY_LABELS_FA
                          ) as OverheadCategory[]
                        ).map((cat) => (
                          <option key={cat} value={cat}>
                            {OVERHEAD_CATEGORY_LABELS_FA[cat]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        مرکز هزینه (انبار)
                      </label>
                      <select
                        value={expenseWarehouseId}
                        onChange={(e) => setExpenseWarehouseId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        <option value="ALL">مشترک کل انبارها</option>
                        <option value="1">انبار ابزارآلات صنعتی (مشهد)</option>
                        <option value="2">انبار لوازم کمپینگ (تهران)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        مبلغ هزینه (تومان)
                      </label>
                      <input
                        type="number"
                        min={10000}
                        value={expenseAmount}
                        onChange={(e) => setExpenseAmount(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        روش سرشکن روی سفارش‌ها
                      </label>
                      <select
                        value={expenseAllocation}
                        onChange={(e) =>
                          setExpenseAllocation(
                            e.target.value === 'PER_ORDER_FIXED'
                              ? 'PER_ORDER_FIXED'
                              : 'REVENUE_SHARE_PRO_RATA'
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        <option value="REVENUE_SHARE_PRO_RATA">
                          متناسب با سهم فروش هر سفارش (Pro-Rata)
                        </option>
                        <option value="PER_ORDER_FIXED">
                          تقسیم مساوی به ازای هر سفارش
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        دوره مالی شمسی
                      </label>
                      <input
                        type="text"
                        value={expensePeriod}
                        onChange={(e) => setExpensePeriod(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        توضیحات (اختیاری)
                      </label>
                      <input
                        type="text"
                        value={expenseNotes}
                        onChange={(e) => setExpenseNotes(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    <span>ثبت هزینه سربار و سرشکن فوری</span>
                  </button>
                </div>
              </form>

              <div className="overflow-hidden rounded-lg border border-slate-200 xl:col-span-7">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    فهرست هزینه‌های سربار ثبت‌شده دوره
                  </h3>
                  <span className="font-mono text-xs font-bold tabular-nums text-slate-800">
                    جمع کل: {formatToman(accounting.pnlSummary.totalRecordedMonthlyOverheadToman)}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">کد / دوره</th>
                        <th className="px-3 py-2.5 font-semibold">شرح هزینه و مرکز</th>
                        <th className="px-3 py-2.5 font-semibold">روش سرشکن</th>
                        <th className="px-3 py-2.5 font-semibold">مبلغ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {accounting.overheadExpenses.map((e) => (
                        <tr key={e.expenseCode}>
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-bold text-slate-900">
                              {e.expenseCode}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {e.jalaliPeriodFa}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-900">
                              {e.titleFa}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {OVERHEAD_CATEGORY_LABELS_FA[e.category]} —{' '}
                              {e.warehouseNameFa}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {e.allocationMethod === 'PER_ORDER_FIXED'
                              ? 'ثابت به ازای هر سفارش'
                              : 'سهم فروش (Pro-Rata)'}
                          </td>
                          <td className="px-3 py-2.5 font-mono font-bold tabular-nums text-slate-900">
                            {formatToman(e.amountToman)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= تب ۴: ارزش‌گذاری انبارها و ۴ خروجی Excel ================= */}
        {activeTab === 'VALUATION_AND_EXCEL' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2">
                <Warehouse className="h-4 w-4 text-blue-600" />
                <span className="text-xs font-semibold text-slate-800">
                  فیلتر انبار برای ارزش‌گذاری سرمایه:
                </span>
                <select
                  value={valuationWarehouseFilter}
                  onChange={(e) => setValuationWarehouseFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">همه انبارها (تجمیعی)</option>
                  <option value="1">انبار ابزارآلات صنعتی (مشهد)</option>
                  <option value="2">انبار لوازم کمپینگ و کوهنوردی (تهران)</option>
                </select>
              </div>
              <div className="text-xs text-slate-600">
                تعداد کل موجودی فیزیکی:{' '}
                <strong className="font-mono text-slate-900">
                  {valuationTotals.onHand} عدد
                </strong>
              </div>
            </div>

            {/* شاخص‌های ارزش موجودی انبار */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">
                  ارزش دفتری انبار (میانگین موزون)
                </div>
                <div className="mt-2 font-mono text-lg font-bold tabular-nums text-slate-900">
                  {formatToman(valuationTotals.weighted)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">
                  ارزش جایگزینی روز ارزی انبار
                </div>
                <div className="mt-2 font-mono text-lg font-bold tabular-nums text-blue-700">
                  {formatToman(valuationTotals.replacement)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">
                  ارزش فروش خالص کل موجودی
                </div>
                <div className="mt-2 font-mono text-lg font-bold tabular-nums text-slate-900">
                  {formatToman(valuationTotals.retail)}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="text-xs font-medium text-emerald-900">
                  سود واقعی تحقق‌نیافته (فروش منهای جایگزینی)
                </div>
                <div className="mt-2 font-mono text-lg font-bold tabular-nums text-emerald-700">
                  {formatToman(valuationTotals.unrealized)}
                </div>
              </div>
            </div>

            {/* جدول ارزش‌گذاری تفکیکی کالاهای انبار */}
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                <h3 className="text-sm font-bold text-slate-900">
                  ارزش‌گذاری تفکیکی موجودی انبارها
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">کالا / انبار</th>
                      <th className="px-3 py-2.5 font-semibold">موجودی / رزرو</th>
                      <th className="px-3 py-2.5 font-semibold">حالت قیمت‌گذاری</th>
                      <th className="px-3 py-2.5 font-semibold">ارزش میانگین موزون</th>
                      <th className="px-3 py-2.5 font-semibold">ارزش جایگزینی روز</th>
                      <th className="px-3 py-2.5 font-semibold">ارزش فروش کل</th>
                      <th className="px-3 py-2.5 font-semibold">سود واقعی تحقق‌نیافته</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredValuations.map((v) => (
                      <tr key={`${v.warehouseId}-${v.variantId}`}>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900">
                            {v.titleFa}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {v.sku} — {v.warehouseNameFa}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums">
                          <span className="font-bold text-slate-900">
                            {v.onHand}
                          </span>{' '}
                          <span className="text-slate-500">
                            (رزرو: {v.reserved})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {v.pricingMode === 'BASE_PLUS_USD_FACTOR'
                            ? 'پایه + فاکتور دلار API'
                            : 'قیمت ثابت دستی'}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-slate-800">
                          {formatToman(v.totalWeightedCostValueToman)}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-blue-700">
                          {formatToman(v.totalReplacementValueToman)}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-slate-900">
                          {formatToman(v.totalRetailValueToman)}
                        </td>
                        <td
                          className={`px-3 py-2.5 font-mono font-bold tabular-nums ${
                            v.unrealizedRealProfitToman >= 0
                              ? 'text-emerald-700'
                              : 'text-red-700'
                          }`}
                        >
                          {formatToman(v.unrealizedRealProfitToman)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* مرکز ۴ خروجی Excel راست‌به‌چپ */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  مرکز دریافت خروجی Excel راست‌به‌چپ (RTL SpreadsheetML — ایمن در برابر تزریق فرمول)
                </h3>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    type: 'PNL_SUMMARY' as const,
                    title: '۱. صورت سود و زیان (P&L)',
                    desc: 'مقایسه سرفصل به سرفصل سود ریالی و جایگزینی ارزی',
                  },
                  {
                    type: 'ORDER_PROFIT_ANALYSIS' as const,
                    title: '۲. تحلیل سود تفکیکی سفارش‌ها',
                    desc: 'جزئیات COGS، سربار ۳ لایه و هشدار توهم سود هر سفارش',
                  },
                  {
                    type: 'INVENTORY_VALUATION' as const,
                    title: '۳. ارزش‌گذاری موجودی انبارها',
                    desc: 'ارزش دفتری میانگین موزون، جایگزینی ارزی و فروش کل',
                  },
                  {
                    type: 'OVERHEAD_AND_RECEIPTS' as const,
                    title: '۴. اسناد خرید و هزینه‌های سربار',
                    desc: 'ریز ورود بار سریالی/موزون و هزینه‌های ثابت ماهانه',
                  },
                ].map((card) => (
                  <div
                    key={card.type}
                    className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {card.title}
                      </div>
                      <p className="mt-1 text-[11px] leading-5 text-slate-600">
                        {card.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadExcel(card.type)}
                      disabled={busyAction !== null}
                      className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                      <span>دانلود اکسل (.xls)</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
