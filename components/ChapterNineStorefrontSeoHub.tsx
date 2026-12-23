'use client';

import React, { useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Smartphone,
  Star,
  BookOpen,
  Code2,
  UserCog,
  CheckCircle2,
  XCircle,
  ThumbsUp,
  ExternalLink,
  MessageSquare,
  Globe,
  RefreshCw,
  Send,
} from 'lucide-react';
import { formatJalaliDate, formatToman } from '../lib/jalali.ts';
import {
  buildProductJsonLdSchemas,
  buildTorobEmallsMetaTags,
  computeProductPricingAndStock,
  computeProductReviewSummary,
  resolveProductImagePublicPath,
  type SeoFeedProductInput,
} from '../lib/seo/seo-and-feeds.ts';
import type { FoundationSnapshot } from './ChapterOneWorkspace.tsx';

interface ChapterNineStorefrontSeoHubProps {
  snapshot: FoundationSnapshot;
  onSnapshotUpdate: (next: FoundationSnapshot) => void;
  onActionMessage: (msg: { type: 'success' | 'error'; text: string }) => void;
}

const REVIEW_STATUS_FA: Record<string, { label: string; tone: string }> = {
  PENDING: { label: 'در انتظار تایید پشتیبانی', tone: 'text-amber-700' },
  APPROVED: { label: 'منتشرشده در صفحه محصول و JSON-LD', tone: 'text-emerald-700' },
  REJECTED: { label: 'ردشده توسط پشتیبانی', tone: 'text-red-700' },
};

