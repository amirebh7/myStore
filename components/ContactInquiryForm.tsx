'use client';

import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, Send } from 'lucide-react';

export default function ContactInquiryForm() {
  const [customerNameFa, setCustomerNameFa] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [subjectFa, setSubjectFa] = useState('');
  const [messageFa, setMessageFa] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/bff/launch-ops', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'SUBMIT_SUPPORT_INQUIRY',
          payload: {
            customerNameFa,
            customerPhone,
            channel: 'CONTACT_FORM',
            subjectFa,
            messageFa,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'خطا در ثبت فرم تماس با ما.',
        });
      } else {
        setFeedback({
          type: 'success',
          text: data.message || 'پیام شما با موفقیت ثبت شد.',
        });
        setCustomerNameFa('');
        setCustomerPhone('');
        setSubjectFa('');
        setMessageFa('');
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطای ارتباط با سرور هنگام ارسال پیام.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="p-6 bg-slate-50 border border-slate-200 rounded-xl space-y-5">
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-slate-900">
          فرم ثبت پیام و درخواست پشتیبانی
        </h2>
        <p className="text-xs sm:text-sm text-slate-600">
          پیام شما مستقیماً در صندوق پشتیبانی پنل مدیریت ثبت شده و کد پیگیری اختصاصی
          صادر می‌گردد.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">
              نام و نام خانوادگی
            </label>
            <input
              type="text"
              required
              value={customerNameFa}
              onChange={(e) => setCustomerNameFa(e.target.value)}
              placeholder="مثال: علی رضایی"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">
              شماره موبایل (ایران)
            </label>
            <input
              type="tel"
              required
              dir="ltr"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="09123456789"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 text-left"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700">موضوع پیام</label>
          <input
            type="text"
            required
            value={subjectFa}
            onChange={(e) => setSubjectFa(e.target.value)}
            placeholder="مثال: مشاوره خرید دریل صنعتی یا پیگیری سفارش"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700">شرح درخواست</label>
          <textarea
            required
            rows={4}
            value={messageFa}
            onChange={(e) => setMessageFa(e.target.value)}
            placeholder="جزئیات درخواست یا شماره سفارش خود را بنویسید..."
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
          />
        </div>

        {feedback && (
          <div
            className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-xs sm:text-sm ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-red-50 text-red-900 border-red-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{feedback.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
        >
          <Send className="w-4 h-4" />
          <span>{submitting ? 'در حال ارسال...' : 'ارسال پیام به پشتیبانی'}</span>
        </button>
      </form>
    </section>
  );
}
