'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Building2,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Layers,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import {
  B2B_STATUS_LABELS_FA,
  B2B_TIER_LABELS_FA,
  BNPL_GATEWAY_CATALOG,
  computeBnplSchedule,
  computeTieredWholesalePrice,
  type B2bPaymentMode,
  type B2bProformaRecord,
  type B2bTierLevel,
  type B2bVerificationStatus,
  type BnplGatewayCode,
  type BundlePricingMode,
  type ChapterFourteenSnapshot,
} from '../lib/b2b/b2b-bundle-bnpl-engine.ts';

interface ChapterFourteenHubProps {
  initialData: ChapterFourteenSnapshot | null;
}

type ChapterFourteenTabKey =
  | 'PARTNERS_PROFORMA'
  | 'TIERED_PRICING'
  | 'BUNDLES_KITS'
  | 'BNPL_CREDIT';

const STAFF_OPERATORS = [
  { uid: 'STAFF-SUPER-01', labelFa: 'مدیرکل (SUPER_ADMIN) — دسترسی کامل' },
  {
    uid: 'STAFF-B2B-01',
    labelFa: 'مدیر فروش عمده (B2B_MANAGER) — همکاران و پله قیمت',
  },
  {
    uid: 'STAFF-FIN-01',
    labelFa: 'کارشناس مالی (FINANCE_SPECIALIST) — اقساط و اعتبار',
  },
  {
    uid: 'STAFF-CONTENT-01',
    labelFa: 'مدیر کاتالوگ (CONTENT_MANAGER) — ساخت بسته‌های ترکیبی',
  },
  {
    uid: 'STAFF-WH-TOOLS-01',
    labelFa: 'مدیر انبار (WAREHOUSE_MANAGER) — کسر اتمیک بسته',
  },
  {
    uid: 'STAFF-SUPPORT-01',
    labelFa: 'کارشناس پشتیبانی (SUPPORT_RMA) — تست مسدودیت ۴۰۳',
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

export default function ChapterFourteenB2bBundleBnplHub({
  initialData,
}: ChapterFourteenHubProps) {
  const [data, setData] = useState<ChapterFourteenSnapshot | null>(initialData);
  const [activeTab, setActiveTab] =
    useState<ChapterFourteenTabKey>('PARTNERS_PROFORMA');
  const [actorUid, setActorUid] = useState<string>('STAFF-SUPER-01');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Tab 1: Partners & Proforma state
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerFilter, setPartnerFilter] = useState<
    'ALL' | B2bVerificationStatus
  >('ALL');
  const [newPartnerForm, setNewPartnerForm] = useState({
    companyNameFa: '',
    contactNameFa: '',
    mobilePhone: '09121112233',
    nationalId: '0921849301',
    economicCode: '',
    shebaNumber: 'IR640170000000109283746501',
    guildLicenseCode: 'GLD-1404-900',
    tierLevel: 'SILVER' as B2bTierLevel,
    creditLimitToman: '200000000',
    creditTermDays: '30',
    notesFa: '',
  });
  const [creditEdits, setCreditEdits] = useState<Record<string, string>>({});
  const [proformaDraft, setProformaDraft] = useState<{
    partnerCode: string;
    variantId: number;
    qty: string;
    paymentMode: B2bPaymentMode;
    notesFa: string;
  }>({
    partnerCode: initialData?.partners[0]?.partnerCode || 'B2B-1404-101',
    variantId: initialData?.variantStocks[0]?.variantId || 1,
    qty: '10',
    paymentMode: 'INTERNAL_B2B_CREDIT',
    notesFa: '',
  });
  const [printableProforma, setPrintableProforma] =
    useState<B2bProformaRecord | null>(null);

  // Tab 2: Tiered pricing simulator & builder
  const [simVariantId, setSimVariantId] = useState<number>(
    initialData?.variantStocks[0]?.variantId || 1
  );
  const [simPartnerTier, setSimPartnerTier] = useState<B2bTierLevel>('GOLD');
  const [simQty, setSimQty] = useState<number>(10);
  const [newTierForm, setNewTierForm] = useState({
    variantId: initialData?.variantStocks[0]?.variantId || 1,
    minQty: '20',
    maxQty: '',
    discountPercent: '14',
    overrideUnitPriceToman: '0',
    floorMarginPercent: '10',
  });

  // Tab 3: Bundles / Kits
  const [bundleOrderForm, setBundleOrderForm] = useState({
    bundleCode: initialData?.bundles[0]?.bundleCode || 'BND-1404-PROKIT',
    quantity: '1',
    customerNameFa: 'پیمانکار تاسیسات خاوران',
    paymentMode: 'CASH_TRANSFER' as B2bPaymentMode,
    partnerCode: initialData?.partners[0]?.partnerCode || 'B2B-1404-101',
    gatewayCode: 'SNAPP_PAY' as BnplGatewayCode,
  });
  const [newBundleForm, setNewBundleForm] = useState({
    titleFa: '',
    categoryFa: 'کیت‌های ترکیبی ویژه',
    descriptionFa: '',
    pricingMode: 'SUM_MINUS_PERCENT' as BundlePricingMode,
    bundleDiscountPercent: '8',
    fixedBundlePriceToman: '0',
    item1VariantId: 1,
    item1Qty: '1',
    item2VariantId: 3,
    item2Qty: '1',
  });

  // Tab 4: BNPL & Credit Ledger
  const [bnplForm, setBnplForm] = useState({
    gatewayCode: 'SNAPP_PAY' as BnplGatewayCode,
    partnerCode: initialData?.partners[0]?.partnerCode || 'B2B-1404-101',
    customerNameFa: 'مهندس آرش فرهادی',
    referenceCode: 'ORD-BNPL-1404',
    totalAmountToman: '24000000',
    downPaymentPercent: '25',
    installmentsCount: '4',
  });

  async function refreshSnapshot() {
    setBusyAction('REFRESH');
    try {
      const res = await fetch('/api/bff/b2b-bnpl', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در بروزرسانی داده‌های فصل ۱۴.');
      }
      setData(json.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در دریافت داده‌ها.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function callBff(
    actionName: string,
    payload: Record<string, unknown>
  ): Promise<boolean> {
    setBusyAction(actionName);
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/b2b-bnpl', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: actionName,
          actorUid,
          ...payload,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در اجرای عملیات.');
      }
      if (json.data) {
        setData(json.data);
      }
      if (actionName === 'DOWNLOAD_CH14_EXCEL' && json.excelXml && json.fileName) {
        triggerExcelDownload(json.fileName, json.excelXml);
      }
      setFeedback({
        type: 'success',
        text: json.message || 'عملیات با موفقیت انجام شد.',
      });
      return true;
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطای نامشخص رخ داد.',
      });
      return false;
    } finally {
      setBusyAction(null);
    }
  }

  const filteredPartners = useMemo(() => {
    const list = data?.partners ?? [];
    const q = partnerSearch.trim().toLowerCase();
    return list.filter((p) => {
      if (partnerFilter !== 'ALL' && p.verificationStatus !== partnerFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.companyNameFa.toLowerCase().includes(q) ||
        p.contactNameFa.toLowerCase().includes(q) ||
        p.partnerCode.toLowerCase().includes(q) ||
        p.mobilePhone.includes(q)
      );
    });
  }, [data?.partners, partnerSearch, partnerFilter]);

  const approvedPartnersCount = useMemo(
    () =>
      (data?.partners ?? []).filter((p) => p.verificationStatus === 'APPROVED')
        .length,
    [data?.partners]
  );

  const totalCreditLimit = useMemo(
    () =>
      (data?.partners ?? []).reduce((s, p) => s + p.creditLimitToman, 0),
    [data?.partners]
  );

  const totalCreditUsed = useMemo(
    () => (data?.partners ?? []).reduce((s, p) => s + p.creditUsedToman, 0),
    [data?.partners]
  );

  const totalSellableBundles = useMemo(
    () =>
      (data?.bundles ?? []).reduce((s, b) => s + b.sellableBundleQty, 0),
    [data?.bundles]
  );

  const totalBnplFinanced = useMemo(
    () =>
      (data?.bnplTransactions ?? []).reduce(
        (s, tx) => s + tx.financedAmountToman,
        0
      ),
    [data?.bnplTransactions]
  );

  const simVariant = useMemo(
    () =>
      (data?.variantStocks ?? []).find((v) => v.variantId === simVariantId) ||
      data?.variantStocks[0],
    [data?.variantStocks, simVariantId]
  );

  const simResult = useMemo(() => {
    if (!simVariant) return null;
    const tiers = (data?.priceTiers ?? []).filter(
      (t) => t.variantId === simVariant.variantId
    );
    return computeTieredWholesalePrice({
      retailPriceToman: simVariant.retailPriceToman,
      replacementCostToman: simVariant.replacementCostToman,
      quantity: Math.max(1, simQty),
      tiers,
      partnerTierLevel: simPartnerTier,
    });
  }, [simVariant, data?.priceTiers, simQty, simPartnerTier]);

  const bnplPreview = useMemo(() => {
    const gw = BNPL_GATEWAY_CATALOG[bnplForm.gatewayCode];
    return computeBnplSchedule({
      totalAmountToman: Number(bnplForm.totalAmountToman) || 1000000,
      downPaymentPercent: Number(bnplForm.downPaymentPercent) || 0,
      installmentsCount: Number(bnplForm.installmentsCount) || 1,
      feePercentTenths: gw.defaultFeePercentTenths,
    });
  }, [bnplForm]);

  const proformaPreview = useMemo(() => {
    const v = (data?.variantStocks ?? []).find(
      (x) => x.variantId === proformaDraft.variantId
    );
    const partner = (data?.partners ?? []).find(
      (p) => p.partnerCode === proformaDraft.partnerCode
    );
    if (!v) return null;
    const tiers = (data?.priceTiers ?? []).filter(
      (t) => t.variantId === v.variantId
    );
    return computeTieredWholesalePrice({
      retailPriceToman: v.retailPriceToman,
      replacementCostToman: v.replacementCostToman,
      quantity: Math.max(1, Number(proformaDraft.qty) || 1),
      tiers,
      partnerTierLevel: partner?.tierLevel ?? 'BRONZE',
    });
  }, [data?.variantStocks, data?.partners, data?.priceTiers, proformaDraft]);

  const selectedBundleForOrder = useMemo(
    () =>
      (data?.bundles ?? []).find(
        (b) => b.bundleCode === bundleOrderForm.bundleCode
      ) || data?.bundles[0],
    [data?.bundles, bundleOrderForm.bundleCode]
  );

  if (!data) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 text-right">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-slate-600">
            داده‌های فصل ۱۴ هنوز بارگذاری نشده است.
          </p>
          <button
            type="button"
            onClick={refreshSnapshot}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-4 w-4" />
            <span>بارگذاری مجدد</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6 text-right"
    >
      {/* Header Zone */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>فصل ۱۴</span>
            <span aria-hidden="true">·</span>
            <span>فروش عمده B2B</span>
            <span aria-hidden="true">·</span>
            <span>بسته‌های ترکیبی (Bundle/Kit)</span>
            <span aria-hidden="true">·</span>
            <span>درگاه‌های اعتباری (BNPL)</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            مرکز فروش همکاری B2B، قیمت پلکانی، کیت‌های ترکیبی و پرداخت اقساطی
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <span className="whitespace-nowrap">اپراتور فعال (RBAC):</span>
            <select
              value={actorUid}
              onChange={(e) => setActorUid(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {STAFF_OPERATORS.map((op) => (
                <option key={op.uid} value={op.uid}>
                  {op.labelFa}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={refreshSnapshot}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${busyAction === 'REFRESH' ? 'animate-spin' : ''}`}
            />
            <span>همگام‌سازی</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-700 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 4 KPI Strip (Single-level flat border, tabular-nums) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>همکاران تاییدشده B2B</span>
            <Building2 className="h-4 w-4 text-slate-500" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {approvedPartnersCount} / {data.partners.length}
          </p>
          <p className="text-[11px] text-slate-500">
            پیش‌فاکتورهای فعال: {data.proformas.length} سند
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>سقف اعتبار مصوب / مصرفی</span>
            <ShieldCheck className="h-4 w-4 text-blue-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatToman(totalCreditLimit)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            بدهی اعتباری فعال: {formatToman(totalCreditUsed)} تومان
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>موجودی آماده کیت‌های ترکیبی</span>
            <Boxes className="h-4 w-4 text-slate-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {totalSellableBundles} ست
          </p>
          <p className="text-[11px] text-slate-500">
            در {data.bundles.length} پکیج فعال با کسر اتمیک اجزا
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>تعهدات اقساطی BNPL و اعتباری</span>
            <CreditCard className="h-4 w-4 text-slate-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatToman(totalBnplFinanced)}
          </p>
          <p className="text-[11px] text-slate-500">
            در {data.bnplTransactions.length} پرونده اعتباری فعال
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('PARTNERS_PROFORMA')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'PARTNERS_PROFORMA'
              ? 'bg-white text-blue-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>همکاران B2B و پیش‌فاکتور</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('TIERED_PRICING')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'TIERED_PRICING'
              ? 'bg-white text-blue-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>قیمت پلکانی و نگهبان کف سود</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('BUNDLES_KITS')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'BUNDLES_KITS'
              ? 'bg-white text-blue-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>بسته‌های ترکیبی (Bundle/Kit)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('BNPL_CREDIT')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'BNPL_CREDIT'
              ? 'bg-white text-blue-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          <span>درگاه‌های BNPL و دفترچه اعتبار</span>
        </button>
      </div>

      {/* TAB 1: PARTNERS & PROFORMA */}
      {activeTab === 'PARTNERS_PROFORMA' && (
        <div className="space-y-6">
          {/* Filter + Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={partnerSearch}
                onChange={(e) => setPartnerSearch(e.target.value)}
                placeholder="جستجوی نام شرکت، رابط، کد همکار یا موبایل..."
                className="w-full rounded-lg border border-slate-300 bg-white pr-9 pl-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { k: 'ALL', l: 'همه' },
                  { k: 'APPROVED', l: 'تاییدشده' },
                  { k: 'PENDING', l: 'در انتظار' },
                  { k: 'SUSPENDED', l: 'تعلیق' },
                ] as const
              ).map((f) => (
                <button
                  key={f.k}
                  type="button"
                  onClick={() => setPartnerFilter(f.k)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    partnerFilter === f.k
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.l}
                </button>
              ))}
            </div>
          </div>

          {/* Partners Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">کد و شرکت همکار</th>
                  <th className="px-3 py-2.5 font-semibold">احراز هویت و شبا</th>
                  <th className="px-3 py-2.5 font-semibold">سطح / وضعیت</th>
                  <th className="px-3 py-2.5 font-semibold">سقف اعتبار (تومان)</th>
                  <th className="px-3 py-2.5 font-semibold">مانده آزاد</th>
                  <th className="px-3 py-2.5 font-semibold">اقدام مدیریتی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredPartners.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      همکاری با فیلتر فعلی یافت نشد.
                    </td>
                  </tr>
                ) : (
                  filteredPartners.map((p) => {
                    const draftLimit =
                      creditEdits[p.partnerCode] ?? String(p.creditLimitToman);
                    return (
                      <tr key={p.partnerCode} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3 align-top">
                          <div className="font-semibold text-slate-900">
                            {p.companyNameFa}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {p.partnerCode} · {p.contactNameFa} · {p.mobilePhone}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top font-mono text-[11px] text-slate-600 tabular-nums">
                          <div>کد/شناسه ملی: {p.nationalId}</div>
                          <div>شبا: {p.shebaNumber}</div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="font-medium text-slate-800">
                            {B2B_TIER_LABELS_FA[p.tierLevel]}
                          </div>
                          <div
                            className={`text-[11px] font-semibold mt-0.5 ${
                              p.verificationStatus === 'APPROVED'
                                ? 'text-emerald-700'
                                : p.verificationStatus === 'SUSPENDED'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {B2B_STATUS_LABELS_FA[p.verificationStatus]}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <input
                            type="number"
                            min={0}
                            step={1000000}
                            value={draftLimit}
                            onChange={(e) =>
                              setCreditEdits((prev) => ({
                                ...prev,
                                [p.partnerCode]: e.target.value,
                              }))
                            }
                            className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-3 align-top font-mono tabular-nums text-slate-900">
                          <div className="font-semibold">
                            {formatToman(p.creditAvailableToman)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            مصرفی: {formatToman(p.creditUsedToman)}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() =>
                                callBff('VERIFY_B2B_PARTNER', {
                                  verification: {
                                    partnerCode: p.partnerCode,
                                    verificationStatus: 'APPROVED',
                                    tierLevel: p.tierLevel,
                                    creditLimitToman:
                                      Number(draftLimit) || p.creditLimitToman,
                                    creditTermDays: p.creditTermDays,
                                    notesFa: p.notesFa,
                                  },
                                })
                              }
                              className="rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              تایید و ذخیره اعتبار
                            </button>
                            {p.verificationStatus !== 'SUSPENDED' && (
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() =>
                                  callBff('VERIFY_B2B_PARTNER', {
                                    verification: {
                                      partnerCode: p.partnerCode,
                                      verificationStatus: 'SUSPENDED',
                                      tierLevel: p.tierLevel,
                                      creditLimitToman: p.creditLimitToman,
                                      creditTermDays: p.creditTermDays,
                                      notesFa: p.notesFa,
                                    },
                                  })
                                }
                                className="rounded-lg border border-red-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                تعلیق
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* 2-Column Action Area: Register New Partner + Issue B2B Proforma */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Register B2B Partner */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await callBff('UPSERT_B2B_PARTNER', {
                  partner: {
                    companyNameFa: newPartnerForm.companyNameFa,
                    contactNameFa: newPartnerForm.contactNameFa,
                    mobilePhone: newPartnerForm.mobilePhone,
                    nationalId: newPartnerForm.nationalId,
                    economicCode: newPartnerForm.economicCode,
                    shebaNumber: newPartnerForm.shebaNumber,
                    guildLicenseCode: newPartnerForm.guildLicenseCode,
                    tierLevel: newPartnerForm.tierLevel,
                    creditLimitToman:
                      Number(newPartnerForm.creditLimitToman) || 0,
                    creditTermDays:
                      Number(newPartnerForm.creditTermDays) || 30,
                    notesFa: newPartnerForm.notesFa,
                  },
                });
                if (ok) {
                  setNewPartnerForm((prev) => ({
                    ...prev,
                    companyNameFa: '',
                    contactNameFa: '',
                    notesFa: '',
                  }));
                }
              }}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-slate-900">
                ثبت پرونده همکار تجاری جدید (B2B)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-600">نام شرکت / فروشگاه</span>
                  <input
                    required
                    value={newPartnerForm.companyNameFa}
                    onChange={(e) =>
                      setNewPartnerForm((p) => ({
                        ...p,
                        companyNameFa: e.target.value,
                      }))
                    }
                    placeholder="مثلاً: ابزار صنعتی کاوه"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">نام رابط مجاز</span>
                  <input
                    required
                    value={newPartnerForm.contactNameFa}
                    onChange={(e) =>
                      setNewPartnerForm((p) => ({
                        ...p,
                        contactNameFa: e.target.value,
                      }))
                    }
                    placeholder="مثلاً: مهندس علی کریمی"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">موبایل (۱۱ رقم)</span>
                  <input
                    required
                    value={newPartnerForm.mobilePhone}
                    onChange={(e) =>
                      setNewPartnerForm((p) => ({
                        ...p,
                        mobilePhone: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">کد/شناسه ملی</span>
                  <input
                    required
                    value={newPartnerForm.nationalId}
                    onChange={(e) =>
                      setNewPartnerForm((p) => ({
                        ...p,
                        nationalId: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600">شماره شبا (IR + ۲۴ رقم)</span>
                  <input
                    required
                    value={newPartnerForm.shebaNumber}
                    onChange={(e) =>
                      setNewPartnerForm((p) => ({
                        ...p,
                        shebaNumber: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">سطح همکاری</span>
                  <select
                    value={newPartnerForm.tierLevel}
                    onChange={(e) =>
                      setNewPartnerForm((p) => ({
                        ...p,
                        tierLevel: e.target.value as B2bTierLevel,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    <option value="BRONZE">برنزی</option>
                    <option value="SILVER">نقره‌ای</option>
                    <option value="GOLD">طلایی</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">سقف اعتبار پیشنهادی (تومان)</span>
                  <input
                    type="number"
                    min={0}
                    step={1000000}
                    value={newPartnerForm.creditLimitToman}
                    onChange={(e) =>
                      setNewPartnerForm((p) => ({
                        ...p,
                        creditLimitToman: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>ثبت همکار در صف تایید</span>
              </button>
            </form>

            {/* Proforma Builder */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                callBff('CREATE_B2B_PROFORMA', {
                  proforma: {
                    partnerCode: proformaDraft.partnerCode,
                    paymentMode: proformaDraft.paymentMode,
                    notesFa: proformaDraft.notesFa,
                    items: [
                      {
                        variantId: proformaDraft.variantId,
                        qty: Math.max(1, Number(proformaDraft.qty) || 1),
                      },
                    ],
                  },
                });
              }}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-slate-900">
                صدور پیش‌فاکتور رسمی B2B با قیمت پلکانی زنده
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600">همکار تجاری تاییدشده</span>
                  <select
                    value={proformaDraft.partnerCode}
                    onChange={(e) =>
                      setProformaDraft((p) => ({
                        ...p,
                        partnerCode: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {data.partners.map((p) => (
                      <option key={p.partnerCode} value={p.partnerCode}>
                        {p.companyNameFa} ({B2B_STATUS_LABELS_FA[p.verificationStatus]})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600">محصول عمده</span>
                  <select
                    value={proformaDraft.variantId}
                    onChange={(e) =>
                      setProformaDraft((p) => ({
                        ...p,
                        variantId: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {data.variantStocks.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.sku} — {v.titleFa}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">تعداد درخواستی</span>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={proformaDraft.qty}
                    onChange={(e) =>
                      setProformaDraft((p) => ({ ...p, qty: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">نحوه تسویه</span>
                  <select
                    value={proformaDraft.paymentMode}
                    onChange={(e) =>
                      setProformaDraft((p) => ({
                        ...p,
                        paymentMode: e.target.value as B2bPaymentMode,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    <option value="INTERNAL_B2B_CREDIT">خط اعتبار داخلی B2B</option>
                    <option value="CASH_TRANSFER">واریز نقدی / شبا</option>
                    <option value="BNPL_INSTALLMENT">درگاه اقساطی BNPL</option>
                  </select>
                </label>
              </div>

              {proformaPreview && (
                <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1 tabular-nums">
                  <div className="flex justify-between text-slate-600">
                    <span>قیمت واحد عمده (با تخفیف {proformaPreview.effectiveDiscountPercent}٪):</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatToman(proformaPreview.unitWholesalePriceToman)} تومان
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-900 font-bold">
                    <span>جمع قابل پرداخت پیش‌فاکتور:</span>
                    <span className="font-mono text-blue-700">
                      {formatToman(proformaPreview.lineTotalToman)} تومان
                    </span>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>صدور پیش‌فاکتور B2B</span>
              </button>
            </form>
          </div>

          {/* Proforma Invoices List + Inline Printable View */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              پیش‌فاکتورهای صادرشده همکاران ({data.proformas.length})
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">شماره پیش‌فاکتور</th>
                    <th className="px-3 py-2.5 font-semibold">شرکت همکار</th>
                    <th className="px-3 py-2.5 font-semibold">جمع خالص عمده</th>
                    <th className="px-3 py-2.5 font-semibold">تخفیف پلکانی</th>
                    <th className="px-3 py-2.5 font-semibold">اعتبار تا</th>
                    <th className="px-3 py-2.5 font-semibold">نمایش و چاپ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {data.proformas.map((pf) => (
                    <tr key={pf.proformaCode} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">
                        {pf.proformaCode}
                      </td>
                      <td className="px-3 py-2.5 text-slate-800">
                        {pf.companyNameFa}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold tabular-nums text-slate-900">
                        {formatToman(pf.totalWholesaleToman)} تومان
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-emerald-700">
                        {formatToman(pf.totalDiscountToman)} تومان
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-600">
                        {pf.validUntilJalaliFa}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setPrintableProforma(pf)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>پیش‌نمایش چاپی</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {printableProforma && (
              <div className="rounded-xl border border-slate-300 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      پیش‌فاکتور رسمی فروش عمده — {printableProforma.proformaCode}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      خریدار: {printableProforma.companyNameFa} · اعتبار تا:{' '}
                      {printableProforma.validUntilJalaliFa}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>چاپ سند</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintableProforma(null)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      بستن
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">کالا</th>
                      <th className="px-3 py-2">تعداد</th>
                      <th className="px-3 py-2">قیمت واحد خرده</th>
                      <th className="px-3 py-2">قیمت واحد عمده</th>
                      <th className="px-3 py-2">جمع ردیف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {printableProforma.itemsJson.map((it) => (
                      <tr key={it.sku}>
                        <td className="px-3 py-2">{it.titleFa}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{it.qty}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">
                          {formatToman(it.retailUnitPriceToman)}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums font-semibold">
                          {formatToman(it.wholesaleUnitPriceToman)}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums font-bold">
                          {formatToman(it.lineTotalToman)} تومان
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TIERED PRICING */}
      {activeTab === 'TIERED_PRICING' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Interactive Tier Calculator */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                شبیه‌ساز زنده قیمت پلکانی بر اساس تیراژ و سطح همکار
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1 sm:col-span-3">
                  <span className="text-slate-600">انتخاب کالا</span>
                  <select
                    value={simVariantId}
                    onChange={(e) => setSimVariantId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {data.variantStocks.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.sku} — {v.titleFa} ({formatToman(v.retailPriceToman)} تومان)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">سطح همکار</span>
                  <select
                    value={simPartnerTier}
                    onChange={(e) =>
                      setSimPartnerTier(e.target.value as B2bTierLevel)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    <option value="BRONZE">برنزی</option>
                    <option value="SILVER">نقره‌ای (+۱٪)</option>
                    <option value="GOLD">طلایی (+۲٪)</option>
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600">تیراژ سفارش: {simQty} عدد</span>
                  <input
                    type="range"
                    min={1}
                    max={40}
                    value={simQty}
                    onChange={(e) => setSimQty(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </label>
              </div>

              {simResult && simVariant && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-600">قیمت تک‌فروشی وب‌سایت:</span>
                    <span className="font-mono text-slate-900">
                      {formatToman(simVariant.retailPriceToman)} تومان
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">قیمت واحد همکار در این پله:</span>
                    <span className="font-mono font-bold text-blue-700">
                      {formatToman(simResult.unitWholesalePriceToman)} تومان ({simResult.effectiveDiscountPercent}٪ تخفیف)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">کف قیمت مجاز (بهای جایگزینی + حاشیه ایمن):</span>
                    <span className="font-mono text-slate-700">
                      {formatToman(simResult.floorPriceToman)} تومان
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">حاشیه سود واقعی واحد:</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      {simResult.unitMarginPercent}٪
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 font-bold">
                    <span className="text-slate-900">صرفه‌جویی کل همکار روی {simQty} عدد:</span>
                    <span className="font-mono text-emerald-700">
                      {formatToman(simResult.totalSavingsToman)} تومان
                    </span>
                  </div>
                  {simResult.floorGuardTriggered && (
                    <div className="flex items-center gap-1.5 text-amber-700 pt-1">
                      <Lock className="h-3.5 w-3.5" />
                      <span>قفل کف سود فعال شد؛ قیمت روی حداقل مجاز نگه داشته شد.</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Add / Update Price Tier */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                callBff('UPSERT_B2B_PRICE_TIER', {
                  tier: {
                    variantId: Number(newTierForm.variantId),
                    minQty: Math.max(1, Number(newTierForm.minQty) || 1),
                    maxQty: newTierForm.maxQty.trim()
                      ? Number(newTierForm.maxQty)
                      : null,
                    discountPercent: Number(newTierForm.discountPercent) || 0,
                    overrideUnitPriceToman:
                      Number(newTierForm.overrideUnitPriceToman) || 0,
                    floorMarginPercent:
                      Number(newTierForm.floorMarginPercent) || 10,
                    isActive: true,
                  },
                });
              }}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-slate-900">
                تعریف یا ویرایش پله قیمتی جدید
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600">تنوع محصول</span>
                  <select
                    value={newTierForm.variantId}
                    onChange={(e) =>
                      setNewTierForm((p) => ({
                        ...p,
                        variantId: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {data.variantStocks.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.sku} — {v.titleFa}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">حداقل تعداد پله</span>
                  <input
                    type="number"
                    min={1}
                    value={newTierForm.minQty}
                    onChange={(e) =>
                      setNewTierForm((p) => ({ ...p, minQty: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">حداکثر تعداد (خالی = نامحدود)</span>
                  <input
                    type="number"
                    min={1}
                    value={newTierForm.maxQty}
                    onChange={(e) =>
                      setNewTierForm((p) => ({ ...p, maxQty: e.target.value }))
                    }
                    placeholder="نامحدود"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">درصد تخفیف پلکانی</span>
                  <input
                    type="number"
                    min={0}
                    max={45}
                    step={0.5}
                    value={newTierForm.discountPercent}
                    onChange={(e) =>
                      setNewTierForm((p) => ({
                        ...p,
                        discountPercent: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">حداقل کف سود مجاز (٪)</span>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    value={newTierForm.floorMarginPercent}
                    onChange={(e) =>
                      setNewTierForm((p) => ({
                        ...p,
                        floorMarginPercent: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>ثبت پله قیمتی</span>
              </button>
            </form>
          </div>

          {/* Active Tiers Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">کالا / SKU</th>
                  <th className="px-3 py-2.5 font-semibold">بازه تعداد</th>
                  <th className="px-3 py-2.5 font-semibold">تخفیف مصوب</th>
                  <th className="px-3 py-2.5 font-semibold">قیمت واحد محاسبه‌شده</th>
                  <th className="px-3 py-2.5 font-semibold">کف مجاز سود</th>
                  <th className="px-3 py-2.5 font-semibold">وضعیت قفل سود</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {data.priceTiers.map((t) => (
                  <tr key={`${t.sku}-${t.minQty}`} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-900">{t.productTitleFa}</div>
                      <div className="font-mono text-[11px] text-slate-500">{t.sku}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-slate-800">
                      {t.minQty} تا {t.maxQty ?? '∞'} عدد
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-blue-700 font-semibold">
                      {(t.discountPercentTenths / 10).toFixed(1)}٪
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums font-bold text-slate-900">
                      {formatToman(t.computedUnitPriceToman)} تومان
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600">
                      {formatToman(t.floorPriceToman)} ({t.floorMarginPercent}٪)
                    </td>
                    <td className="px-3 py-2.5 text-[11px] font-semibold">
                      {t.floorGuardTriggered ? (
                        <span className="text-amber-700">تنظیم روی کف سود</span>
                      ) : (
                        <span className="text-emerald-700">در محدوده ایمن سود</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BUNDLES / KITS */}
      {activeTab === 'BUNDLES_KITS' && (
        <div className="space-y-6">
          {/* Bundle Cards Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {data.bundles.map((bundle) => (
              <div
                key={bundle.bundleCode}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] text-slate-500 font-mono">
                      {bundle.bundleCode} · {bundle.categoryFa}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {bundle.titleFa}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {bundle.descriptionFa}
                    </p>
                  </div>
                  <div className="text-left shrink-0 tabular-nums">
                    <div className="text-lg font-bold font-mono text-blue-700">
                      {bundle.sellableBundleQty} ست
                    </div>
                    <div className="text-[11px] text-slate-500">موجودی زنده کیت</div>
                  </div>
                </div>

                {/* Component Breakdown Table */}
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-right text-[11px]">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-2.5 py-2">جزء سازنده</th>
                        <th className="px-2.5 py-2">ضریب در کیت</th>
                        <th className="px-2.5 py-2">موجودی انبار</th>
                        <th className="px-2.5 py-2">سقف ساخت از جزء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {bundle.items.map((it) => (
                        <tr
                          key={it.sku}
                          className={it.isBottleneck ? 'bg-amber-50/70' : ''}
                        >
                          <td className="px-2.5 py-2">
                            <span className="font-medium text-slate-900">
                              {it.titleFa}
                            </span>
                            <span className="block font-mono text-slate-500">
                              {it.sku}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 font-mono tabular-nums">
                            ×{it.qtyPerBundle}
                          </td>
                          <td className="px-2.5 py-2 font-mono tabular-nums">
                            {it.warehouseSellableTotal} عدد
                          </td>
                          <td className="px-2.5 py-2 font-mono tabular-nums font-semibold">
                            {it.maxBundlesFromItem} ست{' '}
                            {it.isBottleneck && (
                              <span className="text-amber-700">(گلوگاه)</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs tabular-nums">
                  <div className="text-slate-600">
                    جمع اجزا:{' '}
                    <span className="line-through font-mono">
                      {formatToman(bundle.sumRetailPriceToman)}
                    </span>{' '}
                    · صرفه‌جویی:{' '}
                    <span className="font-mono font-semibold text-emerald-700">
                      {formatToman(bundle.savingsToman)} تومان ({bundle.savingsPercent}٪)
                    </span>
                  </div>
                  <div className="text-sm font-bold font-mono text-slate-900">
                    {formatToman(bundle.finalBundlePriceToman)} تومان
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* 2-Column Bundle Execution + New Bundle Builder */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Execute Atomic Bundle Order */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                callBff('EXECUTE_BUNDLE_ORDER', {
                  order: {
                    bundleCode: bundleOrderForm.bundleCode,
                    quantity: Math.max(1, Number(bundleOrderForm.quantity) || 1),
                    customerNameFa: bundleOrderForm.customerNameFa,
                    paymentMode: bundleOrderForm.paymentMode,
                    partnerCode: bundleOrderForm.partnerCode,
                    gatewayCode: bundleOrderForm.gatewayCode,
                  },
                });
              }}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-slate-900">
                ثبت سفارش بسته ترکیبی با کسر اتمیک موجودی تمام اجزا
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600">انتخاب کیت</span>
                  <select
                    value={bundleOrderForm.bundleCode}
                    onChange={(e) =>
                      setBundleOrderForm((p) => ({
                        ...p,
                        bundleCode: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {data.bundles.map((b) => (
                      <option key={b.bundleCode} value={b.bundleCode}>
                        {b.titleFa} (موجود: {b.sellableBundleQty} ست)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">تعداد بسته</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(
                      1,
                      selectedBundleForOrder?.sellableBundleQty ?? 20
                    )}
                    value={bundleOrderForm.quantity}
                    onChange={(e) =>
                      setBundleOrderForm((p) => ({
                        ...p,
                        quantity: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">شیوه پرداخت</span>
                  <select
                    value={bundleOrderForm.paymentMode}
                    onChange={(e) =>
                      setBundleOrderForm((p) => ({
                        ...p,
                        paymentMode: e.target.value as B2bPaymentMode,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    <option value="CASH_TRANSFER">نقدی / درگاه شاپرک</option>
                    <option value="BNPL_INSTALLMENT">اقساطی BNPL (اسنپ‌پی/تارا/دیجی‌پی)</option>
                    <option value="INTERNAL_B2B_CREDIT">خط اعتبار داخلی همکار B2B</option>
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600">نام خریدار / همکار</span>
                  <input
                    required
                    value={bundleOrderForm.customerNameFa}
                    onChange={(e) =>
                      setBundleOrderForm((p) => ({
                        ...p,
                        customerNameFa: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>ثبت سفارش و کسر اتمیک انبار اجزا</span>
              </button>
            </form>

            {/* Create New Bundle */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await callBff('CREATE_PRODUCT_BUNDLE', {
                  bundle: {
                    titleFa: newBundleForm.titleFa,
                    categoryFa: newBundleForm.categoryFa,
                    descriptionFa: newBundleForm.descriptionFa,
                    pricingMode: newBundleForm.pricingMode,
                    bundleDiscountPercent:
                      Number(newBundleForm.bundleDiscountPercent) || 8,
                    fixedBundlePriceToman:
                      Number(newBundleForm.fixedBundlePriceToman) || 0,
                    items: [
                      {
                        variantId: Number(newBundleForm.item1VariantId),
                        qtyPerBundle: Math.max(
                          1,
                          Number(newBundleForm.item1Qty) || 1
                        ),
                      },
                      {
                        variantId: Number(newBundleForm.item2VariantId),
                        qtyPerBundle: Math.max(
                          1,
                          Number(newBundleForm.item2Qty) || 1
                        ),
                      },
                    ],
                  },
                });
                if (ok) {
                  setNewBundleForm((p) => ({
                    ...p,
                    titleFa: '',
                    descriptionFa: '',
                  }));
                }
              }}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-slate-900">
                ساخت بسته ترکیبی جدید (Bundle / Kit Builder)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600">عنوان بسته</span>
                  <input
                    required
                    value={newBundleForm.titleFa}
                    onChange={(e) =>
                      setNewBundleForm((p) => ({
                        ...p,
                        titleFa: e.target.value,
                      }))
                    }
                    placeholder="مثلاً: کیت ترکیبی ابزارآلات + کمپینگ"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600">توضیح کوتاه</span>
                  <input
                    required
                    value={newBundleForm.descriptionFa}
                    onChange={(e) =>
                      setNewBundleForm((p) => ({
                        ...p,
                        descriptionFa: e.target.value,
                      }))
                    }
                    placeholder="توضیح کاربرد و اقلام بسته..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">جزء اول</span>
                  <select
                    value={newBundleForm.item1VariantId}
                    onChange={(e) =>
                      setNewBundleForm((p) => ({
                        ...p,
                        item1VariantId: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {data.variantStocks.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.sku}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">تعداد جزء اول</span>
                  <input
                    type="number"
                    min={1}
                    value={newBundleForm.item1Qty}
                    onChange={(e) =>
                      setNewBundleForm((p) => ({
                        ...p,
                        item1Qty: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">جزء دوم</span>
                  <select
                    value={newBundleForm.item2VariantId}
                    onChange={(e) =>
                      setNewBundleForm((p) => ({
                        ...p,
                        item2VariantId: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  >
                    {data.variantStocks.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.sku}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600">تخفیف پکیج (٪)</span>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={newBundleForm.bundleDiscountPercent}
                    onChange={(e) =>
                      setNewBundleForm((p) => ({
                        ...p,
                        bundleDiscountPercent: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>ساخت بسته ترکیبی</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: BNPL & CREDIT LEDGER */}
      {activeTab === 'BNPL_CREDIT' && (
        <div className="space-y-6">
          {/* Gateway Connection Bar + RTL Excel Actions */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs flex-1">
              {(
                ['SNAPP_PAY', 'TARA', 'DIGIPAY', 'INTERNAL_B2B_CREDIT'] as const
              ).map((gw) => (
                <div
                  key={gw}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                >
                  <div className="font-semibold text-slate-900 truncate">
                    {BNPL_GATEWAY_CATALOG[gw].titleFa.split('(')[0].trim()}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {data.gatewayLiveStatus[gw]
                      ? 'اتصال زنده آماده'
                      : 'شبیه‌ساز کامل (کلید API تنظیم نشده)'}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  callBff('DOWNLOAD_CH14_EXCEL', {
                    reportType: 'B2B_CREDIT_AND_INSTALLMENTS',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                <span>اکسل اعتبار و اقساط</span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  callBff('DOWNLOAD_CH14_EXCEL', {
                    reportType: 'BUNDLE_STOCK_AND_PROFORMAS',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-blue-700" />
                <span>اکسل بسته‌ها و پیش‌فاکتور</span>
              </button>
            </div>
          </div>

          {/* New BNPL / Credit Checkout Form + Live Schedule Preview */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              callBff('CREATE_BNPL_OR_CREDIT_PAYMENT', {
                checkout: {
                  idempotencyKey: `UI-${bnplForm.gatewayCode}-${Date.now()}`,
                  referenceCode: bnplForm.referenceCode,
                  partnerCode:
                    bnplForm.gatewayCode === 'INTERNAL_B2B_CREDIT'
                      ? bnplForm.partnerCode
                      : undefined,
                  customerNameFa: bnplForm.customerNameFa,
                  gatewayCode: bnplForm.gatewayCode,
                  totalAmountToman: Number(bnplForm.totalAmountToman) || 1000000,
                  downPaymentPercent: Number(bnplForm.downPaymentPercent) || 0,
                  installmentsCount: Number(bnplForm.installmentsCount) || 4,
                },
              });
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900">
              ایجاد پرونده پرداخت اقساطی (اسنپ‌پی، تارا، دیجی‌پی یا اعتبار داخلی B2B)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-600">درگاه اعتباری</span>
                <select
                  value={bnplForm.gatewayCode}
                  onChange={(e) => {
                    const gw = e.target.value as BnplGatewayCode;
                    const meta = BNPL_GATEWAY_CATALOG[gw];
                    setBnplForm((p) => ({
                      ...p,
                      gatewayCode: gw,
                      downPaymentPercent: String(meta.defaultDownPaymentPercent),
                      installmentsCount: String(meta.defaultInstallments),
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                >
                  <option value="SNAPP_PAY">اسنپ‌پی (SnappPay)</option>
                  <option value="TARA">تارا (Tara)</option>
                  <option value="DIGIPAY">دیجی‌پی (DigiPay)</option>
                  <option value="INTERNAL_B2B_CREDIT">خط اعتبار داخلی B2B</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">خریدار / نام مشتری</span>
                <input
                  required
                  value={bnplForm.customerNameFa}
                  onChange={(e) =>
                    setBnplForm((p) => ({
                      ...p,
                      customerNameFa: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">کد همکار (برای اعتبار B2B)</span>
                <select
                  value={bnplForm.partnerCode}
                  onChange={(e) =>
                    setBnplForm((p) => ({ ...p, partnerCode: e.target.value }))
                  }
                  disabled={bnplForm.gatewayCode !== 'INTERNAL_B2B_CREDIT'}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 disabled:bg-slate-100"
                >
                  {data.partners.map((p) => (
                    <option key={p.partnerCode} value={p.partnerCode}>
                      {p.companyNameFa} (آزاد: {formatToman(p.creditAvailableToman)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">مبلغ کل سفارش (تومان)</span>
                <input
                  type="number"
                  min={100000}
                  step={100000}
                  value={bnplForm.totalAmountToman}
                  onChange={(e) =>
                    setBnplForm((p) => ({
                      ...p,
                      totalAmountToman: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">پیش‌پرداخت نقدی (٪)</span>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={bnplForm.downPaymentPercent}
                  onChange={(e) =>
                    setBnplForm((p) => ({
                      ...p,
                      downPaymentPercent: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">تعداد اقساط</span>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={bnplForm.installmentsCount}
                  onChange={(e) =>
                    setBnplForm((p) => ({
                      ...p,
                      installmentsCount: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums text-slate-900"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs tabular-nums">
              <div className="flex flex-wrap items-center gap-4">
                <span>
                  پیش‌پرداخت:{' '}
                  <strong className="font-mono">
                    {formatToman(bnplPreview.downPaymentToman)} تومان
                  </strong>
                </span>
                <span>
                  اصل اعتبار:{' '}
                  <strong className="font-mono text-blue-700">
                    {formatToman(bnplPreview.financedWithFeeToman)} تومان
                  </strong>
                </span>
                <span>
                  هر قسط ماهانه:{' '}
                  <strong className="font-mono text-slate-900">
                    {formatToman(bnplPreview.monthlyInstallmentToman)} تومان
                  </strong>
                </span>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <CreditCard className="h-3.5 w-3.5" />
                <span>تایید و ثبت طرح اقساطی</span>
              </button>
            </div>
          </form>

          {/* BNPL Transactions & Installments Table */}
          <div className="space-y-4">
            {data.bnplTransactions.map((tx) => (
              <div
                key={tx.txCode}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {tx.txCode} · {tx.gatewayTitleFa} · {tx.customerNameFa}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                      مرجع: {tx.gatewayRefCode} · {formatJalaliDateTime(tx.createdAt)} ·{' '}
                      {tx.status === 'SETTLED' ? 'تسویه کامل' : 'در جریان اقساط'}
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums font-bold text-slate-900">
                    کل: {formatToman(tx.totalAmountToman)} · اعتباری:{' '}
                    {formatToman(tx.financedAmountToman)} تومان
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-2.5 py-2">کد قسط</th>
                        <th className="px-2.5 py-2">سررسید شمسی</th>
                        <th className="px-2.5 py-2">مبلغ قسط</th>
                        <th className="px-2.5 py-2">وضعیت</th>
                        <th className="px-2.5 py-2">عملیات وصول</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {tx.installments.map((ins) => (
                        <tr key={ins.installmentCode}>
                          <td className="px-2.5 py-2 font-mono text-slate-800">
                            قسط {ins.installmentNumber} ({ins.installmentCode})
                          </td>
                          <td className="px-2.5 py-2 font-mono text-slate-600">
                            {ins.dueDateJalaliFa}
                          </td>
                          <td className="px-2.5 py-2 font-mono tabular-nums font-semibold text-slate-900">
                            {formatToman(ins.amountToman)} تومان
                          </td>
                          <td className="px-2.5 py-2 font-semibold">
                            {ins.status === 'PAID' ? (
                              <span className="text-emerald-700">وصول و تسویه‌شده</span>
                            ) : (
                              <span className="text-amber-700">در انتظار سررسید</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2">
                            {ins.status !== 'PAID' ? (
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() =>
                                  callBff('SETTLE_B2B_INSTALLMENT', {
                                    installment: {
                                      installmentCode: ins.installmentCode,
                                    },
                                  })
                                }
                                className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                ثبت وصول قسط
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400 font-mono">
                                {ins.settledByUid || 'سیستم'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
