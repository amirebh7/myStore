import type { MetadataRoute } from 'next';
import {
  getPublishedBlogPosts,
  getStorefrontCatalogForSeo,
} from '../src/db/chapter9-queries.ts';
import { getPublishedCampaignSlugs } from '../src/db/chapter15-queries.ts';
import { getSiteBaseUrl } from '../lib/seo/seo-and-feeds.ts';

export const dynamic = 'force-dynamic';

/**
 * نقشه سایت پویا (Dynamic Sitemap XML) برای گوگل، ترب و ایمالز
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteBaseUrl();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/products`,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/blog`,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/about`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/contact`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/terms`,
      changeFrequency: 'monthly',
      priority: 0.65,
    },
    {
      url: `${baseUrl}/privacy`,
      changeFrequency: 'monthly',
      priority: 0.65,
    },
    {
      url: `${baseUrl}/return-policy`,
      changeFrequency: 'monthly',
      priority: 0.75,
    },
  ];

  try {
    const [catalog, posts, campaigns] = await Promise.all([
      getStorefrontCatalogForSeo(),
      getPublishedBlogPosts(),
      getPublishedCampaignSlugs(),
    ]);

    const productRoutes: MetadataRoute.Sitemap = catalog.map((p) => ({
      url: `${baseUrl}/products/${encodeURIComponent(p.slug)}`,
      changeFrequency: 'daily',
      priority: 0.9,
    }));

    const blogRoutes: MetadataRoute.Sitemap = posts.map((post) => ({
      url: `${baseUrl}/blog/${encodeURIComponent(post.slug)}`,
      lastModified: new Date(post.updatedAt),
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

    const campaignRoutes: MetadataRoute.Sitemap = campaigns.map((campaign) => ({
      url: `${baseUrl}/campaigns/${encodeURIComponent(campaign.slug)}`,
      lastModified: campaign.lastModified,
      changeFrequency: 'weekly',
      priority: 0.7,
    }));

    return [...staticRoutes, ...productRoutes, ...blogRoutes, ...campaignRoutes];
  } catch (error) {
    console.error('Dynamic sitemap generation fallback:', error);
    return staticRoutes;
  }
}
