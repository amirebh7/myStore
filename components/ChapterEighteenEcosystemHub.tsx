'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Link2,
  Percent,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Store,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import {
  AFFILIATE_PAYOUT_LABELS_FA,
  computeMultiVendorOrderSplit,
  VENDOR_PAYOUT_LABELS_FA,
  VENDOR_STATUS_LABELS_FA,
  type ChapterEighteenSnapshot,
  type VendorEntityType,
} from '../lib/ecosystem/marketplace-affiliate-engine.ts';

type Ch18Tab =
  | 'VENDORS_COMMISSIONS'
  | 'VENDOR_LEDGER_PAYOUTS'
  | 'AFFILIATE_PROGRAM'
  | 'MOBILE_READINESS';

const ACTOR_PROFILES: Array<{ uid: string; labelFa: string }> = [
  { uid: 'STAFF-SUPER-01', labelFa: 'مدیرکل سیستم (دسترسی کامل فصل ۱۸)' },
  { uid: 'STAFF-B2B-01', labelFa: 'مدیر فروشندگان و کمیسیون دسته‌ها' },
  { uid: 'STAFF-FIN-01', labelFa: 'کارشناس مالی (تسویه شبا فروشندگان/افلیت)' },
  { uid: 'STAFF-SEO-01', labelFa: 'کارشناس سئو (همکاری در فروش و موبایل)' },
  { uid: 'STAFF-WH-TOOLS-01', labelFa: 'مدیر انبار (فاقد مجوز مارکت‌پلیس)' },
];

