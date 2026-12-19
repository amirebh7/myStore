import {
  DEFAULT_LAUNCH_SITE_SETTINGS,
  DEFAULT_LEGAL_PAGES,
  type LaunchSiteSettingsRecord,
  type LegalPageRecord,
  type LegalPageSlug,
} from './trust-and-backup.ts';
import { getChapterTenLaunchSnapshot } from '../../src/db/chapter10-queries.ts';

export interface LegalPageSsrBundle {
  page: LegalPageRecord;
  settings: LaunchSiteSettingsRecord;
  allPages: LegalPageRecord[];
}

/**
 * واکشی سمت سرور (SSR) محتوای صفحات قانونی و تنظیمات نمادهای اعتماد از PostgreSQL با Fallback امن
 */
export async function loadLegalPageSsrBundle(
  slug: LegalPageSlug
): Promise<LegalPageSsrBundle> {
  try {
    const snapshot = await getChapterTenLaunchSnapshot();
    const matched =
      snapshot.legalPages.find((item) => item.slug === slug) ??
      DEFAULT_LEGAL_PAGES[slug];

    return {
      page: matched,
      settings: snapshot.settings,
      allPages: snapshot.legalPages,
    };
  } catch (error) {
    console.error(`Failed to load SSR legal page (${slug}):`, error);
    return {
      page: DEFAULT_LEGAL_PAGES[slug],
      settings: DEFAULT_LAUNCH_SITE_SETTINGS,
      allPages: Object.values(DEFAULT_LEGAL_PAGES),
    };
  }
}
