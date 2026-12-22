'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  CheckCircle2,
  MessageSquare,
  ShieldCheck,
  ShoppingCart,
  Star,
  ThumbsUp,
  Truck,
  BookOpen,
} from 'lucide-react';
import { formatJalaliDate, formatToman } from '../lib/jalali.ts';
import {
  isStorefrontCartItem,
  STOREFRONT_CART_STORAGE_KEY,
  type StorefrontCartItem,
} from '../lib/cart/storefront-cart.ts';

export interface ProductDetailClientProps {
  product: {
    id: number;
    skuBase: string;
    slug: string;
    titleFa: string;
    brandFa: string;
    categoryNameFa: string;
    isInquireOnly: boolean;
    requiresSerial: boolean;
    weightGrams: number;
    dimensionsCm: string;
    imagePath: string;
    imageKey: string;
    specsJson: Record<string, string>;
  };
  variants: Array<{
    id: number;
    sku: string;
    colorFa: string;
    sizeOrModelFa: string;
    warrantyFa: string;
    priceToman: number;
    b2bPriceToman: number;
    sellableQty: number;
  }>;
  initialReviews: Array<{
    id: number;
    reviewCode: string;
    authorNameFa: string;
    isVerifiedBuyer: boolean;
    overallRating: number;
    buildQualityRating: number;
    valueForMoneyRating: number;
    ergonomicsDurabilityRating: number;
    titleFa: string;
    bodyFa: string;
    prosJson: string[];
    consJson: string[];
    helpfulCount: number;
    createdAt: string;
  }>;
  initialQuestions: Array<{
    id: number;
    questionCode: string;
    askerNameFa: string;
    questionFa: string;
    answerFa: string | null;
    answeredByNameFa: string | null;
    createdAt: string;
  }>;
  relatedPosts: Array<{
    slug: string;
    titleFa: string;
    categoryFa: string;
    readingTimeMinutes: number;
  }>;
  reviewSummary: {
    count: number;
    verifiedCount: number;
    overallAvg: number;
    buildQualityAvg: number;
    valueForMoneyAvg: number;
    ergonomicsDurabilityAvg: number;
  };
}

