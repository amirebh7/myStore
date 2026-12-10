'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Bot,
  CheckCircle2,
  Coins,
  Download,
  FileSpreadsheet,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  ALLOWED_ROUNDING_STEPS,
  applySmartRounding,
  evaluateFloorMarginAndMetrics,
  type ChapterElevenDraftItemDTO,
  type ChapterElevenPricingSnapshot,
  type CostBasisMode,
  type RoundingStrategy,
  type SupportedCurrencyCode,
} from '../lib/pricing/currency-pricing-engine.ts';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';

interface StaffOption {
  uid: string;
  fullNameFa: string;
  roles: string[];
}

interface ChapterElevenPricingHubProps {
  initialPricing: ChapterElevenPricingSnapshot | null;
  staffOptions: StaffOption[];
  sampleSkus: string[];
  onActionMessage: (msg: { type: 'success' | 'error'; text: string }) => void;
  onCatalogPricesPublished?: () => Promise<void> | void;
}

type ActiveTab = 'rates' | 'ingest' | 'drafts' | 'rules';

const ROUNDING_STRATEGY_LABELS: Record<RoundingStrategy, string> = {
  CEIL_STEP: 'رند رو به بالا (ایمن در تورم)',
  NEAREST_STEP: 'رند به نزدیک‌ترین گام',
  CHARM_990: 'قیمت روانی (پایان ...۹۰,۰۰۰ / ...۹۹,۰۰۰)',
};

const COST_BASIS_LABELS: Record<CostBasisMode, string> = {
  MAX_OF_WEIGHTED_AND_REPLACEMENT: 'حداکثر (میانگین موزون، قیمت جایگزینی) — محافظت سرمایه',
  REPLACEMENT_ONLY: 'فقط قیمت جایگزینی روز (Replacement Cost)',
  WEIGHTED_AVG_ONLY: 'فقط بهای میانگین موزون انبار (Weighted Avg)',
};

