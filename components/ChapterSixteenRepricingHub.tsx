'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Globe,
  Lock,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
  Upload,
  XCircle,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import {
  computeFloorAndRepriceProposal,
  POSITION_STATUS_LABELS_FA,
  SOURCE_CHANNEL_LABELS_FA,
  STRATEGY_MODE_LABELS_FA,
  type ChapterSixteenSnapshot,
  type CompetitorPositionStatus,
  type CompetitorSourceChannel,
  type RepricingStrategyMode,
} from '../lib/pricing/competitor-repricing-engine.ts';

interface ChapterSixteenHubProps {
  initialData: ChapterSixteenSnapshot | null;
}

type ChapterSixteenTabKey =
  | 'MONITOR_SCRAPE'
  | 'RULES_FLOOR'
  | 'DRAFTS_APPROVAL'
  | 'ALERTS_SNAPSHOTS';

const STAFF_OPERATORS = [
  {
    uid: 'STAFF-PRICE-01',
    labelFa: 'مدیر قیمت‌گذاری (PRICING_MANAGER) — دسترسی کامل پایش و تایید',
  },
  {
    uid: 'STAFF-SUPER-01',
    labelFa: 'مدیرکل (SUPER_ADMIN) — دسترسی کامل',
  },
  {
    uid: 'STAFF-FIN-01',
    labelFa: 'کارشناس مالی (FINANCE_SPECIALIST) — بررسی هشدارها / گزارش اکسل',
  },
  {
    uid: 'STAFF-WH-TOOLS-01',
    labelFa: 'مدیر انبار (WAREHOUSE_MANAGER) — تست محدودیت دسترسی ۴۰۳',
  },
];

const SAMPLE_CSV_FEED = `FG-DRL-20V-PRO,TOROB,ابزار آنلاین پایتخت,11490000,true
FG-LSR-16L-4D,EMALLS,ابزارسنج شرق,7450000,true
FG-BAT-20V-4AH,CUSTOM_SITE,فروشگاه باتری صنعت,2360000,true`;

const SAMPLE_SCRAPE_HTML = `<html lang="fa"><head><script type="application/ld+json">{"@type":"Product","offers":{"@type":"Offer","price":"11450000","priceCurrency":"IRT","availability":"https://schema.org/InStock"}}</script></head><body><div class="price-value">۱۱,۴۵۰,۰۰۰ تومان</div></body></html>`;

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

