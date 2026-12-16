'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image, { StaticImageData } from 'next/image';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Hammer,
  Headphones,
  Lamp,
  LayoutGrid,
  MapPin,
  Menu,
  Minus,
  PackageCheck,
  Percent,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Truck,
  User,
  Wrench,
  X,
  Zap,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../src/lib/firebase.ts';
import { formatToman } from '../lib/jalali.ts';
import {
  PRODUCT_PROMO_META,
  type CategoryIconKey,
  type HierarchicalCategory,
} from '../lib/catalog/storefront-data.ts';
import type { FoundationSnapshot } from './ChapterOneWorkspace.tsx';
import StorefrontTrustFooter from './StorefrontTrustFooter.tsx';
import type { LaunchSiteSettingsRecord } from '../lib/launch/trust-and-backup.ts';
import {
  isStorefrontCartItem,
  STOREFRONT_CART_STORAGE_KEY,
  type StorefrontCartItem,
} from '../lib/cart/storefront-cart.ts';

import heroBannerImg from '../src/assets/images/hero_tools_camping_banner_1796745396290.jpg';
import authShowcaseImg from '../src/assets/images/auth_showcase_tools_camping_1797355205347.jpg';
import drillImg from '../src/assets/images/product_cordless_impact_drill_1796745391341.jpg';
import tentImg from '../src/assets/images/product_alpine_expedition_tent_1796745391079.jpg';
import laserImg from '../src/assets/images/product_laser_level_meter_1796745393826.jpg';
import stoveImg from '../src/assets/images/product_titanium_camping_stove_1796745402291.jpg';

const PRODUCT_IMAGE_MAP: Record<string, StaticImageData> = {
  drill: drillImg,
  tent: tentImg,
  laser: laserImg,
  stove: stoveImg,
  heroBanner: heroBannerImg,
};

const DELIVERY_CITIES = [
  'تهران، شهرک غرب',
  'تهران، سعادت‌آباد',
  'تهران، بازار حسن‌آباد',
  'کرج، گوهردشت',
  'اصفهان، خیابان چهارباغ',
  'شیراز، معالی‌آباد',
  'مشهد، بلوار سجاد',
];

const HERO_SLIDES = [
  {
    id: 'tools-festival',
    badge: 'جشنواره فروش ویژه',
    title: 'فروش ویژه ابزارآلات صنعتی و تجهیزات کمپینگ',
    subtitle: 'دریل شارژی براش‌لس، تراز لیزری ۳۶۰ درجه، چادر ۴ فصل و بیشتر...',
    ctaLabel: 'مشاهده و خرید',
    image: heroBannerImg,
    filterCategorySlug: 'ALL',
  },
  {
    id: 'alpine-expedition',
    badge: 'کلکسیون صعود و طبیعت‌گردی',
    title: 'تجهیزات اکسپدیشن و کمپینگ مقاوم در ارتفاعات',
    subtitle: 'چادرهای دوپوش طوفان‌گیر، اجاق تیتانیوم فوق‌سبک و فانوس‌های ضدآب',
    ctaLabel: 'مشاهده لوازم کمپ',
    image: authShowcaseImg,
    filterCategorySlug: 'expedition-camping-gear',
  },
];

interface SessionUserInfo {
  uid: string;
  email: string;
  phone: string | null;
  fullNameFa: string;
  roles: string[];
  isAdmin: boolean;
}

interface StorefrontHomeClientProps {
  initialSnapshot: FoundationSnapshot;
  initialCategories: HierarchicalCategory[];
  siteSettings?: LaunchSiteSettingsRecord | null;
}

function renderCategoryIcon(iconKey: CategoryIconKey, className = 'w-6 h-6') {
  switch (iconKey) {
    case 'drill':
      return <Hammer className={className} strokeWidth={1.8} />;
    case 'laser':
      return <Ruler className={className} strokeWidth={1.8} />;
    case 'tent':
      return <Compass className={className} strokeWidth={1.8} />;
    case 'stove':
      return <Flame className={className} strokeWidth={1.8} />;
    case 'backpack':
      return <ShoppingBag className={className} strokeWidth={1.8} />;
    case 'lamp':
      return <Lamp className={className} strokeWidth={1.8} />;
    case 'generator':
      return <Zap className={className} strokeWidth={1.8} />;
    case 'wrench':
      return <Wrench className={className} strokeWidth={1.8} />;
    default:
      return <LayoutGrid className={className} strokeWidth={1.8} />;
  }
}

