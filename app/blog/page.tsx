import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { getPublishedBlogPosts } from '../../src/db/chapter9-queries.ts';
import { getSiteBaseUrl } from '../../lib/seo/seo-and-feeds.ts';
import { formatJalaliDate, formatToman } from '../../lib/jalali.ts';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = getSiteBaseUrl();
  const title = 'مجله تخصصی ابزارآلات صنعتی و کمپینگ | وبلاگ سئومحور فولاد و قله';
  const description =
    'راهنمای تخصصی خرید دریل شارژی براش‌لس، تراز لیزری سبز، چادر کوهنوردی ۴ فصل و نکات ایمنی کارگاه و اکسپدیشن در مجله فولاد و قله.';

  return {
    title,
    description,
    alternates: { canonical: `${baseUrl}/blog` },
    openGraph: {
      title,
      description,
      url: `${baseUrl}/blog`,
      siteName: 'فولاد و قله',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function BlogIndexPage() {
  const posts = await getPublishedBlogPosts();

  return (
    <div className="min-h-screen bg-white text-slate-900">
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
              className="text-blue-700 font-semibold whitespace-nowrap shrink-0"
            >
              مجله تخصصی
            </Link>
            <a
              href="/sitemap.xml"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              نقشه سایت
            </a>
            <a
              href="/api/feeds/torob"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              فید ترب
            </a>
          </nav>

          <Link
            href="/#chapter-9-hub"
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            بازگشت به پنل
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs text-slate-500">
            <span>مجله تخصصی فولاد و قله</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>محتوای سئومحور متصل به کاتالوگ</span>
          </div>
          <h1 className="text-3xl font-bold text-slate-900 text-balance">
            راهنمای خرید تخصصی ابزارآلات ساختمانی و تجهیزات کمپینگ
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            مقالات فنی با اسکیمای BlogPosting، متاتگ‌های سئو اختصاصی و پیوند
            مستقیم به محصولات دارای موجودی زنده انبار.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {posts.map((post) => (
            <article
              key={post.id}
              className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-blue-600 transition-colors"
            >
              <div className="space-y-3">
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
                </div>
                <h2 className="text-base font-bold text-slate-900 leading-snug">
                  <Link
                    href={`/blog/${post.slug}`}
                    className="hover:text-blue-700 transition-colors"
                  >
                    {post.titleFa}
                  </Link>
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {post.excerptFa}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 truncate max-w-[180px]">
                  {post.authorNameFa}
                </span>
                <Link
                  href={`/blog/${post.slug}`}
                  className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                >
                  مطالعه مقاله ←
                </Link>
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
