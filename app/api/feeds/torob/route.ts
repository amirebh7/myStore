import { NextRequest, NextResponse } from 'next/server';
import { getStorefrontCatalogForSeo } from '../../../../src/db/chapter9-queries.ts';
import {
  buildTorobFeedPayload,
  getSiteBaseUrl,
} from '../../../../lib/seo/seo-and-feeds.ts';

export const dynamic = 'force-dynamic';

/**
 * فید رسمی API محصولات ترب (Torob Products API v2 / v3)
 * نمونه فراخوانی: GET /api/feeds/torob?page=1&v=v3
 */
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const page = Number(searchParams.get('page') || '1');
    const pageSize = Number(searchParams.get('page_size') || '50');
    const apiVersion = searchParams.get('v') === 'v2' ? 'v2' : 'v3';
    const baseUrl = getSiteBaseUrl(req.nextUrl.origin);

    const items = await getStorefrontCatalogForSeo();
    const payload = buildTorobFeedPayload({
      items,
      baseUrl,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 50,
      apiVersion,
    });

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
      },
    });
  } catch (error) {
    console.error('Torob feed generation failed:', error);
    return NextResponse.json(
      { ok: false, error: 'خطا در تولید فید زنده ترب.' },
      { status: 500 }
    );
  }
}
