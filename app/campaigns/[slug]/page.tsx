import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import CampaignLandingClient from '../../../components/CampaignLandingClient.tsx';
import { getCampaignLandingBySlug } from '../../../src/db/chapter15-queries.ts';

export const dynamic = 'force-dynamic';

export default async function CampaignDetailPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const { campaign, featuredVariants } = await getCampaignLandingBySlug(slug);

  if (!campaign || campaign.status !== 'PUBLISHED') {
    notFound();
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-slate-900">
              فولاد و قله
            </span>
            <span className="text-xs text-slate-400">|</span>
            <span className="text-xs text-slate-600">
              صفحه اختصاصی کمپین بازاریابی (فصل ۱۵)
            </span>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>بازگشت به پنل مدیریت و فروشگاه</span>
          </Link>
        </div>

        <CampaignLandingClient
          campaign={campaign}
          featuredVariants={featuredVariants}
        />
      </div>
    </main>
  );
}