export default function ChapterNineStorefrontSeoHub({
  snapshot,
  onSnapshotUpdate,
  onActionMessage,
}: ChapterNineStorefrontSeoHubProps) {
  const [activeTab, setActiveTab] = useState<
    'MOBILE_STOREFRONT' | 'REVIEWS_AND_QA' | 'SEO_BLOG' | 'TOROB_EMALLS_JSONLD'
  >('MOBILE_STOREFRONT');
  const [busy, setBusy] = useState(false);

  // Active RBAC Operator Switcher
  const [actorUid, setActorUid] = useState<string>(
    snapshot.users?.[0]?.uid || 'STAFF-SUPER-01'
  );

  // Storefront Filter State
  const [storefrontCategoryId, setStorefrontCategoryId] = useState<number>(0);

  // Selected Product for Reviews / SEO Inspector
  const [selectedProductId, setSelectedProductId] = useState<number>(
    snapshot.products[0]?.id ?? 1
  );

  // Review Submission State
  const [reviewAuthorName, setReviewAuthorName] = useState('');
  const [reviewAuthorPhone, setReviewAuthorPhone] = useState('09121112233');
  const [buildQ, setBuildQ] = useState(5);
  const [valueQ, setValueQ] = useState(5);
  const [ergoQ, setErgoQ] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewPros, setReviewPros] = useState('');
  const [reviewCons, setReviewCons] = useState('');

  // Q&A State
  const [askerName, setAskerName] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState<Record<number, string>>({});

  // SEO Blog Composer State
  const [blogTitle, setBlogTitle] = useState('');
  const [blogSlug, setBlogSlug] = useState('');
  const [blogCategory, setBlogCategory] = useState('راهنمای خرید ابزار صنعتی');
  const [blogFocusKeyword, setBlogFocusKeyword] = useState('');
  const [blogMetaTitle, setBlogMetaTitle] = useState('');
  const [blogMetaDesc, setBlogMetaDesc] = useState('');
  const [blogReadingMins, setBlogReadingMins] = useState(5);
  const [blogExcerpt, setBlogExcerpt] = useState('');
  const [blogBody, setBlogBody] = useState('');
  const [blogRelatedIds, setBlogRelatedIds] = useState<number[]>(() =>
    snapshot.products.slice(0, 2).map((p) => p.id)
  );

  // Live Feed Inspector State
  const [liveFeedPreview, setLiveFeedPreview] = useState<{
    endpoint: string;
    contentType: string;
    body: string;
  } | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);

  const staffUsers = useMemo(() => snapshot.users ?? [], [snapshot.users]);
  const activeStaff = useMemo(
    () => staffUsers.find((u) => u.uid === actorUid) || staffUsers[0] || null,
    [staffUsers, actorUid]
  );

  const allReviews = useMemo(
    () => snapshot.productReviews ?? [],
    [snapshot.productReviews]
  );
  const allQuestions = useMemo(
    () => snapshot.productQuestions ?? [],
    [snapshot.productQuestions]
  );
  const allBlogPosts = useMemo(
    () => snapshot.blogPosts ?? [],
    [snapshot.blogPosts]
  );

  const catNameMap = useMemo(
    () => new Map(snapshot.categories.map((c) => [c.id, c.nameFa])),
    [snapshot.categories]
  );

  const productTitleMap = useMemo(
    () => new Map(snapshot.products.map((p) => [p.id, p.titleFa])),
    [snapshot.products]
  );

  // Build SEO-ready storefront product models from live snapshot
  const seoProducts = useMemo<SeoFeedProductInput[]>(() => {
    return snapshot.products.map((p) => {
      const pVars = snapshot.variants
        .filter((v) => v.productId === p.id)
        .map((v) => {
          const sellableQty = snapshot.stocks
            .filter((s) => s.variantId === v.id)
            .reduce((sum, s) => sum + Math.max(0, s.onHand - s.reserved), 0);
          return {
            id: v.id,
            sku: v.sku,
            colorFa: v.colorFa,
            sizeOrModelFa: v.sizeOrModelFa,
            warrantyFa: v.warrantyFa,
            priceToman: v.priceToman,
            sellableQty,
          };
        });

      const approvedReviews = allReviews
        .filter((r) => r.productId === p.id && r.status === 'APPROVED')
        .map((r) => ({
          authorNameFa: r.authorNameFa,
          overallRating: r.overallRating,
          buildQualityRating: r.buildQualityRating,
          valueForMoneyRating: r.valueForMoneyRating,
          ergonomicsDurabilityRating: r.ergonomicsDurabilityRating,
          titleFa: r.titleFa,
          bodyFa: r.bodyFa,
          isVerifiedBuyer: r.isVerifiedBuyer,
          createdAt: r.createdAt,
        }));

      const approvedQuestions = allQuestions
        .filter((q) => q.productId === p.id && q.status === 'APPROVED')
        .map((q) => ({
          questionFa: q.questionFa,
          answerFa: q.answerFa,
        }));

      return {
        id: p.id,
        skuBase: p.skuBase,
        slug: p.slug,
        titleFa: p.titleFa,
        brandFa: p.brandFa,
        categoryNameFa: catNameMap.get(p.categoryId) || 'تجهیزات تخصصی',
        isInquireOnly: p.isInquireOnly,
        syncTorob: p.syncTorob,
        specsJson: p.specsJson || {},
        imagePath: resolveProductImagePublicPath(p.imageKey),
        variants: pVars,
        approvedReviews,
        approvedQuestions,
      };
    });
  }, [
    snapshot.products,
    snapshot.variants,
    snapshot.stocks,
    allReviews,
    allQuestions,
    catNameMap,
  ]);

  const filteredStorefrontProducts = useMemo(() => {
    if (storefrontCategoryId === 0) return seoProducts;
    const catProdIds = new Set(
      snapshot.products
        .filter((p) => p.categoryId === storefrontCategoryId)
        .map((p) => p.id)
    );
    return seoProducts.filter((p) => catProdIds.has(p.id));
  }, [seoProducts, storefrontCategoryId, snapshot.products]);

  const inspectedSeoProduct = useMemo(
    () =>
      seoProducts.find((p) => p.id === selectedProductId) ||
      seoProducts[0] ||
      null,
    [seoProducts, selectedProductId]
  );

  const inspectedMetaTags = useMemo(() => {
    if (!inspectedSeoProduct) return null;
    return buildTorobEmallsMetaTags(inspectedSeoProduct);
  }, [inspectedSeoProduct]);

  const inspectedSchemas = useMemo(() => {
    if (!inspectedSeoProduct) return null;
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://foolad-gholleh.ir';
    return buildProductJsonLdSchemas(inspectedSeoProduct, origin);
  }, [inspectedSeoProduct]);

  const pendingReviewsCount = useMemo(
    () => allReviews.filter((r) => r.status === 'PENDING').length,
    [allReviews]
  );

  const callChapter9Bff = useCallback(
    async (payload: Record<string, unknown>) => {
      setBusy(true);
      try {
        const res = await fetch('/api/bff/storefront-seo', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'BFF-Client',
          },
          body: JSON.stringify({
            ...payload,
            actorUid,
          }),
        });
        const json = await res.json();
        if (json.snapshot) {
          onSnapshotUpdate(json.snapshot);
        }
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'عملیات فصل ۹ با خطا مواجه شد.');
        }
        onActionMessage({
          type: 'success',
          text: json.message || 'عملیات فصل ۹ با موفقیت انجام شد.',
        });
        return json;
      } catch (err) {
        onActionMessage({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'خطا در ارتباط با لایه BFF فصل ۹.',
        });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [actorUid, onSnapshotUpdate, onActionMessage]
  );

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callChapter9Bff({
      action: 'SUBMIT_REVIEW',
      productId: selectedProductId,
      authorNameFa: reviewAuthorName,
      authorPhone: reviewAuthorPhone,
      buildQualityRating: buildQ,
      valueForMoneyRating: valueQ,
      ergonomicsDurabilityRating: ergoQ,
      titleFa: reviewTitle,
      bodyFa: reviewBody,
      prosText: reviewPros,
      consText: reviewCons,
    });
    if (res?.ok) {
      setReviewAuthorName('');
      setReviewTitle('');
      setReviewBody('');
      setReviewPros('');
      setReviewCons('');
    }
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callChapter9Bff({
      action: 'SUBMIT_QUESTION',
      productId: selectedProductId,
      askerNameFa: askerName,
      questionFa: questionText,
    });
    if (res?.ok) {
      setAskerName('');
      setQuestionText('');
    }
  };

  const handlePublishBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callChapter9Bff({
      action: 'CREATE_BLOG_POST',
      titleFa: blogTitle,
      slug: blogSlug,
      categoryFa: blogCategory,
      focusKeywordFa: blogFocusKeyword,
      metaTitleFa: blogMetaTitle,
      metaDescriptionFa: blogMetaDesc,
      readingTimeMinutes: blogReadingMins,
      excerptFa: blogExcerpt,
      contentBodyFa: blogBody,
      relatedProductIds: blogRelatedIds,
    });
    if (res?.ok) {
      setBlogTitle('');
      setBlogSlug('');
      setBlogFocusKeyword('');
      setBlogMetaTitle('');
      setBlogMetaDesc('');
      setBlogExcerpt('');
      setBlogBody('');
    }
  };

  const handleInspectLiveFeed = async (endpoint: string) => {
    setFeedLoading(true);
    try {
      const res = await fetch(endpoint);
      const contentType = res.headers.get('content-type') || 'text/plain';
      const rawText = await res.text();
      let formatted = rawText;
      if (contentType.includes('application/json')) {
        try {
          formatted = JSON.stringify(JSON.parse(rawText), null, 2);
        } catch {
          formatted = rawText;
        }
      }
      setLiveFeedPreview({
        endpoint,
        contentType,
        body: formatted.slice(0, 6000),
      });
    } catch {
      onActionMessage({
        type: 'error',
        text: `خطا در فراخوانی زنده مسیر ${endpoint}`,
      });
    } finally {
      setFeedLoading(false);
    }
  };

  const toggleRelatedProduct = (prodId: number) => {
    setBlogRelatedIds((prev) =>
      prev.includes(prodId)
        ? prev.filter((id) => id !== prodId)
        : [...prev, prodId]
    );
  };

  return (
    <section
      id="chapter-9-hub"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6"
    >
      {/* Header + RBAC Operator Switcher */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="text-xs text-slate-500">
            <span>فصل ۹ نقشه راه</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>ویترین Mobile-First و صفحات SSR واقعی</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>نظرات چندمعیاره و پرسش‌وپاسخ</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>وبلاگ سئومحور، JSON-LD و فید ترب/ایمالز</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900">
            ویترین Mobile-First، نظرات چندمعیاره، وبلاگ سئومحور و اتصال زنده ترب و ایمالز
          </h2>
          <p className="text-sm text-slate-600 max-w-3xl">
            صفحات مستقل سرور-ساید (SSR) محصول و وبلاگ با متاتگ‌های استاندارد ترب
            و ایمالز، اسکیمای Schema.org JSON-LD، سیستم امتیازدهی چندمعیاره با
            نشان خریدار واقعی و تایید RBAC، و فیدهای زنده قیمت و موجودی انبار.
          </p>
        </div>

        {/* Active RBAC Operator Switcher */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 w-full sm:min-w-[320px] sm:max-w-md space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <UserCog className="w-3.5 h-3.5 text-blue-600" />
              <span>کارشناس فعال تایید نظرات / سئو (RBAC)</span>
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {activeStaff?.uid}
            </span>
          </div>
          <select
            value={actorUid}
            onChange={(e) => setActorUid(e.target.value)}
            className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
          >
            {staffUsers.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.fullNameFa || u.email} — [{u.roles.join(' + ')}]
              </option>
            ))}
          </select>
          <div className="text-[11px] text-slate-600">
            مجوزهای کلیدی فصل ۹:{' '}
            <span className="font-mono text-slate-900">
              MODERATE_REVIEWS_RMA · MANAGE_SEO_BLOG
            </span>
          </div>
        </div>
      </div>

      {/* Single-line Tabs (>=44px touch height) */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-px">
        <button
          type="button"
          onClick={() => setActiveTab('MOBILE_STOREFRONT')}
          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'MOBILE_STOREFRONT'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>ویترین Mobile-First و صفحات محصول SSR</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('REVIEWS_AND_QA')}
          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'REVIEWS_AND_QA'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Star className="w-4 h-4" />
          <span>
            نظرات چندمعیاره و پرسش‌وپاسخ ({formatToman(pendingReviewsCount)} در
            انتظار)
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('SEO_BLOG')}
          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'SEO_BLOG'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>وبلاگ سئومحور ({formatToman(allBlogPosts.length)} مقاله)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('TOROB_EMALLS_JSONLD')}
          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'TOROB_EMALLS_JSONLD'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Code2 className="w-4 h-4" />
          <span>بازرس JSON-LD، متاتگ‌ها و فید ترب/ایمالز</span>
        </button>
      </div>

      {/* TAB 1: MOBILE-FIRST STOREFRONT & REAL SSR PRODUCT LINKS */}
      {activeTab === 'MOBILE_STOREFRONT' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStorefrontCategoryId(0)}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  storefrontCategoryId === 0
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                همه محصولات ({formatToman(seoProducts.length)})
              </button>
              {snapshot.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setStorefrontCategoryId(cat.id)}
                  className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    storefrontCategoryId === cat.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cat.nameFa}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Link
                href="/blog"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>ورود به مجله SSR (/blog)</span>
              </Link>
              <a
                href="/sitemap.xml"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>sitemap.xml</span>
              </a>
            </div>
          </div>

          {/* 3-Column Desktop / Mobile-First Product Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredStorefrontProducts.map((prod) => {
              const pricing = computeProductPricingAndStock(prod);
              const revSummary = computeProductReviewSummary(
                prod.approvedReviews ?? []
              );
              return (
                <div
                  key={prod.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                      <Image
                        src={prod.imagePath}
                        alt={prod.titleFa}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 360px"
                        loading="lazy"
                        className="object-cover"
                      />
                    </div>
                    <div className="p-5 space-y-2.5">
                      <div className="text-xs text-slate-500">
                        <span>{prod.categoryNameFa}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{prod.brandFa}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {prod.titleFa}
                      </h3>
                      <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                        <span className="font-mono tabular-nums">
                          {revSummary.count > 0
                            ? `امتیاز ${revSummary.overallAvg}/۵ (${formatToman(revSummary.count)} نظر)`
                            : 'بدون نظر تاییدشده'}
                        </span>
                        <span
                          className={`font-semibold ${
                            pricing.isAvailable
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {pricing.isAvailable
                            ? `موجود (${formatToman(pricing.totalSellableQty)})`
                            : 'استعلام / ناموجود'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] text-slate-400">شروع از</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {pricing.isAvailable
                          ? `${formatToman(pricing.currentPriceToman)} ت`
                          : 'استعلام قیمت'}
                      </div>
                    </div>
                    <Link
                      href={`/products/${prod.slug}`}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>صفحه SSR محصول</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-CRITERIA REVIEWS, Q&A & RBAC MODERATION */}
      {activeTab === 'REVIEWS_AND_QA' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Submit Multi-Criteria Review Form */}
            <form
              onSubmit={handleSubmitReview}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5"
            >
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  ثبت نظر چندمعیاره جدید (با تشخیص خودکار خریدار واقعی)
                </h3>
                <p className="text-[11px] text-slate-500">
                  موبایل سفارش‌دهنده نمونه (09121112233) نشان «خریدار واقعی» را
                  فعال می‌کند.
                </p>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  انتخاب محصول
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                >
                  {snapshot.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.titleFa}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="نام نویسنده نظر"
                  value={reviewAuthorName}
                  onChange={(e) => setReviewAuthorName(e.target.value)}
                  className="min-h-[42px] px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
                <input
                  type="text"
                  placeholder="موبایل (تست خریدار واقعی)"
                  value={reviewAuthorPhone}
                  onChange={(e) => setReviewAuthorPhone(e.target.value)}
                  className="min-h-[42px] px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-slate-700">
                    کیفیت ساخت ({buildQ})
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={buildQ}
                    onChange={(e) => setBuildQ(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-slate-700">
                    ارزش خرید ({valueQ})
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={valueQ}
                    onChange={(e) => setValueQ(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-slate-700">
                    ارگونومی ({ergoQ})
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={ergoQ}
                    onChange={(e) => setErgoQ(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </label>
              </div>

              <input
                type="text"
                required
                placeholder="تیتر بررسی (مثلاً عملکرد عالی در بتن)"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
              <textarea
                rows={3}
                required
                placeholder="توضیحات کامل تجربه کاربری..."
                value={reviewBody}
                onChange={(e) => setReviewBody(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="نقاط قوت (با کاما)"
                  value={reviewPros}
                  onChange={(e) => setReviewPros(e.target.value)}
                  className="min-h-[42px] px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
                <input
                  type="text"
                  placeholder="نقاط ضعف (با کاما)"
                  value={reviewCons}
                  onChange={(e) => setReviewCons(e.target.value)}
                  className="min-h-[42px] px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ثبت نظر در صف تایید RBAC</span>
              </button>
            </form>

            {/* Moderation Queue & Approved Reviews */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  صف مدیریت و تایید نظرات چندمعیاره (مجوز MODERATE_REVIEWS_RMA)
                </h3>
                <span className="text-xs font-mono text-slate-500">
                  کل نظرات: {formatToman(allReviews.length)}
                </span>
              </div>

              <div className="space-y-3">
                {allReviews.map((rev) => {
                  const st = REVIEW_STATUS_FA[rev.status] || {
                    label: rev.status,
                    tone: 'text-slate-700',
                  };
                  return (
                    <div
                      key={rev.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            {rev.titleFa}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            <span>{productTitleMap.get(rev.productId)}</span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>{rev.authorNameFa}</span>
                            {rev.isVerifiedBuyer && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-emerald-700 font-semibold">
                                  خریدار واقعی
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-left space-y-0.5">
                          <div className={`text-[11px] font-semibold ${st.tone}`}>
                            {st.label}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-600">
                            کل: {rev.overallRating}/۵ (ساخت {rev.buildQualityRating} ·
                            ارزش {rev.valueForMoneyRating} · دوام{' '}
                            {rev.ergonomicsDurabilityRating})
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed">
                        {rev.bodyFa}
                      </p>

                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
                          <span>{rev.reviewCode}</span>
                          <span>·</span>
                          <span>{formatJalaliDate(rev.createdAt)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              callChapter9Bff({
                                action: 'VOTE_REVIEW_HELPFUL',
                                reviewId: rev.id,
                              })
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span>مفید ({formatToman(rev.helpfulCount)})</span>
                          </button>

                          {rev.status !== 'APPROVED' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                callChapter9Bff({
                                  action: 'MODERATE_REVIEW',
                                  reviewId: rev.id,
                                  decision: 'APPROVED',
                                })
                              }
                              className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>تایید و انتشار</span>
                            </button>
                          )}

                          {rev.status !== 'REJECTED' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                callChapter9Bff({
                                  action: 'MODERATE_REVIEW',
                                  reviewId: rev.id,
                                  decision: 'REJECTED',
                                })
                              }
                              className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 whitespace-nowrap"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>رد نظر</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Product Q&A Management */}
          <div className="pt-6 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSubmitQuestion}
              className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <MessageSquare className="w-4 h-4 text-blue-600" />
                <span>ثبت پرسش فنی جدید روی محصول</span>
              </div>
              <input
                type="text"
                required
                placeholder="نام پرسشگر"
                value={askerName}
                onChange={(e) => setAskerName(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
              />
              <textarea
                rows={3}
                required
                placeholder="سوال تخصصی درباره محصول انتخاب‌شده..."
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-50"
              >
                ثبت پرسش مشتری
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                پرسش‌وپاسخ‌های محصولات و ثبت پاسخ رسمی (تزریق خودکار در FAQPage JSON-LD)
              </h3>
              {allQuestions.map((q) => (
                <div
                  key={q.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <div className="font-bold text-slate-900">
                      {q.askerNameFa}: {q.questionFa}
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      {q.questionCode} · {q.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    محصول: {productTitleMap.get(q.productId)}
                  </div>
                  {q.answerFa ? (
                    <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-700">
                      <strong className="text-blue-700">
                        پاسخ رسمی ({q.answeredByNameFa}):{' '}
                      </strong>
                      {q.answerFa}
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="پاسخ رسمی کارشناس پشتیبانی را بنویسید..."
                        value={answerDrafts[q.id] || ''}
                        onChange={(e) =>
                          setAnswerDrafts((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        className="flex-1 min-h-[40px] px-3 py-1.5 text-xs border border-slate-300 rounded-xl"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          const res = await callChapter9Bff({
                            action: 'ANSWER_QUESTION',
                            questionId: q.id,
                            answerFa: answerDrafts[q.id] || '',
                          });
                          if (res?.ok) {
                            setAnswerDrafts((prev) => ({ ...prev, [q.id]: '' }));
                          }
                        }}
                        className="min-h-[40px] px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 whitespace-nowrap shrink-0"
                      >
                        ثبت پاسخ و انتشار
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SEO BLOG & CONTENT PUBLISHER */}
      {activeTab === 'SEO_BLOG' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Published Articles List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                مقالات منتشرشده مجله تخصصی (دارای صفحه SSR و BlogPosting JSON-LD)
              </h3>
              <Link
                href="/blog"
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
              >
                باز کردن آرشیو /blog ←
              </Link>
            </div>

            <div className="space-y-3">
              {allBlogPosts.map((post) => (
                <article
                  key={post.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5"
                >
                  <div className="text-xs text-slate-500">
                    <span>{post.categoryFa}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono">
                      {formatJalaliDate(post.publishedAt)}
                    </span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{formatToman(post.readingTimeMinutes)} دقیقه مطالعه</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>کلیدواژه: {post.focusKeywordFa}</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {post.titleFa}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {post.excerptFa}
                  </p>
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[11px] text-slate-500">
                      /blog/{post.slug}
                    </span>
                    <Link
                      href={`/blog/${post.slug}`}
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline whitespace-nowrap"
                    >
                      <span>مشاهده صفحه SSR مقاله</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* Publish New SEO Article Form (RBAC: MANAGE_SEO_BLOG) */}
          <form
            onSubmit={handlePublishBlog}
            className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3"
          >
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900">
                انتشار مقاله سئومحور جدید (مجوز MANAGE_SEO_BLOG)
              </h3>
              <p className="text-[11px] text-slate-600">
                به‌صورت خودکار در مسیر /blog/[slug] و نقشه سایت sitemap.xml درج
                می‌شود.
              </p>
            </div>

            <input
              type="text"
              required
              placeholder="عنوان مقاله (H1)"
              value={blogTitle}
              onChange={(e) => setBlogTitle(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="اسلاگ انگلیسی (اختیاری)"
                value={blogSlug}
                onChange={(e) => setBlogSlug(e.target.value)}
                className="min-h-[42px] px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl"
              />
              <input
                type="text"
                placeholder="کلیدواژه کانونی سئو"
                value={blogFocusKeyword}
                onChange={(e) => setBlogFocusKeyword(e.target.value)}
                className="min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="دسته‌بندی مقاله"
                value={blogCategory}
                onChange={(e) => setBlogCategory(e.target.value)}
                className="min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
              />
              <input
                type="number"
                min={1}
                max={30}
                placeholder="زمان مطالعه (دقیقه)"
                value={blogReadingMins}
                onChange={(e) => setBlogReadingMins(Number(e.target.value))}
                className="min-h-[42px] px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl"
              />
            </div>

            <input
              type="text"
              placeholder="Meta Title (سئو گوگل)"
              value={blogMetaTitle}
              onChange={(e) => setBlogMetaTitle(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
            />
            <input
              type="text"
              placeholder="Meta Description (۱۲۰ تا ۱۶۰ کاراکتر)"
              value={blogMetaDesc}
              onChange={(e) => setBlogMetaDesc(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
            />
            <input
              type="text"
              placeholder="خلاصه کوتاه مقاله"
              value={blogExcerpt}
              onChange={(e) => setBlogExcerpt(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
            />
            <textarea
              rows={4}
              required
              placeholder="متن مقاله (هر پاراگراف در یک خط جدید)..."
              value={blogBody}
              onChange={(e) => setBlogBody(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
            />

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-700">
                اتصال محصولات مرتبط به انتهای مقاله:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {snapshot.products.map((p) => {
                  const checked = blogRelatedIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleRelatedProduct(p.id)}
                      className={`px-2.5 py-1.5 text-[11px] rounded-lg border transition-colors ${
                        checked
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {p.brandFa} ({p.skuBase})
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-50"
            >
              انتشار مقاله و ثبت در sitemap.xml
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: LIVE JSON-LD, TOROB & EMALLS META / FEED INSPECTOR */}
      {activeTab === 'TOROB_EMALLS_JSONLD' && (
        <div className="space-y-6">
          {/* Live Public Endpoints Bar */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold text-slate-900">
                آدرس‌های زنده API فید ترب، ایمالز، نقشه سایت و فایل robots.txt
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/sitemap.xml"
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-mono text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                >
                  /sitemap.xml
                </a>
                <a
                  href="/robots.txt"
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-mono text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                >
                  /robots.txt
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={feedLoading}
                onClick={() => handleInspectLiveFeed('/api/feeds/torob?v=v3')}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تست زنده فید ترب (JSON v3)</span>
              </button>
              <button
                type="button"
                disabled={feedLoading}
                onClick={() => handleInspectLiveFeed('/api/feeds/torob?v=v2')}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
              >
                <span>تست فید ترب (v2 instock)</span>
              </button>
              <button
                type="button"
                disabled={feedLoading}
                onClick={() =>
                  handleInspectLiveFeed('/api/feeds/emalls?format=xml')
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
              >
                <span>تست زنده فید ایمالز (XML)</span>
              </button>
              <button
                type="button"
                disabled={feedLoading}
                onClick={() =>
                  handleInspectLiveFeed('/api/feeds/emalls?format=json')
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
              >
                <span>تست فید ایمالز (JSON)</span>
              </button>
            </div>

            {liveFeedPreview && (
              <div className="bg-slate-900 text-slate-100 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>GET {liveFeedPreview.endpoint}</span>
                  <span>{liveFeedPreview.contentType}</span>
                </div>
                <pre
                  dir="ltr"
                  className="text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed text-emerald-300"
                >
                  {liveFeedPreview.body}
                </pre>
              </div>
            )}
          </div>

          {/* Per-Product Meta Tags & JSON-LD Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-900">
                  بازرسی متاتگ‌های ترب/ایمالز و JSON-LD به تفکیک محصول:
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                >
                  {snapshot.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.titleFa} ({p.skuBase})
                    </option>
                  ))}
                </select>
              </div>

              {inspectedMetaTags && inspectedSeoProduct && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      متاتگ‌های تزریق‌شده در &lt;head&gt; صفحه SSR:
                    </span>
                    <Link
                      href={`/products/${inspectedSeoProduct.slug}`}
                      className="text-blue-700 font-semibold hover:underline"
                    >
                      باز کردن صفحه ←
                    </Link>
                  </div>
                  <div className="bg-slate-950 text-slate-100 rounded-xl p-3.5 font-mono text-[11px] space-y-1.5 overflow-x-auto" dir="ltr">
                    {Object.entries(inspectedMetaTags).map(([k, v]) => (
                      <div key={k} className="whitespace-nowrap">
                        <span className="text-sky-400">&lt;meta</span>{' '}
                        <span className="text-amber-300">name</span>=&quot;{k}&quot;{' '}
                        <span className="text-amber-300">content</span>=&quot;{v}&quot;{' '}
                        <span className="text-sky-400">/&gt;</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">
                  خروجی زنده Schema.org JSON-LD (Product + AggregateRating + FAQPage)
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  application/ld+json
                </span>
              </div>
              {inspectedSchemas && (
                <pre
                  dir="ltr"
                  className="bg-slate-950 text-emerald-300 rounded-xl p-4 font-mono text-[11px] overflow-x-auto max-h-96 leading-relaxed"
                >
                  {JSON.stringify(
                    {
                      product: inspectedSchemas.productSchema,
                      faqPage: inspectedSchemas.faqSchema,
                    },
                    null,
                    2
                  )}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
