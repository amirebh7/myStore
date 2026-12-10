import type { MetadataRoute } from 'next';
import {
  getPublishedBlogPosts,
  getStorefrontCatalogForSeo,
} from '../src/db/chapter9-queries.ts';
import { getSiteBaseUrl } from '../lib/seo/seo-and-feeds.ts';

export const dynamic = 'force-dynamic';

/**
 * نقشه سایت پویا (Dynamic Sitemap XML) برای گوگل، ترب و ایمالز
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteBaseUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.65,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.65,
    },
    {
      url: `${baseUrl}/return-policy`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.75,
    },
  ];

  try {
    const [catalog, posts] = await Promise.all([
      getStorefrontCatalogForSeo(),
      getPublishedBlogPosts(),
    ]);

    const productRoutes: MetadataRoute.Sitemap = catalog.map((p) => ({
      url: `${baseUrl}/products/${p.slug}`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    }));

    const blogRoutes: MetadataRoute.Sitemap = posts.map((post) => ({
      url: `${baseUrl}/blog/${post.slug}`,
      lastModified: new Date(post.updatedAt),
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

    return [...staticRoutes, ...productRoutes, ...blogRoutes];
  } catch (error) {
    console.error('Dynamic sitemap generation fallback:', error);
    return staticRoutes;
  }
}
