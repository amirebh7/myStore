import React from 'react';
import ChapterOneWorkspace, {
  FoundationSnapshot,
} from '../components/ChapterOneWorkspace.tsx';
import { getChapterOneFoundationSnapshot } from '../src/db/queries.ts';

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

  try {
    const raw = await getChapterOneFoundationSnapshot();
    snapshot = JSON.parse(JSON.stringify(raw)) as FoundationSnapshot;
  } catch (error) {
    console.error('Error loading initial snapshot in HomePage:', error);
  }

  return <ChapterOneWorkspace initialSnapshot={snapshot} />;
}