export default function ChapterEighteenEcosystemHub({
  initialData = null,
}: {
  initialData?: ChapterEighteenSnapshot | null;
}) {
  const [data, setData] = useState<ChapterEighteenSnapshot | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Ch18Tab>('VENDORS_COMMISSIONS');
  const [actorUid, setActorUid] = useState<string>('STAFF-SUPER-01');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Vendor registration form
  const [shopNameFa, setShopNameFa] = useState('ابزار دقیق آریا صنعت خراسان');
  const [ownerNameFa, setOwnerNameFa] = useState('مهندس فرهاد نجفی');
  const [entityType, setEntityType] =
    useState<VendorEntityType>('LEGAL_COMPANY');
  const [nationalOrLegalId, setNationalOrLegalId] = useState('14008253419');
  const [vendorMobile, setVendorMobile] = useState('09152223344');
  const [vendorSheba, setVendorSheba] = useState('IR910170000001002345678901');
  const [vendorCatSlug, setVendorCatSlug] = useState('power-tools');
  const [vendorCityFa, setVendorCityFa] = useState('مشهد');

  // Commission rule editor
  const firstRule = initialData?.commissionRules[0];
  const [ruleCatSlug, setRuleCatSlug] = useState(
    firstRule?.categorySlug || 'power-tools'
  );
  const [ruleCommissionPct, setRuleCommissionPct] = useState<number>(
    firstRule?.commissionPercent ?? 8
  );
  const [ruleGatewayPct, setRuleGatewayPct] = useState<number>(
    firstRule?.paymentGatewayFeePercent ?? 1.2
  );
  const [ruleVatPct, setRuleVatPct] = useState<number>(
    firstRule?.commissionVatPercent ?? 10
  );
  const [ruleCycleDays, setRuleCycleDays] = useState<number>(
    firstRule?.settlementCycleDays ?? 7
  );

  // Sale split recorder
  const [saleVendorCode, setSaleVendorCode] = useState('VND-1404-01');
  const [saleOrderNumber, setSaleOrderNumber] = useState('ORD-1404-9120');
  const [saleCatSlug, setSaleCatSlug] = useState('power-tools');
  const [saleGrossToman, setSaleGrossToman] = useState<number>(15000000);

  // Affiliate partner form
  const [affNameFa, setAffNameFa] = useState('مجموعه نقد و بررسی کارگاه‌پلاس');
  const [affCode, setAffCode] = useState('KARGAH6');
  const [affMobile, setAffMobile] = useState('09128889900');
  const [affNationalCode, setAffNationalCode] = useState('0921456786');
  const [affSheba, setAffSheba] = useState('IR670120000000008451234567');
  const [affChannelFa, setAffChannelFa] = useState('یوتیوب و کانال تلگرام کارگاه‌پلاس');
  const [affCommissionPct, setAffCommissionPct] = useState<number>(6);

  // Affiliate conversion test
  const [convAffCode, setConvAffCode] = useState('CAMPPRO5');
  const [convOrderNumber, setConvOrderNumber] = useState('ORD-1404-9122');
  const [convBuyerMobile, setConvBuyerMobile] = useState('09154445566');
  const [convNetAmount, setConvNetAmount] = useState<number>(9500000);

  // Mobile config state
  const [androidLatest, setAndroidLatest] = useState(
    initialData?.mobileConfig.androidLatestVersion || '1.4.0'
  );
  const [androidMin, setAndroidMin] = useState(
    initialData?.mobileConfig.androidMinSupportedVersion || '1.2.0'
  );
  const [iosLatest, setIosLatest] = useState(
    initialData?.mobileConfig.iosLatestVersion || '1.4.0'
  );
  const [iosMin, setIosMin] = useState(
    initialData?.mobileConfig.iosMinSupportedVersion || '1.2.0'
  );
  const [deepLinkScheme, setDeepLinkScheme] = useState(
    initialData?.mobileConfig.deepLinkScheme || 'fajrgostar://'
  );
  const [universalDomain, setUniversalDomain] = useState(
    initialData?.mobileConfig.universalLinkDomain || 'https://fajrgostar.ir'
  );
  const [mobileApiEnabled, setMobileApiEnabled] = useState(
    initialData?.mobileConfig.mobileApiEnabled ?? true
  );
  const [pushEnabled, setPushEnabled] = useState(
    initialData?.mobileConfig.pushNotificationsEnabled ?? true
  );
  const [forceUpdateMsg, setForceUpdateMsg] = useState(
    initialData?.mobileConfig.forceUpdateMessageFa ||
      'نسخه جدید اپلیکیشن ابزار و کمپینگ فجر گستر منتشر شد.'
  );
  const [mobilePreviewJson, setMobilePreviewJson] = useState<Record<
    string,
    unknown
  > | null>(null);

  useEffect(() => {
    if (initialData) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/bff/ecosystem', {
          cache: 'no-store',
          credentials: 'include',
        });
        const json = (await res.json()) as {
          ok: boolean;
          data?: ChapterEighteenSnapshot;
        };
        if (active && json.ok && json.data) {
          setData(json.data);
          setAndroidLatest(json.data.mobileConfig.androidLatestVersion);
          setAndroidMin(json.data.mobileConfig.androidMinSupportedVersion);
          setIosLatest(json.data.mobileConfig.iosLatestVersion);
          setIosMin(json.data.mobileConfig.iosMinSupportedVersion);
          setDeepLinkScheme(json.data.mobileConfig.deepLinkScheme);
          setUniversalDomain(json.data.mobileConfig.universalLinkDomain);
          setMobileApiEnabled(json.data.mobileConfig.mobileApiEnabled);
          setPushEnabled(json.data.mobileConfig.pushNotificationsEnabled);
          setForceUpdateMsg(json.data.mobileConfig.forceUpdateMessageFa);
        }
      } catch {
        // graceful fallback
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialData]);

  const callBffAction = async (
    action: string,
    payload: Record<string, unknown> = {}
  ) => {
    setBusyAction(action);
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/ecosystem', {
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
      const json = (await res.json()) as {
        ok: boolean;
        data?: ChapterEighteenSnapshot;
        messageFa?: string;
        error?: string;
        filename?: string;
        contentXml?: string;
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: 'error',
          text: json.error || 'خطا در اجرای عملیات فصل ۱۸.',
        });
        return null;
      }
      if (json.data) {
        setData(json.data);
      }
      if (json.messageFa) {
        setFeedback({ type: 'success', text: json.messageFa });
      }
      return json;
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطا در برقراری ارتباط با لایه BFF اکوسیستم چندفروشندگی.',
      });
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadExcel = async (
    reportType: 'VENDOR_SETTLEMENTS' | 'AFFILIATE_COMMISSIONS'
  ) => {
    const json = await callBffAction('DOWNLOAD_CH18_EXCEL', { reportType });
    if (json?.contentXml && json.filename) {
      const blob = new Blob([json.contentXml], {
        type: 'application/vnd.ms-excel;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = json.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const handleSelectRuleCategory = (slug: string) => {
    setRuleCatSlug(slug);
    const matched = data?.commissionRules.find((r) => r.categorySlug === slug);
    if (matched) {
      setRuleCommissionPct(matched.commissionPercent);
      setRuleGatewayPct(matched.paymentGatewayFeePercent);
      setRuleVatPct(matched.commissionVatPercent);
      setRuleCycleDays(matched.settlementCycleDays);
    }
  };

  const liveSalePreview = useMemo(() => {
    const vendor = data?.vendors.find((v) => v.vendorCode === saleVendorCode);
    const rule = data?.commissionRules.find((r) => r.categorySlug === saleCatSlug);
    const pct = vendor?.customCommissionPercent ?? rule?.commissionPercent ?? 8;
    return {
      pct,
      ...computeMultiVendorOrderSplit({
        grossAmountToman: saleGrossToman,
        commissionPercent: pct,
        paymentGatewayFeePercent: rule?.paymentGatewayFeePercent ?? 1.2,
        commissionVatPercent: rule?.commissionVatPercent ?? 10,
      }),
    };
  }, [data, saleVendorCode, saleCatSlug, saleGrossToman]);

  const handleTestMobileBootstrap = async (clientVer: string) => {
    setBusyAction('MOBILE_BOOTSTRAP_TEST');
    try {
      const res = await fetch(
        `/api/v1/mobile/bootstrap?platform=android&appVersion=${encodeURIComponent(
          clientVer
        )}&aff=${encodeURIComponent(convAffCode)}`,
        { cache: 'no-store' }
      );
      const json = (await res.json()) as Record<string, unknown>;
      setMobilePreviewJson(json);
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطا در فراخوانی اندپوینت Bootstrap اپلیکیشن موبایل.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const copyText = (code: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    }
  };

  if (loading && !data) {
    return (
      <section
        dir="rtl"
        className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm text-center text-sm text-slate-500"
      >
        در حال بارگذاری ماژول چندفروشندگی، همکاری در فروش و API موبایل (فصل ۱۸)...
      </section>
    );
  }

  return (
    <section
      dir="rtl"
      className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 border border-violet-200 px-2.5 py-1 text-xs font-bold text-violet-800">
              <Store className="w-4 h-4" />
              فصل ۱۸ — مارکت‌پلیس چندفروشندگی، همکاری در فروش و موبایل
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-800">
              <ShieldCheck className="w-3.5 h-3.5" />
              تکمیل نقشه راه ۱۸ فصل
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            پنل فروشندگان همکار (Multi-Vendor)، کمیسیون دسته‌ها، Affiliate و آماده‌سازی موبایل
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            ثبت و تایید فروشندگان همکار با اعتبارسنجی شبا و شناسه، تقسیم خودکار سهم فروشنده و کمیسیون دسته‌بندی، تسویه شبا، مدیریت لینک‌های Affiliate با گارد ضدخودخریدی و API آماده اپلیکیشن موبایل.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="اپراتور تست RBAC فصل ۱۸"
            value={actorUid}
            onChange={(e) => setActorUid(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
          >
            {ACTOR_PROFILES.map((p) => (
              <option key={p.uid} value={p.uid}>
                {p.labelFa}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleDownloadExcel('VENDOR_SETTLEMENTS')}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-800 hover:bg-violet-100 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            اکسل تسویه فروشندگان
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadExcel('AFFILIATE_COMMISSIONS')}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            اکسل پورسانت Affiliate
          </button>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              فروشندگان فعال / در انتظار
            </div>
            <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
              {data.kpis.activeVendorsCount} / {data.kpis.pendingVendorsCount}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              حجم فروش مارکت‌پلیس (GMV)
            </div>
            <div className="mt-1 text-base font-extrabold text-slate-900 tabular-nums">
              {formatToman(data.kpis.marketplaceGmvToman)}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              درآمد کمیسیون سکّو (تومان)
            </div>
            <div className="mt-1 text-base font-extrabold text-violet-700 tabular-nums">
              {formatToman(data.kpis.marketplaceCommissionEarnedToman)}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              بستانکاری فروشندگان (تومان)
            </div>
            <div className="mt-1 text-base font-extrabold text-amber-700 tabular-nums">
              {formatToman(data.kpis.vendorPayableBalanceToman)}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              بازاریابان فعال / پورسانت
            </div>
            <div className="mt-1 text-base font-extrabold text-emerald-700 tabular-nums">
              {data.kpis.activeAffiliatesCount} ({formatToman(data.kpis.affiliateCommissionPayableToman)})
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              خودخریدی مسدودشده (Fraud)
            </div>
            <div className="mt-1 text-xl font-extrabold text-rose-700 tabular-nums">
              {data.kpis.blockedSelfReferralCount}
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('VENDORS_COMMISSIONS')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
            activeTab === 'VENDORS_COMMISSIONS'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Store className="w-4 h-4" />
          ۱. فروشندگان همکار و کمیسیون دسته‌ها
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('VENDOR_LEDGER_PAYOUTS')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
            activeTab === 'VENDOR_LEDGER_PAYOUTS'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Wallet className="w-4 h-4" />
          ۲. تقسیم وجه سفارش و تسویه شبا فروشندگان
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('AFFILIATE_PROGRAM')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
            activeTab === 'AFFILIATE_PROGRAM'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Link2 className="w-4 h-4" />
          ۳. همکاری در فروش (Affiliate Links و ضدتقلب)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('MOBILE_READINESS')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
            activeTab === 'MOBILE_READINESS'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          ۴. آماده‌سازی API و نسخه‌های اپلیکیشن موبایل
        </button>
      </div>

      {/* TAB 1: Vendors Onboarding & Category Commissions */}
      {activeTab === 'VENDORS_COMMISSIONS' && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Register Vendor Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void callBffAction('REGISTER_VENDOR', {
                  shopNameFa,
                  ownerNameFa,
                  entityType,
                  nationalOrLegalId,
                  mobile: vendorMobile,
                  shebaNumber: vendorSheba,
                  primaryCategorySlug: vendorCatSlug,
                  cityFa: vendorCityFa,
                });
              }}
              className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-slate-900">
                ثبت درخواست فروشنده جدید در مارکت‌پلیس
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    نام فروشگاه همکار
                  </label>
                  <input
                    value={shopNameFa}
                    onChange={(e) => setShopNameFa(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    مدیر / صاحب امتیاز
                  </label>
                  <input
                    value={ownerNameFa}
                    onChange={(e) => setOwnerNameFa(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    نوع شخصیت فروشنده
                  </label>
                  <select
                    value={entityType}
                    onChange={(e) =>
                      setEntityType(e.target.value as VendorEntityType)
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="LEGAL_COMPANY">حقوقی (شناسه ملی ۱۱ رقمی)</option>
                    <option value="REAL_PERSON">حقیقی (کد ملی ۱۰ رقمی)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {entityType === 'LEGAL_COMPANY'
                      ? 'شناسه ملی ۱۱ رقمی'
                      : 'کد ملی ۱۰ رقمی'}
                  </label>
                  <input
                    value={nationalOrLegalId}
                    onChange={(e) => setNationalOrLegalId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    موبایل مدیریت
                  </label>
                  <input
                    value={vendorMobile}
                    onChange={(e) => setVendorMobile(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    شهر مبدا ارسال
                  </label>
                  <input
                    value={vendorCityFa}
                    onChange={(e) => setVendorCityFa(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    شماره شبا تسویه فروشنده (ISO-7064 Mod 97)
                  </label>
                  <input
                    value={vendorSheba}
                    onChange={(e) => setVendorSheba(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    دسته‌بندی تخصصی فعالیت
                  </label>
                  <select
                    value={vendorCatSlug}
                    onChange={(e) => setVendorCatSlug(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {data.commissionRules.map((r) => (
                      <option key={r.categorySlug} value={r.categorySlug}>
                        {r.categoryTitleFa} (کمیسیون پایه: {r.commissionPercent}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                ثبت درخواست فروشنده همکار
              </button>
            </form>

            {/* Category Commission Rule Editor */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void callBffAction('UPDATE_COMMISSION_RULE', {
                  categorySlug: ruleCatSlug,
                  commissionPercent: ruleCommissionPct,
                  paymentGatewayFeePercent: ruleGatewayPct,
                  commissionVatPercent: ruleVatPct,
                  settlementCycleDays: ruleCycleDays,
                });
              }}
              className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-slate-900">
                مدیریت نرخ کمیسیون هر دسته‌بندی و چرخه تسویه
              </h3>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  انتخاب دسته‌بندی کالا
                </label>
                <select
                  value={ruleCatSlug}
                  onChange={(e) => handleSelectRuleCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {data.commissionRules.map((r) => (
                    <option key={r.categorySlug} value={r.categorySlug}>
                      {r.categoryTitleFa} ({r.commissionPercent}%)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    نرخ کمیسیون دسته‌بندی (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={35}
                    value={ruleCommissionPct}
                    onChange={(e) => setRuleCommissionPct(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    کارمزد درگاه شاپرکی (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={5}
                    value={ruleGatewayPct}
                    onChange={(e) => setRuleGatewayPct(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    مالیات ارزش‌افزوده کارمزد (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={ruleVatPct}
                    onChange={(e) => setRuleVatPct(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    دوره تسویه حساب (روز)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={45}
                    value={ruleCycleDays}
                    onChange={(e) => setRuleCycleDays(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-violet-800 cursor-pointer"
              >
                <Percent className="w-4 h-4" />
                به‌روزرسانی کمیسیون دسته‌بندی
              </button>
            </form>
          </div>

          {/* Vendors Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="min-w-full text-xs text-right">
              <thead className="bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th className="px-3 py-3">کد / فروشگاه</th>
                  <th className="px-3 py-3">مدیریت و هویت</th>
                  <th className="px-3 py-3">شماره شبا تاییدشده</th>
                  <th className="px-3 py-3">وضعیت فعالیت</th>
                  <th className="px-3 py-3">عملیات کنترل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {data.vendors.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3 align-top">
                      <div className="font-mono font-bold text-slate-900">
                        {v.vendorCode}
                      </div>
                      <div className="font-bold text-slate-800 mt-0.5">
                        {v.shopNameFa}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {v.cityFa} — دسته: {v.primaryCategorySlug}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="font-semibold text-slate-800">
                        {v.ownerNameFa}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {v.mobile} | {v.nationalOrLegalId}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top font-mono text-[11px] text-slate-700">
                      {v.shebaNumber}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        className={`inline-block rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          v.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : v.status === 'SUSPENDED'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {VENDOR_STATUS_LABELS_FA[v.status]}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-wrap gap-1.5">
                        {v.status !== 'APPROVED' && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              void callBffAction('REVIEW_VENDOR', {
                                vendorId: v.id,
                                status: 'APPROVED',
                              })
                            }
                            className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            تایید و فعال‌سازی
                          </button>
                        )}
                        {v.status === 'APPROVED' && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              void callBffAction('REVIEW_VENDOR', {
                                vendorId: v.id,
                                status: 'SUSPENDED',
                              })
                            }
                            className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            تعلیق فروشنده
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Vendor Ledger & Shaba Payouts */}
      {activeTab === 'VENDOR_LEDGER_PAYOUTS' && data && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void callBffAction('RECORD_VENDOR_SALE', {
                vendorCode: saleVendorCode,
                orderNumber: saleOrderNumber,
                categorySlug: saleCatSlug,
                grossAmountToman: saleGrossToman,
              });
            }}
            className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-4"
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              شبیه‌ساز و ثبت تقسیم خودکار وجه سفارش چندفروشندگی
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  فروشنده فعال
                </label>
                <select
                  value={saleVendorCode}
                  onChange={(e) => setSaleVendorCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {data.vendors
                    .filter((v) => v.status === 'APPROVED')
                    .map((v) => (
                      <option key={v.vendorCode} value={v.vendorCode}>
                        {v.shopNameFa} ({v.vendorCode})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  شماره سفارش
                </label>
                <input
                  value={saleOrderNumber}
                  onChange={(e) => setSaleOrderNumber(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  دسته‌بندی محاسبه کمیسیون
                </label>
                <select
                  value={saleCatSlug}
                  onChange={(e) => setSaleCatSlug(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {data.commissionRules.map((r) => (
                    <option key={r.categorySlug} value={r.categorySlug}>
                      {r.categoryTitleFa} ({r.commissionPercent}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  مبلغ ناخالص فروش (تومان)
                </label>
                <input
                  type="number"
                  min={10000}
                  value={saleGrossToman}
                  onChange={(e) => setSaleGrossToman(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-white border border-slate-200 p-3 text-xs tabular-nums">
              <div>
                <span className="text-slate-500">کمیسیون سکّو ({liveSalePreview.pct}%):</span>{' '}
                <strong className="text-violet-700">
                  {formatToman(liveSalePreview.marketplaceCommissionToman)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">مالیات بر کارمزد:</span>{' '}
                <strong>{formatToman(liveSalePreview.commissionVatToman)}</strong>
              </div>
              <div>
                <span className="text-slate-500">کارمزد شاپرک:</span>{' '}
                <strong>{formatToman(liveSalePreview.gatewayFeeToman)}</strong>
              </div>
              <div>
                <span className="text-slate-500">خالص سهم فروشنده:</span>{' '}
                <strong className="text-emerald-700">
                  {formatToman(liveSalePreview.netVendorPayoutToman)} تومان
                </strong>
              </div>
            </div>

            <button
              type="submit"
              disabled={busyAction !== null}
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              ثبت سند تقسیم وجه در دفتر کل فروشنده
            </button>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="min-w-full text-xs text-right">
              <thead className="bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th className="px-3 py-3">سند / سفارش</th>
                  <th className="px-3 py-3">فروشنده</th>
                  <th className="px-3 py-3">فروش ناخالص</th>
                  <th className="px-3 py-3">کمیسیون و کارمزد</th>
                  <th className="px-3 py-3">خالص سهم فروشنده</th>
                  <th className="px-3 py-3">وضعیت و تسویه شبا</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white tabular-nums">
                {data.vendorLedger.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <div className="font-mono font-bold text-slate-900">
                        {entry.entryCode}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {entry.orderNumber}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-bold text-slate-800">
                      {entry.vendorNameFa}
                    </td>
                    <td className="px-3 py-3 font-bold text-slate-900">
                      {formatToman(entry.grossAmountToman)}
                    </td>
                    <td className="px-3 py-3 text-[11px] text-slate-600">
                      کمیسیون {entry.commissionRatePercent}%:{' '}
                      {formatToman(entry.marketplaceCommissionToman)} | شاپرک:{' '}
                      {formatToman(entry.gatewayFeeToman)}
                    </td>
                    <td className="px-3 py-3 font-extrabold text-emerald-700">
                      {formatToman(entry.netVendorPayoutToman)}
                    </td>
                    <td className="px-3 py-3">
                      {entry.payoutStatus === 'SETTLED' ? (
                        <div className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {VENDOR_PAYOUT_LABELS_FA[entry.payoutStatus]} (
                          {entry.payoutReferenceCode})
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            void callBffAction('SETTLE_VENDOR_PAYOUT', {
                              entryId: entry.id,
                            })
                          }
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 cursor-pointer"
                        >
                          تسویه شبا فروشنده
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Affiliate Partners & Anti-Self-Referral Fraud Guard */}
      {activeTab === 'AFFILIATE_PROGRAM' && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void callBffAction('REGISTER_AFFILIATE', {
                  partnerNameFa: affNameFa,
                  affiliateCode: affCode,
                  mobile: affMobile,
                  nationalCode: affNationalCode,
                  shebaNumber: affSheba,
                  channelTitleFa: affChannelFa,
                  commissionPercent: affCommissionPct,
                });
              }}
              className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-slate-900">
                تعریف بازاریاب و صدور لینک اختصاصی همکاری در فروش
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    نام همکار فروش
                  </label>
                  <input
                    value={affNameFa}
                    onChange={(e) => setAffNameFa(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    کد رفرال اختصاصی (لاتین)
                  </label>
                  <input
                    value={affCode}
                    onChange={(e) => setAffCode(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    موبایل بازاریاب (گارد خودخریدی)
                  </label>
                  <input
                    value={affMobile}
                    onChange={(e) => setAffMobile(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    کد ملی ۱۰ رقمی بازاریاب
                  </label>
                  <input
                    value={affNationalCode}
                    onChange={(e) => setAffNationalCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    رسانه معرفی
                  </label>
                  <input
                    value={affChannelFa}
                    onChange={(e) => setAffChannelFa(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    نرخ پورسانت (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={affCommissionPct}
                    onChange={(e) => setAffCommissionPct(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    شماره شبا تسویه پورسانت
                  </label>
                  <input
                    value={affSheba}
                    onChange={(e) => setAffSheba(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Users className="w-4 h-4" />
                ایجاد همکار فروش و لینک Affiliate
              </button>
            </form>

            {/* Affiliate Conversion & Fraud Guard Tester */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void callBffAction('RECORD_AFFILIATE_CONVERSION', {
                  affiliateCode: convAffCode,
                  orderNumber: convOrderNumber,
                  buyerMobile: convBuyerMobile,
                  orderNetAmountToman: convNetAmount,
                });
              }}
              className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-slate-900">
                ثبت تبدیل سفارش با کد Affiliate و بررسی ضدخودخریدی
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    کد همکار فروش
                  </label>
                  <select
                    value={convAffCode}
                    onChange={(e) => setConvAffCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  >
                    {data.affiliates.map((a) => (
                      <option key={a.affiliateCode} value={a.affiliateCode}>
                        {a.affiliateCode} — {a.partnerNameFa} ({a.commissionPercent}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    شماره سفارش
                  </label>
                  <input
                    value={convOrderNumber}
                    onChange={(e) => setConvOrderNumber(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    موبایل خریدار (برای تست خودخریدی موبایل همکار وارد کنید)
                  </label>
                  <input
                    value={convBuyerMobile}
                    onChange={(e) => setConvBuyerMobile(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    مبلغ خالص سفارش (تومان)
                  </label>
                  <input
                    type="number"
                    min={10000}
                    value={convNetAmount}
                    onChange={(e) => setConvNetAmount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                محاسبه پورسانت و اجرای گارد ضدتقلب
              </button>
            </form>
          </div>

          {/* Affiliate Partners List */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.affiliates.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-extrabold bg-slate-900 text-white px-2.5 py-1 rounded-lg">
                      {a.affiliateCode}
                    </span>
                    <span className="mr-2 font-bold text-xs text-slate-900">
                      {a.partnerNameFa}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-emerald-700">
                    پورسانت {a.commissionPercent}%
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">
                  {a.channelTitleFa} — کلیک: {a.clicksCount} | تبدیل سفارش:{' '}
                  {a.conversionsCount} | کل درآمد: {formatToman(a.totalEarnedToman)} تومان
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                  <code dir="ltr" className="text-[11px] text-slate-700 truncate">
                    {a.referralLinkSample}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(a.affiliateCode, a.referralLinkSample)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedCode === a.affiliateCode ? 'کپی شد' : 'کپی لینک'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Affiliate Commission Events */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="min-w-full text-xs text-right">
              <thead className="bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th className="px-3 py-3">رویداد / کد همکار</th>
                  <th className="px-3 py-3">سفارش / خریدار</th>
                  <th className="px-3 py-3">پورسانت (تومان)</th>
                  <th className="px-3 py-3">گارد ضدخودخریدی</th>
                  <th className="px-3 py-3">وضعیت پرداخت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white tabular-nums">
                {data.affiliateEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <div className="font-mono font-bold text-slate-900">
                        {ev.eventCode} ({ev.affiliateCode})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ev.partnerNameFa}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-mono font-bold">{ev.orderNumber}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {ev.buyerMobile}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-extrabold text-emerald-700">
                      {formatToman(ev.commissionAmountToman)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-lg px-2 py-1 text-[11px] font-bold ${
                          ev.fraudCheckStatus === 'BLOCKED_SELF_REFERRAL'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {ev.fraudCheckStatus === 'BLOCKED_SELF_REFERRAL'
                          ? 'مسدود (تقلب خودخریدی)'
                          : 'تاییدشده'}
                      </span>
                      <div className="text-[10px] text-slate-500 mt-1">
                        {ev.noteFa}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {ev.payoutStatus === 'APPROVED_PAYABLE' ? (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            void callBffAction('PAYOUT_AFFILIATE_EVENT', {
                              eventId: ev.id,
                            })
                          }
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          پرداخت شبا پورسانت
                        </button>
                      ) : (
                        <span className="text-[11px] font-bold text-slate-700">
                          {AFFILIATE_PAYOUT_LABELS_FA[ev.payoutStatus]}{' '}
                          {ev.payoutReferenceCode
                            ? `(${ev.payoutReferenceCode})`
                            : ''}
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

      {/* TAB 4: Mobile App Readiness */}
      {activeTab === 'MOBILE_READINESS' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void callBffAction('UPDATE_MOBILE_CONFIG', {
                androidLatestVersion: androidLatest,
                androidMinSupportedVersion: androidMin,
                iosLatestVersion: iosLatest,
                iosMinSupportedVersion: iosMin,
                deepLinkScheme,
                universalLinkDomain: universalDomain,
                mobileApiEnabled,
                pushNotificationsEnabled: pushEnabled,
                forceUpdateMessageFa: forceUpdateMsg,
              });
            }}
            className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-3"
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              پیکربندی API اپلیکیشن موبایل (Android / iOS) و دیپ‌لینک
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  آخرین نسخه Android
                </label>
                <input
                  value={androidLatest}
                  onChange={(e) => setAndroidLatest(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  حداقل نسخه مجاز Android
                </label>
                <input
                  value={androidMin}
                  onChange={(e) => setAndroidMin(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  آخرین نسخه iOS
                </label>
                <input
                  value={iosLatest}
                  onChange={(e) => setIosLatest(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  حداقل نسخه مجاز iOS
                </label>
                <input
                  value={iosMin}
                  onChange={(e) => setIosMin(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  اسکیمای Deep Link
                </label>
                <input
                  value={deepLinkScheme}
                  onChange={(e) => setDeepLinkScheme(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  دامنه Universal Links
                </label>
                <input
                  value={universalDomain}
                  onChange={(e) => setUniversalDomain(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  پیام اجباری به‌روزرسانی اپلیکیشن
                </label>
                <input
                  value={forceUpdateMsg}
                  onChange={(e) => setForceUpdateMsg(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mobileApiEnabled}
                  onChange={(e) => setMobileApiEnabled(e.target.checked)}
                />
                API موبایل فعال باشد
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pushEnabled}
                  onChange={(e) => setPushEnabled(e.target.checked)}
                />
                اعلان Push Notifications فعال باشد
              </label>
            </div>
            <div className="text-[11px] text-slate-500">
              آخرین بروزرسانی: {formatJalaliDateTime(data.mobileConfig.updatedAt)}
            </div>
            <button
              type="submit"
              disabled={busyAction !== null}
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              ذخیره تنظیمات موبایل
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                تست زنده اندپوینت موبایل (Bootstrap API v1)
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleTestMobileBootstrap('1.4.0')}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  تست نسخه 1.4.0 (عادی)
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestMobileBootstrap('1.0.0')}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
                >
                  تست نسخه 1.0.0 (آپدیت اجباری)
                </button>
              </div>
            </div>
            <pre
              dir="ltr"
              className="rounded-xl bg-slate-950 text-sky-300 p-4 text-[11px] font-mono overflow-auto max-h-80"
            >
              {mobilePreviewJson
                ? JSON.stringify(mobilePreviewJson, null, 2)
                : '// برای مشاهده خروجی سبک JSON ویژه اپلیکیشن موبایل (همراه با بررسی نسخه، دیپ‌لینک، فروشندگان فعال و کد Affiliate)، یکی از دکمه‌های بالا را بزنید.'}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
