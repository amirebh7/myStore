/**
 * فصل ۹ — موتور سئو فنی، Schema.org JSON-LD، متاتگ‌های ترب و ایمالز و تولیدکننده فیدهای زنده
 */

import { getCatalogImageUrl } from '../media/catalog-images.ts';

export interface SeoFeedProductInput {
  id: number;
  skuBase: string;
  slug: string;
  titleFa: string;
  brandFa: string;
  categoryNameFa: string;
  isInquireOnly: boolean;
  syncTorob: boolean;
  specsJson: Record<string, string>;
  imagePath: string;
  variants: Array<{
    id: number;
    sku: string;
    colorFa: string;
    sizeOrModelFa: string;
    warrantyFa: string;
    priceToman: number;
    sellableQty: number;
  }>;
  approvedReviews?: Array<{
    authorNameFa: string;
    overallRating: number;
    buildQualityRating: number;
    valueForMoneyRating: number;
    ergonomicsDurabilityRating: number;
    titleFa: string;
    bodyFa: string;
    isVerifiedBuyer: boolean;
    createdAt: string | Date;
  }>;
  approvedQuestions?: Array<{
    questionFa: string;
    answerFa: string | null;
  }>;
}

export function getSiteBaseUrl(requestOrigin?: string): string {
  const configured = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  const candidate = configured || (process.env.NODE_ENV !== 'production' ? requestOrigin : undefined) || 'https://foolad-gholleh.ir';
  try {
    const parsed = new URL(candidate);
    const localHttp =
      process.env.NODE_ENV !== 'production' &&
      parsed.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]', '::1'].includes(parsed.hostname);
    if (parsed.protocol !== 'https:' && !localHttp) {
      return 'https://foolad-gholleh.ir';
    }
    return parsed.origin;
  } catch {
    return 'https://foolad-gholleh.ir';
  }
}

/**
 * سریال‌سازی امن JSON-LD با خنثی‌سازی کاراکترهای شکستن تگ script
 */
export function safeJsonLdStringify(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function escapeFeedXml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function resolveProductImagePublicPath(imageKey: string): string {
  return getCatalogImageUrl(imageKey);
}

export function computeProductReviewSummary(
  reviews: Array<{
    overallRating: number;
    buildQualityRating: number;
    valueForMoneyRating: number;
    ergonomicsDurabilityRating: number;
    isVerifiedBuyer: boolean;
    status?: string;
  }>
) {
  const approved = reviews.filter((r) => !r.status || r.status === 'APPROVED');
  const count = approved.length;
  if (count === 0) {
    return {
      count: 0,
      verifiedCount: 0,
      overallAvg: 0,
      buildQualityAvg: 0,
      valueForMoneyAvg: 0,
      ergonomicsDurabilityAvg: 0,
    };
  }
  const avg = (vals: number[]) =>
    Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));

  return {
    count,
    verifiedCount: approved.filter((r) => r.isVerifiedBuyer).length,
    overallAvg: avg(approved.map((r) => r.overallRating)),
    buildQualityAvg: avg(approved.map((r) => r.buildQualityRating)),
    valueForMoneyAvg: avg(approved.map((r) => r.valueForMoneyRating)),
    ergonomicsDurabilityAvg: avg(
      approved.map((r) => r.ergonomicsDurabilityRating)
    ),
  };
}

export function computeProductPricingAndStock(product: SeoFeedProductInput) {
  const totalSellableQty = product.variants.reduce(
    (sum, v) => sum + Math.max(0, v.sellableQty),
    0
  );
  const inStockVariants = product.variants.filter((v) => v.sellableQty > 0);
  const activePool =
    inStockVariants.length > 0 ? inStockVariants : product.variants;

  const sortedByPrice = [...activePool].sort(
    (a, b) => a.priceToman - b.priceToman
  );
  const primaryVariant = sortedByPrice[0] ?? null;
  const highestPrice =
    activePool.length > 0
      ? Math.max(...activePool.map((v) => v.priceToman))
      : 0;

  const isAvailable = !product.isInquireOnly && totalSellableQty > 0;
  const currentPriceToman = isAvailable ? (primaryVariant?.priceToman ?? 0) : 0;
  const oldPriceToman =
    isAvailable && highestPrice > currentPriceToman
      ? highestPrice
      : isAvailable && currentPriceToman > 0
        ? Math.round(currentPriceToman * 1.08)
        : 0;

  return {
    isAvailable,
    totalSellableQty,
    primaryVariant,
    currentPriceToman,
    oldPriceToman,
    guaranteeFa:
      primaryVariant?.warrantyFa || 'ضمانت اصالت و سلامت فیزیکی فولاد و قله',
  };
}

