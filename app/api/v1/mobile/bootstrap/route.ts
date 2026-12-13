import { NextRequest, NextResponse } from 'next/server';
import { getChapterEighteenSnapshot } from '../../../../../src/db/chapter18-queries.ts';

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((x) => Number(x) || 0);
  const pb = b.split('.').map((x) => Number(x) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

export async function GET(req: NextRequest) {
  try {
    const snap = await getChapterEighteenSnapshot();
    const cfg = snap.mobileConfig;

    if (!cfg.mobileApiEnabled) {
      return NextResponse.json(
        {
          ok: false,
          code: 'MOBILE_API_MAINTENANCE',
          messageFa: 'سرویس اپلیکیشن موبایل موقتاً در حال به‌روزرسانی است.',
        },
        { status: 503 }
      );
    }

    const rawPlatform = (req.nextUrl.searchParams.get('platform') || 'android')
      .trim()
      .toLowerCase();
    const platform: 'ios' | 'android' = rawPlatform === 'ios' ? 'ios' : 'android';
    const rawVersion = (req.nextUrl.searchParams.get('appVersion') || '').trim();
    const clientVersion = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(rawVersion)
      ? rawVersion
      : '1.4.0';
    const rawAff = (req.nextUrl.searchParams.get('aff') || '').trim().toUpperCase();
    const affCode = /^[A-Z0-9_-]{3,32}$/.test(rawAff) ? rawAff : null;

    const minVersion =
      platform === 'ios' ? cfg.iosMinSupportedVersion : cfg.androidMinSupportedVersion;
    const latestVersion =
      platform === 'ios' ? cfg.iosLatestVersion : cfg.androidLatestVersion;
    const forceUpdateRequired = compareSemver(clientVersion, minVersion) < 0;

    const matchedAffiliate = affCode
      ? snap.affiliates.find((a) => a.affiliateCode === affCode && a.status === 'ACTIVE') ?? null
      : null;

    return NextResponse.json(
      {
        ok: true,
        apiVersion: 'v1',
        platform,
        compatibility: {
          clientVersion,
          minSupportedVersion: minVersion,
          latestVersion,
          forceUpdateRequired,
          forceUpdateMessageFa: cfg.forceUpdateMessageFa,
        },
        deepLinking: {
          scheme: cfg.deepLinkScheme,
          universalLinkDomain: cfg.universalLinkDomain,
          productRouteTemplate: `${cfg.deepLinkScheme}product/{slug}`,
        },
        features: {
          pushNotificationsEnabled: cfg.pushNotificationsEnabled,
          multiVendorCount: snap.kpis.activeVendorsCount,
          affiliateAttributionActive: Boolean(matchedAffiliate),
          attributedAffiliateCode: matchedAffiliate?.affiliateCode ?? null,
        },
        activeVendors: snap.vendors
          .filter((v) => v.status === 'APPROVED')
          .map((v) => ({
            vendorCode: v.vendorCode,
            shopNameFa: v.shopNameFa,
            cityFa: v.cityFa,
            primaryCategorySlug: v.primaryCategorySlug,
          })),
        commissionCategories: snap.commissionRules.map((c) => ({
          slug: c.categorySlug,
          titleFa: c.categoryTitleFa,
          domainType: c.domainType,
        })),
        generatedAtIso: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
          'X-Mobile-Api-Version': 'v1',
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'خطا در آماده‌سازی خروجی Bootstrap اپلیکیشن موبایل.',
      },
      { status: 500 }
    );
  }
}
