'use client';

import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';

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
    <Card role="region" aria-labelledby="contact-form-title" className="space-y-5 bg-brand-surface-subtle p-5 sm:p-6">
      <div className="space-y-1">
        <h2 id="contact-form-title" className="text-lg font-bold text-brand-ink">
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
            <label htmlFor="contact-customer-name" className="text-xs font-medium text-brand-ink-secondary">
              نام و نام خانوادگی
            </label>
            <Input
              id="contact-customer-name"
              type="text"
              required
              value={customerNameFa}
              onChange={(e) => setCustomerNameFa(e.target.value)}
              placeholder="مثال: علی رضایی"
              className="rounded-lg"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="contact-customer-phone" className="text-xs font-medium text-brand-ink-secondary">
              شماره موبایل (ایران)
            </label>
            <Input
              id="contact-customer-phone"
              type="tel"
              required
              dir="ltr"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="09123456789"
              className="rounded-lg text-left font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-subject" className="text-xs font-medium text-brand-ink-secondary">موضوع پیام</label>
          <Input
            id="contact-subject"
            type="text"
            required
            value={subjectFa}
            onChange={(e) => setSubjectFa(e.target.value)}
            placeholder="مثال: مشاوره خرید دریل صنعتی یا پیگیری سفارش"
            className="rounded-lg"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-message" className="text-xs font-medium text-brand-ink-secondary">شرح درخواست</label>
          <Textarea
            id="contact-message"
            required
            rows={4}
            value={messageFa}
            onChange={(e) => setMessageFa(e.target.value)}
            placeholder="جزئیات درخواست یا شماره سفارش خود را بنویسید..."
            className="min-h-28 resize-y rounded-lg"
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

        <Button type="submit" disabled={submitting} className="rounded-lg">
          <Send className="w-4 h-4" />
          <span>{submitting ? 'در حال ارسال...' : 'ارسال پیام به پشتیبانی'}</span>
        </Button>
      </form>
    </Card>
  );
}