/**
 * تولید متاتگ‌های رسمی ترب و ایمالز جهت تزریق مستقیم در <head> صفحه SSR محصول
 */
export function buildTorobEmallsMetaTags(
  product: SeoFeedProductInput
): Record<string, string> {
  const pricing = computeProductPricingAndStock(product);
  return {
    product_id: product.skuBase,
    product_name: product.titleFa,
    product_price: String(pricing.currentPriceToman),
    product_old_price: String(pricing.oldPriceToman),
    availability: pricing.isAvailable ? 'instock' : 'outofstock',
    guarantee: pricing.guaranteeFa,
  };
}

/**
 * تولید اسکیمای JSON-LD محصول (Product + AggregateRating + Reviews)، پرسش‌وپاسخ (FAQPage) و مسیر راهنما (BreadcrumbList)
 */
export function buildProductJsonLdSchemas(
  product: SeoFeedProductInput,
  baseUrl: string
) {
  const pricing = computeProductPricingAndStock(product);
  const reviews = product.approvedReviews ?? [];
  const summary = computeProductReviewSummary(reviews);
  const productUrl = `${baseUrl}/products/${product.slug}`;

  const productSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.titleFa,
    sku: pricing.primaryVariant?.sku || product.skuBase,
    mpn: product.skuBase,
    category: product.categoryNameFa,
    brand: {
      '@type': 'Brand',
      name: product.brandFa,
    },
    description: `${product.titleFa} — برند ${product.brandFa} با ${pricing.guaranteeFa} و ارسال مستقیم از انبارهای رسمی فروشگاه فولاد و قله.`,
    image: [new URL(product.imagePath, baseUrl).toString()],
    ...(!product.isInquireOnly && (pricing.primaryVariant?.priceToman ?? 0) > 0
      ? {
          offers: {
            '@type': 'Offer',
            url: productUrl,
            priceCurrency: 'IRR',
            // Store prices are Toman; Schema.org expects the ISO currency IRR (Rial).
            price: String((pricing.primaryVariant?.priceToman ?? 0) * 10),
            availability: pricing.isAvailable
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: {
              '@type': 'Organization',
              name: 'فولاد و قله',
              url: baseUrl,
            },
          },
        }
      : {}),
  };

  if (summary.count > 0) {
    productSchema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: String(summary.overallAvg),
      reviewCount: String(summary.count),
      bestRating: '5',
      worstRating: '1',
    };
    productSchema.review = reviews.slice(0, 5).map((r) => ({
      '@type': 'Review',
      author: {
        '@type': 'Person',
        name: r.authorNameFa,
      },
      datePublished: new Date(r.createdAt).toISOString().slice(0, 10),
      name: r.titleFa,
      reviewBody: r.bodyFa,
      reviewRating: {
        '@type': 'Rating',
        ratingValue: String(r.overallRating),
        bestRating: '5',
        worstRating: '1',
      },
    }));
  }

  const answeredQuestions = (product.approvedQuestions ?? []).filter(
    (q) => q.answerFa && q.answerFa.trim().length > 0
  );

  const faqSchema =
    answeredQuestions.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: answeredQuestions.map((q) => ({
            '@type': 'Question',
            name: q.questionFa,
            acceptedAnswer: {
              '@type': 'Answer',
              text: q.answerFa,
            },
          })),
        }
      : null;

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'فولاد و قله',
        item: baseUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: product.categoryNameFa,
        item: `${baseUrl}/#chapter-9-hub`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: product.titleFa,
        item: productUrl,
      },
    ],
  };

  return { productSchema, faqSchema, breadcrumbSchema };
}

