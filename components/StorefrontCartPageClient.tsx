'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  Home,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
} from 'lucide-react';
import { formatToman } from '../lib/jalali.ts';
import {
  isStorefrontCartItem,
  STOREFRONT_CART_STORAGE_KEY,
  type StorefrontCartItem,
} from '../lib/cart/storefront-cart.ts';
import { getCatalogImageUrl } from '../lib/media/catalog-images.ts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const PRODUCT_IMAGE_MAP: Record<string, string> = {
  drill: getCatalogImageUrl('drill'),
  tent: getCatalogImageUrl('tent'),
  laser: getCatalogImageUrl('laser'),
  stove: getCatalogImageUrl('stove'),
};

const CHECKOUT_ASSURANCES = [
  {
    title: 'ارسال سریع',
    description: 'ارسال به سراسر کشور',
    icon: Truck,
  },
  {
    title: 'پرداخت امن',
    description: 'درگاه بانکی معتبر',
    icon: ShieldCheck,
  },
  {
    title: 'ضمانت اصالت کالا',
    description: 'تضمین کیفیت و سلامت',
    icon: CheckCircle2,
  },
  {
    title: '۷ روز ضمانت بازگشت',
    description: 'در صورت عدم رضایت',
    icon: RotateCcw,
  },
];

export default function StorefrontCartPageClient() {
  const [items, setItems] = useState<StorefrontCartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [pendingRemovalId, setPendingRemovalId] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.resolve().then(() => {
      let loadedItems: StorefrontCartItem[] = [];
      try {
        const saved = window.localStorage.getItem(STOREFRONT_CART_STORAGE_KEY);
        const parsed: unknown = saved ? JSON.parse(saved) : [];
        loadedItems = Array.isArray(parsed)
          ? parsed.filter(isStorefrontCartItem)
          : [];
      } catch {
        loadedItems = [];
      }

      if (mounted) {
        setItems(loadedItems);
        setHydrated(true);
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STOREFRONT_CART_STORAGE_KEY,
        JSON.stringify(items)
      );
    } catch {
      // The cart remains usable for the current session if storage is blocked.
    }
  }, [hydrated, items]);

  const totalUnits = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );
  const totalToman = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPriceToman * item.quantity, 0),
    [items]
  );

  const changeQuantity = (variantId: number, delta: number) => {
    setItems((current) =>
      current.map((item) => {
        if (item.variantId !== variantId) return item;
        return {
          ...item,
          quantity: Math.min(
            item.maxSellable,
            Math.max(1, item.quantity + delta)
          ),
        };
      })
    );
  };

  const removeItem = (variantId: number) => {
    setItems((current) => current.filter((item) => item.variantId !== variantId));
    setPendingRemovalId(null);
  };

  const pendingRemoval = items.find((item) => item.variantId === pendingRemovalId);

  return (
    <Dialog open={pendingRemovalId !== null} onOpenChange={(open) => { if (!open) setPendingRemovalId(null); }}>
    <div dir="rtl" className="min-h-screen bg-brand-canvas text-brand-ink">
      <header className="sticky top-0 z-20 border-b border-brand-border bg-brand-surface md:bg-brand-surface/95 md:backdrop-blur-sm">
        <div className="mx-auto flex h-[68px] max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="inline-flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary text-brand-on-primary">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="truncate text-base font-extrabold sm:text-lg">فولاد و قله</span>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-brand-ink-secondary transition-colors hover:bg-brand-surface-subtle hover:text-brand-primary sm:text-sm"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>ادامه خرید</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1360px] px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <nav aria-label="مسیر صفحه" className="mb-5 flex items-center gap-2 text-xs text-brand-ink-muted">
          <Link href="/" className="transition-colors hover:text-brand-primary">خانه</Link>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-semibold text-brand-ink">سبد خرید</span>
        </nav>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-7">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <ShoppingBag className="h-6 w-6 text-brand-primary sm:h-7 sm:w-7" aria-hidden="true" />
            <h1 className="text-xl font-extrabold sm:text-2xl">سبد خرید شما</h1>
          </div>
          <span className="rounded-full bg-brand-primary-soft px-3 py-1.5 text-xs font-bold text-brand-primary sm:text-sm">
            {hydrated ? `${totalUnits} کالا` : 'در حال بررسی سبد'}
          </span>
        </div>

        {!hydrated ? (
          <div className="rounded-2xl border border-brand-border bg-brand-surface p-10 text-center text-sm text-brand-ink-muted" aria-live="polite">
            در حال بارگذاری سبد خرید…
          </div>
        ) : items.length === 0 ? (
          <section className="rounded-2xl border border-brand-border bg-brand-surface px-5 py-12 text-center shadow-sm sm:px-8">
            <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-primary-soft text-brand-primary">
              <PackageCheck className="h-7 w-7" aria-hidden="true" />
            </span>
            <h2 className="text-base font-extrabold sm:text-lg">سبد خرید شما خالی است</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-brand-ink-muted">
              از میان ابزارآلات تخصصی و تجهیزات کمپینگ، محصول مورد نظرتان را انتخاب کنید.
            </p>
            <Link
              href="/#catalog-grid"
              className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-primary px-5 text-sm font-bold text-brand-on-primary transition-colors hover:bg-brand-primary-hover"
            >
              مشاهده محصولات <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
          </section>
        ) : (
          <>
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <section aria-label="کالاهای سبد خرید" className="min-w-0 overflow-hidden rounded-2xl border border-brand-border bg-brand-surface shadow-sm">
                <div className="hidden grid-cols-[88px_minmax(0,1fr)_130px_120px_160px] items-center gap-4 bg-brand-surface-subtle px-5 py-3 text-xs font-bold text-brand-ink-secondary md:grid">
                  <span className="col-span-2">محصول</span><span className="text-center">قیمت واحد</span><span className="text-center">تعداد</span><span className="text-left">جمع قیمت</span>
                </div>
                <ul className="divide-y divide-brand-border">
                  {items.map((item) => {
                    const image = PRODUCT_IMAGE_MAP[item.imageKey] || getCatalogImageUrl('drill');
                    return (
                      <li key={item.variantId} className="grid grid-cols-[72px_minmax(0,1fr)] gap-3 p-3.5 sm:grid-cols-[88px_minmax(0,1fr)] sm:gap-4 sm:p-4 md:grid-cols-[88px_minmax(0,1fr)_130px_120px_160px] md:items-center md:gap-4 md:px-5">
                        <Link href={`/products/${item.slug}`} className="relative row-span-3 aspect-square w-[72px] overflow-hidden rounded-xl bg-brand-surface-subtle sm:w-[88px] md:row-span-1" aria-label={`مشاهده ${item.titleFa}`}>
                          <Image src={image} alt={item.titleFa} fill sizes="88px" className="object-cover" />
                        </Link>

                        <div className="min-w-0 self-start md:self-center">
                          <Link href={`/products/${item.slug}`} className="line-clamp-2 text-sm font-bold leading-6 transition-colors hover:text-brand-primary sm:text-[15px]">
                            {item.titleFa}
                          </Link>
                          <p className="mt-1 truncate text-xs text-brand-ink-muted">مدل: {item.variantLabel}</p>
                          <p className="mt-1 hidden text-[11px] text-brand-ink-muted sm:block">کد کالا: <span className="font-mono" dir="ltr">{item.sku}</span></p>
                        </div>

                        <div className="col-start-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3 md:col-start-auto md:block md:text-center">
                          <span className="text-[11px] text-brand-ink-muted md:hidden">قیمت واحد</span>
                          <span className="text-xs font-bold tabular-nums sm:text-sm">{formatToman(item.unitPriceToman)} <span className="text-[10px] font-medium text-brand-ink-muted">تومان</span></span>
                        </div>

                        <div className="col-start-2 flex items-center justify-between gap-2 sm:gap-3 md:col-start-auto md:justify-center">
                          <span className="text-[11px] text-brand-ink-muted md:hidden">تعداد</span>
                          <div className="inline-flex h-9 items-center gap-2 rounded-xl border border-brand-border px-2 sm:gap-3">
                            <Button type="button" variant="ghost" size="icon" onClick={() => changeQuantity(item.variantId, -1)} disabled={item.quantity <= 1} aria-label={`کاهش تعداد ${item.titleFa}`} className="h-7 w-7 min-h-0 rounded-lg">
                              <Minus className="h-3.5 w-3.5" />
                            </Button>
                            <span className="min-w-4 text-center text-xs font-bold tabular-nums" aria-live="polite">{item.quantity}</span>
                            <Button type="button" variant="ghost" size="icon" onClick={() => changeQuantity(item.variantId, 1)} disabled={item.quantity >= item.maxSellable} aria-label={`افزایش تعداد ${item.titleFa}`} className="h-7 w-7 min-h-0 rounded-lg">
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="col-start-2 flex items-center justify-between gap-2 border-t border-brand-border/70 pt-2 sm:pt-3 md:col-start-auto md:border-0 md:pt-0">
                          <span className="text-[11px] text-brand-ink-muted md:hidden">جمع این کالا</span>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold tabular-nums text-brand-primary sm:text-base">{formatToman(item.unitPriceToman * item.quantity)} <span className="text-[10px] font-medium">تومان</span></span>
                            <Button type="button" variant="ghost" size="icon" onClick={() => setPendingRemovalId(item.variantId)} aria-label={`حذف ${item.titleFa} از سبد`} className="h-8 w-8 min-h-0 rounded-lg text-brand-ink-muted hover:bg-brand-danger-soft hover:text-brand-danger md:mr-1">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <aside aria-label="خلاصه سفارش" className="rounded-2xl border border-brand-border bg-brand-surface p-4 shadow-sm sm:p-5 lg:sticky lg:top-24">
                <h2 className="flex items-center gap-2 text-base font-extrabold">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-primary-soft text-brand-primary"><ShoppingBag className="h-4 w-4" /></span>
                  خلاصه سفارش
                </h2>
                <div className="mt-4 space-y-3 border-b border-brand-border pb-4 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-brand-ink-secondary">مجموع قیمت کالاها ({totalUnits} کالا)</span>
                    <span className="shrink-0 font-bold tabular-nums">{formatToman(totalToman)} <span className="text-[10px] font-medium text-brand-ink-muted">تومان</span></span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-brand-ink-secondary"><Truck className="h-4 w-4" /> هزینه ارسال</span>
                    <span className="text-xs font-bold text-brand-success">پس از ثبت نشانی</span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 py-4">
                  <span className="font-bold">مبلغ قابل پرداخت</span>
                  <span className="text-base font-extrabold tabular-nums text-brand-primary sm:text-lg">{formatToman(totalToman)} <span className="text-[10px] font-medium">تومان</span></span>
                </div>
                <Link href="/register" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-extrabold text-brand-on-primary transition-colors hover:bg-brand-primary-hover">
                  ادامه فرایند خرید <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
                <p className="mt-3 text-center text-[11px] leading-5 text-brand-ink-muted">هزینه ارسال پس از تعیین نشانی تحویل محاسبه می‌شود.</p>
                <Link href="/#catalog-grid" className="mt-3 flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-brand-ink-secondary transition-colors hover:bg-brand-surface-subtle hover:text-brand-primary">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> خرید و افزودن کالاهای دیگر
                </Link>
              </aside>
            </div>

            <section aria-label="مزایای خرید از فولاد و قله" className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl border border-brand-border bg-brand-surface p-3 sm:grid-cols-4 sm:gap-0 sm:p-4">
              {CHECKOUT_ASSURANCES.map(({ title, description, icon: Icon }, index) => (
                <div key={title} className={`flex items-center gap-2.5 px-1 py-2 sm:px-3 ${index > 0 ? 'sm:border-r sm:border-brand-border' : ''}`}>
                  <Icon className="h-5 w-5 shrink-0 text-brand-primary sm:h-6 sm:w-6" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold leading-5 sm:text-xs">{title}</p>
                    <p className="truncate text-[10px] text-brand-ink-muted sm:text-[11px]">{description}</p>
                  </div>
                </div>
              ))}
            </section>
          </>
        )}

        <div className="mt-6 flex items-center gap-1.5 text-[11px] text-brand-ink-muted">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          موجودی و زمان ارسال با توجه به شهر مقصد نهایی می‌شود.
        </div>
      </main>
    </div>
    <DialogContent dir="rtl">
      <DialogHeader>
        <DialogTitle>حذف کالا از سبد؟</DialogTitle>
        <DialogDescription>
          {pendingRemoval
            ? `آیا از حذف «${pendingRemoval.titleFa}» از سبد خرید مطمئن هستید؟`
            : 'کالای انتخاب‌شده از سبد خرید حذف می‌شود.'}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter className="pt-2">
        <Button variant="secondary" onClick={() => setPendingRemovalId(null)}>انصراف</Button>
        <Button variant="destructive" onClick={() => pendingRemovalId !== null && removeItem(pendingRemovalId)}>حذف کالا</Button>
      </DialogFooter>
    </DialogContent>
    </Dialog>
  );
}