function positionBadgeClasses(status: CompetitorPositionStatus): string {
  if (status === 'WINNING_CHEAPEST') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (status === 'PARITY') {
    return 'bg-blue-50 text-blue-700 border-blue-200';
  }
  if (status === 'OVERPRICED') {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  if (status === 'COMPETITOR_BELOW_FLOOR') {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export default function ChapterSixteenRepricingHub({
  initialData,
}: ChapterSixteenHubProps) {
  const [data, setData] = useState<ChapterSixteenSnapshot | null>(initialData);
  const [activeTab, setActiveTab] =
    useState<ChapterSixteenTabKey>('MONITOR_SCRAPE');
  const [actorUid, setActorUid] = useState<string>('STAFF-PRICE-01');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Tab 1: Register target & scrape / manual & CSV
  const [targetVariantId, setTargetVariantId] = useState<number>(1);
  const [targetChannel, setTargetChannel] = useState<
    'TOROB' | 'EMALLS' | 'CUSTOM_SITE'
  >('CUSTOM_SITE');
  const [competitorNameFa, setCompetitorNameFa] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [priceSelectorHint, setPriceSelectorHint] = useState('.price-value');
  const [scrapeTestTargetCode, setScrapeTestTargetCode] = useState(
    initialData?.targets[0]?.targetCode || 'TGT-1404-101'
  );
  const [simulatedHtml, setSimulatedHtml] = useState('');
  const [showHtmlTester, setShowHtmlTester] = useState(false);

  const [manualVariantId, setManualVariantId] = useState<number>(1);
  const [manualChannel, setManualChannel] =
    useState<CompetitorSourceChannel>('TOROB');
  const [manualSellerFa, setManualSellerFa] = useState('');
  const [manualPriceToman, setManualPriceToman] = useState<number>(11480000);
  const [manualInStock, setManualInStock] = useState<boolean>(true);
  const [csvText, setCsvText] = useState('');

  // Tab 2: Rules editor & engine run
  const firstComp = initialData?.comparisons[0] || null;
  const [selectedRuleVariantId, setSelectedRuleVariantId] = useState<number>(
    firstComp?.variantId || 1
  );
  const [ruleStrategyMode, setRuleStrategyMode] =
    useState<RepricingStrategyMode>(
      firstComp?.rule.strategyMode || 'UNDERCUT_FIXED'
    );
  const [ruleUndercutStep, setRuleUndercutStep] = useState<number>(
    firstComp?.rule.undercutStepToman ?? 50000
  );
  const [ruleRoundingStep, setRuleRoundingStep] = useState<number>(
    firstComp?.rule.roundingStepToman ?? 10000
  );
  const [ruleMinMargin, setRuleMinMargin] = useState<number>(
    firstComp?.rule.minMarginPercent ?? 12
  );
  const [ruleRequireApproval, setRuleRequireApproval] = useState<boolean>(
    firstComp?.rule.requireManagerApproval ?? true
  );
  const [ruleIgnoreOos, setRuleIgnoreOos] = useState<boolean>(
    firstComp?.rule.ignoreOutOfStockCompetitors ?? true
  );
  const [ruleIsActive, setRuleIsActive] = useState<boolean>(
    firstComp?.rule.isActive ?? true
  );
  const [autoApplyUnlocked, setAutoApplyUnlocked] = useState<boolean>(false);

  // Tab 4: Unfair alert note map
  const [alertNotesMap, setAlertNotesMap] = useState<Record<string, string>>({});

  async function refreshSnapshot() {
    setBusyAction('REFRESH');
    try {
      const res = await fetch('/api/bff/competitor-repricing', {
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: ChapterSixteenSnapshot;
      };
      if (json.ok && json.data) {
        setData(json.data);
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function postBffAction(
    actionKey: string,
    payload: Record<string, unknown>
  ): Promise<Record<string, unknown> | null> {
    setBusyAction(actionKey);
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/competitor-repricing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: actionKey,
          actorUid,
          ...payload,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
        data?: ChapterSixteenSnapshot;
        [k: string]: unknown;
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: 'error',
          text: json.error || 'اجرای عملیات با خطا مواجه شد.',
        });
        return null;
      }
      if (json.data) {
        setData(json.data);
      }
      setFeedback({
        type: 'success',
        text: json.message || 'عملیات با موفقیت انجام شد.',
      });
      return json;
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطای ارتباطی با سرویس پایش قیمت و Repricing.',
      });
      return null;
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadExcel(
    reportType: 'COMPETITOR_MATRIX' | 'REPRICING_DRAFTS_ALERTS'
  ) {
    const json = await postBffAction('DOWNLOAD_CH16_EXCEL', { reportType });
    if (
      json &&
      typeof json.fileName === 'string' &&
      typeof json.xml === 'string'
    ) {
      triggerExcelDownload(json.fileName, json.xml);
    }
  }

  function loadRuleIntoEditor(variantId: number) {
    setSelectedRuleVariantId(variantId);
    const comp = data?.comparisons.find((c) => c.variantId === variantId);
    if (!comp) return;
    setRuleStrategyMode(comp.rule.strategyMode);
    setRuleUndercutStep(comp.rule.undercutStepToman);
    setRuleRoundingStep(comp.rule.roundingStepToman);
    setRuleMinMargin(comp.rule.minMarginPercent);
    setRuleRequireApproval(comp.rule.requireManagerApproval);
    setRuleIgnoreOos(comp.rule.ignoreOutOfStockCompetitors);
    setRuleIsActive(comp.rule.isActive);
  }

  const comparisons = useMemo(() => data?.comparisons ?? [], [data]);
  const targets = useMemo(() => data?.targets ?? [], [data]);
  const snapshots = useMemo(() => data?.snapshots ?? [], [data]);
  const drafts = useMemo(() => data?.drafts ?? [], [data]);
  const unfairAlerts = useMemo(() => data?.unfairAlerts ?? [], [data]);

  const kpis = useMemo(() => {
    const winningOrParity = comparisons.filter(
      (c) =>
        c.positionStatus === 'WINNING_CHEAPEST' || c.positionStatus === 'PARITY'
    ).length;
    const pendingDrafts = drafts.filter(
      (d) => d.status === 'PENDING_APPROVAL'
    ).length;
    const openAlerts = unfairAlerts.filter((a) => a.status === 'OPEN').length;
    return {
      monitoredCount: comparisons.length,
      activeTargetsCount: targets.filter((t) => t.isActive).length,
      winningOrParity,
      pendingDrafts,
      openAlerts,
    };
  }, [comparisons, targets, drafts, unfairAlerts]);

  const selectedComparison = useMemo(
    () =>
      comparisons.find((c) => c.variantId === selectedRuleVariantId) ||
      comparisons[0] ||
      null,
    [comparisons, selectedRuleVariantId]
  );

  const liveRulePreview = useMemo(() => {
    if (!selectedComparison) return null;
    return computeFloorAndRepriceProposal({
      currentPriceToman: selectedComparison.currentPriceToman,
      replacementCostToman: selectedComparison.replacementCostToman,
      minMarginPercent: ruleMinMargin,
      roundingStepToman: ruleRoundingStep,
      strategyMode: ruleStrategyMode,
      undercutStepToman: ruleUndercutStep,
      lowestCompetitorPriceToman: selectedComparison.lowestCompetitorPriceToman,
    });
  }, [
    selectedComparison,
    ruleMinMargin,
    ruleRoundingStep,
    ruleStrategyMode,
    ruleUndercutStep,
  ]);

  if (!data) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              فصل ۱۶ — پایش قیمت رقبا و موتور Repricing
            </h2>
            <p className="text-sm text-slate-500">
              در حال دریافت اطلاعات پایش قیمت رقبا در ترب، ایمالز و سایت‌های منتخب...
            </p>
          </div>
          <button
            type="button"
            onClick={refreshSnapshot}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>بارگذاری مجدد</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      dir="rtl"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-blue-600">
              فصل ۱۶ (فاز ۳: هوشمندسازی و رقابت)
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs font-medium text-slate-600">
              پایش ترب، ایمالز و سایت‌های منتخب با قفل سخت کف سود جایگزینی
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            داشبورد پایش قیمت رقبا و قیمت‌گذاری خودکار (Repricing)
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed max-w-3xl">
            دریافت قیمت از فید CSV، ثبت دستی، بررسی لینک‌های ترب و ایمالز و
            اسکرپ کنترل‌شده از دامنه‌های تاییدشده، همراه با صف پیش‌نویس تغییر قیمت
            و قفل خط قرمز کف حاشیه سود.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="ch16-operator-select"
              className="text-[11px] font-medium text-slate-500"
            >
              اپراتور فعال (RBAC)
            </label>
            <select
              id="ch16-operator-select"
              value={actorUid}
              onChange={(e) => setActorUid(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              {STAFF_OPERATORS.map((op) => (
                <option key={op.uid} value={op.uid}>
                  {op.labelFa}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-end gap-2 pt-4 sm:pt-0">
            <button
              type="button"
              onClick={() => handleDownloadExcel('COMPETITOR_MATRIX')}
              disabled={busyAction !== null}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span>اکسل ماتریس رقبا</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadExcel('REPRICING_DRAFTS_ALERTS')}
              disabled={busyAction !== null}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-blue-600" />
              <span>اکسل پیش‌نویس و هشدارها</span>
            </button>
            <button
              type="button"
              onClick={refreshSnapshot}
              disabled={busyAction !== null}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${busyAction === 'REFRESH' ? 'animate-spin' : ''}`}
              />
              <span>بروزرسانی</span>
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold underline opacity-80 hover:opacity-100"
          >
            بستن
          </button>
        </div>
      )}

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>کالاها و لینک‌های پایش فعال</span>
            <Globe className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
              {kpis.monitoredCount.toLocaleString('fa-IR')}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              / {kpis.activeTargetsCount.toLocaleString('fa-IR')} لینک هدف
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>جایگاه برنده یا هم‌سطح بازار</span>
            <TrendingDown className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-emerald-700">
              {kpis.winningOrParity.toLocaleString('fa-IR')}
            </span>
            <span className="text-xs text-slate-500">
              کالا در بهترین جایگاه قیمتی
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>صف تایید مدیر (Repricing)</span>
            <SlidersHorizontal className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-amber-700">
              {kpis.pendingDrafts.toLocaleString('fa-IR')}
            </span>
            <span className="text-xs text-slate-500">
              پیش‌نویس منتظر تایید
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>هشدار رقابت زیر کف سود</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-rose-700">
              {kpis.openAlerts.toLocaleString('fa-IR')}
            </span>
            <span className="text-xs text-slate-500">
              هشدار باز خط قرمز
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {[
          {
            key: 'MONITOR_SCRAPE' as const,
            label: '۱. ماتریس رقبا، اسکرپ لینک و فید CSV',
          },
          {
            key: 'RULES_FLOOR' as const,
            label: '۲. قوانین Repricing و خط قرمز کف سود',
          },
          {
            key: 'DRAFTS_APPROVAL' as const,
            label: `۳. صف پیش‌نویس و تایید مدیر (${kpis.pendingDrafts.toLocaleString('fa-IR')})`,
          },
          {
            key: 'ALERTS_SNAPSHOTS' as const,
            label: `۴. هشدارهای رقابت غیرمنصفانه (${kpis.openAlerts.toLocaleString('fa-IR')})`,
          },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === tab.key
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: MATRIX + TARGETS/SCRAPE + MANUAL/CSV */}
      {activeTab === 'MONITOR_SCRAPE' && (
        <div className="space-y-6">
          {/* Matrix Table */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  ماتریس مقایسه زنده قیمت فروشگاه با کمترین قیمت رقیب و کف سود
                </h3>
                <p className="text-[11px] text-slate-500">
                  کف سود بر اساس بهای جایگزینی روز + حداقل حاشیه سود مجاز هر کالا
                  محاسبه و قفل می‌شود.
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  postBffAction('RUN_REPRICING_ENGINE', {
                    run: {
                      autoApplyWhenUnlockedAndNoApproval: autoApplyUnlocked,
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>اجرای موتور Repricing روی همه کالاها</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3.5 py-2.5">کالا / SKU</th>
                    <th className="px-3.5 py-2.5">قیمت فعلی ما</th>
                    <th className="px-3.5 py-2.5">بهای جایگزینی</th>
                    <th className="px-3.5 py-2.5">خط قرمز کف سود</th>
                    <th className="px-3.5 py-2.5">کمترین قیمت رقیب</th>
                    <th className="px-3.5 py-2.5">جایگاه رقابتی</th>
                    <th className="px-3.5 py-2.5">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comparisons.map((row) => (
                    <tr key={row.variantId} className="hover:bg-slate-50">
                      <td className="px-3.5 py-3">
                        <div className="font-semibold text-slate-900">
                          {row.titleFa}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-slate-500">
                          <span>{row.sku}</span>
                          <span>•</span>
                          <span>
                            {row.targetsCount.toLocaleString('fa-IR')} لینک /{' '}
                            {row.snapshotsCount.toLocaleString('fa-IR')} مشاهده
                          </span>
                        </div>
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums font-bold text-slate-900">
                        <div>{formatToman(row.currentPriceToman)}</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          حاشیه فعلی: {row.currentMarginPercent}٪
                        </div>
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums text-slate-700">
                        {formatToman(row.replacementCostToman)}
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums">
                        <div className="inline-flex items-center gap-1 font-bold text-rose-700">
                          <Lock className="h-3 w-3" />
                          <span>{formatToman(row.floorPriceToman)}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          حداقل {row.rule.minMarginPercent}٪ سود
                        </div>
                      </td>
                      <td className="px-3.5 py-3 font-mono tabular-nums">
                        {row.lowestCompetitorPriceToman !== null ? (
                          <div>
                            <div className="font-bold text-slate-900">
                              {formatToman(row.lowestCompetitorPriceToman)}
                            </div>
                            <div className="text-[11px] font-sans text-slate-500">
                              {row.lowestCompetitorSellerFa}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">ثبت نشده</span>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${positionBadgeClasses(
                            row.positionStatus
                          )}`}
                        >
                          {POSITION_STATUS_LABELS_FA[row.positionStatus]}
                        </span>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              loadRuleIntoEditor(row.variantId);
                              setActiveTab('RULES_FLOOR');
                            }}
                            className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            تنظیم قانون
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              postBffAction('RUN_REPRICING_ENGINE', {
                                run: {
                                  variantId: row.variantId,
                                  autoApplyWhenUnlockedAndNoApproval: false,
                                },
                              })
                            }
                            className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-600 disabled:opacity-50 whitespace-nowrap"
                          >
                            پیش‌نویس قیمت
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2-Column Operations: URL Registration + Scraping AND Manual + CSV Feed */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left Card: Register & Scrape Competitor URLs */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    ثبت لینک پایش و اسکرپ قیمت (ترب، ایمالز و سایت منتخب)
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    آدرس‌های داخلی، IP مستقیم و دامنه‌های غیررسمی پیش از اسکرپ
                    به صورت خودکار مسدود می‌شوند.
                  </p>
                </div>
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    کالای کاتالوگ
                  </label>
                  <select
                    value={targetVariantId}
                    onChange={(e) => setTargetVariantId(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                  >
                    {data.catalog.map((c) => (
                      <option key={c.variantId} value={c.variantId}>
                        {c.sku} — {c.titleFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    کانال / نوع سایت رقیب
                  </label>
                  <select
                    value={targetChannel}
                    onChange={(e) =>
                      setTargetChannel(
                        e.target.value as 'TOROB' | 'EMALLS' | 'CUSTOM_SITE'
                      )
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                  >
                    <option value="TOROB">ترب (torob.com)</option>
                    <option value="EMALLS">ایمالز (emalls.ir)</option>
                    <option value="CUSTOM_SITE">
                      وب‌سایت منتخب رقیب (تاییدشده)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    نام فروشنده / رقیب
                  </label>
                  <input
                    type="text"
                    value={competitorNameFa}
                    onChange={(e) => setCompetitorNameFa(e.target.value)}
                    placeholder="مثلاً: ابزار بازار تهران"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    راهنمای انتخابگر قیمت (CSS Selector)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={priceSelectorHint}
                    onChange={(e) => setPriceSelectorHint(e.target.value)}
                    placeholder=".price-value یا #final-price"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-800"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    آدرس کامل صفحه محصول رقیب (URL)
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://abzar-market.example.ir/product/drill-20v"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-800"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={
                    busyAction !== null ||
                    !competitorNameFa.trim() ||
                    !targetUrl.trim()
                  }
                  onClick={async () => {
                    const res = await postBffAction('REGISTER_TARGET', {
                      target: {
                        variantId: targetVariantId,
                        sourceChannel: targetChannel,
                        competitorNameFa: competitorNameFa.trim(),
                        targetUrl: targetUrl.trim(),
                        priceSelectorHint: priceSelectorHint.trim(),
                      },
                    });
                    if (res) {
                      setCompetitorNameFa('');
                      setTargetUrl('');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>ثبت و تایید دامنه رقیب</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHtmlTester((v) => !v)}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  {showHtmlTester
                    ? 'بستن تست پارسر HTML'
                    : 'تست پارسر HTML سفارشی'}
                </button>
              </div>

              {showHtmlTester && (
                <div className="rounded-lg border border-blue-200 bg-white p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800">
                      آزمایش استخراج قیمت از HTML صفحه رقیب (JSON-LD / متاتگ /
                      Selector)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSimulatedHtml(SAMPLE_SCRAPE_HTML)}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      درج نمونه HTML
                    </button>
                  </div>
                  <select
                    value={scrapeTestTargetCode}
                    onChange={(e) => setScrapeTestTargetCode(e.target.value)}
                    className="h-8 w-full rounded border border-slate-200 bg-slate-50 px-2 text-xs font-mono"
                  >
                    {targets.map((t) => (
                      <option key={t.targetCode} value={t.targetCode}>
                        {t.targetCode} — {t.competitorNameFa} ({t.hostname})
                      </option>
                    ))}
                  </select>
                  <textarea
                    dir="ltr"
                    rows={3}
                    value={simulatedHtml}
                    onChange={(e) => setSimulatedHtml(e.target.value)}
                    placeholder='<div class="price-value">۱۱,۴۵۰,۰۰۰ تومان</div>'
                    className="w-full rounded border border-slate-200 p-2 font-mono text-[11px] text-slate-800"
                  />
                  <button
                    type="button"
                    disabled={busyAction !== null || !simulatedHtml.trim()}
                    onClick={() =>
                      postBffAction('SCRAPE_TARGET', {
                        scrape: {
                          targetCode: scrapeTestTargetCode,
                          simulatedHtml,
                        },
                      })
                    }
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    اجرای اسکرپ روی HTML نمونه
                  </button>
                </div>
              )}

              {/* Registered Targets List */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-xs font-bold text-slate-800">
                  لینک‌های ثبت‌شده و دامنه‌های تاییدشده ({targets.length.toLocaleString('fa-IR')})
                </div>
                <div className="max-h-60 overflow-y-auto space-y-2">
                  {targets.map((t) => (
                    <div
                      key={t.targetCode}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 font-semibold text-slate-900">
                          <span>{t.competitorNameFa}</span>
                          <span className="font-mono text-[11px] text-slate-500">
                            ({t.sku})
                          </span>
                        </div>
                        <div
                          dir="ltr"
                          className="truncate font-mono text-[11px] text-slate-500 text-right"
                        >
                          {t.targetUrl}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          postBffAction('SCRAPE_TARGET', {
                            scrape: { targetCode: t.targetCode },
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>اسکرپ قیمت</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Card: Manual Entry & CSV Feed Import */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-5">
              {/* Manual Price Snapshot */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    ثبت دستی قیمت رقیب
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    در صورت مشاهده قیمت جدید در ترب، ایمالز یا فروشگاه رقیب، بلافاصله
                    ثبت کنید؛ در صورت زیر کف بودن، هشدار خودکار صادر می‌شود.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      انتخاب کالا
                    </label>
                    <select
                      value={manualVariantId}
                      onChange={(e) =>
                        setManualVariantId(Number(e.target.value))
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                    >
                      {data.catalog.map((c) => (
                        <option key={c.variantId} value={c.variantId}>
                          {c.sku} — {c.titleFa}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      کانال رقیب
                    </label>
                    <select
                      value={manualChannel}
                      onChange={(e) =>
                        setManualChannel(
                          e.target.value as CompetitorSourceChannel
                        )
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                    >
                      <option value="TOROB">ترب (Torob)</option>
                      <option value="EMALLS">ایمالز (Emalls)</option>
                      <option value="CUSTOM_SITE">سایت منتخب</option>
                      <option value="CSV_FEED">فید دستی</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      نام فروشنده رقیب
                    </label>
                    <input
                      type="text"
                      value={manualSellerFa}
                      onChange={(e) => setManualSellerFa(e.target.value)}
                      placeholder="مثلاً: فروشگاه ابزار غرب"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      قیمت مشاهده‌شده (تومان)
                    </label>
                    <input
                      type="number"
                      min={10000}
                      step={10000}
                      value={manualPriceToman}
                      onChange={(e) =>
                        setManualPriceToman(Number(e.target.value) || 0)
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-800"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={manualInStock}
                      onChange={(e) => setManualInStock(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>کالا نزد رقیب موجود است</span>
                  </label>
                  <button
                    type="button"
                    disabled={
                      busyAction !== null ||
                      !manualSellerFa.trim() ||
                      manualPriceToman < 10000
                    }
                    onClick={async () => {
                      const res = await postBffAction('RECORD_MANUAL_PRICE', {
                        manual: {
                          variantId: manualVariantId,
                          sourceChannel: manualChannel,
                          sellerNameFa: manualSellerFa.trim(),
                          observedPriceToman: manualPriceToman,
                          inStock: manualInStock,
                        },
                      });
                      if (res) {
                        setManualSellerFa('');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>ثبت مشاهده قیمت</span>
                  </button>
                </div>
              </div>

              {/* CSV Feed Import */}
              <div className="space-y-2.5 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      ایمپورت دسته‌ای از فید / فایل CSV
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      فرمت هر خط: <code dir="ltr">sku,channel,seller,price,inStock</code>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCsvText(SAMPLE_CSV_FEED)}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    درج نمونه فید
                  </button>
                </div>
                <textarea
                  dir="ltr"
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="FG-DRL-20V-PRO,TOROB,فروشگاه نمونه,11490000,true"
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-800"
                />
                <button
                  type="button"
                  disabled={busyAction !== null || csvText.trim().length < 8}
                  onClick={async () => {
                    const res = await postBffAction('IMPORT_CSV_FEED', {
                      csv: { csvText },
                    });
                    if (res) setCsvText('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5 text-blue-600" />
                  <span>بارگذاری فید قیمت رقبا</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RULES & FLOOR LOCK */}
      {activeTab === 'RULES_FLOOR' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              انتخاب کالا برای تنظیم استراتژی و خط قرمز سود
            </h3>
            <div className="space-y-2">
              {comparisons.map((c) => {
                const isSelected = c.variantId === selectedRuleVariantId;
                return (
                  <button
                    key={c.variantId}
                    type="button"
                    onClick={() => loadRuleIntoEditor(c.variantId)}
                    className={`w-full rounded-lg border p-3 text-right transition-colors ${
                      isSelected
                        ? 'border-blue-500 bg-white'
                        : 'border-slate-200 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {c.sku}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-rose-700">
                        کف سود: {formatToman(c.floorPriceToman)}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-700">{c.titleFa}</div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{STRATEGY_MODE_LABELS_FA[c.rule.strategyMode]}</span>
                      <span>حداقل حاشیه: {c.rule.minMarginPercent}٪</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  تنظیم قانون Repricing —{' '}
                  <span className="font-mono text-blue-600">
                    {selectedComparison?.sku}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {selectedComparison?.titleFa}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-600">
                بهای جایگزینی:{' '}
                {selectedComparison
                  ? formatToman(selectedComparison.replacementCostToman)
                  : '—'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  استراتژی رقابت قیمتی
                </label>
                <select
                  value={ruleStrategyMode}
                  onChange={(e) =>
                    setRuleStrategyMode(e.target.value as RepricingStrategyMode)
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-800"
                >
                  <option value="UNDERCUT_FIXED">
                    {STRATEGY_MODE_LABELS_FA.UNDERCUT_FIXED}
                  </option>
                  <option value="MATCH_LOWEST">
                    {STRATEGY_MODE_LABELS_FA.MATCH_LOWEST}
                  </option>
                  <option value="MANUAL_LOCK">
                    {STRATEGY_MODE_LABELS_FA.MANUAL_LOCK}
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  پله ارزان‌تر از رقیب (تومان)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={ruleUndercutStep}
                  onChange={(e) =>
                    setRuleUndercutStep(Number(e.target.value) || 0)
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs tabular-nums text-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  گام رُند کردن قیمت (تومان)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={5000}
                  value={ruleRoundingStep}
                  onChange={(e) =>
                    setRuleRoundingStep(Math.max(1000, Number(e.target.value) || 10000))
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs tabular-nums text-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  خط قرمز حداقل حاشیه سود جایگزینی (٪)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={ruleMinMargin}
                  onChange={(e) =>
                    setRuleMinMargin(Number(e.target.value) || 0)
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs tabular-nums text-slate-800"
                />
              </div>

              <div className="flex flex-col justify-center gap-2 pt-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={ruleRequireApproval}
                    onChange={(e) => setRuleRequireApproval(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>نیازمند پیش‌نویس و تایید مدیر پیش از اعمال</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={ruleIgnoreOos}
                    onChange={(e) => setRuleIgnoreOos(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>نادیده‌گرفتن رقبای ناموجود</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={ruleIsActive}
                    onChange={(e) => setRuleIsActive(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>قانون Repricing فعال باشد</span>
                </label>
              </div>
            </div>

            {/* Live Floor Preview Box */}
            {liveRulePreview && (
              <div
                className={`rounded-lg border p-4 space-y-2 ${
                  liveRulePreview.floorLockTriggered
                    ? 'border-rose-200 bg-rose-50'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    پیش‌نمایش لحظه‌ای موتور تصمیم‌گیر و خط قرمز سود
                  </span>
                  {liveRulePreview.floorLockTriggered && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                      <Lock className="h-3.5 w-3.5" />
                      <span>قفل سخت کف سود فعال می‌شود</span>
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  <div>
                    <div className="text-slate-500">خط قرمز کف سود</div>
                    <div className="font-mono font-bold tabular-nums text-rose-700">
                      {formatToman(liveRulePreview.floorPriceToman)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">کمترین قیمت رقیب</div>
                    <div className="font-mono font-bold tabular-nums text-slate-900">
                      {selectedComparison?.lowestCompetitorPriceToman
                        ? formatToman(
                            selectedComparison.lowestCompetitorPriceToman
                          )
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">قیمت پیشنهادی موتور</div>
                    <div className="font-mono font-bold tabular-nums text-blue-700">
                      {formatToman(liveRulePreview.proposedPriceToman)}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600">
                  {liveRulePreview.reasonFa}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={autoApplyUnlocked}
                  onChange={(e) => setAutoApplyUnlocked(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>
                  اعمال خودکار بدون پیش‌نویس (فقط اگر تایید مدیر خاموش و بالای کف
                  سود باشد)
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null || !selectedComparison}
                  onClick={() =>
                    selectedComparison &&
                    postBffAction('UPDATE_REPRICING_RULE', {
                      rule: {
                        variantId: selectedComparison.variantId,
                        strategyMode: ruleStrategyMode,
                        undercutStepToman: ruleUndercutStep,
                        roundingStepToman: ruleRoundingStep,
                        minMarginPercent: ruleMinMargin,
                        requireManagerApproval: ruleRequireApproval,
                        ignoreOutOfStockCompetitors: ruleIgnoreOos,
                        isActive: ruleIsActive,
                      },
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  ذخیره قانون کالا
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    postBffAction('RUN_REPRICING_ENGINE', {
                      run: {
                        variantId: selectedComparison?.variantId,
                        autoApplyWhenUnlockedAndNoApproval: autoApplyUnlocked,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>اجرای موتور Repricing</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REPRICING DRAFTS & MANAGER APPROVAL */}
      {activeTab === 'DRAFTS_APPROVAL' && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                صف پیش‌نویس‌های تغییر قیمت و تایید مدیر (Human-in-the-Loop)
              </h3>
              <p className="text-[11px] text-slate-500">
                هیچ پیش‌نویسی با قیمت کمتر از کف سود جایگزینی قابل تایید یا اعمال
                نیست.
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                postBffAction('RUN_REPRICING_ENGINE', {
                  run: { autoApplyWhenUnlockedAndNoApproval: false },
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>تولید پیش‌نویس‌های جدید</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5">کد / کالا</th>
                  <th className="px-3.5 py-2.5">قیمت فعلی</th>
                  <th className="px-3.5 py-2.5">کمترین رقیب</th>
                  <th className="px-3.5 py-2.5">کف سود مجاز</th>
                  <th className="px-3.5 py-2.5">پیشنهاد موتور</th>
                  <th className="px-3.5 py-2.5">وضعیت و تحلیل</th>
                  <th className="px-3.5 py-2.5">تصمیم مدیر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drafts.map((d) => (
                  <tr key={d.draftCode} className="hover:bg-slate-50">
                    <td className="px-3.5 py-3">
                      <div className="font-mono text-[11px] font-bold text-slate-500">
                        {d.draftCode} • {d.sku}
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        {d.productTitleFa}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 font-mono tabular-nums text-slate-700">
                      {formatToman(d.currentPriceToman)}
                    </td>
                    <td className="px-3.5 py-3 font-mono tabular-nums text-slate-700">
                      <div>{formatToman(d.lowestCompetitorPriceToman)}</div>
                      <div className="font-sans text-[11px] text-slate-500">
                        {d.lowestCompetitorSourceFa}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 font-mono tabular-nums font-bold text-rose-700">
                      {formatToman(d.floorPriceToman)}
                    </td>
                    <td className="px-3.5 py-3 font-mono tabular-nums">
                      <div className="font-bold text-blue-700">
                        {formatToman(d.proposedPriceToman)}
                      </div>
                      {d.floorLockTriggered && (
                        <div className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-rose-700">
                          <Lock className="h-3 w-3" />
                          <span>قفل روی کف سود</span>
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-3 max-w-xs">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          d.status === 'PENDING_APPROVAL'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : d.status === 'APPLIED'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {d.status === 'PENDING_APPROVAL'
                          ? 'منتظر تایید مدیر'
                          : d.status === 'APPLIED'
                            ? 'تایید و اعمال‌شده'
                            : 'ردشده'}
                      </span>
                      <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                        {d.reasonFa}
                      </p>
                    </td>
                    <td className="px-3.5 py-3">
                      {d.status === 'PENDING_APPROVAL' ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              postBffAction('REVIEW_REPRICING_DRAFT', {
                                review: {
                                  draftCode: d.draftCode,
                                  decision: 'APPROVE',
                                },
                              })
                            }
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>تایید و اعمال</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              postBffAction('REVIEW_REPRICING_DRAFT', {
                                review: {
                                  draftCode: d.draftCode,
                                  decision: 'REJECT',
                                },
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>رد</span>
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-500">
                          {d.reviewedByUid || '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: UNFAIR ALERTS & OBSERVATION FEED */}
      {activeTab === 'ALERTS_SNAPSHOTS' && (
        <div className="space-y-6">
          {/* Unfair Competition Alerts */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  هشدارهای رقابت غیرمنصفانه (کاهش قیمت رقیب زیر خط قرمز کف سود)
                </h3>
                <p className="text-[11px] text-slate-500">
                  موتور Repricing به صورت خودکار تغییر قیمت را روی کف حاشیه سود
                  متوقف کرده و این رویدادها را برای بررسی مدیریت ثبت می‌کند.
                </p>
              </div>
              <ShieldAlert className="h-4 w-4 text-rose-600" />
            </div>

            <div className="space-y-3">
              {unfairAlerts.map((alert) => (
                <div
                  key={alert.alertCode}
                  className={`rounded-lg border p-3.5 space-y-2.5 ${
                    alert.status === 'OPEN'
                      ? 'border-rose-200 bg-rose-50/60'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-700">
                        {alert.alertCode}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {alert.productTitleFa}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        ({alert.sku})
                      </span>
                    </div>
                    <span
                      className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        alert.status === 'OPEN'
                          ? 'border-rose-200 bg-white text-rose-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {alert.status === 'OPEN'
                        ? 'هشدار باز'
                        : alert.status === 'ACKNOWLEDGED'
                          ? 'بررسی و تاییدشده'
                          : 'بایگانی‌شده'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                    <div>
                      <span className="text-slate-500">رقیب / کانال: </span>
                      <span className="font-semibold text-slate-900">
                        {alert.competitorSellerFa} (
                        {SOURCE_CHANNEL_LABELS_FA[alert.sourceChannel]})
                      </span>
                    </div>
                    <div className="font-mono tabular-nums">
                      <span className="font-sans text-slate-500">
                        قیمت رقیب:{' '}
                      </span>
                      <span className="font-bold text-rose-700">
                        {formatToman(alert.competitorPriceToman)}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums">
                      <span className="font-sans text-slate-500">
                        اختلاف زیر کف سود ({formatToman(alert.floorPriceToman)}
                        ):{' '}
                      </span>
                      <span className="font-bold text-rose-700">
                        {formatToman(alert.gapBelowFloorToman)}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700">{alert.noteFa}</p>

                  {alert.status === 'OPEN' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={alertNotesMap[alert.alertCode] ?? ''}
                        onChange={(e) =>
                          setAlertNotesMap((prev) => ({
                            ...prev,
                            [alert.alertCode]: e.target.value,
                          }))
                        }
                        placeholder="یادداشت تصمیم مدیر (مثلاً: کالا استوک یا بی‌گارانتی تشخیص داده شد)"
                        className="h-8 flex-1 min-w-[220px] rounded border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                      />
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          postBffAction('RESOLVE_UNFAIR_ALERT', {
                            alert: {
                              alertCode: alert.alertCode,
                              status: 'ACKNOWLEDGED',
                              noteFa:
                                alertNotesMap[alert.alertCode]?.trim() ||
                                'قیمت زیر کف سود بررسی و قفل خط قرمز تایید شد.',
                            },
                          })
                        }
                        className="rounded bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
                      >
                        ثبت بررسی (Acknowledge)
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          postBffAction('RESOLVE_UNFAIR_ALERT', {
                            alert: {
                              alertCode: alert.alertCode,
                              status: 'DISMISSED',
                              noteFa:
                                alertNotesMap[alert.alertCode]?.trim() ||
                                'هشدار با حفظ کف سود بایگانی شد.',
                            },
                          })
                        }
                        className="rounded border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        بایگانی
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Recent Snapshots Feed */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">
                آخرین مشاهدات قیمت رقبا (ترب، ایمالز، سایت‌های منتخب و فید CSV)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3.5 py-2.5">کد / SKU</th>
                    <th className="px-3.5 py-2.5">کانال و فروشنده</th>
                    <th className="px-3.5 py-2.5">قیمت مشاهده‌شده</th>
                    <th className="px-3.5 py-2.5">روش دریافت</th>
                    <th className="px-3.5 py-2.5">زمان ثبت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {snapshots.slice(0, 20).map((s) => (
                    <tr key={s.snapshotCode} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-700">
                        <span className="font-bold text-slate-900">
                          {s.sku}
                        </span>{' '}
                        • {s.snapshotCode}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-slate-900">
                          {s.sellerNameFa}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {SOURCE_CHANNEL_LABELS_FA[s.sourceChannel]}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums font-bold text-slate-900">
                        {formatToman(s.observedPriceToman)}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600">
                        {s.captureMethod} ({s.scrapeMode})
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500">
                        {formatJalaliDateTime(s.capturedAt)}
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
  );
}