export default function ChapterElevenPricingHub({
  initialPricing,
  staffOptions,
  sampleSkus,
  onActionMessage,
  onCatalogPricesPublished,
}: ChapterElevenPricingHubProps) {
  const [pricing, setPricing] = useState<ChapterElevenPricingSnapshot | null>(
    initialPricing
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('drafts');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const defaultStaff = useMemo(() => {
    const pricingMgr = staffOptions.find((s) =>
      s.roles.includes('PRICING_MANAGER')
    );
    return pricingMgr?.uid || staffOptions[0]?.uid || 'STAFF-WH2-PRC-03';
  }, [staffOptions]);

  const [selectedActorUid, setSelectedActorUid] = useState<string>(defaultStaff);

  // Tab 1: Manual currency rate state
  const [manualCurrency, setManualCurrency] =
    useState<SupportedCurrencyCode>('USD');
  const [manualRateToman, setManualRateToman] = useState<string>('69800');
  const [manualBufferPct, setManualBufferPct] = useState<string>('1.5');
  const [manualNoteFa, setManualNoteFa] = useState<string>(
    'تعدیل نرخ بازار آزاد جهت بازبینی کاتالوگ ابزار و کمپینگ'
  );

  // Tab 2: Upload & Telegram simulator state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitleFa, setUploadTitleFa] = useState<string>(
    'فایل لیست قیمت هفتگی تامین‌کننده ابزارآلات'
  );
  const [tgChatId, setTgChatId] = useState<string>('104920188');
  const [tgSenderNameFa, setTgSenderNameFa] = useState<string>(
    'واحد فروش تامین‌کننده ولت‌مستر'
  );
  const defaultTgLines = useMemo(() => {
    const s0 = sampleSkus[0] || 'TL-DRL-20V-PRO-YLW-2B';
    const s1 = sampleSkus[1] || 'TL-DRL-20V-PRO-SLATE-5A';
    const s2 = sampleSkus[2] || 'CP-TNT-ALP-4S-NVY-3P';
    return `${s0} = 12850000\n${s1} = 11700000\n${s2} = 335 USD\nUNKNOWN-SUP-771 = 5500000`;
  }, [sampleSkus]);
  const [tgMessageText, setTgMessageText] = useState<string>(defaultTgLines);

  // Tab 3: Draft review state
  const [selectedDraftId, setSelectedDraftId] = useState<number | null>(
    initialPricing?.priceUpdateDrafts[0]?.id ?? null
  );
  const [draftFilter, setDraftFilter] = useState<
    'ALL' | 'VIOLATIONS' | 'WARNINGS'
  >('ALL');
  const [editedPrices, setEditedPrices] = useState<Record<number, string>>({});
  const [reviewNoteFa, setReviewNoteFa] = useState<string>('');

  // Tab 4: Rules state
  const initialRule = pricing?.pricingRule;
  const [ruleStep, setRuleStep] = useState<number>(
    initialRule?.roundingStepToman ?? 50000
  );
  const [ruleStrategy, setRuleStrategy] = useState<RoundingStrategy>(
    initialRule?.roundingStrategy ?? 'CEIL_STEP'
  );
  const [ruleHardFloor, setRuleHardFloor] = useState<boolean>(
    initialRule?.enforceHardFloorLock ?? true
  );
  const [ruleCostMode, setRuleCostMode] = useState<CostBasisMode>(
    initialRule?.costBasisMode ?? 'MAX_OF_WEIGHTED_AND_REPLACEMENT'
  );
  const [ruleJumpPct, setRuleJumpPct] = useState<string>(
    String(initialRule?.maxPriceJumpWarnPercent ?? 25)
  );
  const [ruleB2bPct, setRuleB2bPct] = useState<string>(
    String(initialRule?.b2bDiscountPercent ?? 10)
  );
  const [ruleChatIdsText, setRuleChatIdsText] = useState<string>(
    (initialRule?.allowedTelegramChatIdsJson ?? ['104920188', '509812344']).join(
      ', '
    )
  );
  const [ruleBotUser, setRuleBotUser] = useState<string>(
    initialRule?.telegramBotUsername ?? 'FooladGhollehPricingBot'
  );
  const [previewRawPrice, setPreviewRawPrice] = useState<string>('12342000');
  const [previewCostBasis, setPreviewCostBasis] = useState<string>('10400000');
  const [previewFloorPct, setPreviewFloorPct] = useState<string>('15');

  const syncRulesForm = (next: ChapterElevenPricingSnapshot) => {
    if (!next.pricingRule) return;
    setRuleStep(next.pricingRule.roundingStepToman);
    setRuleStrategy(next.pricingRule.roundingStrategy);
    setRuleHardFloor(next.pricingRule.enforceHardFloorLock);
    setRuleCostMode(next.pricingRule.costBasisMode);
    setRuleJumpPct(String(next.pricingRule.maxPriceJumpWarnPercent));
    setRuleB2bPct(String(next.pricingRule.b2bDiscountPercent));
    setRuleChatIdsText(next.pricingRule.allowedTelegramChatIdsJson.join(', '));
    setRuleBotUser(next.pricingRule.telegramBotUsername);
  };

  const refreshPricingSnapshot = async () => {
    setBusyAction('REFRESH');
    try {
      const res = await fetch('/api/bff/pricing-engine', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.errorFa || 'خطا در دریافت داده‌های موتور قیمت‌گذاری.');
      }
      setPricing(json.pricing);
      syncRulesForm(json.pricing);
      if (json.pricing.priceUpdateDrafts.length > 0 && !selectedDraftId) {
        setSelectedDraftId(json.pricing.priceUpdateDrafts[0].id);
      }
    } catch (err) {
      onActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در همگام‌سازی اطلاعات فصل ۱۱.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const callJsonAction = async (
    actionKey: string,
    payload: Record<string, unknown>,
    options?: { switchToDraftIdFromResponse?: boolean; refreshCatalog?: boolean }
  ) => {
    setBusyAction(actionKey);
    try {
      const res = await fetch('/api/bff/pricing-engine', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          ...payload,
          actorUid: selectedActorUid,
        }),
      });
      const json = await res.json();
      if (json.pricing) {
        setPricing(json.pricing);
        syncRulesForm(json.pricing);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.errorFa || 'عملیات موتور قیمت‌گذاری با خطا مواجه شد.');
      }

      if (options?.switchToDraftIdFromResponse && json.draftId) {
        setSelectedDraftId(Number(json.draftId));
        setActiveTab('drafts');
      }

      if (options?.refreshCatalog && onCatalogPricesPublished) {
        await onCatalogPricesPublished();
      }

      onActionMessage({
        type: 'success',
        text: json.messageFa || 'عملیات با موفقیت انجام شد.',
      });
    } catch (err) {
      onActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در اجرای درخواست.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleUploadSupplierSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      onActionMessage({
        type: 'error',
        text: 'ابتدا یک فایل .csv یا .xlsx انتخاب کنید یا فایل نمونه را دانلود نمایید.',
      });
      return;
    }

    setBusyAction('UPLOAD_SHEET');
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('actorUid', selectedActorUid);
      formData.append('titleFa', uploadTitleFa);

      const res = await fetch('/api/bff/pricing-engine', {
        method: 'POST',
        headers: {
          'X-Requested-With': 'BFF-Client',
        },
        body: formData,
      });
      const json = await res.json();
      if (json.pricing) {
        setPricing(json.pricing);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.errorFa || 'خطا در پردازش فایل لیست قیمت.');
      }

      if (json.draftId) {
        setSelectedDraftId(Number(json.draftId));
        setActiveTab('drafts');
      }
      setUploadFile(null);
      onActionMessage({
        type: 'success',
        text: json.messageFa,
      });
    } catch (err) {
      onActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در آپلود فایل قیمت.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const activeDraft = useMemo(() => {
    if (!pricing || pricing.priceUpdateDrafts.length === 0) return null;
    return (
      pricing.priceUpdateDrafts.find((d) => d.id === selectedDraftId) ||
      pricing.priceUpdateDrafts[0]
    );
  }, [pricing, selectedDraftId]);

  const filteredDraftItems = useMemo(() => {
    if (!activeDraft) return [];
    if (draftFilter === 'VIOLATIONS') {
      return activeDraft.items.filter((i) => i.isFloorViolation);
    }
    if (draftFilter === 'WARNINGS') {
      return activeDraft.items.filter((i) => i.isJumpWarning);
    }
    return activeDraft.items;
  }, [activeDraft, draftFilter]);

  const selectedPublishCount = useMemo(() => {
    if (!activeDraft) return 0;
    return activeDraft.items.filter((i) => i.isSelectedForPublish).length;
  }, [activeDraft]);

  const selectedViolationCount = useMemo(() => {
    if (!activeDraft) return 0;
    return activeDraft.items.filter(
      (i) => i.isSelectedForPublish && i.isFloorViolation
    ).length;
  }, [activeDraft]);

  const livePreviewCalc = useMemo(() => {
    const rawNum = Math.max(100000, Number(previewRawPrice) || 12342000);
    const costNum = Math.max(0, Number(previewCostBasis) || 10400000);
    const floorNum = Math.min(80, Math.max(0, Number(previewFloorPct) || 15));
    const rounded = applySmartRounding(rawNum, ruleStep, ruleStrategy);
    const evaluated = evaluateFloorMarginAndMetrics({
      proposedPriceToman: rounded,
      costBasisToman: costNum,
      floorMarginPercent: floorNum,
      oldPriceToman: rawNum,
      maxPriceJumpWarnPercent: Number(ruleJumpPct) || 25,
    });
    return { rawNum, rounded, evaluated };
  }, [
    previewRawPrice,
    previewCostBasis,
    previewFloorPct,
    ruleStep,
    ruleStrategy,
    ruleJumpPct,
  ]);

  const pendingDraftsCount = useMemo(
    () =>
      (pricing?.priceUpdateDrafts || []).filter(
        (d) => d.status === 'PENDING_APPROVAL'
      ).length,
    [pricing]
  );

  const totalActiveViolations = useMemo(
    () =>
      (pricing?.priceUpdateDrafts || [])
        .filter((d) => d.status === 'PENDING_APPROVAL')
        .reduce((acc, d) => acc + d.floorViolationCount, 0),
    [pricing]
  );

  const handleSaveItemPrice = (item: ChapterElevenDraftItemDTO) => {
    const editedRaw = editedPrices[item.id];
    const parsed = Number(String(editedRaw ?? item.proposedPriceToman).replace(/[^\d]/g, ''));
    if (!Number.isFinite(parsed) || parsed < 1000) {
      onActionMessage({
        type: 'error',
        text: 'مبلغ پیشنهادی واردشده معتبر نیست.',
      });
      return;
    }
    void callJsonAction(`ITEM_SAVE_${item.id}`, {
      action: 'UPDATE_DRAFT_ITEM',
      draftItemId: item.id,
      proposedPriceToman: parsed,
    });
  };

  const handleFixItemToFloor = (item: ChapterElevenDraftItemDTO) => {
    const safeRounded = applySmartRounding(
      item.minAllowedPriceToman,
      pricing?.pricingRule?.roundingStepToman ?? 50000,
      pricing?.pricingRule?.roundingStrategy ?? 'CEIL_STEP'
    );
    setEditedPrices((prev) => ({ ...prev, [item.id]: String(safeRounded) }));
    void callJsonAction(`ITEM_FIX_${item.id}`, {
      action: 'UPDATE_DRAFT_ITEM',
      draftItemId: item.id,
      proposedPriceToman: safeRounded,
    });
  };

  return (
    <section
      id="chapter-11-hub"
      className="scroll-mt-24 border border-slate-200 bg-white rounded-xl overflow-hidden"
    >
      {/* Header Bar */}
      <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-700">
            <span>فاز ۲ — فصل ۱۱</span>
            <span className="text-slate-300">|</span>
            <span>موتور قیمت‌گذاری ارزی، ربات تلگرام و قفل سخت کف سود</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            مرکز فرمان قیمت‌گذاری هوشمند (Human-in-the-Loop)
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            همگام‌سازی نرخ دلار، یورو، درهم و یوان (API یا دستی)، دریافت لیست قیمت
            تامین‌کنندگان از Excel/CSV و وب‌هوک ربات تلگرام، رندسازی هوشمند و مسدودسازی
            قطعی هرگونه قیمت زیر کف سود پیش از انتشار در فروشگاه و ترب.
          </p>
        </div>

        {/* RBAC Operator Switcher + Refresh */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
            <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
            <label
              htmlFor="ch11-actor-select"
              className="text-[11px] text-slate-500 whitespace-nowrap"
            >
              اپراتور فعال (RBAC):
            </label>
            <select
              id="ch11-actor-select"
              value={selectedActorUid}
              onChange={(e) => setSelectedActorUid(e.target.value)}
              className="text-xs font-semibold text-slate-900 bg-transparent focus:outline-none"
            >
              {staffOptions.length > 0 ? (
                staffOptions.map((st) => (
                  <option key={st.uid} value={st.uid}>
                    {st.fullNameFa}
                  </option>
                ))
              ) : (
                <>
                  <option value="STAFF-WH2-PRC-03">
                    سارا نادری (مدیر قیمت‌گذاری)
                  </option>
                  <option value="STAFF-SUPER-01">
                    مهندس رادمنش (مدیرکل سیستم)
                  </option>
                  <option value="STAFF-FIN-RMA-04">
                    مهدی محمدی (مالی — بدون مجوز انتشار قیمت)
                  </option>
                </>
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void refreshPricingSnapshot()}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                busyAction === 'REFRESH' ? 'animate-spin' : ''
              }`}
            />
            <span>بروزرسانی</span>
          </button>
        </div>
      </div>

      {/* KPI Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 divide-x divide-x-reverse divide-slate-200 bg-white">
        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5 text-blue-600" />
            <span>نرخ فعال دلار آمریکا (USD)</span>
          </div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            {formatToman(
              pricing?.currencyRates.find((r) => r.currencyCode === 'USD')
                ?.rateToman ?? 68500
            )}{' '}
            <span className="text-xs font-normal text-slate-500">تومان</span>
          </div>
          <div className="text-[11px] text-slate-500">
            وضعیت API:{' '}
            {pricing?.liveApiConfigured ? 'متصل به سرور خارجی' : 'فید مرجع + ثبت دستی'}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-600" />
            <span>پیش‌نویس در انتظار تایید مدیر</span>
          </div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            {formatToman(pendingDraftsCount)}{' '}
            <span className="text-xs font-normal text-slate-500">مورد فعال</span>
          </div>
          <div className="text-[11px] text-slate-500">
            تغییر قیمت هرگز بدون تایید انسانی منتشر نمی‌شود
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-red-600" />
            <span>ردیف‌های مسدود زیر کف سود</span>
          </div>
          <div
            className={`text-lg font-bold tabular-nums ${
              totalActiveViolations > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {formatToman(totalActiveViolations)}{' '}
            <span className="text-xs font-normal">
              {totalActiveViolations > 0 ? 'ردیف مسدودشده' : 'بدون خطا'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            قفل سخت کف سود:{' '}
            {pricing?.pricingRule?.enforceHardFloorLock !== false
              ? 'فعال (اجباری روی سرور)'
              : 'غیرفعال (هشدار)'}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-slate-700" />
            <span>دریافت‌های ربات تلگرام</span>
          </div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            {formatToman(pricing?.telegramIngestions.length ?? 0)}{' '}
            <span className="text-xs font-normal text-slate-500">لاگ ثبت‌شده</span>
          </div>
          <div className="text-[11px] text-slate-500">
            چت‌های مجاز:{' '}
            {(pricing?.pricingRule?.allowedTelegramChatIdsJson ?? []).length} شناسه
            تاییدشده
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap border-b border-slate-200 bg-slate-50 px-4 pt-2 gap-1">
        {(
          [
            {
              id: 'drafts',
              label: `پیش‌نویس تایید مدیر (${pendingDraftsCount})`,
              icon: ShieldAlert,
            },
            {
              id: 'rates',
              label: 'نرخ ارز و تاریخچه (USD/EUR/AED/CNY)',
              icon: Coins,
            },
            {
              id: 'ingest',
              label: 'ربات تلگرام و آپلود Excel/CSV',
              icon: Bot,
            },
            {
              id: 'rules',
              label: 'رندسازی هوشمند و قفل کف سود',
              icon: Sliders,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                isActive
                  ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CURRENCY RATES & HISTORY */}
      {activeTab === 'rates' && (
        <div className="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                تابلو نرخ ارزهای مبنا و بازمحاسبه خودکار کاتالوگ
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                با دریافت نرخ از API یا ثبت دستی، پیش‌نویس جدید ساخته می‌شود و پس از
                بررسی کف سود توسط مدیر منتشر می‌گردد.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void callJsonAction('SYNC_CURRENCY_API', {
                    action: 'SYNC_CURRENCY_API',
                  })
                }
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    busyAction === 'SYNC_CURRENCY_API' ? 'animate-spin' : ''
                  }`}
                />
                <span>دریافت نرخ لحظه‌ای از API</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void callJsonAction(
                    'GEN_ALL',
                    { action: 'GENERATE_CURRENCY_DRAFT', currencyCode: 'ALL' },
                    { switchToDraftIdFromResponse: true }
                  )
                }
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50"
              >
                <ArrowDownUp className="w-3.5 h-3.5" />
                <span>تولید پیش‌نویس بازمحاسبه کل کاتالوگ ارزی</span>
              </button>
            </div>
          </div>

          {/* 4 Currency Rate Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(pricing?.currencyRates || []).map((rate) => {
              const delta =
                rate.previousRateToman > 0
                  ? Number(
                      (
                        ((rate.rateToman - rate.previousRateToman) /
                          rate.previousRateToman) *
                        100
                      ).toFixed(2)
                    )
                  : 0;
              return (
                <div
                  key={rate.currencyCode}
                  className="border border-slate-200 rounded-lg p-4 bg-white flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                        {rate.currencyCode}
                      </span>
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          delta >= 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {delta > 0 ? `+${delta}٪` : `${delta}٪`}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-slate-700">
                      {rate.titleFa}
                    </div>
                    <div className="text-xl font-bold text-slate-900 tabular-nums">
                      {formatToman(rate.rateToman)}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        تومان
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      حاشیه اطمینان نوسان: {rate.safetyBufferPercent}٪ | منبع:{' '}
                      {rate.sourceMode === 'API_SYNC'
                        ? 'API'
                        : rate.sourceMode === 'ROLLBACK'
                        ? 'بازگشت'
                        : 'دستی'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      بروزرسانی: {formatJalaliDateTime(rate.updatedAt)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void callJsonAction(
                        `GEN_${rate.currencyCode}`,
                        {
                          action: 'GENERATE_CURRENCY_DRAFT',
                          currencyCode: rate.currencyCode,
                        },
                        { switchToDraftIdFromResponse: true }
                      )
                    }
                    disabled={busyAction !== null}
                    className="w-full py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-50"
                  >
                    ساخت پیش‌نویس کالاهای {rate.currencyCode}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Manual Rate Override Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void callJsonAction('SET_MANUAL_RATE', {
                action: 'SET_MANUAL_RATE',
                currencyCode: manualCurrency,
                rateToman: Number(manualRateToman),
                safetyBufferPercent: Number(manualBufferPct),
                noteFa: manualNoteFa,
              });
            }}
            className="border border-slate-200 rounded-lg p-4 bg-slate-50/70 space-y-3"
          >
            <h4 className="text-xs font-bold text-slate-900">
              ثبت دستی نرخ ارز و ضریب حاشیه اطمینان (Manual Override)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  ارز مبنا
                </label>
                <select
                  value={manualCurrency}
                  onChange={(e) => {
                    const code = e.target.value as SupportedCurrencyCode;
                    setManualCurrency(code);
                    const found = pricing?.currencyRates.find(
                      (r) => r.currencyCode === code
                    );
                    if (found) {
                      setManualRateToman(String(found.rateToman));
                      setManualBufferPct(String(found.safetyBufferPercent));
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="USD">دلار آمریکا (USD)</option>
                  <option value="EUR">یورو اروپا (EUR)</option>
                  <option value="AED">درهم امارات (AED)</option>
                  <option value="CNY">یوان چین (CNY)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  نرخ جدید (تومان)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={50}
                  value={manualRateToman}
                  onChange={(e) => setManualRateToman(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  حاشیه اطمینان نوسان (٪)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  value={manualBufferPct}
                  onChange={(e) => setManualBufferPct(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  توضیح ثبت در تاریخچه
                </label>
                <input
                  type="text"
                  value={manualNoteFa}
                  onChange={(e) => setManualNoteFa(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="w-full px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  ثبت نرخ جدید
                </button>
              </div>
            </div>
          </form>

          {/* Currency Rate History Table with Rollback */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <History className="w-4 h-4 text-slate-500" />
              <span>تاریخچه نوسانات نرخ ارز (با قابلیت بازگشت Rollback)</span>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">ارز</th>
                    <th className="px-3 py-2.5 font-semibold">نرخ قبلی</th>
                    <th className="px-3 py-2.5 font-semibold">نرخ جدید</th>
                    <th className="px-3 py-2.5 font-semibold">تغییر</th>
                    <th className="px-3 py-2.5 font-semibold">منبع</th>
                    <th className="px-3 py-2.5 font-semibold">زمان (شمسی)</th>
                    <th className="px-3 py-2.5 font-semibold">توضیح</th>
                    <th className="px-3 py-2.5 font-semibold">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(pricing?.currencyRateHistory || []).map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2 font-mono font-bold text-slate-900">
                        {h.currencyCode}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-slate-500">
                        {formatToman(h.previousRateToman)}
                      </td>
                      <td className="px-3 py-2 tabular-nums font-semibold text-slate-900">
                        {formatToman(h.newRateToman)}
                      </td>
                      <td
                        className={`px-3 py-2 tabular-nums font-semibold ${
                          h.deltaPercent >= 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {h.deltaPercent > 0
                          ? `+${h.deltaPercent}٪`
                          : `${h.deltaPercent}٪`}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {h.sourceMode === 'API_SYNC'
                          ? 'همگام‌سازی API'
                          : h.sourceMode === 'ROLLBACK'
                          ? 'بازگشت نرخ'
                          : 'ثبت دستی'}
                      </td>
                      <td className="px-3 py-2 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                        {formatJalaliDateTime(h.recordedAt)}
                      </td>
                      <td className="px-3 py-2 text-slate-600 max-w-xs truncate">
                        {h.noteFa}
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            void callJsonAction(`ROLLBACK_${h.id}`, {
                              action: 'ROLLBACK_RATE',
                              historyId: h.id,
                            })
                          }
                          disabled={busyAction !== null}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>بازگشت به قبلی</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TELEGRAM BOT WEBHOOK & EXCEL/CSV UPLOAD */}
      {activeTab === 'ingest' && (
        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Direct Excel/CSV Upload */}
            <form
              onSubmit={handleUploadSupplierSheet}
              className="border border-slate-200 rounded-lg p-5 space-y-4 bg-white"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                    <span>آپلود مستقیم فایل Excel (.xlsx) یا CSV تامین‌کننده</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    تطبیق خودکار ستون SKU با تنوع‌های کاتالوگ، خنثی‌سازی فرمول‌های مخرب
                    اکسل و ساخت آنی پیش‌نویس نیازمند تایید مدیر.
                  </p>
                </div>
                <a
                  href="/api/bff/pricing-engine/template"
                  download
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>دانلود نمونه CSV</span>
                </a>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  عنوان پیش‌نویس ورودی
                </label>
                <input
                  type="text"
                  value={uploadTitleFa}
                  onChange={(e) => setUploadTitleFa(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div className="border border-dashed border-slate-300 rounded-lg p-4 bg-slate-50 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  انتخاب فایل (.xlsx یا .csv — حداکثر ۱ مگابایت / ۵۰۰ ردیف)
                </label>
                <input
                  type="file"
                  accept=".csv,.xlsx,.txt"
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-slate-600 file:ml-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-white file:text-slate-700 hover:file:bg-slate-100"
                />
                {uploadFile && (
                  <div className="text-[11px] text-emerald-700 font-medium">
                    فایل آماده ارسال: {uploadFile.name} (
                    {(uploadFile.size / 1024).toFixed(1)} KB)
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {busyAction === 'UPLOAD_SHEET'
                    ? 'در حال تجزیه فایل و بررسی کف سود...'
                    : 'بارگذاری فایل و تولید پیش‌نویس مدیر'}
                </span>
              </button>
            </form>

            {/* Telegram Bot Webhook & Simulator */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void callJsonAction(
                  'SIMULATE_TG',
                  {
                    action: 'SIMULATE_TELEGRAM_INGESTION',
                    telegramChatId: tgChatId,
                    senderNameFa: tgSenderNameFa,
                    rawMessageText: tgMessageText,
                  },
                  { switchToDraftIdFromResponse: true }
                );
              }}
              className="border border-slate-200 rounded-lg p-5 space-y-4 bg-white"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Bot className="w-4 h-4 text-blue-600" />
                  <span>وب‌هوک ربات تلگرام (@{pricing?.pricingRule?.telegramBotUsername || 'FooladGhollehPricingBot'})</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  مسیر واقعی وب‌هوک:{' '}
                  <code className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded">
                    POST /api/webhooks/telegram-pricing
                  </code>{' '}
                  با بررسی هدر امنیتی و فهرست سفید Chat ID.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-slate-600">
                      شناسه چت تلگرام (Chat ID)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setTgChatId(tgChatId === '104920188' ? '999888777' : '104920188')
                      }
                      className="text-[10px] text-blue-700 underline"
                    >
                      {tgChatId === '104920188'
                        ? 'تست چت غیرمجاز (999888777)'
                        : 'بازگشت به چت مجاز (104920188)'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={tgChatId}
                    onChange={(e) => setTgChatId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    نام فرستنده / تامین‌کننده
                  </label>
                  <input
                    type="text"
                    value={tgSenderNameFa}
                    onChange={(e) => setTgSenderNameFa(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  متن لیست قیمت ارسالی در ربات (فرمت SKU = مبلغ تومان یا USD/EUR)
                </label>
                <textarea
                  rows={4}
                  value={tgMessageText}
                  onChange={(e) => setTgMessageText(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg leading-relaxed"
                  dir="ltr"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ارسال پیام آزمایشی به ربات و ساخت پیش‌نویس</span>
              </button>
            </form>
          </div>

          {/* Telegram Ingestion Logs Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-900">
              گزارش دریافت‌های ربات تلگرام و ممیزی دسترسی Chat ID
            </h4>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">کد دریافت</th>
                    <th className="px-3 py-2.5 font-semibold">Chat ID</th>
                    <th className="px-3 py-2.5 font-semibold">فرستنده</th>
                    <th className="px-3 py-2.5 font-semibold">نوع داده</th>
                    <th className="px-3 py-2.5 font-semibold">تطبیق SKU</th>
                    <th className="px-3 py-2.5 font-semibold">وضعیت</th>
                    <th className="px-3 py-2.5 font-semibold">پیش‌نویس</th>
                    <th className="px-3 py-2.5 font-semibold">خلاصه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(pricing?.telegramIngestions || []).map((ing) => (
                    <tr key={ing.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2 font-mono text-[11px] font-semibold text-slate-800">
                        {ing.ingestionCode}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                        {ing.telegramChatId}
                      </td>
                      <td className="px-3 py-2 text-slate-800">
                        {ing.senderNameFa}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {ing.fileName || ing.payloadKind}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        <span className="text-emerald-700 font-semibold">
                          {ing.matchedCount} منطبق
                        </span>
                        {ing.unmatchedCount > 0 && (
                          <span className="text-amber-700 mr-1.5">
                            / {ing.unmatchedCount} نامنطبق
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {ing.status === 'DRAFT_CREATED' ? (
                          <span className="text-emerald-700 font-semibold">
                            پیش‌نویس ایجاد شد
                          </span>
                        ) : ing.status === 'REJECTED_UNAUTHORIZED' ? (
                          <span className="text-red-700 font-semibold">
                            مسدود (چت غیرمجاز)
                          </span>
                        ) : (
                          <span className="text-amber-700 font-semibold">
                            خطای ساختار
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">
                        {ing.draftCode || '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-600 max-w-xs truncate">
                        {ing.summaryFa}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: HUMAN-IN-THE-LOOP MANAGER APPROVAL & HARD FLOOR-MARGIN LOCK */}
      {activeTab === 'drafts' && (
        <div className="p-6 space-y-5">
          {/* Draft Selector Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">
                انتخاب پیش‌نویس:
              </span>
              {(pricing?.priceUpdateDrafts || []).map((d) => {
                const isSelected = activeDraft?.id === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDraftId(d.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-mono">{d.draftCode}</span>
                    <span className="mx-1.5 opacity-60">|</span>
                    <span>
                      {d.status === 'PENDING_APPROVAL'
                        ? 'در انتظار تایید'
                        : d.status === 'APPROVED_PUBLISHED'
                        ? 'منتشرشده'
                        : 'رد شده'}
                    </span>
                    {d.status === 'PENDING_APPROVAL' && d.floorViolationCount > 0 && (
                      <span className="mr-1.5 text-red-300">
                        ({d.floorViolationCount} زیر کف سود)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'ALL', label: 'همه ردیف‌ها' },
                  { id: 'VIOLATIONS', label: 'فقط خطای کف سود' },
                  { id: 'WARNINGS', label: 'هشدار جهش قیمت' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDraftFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded border text-[11px] font-semibold ${
                    draftFilter === f.id
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {activeDraft ? (
            <>
              {/* Active Draft Metadata Summary */}
              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-900">
                      {activeDraft.draftCode}
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="font-semibold text-slate-800">
                      {activeDraft.titleFa}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {activeDraft.sourceDetailFa} — رندسازی:{' '}
                    {activeDraft.roundingStrategySnapshot} (گام{' '}
                    {formatToman(activeDraft.roundingStepSnapshot)} تومان)
                  </p>
                  {activeDraft.unmatchedSkusJson.length > 0 && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1 inline-block mt-1">
                      کدهای SKU یافت‌نشده در کاتالوگ (نادیده گرفته شدند):{' '}
                      <span className="font-mono font-semibold">
                        {activeDraft.unmatchedSkusJson.join(' , ')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
                  <div className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
                    وضعیت:{' '}
                    <span
                      className={`font-bold ${
                        activeDraft.status === 'APPROVED_PUBLISHED'
                          ? 'text-emerald-700'
                          : activeDraft.status === 'REJECTED'
                          ? 'text-slate-600'
                          : 'text-blue-700'
                      }`}
                    >
                      {activeDraft.status === 'APPROVED_PUBLISHED'
                        ? 'تایید و منتشرشده'
                        : activeDraft.status === 'REJECTED'
                        ? 'رد شده'
                        : 'در انتظار تایید مدیر'}
                    </span>
                  </div>
                  <div className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg tabular-nums">
                    انتخاب‌شده برای انتشار:{' '}
                    <span className="font-bold text-slate-900">
                      {selectedPublishCount} از {activeDraft.items.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Approval Diff Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">انتشار</th>
                      <th className="px-3 py-2.5 font-semibold">کد تنوع (SKU) و کالا</th>
                      <th className="px-3 py-2.5 font-semibold">قیمت فعلی</th>
                      <th className="px-3 py-2.5 font-semibold">قیمت پیشنهادی جدید (قابل ویرایش)</th>
                      <th className="px-3 py-2.5 font-semibold">تغییر٪</th>
                      <th className="px-3 py-2.5 font-semibold">مبنای تمام‌شده</th>
                      <th className="px-3 py-2.5 font-semibold">سود / کف سود</th>
                      <th className="px-3 py-2.5 font-semibold">وضعیت قفل کف سود</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredDraftItems.map((item) => {
                      const isEditable =
                        activeDraft.status === 'PENDING_APPROVAL';
                      const inputVal =
                        editedPrices[item.id] ?? String(item.proposedPriceToman);

                      return (
                        <tr
                          key={item.id}
                          className={
                            item.isFloorViolation
                              ? 'bg-red-50/50'
                              : item.isJumpWarning
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50/60'
                          }
                        >
                          <td className="px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={item.isSelectedForPublish}
                              disabled={!isEditable || busyAction !== null}
                              onChange={(e) =>
                                void callJsonAction(`TOGGLE_${item.id}`, {
                                  action: 'UPDATE_DRAFT_ITEM',
                                  draftItemId: item.id,
                                  isSelectedForPublish: e.target.checked,
                                })
                              }
                              aria-label={`انتخاب ${item.sku} برای انتشار`}
                              className="w-4 h-4 accent-blue-600 cursor-pointer"
                            />
                          </td>

                          <td className="px-3 py-3 max-w-[230px]">
                            <div className="font-mono text-[11px] font-bold text-slate-900">
                              {item.sku}
                            </div>
                            <div className="text-xs font-medium text-slate-800 truncate">
                              {item.productTitleFa}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {item.variantLabelFa}
                            </div>
                          </td>

                          <td className="px-3 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                            {formatToman(item.oldPriceToman)}
                          </td>

                          <td className="px-3 py-3 whitespace-nowrap">
                            {isEditable ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  step={10000}
                                  min={10000}
                                  value={inputVal}
                                  onChange={(e) =>
                                    setEditedPrices((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  className="w-28 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveItemPrice(item)}
                                  disabled={busyAction !== null}
                                  className="px-2 py-1 text-[11px] font-semibold text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-100"
                                >
                                  ثبت
                                </button>
                              </div>
                            ) : (
                              <span className="font-bold text-slate-900 tabular-nums">
                                {formatToman(item.proposedPriceToman)}
                              </span>
                            )}
                            <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                              خام: {formatToman(item.rawComputedPriceToman)} | همکاری B2B:{' '}
                              {formatToman(item.proposedB2bPriceToman)}
                            </div>
                          </td>

                          <td
                            className={`px-3 py-3 tabular-nums font-semibold whitespace-nowrap ${
                              item.priceChangePercent >= 0
                                ? 'text-slate-800'
                                : 'text-red-700'
                            }`}
                          >
                            {item.priceChangePercent > 0
                              ? `+${item.priceChangePercent}٪`
                              : `${item.priceChangePercent}٪`}
                          </td>

                          <td className="px-3 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                            <div>{formatToman(item.costBasisToman)}</div>
                            <div className="text-[10px] text-slate-400">
                              حداقل مجاز: {formatToman(item.minAllowedPriceToman)}
                            </div>
                          </td>

                          <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                            <div
                              className={`font-bold ${
                                item.isFloorViolation
                                  ? 'text-red-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {item.computedMarginPercent}٪
                            </div>
                            <div className="text-[10px] text-slate-500">
                              کف مجاز: {item.floorMarginPercent}٪
                            </div>
                          </td>

                          <td className="px-3 py-3 min-w-[200px]">
                            {item.isFloorViolation ? (
                              <div className="space-y-1.5">
                                <div className="inline-flex items-center gap-1 text-red-700 font-bold text-[11px]">
                                  <Lock className="w-3.5 h-3.5 shrink-0" />
                                  <span>مسدود: زیر کف سود مجاز</span>
                                </div>
                                {isEditable && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => handleFixItemToFloor(item)}
                                      disabled={busyAction !== null}
                                      className="px-2 py-1 text-[11px] font-semibold text-red-800 bg-white border border-red-300 rounded hover:bg-red-50"
                                    >
                                      اصلاح خودکار به حداقل مجاز (
                                      {formatToman(
                                        applySmartRounding(
                                          item.minAllowedPriceToman,
                                          pricing?.pricingRule
                                            ?.roundingStepToman ?? 50000,
                                          pricing?.pricingRule
                                            ?.roundingStrategy ?? 'CEIL_STEP'
                                        )
                                      )}
                                      )
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : item.isJumpWarning ? (
                              <div className="inline-flex items-center gap-1 text-amber-800 font-semibold text-[11px]">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>هشدار جهش قیمتی (نیاز به بررسی)</span>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-[11px]">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>مجاز برای انتشار</span>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Approval / Reject Action Footer */}
              {activeDraft.status === 'PENDING_APPROVAL' ? (
                <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-3">
                  {selectedViolationCount > 0 &&
                    pricing?.pricingRule?.enforceHardFloorLock !== false && (
                      <div className="flex items-start gap-2 text-xs text-red-900 bg-red-50 border border-red-200 rounded-lg p-3">
                        <Lock className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <strong>قفل سخت کف سود فعال است:</strong> هم‌اکنون{' '}
                          {selectedViolationCount} ردیف انتخاب‌شده دارای سود کمتر از
                          کف مجاز هستند. در صورت کلیک روی انتشار، سرور تراکنش را به
                          صورت قطعی مسدود می‌کند. ابتدا دکمه «اصلاح خودکار به حداقل
                          مجاز» را بزنید یا تیک انتشار آن ردیف را بردارید.
                        </div>
                      </div>
                    )}

                  <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                    <input
                      type="text"
                      placeholder="یادداشت مدیر قیمت‌گذاری جهت ثبت در Audit Log (اختیاری)..."
                      value={reviewNoteFa}
                      onChange={(e) => setReviewNoteFa(e.target.value)}
                      className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void callJsonAction('REJECT_DRAFT', {
                            action: 'REVIEW_DRAFT',
                            draftId: activeDraft.id,
                            decision: 'REJECT',
                            reviewNoteFa,
                          })
                        }
                        disabled={busyAction !== null}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>رد پیش‌نویس</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void callJsonAction(
                            'APPROVE_DRAFT',
                            {
                              action: 'REVIEW_DRAFT',
                              draftId: activeDraft.id,
                              decision: 'APPROVE',
                              reviewNoteFa,
                            },
                            { refreshCatalog: true }
                          )
                        }
                        disabled={busyAction !== null}
                        className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          تایید نهایی و انتشار ({selectedPublishCount} کالا در فروشگاه و
                          ترب)
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    تعیین تکلیف توسط:{' '}
                    <strong className="font-mono">
                      {activeDraft.reviewedByUid || '—'}
                    </strong>{' '}
                    | یادداشت: {activeDraft.reviewNoteFa || '—'}
                  </span>
                  {activeDraft.publishedAt && (
                    <span className="font-mono text-[11px] text-slate-500">
                      زمان انتشار: {formatJalaliDateTime(activeDraft.publishedAt)}
                    </span>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-10 text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              هنوز پیش‌نویس قیمتی ثبت نشده است. از تب نرخ ارز یا ربات تلگرام یک پیش‌نویس
              تولید کنید.
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SMART ROUNDING & HARD FLOOR-MARGIN RULES */}
      {activeTab === 'rules' && (
        <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void callJsonAction('UPDATE_RULES', {
                action: 'UPDATE_RULES',
                roundingStepToman: ruleStep,
                roundingStrategy: ruleStrategy,
                enforceHardFloorLock: ruleHardFloor,
                costBasisMode: ruleCostMode,
                maxPriceJumpWarnPercent: Number(ruleJumpPct),
                b2bDiscountPercent: Number(ruleB2bPct),
                allowedTelegramChatIdsText: ruleChatIdsText,
                telegramBotUsername: ruleBotUser,
              });
            }}
            className="lg:col-span-2 border border-slate-200 rounded-lg p-5 space-y-4 bg-white"
          >
            <h3 className="text-sm font-bold text-slate-900">
              پیکربندی قوانین موتور رندسازی هوشمند، قفل سخت کف سود و ربات تلگرام
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  گام رندسازی هوشمند (تومان)
                </label>
                <select
                  value={ruleStep}
                  onChange={(e) => setRuleStep(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg tabular-nums"
                >
                  {ALLOWED_ROUNDING_STEPS.map((st) => (
                    <option key={st} value={st}>
                      هر {formatToman(st)} تومان
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  استراتژی رندسازی قیمت
                </label>
                <select
                  value={ruleStrategy}
                  onChange={(e) =>
                    setRuleStrategy(e.target.value as RoundingStrategy)
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {(Object.keys(ROUNDING_STRATEGY_LABELS) as RoundingStrategy[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {ROUNDING_STRATEGY_LABELS[k]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  مبنای محاسبه بهای تمام‌شده برای کنترل کف سود
                </label>
                <select
                  value={ruleCostMode}
                  onChange={(e) =>
                    setRuleCostMode(e.target.value as CostBasisMode)
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {(Object.keys(COST_BASIS_LABELS) as CostBasisMode[]).map((k) => (
                    <option key={k} value={k}>
                      {COST_BASIS_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  آستانه هشدار جهش قیمتی (٪)
                </label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={ruleJumpPct}
                  onChange={(e) => setRuleJumpPct(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  درصد تخفیف خودکار قیمت همکاری (B2B ٪)
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={ruleB2bPct}
                  onChange={(e) => setRuleB2bPct(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  فهرست سفید شناسه‌های چت مجاز ربات تلگرام (جداشده با ویرگول)
                </label>
                <input
                  type="text"
                  value={ruleChatIdsText}
                  onChange={(e) => setRuleChatIdsText(e.target.value)}
                  dir="ltr"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  نام کاربری ربات تلگرام قیمت‌گذاری
                </label>
                <input
                  type="text"
                  value={ruleBotUser}
                  onChange={(e) => setRuleBotUser(e.target.value)}
                  dir="ltr"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-lg bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={ruleHardFloor}
                onChange={(e) => setRuleHardFloor(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-red-600"
              />
              <div className="text-xs space-y-0.5">
                <div className="font-bold text-slate-900">
                  فعال‌سازی قفل سخت کف سود (Hard Floor-Margin Lock در تراکنش سرور)
                </div>
                <div className="text-slate-600">
                  در صورت فعال بودن، سرور انتشار هرگونه ردیف با سود کمتر از کف سود تعریف‌شده
                  روی محصول را به صورت قطعی مسدود می‌کند.
                </div>
              </div>
            </label>

            <button
              type="submit"
              disabled={busyAction !== null}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              ذخیره قوانین موتور قیمت‌گذاری در دیتابیس
            </button>
          </form>

          {/* Live Rounding & Floor-Margin Simulator */}
          <div className="border border-slate-200 rounded-lg p-5 bg-slate-50/70 space-y-4">
            <h4 className="text-xs font-bold text-slate-900">
              شبیه‌ساز زنده رندسازی و کنترل کف سود
            </h4>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  قیمت خام محاسبه‌شده (تومان)
                </label>
                <input
                  type="number"
                  value={previewRawPrice}
                  onChange={(e) => setPreviewRawPrice(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  بهای تمام‌شده مبنا (تومان)
                </label>
                <input
                  type="number"
                  value={previewCostBasis}
                  onChange={(e) => setPreviewCostBasis(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  کف سود مجاز محصول (٪)
                </label>
                <input
                  type="number"
                  value={previewFloorPct}
                  onChange={(e) => setPreviewFloorPct(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">قیمت رندشده نهایی:</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatToman(livePreviewCalc.rounded)} تومان
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">حداقل قیمت مجاز (کف سود):</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {formatToman(livePreviewCalc.evaluated.minAllowedPriceToman)}{' '}
                  تومان
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">حاشیه سود واقعی:</span>
                <span
                  className={`font-bold tabular-nums ${
                    livePreviewCalc.evaluated.isFloorViolation
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {livePreviewCalc.evaluated.computedMarginPercent}٪
                </span>
              </div>
              <div
                className={`p-2.5 rounded border text-[11px] leading-relaxed ${
                  livePreviewCalc.evaluated.isFloorViolation
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                {livePreviewCalc.evaluated.validationNoteFa}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
