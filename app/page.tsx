import React from 'react';
import ChapterOneWorkspace, {
  FoundationSnapshot,
} from '../components/ChapterOneWorkspace.tsx';
import { getChapterOneFoundationSnapshot } from '../src/db/queries.ts';
import { getChapterTenLaunchSnapshot } from '../src/db/chapter10-queries.ts';
import { getChapterElevenPricingSnapshot } from '../src/db/chapter11-queries.ts';
import type { ChapterTenLaunchSnapshot } from '../lib/launch/trust-and-backup.ts';
import type { ChapterElevenPricingSnapshot } from '../lib/pricing/currency-pricing-engine.ts';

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
  let pricingEngine: ChapterElevenPricingSnapshot | null = null;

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
    pricingEngine = await getChapterElevenPricingSnapshot();
  } catch {
    // Graceful fallback handled inside ChapterElevenPricingHub
  }

  return (
    <ChapterOneWorkspace
      initialSnapshot={snapshot}
      initialLaunchOps={launchOps}
      initialPricingEngine={pricingEngine}
    />
  );
}