export function buildBlogArticleJsonLd(
  post: {
    slug: string;
    titleFa: string;
    excerptFa: string;
    categoryFa: string;
    focusKeywordFa: string;
    authorNameFa: string;
    publishedAt: string | Date;
    updatedAt: string | Date;
    imageUrl?: string;
  },
  baseUrl: string
) {
  const articleUrl = `${baseUrl}/blog/${post.slug}`;
  return {
    articleSchema: {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      ...(post.imageUrl ? { image: [new URL(post.imageUrl, baseUrl).toString()] } : {}),
      headline: post.titleFa,
      description: post.excerptFa,
      articleSection: post.categoryFa,
      keywords: post.focusKeywordFa,
      inLanguage: 'fa-IR',
      mainEntityOfPage: articleUrl,
      datePublished: new Date(post.publishedAt).toISOString(),
      dateModified: new Date(post.updatedAt).toISOString(),
      author: {
        '@type': 'Person',
        name: post.authorNameFa,
      },
      publisher: {
        '@type': 'Organization',
        name: 'فولاد و قله',
        url: baseUrl,
        logo: { '@type': 'ImageObject', url: `${baseUrl}/icon.svg` },
      },
    },
    breadcrumbSchema: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'فولاد و قله',
          item: baseUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'مجله تخصصی و وبلاگ',
          item: `${baseUrl}/blog`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: post.titleFa,
          item: articleUrl,
        },
      ],
    },
  };
}

