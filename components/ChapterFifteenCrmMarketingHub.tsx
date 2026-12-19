'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BellRing,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  Layers,
  LayoutTemplate,
  MessageSquareText,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import {
  computeLoyaltyCouponConversion,
  recommendComplementaryProducts,
  RFM_SEGMENT_META,
  TRIGGER_TYPE_LABELS_FA,
  type AutomationTriggerType,
  type CampaignFormFieldSpec,
  type ChapterFifteenSnapshot,
  type CrmCustomerLazyDetail,
  type RfmSegmentCode,
} from '../lib/crm/rfm-crm-engine.ts';

interface ChapterFifteenHubProps {
  initialData: ChapterFifteenSnapshot | null;
}

type ChapterFifteenTabKey =
  | 'RFM_LOYALTY'
  | 'SMS_AUTOMATION'
  | 'WAITLIST_COMPLEMENTS'
  | 'MINI_CRM_CAMPAIGNS';

type MiniCrmInnerTab = 'OVERVIEW' | 'LOYALTY' | 'NOTES' | 'HISTORY';

const STAFF_OPERATORS = [
  { uid: 'STAFF-SUPER-01', labelFa: 'مدیرکل (SUPER_ADMIN) — دسترسی کامل' },
  {
    uid: 'STAFF-SEO-01',
    labelFa: 'کارشناس سئو و بازاریابی (SEO_MARKETING) — RFM و کمپین',
  },
  {
    uid: 'STAFF-SUPPORT-01',
    labelFa: 'کارشناس پشتیبانی (SUPPORT_RMA) — یادداشت CRM و صف انتظار',
  },
  {
    uid: 'STAFF-WH-TOOLS-01',
    labelFa: 'مدیر انبار (WAREHOUSE_MANAGER) — شارژ انبار / تست ۴۰۳ کمپین',
  },
];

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

