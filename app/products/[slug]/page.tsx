import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProductSsrDetailBySlug } from '../../../src/db/chapter9-queries.ts';
import {
  buildProductJsonLdSchemas,
  buildTorobEmallsMetaTags,
  computeProductReviewSummary,
  getSiteBaseUrl,
  resolveProductImagePublicPath,
  safeJsonLdStringify,
  type SeoFeedProductInput,
} from '../../../lib/seo/seo-and-feeds.ts';
import ProductDetailClient from '../../../components/ProductDetailClient.tsx';

export const dynamic = 'force-dynamic';

function mapDetailToSeoInput(
  detail: NonNullable<Awaited<ReturnType<typeof getProductSsrDetailBySlug>>>
): SeoFeedProductInput {
  return {
    id: detail.product.id,
    skuBase: detail.product.skuBase,
    slug: detail.product.slug,
    titleFa: detail.product.titleFa,
    brandFa: detail.product.brandFa,
    categoryNameFa: detail.categoryNameFa,
    isInquireOnly: detail.product.isInquireOnly,
    syncTorob: detail.product.syncTorob,
    specsJson: detail.product.specsJson || {},
    imagePath: resolveProductImagePublicPath(detail.product.imageKey),
    variants: detail.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      colorFa: v.colorFa,
      sizeOrModelFa: v.sizeOrModelFa,
      warrantyFa: v.warrantyFa,
      priceToman: v.priceToman,
      sellableQty: v.sellableQty,
    })),
    approvedReviews: detail.approvedReviews.map((r) => ({
      authorNameFa: r.authorNameFa,
      overallRating: r.overallRating,
      buildQualityRating: r.buildQualityRating,
      valueForMoneyRating: r.valueForMoneyRating,
      ergonomicsDurabilityRating: r.ergonomicsDurabilityRating,
      titleFa: r.titleFa,
      bodyFa: r.bodyFa,
      isVerifiedBuyer: r.isVerifiedBuyer,
      createdAt: r.createdAt,
    })),
    approvedQuestions: detail.approvedQuestions.map((q) => ({
      questionFa: q.questionFa,
      answerFa: q.answerFa,
    })),
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getProductSsrDetailBySlug(slug);
  if (!detail) {
    return {
      title: 'محصول یافت نشد | فولاد و قله',
    };
  }

  const baseUrl = getSiteBaseUrl();
  const seoInput = mapDetailToSeoInput(detail);
  const torobEmallsMeta = buildTorobEmallsMetaTags(seoInput);
  const canonicalUrl = `${baseUrl}/products/${detail.product.slug}`;
  const description = `خرید ${detail.product.titleFa} برند ${detail.product.brandFa} با ضمانت اصالت سریال، بررسی نظرات خریداران واقعی و ارسال سریع از فروشگاه فولاد و قله.`;

  return {
    title: `${detail.product.titleFa} | فولاد و قله`,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${detail.product.titleFa} | فولاد و قله`,
      description,
      url: canonicalUrl,
      siteName: 'فولاد و قله',
      type: 'website',
      images: [{ url: `${baseUrl}${seoInput.imagePath}` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${detail.product.titleFa} | فولاد و قله`,
      description,
    },
    // تزریق مستقیم متاتگ‌های رسمی ترب و ایمالز داخل <head>
    other: torobEmallsMeta,
  };
}

export default async function ProductSsrPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const detail = await getProductSsrDetailBySlug(slug);
  if (!detail) {
    notFound();
  }

  const baseUrl = getSiteBaseUrl();
  const seoInput = mapDetailToSeoInput(detail);
  const reviewSummary = computeProductReviewSummary(detail.approvedReviews);
  const { productSchema, faqSchema, breadcrumbSchema } =
    buildProductJsonLdSchemas(seoInput, baseUrl);

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Schema.org JSON-LD (Product + FAQPage + BreadcrumbList) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLdStringify(productSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLdStringify(breadcrumbSchema),
        }}
      />
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: safeJsonLdStringify(faqSchema),
          }}
        />
      )}

      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <Link
            href="/"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            فولاد و قله
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <Link
              href="/#chapter-9-hub"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              ویترین فروشگاه
            </Link>
            <Link
              href="/blog"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              مجله تخصصی
            </Link>
            <a
              href="/api/feeds/torob"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              فید ترب
            </a>
            <a
              href="/api/feeds/emalls"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              فید ایمالز
            </a>
          </nav>

          <Link
            href="/#catalog-grid"
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            بازگشت به فروشگاه
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        {/* Clean Breadcrumb */}
        <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Link href="/" className="hover:text-slate-900">
            فولاد و قله
          </Link>
          <span aria-hidden="true">/</span>
          <span>{detail.categoryNameFa}</span>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-medium">
            {detail.product.titleFa}
          </span>
        </div>

        <ProductDetailClient
          product={{
            id: detail.product.id,
            skuBase: detail.product.skuBase,
            slug: detail.product.slug,
            titleFa: detail.product.titleFa,
            brandFa: detail.product.brandFa,
            categoryNameFa: detail.categoryNameFa,
            isInquireOnly: detail.product.isInquireOnly,
            requiresSerial: detail.product.requiresSerial,
            weightGrams: detail.product.weightGrams,
            dimensionsCm: detail.product.dimensionsCm,
            imagePath: seoInput.imagePath,
            imageKey: detail.product.imageKey,
            specsJson: detail.product.specsJson || {},
          }}
          variants={detail.variants.map((v) => ({
            id: v.id,
            sku: v.sku,
            colorFa: v.colorFa,
            sizeOrModelFa: v.sizeOrModelFa,
            warrantyFa: v.warrantyFa,
            priceToman: v.priceToman,
            b2bPriceToman: v.b2bPriceToman,
            sellableQty: v.sellableQty,
          }))}
          initialReviews={detail.approvedReviews.map((r) => ({
            id: r.id,
            reviewCode: r.reviewCode,
            authorNameFa: r.authorNameFa,
            isVerifiedBuyer: r.isVerifiedBuyer,
            overallRating: r.overallRating,
            buildQualityRating: r.buildQualityRating,
            valueForMoneyRating: r.valueForMoneyRating,
            ergonomicsDurabilityRating: r.ergonomicsDurabilityRating,
            titleFa: r.titleFa,
            bodyFa: r.bodyFa,
            prosJson: r.prosJson ?? [],
            consJson: r.consJson ?? [],
            helpfulCount: r.helpfulCount,
            createdAt: new Date(r.createdAt).toISOString(),
          }))}
          initialQuestions={detail.approvedQuestions.map((q) => ({
            id: q.id,
            questionCode: q.questionCode,
            askerNameFa: q.askerNameFa,
            questionFa: q.questionFa,
            answerFa: q.answerFa,
            answeredByNameFa: q.answeredByNameFa,
            createdAt: new Date(q.createdAt).toISOString(),
          }))}
          relatedPosts={detail.relatedPosts.map((p) => ({
            slug: p.slug,
            titleFa: p.titleFa,
            categoryFa: p.categoryFa,
            readingTimeMinutes: p.readingTimeMinutes,
          }))}
          reviewSummary={reviewSummary}
        />
      </main>
    </div>
  );
}
