import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import type {
  LaunchSiteSettingsRecord,
  LegalPageRecord,
} from '../lib/launch/trust-and-backup.ts';
import StorefrontTrustFooter from './StorefrontTrustFooter.tsx';
import FloatingSupportWidget from './FloatingSupportWidget.tsx';

interface LegalPageShellProps {
  page: LegalPageRecord;
  settings: LaunchSiteSettingsRecord;
  allPages: LegalPageRecord[];
  extraContent?: React.ReactNode;
}

const NAV_LINKS = [
  { href: '/about', labelFa: 'درباره ما' },
  { href: '/contact', labelFa: 'تماس با ما' },
  { href: '/terms', labelFa: 'قوانین' },
  { href: '/privacy', labelFa: 'حریم خصوصی' },
  { href: '/return-policy', labelFa: 'رویه مرجوعی' },
];

export default function LegalPageShell({
  page,
  settings,
  allPages,
  extraContent,
}: LegalPageShellProps) {
  return (
    <div dir="rtl" className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* نوار بالای استاندارد ۳ ناحیه‌ای */}
      <header className="sticky top-0 z-30 bg-white md:bg-white/95 md:backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link
            href="/"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            فولاد و قله
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {NAV_LINKS.map((item) => {
              const active = `/${page.slug}` === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap shrink-0 transition-colors underline-offset-8 ${
                    active
                      ? 'text-blue-600 font-semibold underline'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {item.labelFa}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-blue-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به فروشگاه</span>
            </Link>
          </div>
        </div>
      </header>

      {/* سربرگ صفحه قانونی */}
      <section className="bg-slate-50 border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-slate-900 transition-colors">
              صفحه اصلی
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-slate-700 font-medium">{page.titleFa}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              تاریخ آخرین بازنگری: {page.effectiveDateFa}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight max-w-3xl [text-wrap:balance]">
            {page.titleFa}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
            {page.subtitleFa}
          </p>
        </div>
      </section>

      {/* بدنه دو ستونه با فهرست کناری */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* ستون کناری: فهرست بخش‌ها و دسترسی به سایر صفحات قانونی */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <h2 className="text-xs font-semibold text-slate-500">
                سرفصل‌های این صفحه
              </h2>
              <ul className="space-y-2 text-sm">
                {page.sectionsJson.map((sec, idx) => (
                  <li key={`${page.slug}-toc-${idx}`}>
                    <a
                      href={`#section-${idx + 1}`}
                      className="text-slate-700 hover:text-blue-600 transition-colors block leading-snug"
                    >
                      {sec.headingFa}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-3">
              <h2 className="text-xs font-semibold text-slate-500">
                سایر مستندات رسمی فروشگاه
              </h2>
              <ul className="space-y-2 text-sm">
                {allPages.map((p) => (
                  <li key={p.slug}>
                    <Link
                      href={`/${p.slug}`}
                      className={`block py-1 transition-colors ${
                        p.slug === page.slug
                          ? 'text-blue-600 font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p.titleFa}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          {/* ستون اصلی متن قانونی */}
          <article className="lg:col-span-8 space-y-8">
            {page.sectionsJson.map((section, idx) => (
              <section
                key={`${page.slug}-sec-${idx}`}
                id={`section-${idx + 1}`}
                className="pb-8 border-b border-slate-200 last:border-b-0 space-y-4 scroll-mt-24"
              >
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                  {section.headingFa}
                </h2>
                <p className="text-sm sm:text-base text-slate-700 leading-8 max-w-[72ch] whitespace-pre-line">
                  {section.bodyFa}
                </p>

                {section.highlightsFa && section.highlightsFa.length > 0 && (
                  <ul className="space-y-2.5 pt-2">
                    {section.highlightsFa.map((point, pIdx) => (
                      <li
                        key={`${page.slug}-hl-${idx}-${pIdx}`}
                        className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed"
                      >
                        <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-1" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            {extraContent}
          </article>
        </div>
      </main>

      <StorefrontTrustFooter settings={settings} />
      <FloatingSupportWidget settings={settings} />
    </div>
  );
}
