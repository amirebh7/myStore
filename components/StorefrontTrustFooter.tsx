import React from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Award,
  Phone,
  Mail,
  MapPin,
  Clock,
  ExternalLink,
  MessageCircle,
  Send,
} from 'lucide-react';
import {
  buildSafeTelegramUrl,
  buildSafeWhatsAppUrl,
  DEFAULT_LAUNCH_SITE_SETTINGS,
  sanitizeHttpsUrl,
  type LaunchSiteSettingsRecord,
} from '../lib/launch/trust-and-backup.ts';

interface StorefrontTrustFooterProps {
  settings?: LaunchSiteSettingsRecord | null;
}

const LEGAL_FOOTER_LINKS = [
  { href: '/about', labelFa: 'درباره فولاد و قله' },
  { href: '/contact', labelFa: 'تماس با ما و پشتیبانی' },
  { href: '/terms', labelFa: 'قوانین و مقررات' },
  { href: '/privacy', labelFa: 'حریم خصوصی' },
  { href: '/return-policy', labelFa: 'رویه مرجوعی کالا (RMA)' },
];

export default function StorefrontTrustFooter({
  settings,
}: StorefrontTrustFooterProps) {
  const cfg = settings ?? DEFAULT_LAUNCH_SITE_SETTINGS;

  const enamadSafe = sanitizeHttpsUrl(
    cfg.enamadVerifyUrl,
    DEFAULT_LAUNCH_SITE_SETTINGS.enamadVerifyUrl
  );
  const samandehiSafe = sanitizeHttpsUrl(
    cfg.samandehiVerifyUrl,
    DEFAULT_LAUNCH_SITE_SETTINGS.samandehiVerifyUrl
  );
  const whatsappUrl = buildSafeWhatsAppUrl(
    cfg.whatsappNumber,
    'سلام، از فروشگاه فولاد و قله جهت مشاوره و پیگیری پیام می‌دهم.'
  );
  const telegramUrl = buildSafeTelegramUrl(cfg.telegramHandle);

  return (
    <footer
      dir="rtl"
      className="bg-slate-900 text-slate-200 border-t border-slate-800 print:hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-slate-800">
          {/* ستون ۱: معرفی برند و اطلاعات تماس */}
          <div className="md:col-span-5 space-y-4">
            <div className="space-y-1.5">
              <Link
                href="/"
                className="inline-block text-lg font-bold text-white tracking-tight hover:text-blue-400 transition-colors"
              >
                فولاد و قله
              </Link>
              <p className="text-sm text-slate-300 leading-relaxed max-w-md">
                {cfg.storeBrandFa}
              </p>
            </div>

            <div className="space-y-2.5 text-sm text-slate-300 pt-1">
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-blue-400 shrink-0 mt-1" />
                <span className="font-mono tabular-nums" dir="ltr">
                  {cfg.supportPhone}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-blue-400 shrink-0 mt-1" />
                <span className="font-mono text-xs sm:text-sm" dir="ltr">
                  {cfg.supportEmail}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-blue-400 shrink-0 mt-1" />
                <span className="leading-relaxed">{cfg.supportHoursFa}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-blue-400 shrink-0 mt-1" />
                <span className="leading-relaxed">
                  {cfg.storeAddressFa}{' '}
                  <span className="text-slate-400 font-mono tabular-nums">
                    (کد پستی: {cfg.storePostalCode})
                  </span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {cfg.whatsappEnabled && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-slate-800 hover:bg-emerald-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>پشتیبانی واتساپ</span>
                </a>
              )}
              {cfg.telegramEnabled && (
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-slate-800 hover:bg-blue-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>کانال و پشتیبانی تلگرام</span>
                </a>
              )}
            </div>
          </div>

          {/* ستون ۲: صفحات قانونی و راهنمای مشتریان */}
          <div className="md:col-span-3 space-y-4">
            <h3 className="text-sm font-semibold text-white">
              صفحات قانونی و راهنمای خرید
            </h3>
            <ul className="space-y-2.5 text-sm">
              {LEGAL_FOOTER_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-slate-300 hover:text-white transition-colors underline-offset-4 hover:underline"
                  >
                    {item.labelFa}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* ستون ۳: نمادهای اعتماد رسمی (اینماد و شامد — رندر امن JSX بدون dangerouslySetInnerHTML) */}
          <div className="md:col-span-4 space-y-4">
            <h3 className="text-sm font-semibold text-white">
              نمادهای اعتماد و مجوزهای رسمی
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {cfg.enamadEnabled ? (
                <a
                  href={enamadSafe.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className="group flex flex-col justify-between p-4 rounded-xl bg-slate-800/80 border border-slate-700 hover:border-blue-500 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <ShieldCheck className="w-6 h-6 text-blue-400" />
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-400 transition-colors" />
                  </div>
                  <div className="mt-3 space-y-1">
                    <div className="text-sm font-semibold text-white">
                      نماد اعتماد الکترونیکی
                    </div>
                    <div className="text-xs text-slate-400 font-mono tabular-nums truncate">
                      {cfg.enamadCode}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      دامنه تاییدشده: {cfg.enamadDomain}
                    </div>
                  </div>
                </a>
              ) : (
                <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-800 text-xs text-slate-400">
                  نماد اینماد در تنظیمات غیرفعال است.
                </div>
              )}

              {cfg.samandehiEnabled ? (
                <a
                  href={samandehiSafe.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className="group flex flex-col justify-between p-4 rounded-xl bg-slate-800/80 border border-slate-700 hover:border-emerald-500 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Award className="w-6 h-6 text-emerald-400" />
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400 transition-colors" />
                  </div>
                  <div className="mt-3 space-y-1">
                    <div className="text-sm font-semibold text-white">
                      نشان ملی ثبت (شامد)
                    </div>
                    <div className="text-xs text-slate-400 font-mono tabular-nums truncate">
                      {cfg.samandehiCode}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      دامنه تاییدشده: {cfg.samandehiDomain}
                    </div>
                  </div>
                </a>
              ) : (
                <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-800 text-xs text-slate-400">
                  نشان شامد در تنظیمات غیرفعال است.
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-400">
          <p>
            تمامی حقوق مادی و معنوی این وب‌سایت متعلق به فروشگاه تخصصی فولاد و قله
            است.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span>ارسال سراسر ایران</span>
            <span aria-hidden="true">·</span>
            <span>گارانتی اصالت با شماره سریال</span>
            <span aria-hidden="true">·</span>
            <span>ضمانت بازگشت ۷ روزه (RMA)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