export function buildStorefrontHomeSchemas(
  baseUrl: string,
  contact: { phone?: string; email?: string; address?: string } = {}
) {
  const rawPhone = (contact.phone || '051-38429000').replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = '۰۱۲۳۴۵۶۷۸۹';
    const arabic = '٠١٢٣٤٥٦٧٨٩';
    return String(Math.max(persian.indexOf(digit), arabic.indexOf(digit)));
  });
  const phoneDigits = rawPhone.replace(/\D/g, '');
  const telephone = phoneDigits.startsWith('0098')
    ? `+${phoneDigits.slice(2)}`
    : phoneDigits.startsWith('98')
      ? `+${phoneDigits}`
      : phoneDigits.startsWith('0')
        ? `+98${phoneDigits.slice(1)}`
        : `+98${phoneDigits}`;
  return {
    organizationSchema: {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'فولاد و قله',
      url: baseUrl,
      logo: { '@type': 'ImageObject', url: `${baseUrl}/icon.svg` },
      description:
        'فروشگاه تخصصی ابزارآلات صنعتی ساختمانی و تجهیزات کمپینگ و کوهنوردی با گارانتی اصالت سریال و ارسال سراسری.',
      ...(contact.address
        ? {
            address: {
              '@type': 'PostalAddress',
              streetAddress: contact.address,
              addressCountry: 'IR',
            },
          }
        : {}),
      contactPoint: {
        '@type': 'ContactPoint',
        telephone,
        ...(contact.email ? { email: contact.email } : {}),
        contactType: 'customer service',
        areaServed: 'IR',
        availableLanguage: 'Persian',
      },
    },
    websiteSchema: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'فولاد و قله',
      url: baseUrl,
      inLanguage: 'fa-IR',
      potentialAction: {
        '@type': 'SearchAction',
        target: `${baseUrl}/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  };
}

/**
 * خروجی استاندارد API محصولات ترب (پشتیبانی از هر دو ساختار v2 و v3)
 */
export function buildTorobFeedPayload(params: {
  items: SeoFeedProductInput[];
  baseUrl: string;
  page?: number;
  pageSize?: number;
  apiVersion?: 'v2' | 'v3';
}) {
  const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 50));
  const page = Math.max(1, params.page ?? 1);
  const apiVersion = params.apiVersion ?? 'v3';

  // هر تنوع محصول می‌تواند با page_unique مستقل و product_group_id مشترک در فید ترب ثبت شود
  const flatVariants = params.items
    .filter((p) => p.syncTorob)
    .flatMap((p) => {
      if (p.variants.length === 0) return [];
      const maxPrice = Math.max(...p.variants.map((v) => v.priceToman));
      return p.variants.map((v) => {
        const isInStock = !p.isInquireOnly && v.sellableQty > 0;
        const currentPrice = isInStock ? v.priceToman : 0;
        const oldPrice =
          isInStock && maxPrice > v.priceToman
            ? maxPrice
            : isInStock
              ? Math.round(v.priceToman * 1.07)
              : 0;
        return {
          page_unique: v.sku,
          product_group_id: p.skuBase,
          title: `${p.titleFa} — ${v.colorFa} (${v.sizeOrModelFa})`,
          subtitle: `${p.brandFa} | ${v.sku}`,
          page_url: `${params.baseUrl}/products/${p.slug}?sku=${encodeURIComponent(
            v.sku
          )}`,
          current_price: currentPrice,
          old_price: oldPrice,
          availability:
            apiVersion === 'v3'
              ? isInStock
              : isInStock
                ? 'instock'
                : 'outofstock',
          category_name: p.categoryNameFa,
          guarantee: v.warrantyFa,
          image_links: [`${params.baseUrl}${p.imagePath}`],
          short_desc: `${p.titleFa} با ${v.warrantyFa}`,
          spec: {
            ...p.specsJson,
            رنگ: v.colorFa,
            'مدل / سایز': v.sizeOrModelFa,
            برند: p.brandFa,
          },
        };
      });
    });

  const count = flatVariants.length;
  const maxPages = Math.max(1, Math.ceil(count / pageSize));
  const offset = (page - 1) * pageSize;

  return {
    api_version: apiVersion,
    currency: 'IRT_TOMAN',
    count,
    max_pages: maxPages,
    page,
    products: flatVariants.slice(offset, offset + pageSize),
  };
}

/**
 * خروجی استاندارد XML فید ایمالز (Emalls Product Feed)
 */
export function buildEmallsFeedXml(params: {
  items: SeoFeedProductInput[];
  baseUrl: string;
}): string {
  const xmlItems = params.items
    .map((p) => {
      const pricing = computeProductPricingAndStock(p);
      return `  <item>
    <product_id>${escapeFeedXml(p.skuBase)}</product_id>
    <title>${escapeFeedXml(p.titleFa)}</title>
    <link>${escapeFeedXml(`${params.baseUrl}/products/${p.slug}`)}</link>
    <product_price>${pricing.currentPriceToman}</product_price>
    <old_price>${pricing.oldPriceToman}</old_price>
    <availability>${pricing.isAvailable ? 'in_stock' : 'out_of_stock'}</availability>
    <guarantee>${escapeFeedXml(pricing.guaranteeFa)}</guarantee>
    <category>${escapeFeedXml(p.categoryNameFa)}</category>
    <brand>${escapeFeedXml(p.brandFa)}</brand>
    <image_link>${escapeFeedXml(`${params.baseUrl}${p.imagePath}`)}</image_link>
  </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<products store="فولاد و قله" currency="TOMAN" generated_at="${new Date().toISOString()}">
${xmlItems}
</products>`;
}

export function buildEmallsFeedJson(params: {
  items: SeoFeedProductInput[];
  baseUrl: string;
}) {
  return {
    store: 'فولاد و قله',
    currency: 'TOMAN',
    count: params.items.length,
    products: params.items.map((p) => {
      const pricing = computeProductPricingAndStock(p);
      return {
        product_id: p.skuBase,
        title: p.titleFa,
        link: `${params.baseUrl}/products/${p.slug}`,
        product_price: pricing.currentPriceToman,
        old_price: pricing.oldPriceToman,
        availability: pricing.isAvailable ? 'in_stock' : 'out_of_stock',
        guarantee: pricing.guaranteeFa,
        category: p.categoryNameFa,
        brand: p.brandFa,
        image_link: `${params.baseUrl}${p.imagePath}`,
      };
    }),
  };
}
