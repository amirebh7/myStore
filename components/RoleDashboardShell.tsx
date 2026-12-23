'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  FolderTree,
  Home,
  LayoutDashboard,
  Lock,
  Menu,
  Pencil,
  Search,
  Trash2,
  LogIn,
  LogOut,
  Package,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../src/lib/firebase.ts';
import { formatJalaliDate, formatToman } from '../lib/jalali.ts';
import {
  ADMIN_NAV_GROUPS,
  findAdminNavSection,
} from '../lib/admin/navigation.ts';
import {
  validateIranianMobile,
  validateIranianNationalCode,
  validateIranianPostalCode,
} from '../lib/validators/iranian-zod.ts';
import type {
  CategoryIconKey,
  HierarchicalCategory,
} from '../lib/catalog/storefront-data.ts';
import type { FoundationSnapshot } from './ChapterOneWorkspace.tsx';

const ChapterOneWorkspace = dynamic(() => import('./ChapterOneWorkspace.tsx'), {
  ssr: false,
  loading: () => (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10">
      <div className="rounded-2xl border border-brand-border bg-brand-surface p-6 text-center text-sm font-bold text-brand-ink-muted">
        در حال بارگذاری محیط مدیریت فروشگاه...
      </div>
    </div>
  ),
});
import type { ChapterTenLaunchSnapshot } from '../lib/launch/trust-and-backup.ts';
import type { ChapterElevenPricingSnapshot } from '../lib/pricing/currency-pricing-engine.ts';
import type { ChapterTwelveAccountingSnapshot } from '../lib/accounting/cost-and-pricing-engine.ts';
import type { ChapterThirteenMarketplaceSnapshot } from '../lib/marketplace/channel-sync-engine.ts';
import type { ChapterFourteenSnapshot } from '../lib/b2b/b2b-bundle-bnpl-engine.ts';
import type { ChapterFifteenSnapshot } from '../lib/crm/rfm-crm-engine.ts';
import type { ChapterSixteenSnapshot } from '../lib/pricing/competitor-repricing-engine.ts';
import type { ChapterSeventeenSnapshot } from '../lib/tax-shipping/moadian-postex-engine.ts';
import type { ChapterEighteenSnapshot } from '../lib/ecosystem/marketplace-affiliate-engine.ts';

interface DashboardUser {
  uid: string;
  email: string;
  phone: string | null;
  fullNameFa: string;
  roles: string[];
  isAdmin: boolean;
}

interface CartStoredItem {
  variantId: number;
  productId: number;
  slug: string;
  titleFa: string;
  variantLabel: string;
  sku: string;
  unitPriceToman: number;
  quantity: number;
}

interface RoleDashboardShellProps {
  initialSnapshot: FoundationSnapshot;
  initialCategories: HierarchicalCategory[];
  initialLaunchOps: ChapterTenLaunchSnapshot | null;
  initialPricing: ChapterElevenPricingSnapshot | null;
  initialAccounting: ChapterTwelveAccountingSnapshot | null;
  initialMarketplace: ChapterThirteenMarketplaceSnapshot | null;
  initialB2bBnpl: ChapterFourteenSnapshot | null;
  initialCrmMarketing: ChapterFifteenSnapshot | null;
  initialCompetitorRepricing: ChapterSixteenSnapshot | null;
  initialTaxShipping: ChapterSeventeenSnapshot | null;
  initialEcosystem: ChapterEighteenSnapshot | null;
}

async function readApiJsonSafely(res: Response): Promise<{
  ok?: boolean;
  error?: string;
  authenticated?: boolean;
  user?: DashboardUser | null;
  messageFa?: string;
  categories?: HierarchicalCategory[];
} | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as {
      ok?: boolean;
      error?: string;
      authenticated?: boolean;
      user?: DashboardUser | null;
      messageFa?: string;
      categories?: HierarchicalCategory[];
    };
  } catch {
    return null;
  }
}

