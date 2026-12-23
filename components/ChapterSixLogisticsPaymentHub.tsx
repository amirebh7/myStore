'use client';

import React, { useState, useCallback, useEffect } from 'react';
import {
  Truck,
  CreditCard,
  MessageSquare,
  Sliders,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  MapPin,
  Box,
  AlertTriangle,
  KeyRound,
  Send,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import type { FoundationSnapshot } from './ChapterOneWorkspace.tsx';

interface ChapterSixLogisticsPaymentHubProps {
  snapshot: FoundationSnapshot;
  onSnapshotUpdate: (next: FoundationSnapshot) => void;
  onActionMessage: (msg: { type: 'success' | 'error'; text: string }) => void;
}

interface ShippingQuoteItem {
  carrierCode: 'POST' | 'TIPAX' | 'MASHHAD_COURIER';
  carrierTitleFa: string;
  available: boolean;
  unavailableReasonFa?: string;
  estimatedDeliveryFa: string;
  baseCarrierToman: number;
  marginPercent: number;
  marginAmountToman: number;
  rawTotalToman: number;
  finalShippingCostToman: number;
  isFreeShippingApplied: boolean;
}

interface ShippingQuoteSummary {
  sessionKey: string;
  destinationCityFa: string;
  actualWeightGrams: number;
  volumetricWeightGrams: number;
  chargeableWeightGrams: number;
  chargeableKg: number;
  cartPayableToman: number;
  freeShippingThresholdToman: number;
  isFreeShippingEligible: boolean;
  remainingForFreeShippingToman: number;
  marginPercent: number;
  quotes: ShippingQuoteItem[];
}

export default function ChapterSixLogisticsPaymentHub({
  snapshot,
  onSnapshotUpdate,
  onActionMessage,
}: ChapterSixLogisticsPaymentHubProps) {
  const [activeTab, setActiveTab] = useState<
    'SHIPPING_CALCULATOR' | 'SHAPARAK_GATEWAY' | 'THREE_STAGE_SMS'
  >('SHIPPING_CALCULATOR');

  const shippingCfg = snapshot.shippingConfigs?.[0];
  const paymentTransactions = snapshot.paymentTransactions ?? [];
  const shipmentSmsLogs = snapshot.shipmentSmsLogs ?? [];
  const cartSessions = snapshot.cartSessions ?? [];

  const [selectedSessionKey, setSelectedSessionKey] = useState<string>(
    cartSessions[0]?.sessionKey || 'GUEST-CART-1404-001'
  );
  const [destinationCityFa, setDestinationCityFa] = useState<string>('مشهد');
  const [customLengthCm, setCustomLengthCm] = useState<number>(45);
  const [customWidthCm, setCustomWidthCm] = useState<number>(32);
  const [customHeightCm, setCustomHeightCm] = useState<number>(22);

  // Admin Logistics Policy state
  const [marginPercentInput, setMarginPercentInput] = useState<number>(
    shippingCfg?.marginPercent ?? 15
  );
  const [freeThresholdInput, setFreeThresholdInput] = useState<number>(
    shippingCfg?.freeShippingThresholdToman ?? 18000000
  );
  const [mashhadBaseInput, setMashhadBaseInput] = useState<number>(
    shippingCfg?.mashhadCourierBaseToman ?? 75000
  );

  // Shaparak Multi-Gateway state
  const [selectedGateway, setSelectedGateway] = useState<
    'BEHPARDAKHT_MELLAT' | 'SAMAN_SEP' | 'ZARINPAL'
  >('BEHPARDAKHT_MELLAT');
  const [selectedCarrierForPay, setSelectedCarrierForPay] = useState<
    'POST' | 'TIPAX' | 'MASHHAD_COURIER'
  >('MASHHAD_COURIER');
  const [customerPhonePay, setCustomerPhonePay] =
    useState<string>('09121112233');

  // 3-Stage SMS state
  const [smsOrderNumber, setSmsOrderNumber] =
    useState<string>('ORD-1404-1001');
  const [smsRecipientPhone, setSmsRecipientPhone] =
    useState<string>('09121112233');
  const [smsCarrier, setSmsCarrier] = useState<
    'POST' | 'TIPAX' | 'MASHHAD_COURIER'
  >('TIPAX');
  const [smsCustomTracking, setSmsCustomTracking] = useState<string>('');

  const [serverQuoteSummary, setQuoteSummary] =
    useState<ShippingQuoteSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const quoteSummary: ShippingQuoteSummary = React.useMemo(() => {
    if (serverQuoteSummary) return serverQuoteSummary;
    const sessions = snapshot.cartSessions ?? [];
    const activeCart =
      sessions.find((c) => c.sessionKey === selectedSessionKey) ??
      sessions[0];
    const cartPayableToman = activeCart?.payableToman ?? 14650000;
    const marginPercent = shippingCfg?.marginPercent ?? 15;
    const freeThreshold = shippingCfg?.freeShippingThresholdToman ?? 18000000;
    const isFree = cartPayableToman >= freeThreshold;
    const actualWeightGrams = 3850;
    const volumetricWeightGrams = Math.round(
      ((customLengthCm * customWidthCm * customHeightCm) / 5000) * 1000
    );
    const chargeableWeightGrams = Math.max(
      actualWeightGrams,
      volumetricWeightGrams
    );
    const chargeableKg = Math.max(1, Math.ceil(chargeableWeightGrams / 1000));

    const postBase =
      (shippingCfg?.postBaseToman ?? 85000) +
      chargeableKg * (shippingCfg?.postPerKgToman ?? 24000);
    const postMargin = Math.round((postBase * marginPercent) / 100);
    const postRaw = postBase + postMargin;

    const tipaxBase =
      (shippingCfg?.tipaxBaseToman ?? 135000) +
      chargeableKg * (shippingCfg?.tipaxPerKgToman ?? 32000);
    const tipaxMargin = Math.round((tipaxBase * marginPercent) / 100);
    const tipaxRaw = tipaxBase + tipaxMargin;

    const mashhadBase =
      (shippingCfg?.mashhadCourierBaseToman ?? 75000) +
      chargeableKg * (shippingCfg?.mashhadCourierPerKgToman ?? 12000);
    const isMashhad = destinationCityFa === 'مشهد';

    return {
      sessionKey: selectedSessionKey,
      destinationCityFa,
      actualWeightGrams,
      volumetricWeightGrams,
      chargeableWeightGrams,
      chargeableKg,
      cartPayableToman,
      freeShippingThresholdToman: freeThreshold,
      isFreeShippingEligible: isFree,
      remainingForFreeShippingToman: Math.max(0, freeThreshold - cartPayableToman),
      marginPercent,
      quotes: [
        {
          carrierCode: 'POST',
          carrierTitleFa: `پست پیشتاز سراسری (+${marginPercent}٪ حاشیه بسته‌بندی و بیمه)`,
          available: true,
          estimatedDeliveryFa: isMashhad ? '۲۴ تا ۴۸ ساعت کاری' : '۲ تا ۴ روز کاری',
          baseCarrierToman: postBase,
          marginPercent,
          marginAmountToman: postMargin,
          rawTotalToman: postRaw,
          finalShippingCostToman: isFree ? 0 : postRaw,
          isFreeShippingApplied: isFree,
        },
        {
          carrierCode: 'TIPAX',
          carrierTitleFa: `تیپاکس اکسپرس درب منزل (+${marginPercent}٪ حاشیه لجستیک صنعتی)`,
          available: true,
          estimatedDeliveryFa: isMashhad ? '۲۴ ساعت کاری' : '۱ تا ۲ روز کاری',
          baseCarrierToman: tipaxBase,
          marginPercent,
          marginAmountToman: tipaxMargin,
          rawTotalToman: tipaxRaw,
          finalShippingCostToman: isFree ? 0 : tipaxRaw,
          isFreeShippingApplied: isFree,
        },
        {
          carrierCode: 'MASHHAD_COURIER',
          carrierTitleFa: 'پیک موتوری سریع شهری مشهد (تحویل ۲ تا ۳ ساعته)',
          available: isMashhad,
          unavailableReasonFa: !isMashhad
            ? 'پیک موتوری سریع شهری فقط برای شهر «مشهد» فعال است؛ برای سایر شهرها پست پیشتاز یا تیپاکس انتخاب می‌شود.'
            : undefined,
          estimatedDeliveryFa: 'تحویل فوری امروز (بازه ۲ تا ۳ ساعته در مشهد)',
          baseCarrierToman: mashhadBase,
          marginPercent: 0,
          marginAmountToman: 0,
          rawTotalToman: mashhadBase,
          finalShippingCostToman: isFree ? 0 : mashhadBase,
          isFreeShippingApplied: isFree,
        },
      ],
    };
  }, [
    serverQuoteSummary,
    snapshot.cartSessions,
    selectedSessionKey,
    shippingCfg,
    customLengthCm,
    customWidthCm,
    customHeightCm,
    destinationCityFa,
  ]);

  const callShippingPaymentBff = useCallback(
    async (payload: Record<string, unknown>, silentToast = false) => {
      setLoading(true);
      try {
        const res = await fetch('/api/bff/shipping-payment', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-requested-with': 'BFF-Client',
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'خطا در اجرای عملیات فصل ۶.');
        }
        if (data.snapshot) {
          onSnapshotUpdate(data.snapshot);
        }
        if (data.quoteSummary) {
          setQuoteSummary(data.quoteSummary);
        }
        if (!silentToast) {
          onActionMessage({
            type: 'success',
            text: data.message || 'عملیات فصل ۶ با موفقیت انجام شد.',
          });
        }
      } catch (err) {
        onActionMessage({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'خطا در ارتباط با لایه BFF فصل ۶.',
        });
      } finally {
        setLoading(false);
      }
    },
    [onSnapshotUpdate, onActionMessage]
  );

  const handleCitySelect = (cityFa: string) => {
    setDestinationCityFa(cityFa);
    if (cityFa !== 'مشهد' && selectedCarrierForPay === 'MASHHAD_COURIER') {
      setSelectedCarrierForPay('TIPAX');
    } else if (cityFa === 'مشهد') {
      setSelectedCarrierForPay('MASHHAD_COURIER');
    }
    callShippingPaymentBff({
      action: 'CALCULATE_SHIPPING',
      sessionKey: selectedSessionKey,
      destinationCityFa: cityFa,
      customLengthCm,
      customWidthCm,
      customHeightCm,
    });
  };

  return (
    <section
      id="chapter-6-hub"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="text-xs text-slate-500">
            <span>ماژول‌های اجرایی فصل ۶</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span className="font-mono">
              /api/bff/shipping-payment · Post/Tipax (+Margin%) · Mashhad Bike
              Courier · Shaparak Callback · 3-Stage Lookup SMS
            </span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900">
            فصل ۶: محاسبه‌گر هوشمند ارسال پست/تیپاکس (+ درصد اضافه)، پیک موتوری
            شهری مشهد، درگاه شاپرکی و پیامک ۳ مرحله‌ای
          </h2>
          <p className="text-sm text-slate-600 max-w-3xl">
            محاسبه فرمول وزن واقعی و حجمی برای پست پیشتاز و تیپاکس همراه با درصد
            حاشیه قابل تنظیم ادمین، ارسال رایگان شرطی، پیک موتوری سریع شهری ویژه
            مشهد، آداپتور چنددرگاهی شاپرکی با شبیه‌ساز بازگشت موفق/ناموفق بانکی و
            موتور پیامک ۳ مرحله‌ای خط خدماتی همراه با کد امنیتی ۴ رقمی تحویل.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          <button
            onClick={() => setActiveTab('SHIPPING_CALCULATOR')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'SHIPPING_CALCULATOR'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>۱. محاسبه‌گر پست/تیپاکس و پیک مشهد</span>
          </button>
          <button
            onClick={() => setActiveTab('SHAPARAK_GATEWAY')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'SHAPARAK_GATEWAY'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>۲. درگاه شاپرکی و شبیه‌ساز Callback</span>
          </button>
          <button
            onClick={() => setActiveTab('THREE_STAGE_SMS')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'THREE_STAGE_SMS'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>۳. پیامک خدماتی ۳ مرحله‌ای و کد ۴ رقمی</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Smart Shipping Calculator (Post/Tipax + Admin Margin % + Free Shipping + Mashhad Courier) */}
      {activeTab === 'SHIPPING_CALCULATOR' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            {/* پارامترهای مرسوله و شهر مقصد */}
            <div className="p-6 rounded-xl border border-slate-200 bg-white space-y-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-600" />
                <span>انتخاب شهر مقصد و ابعاد بسته (وزن حجمی)</span>
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    سبد خرید مبنا:
                  </label>
                  <select
                    value={selectedSessionKey}
                    onChange={(e) => setSelectedSessionKey(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono bg-white"
                  >
                    {cartSessions.map((c) => (
                      <option key={c.id} value={c.sessionKey}>
                        {c.sessionKey} — مبلغ سبد: {formatToman(c.payableToman)}{' '}
                        تومان
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    شهر مقصد (پیک موتوری سریع ویژه مشهد):
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {['مشهد', 'تهران', 'اصفهان', 'تبریز', 'شیراز', 'رشت'].map(
                      (city) => (
                        <button
                          key={city}
                          onClick={() => handleCitySelect(city)}
                          className={`py-2 px-3 rounded-lg border font-semibold transition-colors ${
                            destinationCityFa === city
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {city === 'مشهد' ? 'مشهد (پیک شهری)' : city}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-slate-600 mb-1">
                      طول کارتن (cm):
                    </label>
                    <input
                      type="number"
                      value={customLengthCm}
                      onChange={(e) =>
                        setCustomLengthCm(Number(e.target.value))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">
                      عرض کارتن (cm):
                    </label>
                    <input
                      type="number"
                      value={customWidthCm}
                      onChange={(e) => setCustomWidthCm(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">
                      ارتفاع کارتن (cm):
                    </label>
                    <input
                      type="number"
                      value={customHeightCm}
                      onChange={(e) =>
                        setCustomHeightCm(Number(e.target.value))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                </div>

                <button
                  onClick={() =>
                    callShippingPaymentBff({
                      action: 'CALCULATE_SHIPPING',
                      sessionKey: selectedSessionKey,
                      destinationCityFa,
                      customLengthCm,
                      customWidthCm,
                      customHeightCm,
                    })
                  }
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white font-semibold hover:bg-blue-600 transition-colors"
                >
                  {loading
                    ? 'در حال محاسبه وزن حجمی و تعرفه...'
                    : 'محاسبه آنلاین تعرفه پست، تیپاکس و پیک مشهد'}
                </button>
              </div>
            </div>

            {/* پنل تنظیمات ادمین: درصد حاشیه اضافه پست/تیپاکس و سقف ارسال رایگان */}
            <div className="p-6 rounded-xl border border-slate-200 bg-slate-50 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-slate-700" />
                <span>تنظیمات ادمین: درصد حاشیه اضافه و سقف ارسال رایگان</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-slate-600 mb-1">
                    درصد اضافه پست/تیپاکس (%):
                  </label>
                  <input
                    type="number"
                    value={marginPercentInput}
                    onChange={(e) =>
                      setMarginPercentInput(Number(e.target.value))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    سقف ارسال رایگان (تومان):
                  </label>
                  <input
                    type="number"
                    value={freeThresholdInput}
                    onChange={(e) =>
                      setFreeThresholdInput(Number(e.target.value))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    پایه پیک مشهد (تومان):
                  </label>
                  <input
                    type="number"
                    value={mashhadBaseInput}
                    onChange={(e) =>
                      setMashhadBaseInput(Number(e.target.value))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
              </div>

              <button
                onClick={async () => {
                  await callShippingPaymentBff({
                    action: 'UPDATE_SHIPPING_CONFIG',
                    marginPercent: marginPercentInput,
                    freeShippingThresholdToman: freeThresholdInput,
                    mashhadCourierBaseToman: mashhadBaseInput,
                  });
                  await callShippingPaymentBff(
                    {
                      action: 'CALCULATE_SHIPPING',
                      sessionKey: selectedSessionKey,
                      destinationCityFa,
                      customLengthCm,
                      customWidthCm,
                      customHeightCm,
                    },
                    true
                  );
                }}
                disabled={loading}
                className="w-full py-2 px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors"
              >
                ذخیره سیاست لجستیک در PostgreSQL و بازمحاسبه آنی
              </button>
            </div>
          </div>

          {/* خروجی فرمول وزن واقعی، وزن حجمی و کارت‌های مقایسه‌ای حامل‌ها */}
          <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 bg-white space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  نتیجه فرمول وزن محاسباتی و مقایسه حامل‌ها برای مقصد «
                  {quoteSummary?.destinationCityFa || destinationCityFa}»
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  فرمول استاندارد لجستیک:{' '}
                  <code className="font-mono">
                    Chargeable = MAX(Actual Weight, L×W×H / 5000)
                  </code>
                </p>
              </div>

              {quoteSummary && (
                <div
                  className={`text-xs font-semibold px-3 py-1.5 rounded-lg border ${
                    quoteSummary.isFreeShippingEligible
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {quoteSummary.isFreeShippingEligible
                    ? `مشمول ارسال رایگان (سبد بالای ${formatToman(quoteSummary.freeShippingThresholdToman)} تومان)`
                    : `${formatToman(quoteSummary.remainingForFreeShippingToman)} تومان تا ارسال رایگان`}
                </div>
              )}
            </div>

            {quoteSummary && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-slate-500">وزن واقعی اقلام سبد</div>
                    <div className="mt-1 text-base font-bold font-mono text-slate-900 tabular-nums">
                      {formatToman(quoteSummary.actualWeightGrams)} گرم
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-slate-500">
                      وزن حجمی کارتن ({customLengthCm}×{customWidthCm}×
                      {customHeightCm})
                    </div>
                    <div className="mt-1 text-base font-bold font-mono text-slate-900 tabular-nums">
                      {formatToman(quoteSummary.volumetricWeightGrams)} گرم
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50/40">
                    <div className="text-blue-800 font-semibold">
                      وزن ملاک تعرفه (Chargeable)
                    </div>
                    <div className="mt-1 text-base font-bold font-mono text-blue-900 tabular-nums">
                      {formatToman(quoteSummary.chargeableWeightGrams)} گرم (
                      {formatToman(quoteSummary.chargeableKg)} کیلوگرم)
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  {quoteSummary.quotes.map((q) => (
                    <div
                      key={q.carrierCode}
                      className={`p-4 rounded-xl border transition-colors ${
                        !q.available
                          ? 'border-slate-200 bg-slate-50 opacity-75'
                          : q.carrierCode === 'MASHHAD_COURIER'
                            ? 'border-blue-600 bg-blue-50/20'
                            : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {q.carrierTitleFa}
                            </span>
                            <span className="text-xs font-mono text-slate-500">
                              ({q.carrierCode})
                            </span>
                          </div>
                          <div className="text-xs text-slate-600">
                            <span>زمان تحویل: {q.estimatedDeliveryFa}</span>
                            <span className="mx-1.5">·</span>
                            <span className="font-mono tabular-nums">
                              تعرفه پایه حامل: {formatToman(q.baseCarrierToman)}{' '}
                              تومان
                            </span>
                            {q.marginPercent > 0 && (
                              <>
                                <span className="mx-1.5">·</span>
                                <span className="font-mono text-blue-700 tabular-nums">
                                  +{formatToman(q.marginPercent)}٪ حاشیه:{' '}
                                  {formatToman(q.marginAmountToman)} تومان
                                </span>
                              </>
                            )}
                          </div>
                          {!q.available && q.unavailableReasonFa && (
                            <p className="text-xs text-amber-800 font-medium pt-1">
                              {q.unavailableReasonFa}
                            </p>
                          )}
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          {q.available ? (
                            q.isFreeShippingApplied ? (
                              <div className="space-y-0.5">
                                <div className="text-xs line-through text-slate-400 font-mono tabular-nums">
                                  {formatToman(q.rawTotalToman)} تومان
                                </div>
                                <div className="text-sm font-bold text-emerald-700">
                                  ارسال رایگان (۰ تومان)
                                </div>
                              </div>
                            ) : (
                              <div className="text-base font-bold text-slate-900 font-mono tabular-nums">
                                {formatToman(q.finalShippingCostToman)}{' '}
                                <span className="text-xs font-normal text-slate-500">
                                  تومان
                                </span>
                              </div>
                            )
                          ) : (
                            <span className="text-xs font-semibold text-slate-400">
                              خارج از محدوده شهری مشهد
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Shaparak Multi-Gateway Payment Adapter & Callback Simulator */}
      {activeTab === 'SHAPARAK_GATEWAY' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              آداپتور چنددرگاهی شاپرکی و صدور توکن پرداخت
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              ایجاد تراکنش رسمی شاپرک با محاسبه سمت سرور (مبلغ سبد + هزینه ارسال
              حامل انتخابی). پس از صدور توکن، می‌توانید بازگشت موفق بانکی
              (تبدیل اتمیک قفل ۳۰ دقیقه‌ای به فروش قطعی + ارسال خودکار پیامک
              مرحله ۱) یا بازگشت ناموفق (حفظ قفل ۳۰ دقیقه‌ای سبد) را شبیه‌سازی
              کنید.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  انتخاب درگاه پرداخت شاپرکی:
                </label>
                <select
                  value={selectedGateway}
                  onChange={(e) =>
                    setSelectedGateway(
                      e.target.value as
                        | 'BEHPARDAKHT_MELLAT'
                        | 'SAMAN_SEP'
                        | 'ZARINPAL'
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                >
                  <option value="BEHPARDAKHT_MELLAT">
                    BEHPARDAKHT_MELLAT — به‌پرداخت ملت (شاپرک)
                  </option>
                  <option value="SAMAN_SEP">
                    SAMAN_SEP — پرداخت الکترونیک سامان (SEP)
                  </option>
                  <option value="ZARINPAL">
                    ZARINPAL — درگاه هوشمند زرین‌پال شاپرکی
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    شهر مقصد:
                  </label>
                  <select
                    value={destinationCityFa}
                    onChange={(e) => handleCitySelect(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="مشهد">مشهد (پیک شهری فعال)</option>
                    <option value="تهران">تهران</option>
                    <option value="اصفهان">اصفهان</option>
                    <option value="شیراز">شیراز</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    روش ارسال مرسوله:
                  </label>
                  <select
                    value={selectedCarrierForPay}
                    onChange={(e) =>
                      setSelectedCarrierForPay(
                        e.target.value as 'POST' | 'TIPAX' | 'MASHHAD_COURIER'
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {destinationCityFa === 'مشهد' && (
                      <option value="MASHHAD_COURIER">
                        پیک موتوری سریع شهری مشهد
                      </option>
                    )}
                    <option value="TIPAX">تیپاکس اکسپرس (+حاشیه)</option>
                    <option value="POST">پست پیشتاز (+حاشیه)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  شماره موبایل جهت دریافت پیامک مرحله ۱ پس از پرداخت:
                </label>
                <input
                  type="text"
                  value={customerPhonePay}
                  onChange={(e) => setCustomerPhonePay(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>

              <button
                onClick={() =>
                  callShippingPaymentBff({
                    action: 'INITIATE_SHAPARAK_PAYMENT',
                    sessionKey: selectedSessionKey,
                    gatewayCode: selectedGateway,
                    destinationCityFa,
                    shippingCarrier: selectedCarrierForPay,
                    customerPhoneRaw: customerPhonePay,
                  })
                }
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white font-semibold hover:bg-blue-600 transition-colors flex items-center justify-center gap-2"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>
                  صدور توکن شاپرک و ایجاد تراکنش در انتظار پرداخت (PENDING)
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              تراکنش‌های درگاه شاپرکی و شبیه‌ساز بازگشت بانکی (Callback Verify)
            </h3>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl max-h-[420px] overflow-y-auto">
              {paymentTransactions.map((tx) => (
                <div key={tx.id} className="p-4 text-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono font-bold text-slate-900">
                      {tx.transactionNumber} · سفارش {tx.orderNumber} ·{' '}
                      {tx.gatewayCode}
                    </div>
                    <span
                      className={`font-mono font-semibold ${
                        tx.status === 'VERIFIED_PAID'
                          ? 'text-emerald-700'
                          : tx.status === 'FAILED_PRESERVED_LOCK'
                            ? 'text-red-600'
                            : 'text-blue-700'
                      }`}
                    >
                      {tx.status}
                    </span>
                  </div>

                  <div className="text-slate-600 flex flex-wrap items-center gap-2 tabular-nums">
                    <span>مقصد: {tx.destinationCityFa}</span>
                    <span>·</span>
                    <span>حامل: {tx.shippingCarrier}</span>
                    <span>·</span>
                    <span>
                      هزینه ارسال: {formatToman(tx.shippingCostToman)} تومان
                    </span>
                    <span>·</span>
                    <strong className="text-slate-900 font-mono">
                      جمع کل درگاه: {formatToman(tx.totalGatewayPayableToman)}{' '}
                      تومان
                    </strong>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="font-mono text-slate-500">
                      Authority: {tx.authorityToken}
                      {tx.shaparakRefId
                        ? ` · کد مرجع شاپرک: ${tx.shaparakRefId}`
                        : ''}
                    </div>

                    {tx.status !== 'VERIFIED_PAID' && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            callShippingPaymentBff({
                              action: 'SIMULATE_SHAPARAK_CALLBACK',
                              transactionNumber: tx.transactionNumber,
                              outcome: 'VERIFY_SUCCESS',
                            })
                          }
                          disabled={loading}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-500 transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>شبیه‌سازی بازگشت موفق (Verify + کسر قطعی)</span>
                        </button>
                        <button
                          onClick={() =>
                            callShippingPaymentBff({
                              action: 'SIMULATE_SHAPARAK_CALLBACK',
                              transactionNumber: tx.transactionNumber,
                              outcome: 'VERIFY_FAILED',
                            })
                          }
                          disabled={loading}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 font-semibold hover:bg-red-100 transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>بازگشت ناموفق (حفظ قفل ۳۰ دقیقه)</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 3-Stage Service-Line SMS Engine (Post, Tipax, Mashhad Courier + 4-Digit Security PIN + Emergency Alert) */}
      {activeTab === 'THREE_STAGE_SMS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              ارسال پیامک خدماتی ۳ مرحله‌ای (Lookup) + کد امنیتی ۴ رقمی تحویل
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              پترن‌های مجزا برای پست پیشتاز، تیپاکس و پیک موتوری مشهد در ۳
              مرحله: ۱. ثبت و آماده‌سازی بلافاصله پس از شاپرک، ۲. تحویل به حامل
              همراه با لینک رهگیری و کد امنیتی ۴ رقمی تحویل، ۳. تحویل موفق و
              زمان‌بندی لینک نظرسنجی ۴۸ ساعت بعد، به‌علاوه پیامک اضطراری عدم
              حضور گیرنده.
            </p>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    شماره سفارش:
                  </label>
                  <input
                    type="text"
                    value={smsOrderNumber}
                    onChange={(e) => setSmsOrderNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    موبایل گیرنده:
                  </label>
                  <input
                    type="text"
                    value={smsRecipientPhone}
                    onChange={(e) => setSmsRecipientPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    حامل مرسوله (پترن اختصاصی):
                  </label>
                  <select
                    value={smsCarrier}
                    onChange={(e) =>
                      setSmsCarrier(
                        e.target.value as 'POST' | 'TIPAX' | 'MASHHAD_COURIER'
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="TIPAX">تیپاکس اکسپرس (TIPAX)</option>
                    <option value="POST">پست پیشتاز ۲۴ رقمی (POST)</option>
                    <option value="MASHHAD_COURIER">
                      پیک موتوری سریع شهری مشهد
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    کد رهگیری سفارشی (اختیاری):
                  </label>
                  <input
                    type="text"
                    value={smsCustomTracking}
                    onChange={(e) => setSmsCustomTracking(e.target.value)}
                    placeholder="تولید خودکار در صورت خالی بودن"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                <button
                  onClick={() =>
                    callShippingPaymentBff({
                      action: 'TRIGGER_SHIPMENT_STAGE_SMS',
                      orderNumber: smsOrderNumber,
                      recipientPhoneRaw: smsRecipientPhone,
                      shippingCarrier: smsCarrier,
                      stage: 'STAGE_1_PREPARING',
                    })
                  }
                  disabled={loading}
                  className="py-2.5 px-3 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 font-semibold hover:bg-slate-100 transition-colors text-right"
                >
                  ۱. پیامک مرحله ۱ (تایید و بسته‌بندی)
                </button>

                <button
                  onClick={() =>
                    callShippingPaymentBff({
                      action: 'TRIGGER_SHIPMENT_STAGE_SMS',
                      orderNumber: smsOrderNumber,
                      recipientPhoneRaw: smsRecipientPhone,
                      shippingCarrier: smsCarrier,
                      stage: 'STAGE_2_DISPATCHED',
                      customTrackingCode: smsCustomTracking,
                    })
                  }
                  disabled={loading}
                  className="py-2.5 px-3 rounded-lg bg-slate-900 text-white font-semibold hover:bg-blue-600 transition-colors text-right"
                >
                  ۲. مرحله ۲ (کد رهگیری + پین ۴ رقمی)
                </button>

                <button
                  onClick={() =>
                    callShippingPaymentBff({
                      action: 'TRIGGER_SHIPMENT_STAGE_SMS',
                      orderNumber: smsOrderNumber,
                      recipientPhoneRaw: smsRecipientPhone,
                      shippingCarrier: smsCarrier,
                      stage: 'STAGE_3_DELIVERED_REVIEW',
                      customTrackingCode: smsCustomTracking,
                    })
                  }
                  disabled={loading}
                  className="py-2.5 px-3 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-500 transition-colors text-right"
                >
                  ۳. مرحله ۳ (تحویل + لینک نظر ۴۸ ساعته)
                </button>

                <button
                  onClick={() =>
                    callShippingPaymentBff({
                      action: 'TRIGGER_SHIPMENT_STAGE_SMS',
                      orderNumber: smsOrderNumber,
                      recipientPhoneRaw: smsRecipientPhone,
                      shippingCarrier: smsCarrier,
                      stage: 'EMERGENCY_DELIVERY_ALERT',
                      customTrackingCode: smsCustomTracking,
                    })
                  }
                  disabled={loading}
                  className="py-2.5 px-3 rounded-lg bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 transition-colors text-right"
                >
                  ۴. پیامک اضطراری (عدم حضور / نقص آدرس)
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              لاگ زنده پیامک‌های خط خدماتی (Lookup) ارسالی به مشتریان
            </h3>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl max-h-[420px] overflow-y-auto">
              {shipmentSmsLogs.map((sms) => (
                <div key={sms.id} className="p-4 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono font-bold text-slate-900">
                      {sms.orderNumber} · گیرنده: {sms.recipientPhone} · حامل:{' '}
                      {sms.shippingCarrier}
                    </div>
                    <span className="font-mono text-blue-700 font-semibold">
                      {sms.patternCode}
                    </span>
                  </div>

                  <p className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 leading-relaxed">
                    {sms.messageBodyFa}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 font-mono tabular-nums">
                    <div>
                      {sms.trackingCode && (
                        <span>کد رهگیری: {sms.trackingCode} · </span>
                      )}
                      {sms.deliveryPinCode && (
                        <strong className="text-emerald-700">
                          پین امنیتی ۴ رقمی تحویل: {sms.deliveryPinCode}
                        </strong>
                      )}
                      {sms.reviewInviteScheduledFor && (
                        <span>
                          زمان‌بندی لینک نظردهی:{' '}
                          {formatJalaliDateTime(sms.reviewInviteScheduledFor)}
                        </span>
                      )}
                    </div>
                    <span>{formatJalaliDateTime(sms.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
