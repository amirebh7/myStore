import React from 'react';
import { createPageMetadata } from '../../lib/seo/metadata.ts';
import StorefrontHomeClient from '../../components/StorefrontHomeClient.tsx';
import type { FoundationSnapshot } from '../../components/ChapterOneWorkspace.tsx';
import { getChapterOneFoundationSnapshot } from '../../src/db/queries.ts';
import { getChapterTenLaunchSnapshot } from '../../src/db/chapter10-queries.ts';
import type { LaunchSiteSettingsRecord } from '../../lib/launch/trust-and-backup.ts';
import {
  buildDefaultStorefrontSnapshot,
  buildMergedHierarchicalCategories,
  pickPublicStorefrontSnapshot,
} from '../../lib/catalog/storefront-data.ts';

export const dynamic = 'force-dynamic';
export const metadata = createPageMetadata({
  title: 'همه محصولات',
  description: 'جستجو و مقایسه محصولات ابزارآلات ساختمانی و تجهیزات کمپینگ در فروشگاه فولاد و قله.',
  path: '/products',
  keywords: ['فروش ابزار', 'قیمت ابزار صنعتی', 'خرید تجهیزات کمپینگ'],
});

type CatalogSearchParams = {
  q?: string | string[];
  category?: string | string[];
  subcategory?: string | string[];
  offers?: string | string[];
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || '' : value || '';
}

export default async function ProductCatalogPage({
  searchParams,
}: {
  searchParams: Promise<CatalogSearchParams>;
}) {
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
      // Keep the default catalog if the database snapshot is malformed.
    }
  }

  if (launchRes.status === 'fulfilled') {
    siteSettings = launchRes.value?.settings || null;
  }

  const params = await searchParams;
  const categories = buildMergedHierarchicalCategories(snapshot.categories);

  return (
    <StorefrontHomeClient
      initialSnapshot={snapshot}
      initialCategories={categories}
      siteSettings={siteSettings}
      viewMode="catalog"
      initialCategorySlug={firstValue(params.category) || 'ALL'}
      initialSubcategorySlug={firstValue(params.subcategory) || 'ALL'}
      initialSearchQuery={firstValue(params.q)}
      initialOnlyOffers={firstValue(params.offers) === '1'}
    />
  );
}
