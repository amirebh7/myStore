import React from 'react';
import { createPageMetadata } from '../lib/seo/metadata.ts';
import {
  buildStorefrontHomeSchemas,
  getSiteBaseUrl,
  safeJsonLdStringify,
} from '../lib/seo/seo-and-feeds.ts';
import StorefrontHomeClient from '../components/StorefrontHomeClient.tsx';
import type { FoundationSnapshot } from '../components/ChapterOneWorkspace.tsx';
import { getChapterOneFoundationSnapshot } from '../src/db/queries.ts';
import { getChapterTenLaunchSnapshot } from '../src/db/chapter10-queries.ts';
import type { LaunchSiteSettingsRecord } from '../lib/launch/trust-and-backup.ts';
import {
  buildDefaultStorefrontSnapshot,
  buildMergedHierarchicalCategories,
  pickPublicStorefrontSnapshot,
} from '../lib/catalog/storefront-data.ts';

export const dynamic = 'force-dynamic';
export const metadata = createPageMetadata({
  title: 'خرید ابزارآلات صنعتی و تجهیزات کمپینگ',
  description:
    'خرید ابزارآلات ساختمانی، دریل شارژی، تراز لیزری و تجهیزات کمپینگ با ضمانت اصالت و ارسال سراسری از فروشگاه فولاد و قله.',
  path: '/',
  keywords: ['خرید ابزارآلات صنعتی', 'ابزار ساختمانی', 'تجهیزات کمپینگ', 'دریل شارژی'],
});

export default async function HomePage() {
  let snapshot: FoundationSnapshot = buildDefaultStorefrontSnapshot();
  let siteSettings: LaunchSiteSettingsRecord | null = null;

  const [foundationRes, launchRes] = await Promise.allSettled([
    getChapterOneFoundationSnapshot(),
    getChapterTenLaunchSnapshot(),
  ]);

  if (foundationRes.status === 'fulfilled' && foundationRes.value) {
    try {
      const parsed = JSON.parse(
        JSON.stringify(foundationRes.value)
      ) as FoundationSnapshot;
      if (parsed.products && parsed.products.length > 0) {
        snapshot = pickPublicStorefrontSnapshot(parsed);
      }
    } catch {
      // Graceful storefront catalog fallback
    }
  }

  if (launchRes.status === 'fulfilled') {
    siteSettings = launchRes.value?.settings || null;
  }

  const hierarchicalCategories = buildMergedHierarchicalCategories(
    snapshot.categories
  );

  const schemas = buildStorefrontHomeSchemas(getSiteBaseUrl(), {
    phone: siteSettings?.supportPhone,
    email: siteSettings?.supportEmail,
    address: siteSettings?.storeAddressFa,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(schemas.organizationSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(schemas.websiteSchema) }}
      />
      <StorefrontHomeClient
        initialSnapshot={snapshot}
        initialCategories={hierarchicalCategories}
        siteSettings={siteSettings}
      />
    </>
  );
}
