import type { MetadataRoute } from 'next';
import { getSiteBaseUrl } from '../lib/seo/seo-and-feeds.ts';

/**
 * فایل استاندارد robots.txt — باز گذاشتن خزنده‌های گوگل، ترب و ایمالز و مسدودسازی مسیرهای خصوصی BFF
 */
export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteBaseUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/products/',
          '/blog/',
          '/api/bff/media/stream',
          '/api/feeds/torob',
          '/api/feeds/emalls',
        ],
        disallow: [
          '/api/',
          '/dashboard',
          '/cart',
          '/login',
          '/register',
          '/*?',
        ],

      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
