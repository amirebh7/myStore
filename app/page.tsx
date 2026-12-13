import React from 'react';
import ChapterOneWorkspace, {
  FoundationSnapshot,
} from '../components/ChapterOneWorkspace.tsx';
import { getChapterOneFoundationSnapshot } from '../src/db/queries.ts';
import { getChapterTenLaunchSnapshot } from '../src/db/chapter10-queries.ts';
import type { ChapterTenLaunchSnapshot } from '../lib/launch/trust-and-backup.ts';
import { getChapterElevenPricingSnapshot } from '../src/db/chapter11-queries.ts';
import type { ChapterElevenPricingSnapshot } from '../lib/pricing/currency-pricing-engine.ts';
import { getChapterTwelveAccountingSnapshot } from '../src/db/chapter12-queries.ts';
import type { ChapterTwelveAccountingSnapshot } from '../lib/accounting/cost-and-pricing-engine.ts';
import { getChapterThirteenMarketplaceSnapshot } from '../src/db/chapter13-queries.ts';
import type { ChapterThirteenMarketplaceSnapshot } from '../lib/marketplace/channel-sync-engine.ts';
import { getChapterFourteenSnapshot } from '../src/db/chapter14-queries.ts';
import type { ChapterFourteenSnapshot } from '../lib/b2b/b2b-bundle-bnpl-engine.ts';
import { getChapterFifteenSnapshot } from '../src/db/chapter15-queries.ts';
import type { ChapterFifteenSnapshot } from '../lib/crm/rfm-crm-engine.ts';
import { getChapterSixteenSnapshot } from '../src/db/chapter16-queries.ts';
import type { ChapterSixteenSnapshot } from '../lib/pricing/competitor-repricing-engine.ts';
import { getChapterSeventeenSnapshot } from '../src/db/chapter17-queries.ts';
import type { ChapterSeventeenSnapshot } from '../lib/tax-shipping/moadian-postex-engine.ts';
import { getChapterEighteenSnapshot } from '../src/db/chapter18-queries.ts';
import type { ChapterEighteenSnapshot } from '../lib/ecosystem/marketplace-affiliate-engine.ts';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let snapshot: FoundationSnapshot = {
    vendors: [],
    warehouses: [],
    categories: [],
    products: [],
    variants: [],
    stocks: [],
    orders: [],
    auditLogs: [],
  };

  let launchOps: ChapterTenLaunchSnapshot | null = null;
  let pricing: ChapterElevenPricingSnapshot | null = null;
  let accounting: ChapterTwelveAccountingSnapshot | null = null;
  let marketplace: ChapterThirteenMarketplaceSnapshot | null = null;
  let b2bBnpl: ChapterFourteenSnapshot | null = null;
  let crmMarketing: ChapterFifteenSnapshot | null = null;
  let competitorRepricing: ChapterSixteenSnapshot | null = null;
  let taxShipping: ChapterSeventeenSnapshot | null = null;
  let ecosystem: ChapterEighteenSnapshot | null = null;

  try {
    const raw = await getChapterOneFoundationSnapshot();
    snapshot = JSON.parse(JSON.stringify(raw)) as FoundationSnapshot;
  } catch {
    // Graceful empty snapshot fallback when Cloud SQL socket is not attached
  }

  try {
    launchOps = await getChapterTenLaunchSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterTenLaunchOpsHub
  }

  try {
    pricing = await getChapterElevenPricingSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterElevenPricingHub
  }

  try {
    accounting = await getChapterTwelveAccountingSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterTwelveAccountingHub
  }

  try {
    marketplace = await getChapterThirteenMarketplaceSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterThirteenMarketplaceHub
  }

  try {
    b2bBnpl = await getChapterFourteenSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterFourteenB2bBundleBnplHub
  }

  try {
    crmMarketing = await getChapterFifteenSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterFifteenCrmMarketingHub
  }

  try {
    competitorRepricing = await getChapterSixteenSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterSixteenRepricingHub
  }

  try {
    taxShipping = await getChapterSeventeenSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterSeventeenTaxShippingHub
  }

  try {
    ecosystem = await getChapterEighteenSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterEighteenEcosystemHub
  }

  return (
    <ChapterOneWorkspace
      initialSnapshot={snapshot}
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
  );
}
