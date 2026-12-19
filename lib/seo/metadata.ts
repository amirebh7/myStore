import type { Metadata } from 'next';
import { getSiteBaseUrl } from './seo-and-feeds.ts';

const SITE_NAME = 'فولاد و قله';

function normalizedTitle(title: string): string {
  const clean = title.replace(/\s+/g, ' ').trim();
  if (!clean) return SITE_NAME;
  return clean.includes(SITE_NAME) ? clean : `${clean} | ${SITE_NAME}`;
}

function normalizedDescription(description: string): string {
  const clean = description.replace(/\s+/g, ' ').trim();
  if (!clean) return 'فروشگاه تخصصی ابزارآلات و تجهیزات کمپینگ فولاد و قله.';
  const chars = Array.from(clean);
  return chars.length > 160 ? `${chars.slice(0, 157).join('').trimEnd()}…` : clean;
}

export function createPageMetadata(params: {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
  type?: 'website' | 'article';
  image?: string | null;
  imageAlt?: string;
  keywords?: string[];
  publishedTime?: string | Date;
  modifiedTime?: string | Date;
}): Metadata {
  const title = normalizedTitle(params.title);
  const description = normalizedDescription(params.description);
  const baseUrl = getSiteBaseUrl();
  const canonicalUrl = new URL(params.path.startsWith('/') ? params.path : `/${params.path}`, baseUrl).toString();
  const imageUrl = params.image ? new URL(params.image, baseUrl).toString() : undefined;
  const type = params.type || 'website';
  const robots = params.noIndex
    ? { index: false, follow: false, googleBot: { index: false, follow: false } }
    : { index: true, follow: true, googleBot: { index: true, follow: true } };

  return {
    title,
    description,
    keywords: params.keywords,
    alternates: { canonical: canonicalUrl },
    robots,
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: SITE_NAME,
      locale: 'fa_IR',
      type,
      ...(imageUrl
        ? {
            images: [
              {
                url: imageUrl,
                alt: params.imageAlt || title,
              },
            ],
          }
        : {}),
      ...(type === 'article' && params.publishedTime
        ? { publishedTime: new Date(params.publishedTime).toISOString() }
        : {}),
      ...(type === 'article' && params.modifiedTime
        ? { modifiedTime: new Date(params.modifiedTime).toISOString() }
        : {}),
    },
    twitter: {
      card: imageUrl ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(imageUrl ? { images: [imageUrl] } : {}),
    },
  };
}
