'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Gift,
  Layers,
  Send,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { formatToman } from '../lib/jalali.ts';
import type {
  CampaignLandingPageRecord,
  ChapterFifteenVariantStockItem,
} from '../lib/crm/rfm-crm-engine.ts';

interface CampaignLandingClientProps {
  campaign: CampaignLandingPageRecord;
  featuredVariants: ChapterFifteenVariantStockItem[];
}

export default function CampaignLandingClient({
  campaign,
  featuredVariants,
}: CampaignLandingClientProps) {
  const [customerNameFa, setCustomerNameFa] = useState('');
  const [mobilePhone, setMobilePhone] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const f of campaign.formFieldsJson) {
      init[f.key] =
        f.type === 'select' && f.options && f.options.length > 0
          ? f.options[0]
          : '';
    }
    return init;
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{
    linkedCustomerCode: string;
    discountCode: string;
    bonusPointsAwarded: number;
    message: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/bff/crm-marketing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'SUBMIT_CAMPAIGN_LEAD',
          lead: {
            slug: campaign.slug,
            customerNameFa,
            mobilePhone,
            answers,
          },
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        message?: string;
        linkedCustomerCode?: string;
        discountCode?: string;
        bonusPointsAwarded?: number;
      };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'خطا در ثبت درخواست کمپین.');
        return;
      }
      setSuccessData({
        linkedCustomerCode: json.linkedCustomerCode || '',
        discountCode: json.discountCode || campaign.discountCode,
        bonusPointsAwarded: json.bonusPointsAwarded || 150,
        message: json.message || 'درخواست شما با موفقیت ثبت شد.',
      });
    } catch {
      setErrorMsg('خطای ارتباطی در ارسال فرم کمپین.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* ستون راست: معرفی ساختاریافته کمپین و کالاهای منتخب */}
      <div className="lg:col-span-7 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <span className="text-xs font-semibold text-blue-700 font-mono tabular-nums">
              {campaign.campaignCode} • /{campaign.slug}
            </span>
            {campaign.discountCode && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md font-mono tabular-nums">
                <Tag className="w-3.5 h-3.5" />
                <span>کد هدیه: {campaign.discountCode}</span>
              </span>
            )}
          </div>

          <h1 className="text-2xl font-bold text-slate-900 leading-snug">
            {campaign.titleFa}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {campaign.subtitleFa}
          </p>

          <div className="space-y-2.5 pt-2">
            <h2 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>مزایای اختصاصی این کمپین</span>
            </h2>
            <ul className="space-y-2">
              {campaign.benefitsJson.map((benefit, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {featuredVariants.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                <span>اقلام منتخب این جشنواره</span>
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {featuredVariants.length} کالا
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {featuredVariants.map((item) => (
                <div
                  key={item.variantId}
                  className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/70 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>{item.sku}</span>
                    <span
                      className={
                        item.sellableQty > 0
                          ? 'text-emerald-700 font-semibold'
                          : 'text-amber-700 font-semibold'
                      }
                    >
                      {item.sellableQty > 0
                        ? `موجود (${item.sellableQty})`
                        : 'ناموجود — صف اطلاع‌رسانی'}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">
                    {item.titleFa}
                  </div>
                  <div className="text-xs font-bold text-slate-800 tabular-nums">
                    {formatToman(item.retailPriceToman)} تومان
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ستون چپ: فرم ساختاریافته متصل به Mini-CRM و باشگاه مشتریان */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
            <Gift className="w-5 h-5 text-blue-600" />
            <span>{campaign.heroCtaLabelFa}</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            اطلاعات شما مستقیماً در پرونده Mini-CRM ثبت و ۱۵۰ امتیاز باشگاه مشتریان فوراً شارژ می‌شود.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        {successData ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-3">
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>درخواست شما با موفقیت ثبت شد</span>
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed">
              {successData.message}
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
              <div className="bg-white border border-emerald-200 rounded-lg p-2.5">
                <div className="text-slate-500">کد پروفایل CRM</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {successData.linkedCustomerCode}
                </div>
              </div>
              <div className="bg-white border border-emerald-200 rounded-lg p-2.5">
                <div className="text-slate-500">کد تخفیف فعال‌شده</div>
                <div className="font-mono font-bold text-emerald-700 mt-0.5">
                  {successData.discountCode || '—'}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                نام و نام خانوادگی / نام کارگاه *
              </label>
              <input
                type="text"
                required
                value={customerNameFa}
                onChange={(e) => setCustomerNameFa(e.target.value)}
                placeholder="مثلاً: رضا محمدی"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                شماره موبایل *
              </label>
              <input
                type="tel"
                required
                dir="ltr"
                value={mobilePhone}
                onChange={(e) => setMobilePhone(e.target.value)}
                placeholder="09123456789"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 font-mono text-left focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {campaign.formFieldsJson.map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {field.labelFa} {field.required ? '*' : ''}
                </label>
                {field.type === 'select' && field.options ? (
                  <select
                    required={field.required}
                    value={answers[field.key] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {field.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={field.type === 'tel' ? 'tel' : 'text'}
                    required={field.required}
                    value={answers[field.key] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                )}
              </div>
            ))}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>
                {submitting
                  ? 'در حال ثبت در Mini-CRM...'
                  : campaign.heroCtaLabelFa}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