export default function StorefrontHomeClient({
  initialSnapshot,
  initialCategories,
  siteSettings,
}: StorefrontHomeClientProps) {
  const [categories, setCategories] =
    useState<HierarchicalCategory[]>(initialCategories);
  const [selectedCity, setSelectedCity] = useState(DELIVERY_CITIES[0]);
  const [cityMenuOpen, setCityMenuOpen] = useState(false);

  // Header & Mega-Menu state
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [hoveredParentSlug, setHoveredParentSlug] = useState<string | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Hero Slider
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);

  // Catalog Filters
  const [selectedCategorySlug, setSelectedCategorySlug] =
    useState<string>('ALL');
  const [selectedSubcategorySlug, setSelectedSubcategorySlug] =
    useState<string>('ALL');
  const [onlyOffers, setOnlyOffers] = useState(false);
  const [sortBy, setSortBy] = useState<
    'featured' | 'price-asc' | 'price-desc' | 'discount'
  >('featured');

  // Countdown Timer (until end of day)
  const [secondsLeft, setSecondsLeft] = useState(16 * 3600 + 24 * 60 + 8);

  // Cart Drawer State
  const [cartItems, setCartItems] = useState<StorefrontCartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Session User
  const [sessionUser, setSessionUser] = useState<SessionUserInfo | null>(null);

  const offersScrollRef = useRef<HTMLDivElement | null>(null);
  const catalogSectionRef = useRef<HTMLElement | null>(null);
  const cartHydratedRef = useRef(false);

  // Load persisted cart & live categories/session
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const saved = window.localStorage.getItem(STOREFRONT_CART_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setCartItems(parsed.filter(isStorefrontCartItem));
          }
        }
      } catch {
        // Ignore storage errors
      } finally {
        cartHydratedRef.current = true;
      }
    });

    fetch('/api/bff/categories')
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok && Array.isArray(json.categories)) {
          setCategories(json.categories);
        }
      })
      .catch(() => null);

    fetch('/api/auth/session', { credentials: 'include' })
      .then((r) => r.json())
      .then((json) => {
        if (json?.authenticated && json.user) {
          setSessionUser(json.user);
        }
      })
      .catch(() => null);

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const token = await fbUser.getIdToken();
          const res = await fetch('/api/auth/session', {
            headers: { Authorization: `Bearer ${token}` },
          });
          const json = await res.json();
          if (json?.authenticated && json.user) {
            setSessionUser(json.user);
          }
        } catch {
          // Ignore
        }
      }
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!cartHydratedRef.current) return;
    try {
      window.localStorage.setItem(
        STOREFRONT_CART_STORAGE_KEY,
        JSON.stringify(cartItems)
      );
    } catch {
      // Ignore storage errors
    }
  }, [cartItems]);

  // Countdown tick
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 24 * 3600 - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Keep overlays usable by keyboard and prevent the page behind the cart from scrolling.
  useEffect(() => {
    if (!cartOpen && !megaMenuOpen && !cityMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    if (cartOpen) document.body.style.overflow = 'hidden';

    const handleOverlayKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setCartOpen(false);
      setMegaMenuOpen(false);
      setCityMenuOpen(false);
    };

    document.addEventListener('keydown', handleOverlayKeyDown);
    return () => {
      document.removeEventListener('keydown', handleOverlayKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [cartOpen, megaMenuOpen, cityMenuOpen]);

  const countdownParts = useMemo(() => {
    const h = Math.floor(secondsLeft / 3600);
    const m = Math.floor((secondsLeft % 3600) / 60);
    const s = secondsLeft % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return { h: pad(h), m: pad(m), s: pad(s) };
  }, [secondsLeft]);

  // Parent & Subcategory grouping
  const parentCategories = useMemo(
    () => categories.filter((c) => !c.parentSlug),
    [categories]
  );

  const subcategoriesByParent = useMemo(() => {
    const map = new Map<string, HierarchicalCategory[]>();
    for (const c of categories) {
      if (c.parentSlug) {
        const list = map.get(c.parentSlug) || [];
        list.push(c);
        map.set(c.parentSlug, list);
      }
    }
    return map;
  }, [categories]);

  const activeMegaParent = useMemo(() => {
    if (hoveredParentSlug) {
      return (
        parentCategories.find((p) => p.slug === hoveredParentSlug) ||
        parentCategories[0] ||
        null
      );
    }
    return parentCategories[0] || null;
  }, [hoveredParentSlug, parentCategories]);

  // Enrich products with default variant, sellable stock, and promo info
  const enrichedProducts = useMemo(() => {
    return initialSnapshot.products.map((prod) => {
      const cat = categories.find(
        (c) => c.id === prod.categoryId || (!c.parentSlug && c.id === prod.categoryId)
      );
      const prodVariants = initialSnapshot.variants.filter(
        (v) => v.productId === prod.id
      );
      const primaryVariant = prodVariants[0];
      const totalSellable = prodVariants.reduce((sum, v) => {
        const vStocks = initialSnapshot.stocks.filter(
          (s) => s.variantId === v.id
        );
        const sSum = vStocks.reduce(
          (acc, st) => acc + Math.max(0, st.onHand - st.reserved),
          0
        );
        return sum + sSum;
      }, 0);

      const promo = PRODUCT_PROMO_META[prod.skuBase] || {
        discountPercent: 0,
        originalPriceToman: primaryVariant?.priceToman || 0,
        isSpecialOffer: false,
      };

      const finalPriceToman = primaryVariant?.priceToman || 0;
      const originalPriceToman =
        promo.discountPercent > 0 && promo.originalPriceToman > finalPriceToman
          ? promo.originalPriceToman
          : finalPriceToman;

      return {
        product: prod,
        category: cat || null,
        subcategorySlug: promo.subcategorySlug || null,
        primaryVariant,
        variantsCount: prodVariants.length,
        sellableStock: totalSellable,
        discountPercent: promo.discountPercent,
        originalPriceToman,
        finalPriceToman,
        isSpecialOffer: promo.isSpecialOffer && !prod.isInquireOnly,
      };
    });
  }, [initialSnapshot, categories]);

  const specialOfferProducts = useMemo(
    () => enrichedProducts.filter((item) => item.isSpecialOffer),
    [enrichedProducts]
  );

  const visibleSubcategories = useMemo(() => {
    if (selectedCategorySlug === 'ALL') return [];
    return subcategoriesByParent.get(selectedCategorySlug) || [];
  }, [selectedCategorySlug, subcategoriesByParent]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = enrichedProducts.filter((item) => {
      if (onlyOffers && !item.isSpecialOffer) {
        return false;
      }

      if (selectedCategorySlug !== 'ALL') {
        const catMatches = item.category?.slug === selectedCategorySlug;
        const subChildren =
          subcategoriesByParent.get(selectedCategorySlug) || [];
        const matchesChildDomain =
          subChildren.some((s) => s.slug === item.subcategorySlug);
        if (!catMatches && !matchesChildDomain) {
          return false;
        }
      }

      if (selectedSubcategorySlug !== 'ALL') {
        if (
          item.subcategorySlug !== selectedSubcategorySlug &&
          item.category?.slug !== selectedSubcategorySlug
        ) {
          return false;
        }
      }

      if (q) {
        const haystack = [
          item.product.titleFa,
          item.product.brandFa,
          item.product.skuBase,
          item.product.searchKeywordsFa || '',
          item.category?.nameFa || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') {
        return a.finalPriceToman - b.finalPriceToman;
      }
      if (sortBy === 'price-desc') {
        return b.finalPriceToman - a.finalPriceToman;
      }
      if (sortBy === 'discount') {
        return b.discountPercent - a.discountPercent;
      }
      return a.product.id - b.product.id;
    });
  }, [
    enrichedProducts,
    onlyOffers,
    selectedCategorySlug,
    selectedSubcategorySlug,
    searchQuery,
    sortBy,
    subcategoriesByParent,
  ]);

  const totalCartUnits = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const totalCartToman = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + item.unitPriceToman * item.quantity,
        0
      ),
    [cartItems]
  );

  const scrollToCatalog = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const selectCategoryFilter = (parentSlug: string, subSlug = 'ALL') => {
    setSelectedCategorySlug(parentSlug);
    setSelectedSubcategorySlug(subSlug);
    setOnlyOffers(false);
    setMegaMenuOpen(false);
    scrollToCatalog();
  };

  const handleAddToCart = async (
    item: (typeof enrichedProducts)[number],
    openDrawer = true
  ) => {
    if (!item.primaryVariant || item.sellableStock <= 0) {
      setToastMessage('این محصول در حال حاضر ناموجود است.');
      return;
    }

    setCartItems((prev) => {
      const idx = prev.findIndex(
        (c) => c.variantId === item.primaryVariant!.id
      );
      if (idx >= 0) {
        const next = [...prev];
        const current = next[idx];
        const nextQty = Math.min(current.maxSellable, current.quantity + 1);
        next[idx] = { ...current, quantity: nextQty };
        return next;
      }
      return [
        ...prev,
        {
          variantId: item.primaryVariant!.id,
          productId: item.product.id,
          slug: item.product.slug,
          titleFa: item.product.titleFa,
          variantLabel: item.primaryVariant!.sizeOrModelFa,
          sku: item.primaryVariant!.sku,
          imageKey: item.product.imageKey,
          unitPriceToman: item.finalPriceToman,
          quantity: 1,
          maxSellable: item.sellableStock,
        },
      ];
    });

    if (openDrawer) {
      setCartOpen(true);
    } else {
      setToastMessage(`«${item.product.titleFa}» به سبد خرید اضافه شد.`);
    }

    // Silent background reservation sync when DB is attached
    fetch('/api/bff/cart', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BFF-Client',
      },
      body: JSON.stringify({
        action: 'RESERVE_ITEM',
        sessionKey: 'GUEST-STOREFRONT-SESSION',
        variantId: item.primaryVariant.id,
        quantityDelta: 1,
      }),
    }).catch(() => null);
  };

  const updateCartQuantity = (variantId: number, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((c) => {
          if (c.variantId !== variantId) return c;
          const nextQty = c.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...c,
            quantity: Math.min(c.maxSellable, nextQty),
          };
        })
        .filter((x): x is StorefrontCartItem => x !== null)
    );
  };

  const removeCartItem = (variantId: number) => {
    setCartItems((prev) => prev.filter((c) => c.variantId !== variantId));
  };

  const scrollOffers = (dir: 'prev' | 'next') => {
    if (!offersScrollRef.current) return;
    const amount = dir === 'next' ? -300 : 300;
    offersScrollRef.current.scrollBy({ left: amount, behavior: 'smooth' });
  };

  const currentHero = HERO_SLIDES[heroSlideIdx] || HERO_SLIDES[0];

  return (
    <div dir="rtl" className="min-h-screen flex flex-col bg-brand-canvas text-brand-ink">
      {/* Top Header Stack */}
      <header className="sticky top-0 z-30 bg-brand-surface border-b border-brand-border">
        {/* 1. Slim Utility Trust & Delivery Bar */}
        <div className="border-b border-brand-border/70 bg-brand-surface text-xs text-brand-ink-secondary">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between gap-4">
            {/* Delivery City Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setCityMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 hover:text-brand-primary transition-colors whitespace-nowrap cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-brand-ink-muted shrink-0" />
                <span>ارسال به {selectedCity}</span>
                <ChevronDown className="w-3.5 h-3.5 text-brand-ink-muted shrink-0" />
              </button>

              {cityMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-56 bg-brand-surface border border-brand-border rounded-xl shadow-lg py-1.5 z-50">
                  {DELIVERY_CITIES.map((city) => (
                    <button
                      key={city}
                      type="button"
                      onClick={() => {
                        setSelectedCity(city);
                        setCityMenuOpen(false);
                      }}
                      className={`w-full text-right px-3.5 py-2 text-xs transition-colors cursor-pointer ${
                        selectedCity === city
                          ? 'bg-brand-primary-soft text-brand-primary font-bold'
                          : 'text-brand-ink hover:bg-brand-surface-subtle'
                      }`}
                    >
                      {city}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Trust Highlights */}
            <div className="hidden md:flex items-center gap-4 text-[11px] lg:text-xs text-brand-ink-secondary">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <RotateCcw className="w-3.5 h-3.5 text-brand-ink-muted" />
                <span>۷ روز ضمانت بازگشت</span>
              </span>
              <span className="text-brand-border-strong" aria-hidden="true">
                |
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <ShieldCheck className="w-3.5 h-3.5 text-brand-ink-muted" />
                <span>ضمانت اصالت کالا</span>
              </span>
              <span className="text-brand-border-strong" aria-hidden="true">
                |
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Truck className="w-3.5 h-3.5 text-brand-ink-muted" />
                <span>ارسال سریع</span>
              </span>
              <span className="text-brand-border-strong" aria-hidden="true">
                |
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Headphones className="w-3.5 h-3.5 text-brand-ink-muted" />
                <span>پشتیبانی ۲۴ ساعته</span>
              </span>
            </div>
          </div>
        </div>

        {/* 2. Main Search, Cart & Account Header Row */}
        <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Brand Logo */}
          <Link
            href="/"
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span
              className="w-10 h-10 rounded-xl bg-brand-primary text-brand-on-primary flex items-center justify-center shadow-sm"
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 15l5.5-8 4 5.5 2.5-3.5 4 6" />
                <path d="M7 18.2c2.8 1.6 7.2 1.6 10 0" />
              </svg>
            </span>
            <span className="text-lg sm:text-xl font-extrabold text-brand-ink tracking-tight">
              فولاد و قله
            </span>
          </Link>

          {/* Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              scrollToCatalog();
            }}
            className="hidden sm:flex flex-1 max-w-2xl items-center h-11 rounded-xl bg-brand-surface-subtle border border-brand-border focus-within:border-brand-primary focus-within:bg-brand-surface focus-within:shadow-[0_0_0_3px_var(--brand-focus-ring)] transition-all overflow-hidden"
          >
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در میان کالاها، برند و دسته‌بندی (مثلاً دریل، چادر، تراز لیزری)..."
              aria-label="جستجوی محصولات"
              className="flex-1 h-full px-4 bg-transparent text-xs sm:text-sm text-brand-ink placeholder:text-brand-ink-muted focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="پاک کردن جستجو"
                className="px-2 text-brand-ink-muted hover:text-brand-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              aria-label="اجرای جستجو"
              className="h-full px-4 bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          {/* Left Controls: Cart Drawer Button + Auth / Dashboard Entry */}
          <div className="flex items-center gap-1 sm:gap-3 lg:gap-5 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="باز کردن سبد خرید"
              className="relative inline-flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-brand-surface-subtle transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="relative">
                <ShoppingCart className="w-5 h-5 text-brand-ink" />
                <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-primary text-brand-on-primary text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {totalCartUnits}
                </span>
              </span>
              <span className="hidden md:inline text-xs sm:text-sm font-semibold text-brand-ink">
                سبد خرید
              </span>
            </button>

            <span className="hidden h-6 w-px bg-brand-border sm:block" aria-hidden="true" />

            {sessionUser ? (
              <Link
                href="/dashboard"
                aria-label="رفتن به حساب کاربری"
                title="حساب کاربری"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-brand-surface-subtle sm:border sm:border-brand-border sm:bg-brand-surface-subtle sm:px-3"
              >
                <User className="w-5 h-5 shrink-0 text-brand-primary" />
                <div className="hidden text-right leading-tight sm:block">
                  <div className="text-xs font-bold text-brand-ink truncate max-w-[120px]">
                    {sessionUser.fullNameFa}
                  </div>
                  <div className="text-[10px] text-brand-ink-muted">
                    {sessionUser.isAdmin ? 'داشبورد مدیریت' : 'حساب کاربری'}
                  </div>
                </div>
              </Link>
            ) : (
              <Link
                href="/register"
                aria-label="ورود یا ثبت‌نام"
                title="ورود / ثبت‌نام"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-brand-surface-subtle sm:px-2.5"
              >
                <User className="w-5 h-5 shrink-0 text-brand-ink-secondary" />
                <div className="hidden text-right leading-tight sm:block">
                  <div className="text-xs sm:text-sm font-bold text-brand-ink">
                    ورود / ثبت‌نام
                  </div>
                  <div className="text-[10px] text-brand-ink-muted">
                    حساب کاربری
                  </div>
                </div>
              </Link>
            )}
          </div>
        </div>

        {/* 3. Category Navigation Row + Mega-Menu Trigger */}
        <div className="border-t border-brand-border/70 bg-brand-surface relative">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-12 flex items-center justify-between gap-4">
            <div className="flex items-center gap-5 lg:gap-7 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setMegaMenuOpen((prev) => !prev)}
                onMouseEnter={() => setMegaMenuOpen(true)}
                aria-expanded={megaMenuOpen}
                aria-haspopup="true"
                aria-controls="storefront-category-menu"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
                <span>دسته‌بندی کالاها</span>
              </button>

              {parentCategories.slice(0, 5).map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => selectCategoryFilter(cat.slug)}
                  className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategorySlug === cat.slug
                      ? 'text-brand-primary font-bold'
                      : 'text-brand-ink-secondary hover:text-brand-primary'
                  }`}
                >
                  {renderCategoryIcon(cat.iconKey, 'w-4 h-4')}
                  <span>{cat.nameFa}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setOnlyOffers(true);
                setSelectedCategorySlug('ALL');
                setSelectedSubcategorySlug('ALL');
                document
                  .getElementById('special-offers')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-brand-primary hover:text-brand-primary-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Percent className="w-4 h-4" />
              <span>پیشنهادهای ویژه</span>
            </button>
          </div>

          {/* Hierarchical Category Mega-Menu */}
          {megaMenuOpen && (
            <div
              id="storefront-category-menu"
              onMouseLeave={() => setMegaMenuOpen(false)}
              className="absolute inset-x-0 top-full z-40 bg-brand-surface border-b border-brand-border shadow-xl"
            >
              <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-1 md:grid-cols-12 gap-6">
                {/* Parent Categories List */}
                <div className="md:col-span-4 border-l border-brand-border pl-4 space-y-1">
                  {parentCategories.map((parent) => {
                    const isActive = activeMegaParent?.slug === parent.slug;
                    return (
                      <button
                        key={parent.slug}
                        type="button"
                        onMouseEnter={() => setHoveredParentSlug(parent.slug)}
                        onClick={() => selectCategoryFilter(parent.slug)}
                        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-brand-primary-soft text-brand-primary font-bold'
                            : 'text-brand-ink hover:bg-brand-surface-subtle'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          {renderCategoryIcon(parent.iconKey, 'w-4 h-4')}
                          <span>{parent.nameFa}</span>
                        </span>
                        <ChevronLeft className="w-4 h-4 shrink-0" />
                      </button>
                    );
                  })}
                </div>

                {/* Nested Subcategories for Hovered Parent */}
                <div className="md:col-span-8 flex flex-col justify-between gap-4">
                  {activeMegaParent && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between border-b border-brand-border pb-2.5">
                        <h3 className="text-sm font-extrabold text-brand-ink">
                          زیرشاخه‌های {activeMegaParent.nameFa}
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            selectCategoryFilter(activeMegaParent.slug)
                          }
                          className="text-xs font-semibold text-brand-primary hover:underline cursor-pointer"
                        >
                          مشاهده همه کالاهای این دسته
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {(
                          subcategoriesByParent.get(activeMegaParent.slug) || []
                        ).map((sub) => (
                          <button
                            key={sub.slug}
                            type="button"
                            onClick={() =>
                              selectCategoryFilter(
                                activeMegaParent.slug,
                                sub.slug
                              )
                            }
                            className="flex items-center gap-2.5 p-3 rounded-xl border border-brand-border hover:border-brand-primary hover:bg-brand-primary-soft/50 text-right transition-colors cursor-pointer"
                          >
                            <span className="w-8 h-8 rounded-lg bg-brand-surface-subtle flex items-center justify-center text-brand-primary shrink-0">
                              {renderCategoryIcon(sub.iconKey, 'w-4 h-4')}
                            </span>
                            <span className="text-xs font-semibold text-brand-ink">
                              {sub.nameFa}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-brand-border/70 text-xs text-brand-ink-muted">
                    <span>
                      امکان افزودن دسته‌بندی و زیرشاخه‌های جدید از طریق داشبورد مدیریت فعال است.
                    </span>
                    <button
                      type="button"
                      onClick={() => setMegaMenuOpen(false)}
                      className="text-brand-ink-secondary hover:text-brand-ink font-medium cursor-pointer"
                    >
                      بستن منو
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Mobile Search Bar */}
      <div className="sm:hidden px-4 pt-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            scrollToCatalog();
          }}
          className="flex items-center h-11 rounded-xl bg-brand-surface border border-brand-border overflow-hidden"
        >
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو در محصولات فولاد و قله..."
            className="flex-1 h-full px-3.5 text-xs text-brand-ink placeholder:text-brand-ink-muted focus:outline-none"
          />
          <button
            type="submit"
            aria-label="جستجو"
            className="h-full px-3.5 bg-brand-primary text-brand-on-primary flex items-center justify-center"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Inline Toast Notification */}
      {toastMessage && (
        <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="px-4 py-2.5 rounded-xl bg-brand-success-soft border border-brand-success-border text-brand-success text-xs sm:text-sm flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toastMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-xs font-bold underline cursor-pointer"
            >
              بستن
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-6 space-y-7">
        {/* SECTION 1: Hero Promotional Grid (Asymmetric 2-Column Split matching screenshot) */}
        <section
          aria-label="بنرهای ویژه فروشگاه"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch"
        >
          {/* Main Wide Hero Banner (Right in RTL) */}
          <div className="lg:col-span-8 relative rounded-2xl overflow-hidden min-h-[290px] sm:min-h-[340px] lg:min-h-[360px] bg-[var(--brand-hero-from)] flex flex-col justify-between p-6 sm:p-8 lg:p-10 storefront-card">
            <Image
              src={currentHero.image}
              alt={currentHero.title}
              fill
              priority
              referrerPolicy="no-referrer"
              className="object-cover object-left"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-l from-[var(--brand-hero-from)]/95 via-[var(--brand-hero-via)]/80 to-transparent"
            />

            <div className="relative z-10 max-w-md space-y-3.5 my-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-primary text-brand-on-primary text-xs font-bold">
                <Percent className="w-3.5 h-3.5" />
                <span>{currentHero.badge}</span>
              </div>

              <h1
                className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-brand-on-primary leading-tight"
                style={{ textWrap: 'balance' }}
              >
                {currentHero.title}
              </h1>

              <p className="text-xs sm:text-sm text-brand-on-primary/85 leading-relaxed">
                {currentHero.subtitle}
              </p>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => selectCategoryFilter(currentHero.filterCategorySlug)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-surface hover:bg-brand-surface-subtle text-brand-ink text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{currentHero.ctaLabel}</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Slider Dots */}
            <div className="relative z-10 flex items-center justify-center gap-2 pt-3">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setHeroSlideIdx(idx)}
                  aria-label={`اسلاید ${idx + 1}`}
                  className={`h-2 rounded-full transition-all duration-150 cursor-pointer ${
                    heroSlideIdx === idx
                      ? 'w-5 bg-brand-primary'
                      : 'w-2 bg-brand-surface/75 hover:bg-brand-surface'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* 2 Stacked Side Promotional Cards (Left in RTL) */}
          <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            {/* Promo Card 1: Power Tools */}
            <div className="relative min-h-[132px] overflow-hidden rounded-2xl border border-brand-border/60 bg-gradient-to-l from-[var(--brand-promo-warm-from)] to-[var(--brand-promo-warm-to)] p-4 flex items-center justify-between gap-3 storefront-card sm:min-h-[168px] sm:p-5">
              <div className="relative z-10 space-y-2.5 max-w-[165px]">
                <div className="text-xs font-bold text-brand-ink-secondary">
                  تخفیف ابزارآلات تا
                </div>
                <div className="text-3xl font-extrabold text-brand-primary tabular-nums leading-none">
                  ٪۲۵
                </div>
                <button
                  type="button"
                  onClick={() => selectCategoryFilter('cordless-power-tools')}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-brand-surface hover:bg-brand-surface-subtle text-brand-ink text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>مشاهده محصولات</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-brand-surface/60 sm:h-32 sm:w-32">
                <Image
                  src={drillImg}
                  alt="ابزارآلات برقی و شارژی"
                  fill
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              </div>
            </div>

            {/* Promo Card 2: Camping Gear */}
            <div className="relative min-h-[132px] overflow-hidden rounded-2xl border border-brand-border/60 bg-gradient-to-l from-[var(--brand-promo-cool-from)] to-[var(--brand-promo-cool-to)] p-4 flex items-center justify-between gap-3 storefront-card sm:min-h-[168px] sm:p-5">
              <div className="relative z-10 space-y-2.5 max-w-[170px]">
                <div className="text-sm sm:text-base font-extrabold text-brand-ink leading-snug">
                  تجهیزات کمپینگ با بهترین قیمت
                </div>
                <button
                  type="button"
                  onClick={() => selectCategoryFilter('camping-cooking-gear')}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-brand-surface hover:bg-brand-surface-subtle text-brand-ink text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>خرید کنید</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-brand-surface/60 sm:h-32 sm:w-32">
                <Image
                  src={stoveImg}
                  alt="تجهیزات کمپینگ و کوهنوردی"
                  fill
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: Horizontal Category Icon Tiles Strip */}
        <section aria-label="نوار دسته‌بندی محصولات">
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-8 gap-3">
            {parentCategories.slice(0, 7).map((cat) => {
              const isSelected = selectedCategorySlug === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => selectCategoryFilter(cat.slug)}
                  className={`group storefront-card flex flex-col items-center justify-center gap-2.5 p-3.5 rounded-2xl bg-brand-surface border transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'border-brand-primary ring-2 ring-[var(--brand-focus-ring)]'
                      : 'border-brand-border hover:border-brand-primary/60'
                  }`}
                >
                  <span
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-brand-primary text-brand-on-primary'
                        : 'bg-brand-surface-subtle text-brand-primary group-hover:bg-brand-primary-soft'
                    }`}
                  >
                    {renderCategoryIcon(cat.iconKey, 'w-6 h-6')}
                  </span>
                  <span className="text-[11px] sm:text-xs font-bold text-brand-ink text-center line-clamp-1">
                    {cat.nameFa}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => selectCategoryFilter('ALL')}
              className={`group storefront-card flex flex-col items-center justify-center gap-2.5 p-3.5 rounded-2xl bg-brand-surface border transition-all duration-150 cursor-pointer ${
                selectedCategorySlug === 'ALL' && !onlyOffers
                  ? 'border-brand-primary ring-2 ring-[var(--brand-focus-ring)]'
                  : 'border-brand-border hover:border-brand-primary/60'
              }`}
            >
              <span className="w-12 h-12 rounded-2xl bg-brand-surface-subtle text-brand-ink-secondary group-hover:text-brand-primary flex items-center justify-center transition-colors">
                <LayoutGrid className="w-6 h-6" strokeWidth={1.8} />
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-brand-ink text-center">
                همه دسته‌بندی‌ها
              </span>
            </button>
          </div>
        </section>

        {/* SECTION 3: Special Offers Strip with Countdown Timer */}
        <section
          id="special-offers"
          aria-label="پیشنهادهای ویژه امروز"
          className="relative"
        >
          <div className="flex flex-col items-stretch gap-3.5 sm:flex-row">
            {/* Offer prompt stays full-width on phones so the product carousel remains usable. */}
            <div className="grid w-full shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 rounded-2xl bg-brand-primary p-3 text-brand-on-primary shadow-sm sm:w-[205px] sm:flex sm:flex-col sm:items-center sm:justify-between sm:gap-4 sm:p-5 sm:text-center">
              <div className="flex min-w-0 items-center gap-2 sm:flex-col sm:gap-1.5 sm:pt-1">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-on-primary/15 sm:h-10 sm:w-10">
                  <Zap className="h-5 w-5 text-brand-on-primary sm:h-6 sm:w-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold sm:text-xl">پیشنهاد ویژه</h2>
                  <p className="hidden text-xs text-brand-on-primary/85 sm:block">
                    فقط تا پایان امروز
                  </p>
                </div>
              </div>

              {/* Countdown Timer */}
              <div
                dir="ltr"
                aria-label="زمان باقی‌مانده پیشنهاد ویژه"
                className="flex items-center justify-center gap-1 font-mono tabular-nums sm:gap-1.5"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-surface text-xs font-extrabold text-brand-ink sm:h-9 sm:w-9 sm:text-sm">
                  {countdownParts.h}
                </span>
                <span className="font-bold text-brand-on-primary">:</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-surface text-xs font-extrabold text-brand-ink sm:h-9 sm:w-9 sm:text-sm">
                  {countdownParts.m}
                </span>
                <span className="font-bold text-brand-on-primary">:</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-surface text-xs font-extrabold text-brand-ink sm:h-9 sm:w-9 sm:text-sm">
                  {countdownParts.s}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setOnlyOffers(true);
                  setSelectedCategorySlug('ALL');
                  setSelectedSubcategorySlug('ALL');
                  scrollToCatalog();
                }}
                className="col-span-2 w-full rounded-xl bg-brand-surface py-2 text-xs font-bold text-brand-ink transition-colors hover:bg-brand-surface-subtle sm:col-span-1"
              >
                مشاهده همه
              </button>
            </div>

            {/* Scrollable Offer Product Cards */}
            <div className="relative flex-1 min-w-0">
              {specialOfferProducts.length > 1 && (
                <button
                  type="button"
                  onClick={() => scrollOffers('prev')}
                  aria-label="اسکرول به راست"
                  className="hidden md:flex absolute right-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-brand-surface border border-brand-border shadow-md items-center justify-center text-brand-ink hover:border-brand-primary transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}

              <div
                ref={offersScrollRef}
                className="flex gap-3.5 overflow-x-auto pb-1 scroll-smooth no-scrollbar h-full"
              >
                {specialOfferProducts.length === 0 ? (
                  <div className="flex min-h-[220px] min-w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-brand-border bg-brand-surface px-4 text-center">
                    <p className="text-sm font-bold text-brand-ink-secondary">
                      در حال حاضر پیشنهاد ویژه‌ای برای نمایش نداریم.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyOffers(false);
                        scrollToCatalog();
                      }}
                      className="text-xs font-bold text-brand-primary underline underline-offset-4"
                    >
                      مشاهده همه کالاها
                    </button>
                  </div>
                ) : specialOfferProducts.map((item) => {
                  const imgSrc =
                    PRODUCT_IMAGE_MAP[item.product.imageKey] || drillImg;
                  return (
                    <article
                      key={item.product.id}
                      className="min-w-[205px] max-w-[225px] shrink-0 bg-brand-surface border border-brand-border rounded-2xl p-3.5 flex flex-col justify-between gap-3 hover:-translate-y-0.5 hover:shadow-md transition-all duration-150"
                    >
                      <div className="space-y-2.5">
                        <div className="storefront-product-image relative aspect-square w-full rounded-xl overflow-hidden bg-brand-surface-subtle">
                          {item.discountPercent > 0 && (
                            <span className="absolute top-2 right-2 z-10 px-2 py-0.5 rounded-full bg-brand-primary text-brand-on-primary text-[11px] font-bold tabular-nums">
                              -{item.discountPercent}٪
                            </span>
                          )}
                          <Link
                            href={`/products/${item.product.slug}`}
                            className="block w-full h-full"
                          >
                            <Image
                              src={imgSrc}
                              alt={item.product.titleFa}
                              fill
                              referrerPolicy="no-referrer"
                              className="object-cover"
                            />
                          </Link>
                        </div>

                        <Link
                          href={`/products/${item.product.slug}`}
                          className="block text-xs sm:text-sm font-bold text-brand-ink hover:text-brand-primary line-clamp-2 leading-snug transition-colors"
                        >
                          {item.product.titleFa}
                        </Link>
                      </div>

                      <div className="flex items-end justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleAddToCart(item, true)}
                          aria-label={`افزودن ${item.product.titleFa} به سبد خرید`}
                          className="w-9 h-9 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <ShoppingCart className="w-4 h-4" />
                        </button>

                        <div className="text-left leading-tight">
                          {item.originalPriceToman > item.finalPriceToman && (
                            <div className="text-[11px] text-brand-ink-muted line-through tabular-nums">
                              {formatToman(item.originalPriceToman)}
                            </div>
                          )}
                          <div className="text-xs sm:text-sm font-extrabold text-brand-primary tabular-nums">
                            {formatToman(item.finalPriceToman)}{' '}
                            <span className="text-[10px] font-medium">تومان</span>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {specialOfferProducts.length > 1 && (
                <button
                  type="button"
                  onClick={() => scrollOffers('next')}
                  aria-label="اسکرول به چپ"
                  className="hidden md:flex absolute left-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-brand-surface border border-brand-border shadow-md items-center justify-center text-brand-ink hover:border-brand-primary transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 4: Full Filterable Product Catalog Grid */}
        <section
          id="catalog-grid"
          ref={catalogSectionRef}
          aria-label="کاتالوگ کامل محصولات"
          className="space-y-5 pt-2"
        >
          <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-extrabold text-brand-ink">
                  محصولات تخصصی فولاد و قله
                </h2>
                <p className="text-xs text-brand-ink-muted tabular-nums">
                  نمایش {filteredProducts.length} کالا از مجموعه ابزارآلات ساختمانی و تجهیزات کمپینگ
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setOnlyOffers((prev) => !prev)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    onlyOffers
                      ? 'bg-brand-primary text-brand-on-primary border-brand-primary'
                      : 'bg-brand-surface-subtle text-brand-ink-secondary border-brand-border hover:border-brand-border-strong'
                  }`}
                >
                  فقط پیشنهادهای ویژه
                </button>

                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | 'featured'
                        | 'price-asc'
                        | 'price-desc'
                        | 'discount'
                    )
                  }
                  aria-label="مرتب‌سازی محصولات"
                  className="h-9 px-3 rounded-xl bg-brand-surface-subtle border border-brand-border text-xs font-medium text-brand-ink focus:outline-none focus:border-brand-primary cursor-pointer"
                >
                  <option value="featured">مرتب‌سازی: پیشنهادی</option>
                  <option value="price-asc">ارزان‌ترین</option>
                  <option value="price-desc">گران‌ترین</option>
                  <option value="discount">بیشترین تخفیف</option>
                </select>
              </div>
            </div>

            {/* Parent Category Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategorySlug('ALL');
                  setSelectedSubcategorySlug('ALL');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategorySlug === 'ALL'
                    ? 'bg-brand-primary text-brand-on-primary'
                    : 'bg-brand-surface-subtle text-brand-ink-secondary hover:text-brand-ink'
                }`}
              >
                همه دسته‌بندی‌ها
              </button>
              {parentCategories.map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => {
                    setSelectedCategorySlug(cat.slug);
                    setSelectedSubcategorySlug('ALL');
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategorySlug === cat.slug
                      ? 'bg-brand-primary text-brand-on-primary'
                      : 'bg-brand-surface-subtle text-brand-ink-secondary hover:text-brand-ink'
                  }`}
                >
                  {cat.nameFa}
                </button>
              ))}
            </div>

            {/* Nested Subcategory Filter Tabs when Parent Selected */}
            {visibleSubcategories.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t border-brand-border/70 no-scrollbar">
                <span className="text-[11px] font-bold text-brand-ink-muted shrink-0">
                  زیرشاخه‌ها:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSubcategorySlug('ALL')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedSubcategorySlug === 'ALL'
                      ? 'bg-brand-primary-soft text-brand-primary font-bold'
                      : 'bg-brand-surface-subtle text-brand-ink-secondary hover:text-brand-ink'
                  }`}
                >
                  همه زیرشاخه‌ها
                </button>
                {visibleSubcategories.map((sub) => (
                  <button
                    key={sub.slug}
                    type="button"
                    onClick={() => setSelectedSubcategorySlug(sub.slug)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedSubcategorySlug === sub.slug
                        ? 'bg-brand-primary-soft text-brand-primary font-bold'
                        : 'bg-brand-surface-subtle text-brand-ink-secondary hover:text-brand-ink'
                    }`}
                  >
                    {sub.nameFa}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-12 text-center space-y-3">
              <p className="text-sm font-bold text-brand-ink">
                کالایی مطابق با فیلتر یا جستجوی فعلی یافت نشد.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategorySlug('ALL');
                  setSelectedSubcategorySlug('ALL');
                  setOnlyOffers(false);
                  setSearchQuery('');
                }}
                className="px-5 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary text-xs font-bold transition-colors cursor-pointer"
              >
                نمایش همه محصولات
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
              {filteredProducts.map((item) => {
                const imgSrc =
                  PRODUCT_IMAGE_MAP[item.product.imageKey] || drillImg;
                const isAvailable = item.sellableStock > 0;

                return (
                  <article
                    key={item.product.id}
                    className="storefront-card flex flex-col justify-between gap-3 rounded-2xl border border-brand-border bg-brand-surface p-2.5 transition-all duration-150 hover:-translate-y-0.5 sm:gap-3.5 sm:p-3.5"
                  >
                    <div className="space-y-3">
                      <div className="storefront-product-image relative aspect-square w-full rounded-xl overflow-hidden bg-brand-surface-subtle">
                        {item.discountPercent > 0 && (
                          <span className="absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded-full bg-brand-primary text-brand-on-primary text-[11px] font-bold tabular-nums">
                            -{item.discountPercent}٪
                          </span>
                        )}
                        <Link
                          href={`/products/${item.product.slug}`}
                          className="block w-full h-full"
                        >
                          <Image
                            src={imgSrc}
                            alt={item.product.titleFa}
                            fill
                            referrerPolicy="no-referrer"
                            className="object-cover"
                          />
                        </Link>
                      </div>

                      {/* Quiet Unboxed Metadata */}
                      <div className="flex items-center gap-1.5 text-[11px] text-brand-ink-muted truncate">
                        <span>{item.product.brandFa}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category?.nameFa || 'فولاد و قله'}</span>
                      </div>

                      <Link
                        href={`/products/${item.product.slug}`}
                        className="block line-clamp-2 text-xs font-bold leading-snug text-brand-ink transition-colors hover:text-brand-primary sm:text-sm"
                      >
                        {item.product.titleFa}
                      </Link>

                      <div className="flex items-center justify-between gap-2 text-[10px] text-brand-ink-muted sm:text-[11px]">
                        <span className="hidden truncate sm:inline">
                          {item.primaryVariant?.warrantyFa || 'ضمانت اصالت'}
                        </span>
                        <span
                          className={`font-semibold shrink-0 ${
                            isAvailable
                              ? 'text-brand-success'
                              : 'text-brand-danger'
                          }`}
                        >
                          <span className="sm:hidden">{isAvailable ? 'موجود' : 'ناموجود'}</span>
                          <span className="hidden sm:inline">{isAvailable ? 'موجود در انبار' : 'ناموجود'}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-stretch gap-2 border-t border-brand-border/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
                      {item.product.isInquireOnly ? (
                        <Link
                          href={`/products/${item.product.slug}`}
                          className="w-full py-2.5 rounded-xl border border-brand-primary text-brand-primary hover:bg-brand-primary-soft text-xs font-bold text-center transition-colors"
                        >
                          استعلام قیمت / تماس بگیرید
                        </Link>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => handleAddToCart(item, true)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-primary px-2.5 py-2 text-xs font-bold text-brand-on-primary transition-colors hover:bg-brand-primary-hover disabled:opacity-50 sm:w-auto sm:px-3.5"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>افزودن</span>
                          </button>

                          <div className="text-center leading-tight sm:text-left">
                            {item.originalPriceToman > item.finalPriceToman && (
                              <div className="text-[11px] text-brand-ink-muted line-through tabular-nums">
                                {formatToman(item.originalPriceToman)}
                              </div>
                            )}
                            <div className="text-sm font-extrabold text-brand-ink tabular-nums">
                              {formatToman(item.finalPriceToman)}{' '}
                              <span className="text-[10px] font-medium text-brand-ink-muted">
                                تومان
                              </span>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <StorefrontTrustFooter settings={siteSettings} />

      {/* Slide-Over Cart Drawer */}
      {cartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="سبد خرید فروشگاه"
          className="fixed inset-0 z-50 flex justify-end bg-[var(--brand-overlay)] backdrop-blur-[2px]"
        >
          <div
            className="flex-1"
            onClick={() => setCartOpen(false)}
            aria-hidden="true"
          />

          <aside className="flex h-dvh w-full max-w-md flex-col justify-between border-r border-brand-border bg-brand-surface shadow-2xl">
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="w-5 h-5 text-brand-primary" />
                <h2 className="text-base font-extrabold text-brand-ink">
                  سبد خرید ({totalCartUnits} کالا)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="بستن سبد خرید"
                className="p-2 rounded-xl hover:bg-brand-surface-subtle text-brand-ink-secondary cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Items */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
              {cartItems.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <PackageCheck className="w-10 h-10 mx-auto text-brand-ink-muted" />
                  <p className="text-sm font-bold text-brand-ink">
                    سبد خرید شما در حال حاضر خالی است.
                  </p>
                  <p className="text-xs text-brand-ink-muted">
                    ابزارآلات یا تجهیزات کمپینگ مورد نظر خود را به سبد اضافه کنید.
                  </p>
                </div>
              ) : (
                cartItems.map((c) => {
                  const imgSrc = PRODUCT_IMAGE_MAP[c.imageKey] || drillImg;
                  return (
                    <div
                      key={c.variantId}
                      className="p-3 rounded-2xl border border-brand-border bg-brand-surface flex gap-3"
                    >
                      <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-brand-surface-subtle shrink-0">
                        <Image
                          src={imgSrc}
                          alt={c.titleFa}
                          fill
                          referrerPolicy="no-referrer"
                          className="object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/products/${c.slug}`}
                            onClick={() => setCartOpen(false)}
                            className="text-xs font-bold text-brand-ink hover:text-brand-primary line-clamp-2"
                          >
                            {c.titleFa}
                          </Link>
                          <button
                            type="button"
                            onClick={() => removeCartItem(c.variantId)}
                            aria-label="حذف کالا"
                            className="p-1 text-brand-ink-muted hover:text-brand-danger cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="text-[11px] text-brand-ink-muted truncate">
                          {c.variantLabel}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-2 border border-brand-border rounded-lg px-2 py-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQuantity(c.variantId, 1)
                              }
                              aria-label="افزایش تعداد"
                              className="text-brand-ink hover:text-brand-primary cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold tabular-nums min-w-[18px] text-center">
                              {c.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQuantity(c.variantId, -1)
                              }
                              aria-label="کاهش تعداد"
                              className="text-brand-ink hover:text-brand-danger cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="text-xs sm:text-sm font-extrabold text-brand-ink tabular-nums">
                            {formatToman(c.unitPriceToman * c.quantity)}{' '}
                            <span className="text-[10px] font-medium text-brand-ink-muted">
                              تومان
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Drawer Footer */}
            {cartItems.length > 0 && (
              <div className="p-5 border-t border-brand-border bg-brand-surface-subtle space-y-3.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-brand-ink-secondary">
                    جمع کل قابل پرداخت:
                  </span>
                  <span className="text-base font-extrabold text-brand-ink tabular-nums">
                    {formatToman(totalCartToman)} تومان
                  </span>
                </div>

                <Link
                  href="/cart"
                  onClick={() => setCartOpen(false)}
                  className="w-full h-12 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <span>
                    مشاهده سبد خرید و ادامه سفارش
                  </span>
                  <ArrowLeft className="w-4 h-4" />
                </Link>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