export default function RoleDashboardShell({
  initialSnapshot,
  initialCategories,
  initialLaunchOps,
  initialPricing,
  initialAccounting,
  initialMarketplace,
  initialB2bBnpl,
  initialCrmMarketing,
  initialCompetitorRepricing,
  initialTaxShipping,
  initialEcosystem,
}: RoleDashboardShellProps) {
  const [loadingSession, setLoadingSession] = useState(true);
  const [user, setUser] = useState<DashboardUser | null>(null);

  // Admin Passcode Setup / Login State
  const [adminPasscodeInput, setAdminPasscodeInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Customer Portal Tabs & State
  const [customerTab, setCustomerTab] = useState<
    'overview' | 'orders' | 'wallet-rma' | 'profile'
  >('overview');
  const [cartItems, setCartItems] = useState<CartStoredItem[]>([]);
  const [customerOrders, setCustomerOrders] = useState(initialSnapshot.orders);

  // Customer Profile Verification Form
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileNationalCode, setProfileNationalCode] = useState('');
  const [profilePostalCode, setProfilePostalCode] = useState('');
  const [profileAddress, setProfileAddress] = useState('');
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Customer RMA Request Form
  const [rmaOrderNum, setRmaOrderNum] = useState('ORD-1404-1001');
  const [rmaReason, setRmaReason] = useState('');
  const [rmaSubmittedList, setRmaSubmittedList] = useState<
    Array<{ id: string; orderNumber: string; reason: string; status: string; date: string }>
  >([]);

  // Admin Portal Navigation & Category Manager State
  const [activeAdminSection, setActiveAdminSection] = useState<string>('overview');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showTechTools, setShowTechTools] = useState(false);
  const [categories, setCategories] =
    useState<HierarchicalCategory[]>(initialCategories);
  const [catNameFa, setCatNameFa] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDomain, setCatDomain] = useState<
    'CONSTRUCTION_TOOLS' | 'CAMPING_GEAR'
  >('CONSTRUCTION_TOOLS');
  const [catParentSlug, setCatParentSlug] = useState<string>('');
  const [catIconKey, setCatIconKey] = useState<CategoryIconKey>('drill');
  const [catSerialRequired, setCatSerialRequired] = useState(true);
  const [catSaving, setCatSaving] = useState(false);
  const [catEditingSlug, setCatEditingSlug] = useState<string | null>(null);
  const [catSearch, setCatSearch] = useState('');
  const [catFeedback, setCatFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadSession = async () => {
    try {
      const res = await fetch('/api/auth/session', { credentials: 'include' });
      const json = await readApiJsonSafely(res);
      if (json?.authenticated && json.user) {
        setUser(json.user);
        setProfileName(json.user.fullNameFa || '');
        setProfilePhone(json.user.phone || '');
        setLoadingSession(false);
        return;
      }
    } catch {
      // Ignore
    }
    setUser(null);
    setLoadingSession(false);
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch('/api/auth/session', { credentials: 'include' });
        const json = await readApiJsonSafely(res);
        if (!active) return;
        if (json?.authenticated && json.user) {
          setUser(json.user);
          setProfileName(json.user.fullNameFa || '');
          setProfilePhone(json.user.phone || '');
        } else {
          setUser(null);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoadingSession(false);
      }

      try {
        const saved = window.localStorage.getItem('fg_storefront_cart_v1');
        if (saved && active) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) setCartItems(parsed);
        }
      } catch {
        // Ignore
      }
    };
    void init();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const token = await fbUser.getIdToken();
          const res = await fetch('/api/auth/session', {
            headers: { Authorization: `Bearer ${token}` },
          });
          const json = await readApiJsonSafely(res);
          if (json?.authenticated && json.user) {
            setUser(json.user);
            setProfileName(json.user.fullNameFa || '');
            setProfilePhone(json.user.phone || '');
          }
        } catch {
          // Ignore
        }
      }
    });
    return () => unsub();
  }, []);

  const handleAdminPasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthFeedback(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'CLAIM_OR_VERIFY_ADMIN',
          passcode: adminPasscodeInput,
        }),
      });
      const json = await readApiJsonSafely(res);
      if (!json) {
        throw new Error(
          `سرور به‌جای پاسخ JSON صفحه HTML برگرداند (کد HTTP ${res.status}). لطفاً لاگ سرویس و متغیرهای محیطی سرور را بررسی کنید.`
        );
      }
      if (!res.ok || !json.ok || !json.user) {
        throw new Error(json.error || 'خطا در تایید دسترسی مدیریت.');
      }
      setUser(json.user);
      setAdminPasscodeInput('');
      setAuthFeedback({
        type: 'success',
        text: json.messageFa || 'دسترسی پنل مدیریت فعال شد.',
      });
    } catch (err) {
      setAuthFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در ورود مدیریت.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthFeedback(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const token = await cred.user.getIdToken();
      const syncRes = await fetch('/api/auth/sync', {
        method: 'POST',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Requested-With': 'BFF-Client',
        },
      });
      const syncJson = await readApiJsonSafely(syncRes);
      if (!syncJson) {
        throw new Error(
          `پاسخ سرور در همگام‌سازی گوگل نامعتبر بود (کد HTTP ${syncRes.status}).`
        );
      }
      if (!syncRes.ok || !syncJson.ok) {
        throw new Error(syncJson.error || 'خطا در همگام‌سازی حساب.');
      }
      await loadSession();
    } catch (err) {
      setAuthFeedback({
        type: 'error',
        text:
          err instanceof Error && err.message
            ? err.message
            : 'فرآیند ورود با گوگل لغو شد یا با خطا مواجه گردید.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/session', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BFF-Client',
      },
      body: JSON.stringify({ action: 'LOGOUT' }),
    }).catch(() => null);
    await signOut(auth).catch(() => null);
    setUser(null);
  };

  const handlePlaceCustomerOrder = () => {
    if (cartItems.length === 0) return;
    const total = cartItems.reduce(
      (sum, i) => sum + i.unitPriceToman * i.quantity,
      0
    );
    const newOrder = {
      id: Date.now(),
      orderNumber: `ORD-1404-${Math.floor(1000 + Math.random() * 8999)}`,
      userId: null,
      vendorId: 1,
      warehouseId: 1,
      affiliateCode: null,
      salesChannel: 'WEBSITE',
      status: 'PAID_PROCESSING',
      shippingCarrier: 'TIPAX',
      trackingCode: `TPX-${Math.floor(100000000 + Math.random() * 899999999)}`,
      totalAmountToman: total,
      reservedUntil: null,
      recipientNameFa: user?.fullNameFa || 'مشتری تاییدشده',
      recipientPhone: user?.phone || '',
      createdAt: new Date().toISOString(),
    };
    setCustomerOrders((prev) => [newOrder, ...prev]);
    setCartItems([]);
    try {
      window.localStorage.removeItem('fg_storefront_cart_v1');
    } catch {
      // Ignore
    }
    setCustomerTab('orders');
  };

  const handleSaveCustomerProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);

    const mobileCheck = validateIranianMobile(profilePhone);
    if (!mobileCheck.valid) {
      setProfileFeedback({ type: 'error', text: mobileCheck.reasonFa });
      return;
    }
    const nationalCheck = validateIranianNationalCode(profileNationalCode);
    if (!nationalCheck.valid) {
      setProfileFeedback({ type: 'error', text: nationalCheck.reasonFa });
      return;
    }
    const postalCheck = validateIranianPostalCode(profilePostalCode);
    if (!postalCheck.valid) {
      setProfileFeedback({ type: 'error', text: postalCheck.reasonFa });
      return;
    }

    setProfileFeedback({
      type: 'success',
      text: `اطلاعات هویتی و پستی شما (${mobileCheck.operatorFa}) با موفقیت تایید و ذخیره شد.`,
    });
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatFeedback(null);
    setCatSaving(true);

    try {
      const res = await fetch('/api/bff/categories', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: catEditingSlug ? 'UPDATE_CATEGORY' : 'CREATE_CATEGORY',
          nameFa: catNameFa,
          slug: catSlug,
          domainType: catDomain,
          parentSlug: catParentSlug || null,
          iconKey: catIconKey,
          requiresSerialTracking: catSerialRequired,
        }),
      });
      const json = await readApiJsonSafely(res);
      if (!json) {
        throw new Error(`پاسخ سرور نامعتبر بود (کد HTTP ${res.status}).`);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ایجاد دسته‌بندی جدید.');
      }
      if (Array.isArray(json.categories)) {
        setCategories(json.categories);
      }
      setCatNameFa('');
      setCatSlug('');
      setCatParentSlug('');
      setCatEditingSlug(null);
      setCatFeedback({ type: 'success', text: json.messageFa || 'دسته‌بندی ذخیره شد.' });
    } catch (err) {
      setCatFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در ثبت دسته‌بندی.',
      });
    } finally {
      setCatSaving(false);
    }
  };

  const beginEditCategory = (category: HierarchicalCategory) => {
    setCatEditingSlug(category.slug);
    setCatNameFa(category.nameFa);
    setCatSlug(category.slug);
    setCatDomain(category.domainType);
    setCatParentSlug(category.parentSlug || '');
    setCatIconKey(category.iconKey);
    setCatSerialRequired(category.requiresSerialTracking);
    setCatFeedback(null);
    document.getElementById('category-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDeleteCategory = async (category: HierarchicalCategory) => {
    if (!window.confirm(`دستهٔ «${category.nameFa}» حذف شود؟ این عمل برگشت‌پذیر نیست.`)) return;
    setCatSaving(true);
    setCatFeedback(null);
    try {
      const res = await fetch('/api/bff/categories', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({ action: 'DELETE_CATEGORY', slug: category.slug }),
      });
      const json = await readApiJsonSafely(res);
      if (!json) {
        throw new Error(`پاسخ سرور نامعتبر بود (کد HTTP ${res.status}).`);
      }
      if (!res.ok || !json.ok) throw new Error(json.error || 'حذف دسته انجام نشد.');
      if (Array.isArray(json.categories)) setCategories(json.categories);
      setCatFeedback({ type: 'success', text: json.messageFa || 'دسته‌بندی حذف شد.' });
    } catch (err) {
      setCatFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در حذف دسته‌بندی.',
      });
    } finally {
      setCatSaving(false);
    }
  };

  const parentCategories = useMemo(
    () => categories.filter((c) => !c.parentSlug),
    [categories]
  );

  const subcategoriesByParent = useMemo(() => {
    const map = new Map<string, HierarchicalCategory[]>();
    for (const c of categories) {
      if (c.parentSlug) {
        const arr = map.get(c.parentSlug) || [];
        arr.push(c);
        map.set(c.parentSlug, arr);
      }
    }
    return map;
  }, [categories]);

  const filteredParentCategories = useMemo(() => {
    const query = catSearch.trim().toLocaleLowerCase('fa');
    if (!query) return parentCategories;
    return parentCategories.filter((parent) => {
      const children = subcategoriesByParent.get(parent.slug) || [];
      return (
        parent.nameFa.toLocaleLowerCase('fa').includes(query) ||
        parent.slug.toLowerCase().includes(query) ||
        children.some(
          (child) =>
            child.nameFa.toLocaleLowerCase('fa').includes(query) ||
            child.slug.toLowerCase().includes(query)
        )
      );
    });
  }, [catSearch, parentCategories, subcategoriesByParent]);

  const getVisibleChildren = (parentSlug: string) => {
    const children = subcategoriesByParent.get(parentSlug) || [];
    const query = catSearch.trim().toLocaleLowerCase('fa');
    return query
      ? children.filter(
          (child) =>
            child.nameFa.toLocaleLowerCase('fa').includes(query) ||
            child.slug.toLowerCase().includes(query)
        )
      : children;
  };

  const cartTotalToman = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + item.unitPriceToman * item.quantity,
        0
      ),
    [cartItems]
  );

  if (loadingSession) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-brand-canvas flex items-center justify-center p-6"
      >
        <div className="bg-brand-surface border border-brand-border rounded-2xl px-8 py-6 flex items-center gap-3 text-sm font-bold text-brand-ink">
          <RefreshCw className="w-5 h-5 animate-spin text-brand-primary" />
          <span>در حال بررسی سطح دسترسی و نشست کاربری...</span>
        </div>
      </div>
    );
  }

  /* 1. UNAUTHENTICATED GATE */
  if (!user) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-brand-canvas text-brand-ink flex flex-col"
      >
        <header className="bg-brand-surface border-b border-brand-border">
          <div className="max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <Link
              href="/"
              className="text-lg font-extrabold text-brand-ink whitespace-nowrap"
            >
              فولاد و قله
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-brand-border bg-brand-surface-subtle hover:bg-brand-surface-hover text-xs sm:text-sm font-medium"
            >
              <Home className="w-4 h-4" />
              <span>بازگشت به فروشگاه</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="max-w-3xl w-full grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Customer Auth Card */}
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 space-y-5">
              <div className="w-11 h-11 rounded-2xl bg-brand-primary-soft text-brand-primary flex items-center justify-center">
                <User className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-extrabold text-brand-ink">
                  ورود به پنل کاربری
                </h1>
                <p className="text-xs sm:text-sm text-brand-ink-muted leading-relaxed">
                  برای مشاهده سفارش‌ها، رهگیری مرسوله، کیف پول و درخواست مرجوعی وارد حساب خود شوید.
                </p>
              </div>
              <div className="space-y-3 pt-2">
                <Link
                  href="/login"
                  className="w-full h-11 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>ورود یا ثبت‌نام مشتری</span>
                </Link>
              </div>
            </div>

            {/* Admin Access Setup / Login Card */}
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 space-y-5">
              <div className="w-11 h-11 rounded-2xl bg-brand-surface-subtle text-brand-ink flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-brand-primary" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-extrabold text-brand-ink">
                  ورود مدیران و اپراتورها
                </h2>
                <p className="text-xs sm:text-sm text-brand-ink-muted leading-relaxed">
                  برای دسترسی به مدیریت دسته‌بندی‌ها، انبارها و پنل ادمین با رمز مدیریت تنظیم‌شده در سرور یا حساب گوگل وارد شوید.
                </p>
              </div>

              {authFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    authFeedback.type === 'success'
                      ? 'bg-brand-success-soft text-brand-success border-brand-success-border'
                      : 'bg-brand-danger-soft text-brand-danger border-brand-danger-border'
                  }`}
                >
                  {authFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{authFeedback.text}</span>
                </div>
              )}

              <form onSubmit={handleAdminPasscodeSubmit} className="space-y-3">
                <div className="relative flex items-center h-11 rounded-xl border border-brand-border bg-brand-surface focus-within:border-brand-primary">
                  <Lock className="w-4 h-4 text-brand-ink-muted mr-3 shrink-0" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={adminPasscodeInput}
                    onChange={(e) => setAdminPasscodeInput(e.target.value)}
                    placeholder="رمز عبور پنل مدیریت"
                    className="w-full h-full px-3 bg-transparent text-xs sm:text-sm focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full h-11 rounded-xl bg-brand-ink hover:opacity-90 text-brand-on-primary font-bold text-sm transition-opacity cursor-pointer disabled:opacity-60"
                >
                  {authBusy ? 'در حال بررسی...' : 'ورود به پنل مدیریت'}
                </button>
              </form>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={authBusy}
                className="w-full h-10 rounded-xl border border-brand-border hover:bg-brand-surface-subtle text-xs font-semibold text-brand-ink-secondary transition-colors cursor-pointer"
              >
                ورود مدیر با حساب گوگل
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const selectAdminSection = (sectionId: string) => {
    setActiveAdminSection(sectionId);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      const nextHash = `#${sectionId}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawHash = window.location.hash.replace(/^#/, '').trim();
    if (rawHash && findAdminNavSection(rawHash)) {
      setActiveAdminSection(rawHash);
    }
  }, []);

  const filteredNavGroups = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return ADMIN_NAV_GROUPS.map((group) => {
      const matchedItems = q
        ? group.items.filter(
            (item) =>
              item.title.toLowerCase().includes(q) ||
              item.description.toLowerCase().includes(q) ||
              item.keywords.toLowerCase().includes(q)
          )
        : group.items;
      return { ...group, items: matchedItems };
    }).filter((group) => group.items.length > 0);
  }, [sidebarSearch]);

  const activeNavMeta = useMemo(
    () => findAdminNavSection(activeAdminSection),
    [activeAdminSection]
  );

  /* 2. ADMIN / STAFF DASHBOARD VIEW */
  if (user.isAdmin) {
    const renderSidebarNav = () => (
      <div className="flex h-full flex-col">
        <div className="p-3 border-b border-brand-border space-y-2">
          <label className="relative block">
            <Search
              className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="جست‌وجوی سریع بخش‌ها..."
              aria-label="جست‌وجوی بخش‌های مدیریت"
              className="h-10 w-full rounded-xl border border-brand-border bg-brand-surface-subtle pr-9 pl-3 text-xs text-brand-ink placeholder:text-brand-ink-muted focus:border-brand-primary focus:bg-brand-surface focus:outline-none"
            />
          </label>
        </div>

        <nav
          aria-label="منوی مدیریت فروشگاه"
          className="flex-1 overflow-y-auto p-3 space-y-4"
        >
          {filteredNavGroups.length === 0 ? (
            <p className="py-6 text-center text-xs text-brand-ink-muted">
              بخشی با عبارت «{sidebarSearch}» پیدا نشد.
            </p>
          ) : (
            filteredNavGroups.map((group) => {
              if (group.isTechnical && !sidebarSearch.trim()) {
                return (
                  <div
                    key={group.id}
                    className="pt-2 border-t border-brand-border"
                  >
                    <button
                      type="button"
                      onClick={() => setShowTechTools((prev) => !prev)}
                      className="flex w-full items-center justify-between px-2.5 py-1.5 text-[11px] font-bold text-brand-ink-muted hover:text-brand-ink cursor-pointer"
                    >
                      <span>{group.title}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          showTechTools ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {showTechTools && (
                      <div className="mt-1 space-y-1">
                        {group.items.map((item) => {
                          const isActive = activeAdminSection === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => selectAdminSection(item.id)}
                              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-right text-xs font-semibold transition-colors cursor-pointer ${
                                isActive
                                  ? 'bg-brand-primary text-brand-on-primary shadow-sm'
                                  : 'text-brand-ink-secondary hover:bg-brand-surface-subtle hover:text-brand-ink'
                              }`}
                            >
                              <span className="truncate">{item.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div key={group.id} className="space-y-1">
                  <div className="px-2.5 pb-1 text-[11px] font-extrabold text-brand-ink-muted">
                    {group.title}
                  </div>
                  {group.items.map((item) => {
                    const isActive = activeAdminSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectAdminSection(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-right text-xs font-bold transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-brand-primary text-brand-on-primary shadow-sm'
                            : 'text-brand-ink hover:bg-brand-surface-subtle'
                        }`}
                      >
                        <span className="truncate">{item.title}</span>
                        {isActive && (
                          <ChevronLeft
                            className="h-3.5 w-3.5 shrink-0 opacity-85"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </nav>
      </div>
    );

    return (
      <div dir="rtl" className="min-h-screen bg-brand-canvas text-brand-ink flex flex-col">
        {/* Single Unified Sticky Admin Topbar */}
        <header className="sticky top-0 z-40 bg-brand-surface border-b border-brand-border print:hidden">
          <div className="w-full px-3 sm:px-5 lg:px-6 h-16 flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="باز کردن منوی بخش‌های مدیریت"
                className="lg:hidden inline-flex h-10 items-center gap-1.5 rounded-xl border border-brand-border bg-brand-surface-subtle px-2.5 text-xs font-bold text-brand-ink hover:bg-brand-surface-hover cursor-pointer shrink-0"
              >
                <Menu className="h-4 w-4" />
                <span>منو</span>
              </button>

              <button
                type="button"
                onClick={() => selectAdminSection('overview')}
                className="inline-flex items-center gap-2 text-base sm:text-lg font-extrabold text-brand-ink whitespace-nowrap cursor-pointer"
              >
                <LayoutDashboard className="hidden sm:block h-5 w-5 text-brand-primary shrink-0" />
                <span>فولاد و قله</span>
              </button>

              <span className="hidden sm:inline text-brand-border-strong" aria-hidden="true">
                /
              </span>
              <span className="min-w-0 truncate rounded-lg bg-brand-primary-soft px-2.5 py-1 text-xs font-bold text-brand-primary">
                {activeNavMeta?.item.title || 'نمای کلی مدیریت'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-brand-surface-subtle px-3 py-1.5 text-xs font-semibold text-brand-ink-secondary max-w-[14rem] truncate"
                title={user.email}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-brand-primary shrink-0" />
                <span className="truncate">{user.fullNameFa}</span>
              </span>
              <Link
                href="/"
                className="inline-flex h-9 items-center gap-1.5 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-semibold hover:bg-brand-surface-subtle whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ویترین سایت</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex h-9 items-center gap-1.5 px-3 rounded-xl border border-brand-border text-xs font-semibold text-brand-danger hover:bg-brand-danger-soft cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">خروج</span>
              </button>
            </div>
          </div>
        </header>

        {/* Mobile RTL Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex print:hidden" role="dialog" aria-modal="true" aria-label="منوی مدیریت">
            <div className="relative w-80 max-w-[88vw] h-full bg-brand-surface border-l border-brand-border shadow-2xl flex flex-col">
              <div className="h-16 px-4 border-b border-brand-border flex items-center justify-between">
                <span className="text-sm font-extrabold text-brand-ink">بخش‌های پنل مدیریت</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="بستن منو"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-brand-ink-muted hover:bg-brand-surface-subtle cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-hidden">{renderSidebarNav()}</div>
            </div>
            <button
              type="button"
              aria-label="بستن منو"
              onClick={() => setMobileMenuOpen(false)}
              className="flex-1 bg-slate-900/45"
            />
          </div>
        )}

        <div className="flex-1 flex min-w-0">
          {/* Desktop Persistent Sidebar */}
          <aside className="hidden lg:block lg:w-72 shrink-0 border-l border-brand-border bg-brand-surface sticky top-16 h-[calc(100vh-4rem)] print:hidden">
            {renderSidebarNav()}
          </aside>

          {/* Main Active Admin Section */}
          <div className="flex-1 min-w-0 flex flex-col">
        {activeAdminSection === 'categories' ? (
          <main className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            <div className="flex flex-col gap-3 rounded-2xl border border-brand-border bg-brand-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-primary">
                  <FolderTree className="h-4 w-4" />
                  <span>فروشگاه و کاتالوگ / دسته‌بندی‌ها</span>
                </div>
                <h1 className="mt-1 text-xl font-extrabold text-brand-ink">مدیریت دسته‌بندی‌ها</h1>
                <p className="mt-1.5 max-w-2xl text-xs sm:text-sm leading-6 text-brand-ink-muted">دسته‌های اصلی و زیرشاخه‌ها را جست‌وجو، ایجاد یا ویرایش کنید.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="rounded-full bg-brand-primary-soft px-3 py-1.5 text-xs font-bold text-brand-primary tabular-nums">{parentCategories.length} دستهٔ اصلی · {categories.length - parentCategories.length} زیرشاخه</span>
                <button
                  type="button"
                  onClick={() => selectAdminSection('overview')}
                  className="inline-flex items-center gap-1 rounded-xl border border-brand-border bg-brand-surface-subtle px-3 py-1.5 text-xs font-bold text-brand-ink hover:bg-brand-surface-hover cursor-pointer"
                >
                  <span>بازگشت به پیشخوان</span>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Create Category / Subcategory Form */}
              <section id="category-editor" className="scroll-mt-28 lg:col-span-5 bg-brand-surface border border-brand-border rounded-2xl p-4 sm:p-6 space-y-5">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-brand-primary">مدیریت کاتالوگ</p>
                  <h2 className="text-lg font-extrabold text-brand-ink">
                    {catEditingSlug ? 'ویرایش دسته‌بندی' : 'افزودن دسته‌بندی'}
                  </h2>
                  <p className="text-xs text-brand-ink-muted leading-6">
                    دسته‌های اصلی و زیرشاخه‌ها را از همین‌جا بسازید یا ویرایش کنید. تغییرات پس از ذخیره در ساختار دسته‌بندی فروشگاه اعمال می‌شوند.
                  </p>
                </div>

                {catFeedback && (
                  <div
                    role={catFeedback.type === 'error' ? 'alert' : 'status'}
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                      catFeedback.type === 'success'
                        ? 'bg-brand-success-soft text-brand-success border-brand-success-border'
                        : 'bg-brand-danger-soft text-brand-danger border-brand-danger-border'
                    }`}
                  >
                    {catFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{catFeedback.text}</span>
                  </div>
                )}

                <form onSubmit={handleCreateCategory} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-brand-ink">
                      عنوان فارسی دسته یا زیرشاخه
                    </label>
                    <input
                      type="text"
                      required
                      value={catNameFa}
                      onChange={(e) => setCatNameFa(e.target.value)}
                      placeholder="مثلاً: کارواش صنعتی فشار قوی"
                      className="w-full h-11 px-3.5 rounded-xl border border-brand-border bg-brand-surface text-sm focus:outline-none focus:border-brand-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-brand-ink">
                      شناسه یکتای لاتین (Slug)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      readOnly={Boolean(catEditingSlug)}
                      value={catSlug}
                      onChange={(e) =>
                        setCatSlug(
                          e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')
                        )
                      }
                      placeholder="pressure-washers"
                      className="w-full h-11 px-3.5 rounded-xl border border-brand-border bg-brand-surface text-sm font-mono focus:outline-none focus:border-brand-primary read-only:bg-brand-surface-subtle read-only:text-brand-ink-muted"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-brand-ink">
                        سطح دسته‌بندی (شاخه والد)
                      </label>
                      <select
                        value={catParentSlug}
                        onChange={(e) => setCatParentSlug(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-medium focus:outline-none focus:border-brand-primary"
                      >
                        <option value="">دسته اصلی (سطح اول)</option>
                        {parentCategories.map((p) => (
                          <option key={p.slug} value={p.slug}>
                            زیرشاخه برای: {p.nameFa}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-brand-ink">
                        حوزه تخصصی
                      </label>
                      <select
                        value={catDomain}
                        onChange={(e) =>
                          setCatDomain(
                            e.target.value as
                              | 'CONSTRUCTION_TOOLS'
                              | 'CAMPING_GEAR'
                          )
                        }
                        className="w-full h-11 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-medium focus:outline-none focus:border-brand-primary"
                      >
                        <option value="CONSTRUCTION_TOOLS">
                          ابزارآلات ساختمانی
                        </option>
                        <option value="CAMPING_GEAR">
                          تجهیزات کمپینگ و صعود
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-brand-ink">
                        آیکون نمایشی
                      </label>
                      <select
                        value={catIconKey}
                        onChange={(e) =>
                          setCatIconKey(e.target.value as CategoryIconKey)
                        }
                        className="w-full h-11 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-medium focus:outline-none focus:border-brand-primary"
                      >
                        <option value="drill">ابزار برقی و دریل</option>
                        <option value="laser">اندازه‌گیری و لیزر</option>
                        <option value="wrench">ابزار دستی و فنی</option>
                        <option value="generator">موتور برق و ژنراتور</option>
                        <option value="tent">چادر و کمپینگ</option>
                        <option value="stove">اجاق و ظروف</option>
                        <option value="backpack">کوله‌پشتی و صعود</option>
                        <option value="lamp">روشنایی و فانوس</option>
                      </select>
                    </div>

                    <label className="inline-flex items-center gap-2 pt-5 text-xs font-medium text-brand-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={catSerialRequired}
                        onChange={(e) => setCatSerialRequired(e.target.checked)}
                        className="w-4 h-4 accent-[var(--brand-primary)]"
                      />
                      <span>الزام رهگیری شماره سریال</span>
                    </label>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="submit"
                      disabled={catSaving}
                      className="w-full h-11 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {catEditingSlug ? <Pencil className="w-4 h-4" /> : <PlusCircle className="w-4 h-4" />}
                      <span>
                        {catSaving
                          ? 'در حال ذخیره...'
                          : catEditingSlug
                            ? 'ذخیرهٔ تغییرات'
                            : catParentSlug
                              ? 'ایجاد زیرشاخه'
                              : 'ایجاد دستهٔ اصلی'}
                      </span>
                    </button>
                    {catEditingSlug && (
                      <button
                        type="button"
                        onClick={() => {
                          setCatEditingSlug(null);
                          setCatNameFa('');
                          setCatSlug('');
                          setCatParentSlug('');
                          setCatFeedback(null);
                        }}
                        className="h-11 px-5 rounded-xl border border-brand-border text-sm font-semibold hover:bg-brand-surface-subtle"
                      >
                        انصراف
                      </button>
                    )}
                  </div>
                </form>
              </section>

              {/* Category hierarchy with per-node management controls */}
              <section className="lg:col-span-7 bg-brand-surface border border-brand-border rounded-2xl p-4 sm:p-6 space-y-4">
                <div className="space-y-3 border-b border-brand-border pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-brand-ink">ساختار دسته‌بندی‌ها</h2>
                      <p className="mt-1 text-xs text-brand-ink-muted">برای ویرایش هر شاخه، دکمهٔ ویرایش همان ردیف را بزنید.</p>
                    </div>
                    <span className="rounded-full bg-brand-primary-soft px-3 py-1 text-xs font-bold text-brand-primary tabular-nums">
                      {parentCategories.length} اصلی · {categories.length - parentCategories.length} زیرشاخه
                    </span>
                  </div>
                  <label className="relative block">
                    <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink-muted" aria-hidden="true" />
                    <input
                      type="search"
                      value={catSearch}
                      onChange={(e) => setCatSearch(e.target.value)}
                      placeholder="جست‌وجوی نام یا شناسهٔ دسته..."
                      aria-label="جست‌وجو در دسته‌بندی‌ها"
                      className="h-11 w-full rounded-xl border border-brand-border bg-brand-surface pr-10 pl-3 text-sm focus:outline-none focus:border-brand-primary"
                    />
                  </label>
                </div>

                <div className="space-y-3">
                  {filteredParentCategories.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-brand-border p-8 text-center text-sm text-brand-ink-muted">
                      نتیجه‌ای برای «{catSearch}» پیدا نشد.
                    </div>
                  ) : filteredParentCategories.map((parent) => {
                    const children = getVisibleChildren(parent.slug);
                    return (
                      <article
                        key={parent.slug}
                        className="rounded-xl border border-brand-border bg-brand-surface-subtle p-3 sm:p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-extrabold text-brand-ink">{parent.nameFa}</span>
                              <span className="rounded-md bg-brand-surface px-2 py-0.5 text-[11px] font-mono text-brand-ink-muted" dir="ltr">{parent.slug}</span>
                            </div>
                            <span className="text-xs text-brand-ink-secondary">
                              {parent.domainType === 'CAMPING_GEAR' ? 'تجهیزات کمپینگ و صعود' : 'ابزارآلات ساختمانی'}
                              {' · '}{parent.requiresSerialTracking ? 'رهگیری سریال فعال' : 'بدون الزام سریال'}
                            </span>
                          </div>
                          <div className="flex shrink-0 gap-2">
                            <button type="button" onClick={() => beginEditCategory(parent)} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-brand-border bg-brand-surface px-3 text-xs font-bold hover:border-brand-primary hover:text-brand-primary" aria-label={`ویرایش ${parent.nameFa}`}>
                              <Pencil className="h-3.5 w-3.5" /> ویرایش
                            </button>
                            <button type="button" disabled={catSaving} onClick={() => void handleDeleteCategory(parent)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-brand-danger-border bg-brand-surface text-brand-danger hover:bg-brand-danger-soft disabled:opacity-50" aria-label={`حذف ${parent.nameFa}`} title="حذف دسته">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {children.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-brand-border pt-3">
                            {children.map((child) => (
                              <div key={child.slug} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-brand-border bg-brand-surface px-3 py-2">
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-brand-ink">{child.nameFa}</p>
                                  <p className="truncate font-mono text-[10px] text-brand-ink-muted" dir="ltr">{child.slug}</p>
                                </div>
                                <div className="flex shrink-0 gap-1">
                                  <button type="button" onClick={() => beginEditCategory(child)} className="h-8 w-8 rounded-lg text-brand-ink-secondary hover:bg-brand-primary-soft hover:text-brand-primary" aria-label={`ویرایش ${child.nameFa}`} title="ویرایش"><Pencil className="mx-auto h-3.5 w-3.5" /></button>
                                  <button type="button" disabled={catSaving} onClick={() => void handleDeleteCategory(child)} className="h-8 w-8 rounded-lg text-brand-danger hover:bg-brand-danger-soft disabled:opacity-50" aria-label={`حذف ${child.nameFa}`} title="حذف"><Trash2 className="mx-auto h-3.5 w-3.5" /></button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="border-t border-brand-border pt-3 text-xs text-brand-ink-muted">
                            {catSearch ? 'زیرشاخه‌ای با این عبارت پیدا نشد.' : 'هنوز زیرشاخه‌ای ثبت نشده است.'}
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>
          </main>
        ) : (
          <ChapterOneWorkspace
            initialSnapshot={initialSnapshot}
            initialLaunchOps={initialLaunchOps}
            initialPricing={initialPricing}
            initialAccounting={initialAccounting}
            initialMarketplace={initialMarketplace}
            initialB2bBnpl={initialB2bBnpl}
            initialCrmMarketing={initialCrmMarketing}
            initialCompetitorRepricing={initialCompetitorRepricing}
            initialTaxShipping={initialTaxShipping}
            initialEcosystem={initialEcosystem}
            activeSection={activeAdminSection}
            onSelectSection={selectAdminSection}
            embeddedInAdminShell={true}
          />
        )}
          </div>
        </div>
      </div>
    );
  }

  /* 3. CUSTOMER PORTAL VIEW (Strictly Customer-Only Sections) */
  return (
    <div dir="rtl" className="min-h-screen bg-brand-canvas text-brand-ink flex flex-col">
      <header className="sticky top-0 z-30 bg-brand-surface border-b border-brand-border">
        <div className="max-w-[1280px] mx-auto w-full px-3 sm:px-6 lg:px-8 min-h-16 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2 sm:gap-3">
            <Link
              href="/"
              className="text-lg font-extrabold text-brand-ink whitespace-nowrap"
            >
              فولاد و قله
            </Link>
            <span className="text-brand-border-strong" aria-hidden="true">
              |
            </span>
            <span className="text-xs sm:text-sm font-semibold text-brand-primary whitespace-nowrap">
              حساب کاربری مشتری
            </span>
          </div>

          <div className="flex w-full sm:w-auto items-center gap-2">
            <Link
              href="/"
              className="inline-flex flex-1 sm:flex-none justify-center items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl border border-brand-border bg-brand-surface-subtle hover:bg-brand-surface-hover text-xs font-medium whitespace-nowrap"
            >
              <Home className="w-4 h-4" />
              <span>بازگشت به فروشگاه</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-border text-xs font-medium text-brand-danger hover:bg-brand-danger-soft cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Customer Sidebar */}
        <aside className="lg:col-span-3 bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-4">
          <div className="pb-4 border-b border-brand-border space-y-1">
            <div className="text-sm font-extrabold text-brand-ink">
              {user.fullNameFa}
            </div>
            <div className="text-xs text-brand-ink-muted font-mono" dir="ltr">
              {user.phone || user.email}
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="منوی حساب کاربری">
            {[
              { id: 'overview', label: 'خلاصه حساب و سبد خرید', icon: ShoppingBag },
              { id: 'orders', label: 'سفارش‌ها و رهگیری مرسوله', icon: Package },
              { id: 'wallet-rma', label: 'کیف پول و مرجوعی کالا', icon: Wallet },
              { id: 'profile', label: 'اطلاعات هویتی و آدرس', icon: User },
            ].map((item) => {
              const Icon = item.icon;
              const active = customerTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setCustomerTab(
                      item.id as 'overview' | 'orders' | 'wallet-rma' | 'profile'
                    )
                  }
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-brand-primary text-brand-on-primary'
                      : 'text-brand-ink-secondary hover:bg-brand-surface-subtle hover:text-brand-ink'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Customer Content Panel */}
        <section className="lg:col-span-9 space-y-6">
          {customerTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-brand-surface border border-brand-border rounded-2xl p-5 space-y-1">
                  <div className="text-xs text-brand-ink-muted">سفارش‌های ثبت‌شده</div>
                  <div className="text-2xl font-extrabold text-brand-ink tabular-nums">
                    {customerOrders.length}
                  </div>
                </div>
                <div className="bg-brand-surface border border-brand-border rounded-2xl p-5 space-y-1">
                  <div className="text-xs text-brand-ink-muted">موجودی کیف پول</div>
                  <div className="text-2xl font-extrabold text-brand-ink tabular-nums">
                    ۰ <span className="text-xs font-normal">تومان</span>
                  </div>
                </div>
                <div className="bg-brand-surface border border-brand-border rounded-2xl p-5 space-y-1">
                  <div className="text-xs text-brand-ink-muted">کالاهای سبد فعلی</div>
                  <div className="text-2xl font-extrabold text-brand-primary tabular-nums">
                    {cartItems.reduce((s, i) => s + i.quantity, 0)}
                  </div>
                </div>
              </div>

              <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-brand-ink">
                    سبد خرید آماده ثبت سفارش
                  </h2>
                  <Link
                    href="/"
                    className="text-xs font-bold text-brand-primary hover:underline"
                  >
                    افزودن کالای بیشتر از فروشگاه
                  </Link>
                </div>

                {cartItems.length === 0 ? (
                  <p className="text-xs sm:text-sm text-brand-ink-muted py-4">
                    در حال حاضر کالایی در سبد خرید شما نیست.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {cartItems.map((c) => (
                      <div
                        key={c.variantId}
                        className="p-3.5 rounded-xl border border-brand-border flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs sm:text-sm font-bold text-brand-ink">
                            {c.titleFa}
                          </div>
                          <div className="text-xs text-brand-ink-muted">
                            {c.variantLabel} · تعداد: {c.quantity}
                          </div>
                        </div>
                        <div className="text-sm font-extrabold text-brand-ink tabular-nums">
                          {formatToman(c.unitPriceToman * c.quantity)} تومان
                        </div>
                      </div>
                    ))}

                    <div className="pt-3 border-t border-brand-border flex items-center justify-between">
                      <span className="text-sm font-bold text-brand-ink tabular-nums">
                        مبلغ قابل پرداخت: {formatToman(cartTotalToman)} تومان
                      </span>
                      <button
                        type="button"
                        onClick={handlePlaceCustomerOrder}
                        className="px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                      >
                        ثبت نهایی سفارش
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {customerTab === 'orders' && (
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-extrabold text-brand-ink">
                تاریخچه سفارش‌ها و کد رهگیری مرسوله
              </h2>
              {customerOrders.length === 0 ? (
                <p className="text-sm text-brand-ink-muted py-6">
                  هنوز سفارشی ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-3">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-4 rounded-xl border border-brand-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-extrabold text-brand-ink font-mono tabular-nums">
                          {ord.orderNumber}
                        </div>
                        <div className="text-xs text-brand-ink-muted">
                          تاریخ: {formatJalaliDate(new Date(ord.createdAt))} · روش ارسال: {ord.shippingCarrier}
                          {ord.trackingCode ? ` · کد رهگیری: ${ord.trackingCode}` : ''}
                        </div>
                      </div>
                      <div className="text-left space-y-1">
                        <div className="text-sm font-extrabold text-brand-primary tabular-nums">
                          {formatToman(ord.totalAmountToman)} تومان
                        </div>
                        <div className="text-xs font-semibold text-brand-success">
                          {ord.status === 'PAID_PROCESSING'
                            ? 'تاییدشده — در حال آماده‌سازی'
                            : 'در انتظار پردازش'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {customerTab === 'wallet-rma' && (
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-5">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-brand-primary" />
                <h2 className="text-base font-extrabold text-brand-ink">
                  درخواست مرجوعی کالا (ضمانت ۷ روزه) و کیف پول
                </h2>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!rmaReason.trim()) return;
                  setRmaSubmittedList((prev) => [
                    {
                      id: `RMA-${Math.floor(1000 + Math.random() * 9000)}`,
                      orderNumber: rmaOrderNum,
                      reason: rmaReason.trim(),
                      status: 'در حال بررسی کارشناس پشتیبانی',
                      date: formatJalaliDate(new Date()),
                    },
                    ...prev,
                  ]);
                  setRmaReason('');
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  value={rmaOrderNum}
                  onChange={(e) => setRmaOrderNum(e.target.value)}
                  placeholder="شماره سفارش"
                  required
                  className="w-full h-11 px-3.5 rounded-xl border border-brand-border text-sm font-mono focus:outline-none focus:border-brand-primary"
                />
                <textarea
                  value={rmaReason}
                  onChange={(e) => setRmaReason(e.target.value)}
                  placeholder="علت درخواست مرجوعی یا مغایرت کالا را شرح دهید..."
                  required
                  rows={3}
                  className="w-full p-3.5 rounded-xl border border-brand-border text-sm focus:outline-none focus:border-brand-primary"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary text-xs sm:text-sm font-bold cursor-pointer"
                >
                  ثبت درخواست مرجوعی (RMA)
                </button>
              </form>

              {rmaSubmittedList.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-brand-border">
                  {rmaSubmittedList.map((r) => (
                    <div
                      key={r.id}
                      className="p-3.5 rounded-xl bg-brand-surface-subtle border border-brand-border flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <strong className="font-mono">{r.id}</strong> · سفارش {r.orderNumber} — {r.reason}
                      </div>
                      <span className="text-brand-primary font-bold">{r.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {customerTab === 'profile' && (
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-5">
              <h2 className="text-base font-extrabold text-brand-ink">
                اطلاعات هویتی و نشانی تحویل سفارش
              </h2>

              {profileFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    profileFeedback.type === 'success'
                      ? 'bg-brand-success-soft text-brand-success border-brand-success-border'
                      : 'bg-brand-danger-soft text-brand-danger border-brand-danger-border'
                  }`}
                >
                  {profileFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{profileFeedback.text}</span>
                </div>
              )}

              <form onSubmit={handleSaveCustomerProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold">نام و نام خانوادگی</label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-brand-border text-sm focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold">شماره موبایل</label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="09123456789"
                    className="w-full h-11 px-3.5 rounded-xl border border-brand-border text-sm font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold">کد ملی (۱۰ رقم)</label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={profileNationalCode}
                    onChange={(e) => setProfileNationalCode(e.target.value)}
                    placeholder="0079026945"
                    className="w-full h-11 px-3.5 rounded-xl border border-brand-border text-sm font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold">کد پستی (۱۰ رقم)</label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={profilePostalCode}
                    onChange={(e) => setProfilePostalCode(e.target.value)}
                    placeholder="1456789123"
                    className="w-full h-11 px-3.5 rounded-xl border border-brand-border text-sm font-mono focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold">نشانی دقیق پستی</label>
                  <input
                    type="text"
                    required
                    value={profileAddress}
                    onChange={(e) => setProfileAddress(e.target.value)}
                    placeholder="تهران، شهرک غرب..."
                    className="w-full h-11 px-3.5 rounded-xl border border-brand-border text-sm focus:outline-none focus:border-brand-primary"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary text-sm font-bold cursor-pointer"
                  >
                    ذخیره و اعتبارسنجی اطلاعات
                  </button>
                </div>
              </form>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
