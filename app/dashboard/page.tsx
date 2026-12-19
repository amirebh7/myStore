import React from 'react';
import { createPageMetadata } from '../../lib/seo/metadata.ts';
import RoleDashboardShell from '../../components/RoleDashboardShell.tsx';
import ReactQueryProvider from '../../components/ReactQueryProvider.tsx';
import type { FoundationSnapshot } from '../../components/ChapterOneWorkspace.tsx';
import { getChapterOneFoundationSnapshot } from '../../src/db/queries.ts';
import { getChapterTenLaunchSnapshot } from '../../src/db/chapter10-queries.ts';
import type { ChapterTenLaunchSnapshot } from '../../lib/launch/trust-and-backup.ts';
import { getChapterElevenPricingSnapshot } from '../../src/db/chapter11-queries.ts';
import type { ChapterElevenPricingSnapshot } from '../../lib/pricing/currency-pricing-engine.ts';
import { getChapterTwelveAccountingSnapshot } from '../../src/db/chapter12-queries.ts';
import type { ChapterTwelveAccountingSnapshot } from '../../lib/accounting/cost-and-pricing-engine.ts';
import { getChapterThirteenMarketplaceSnapshot } from '../../src/db/chapter13-queries.ts';
import type { ChapterThirteenMarketplaceSnapshot } from '../../lib/marketplace/channel-sync-engine.ts';
import { getChapterFourteenSnapshot } from '../../src/db/chapter14-queries.ts';
import type { ChapterFourteenSnapshot } from '../../lib/b2b/b2b-bundle-bnpl-engine.ts';
import { getChapterFifteenSnapshot } from '../../src/db/chapter15-queries.ts';
import type { ChapterFifteenSnapshot } from '../../lib/crm/rfm-crm-engine.ts';
import { getChapterSixteenSnapshot } from '../../src/db/chapter16-queries.ts';
import type { ChapterSixteenSnapshot } from '../../lib/pricing/competitor-repricing-engine.ts';
import { getChapterSeventeenSnapshot } from '../../src/db/chapter17-queries.ts';
import type { ChapterSeventeenSnapshot } from '../../lib/tax-shipping/moadian-postex-engine.ts';
import { getChapterEighteenSnapshot } from '../../src/db/chapter18-queries.ts';
import type { ChapterEighteenSnapshot } from '../../lib/ecosystem/marketplace-affiliate-engine.ts';
import {
  buildDefaultStorefrontSnapshot,
  buildMergedHierarchicalCategories,
} from '../../lib/catalog/storefront-data.ts';

export const dynamic = 'force-dynamic';

export const metadata = createPageMetadata({
  title: 'داشبورد کاربری و مدیریت',
  description: 'پنل حساب کاربری و مدیریت فروشگاه فولاد و قله.',
  path: '/dashboard',
  noIndex: true,
});

export default async function DashboardPage() {
  let snapshot: FoundationSnapshot = buildDefaultStorefrontSnapshot();
  let launchOps: ChapterTenLaunchSnapshot | null = null;
  let pricing: ChapterElevenPricingSnapshot | null = null;
  let accounting: ChapterTwelveAccountingSnapshot | null = null;
  let marketplace: ChapterThirteenMarketplaceSnapshot | null = null;
  let b2bBnpl: ChapterFourteenSnapshot | null = null;
  let crmMarketing: ChapterFifteenSnapshot | null = null;
  let competitorRepricing: ChapterSixteenSnapshot | null = null;
  let taxShipping: ChapterSeventeenSnapshot | null = null;
  let ecosystem: ChapterEighteenSnapshot | null = null;

  const [
    foundationRes,
    launchRes,
    pricingRes,
    accountingRes,
    marketplaceRes,
    b2bRes,
    crmRes,
    competitorRes,
    taxRes,
    ecosystemRes,
  ] = await Promise.allSettled([
    getChapterOneFoundationSnapshot(),
    getChapterTenLaunchSnapshot(),
    getChapterElevenPricingSnapshot(),
    getChapterTwelveAccountingSnapshot(),
    getChapterThirteenMarketplaceSnapshot(),
    getChapterFourteenSnapshot(),
    getChapterFifteenSnapshot(),
    getChapterSixteenSnapshot(),
    getChapterSeventeenSnapshot(),
    getChapterEighteenSnapshot(),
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
      // Graceful fallback when snapshot serialization fails
    }
  }
  if (launchRes.status === 'fulfilled') launchOps = launchRes.value;
  if (pricingRes.status === 'fulfilled') pricing = pricingRes.value;
  if (accountingRes.status === 'fulfilled') accounting = accountingRes.value;
  if (marketplaceRes.status === 'fulfilled') marketplace = marketplaceRes.value;
  if (b2bRes.status === 'fulfilled') b2bBnpl = b2bRes.value;
  if (crmRes.status === 'fulfilled') crmMarketing = crmRes.value;
  if (competitorRes.status === 'fulfilled')
    competitorRepricing = competitorRes.value;
  if (taxRes.status === 'fulfilled') taxShipping = taxRes.value;
  if (ecosystemRes.status === 'fulfilled') ecosystem = ecosystemRes.value;

  const hierarchicalCategories = buildMergedHierarchicalCategories(
    snapshot.categories
  );

  return (
    <ReactQueryProvider>
      <RoleDashboardShell
        initialSnapshot={snapshot}
        initialCategories={hierarchicalCategories}
        initialLaunchOps={launchOps}
        initialPricing={pricing}
        initialAccounting={accounting}
        initialMarketplace={marketplace}
        initialB2bBnpl={b2bBnpl}
        initialCrmMarketing={crmMarketing}
        initialCompetitorRepricing={competitorRepricing}
        initialTaxShipping={taxShipping}
        initialEcosystem={ecosystem}
      />
    </ReactQueryProvider>
  );
}
