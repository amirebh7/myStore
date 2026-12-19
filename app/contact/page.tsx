import React from 'react';
import type { Metadata } from 'next';
import { createPageMetadata } from '../../lib/seo/metadata.ts';
import { Phone, Mail, MapPin, Clock } from 'lucide-react';
import { loadLegalPageSsrBundle } from '../../lib/launch/legal-ssr-helper.ts';
import LegalPageShell from '../../components/LegalPageShell.tsx';
import ContactInquiryForm from '../../components/ContactInquiryForm.tsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { page } = await loadLegalPageSsrBundle('contact');
  return createPageMetadata({
    title: page.titleFa,
    description: page.seoDescriptionFa,
    path: '/contact',
  });
}

export default async function ContactPage() {
  const bundle = await loadLegalPageSsrBundle('contact');
  const { settings } = bundle;

  return (
    <LegalPageShell
      page={bundle.page}
      settings={settings}
      allPages={bundle.allPages}
      extraContent={
        <div className="space-y-8 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Phone className="w-4 h-4 text-blue-600" />
                <span>تلفن پشتیبانی و فروش</span>
              </div>
              <div className="text-sm font-bold font-mono tabular-nums text-slate-900" dir="ltr">
                {settings.supportPhone}
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Mail className="w-4 h-4 text-blue-600" />
                <span>پست الکترونیک رسمی</span>
              </div>
              <div className="text-sm font-bold font-mono text-slate-900" dir="ltr">
                {settings.supportEmail}
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Clock className="w-4 h-4 text-blue-600" />
                <span>ساعات پاسخگویی</span>
              </div>
              <div className="text-sm text-slate-800 leading-relaxed">
                {settings.supportHoursFa}
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <MapPin className="w-4 h-4 text-blue-600" />
                <span>نشانی مرکز پردازش و کد پستی</span>
              </div>
              <div className="text-sm text-slate-800 leading-relaxed">
                {settings.storeAddressFa}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500">
                کد پستی: {settings.storePostalCode}
              </div>
            </div>
          </div>

          <ContactInquiryForm />
        </div>
      }
    />
  );
}