export default function ProductDetailClient({
  product,
  variants,
  initialReviews,
  initialQuestions,
  relatedPosts,
  reviewSummary,
}: ProductDetailClientProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    variants[0]?.id ?? 0
  );
  const [reviews, setReviews] = useState(initialReviews);
  const [questions] = useState(initialQuestions);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [addedToCartCount, setAddedToCartCount] = useState(0);

  // Review Form State
  const [authorNameFa, setAuthorNameFa] = useState('');
  const [authorPhone, setAuthorPhone] = useState('');
  const [buildQualityRating, setBuildQualityRating] = useState(5);
  const [valueForMoneyRating, setValueForMoneyRating] = useState(5);
  const [ergonomicsDurabilityRating, setErgonomicsDurabilityRating] =
    useState(5);
  const [reviewTitleFa, setReviewTitleFa] = useState('');
  const [reviewBodyFa, setReviewBodyFa] = useState('');
  const [prosText, setProsText] = useState('');
  const [consText, setConsText] = useState('');

  // Q&A Form State
  const [askerNameFa, setAskerNameFa] = useState('');
  const [questionFa, setQuestionFa] = useState('');

  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ?? variants[0] ?? null;
  const isAvailable =
    !product.isInquireOnly && (activeVariant?.sellableQty ?? 0) > 0;

  const handleQuickAddToCart = async () => {
    if (!activeVariant || !isAvailable) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'ADD_ITEM',
          variantId: activeVariant.id,
          quantity: 1,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در افزودن کالا به سبد خرید.');
      }

      // Keep the customer-facing cart page in sync with the product purchase flow.
      try {
        const stored = window.localStorage.getItem(STOREFRONT_CART_STORAGE_KEY);
        const parsed: unknown = stored ? JSON.parse(stored) : [];
        const cart: StorefrontCartItem[] = Array.isArray(parsed)
          ? parsed.filter(isStorefrontCartItem)
          : [];
        const existingIndex = cart.findIndex(
          (item) => item?.variantId === activeVariant.id
        );
        const maxSellable = Math.max(1, activeVariant.sellableQty);

        if (existingIndex >= 0) {
          cart[existingIndex] = {
            ...cart[existingIndex],
            maxSellable,
            quantity: Math.min(
              maxSellable,
              Math.max(1, cart[existingIndex].quantity + 1)
            ),
          };
        } else {
          cart.push({
            variantId: activeVariant.id,
            productId: product.id,
            slug: product.slug,
            titleFa: product.titleFa,
            variantLabel: activeVariant.sizeOrModelFa,
            sku: activeVariant.sku,
            imageKey: product.imageKey,
            unitPriceToman: activeVariant.priceToman,
            quantity: 1,
            maxSellable,
          });
        }

        window.localStorage.setItem(
          STOREFRONT_CART_STORAGE_KEY,
          JSON.stringify(cart)
        );
      } catch {
        // Server-side cart reservation succeeded; local persistence is best effort.
      }

      setAddedToCartCount((c) => c + 1);
      setFeedback({
        type: 'success',
        text: `کالای «${product.titleFa}» (${activeVariant.colorFa}) با رزرو بی‌سروصدا به سبد خرید اضافه شد.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'خطا در ارتباط با سبد خرید.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVoteHelpful = async (reviewId: number) => {
    setBusy(true);
    try {
      const res = await fetch('/api/bff/storefront-seo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'VOTE_REVIEW_HELPFUL',
          reviewId,
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setReviews((prev) =>
          prev.map((r) =>
            r.id === reviewId ? { ...r, helpfulCount: r.helpfulCount + 1 } : r
          )
        );
        setFeedback({ type: 'success', text: json.message });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/storefront-seo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'SUBMIT_REVIEW',
          productId: product.id,
          authorNameFa,
          authorPhone,
          buildQualityRating,
          valueForMoneyRating,
          ergonomicsDurabilityRating,
          titleFa: reviewTitleFa,
          bodyFa: reviewBodyFa,
          prosText,
          consText,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ثبت نظر.');
      }
      setAuthorNameFa('');
      setAuthorPhone('');
      setReviewTitleFa('');
      setReviewBodyFa('');
      setProsText('');
      setConsText('');
      setFeedback({ type: 'success', text: json.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در ثبت نظر.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/storefront-seo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'SUBMIT_QUESTION',
          productId: product.id,
          askerNameFa,
          questionFa,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ثبت پرسش.');
      }
      setAskerNameFa('');
      setQuestionFa('');
      setFeedback({ type: 'success', text: json.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در ثبت پرسش.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pb-24 md:pb-16">
      {feedback && (
        <div
          className={`mb-6 px-4 py-3 rounded-xl border text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Contiguous Purchase Module (PDP Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Product Media Column */}
        <div className="lg:col-span-6 space-y-4">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
            <Image
              src={product.imagePath}
              alt={product.titleFa}
              fill
              priority
              fetchPriority="high"
              quality={78}
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span>برند: {product.brandFa}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">کد پایه: {product.skuBase}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              وزن: {formatToman(product.weightGrams)} گرم
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{product.dimensionsCm} سانتی‌متر</span>
          </div>
        </div>

        {/* Contiguous Buy Box */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="space-y-2">
            <div className="text-xs text-slate-500">
              <span>{product.categoryNameFa}</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>برند {product.brandFa}</span>
              {reviewSummary.count > 0 && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-slate-800 font-semibold">
                    امتیاز {reviewSummary.overallAvg} از ۵ ({formatToman(reviewSummary.count)} نظر)
                  </span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 leading-snug text-balance">
              {product.titleFa}
            </h1>
          </div>

          {/* Matrix Variant Picker */}
          {variants.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700">
                انتخاب تنوع ماتریسی (رنگ / مدل / گارانتی):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {variants.map((v) => {
                  const selected = v.id === activeVariant?.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`min-h-[44px] text-right p-3 rounded-xl border transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <div className="text-xs font-bold">
                        {v.colorFa} — {v.sizeOrModelFa}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums">
                        <span>{formatToman(v.priceToman)} ت</span>
                        <span>
                          {v.sellableQty > 0
                            ? `موجود (${formatToman(v.sellableQty)})`
                            : 'ناموجود'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Price, Warranty & Primary CTA */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500">قیمت مصرف‌کننده</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {product.isInquireOnly
                    ? 'تماس جهت استعلام قیمت'
                    : activeVariant
                      ? `${formatToman(activeVariant.priceToman)} تومان`
                      : 'ناموجود'}
                </div>
              </div>
              <div className="text-xs text-slate-600 space-y-1 text-left">
                <div className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{activeVariant?.warrantyFa || 'ضمانت اصالت کالا'}</span>
                </div>
                <div className="flex items-center justify-end gap-1.5 text-slate-500">
                  <Truck className="w-3.5 h-3.5" />
                  <span>ارسال پست، تیپاکس و پیک شهری مشهد</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy || !isAvailable}
                onClick={handleQuickAddToCart}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>
                  {isAvailable
                    ? addedToCartCount > 0
                      ? `افزودن مجدد به سبد (${formatToman(addedToCartCount)})`
                      : 'افزودن به سبد خرید با رزرو آنی'
                    : 'ناموجود / نیاز به استعلام'}
                </span>
              </button>
              <Link
                href="/cart"
                className="min-h-[48px] inline-flex items-center justify-center px-4 py-3 text-xs font-semibold text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap"
              >
                مشاهده سبد و تسویه
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Technical Specs Table */}
      <section className="mt-12 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          مشخصات فنی تخصصی محصول
        </h2>
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="divide-y divide-slate-100">
            {Object.entries(product.specsJson).map(([k, v]) => (
              <div
                key={k}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 px-5 py-3 text-xs"
              >
                <div className="font-semibold text-slate-600">{k}</div>
                <div className="sm:col-span-2 text-slate-900 font-medium">
                  {v}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Multi-Criteria Reviews Section */}
      <section id="reviews" className="mt-12 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              نظرات چندمعیاره و امتیاز خریداران واقعی
            </h2>
            <p className="text-xs text-slate-600">
              ارزیابی تفکیکی بر اساس کیفیت ساخت، ارزش در برابر قیمت و ارگونومی/دوام
              در محیط کارگاهی و طبیعت.
            </p>
          </div>
          {reviewSummary.count > 0 && (
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-800">
              <span>کیفیت ساخت: {reviewSummary.buildQualityAvg}/۵</span>
              <span>ارزش خرید: {reviewSummary.valueForMoneyAvg}/۵</span>
              <span>ارگونومی و دوام: {reviewSummary.ergonomicsDurabilityAvg}/۵</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Approved Reviews Feed */}
          <div className="lg:col-span-7 space-y-4">
            {reviews.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-500 text-center">
                هنوز نظر تاییدشده‌ای برای این کالا ثبت نشده است؛ اولین خریدار
                باشید که تجربه فنی خود را ثبت می‌کند.
              </div>
            ) : (
              reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <h3 className="text-sm font-bold text-slate-900">
                        {rev.titleFa}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-800">
                          {rev.authorNameFa}
                        </span>
                        {rev.isVerifiedBuyer && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              خریدار واقعی
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          {formatJalaliDate(rev.createdAt)}
                        </span>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold text-amber-700">
                      <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                      <span>{rev.overallRating} از ۵</span>
                    </div>
                  </div>

                  {/* Sub-criteria Bars */}
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono tabular-nums text-slate-600">
                    <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                      کیفیت ساخت: <strong>{rev.buildQualityRating}/۵</strong>
                    </div>
                    <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                      ارزش خرید: <strong>{rev.valueForMoneyRating}/۵</strong>
                    </div>
                    <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                      ارگونومی/دوام:{' '}
                      <strong>{rev.ergonomicsDurabilityRating}/۵</strong>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">
                    {rev.bodyFa}
                  </p>

                  {(rev.prosJson.length > 0 || rev.consJson.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                      {rev.prosJson.length > 0 && (
                        <div className="space-y-1">
                          <div className="font-semibold text-emerald-800">
                            نقاط قوت:
                          </div>
                          <ul className="space-y-0.5 text-slate-700">
                            {rev.prosJson.map((p, i) => (
                              <li key={i}>+ {p}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {rev.consJson.length > 0 && (
                        <div className="space-y-1">
                          <div className="font-semibold text-red-800">
                            نقاط ضعف:
                          </div>
                          <ul className="space-y-0.5 text-slate-700">
                            {rev.consJson.map((c, i) => (
                              <li key={i}>− {c}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono">{rev.reviewCode}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleVoteHelpful(rev.id)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>مفید بود ({formatToman(rev.helpfulCount)})</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>

          {/* Submit Multi-Criteria Review Form */}
          <form
            onSubmit={handleSubmitReview}
            className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3.5"
          >
            <h3 className="text-sm font-bold text-slate-900">
              ثبت تجربه خرید و امتیاز چندمعیاره
            </h3>
            <p className="text-[11px] text-slate-600">
              اگر موبایل ثبت‌شده در سفارش شما وارد شود (مثلاً 09121112233)، نشان
              «خریدار واقعی» به‌صورت خودکار درج می‌گردد.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="نام و نام خانوادگی"
                value={authorNameFa}
                onChange={(e) => setAuthorNameFa(e.target.value)}
                className="min-h-[44px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
              />
              <input
                type="text"
                placeholder="موبایل سفارش (اختیاری)"
                value={authorPhone}
                onChange={(e) => setAuthorPhone(e.target.value)}
                className="min-h-[44px] px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1">
                <span className="block text-[11px] text-slate-600">
                  کیفیت ساخت ({buildQualityRating})
                </span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={buildQualityRating}
                  onChange={(e) => setBuildQualityRating(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-slate-600">
                  ارزش خرید ({valueForMoneyRating})
                </span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={valueForMoneyRating}
                  onChange={(e) =>
                    setValueForMoneyRating(Number(e.target.value))
                  }
                  className="w-full accent-blue-600"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-slate-600">
                  ارگونومی ({ergonomicsDurabilityRating})
                </span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={ergonomicsDurabilityRating}
                  onChange={(e) =>
                    setErgonomicsDurabilityRating(Number(e.target.value))
                  }
                  className="w-full accent-blue-600"
                />
              </label>
            </div>

            <input
              type="text"
              required
              placeholder="عنوان خلاصه نظر"
              value={reviewTitleFa}
              onChange={(e) => setReviewTitleFa(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
            />
            <textarea
              rows={3}
              required
              placeholder="تجربه واقعی استفاده از این ابزار یا تجهیزات..."
              value={reviewBodyFa}
              onChange={(e) => setReviewBodyFa(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="نقاط قوت (با کاما جدا کنید)"
                value={prosText}
                onChange={(e) => setProsText(e.target.value)}
                className="min-h-[44px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
              />
              <input
                type="text"
                placeholder="نقاط ضعف (با کاما جدا کنید)"
                value={consText}
                onChange={(e) => setConsText(e.target.value)}
                className="min-h-[44px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-50"
            >
              ارسال نظر جهت تایید پشتیبانی
            </button>
          </form>
        </div>
      </section>

      {/* Product Q&A Section */}
      <section id="qa" className="mt-12 space-y-6">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900">
            پرسش و پاسخ تخصصی (منبع مستقیم FAQPage JSON-LD)
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3">
            {questions.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-500 text-center">
                هنوز پرسشی ثبت نشده است؛ سوال فنی خود را از کارشناسان ما بپرسید.
              </div>
            ) : (
              questions.map((q) => (
                <div
                  key={q.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5"
                >
                  <div className="text-xs font-bold text-slate-900">
                    پرسش {q.askerNameFa}: {q.questionFa}
                  </div>
                  {q.answerFa && (
                    <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-700 leading-relaxed space-y-1">
                      <div className="font-semibold text-blue-700">
                        پاسخ رسمی ({q.answeredByNameFa || 'فولاد و قله'}):
                      </div>
                      <p>{q.answerFa}</p>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleSubmitQuestion}
            className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900">
              پرسش فنی درباره این کالا دارید؟
            </h3>
            <input
              type="text"
              required
              placeholder="نام شما"
              value={askerNameFa}
              onChange={(e) => setAskerNameFa(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
            />
            <textarea
              rows={3}
              required
              placeholder="سوال تخصصی درباره گارانتی، سازگاری باتری یا ابعاد..."
              value={questionFa}
              onChange={(e) => setQuestionFa(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50"
            >
              ثبت پرسش تخصصی
            </button>
          </form>
        </div>
      </section>

      {/* Related SEO Blog Guides */}
      {relatedPosts.length > 0 && (
        <section className="mt-12 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-slate-700" />
            <h2 className="text-lg font-bold text-slate-900">
              مقالات و راهنمای تخصصی مرتبط در مجله فولاد و قله
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {relatedPosts.map((post) => (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                className="block bg-white border border-slate-200 rounded-2xl p-4 hover:border-blue-600 transition-colors space-y-1.5"
              >
                <div className="text-xs text-slate-500">
                  <span>{post.categoryFa}</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>مطالعه {formatToman(post.readingTimeMinutes)} دقیقه</span>
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {post.titleFa}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Mobile-First Sticky Bottom Buy Bar (<= 15% mobile height, 48px primary CTA) */}
      <div className="safe-area-bottom md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] text-slate-500 truncate">
            {activeVariant?.colorFa || product.brandFa}
          </div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
            {isAvailable && activeVariant
              ? `${formatToman(activeVariant.priceToman)} تومان`
              : 'استعلام / ناموجود'}
          </div>
        </div>
        <button
          type="button"
          disabled={busy || !isAvailable}
          onClick={handleQuickAddToCart}
          className="min-h-[44px] px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          افزودن به سبد خرید
        </button>
      </div>
    </div>
  );
}
