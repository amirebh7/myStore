import React from 'react';
import type { Metadata } from 'next';
import { createPageMetadata } from '../../lib/seo/metadata.ts';
import { loadLegalPageSsrBundle } from '../../lib/launch/legal-ssr-helper.ts';
import LegalPageShell from '../../components/LegalPageShell.tsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { page } = await loadLegalPageSsrBundle('terms');
  return createPageMetadata({
    title: page.titleFa,
    description: page.seoDescriptionFa,
    path: '/terms',
  });
}

export default async function TermsPage() {
  const bundle = await loadLegalPageSsrBundle('terms');
  return (
    <LegalPageShell
      page={bundle.page}
      settings={bundle.settings}
      allPages={bundle.allPages}
    />
  );
}
