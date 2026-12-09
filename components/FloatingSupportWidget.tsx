'use client';

import React, { useState } from 'react';
import {
  MessageSquare,
  X,
  Send,
  Phone,
  MessageCircle,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  buildSafeTelegramUrl,
  buildSafeWhatsAppUrl,
  DEFAULT_LAUNCH_SITE_SETTINGS,
  type LaunchSiteSettingsRecord,
} from '../lib/launch/trust-and-backup.ts';

interface FloatingSupportWidgetProps {
  settings?: LaunchSiteSettingsRecord | null;
  onInquiryCreated?: () => void;
}

export default function FloatingSupportWidget({
  settings,
  onInquiryCreated,
}: FloatingSupportWidgetProps) {
  const cfg = settings ?? DEFAULT_LAUNCH_SITE_SETTINGS;
  const [isOpen, setIsOpen] = useState(false);
  const [customerNameFa, setCustomerNameFa] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [subjectFa, setSubjectFa] = useState('');
  const [messageFa, setMessageFa] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (!cfg.liveChatEnabled && !cfg.whatsappEnabled && !cfg.telegramEnabled) {
    return null;
  }

  const whatsappUrl = buildSafeWhatsAppUrl(
    cfg.whatsappNumber,
    'سلام، جهت مشاوره خرید ابزارآلات یا تجهیزات کمپینگ از سایت فولاد و قله پیام می‌دهم.'
  );
  const telegramUrl = buildSafeTelegramUrl(cfg.telegramHandle);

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
            channel: 'LIVE_CHAT_WIDGET',
            subjectFa: subjectFa.trim() || 'گفتگوی آنلاین از ویجت پشتیبانی',
            messageFa,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'ثبت پیام پشتیبانی ناموفق بود.',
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
        onInquiryCreated?.();
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطای ارتباط با سرور هنگام ارسال پیام پشتیبانی.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      dir="rtl"
      className="fixed bottom-4 left-4 z-40 print:hidden flex flex-col items-start gap-3"
    >
      {isOpen && (
        <div className="w-[min(360px,calc(100vw-2rem))] bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
          <div className="bg-slate-900 text-white px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">پشتیبانی آنلاین فولاد و قله</div>
              <div className="text-xs text-slate-300 mt-0.5 font-mono tabular-nums" dir="ltr">
                {cfg.supportPhone}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="بستن پنجره پشتیبانی"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3">
              {cfg.liveChatGreetingFa}
            </p>

            {/* دکمه‌های ارتباط مستقیم پیام‌رسان و تلفن */}
            <div className="grid grid-cols-2 gap-2">
              {cfg.whatsappEnabled && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>واتساپ</span>
                </a>
              )}
              {cfg.telegramEnabled && (
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>تلگرام</span>
                </a>
              )}
            </div>

            <a
              href={`tel:${cfg.supportPhone.replace(/[^0-9+]/g, '')}`}
              className="flex items-center justify-center gap-2 w-full px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-blue-600" />
              <span>تماس مستقیم تلفنی:</span>
              <span className="font-mono tabular-nums" dir="ltr">
                {cfg.supportPhone}
              </span>
            </a>

            {/* فرم پیام آنلاین */}
            {cfg.liveChatEnabled && (
              <form onSubmit={handleSubmit} className="space-y-2.5 pt-2 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-900">
                  ارسال پیام سریع به کارشناس فنی
                </div>

                <input
                  type="text"
                  required
                  value={customerNameFa}
                  onChange={(e) => setCustomerNameFa(e.target.value)}
                  placeholder="نام و نام خانوادگی"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />

                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="09123456789"
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 text-left"
                />

                <input
                  type="text"
                  value={subjectFa}
                  onChange={(e) => setSubjectFa(e.target.value)}
                  placeholder="موضوع (مثلاً پیگیری سفارش یا مشاوره ابزار)"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />

                <textarea
                  required
                  rows={3}
                  value={messageFa}
                  onChange={(e) => setMessageFa(e.target.value)}
                  placeholder="سوال یا شماره سفارش خود را بنویسید..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
                />

                {feedback && (
                  <div
                    className={`flex items-start gap-2 p-2.5 rounded-lg text-xs border ${
                      feedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                    }`}
                  >
                    {feedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-relaxed">{feedback.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
                >
                  {submitting ? 'در حال ارسال...' : 'ثبت پیام پشتیبانی'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-blue-600 rounded-full shadow-lg border border-slate-700 transition-colors whitespace-nowrap"
        aria-expanded={isOpen}
      >
        {isOpen ? (
          <>
            <X className="w-4 h-4" />
            <span>بستن پشتیبانی</span>
          </>
        ) : (
          <>
            <MessageSquare className="w-4 h-4" />
            <span>پشتیبانی و چت آنلاین</span>
          </>
        )}
      </button>
    </div>
  );
}