export default function ChapterFifteenCrmMarketingHub({
  initialData,
}: ChapterFifteenHubProps) {
  const [data, setData] = useState<ChapterFifteenSnapshot | null>(initialData);
  const [activeTab, setActiveTab] =
    useState<ChapterFifteenTabKey>('RFM_LOYALTY');
  const [actorUid, setActorUid] = useState<string>('STAFF-SEO-01');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Tab 1: RFM & Loyalty
  const [segmentFilter, setSegmentFilter] = useState<'ALL' | RfmSegmentCode>(
    'ALL'
  );
  const [customerSearch, setCustomerSearch] = useState('');
  const [redeemCustomerCode, setRedeemCustomerCode] = useState(
    initialData?.customers[0]?.customerCode || 'CRM-1404-101'
  );
  const [pointsToRedeem, setPointsToRedeem] = useState<number>(200);

  // Tab 2: SMS Automation
  const [triggerType, setTriggerType] =
    useState<AutomationTriggerType>('ABANDONED_CART_2H');
  const [cycleTag, setCycleTag] = useState('1404-09-W3');

  // Tab 3: Back-in-Stock & Complements
  const [waitlistVariantId, setWaitlistVariantId] = useState<number>(5);
  const [waitlistName, setWaitlistName] = useState('');
  const [waitlistMobile, setWaitlistMobile] = useState('');
  const [restockVariantId, setRestockVariantId] = useState<number>(5);
  const [restockAddedQty, setRestockAddedQty] = useState<number>(10);

  const [previewSourceVariantId, setPreviewSourceVariantId] =
    useState<number>(1);
  const [compSourceVariantId, setCompSourceVariantId] = useState<number>(2);
  const [compTargetVariantId, setCompTargetVariantId] = useState<number>(5);
  const [compReasonFa, setCompReasonFa] = useState('');
  const [compDiscountPct, setCompDiscountPct] = useState<number>(7);
  const [compCoRatePct, setCompCoRatePct] = useState<number>(48);

  // Tab 4: Mini-CRM (Lazy-Loaded) & Campaign Builder
  const [selectedCustomerCode, setSelectedCustomerCode] = useState<
    string | null
  >(null);
  const [lazyProfile, setLazyProfile] = useState<CrmCustomerLazyDetail | null>(
    null
  );
  const [loadingLazyProfile, setLoadingLazyProfile] = useState(false);
  const [miniCrmTab, setMiniCrmTab] = useState<MiniCrmInnerTab>('OVERVIEW');
  const [noteCategoryFa, setNoteCategoryFa] = useState('پیگیری فروش');
  const [noteTextFa, setNoteTextFa] = useState('');

  const [campSlug, setCampSlug] = useState('');
  const [campTitleFa, setCampTitleFa] = useState('');
  const [campSubtitleFa, setCampSubtitleFa] = useState('');
  const [campCtaFa, setCampCtaFa] = useState('ثبت درخواست و دریافت کد تخفیف');
  const [campDiscountCode, setCampDiscountCode] = useState('');
  const [campBenefitsText, setCampBenefitsText] = useState(
    'ارسال فوری از انبار مرکزی\n۲۰۰ امتیاز باشگاه مشتریان\nپشتیبانی فنی تخصصی'
  );
  const [campExtraFieldLabel, setCampExtraFieldLabel] =
    useState('شهر یا نام کارگاه');

  async function refreshSnapshot() {
    setBusyAction('REFRESH');
    try {
      const res = await fetch('/api/bff/crm-marketing', { cache: 'no-store' });
      const json = (await res.json()) as {
        ok: boolean;
        data?: ChapterFifteenSnapshot;
        error?: string;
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
      const res = await fetch('/api/bff/crm-marketing', {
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
        data?: ChapterFifteenSnapshot;
        customerDetail?: CrmCustomerLazyDetail;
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
      if (json.customerDetail) {
        setLazyProfile(json.customerDetail);
      }
      setFeedback({
        type: 'success',
        text: json.message || 'عملیات با موفقیت انجام شد.',
      });
      return json;
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطای ارتباطی با سرویس BFF فصل ۱۵.',
      });
      return null;
    } finally {
      setBusyAction(null);
    }
  }

  async function loadCustomerLazyDetail(customerCode: string) {
    setSelectedCustomerCode(customerCode);
    setActiveTab('MINI_CRM_CAMPAIGNS');
    setLoadingLazyProfile(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/bff/crm-marketing?customerCode=${encodeURIComponent(customerCode)}`,
        { cache: 'no-store' }
      );
      const json = (await res.json()) as {
        ok: boolean;
        customerDetail?: CrmCustomerLazyDetail;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.customerDetail) {
        setFeedback({
          type: 'error',
          text: json.error || 'خطا در بارگذاری تنبل پروفایل مشتری.',
        });
        return;
      }
      setLazyProfile(json.customerDetail);
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطای ارتباطی هنگام دریافت پروفایل مشتری.',
      });
    } finally {
      setLoadingLazyProfile(false);
    }
  }

  async function handleDownloadExcel(
    reportType: 'RFM_CUSTOMERS' | 'AUTOMATION_WAITLIST'
  ) {
    const res = await postBffAction('DOWNLOAD_CH15_EXCEL', { reportType });
    if (res && typeof res.xml === 'string' && typeof res.fileName === 'string') {
      triggerExcelDownload(res.fileName, res.xml);
    }
  }

  const filteredCustomers = useMemo(() => {
    if (!data) return [];
    return data.customers.filter((c) => {
      if (segmentFilter !== 'ALL' && c.rfmSegment !== segmentFilter) {
        return false;
      }
      if (customerSearch.trim()) {
        const q = customerSearch.trim().toLowerCase();
        return (
          c.fullNameFa.toLowerCase().includes(q) ||
          c.customerCode.toLowerCase().includes(q) ||
          c.mobilePhone.includes(q) ||
          c.cityFa.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, segmentFilter, customerSearch]);

  const selectedRedeemCustomer = useMemo(() => {
    if (!data) return null;
    return (
      data.customers.find((c) => c.customerCode === redeemCustomerCode) ||
      data.customers[0] ||
      null
    );
  }, [data, redeemCustomerCode]);

  const redeemPreview = useMemo(() => {
    return computeLoyaltyCouponConversion({
      availablePoints: selectedRedeemCustomer?.loyaltyPoints || 0,
      pointsToRedeem,
    });
  }, [selectedRedeemCustomer, pointsToRedeem]);

  const recommendedComplements = useMemo(() => {
    if (!data) return [];
    return recommendComplementaryProducts(
      previewSourceVariantId,
      data.complementRules
    );
  }, [data, previewSourceVariantId]);

  if (!data) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
        داده‌های فصل ۱۵ در حال بارگذاری است...
      </section>
    );
  }

  const waitingAlertsCount = data.waitlistAlerts.filter(
    (w) => w.status === 'WAITING'
  ).length;
  const abandonedEligibleCount = data.customers.filter(
    (c) =>
      typeof c.abandonedCartHoursAgo === 'number' &&
      c.abandonedCartHoursAgo >= 2
  ).length;
  const atRiskTotal =
    (data.segmentCounts.AT_RISK || 0) + (data.segmentCounts.HIBERNATING || 0);

  return (
    <section
      dir="rtl"
      className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-700">
            <Sparkles className="w-4 h-4" />
            <span>فصل ۱۵ — تحلیل RFM، اتوماسیون پیامکی و Mini-CRM</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            باشگاه مشتریان، سگمنت‌بندی RFM، «موجود شد خبرم کن» و صفحه‌ساز کمپین
          </h2>
          <p className="text-xs text-slate-600">
            محاسبه خودکار امتیازهای R/F/M، تبدیل امتیاز به کد تخفیف، پیامک سبد رهاشده ۲ ساعته و تولد، توصیه‌گر مکمل و لندینگ‌ساز متصل به CRM
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={actorUid}
            onChange={(e) => setActorUid(e.target.value)}
            aria-label="اپراتور تست RBAC فصل ۱۵"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {STAFF_OPERATORS.map((op) => (
              <option key={op.uid} value={op.uid}>
                {op.labelFa}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => handleDownloadExcel('RFM_CUSTOMERS')}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>اکسل RFM</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadExcel('AUTOMATION_WAITLIST')}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
            <span>اکسل پیامک و خبرم کن</span>
          </button>

          <button
            type="button"
            onClick={refreshSnapshot}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${busyAction === 'REFRESH' ? 'animate-spin' : ''}`}
            />
            <span>بروزرسانی</span>
          </button>
        </div>
      </div>

      {/* KPI Strip (4 compact cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs text-slate-500">مشتریان سگمنت‌بندی‌شده (RFM)</div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {data.customers.length}
            </span>
            <span className="text-xs font-medium text-emerald-700 tabular-nums">
              {(data.segmentCounts.CHAMPIONS || 0) +
                (data.segmentCounts.LOYAL || 0)}{' '}
              قهرمان و وفادار
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs text-slate-500">
            سبد رهاشده (۲+ ساعت) و معرض ریزش
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {abandonedEligibleCount + atRiskTotal}
            </span>
            <span className="text-xs font-medium text-amber-700 tabular-nums">
              {abandonedEligibleCount} سبد آماده پیامک
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs text-slate-500">صف «موجود شد خبرم کن»</div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {waitingAlertsCount}
            </span>
            <span className="text-xs font-medium text-blue-700 tabular-nums">
              {data.complementRules.length} قانون کالاهای مکمل
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs text-slate-500">کمپین‌ها و سرنخ‌های CRM</div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {data.campaigns.length}
            </span>
            <span className="text-xs font-medium text-slate-700 tabular-nums">
              {data.recentSubmissions.length} سرنخ ثبت‌شده
            </span>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 4 Main Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('RFM_LOYALTY')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'RFM_LOYALTY'
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>۱. تحلیل RFM و باشگاه مشتریان</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('SMS_AUTOMATION')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'SMS_AUTOMATION'
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <MessageSquareText className="w-4 h-4" />
          <span>۲. اتوماسیون پیامک (سبد ۲ ساعته، تولد، ریزش)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('WAITLIST_COMPLEMENTS')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'WAITLIST_COMPLEMENTS'
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <BellRing className="w-4 h-4" />
          <span>۳. «موجود شد خبرم کن» و توصیه‌گر مکمل</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('MINI_CRM_CAMPAIGNS')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'MINI_CRM_CAMPAIGNS'
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <LayoutTemplate className="w-4 h-4" />
          <span>۴. Mini-CRM تنبل و صفحه‌ساز کمپین</span>
        </button>
      </div>

      {/* TAB 1: RFM & LOYALTY */}
      {activeTab === 'RFM_LOYALTY' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    'ALL',
                    'CHAMPIONS',
                    'LOYAL',
                    'POTENTIAL',
                    'AT_RISK',
                    'HIBERNATING',
                  ] as const
                ).map((seg) => (
                  <button
                    key={seg}
                    type="button"
                    onClick={() => setSegmentFilter(seg)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      segmentFilter === seg
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {seg === 'ALL'
                      ? `همه (${data.customers.length})`
                      : `${RFM_SEGMENT_META[seg].titleFa} (${data.segmentCounts[seg] || 0})`}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => postBffAction('RECALCULATE_RFM', {})}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-blue-600 disabled:bg-slate-300 text-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>بازمحاسبه خودکار RFM</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="جستجو بر اساس نام مشتری، کد CRM، شماره موبایل یا شهر..."
                className="w-full rounded-lg border border-slate-300 pr-9 pl-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">مشتری و کد</th>
                    <th className="py-2.5 px-3 font-semibold">امتیاز R-F-M</th>
                    <th className="py-2.5 px-3 font-semibold">سگمنت RFM</th>
                    <th className="py-2.5 px-3 font-semibold">خرید و سفارش</th>
                    <th className="py-2.5 px-3 font-semibold">امتیاز باشگاه</th>
                    <th className="py-2.5 px-3 font-semibold">Mini-CRM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.map((cust) => (
                    <tr key={cust.customerCode} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {cust.fullNameFa}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {cust.customerCode} • {cust.mobilePhone} •{' '}
                          {cust.cityFa}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800 tabular-nums">
                        {cust.rScore}-{cust.fScore}-{cust.mScore}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">
                          {RFM_SEGMENT_META[cust.rfmSegment].titleFa}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          آخرین خرید: {cust.lastOrderDaysAgo} روز پیش
                        </div>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        <div className="font-semibold text-slate-900">
                          {formatToman(cust.totalSpendToman)} تومان
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {cust.totalOrdersCount} سفارش ثبت‌شده
                        </div>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        <div className="font-bold text-blue-700">
                          {cust.loyaltyPoints.toLocaleString('fa-IR')} امتیاز
                        </div>
                        <div className="text-[11px] text-slate-500">
                          سطح {cust.loyaltyTierFa}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() =>
                            loadCustomerLazyDetail(cust.customerCode)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>پروفایل CRM</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Loyalty Redemption Panel */}
          <div className="xl:col-span-4 border border-slate-200 rounded-xl bg-slate-50/70 p-5 space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
              <Gift className="w-4 h-4 text-blue-600" />
              <span>تبدیل امتیاز باشگاه مشتریان به کد تخفیف</span>
            </div>
            <p className="text-xs text-slate-600">
              هر ۱ امتیاز باشگاه معادل ۱,۰۰۰ تومان اعتبار کوپن اختصاصی در جدول کدهای تخفیف فروشگاه است.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  انتخاب مشتری
                </label>
                <select
                  value={redeemCustomerCode}
                  onChange={(e) => setRedeemCustomerCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {data.customers.map((c) => (
                    <option key={c.customerCode} value={c.customerCode}>
                      {c.fullNameFa} ({c.loyaltyPoints} امتیاز)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  تعداد امتیاز جهت تبدیل (حداقل ۱۰۰، مضرب ۵۰)
                </label>
                <input
                  type="number"
                  min={100}
                  step={50}
                  value={pointsToRedeem}
                  onChange={(e) =>
                    setPointsToRedeem(Math.max(0, Number(e.target.value)))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 font-mono tabular-nums"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">موجودی فعلی مشتری:</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {(
                      selectedRedeemCustomer?.loyaltyPoints || 0
                    ).toLocaleString('fa-IR')}{' '}
                    امتیاز
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ارزش کد تخفیف صادره:</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {formatToman(redeemPreview.couponValueToman)} تومان
                  </span>
                </div>
                {!redeemPreview.valid && redeemPreview.reasonFa && (
                  <div className="text-[11px] text-rose-700 pt-1">
                    {redeemPreview.reasonFa}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={busyAction !== null || !redeemPreview.valid}
                onClick={() =>
                  postBffAction('REDEEM_LOYALTY_POINTS', {
                    redeem: {
                      customerCode: redeemCustomerCode,
                      pointsToRedeem,
                    },
                  })
                }
                className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-semibold"
              >
                صدور فوری کد تخفیف و کسر امتیاز
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SMS AUTOMATION */}
      {activeTab === 'SMS_AUTOMATION' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-4 border border-slate-200 rounded-xl bg-slate-50/70 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                اجرای اتوماسیون پیامکی ضدتکرار
              </h3>
              <span className="text-[11px] font-medium text-slate-600">
                {data.smsLiveConfigured
                  ? 'درگاه واقعی فعال'
                  : 'حالت شبیه‌ساز تاییدشده'}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  نوع محرک اتوماسیون
                </label>
                <select
                  value={triggerType}
                  onChange={(e) =>
                    setTriggerType(e.target.value as AutomationTriggerType)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="ABANDONED_CART_2H">
                    سبد خرید رهاشده (۲+ ساعت پس از انقضا — ۵٪ تخفیف)
                  </option>
                  <option value="BIRTHDAY_GREETING">
                    تبریک تولد مشتریان امروز (۱۰٪ تخفیف هدیه)
                  </option>
                  <option value="RFM_CHURN_WINBACK">
                    بازگشت مشتریان در معرض ریزش و خفته RFM (۱۵٪ تخفیف)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  شناسه چرخه ارسال (کلید Idempotency)
                </label>
                <input
                  type="text"
                  value={cycleTag}
                  onChange={(e) => setCycleTag(e.target.value)}
                  dir="ltr"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-left text-slate-900"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3 text-[11px] text-slate-600 leading-relaxed">
                اجرای مجدد با شناسه چرخه یکسان، پیامک تکراری به مشتری ارسال نمی‌کند و صرفاً پیامک‌های جدید واجد شرایط را پردازش خواهد کرد.
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  postBffAction('RUN_MARKETING_AUTOMATION', {
                    automation: { triggerType, cycleTag },
                  })
                }
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-blue-600 disabled:bg-slate-300 text-white text-xs font-semibold"
              >
                اجرای کمپین پیامکی و صدور کد تخفیف
              </button>
            </div>
          </div>

          <div className="xl:col-span-8 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                تاریخچه ارسال پیامک‌های خودکار و کدهای تخفیف صادره
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {data.automationLogs.length} رکورد
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">کد و محرک</th>
                    <th className="py-2.5 px-3 font-semibold">مشتری / موبایل</th>
                    <th className="py-2.5 px-3 font-semibold">کد تخفیف</th>
                    <th className="py-2.5 px-3 font-semibold">متن پیامک</th>
                    <th className="py-2.5 px-3 font-semibold">وضعیت / زمان</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.automationLogs.map((log) => (
                    <tr key={log.logCode} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-semibold text-slate-900">
                          {log.logCode}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {TRIGGER_TYPE_LABELS_FA[log.triggerType]}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        <div className="text-slate-900 font-semibold">
                          {log.customerCode}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {log.mobilePhone}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">
                        {log.discountCode || '—'}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs text-[11px] text-slate-700 leading-relaxed">
                        {log.messageFa}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-blue-700">
                          {log.deliveryStatus === 'SENT_LIVE'
                            ? 'ارسال واقعی'
                            : 'شبیه‌سازی تاییدشده'}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {formatJalaliDateTime(log.createdAt)}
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

      {/* TAB 3: BACK-IN-STOCK WAITLIST & COMPLEMENT RECOMMENDER */}
      {activeTab === 'WAITLIST_COMPLEMENTS' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Back-in-Stock Waitlist + Restock & Notify */}
          <div className="xl:col-span-6 space-y-4">
            <div className="border border-slate-200 rounded-xl bg-slate-50/70 p-4 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                مدیریت صف انتظار «موجود شد خبرم کن» و شارژ انبار
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Register Waitlist */}
                <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800">
                    ثبت درخواست جدید در صف انتظار
                  </div>
                  <select
                    value={waitlistVariantId}
                    onChange={(e) =>
                      setWaitlistVariantId(Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {data.variantCatalog.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.sku} — موجودی: {v.sellableQty}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={waitlistName}
                    onChange={(e) => setWaitlistName(e.target.value)}
                    placeholder="نام متقاضی (مثلاً علی احمدی)"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={waitlistMobile}
                    onChange={(e) => setWaitlistMobile(e.target.value)}
                    placeholder="09120001122"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-left"
                  />
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      const ok = await postBffAction('REGISTER_RESTOCK_ALERT', {
                        alert: {
                          variantId: waitlistVariantId,
                          customerNameFa: waitlistName,
                          mobilePhone: waitlistMobile,
                        },
                      });
                      if (ok) {
                        setWaitlistName('');
                        setWaitlistMobile('');
                      }
                    }}
                    className="w-full py-2 rounded-lg bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold"
                  >
                    ثبت در صف «خبرم کن»
                  </button>
                </div>

                {/* Restock & Notify */}
                <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800">
                    شارژ انبار و اطلاع‌رسانی خودکار پیامکی
                  </div>
                  <select
                    value={restockVariantId}
                    onChange={(e) =>
                      setRestockVariantId(Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {data.variantCatalog.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.sku} (فعلی: {v.sellableQty})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={restockAddedQty}
                    onChange={(e) =>
                      setRestockAddedQty(Math.max(1, Number(e.target.value)))
                    }
                    placeholder="تعداد ورودی به انبار"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums"
                  />
                  <div className="text-[11px] text-slate-500">
                    تمامی درخواست‌های «در صف انتظار» این SKU بلافاصله پیامک شارژ دریافت می‌کنند.
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      postBffAction('RESTOCK_AND_NOTIFY_WAITLIST', {
                        restock: {
                          variantId: restockVariantId,
                          addedQty: restockAddedQty,
                        },
                      })
                    }
                    className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    شارژ موجودی و ارسال پیامک صف
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 font-semibold">کد / SKU</th>
                    <th className="py-2 px-3 font-semibold">مشتری و موبایل</th>
                    <th className="py-2 px-3 font-semibold">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.waitlistAlerts.map((w) => (
                    <tr key={w.alertCode}>
                      <td className="py-2 px-3">
                        <div className="font-mono font-semibold text-slate-900">
                          {w.alertCode} ({w.sku})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {w.productTitleFa}
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-slate-900">
                          {w.customerNameFa}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {w.mobilePhone}
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            w.status === 'WAITING'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {w.status === 'WAITING'
                            ? 'در صف انتظار'
                            : 'اطلاع‌رسانی‌شده'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Complementary Product Recommender */}
          <div className="xl:col-span-6 space-y-4">
            <div className="border border-slate-200 rounded-xl bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span>پیش‌نمایش موتور توصیه‌گر کالاهای مکمل (Cross-Sell)</span>
                </h3>
              </div>

              <select
                value={previewSourceVariantId}
                onChange={(e) =>
                  setPreviewSourceVariantId(Number(e.target.value))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {data.variantCatalog.map((v) => (
                  <option key={v.variantId} value={v.variantId}>
                    کالای اصلی سبد: {v.titleFa} ({v.sku})
                  </option>
                ))}
              </select>

              <div className="space-y-2">
                {recommendedComplements.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-500">
                    برای این کالا هنوز قانون مکملی ثبت نشده است؛ از فرم زیر اضافه کنید.
                  </div>
                ) : (
                  recommendedComplements.map((rule) => (
                    <div
                      key={rule.ruleCode}
                      className="rounded-lg border border-slate-200 bg-white p-3 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900">
                          {rule.targetTitleFa} ({rule.targetSku})
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {rule.reasonFa}
                        </div>
                      </div>
                      <div className="text-left shrink-0 tabular-nums">
                        <div className="text-xs font-bold text-emerald-700">
                          {rule.bundleDiscountPercent}٪ تخفیف مکمل
                        </div>
                        <div className="text-[11px] text-slate-500">
                          هم‌خریدی {rule.coOccurrenceRatePercent}٪
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
              <div className="text-xs font-bold text-slate-900">
                تعریف قانون جدید پیشنهاد کالاهای مکمل
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    کالای مبدا
                  </label>
                  <select
                    value={compSourceVariantId}
                    onChange={(e) =>
                      setCompSourceVariantId(Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {data.variantCatalog.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.sku} — {v.titleFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    کالای مکمل پیشنهادی
                  </label>
                  <select
                    value={compTargetVariantId}
                    onChange={(e) =>
                      setCompTargetVariantId(Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {data.variantCatalog.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.sku} — {v.titleFa}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <input
                type="text"
                value={compReasonFa}
                onChange={(e) => setCompReasonFa(e.target.value)}
                placeholder="دلیل فنی پیشنهاد مکمل (مثلاً کالیبراسیون دقیق‌تر نصب در پروژه)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    تخفیف خرید مکمل (٪)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={compDiscountPct}
                    onChange={(e) =>
                      setCompDiscountPct(Math.max(0, Number(e.target.value)))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    نرخ هم‌خریدی (٪)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={99}
                    value={compCoRatePct}
                    onChange={(e) =>
                      setCompCoRatePct(Math.max(5, Number(e.target.value)))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction !== null || compReasonFa.trim().length < 4}
                onClick={async () => {
                  const ok = await postBffAction('UPSERT_COMPLEMENT_RULE', {
                    complement: {
                      sourceVariantId: compSourceVariantId,
                      targetVariantId: compTargetVariantId,
                      reasonFa: compReasonFa,
                      bundleDiscountPercent: compDiscountPct,
                      coOccurrenceRatePercent: compCoRatePct,
                    },
                  });
                  if (ok) {
                    setPreviewSourceVariantId(compSourceVariantId);
                    setCompReasonFa('');
                  }
                }}
                className="w-full py-2 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-semibold"
              >
                ثبت قانون پیشنهاد مکمل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: LAZY MINI-CRM & CAMPAIGN BUILDER */}
      {activeTab === 'MINI_CRM_CAMPAIGNS' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Tabbed Lazy-Loaded Mini-CRM */}
          <div className="xl:col-span-6 border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Mini-CRM تب‌بندی‌شده با بارگذاری تنبل (Lazy Loading)
                </h3>
                <p className="text-[11px] text-slate-500">
                  تاریخچه امتیازها، یادداشت‌ها و پیامک‌های هر مشتری تنها هنگام انتخاب بارگذاری می‌شود.
                </p>
              </div>
              <select
                value={selectedCustomerCode || ''}
                onChange={(e) =>
                  e.target.value && loadCustomerLazyDetail(e.target.value)
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
              >
                <option value="">انتخاب مشتری برای بارگذاری پروفایل...</option>
                {data.customers.map((c) => (
                  <option key={c.customerCode} value={c.customerCode}>
                    {c.fullNameFa} ({c.customerCode})
                  </option>
                ))}
              </select>
            </div>

            {loadingLazyProfile ? (
              <div className="py-10 text-center text-xs text-slate-500">
                در حال واکشی تنبل سوابق و یادداشت‌های مشتری از سرور...
              </div>
            ) : !lazyProfile ? (
              <div className="py-10 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                برای نمایش پروفایل کامل و صرفه‌جویی در کوئری‌های اولیه، یکی از مشتریان را از منوی بالا یا جدول RFM انتخاب کنید.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {lazyProfile.profile.fullNameFa}
                    </div>
                    <div className="text-[11px] text-slate-600 font-mono">
                      {lazyProfile.profile.customerCode} •{' '}
                      {lazyProfile.profile.mobilePhone} •{' '}
                      {lazyProfile.profile.cityFa}
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="text-xs font-bold text-blue-700">
                      {RFM_SEGMENT_META[lazyProfile.profile.rfmSegment].titleFa}
                    </div>
                    <div className="text-[11px] text-slate-600 tabular-nums">
                      {lazyProfile.profile.loyaltyPoints.toLocaleString('fa-IR')}{' '}
                      امتیاز ({lazyProfile.profile.loyaltyTierFa})
                    </div>
                  </div>
                </div>

                {/* Inner CRM Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
                  {(
                    [
                      { key: 'OVERVIEW', label: 'خلاصه و سبد رهاشده' },
                      {
                        key: 'LOYALTY',
                        label: `امتیازها (${lazyProfile.loyaltyLedgers.length})`,
                      },
                      {
                        key: 'NOTES',
                        label: `یادداشت‌ها (${lazyProfile.notes.length})`,
                      },
                      {
                        key: 'HISTORY',
                        label: `پیامک و سرنخ‌ها (${
                          lazyProfile.automationLogs.length +
                          lazyProfile.campaignSubmissions.length
                        })`,
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setMiniCrmTab(t.key)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        miniCrmTab === t.key
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {miniCrmTab === 'OVERVIEW' && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg border border-slate-200 p-3">
                      <div className="text-slate-500">تعداد و مبلغ کل خرید</div>
                      <div className="font-bold text-slate-900 mt-1 tabular-nums">
                        {lazyProfile.profile.totalOrdersCount} سفارش —{' '}
                        {formatToman(lazyProfile.profile.totalSpendToman)} تومان
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3">
                      <div className="text-slate-500">تاریخ تولد و آخرین خرید</div>
                      <div className="font-bold text-slate-900 mt-1 tabular-nums">
                        تولد: {lazyProfile.profile.birthdayJalaliFa || 'ثبت‌نشده'} •{' '}
                        {lazyProfile.profile.lastOrderDaysAgo} روز پیش
                      </div>
                    </div>
                    <div className="col-span-2 rounded-lg border border-slate-200 p-3">
                      <div className="text-slate-500">وضعیت سبد رهاشده</div>
                      <div className="font-medium text-slate-800 mt-1">
                        {lazyProfile.profile.abandonedCartSku
                          ? `کالای ${lazyProfile.profile.abandonedCartSku} به ارزش ${formatToman(
                              lazyProfile.profile.abandonedCartValueToman
                            )} تومان (${lazyProfile.profile.abandonedCartHoursAgo} ساعت پیش)`
                          : 'سبد رهاشده فعالی ثبت نشده است.'}
                      </div>
                    </div>
                  </div>
                )}

                {miniCrmTab === 'LOYALTY' && (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {lazyProfile.loyaltyLedgers.map((l) => (
                      <div
                        key={l.txCode}
                        className="rounded-lg border border-slate-200 p-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            {l.reasonFa}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {l.txCode}
                            {l.couponCodeIssued
                              ? ` • کوپن: ${l.couponCodeIssued}`
                              : ''}
                          </div>
                        </div>
                        <span
                          className={`font-bold font-mono tabular-nums ${
                            l.deltaPoints >= 0
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {l.deltaPoints >= 0
                            ? `+${l.deltaPoints}`
                            : l.deltaPoints}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {miniCrmTab === 'NOTES' && (
                  <div className="space-y-3">
                    <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <NotebookPen className="w-3.5 h-3.5 text-blue-600" />
                        <span>ثبت یادداشت جدید کارشناس</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={noteCategoryFa}
                          onChange={(e) => setNoteCategoryFa(e.target.value)}
                          placeholder="دسته‌بندی یادداشت"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={noteTextFa}
                          onChange={(e) => setNoteTextFa(e.target.value)}
                          placeholder="شرح پیگیری یا ترجیح خرید مشتری..."
                          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={
                          busyAction !== null || noteTextFa.trim().length < 4
                        }
                        onClick={async () => {
                          const ok = await postBffAction('ADD_CRM_NOTE', {
                            note: {
                              customerCode: lazyProfile.profile.customerCode,
                              categoryFa: noteCategoryFa,
                              noteTextFa,
                            },
                          });
                          if (ok) {
                            setNoteTextFa('');
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-600 disabled:bg-slate-300 text-white text-xs font-semibold"
                      >
                        افزودن یادداشت به پرونده CRM
                      </button>
                    </div>

                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {lazyProfile.notes.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-lg border border-slate-200 p-2.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-semibold text-blue-700">
                              {n.categoryFa}
                            </span>
                            <span>
                              {n.authorUid} • {formatJalaliDateTime(n.createdAt)}
                            </span>
                          </div>
                          <p className="text-slate-800">{n.noteTextFa}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {miniCrmTab === 'HISTORY' && (
                  <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                    {lazyProfile.automationLogs.map((l) => (
                      <div
                        key={l.logCode}
                        className="rounded-lg border border-slate-200 p-2.5 space-y-1"
                      >
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>{TRIGGER_TYPE_LABELS_FA[l.triggerType]}</span>
                          <span className="font-mono text-emerald-700">
                            {l.discountCode || '—'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          {l.messageFa}
                        </p>
                      </div>
                    ))}
                    {lazyProfile.campaignSubmissions.map((s) => (
                      <div
                        key={s.submissionCode}
                        className="rounded-lg border border-slate-200 p-2.5 flex justify-between"
                      >
                        <span>
                          ورودی کمپین{' '}
                          <span className="font-mono font-semibold">
                            /{s.slug}
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {s.submissionCode}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Structured Campaign Landing & Form Builder */}
          <div className="xl:col-span-6 border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                صفحه‌ساز و فرم‌ساز کمپین‌های بازاریابی (بدون HTML ناامن)
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {data.campaigns.length} کمپین منتشرشده
              </span>
            </div>

            <div className="space-y-2.5">
              {data.campaigns.map((camp) => (
                <div
                  key={camp.campaignCode}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {camp.titleFa}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      /campaigns/{camp.slug} • کد تخفیف:{' '}
                      {camp.discountCode || '—'} • {camp.submissionsCount} سرنخ
                    </div>
                  </div>
                  <Link
                    href={`/campaigns/${camp.slug}`}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                  >
                    <span>مشاهده صفحه و فرم</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>

            <div className="border border-slate-200 rounded-xl bg-slate-50/60 p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Plus className="w-4 h-4 text-blue-600" />
                <span>ساخت لندینگ و فرم کمپین جدید</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  dir="ltr"
                  value={campSlug}
                  onChange={(e) => setCampSlug(e.target.value)}
                  placeholder="slug-english (e.g. winter-tools-vip)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-left"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={campDiscountCode}
                  onChange={(e) => setCampDiscountCode(e.target.value)}
                  placeholder="کد تخفیف (مثلاً WINTER20)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-left"
                />
              </div>

              <input
                type="text"
                value={campTitleFa}
                onChange={(e) => setCampTitleFa(e.target.value)}
                placeholder="عنوان اصلی لندینگ کمپین"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />

              <input
                type="text"
                value={campSubtitleFa}
                onChange={(e) => setCampSubtitleFa(e.target.value)}
                placeholder="توضیح کوتاه زیرعنوان کمپین"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={campCtaFa}
                  onChange={(e) => setCampCtaFa(e.target.value)}
                  placeholder="متن دکمه CTA فرم"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={campExtraFieldLabel}
                  onChange={(e) => setCampExtraFieldLabel(e.target.value)}
                  placeholder="عنوان فیلد اختصاصی فرم (مثلاً شهر یا پروژه)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <textarea
                rows={2}
                value={campBenefitsText}
                onChange={(e) => setCampBenefitsText(e.target.value)}
                placeholder="هر مزیت کمپین در یک خط"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />

              <button
                type="button"
                disabled={
                  busyAction !== null ||
                  campSlug.trim().length < 3 ||
                  campTitleFa.trim().length < 4
                }
                onClick={async () => {
                  const benefits = campBenefitsText
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  const formFields: CampaignFormFieldSpec[] = [
                    {
                      key: 'project_info',
                      labelFa: campExtraFieldLabel.trim() || 'شهر یا پروژه',
                      type: 'text',
                      required: true,
                    },
                  ];
                  const ok = await postBffAction('CREATE_CAMPAIGN_PAGE', {
                    campaign: {
                      slug: campSlug.trim().toLowerCase(),
                      titleFa: campTitleFa,
                      subtitleFa:
                        campSubtitleFa.trim() ||
                        'پیشنهاد ویژه مشتریان و همکاران فروشگاه فولاد و قله',
                      heroCtaLabelFa: campCtaFa,
                      discountCode: campDiscountCode,
                      featuredSkus: ['FG-DRL-20V-PRO', 'FG-TNT-ALP-4S'],
                      benefits:
                        benefits.length > 0
                          ? benefits
                          : ['امتیاز باشگاه مشتریان و ارسال سریع'],
                      formFields,
                    },
                  });
                  if (ok) {
                    setCampSlug('');
                    setCampTitleFa('');
                    setCampSubtitleFa('');
                    setCampDiscountCode('');
                  }
                }}
                className="w-full py-2 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-semibold"
              >
                انتشار صفحه کمپین و فعال‌سازی فرم CRM
              </button>
            </div>

            {/* Recent Leads linked to Mini-CRM */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">
                آخرین سرنخ‌های ثبت‌شده از فرم کمپین‌ها
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {data.recentSubmissions.map((sub) => (
                  <div
                    key={sub.submissionCode}
                    className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {sub.customerNameFa}
                      </span>{' '}
                      <span className="text-[11px] text-slate-500 font-mono">
                        ({sub.mobilePhone}) • /{sub.slug}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        loadCustomerLazyDetail(sub.linkedCustomerCode)
                      }
                      className="font-mono text-[11px] font-semibold text-blue-700 hover:underline"
                    >
                      {sub.linkedCustomerCode}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
