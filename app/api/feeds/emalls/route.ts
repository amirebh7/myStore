import { NextRequest, NextResponse } from 'next/server';
import { getStorefrontCatalogForSeo } from '../../../../src/db/chapter9-queries.ts';
import {
  buildEmallsFeedJson,
  buildEmallsFeedXml,
  getSiteBaseUrl,
} from '../../../../lib/seo/seo-and-feeds.ts';

export const dynamic = 'force-dynamic';

/**
 * فید رسمی محصولات ایمالز (Emalls XML & JSON Feed)
 * نمونه فراخوانی: GET /api/feeds/emalls?format=xml یا ?format=json
 */
export async function GET(req: NextRequest) {
  try {
    const format = req.nextUrl.searchParams.get('format') || 'xml';
    const baseUrl = getSiteBaseUrl(req.nextUrl.origin);
    const items = await getStorefrontCatalogForSeo();

    if (format === 'json') {
      return NextResponse.json(buildEmallsFeedJson({ items, baseUrl }), {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        },
      });
    }

    const xml = buildEmallsFeedXml({ items, baseUrl });
    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
      },
    });
  } catch (error) {
    console.error('Emalls feed generation failed:', error);
    return NextResponse.json(
      { ok: false, error: 'خطا در تولید فید زنده ایمالز.' },
      { status: 500 }
    );
  }
}
