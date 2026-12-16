import React from 'react';
import StorefrontHomeClient from '../components/StorefrontHomeClient.tsx';
import type { FoundationSnapshot } from '../components/ChapterOneWorkspace.tsx';
import { getChapterOneFoundationSnapshot } from '../src/db/queries.ts';
import { getChapterTenLaunchSnapshot } from '../src/db/chapter10-queries.ts';
import type { LaunchSiteSettingsRecord } from '../lib/launch/trust-and-backup.ts';
import {
  buildDefaultStorefrontSnapshot,
  buildMergedHierarchicalCategories,
} from '../lib/catalog/storefront-data.ts';

export const dynamic = 'force-dynamic';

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
        snapshot = parsed;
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

  return (
    <StorefrontHomeClient
      initialSnapshot={snapshot}
      initialCategories={hierarchicalCategories}
      siteSettings={siteSettings}
    />
  );
}
