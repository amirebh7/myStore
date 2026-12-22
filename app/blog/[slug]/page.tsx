import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { createPageMetadata } from '../../../lib/seo/metadata.ts';
import { notFound } from 'next/navigation';
import { getBlogPostDetailBySlug } from '../../../src/db/chapter9-queries.ts';
import {
  buildBlogArticleJsonLd,
  computeProductPricingAndStock,
  getSiteBaseUrl,
  safeJsonLdStringify,
} from '../../../lib/seo/seo-and-feeds.ts';
import { formatJalaliDate, formatToman } from '../../../lib/jalali.ts';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getBlogPostDetailBySlug(slug);
  if (!detail) {
    return createPageMetadata({
      title: 'مقاله یافت نشد',
      description: 'مقالهٔ درخواستی در مجله فولاد و قله یافت نشد.',
      path: `/blog/${encodeURIComponent(slug)}`,
      noIndex: true,
    });
  }

  const { post, relatedProducts } = detail;
  const image = relatedProducts[0]?.imagePath;
  return createPageMetadata({
    title: post.metaTitleFa || post.titleFa,
    description: post.metaDescriptionFa || post.excerptFa,
    path: `/blog/${encodeURIComponent(post.slug)}`,
    type: 'article',
    image,
    imageAlt: post.titleFa,
    keywords: [post.focusKeywordFa, post.categoryFa],
    publishedTime: post.publishedAt,
    modifiedTime: post.updatedAt,
  });
}

export default async function BlogPostDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const detail = await getBlogPostDetailBySlug(slug);
  if (!detail) {
    notFound();
  }

  const { post, relatedProducts } = detail;
  const baseUrl = getSiteBaseUrl();
  const { articleSchema, breadcrumbSchema } = buildBlogArticleJsonLd(
    {
      ...post,
      imageUrl: relatedProducts[0]?.imagePath,
    },
    baseUrl
  );

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLdStringify(articleSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLdStringify(breadcrumbSchema),
        }}
      />

      <header className="sticky top-0 z-30 bg-white md:bg-white/95 md:backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <Link
            href="/"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            فولاد و قله
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <Link
              href="/blog"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              همه مقالات
            </Link>
            <Link
              href="/#chapter-9-hub"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              ویترین فروشگاه
            </Link>
            <a
              href="/sitemap.xml"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              نقشه سایت
            </a>
          </nav>

          <Link
            href="/blog"
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            بازگشت به مجله
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        <article className="space-y-6">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-slate-900">
              فولاد و قله
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/blog" className="hover:text-slate-900">
              مجله تخصصی
            </Link>
            <span aria-hidden="true">/</span>
            <span>{post.categoryFa}</span>
          </div>

          <header className="space-y-3 border-b border-slate-200 pb-6">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-snug text-balance">
              {post.titleFa}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span>نویسنده: {post.authorNameFa}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                انتشار: {formatJalaliDate(post.publishedAt)}
              </span>
              <span aria-hidden="true">·</span>
              <span>زمان مطالعه: {formatToman(post.readingTimeMinutes)} دقیقه</span>
              <span aria-hidden="true">·</span>
              <span>کلیدواژه کانونی: {post.focusKeywordFa}</span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed pt-1">
              {post.excerptFa}
            </p>
          </header>

          {/* Structured Prose Paragraphs (Zero raw HTML injection) */}
          <div className="space-y-5 max-w-[72ch] text-[15px] leading-8 text-slate-800">
            {(post.contentParagraphsJson ?? []).map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
          </div>
        </article>

        {/* Linked Storefront Products */}
        {relatedProducts.length > 0 && (
          <section className="pt-8 border-t border-slate-200 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              محصولات پیشنهادی و مرتبط با این راهنما
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {relatedProducts.map((prod) => {
                const pricing = computeProductPricingAndStock(prod);
                return (
                  <Link
                    key={prod.id}
                    href={`/products/${prod.slug}`}
                    className="flex items-center gap-4 bg-white border border-slate-200 rounded-2xl p-3.5 hover:border-blue-600 transition-colors"
                  >
                    <Image
                      src={prod.imagePath}
                      alt={prod.titleFa}
                      width={80}
                      height={80}
                      sizes="80px"
                      loading="lazy"
                      className="h-20 w-20 shrink-0 rounded-xl bg-slate-100 object-cover"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-bold text-slate-900 line-clamp-2">
                        {prod.titleFa}
                      </div>
                      <div className="text-xs font-mono tabular-nums font-semibold text-blue-700">
                        {pricing.isAvailable
                          ? `${formatToman(pricing.currentPriceToman)} تومان`
                          : 'استعلام قیمت'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        مشاهده صفحه محصول SSR ←
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
