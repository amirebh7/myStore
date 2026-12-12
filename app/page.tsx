import React from 'react';
import ChapterOneWorkspace, {
  FoundationSnapshot,
} from '../components/ChapterOneWorkspace.tsx';
import { getChapterOneFoundationSnapshot } from '../src/db/queries.ts';
import { getChapterTenLaunchSnapshot } from '../src/db/chapter10-queries.ts';
import type { ChapterTenLaunchSnapshot } from '../lib/launch/trust-and-backup.ts';
import { getChapterTwelveAccountingSnapshot } from '../src/db/chapter12-queries.ts';
import type { ChapterTwelveAccountingSnapshot } from '../lib/accounting/cost-and-pricing-engine.ts';
import { getChapterThirteenMarketplaceSnapshot } from '../src/db/chapter13-queries.ts';
import type { ChapterThirteenMarketplaceSnapshot } from '../lib/marketplace/channel-sync-engine.ts';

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
  let accounting: ChapterTwelveAccountingSnapshot | null = null;
  let marketplace: ChapterThirteenMarketplaceSnapshot | null = null;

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
    accounting = await getChapterTwelveAccountingSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterTwelveAccountingHub
  }

  try {
    marketplace = await getChapterThirteenMarketplaceSnapshot();
  } catch {
    // Graceful default fallback handled inside ChapterThirteenMarketplaceHub
  }

  return (
    <ChapterOneWorkspace
      initialSnapshot={snapshot}
      initialLaunchOps={launchOps}
      initialAccounting={accounting}
      initialMarketplace={marketplace}
    />
  );
}
