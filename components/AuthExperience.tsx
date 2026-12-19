'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Flame,
  Headphones,
  Home,
  LayoutGrid,
  Lock,
  LogIn,
  ShieldCheck,
  Smartphone,
  Star,
  Tag,
  Truck,
  User,
  UserPlus,
  ArrowLeft,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../src/lib/firebase.ts';
import { getCatalogImageUrl } from '../lib/media/catalog-images.ts';
import {
  normalizePersianDigits,
  validateIranianMobile,
} from '../lib/validators/iranian-zod.ts';

export type AuthMode = 'register' | 'login';

interface AuthExperienceProps {
  initialMode?: AuthMode;
}

interface AuthenticatedProfile {
  fullNameFa: string | null;
  email: string;
  phone: string | null;
  uid: string;
}

const SHOWCASE_SLIDES = [
  {
    id: 'trust',
    items: [
      {
        icon: Truck,
        title: 'ارسال سریع و مطمئن',
        subtitle: 'تحویل تجهیزات کارگاهی و کمپ در کوتاه‌ترین زمان',
      },
      {
        icon: ShieldCheck,
        title: 'ضمانت اصالت و گارانتی',
        subtitle: 'تضمین اصالت ابزارآلات صنعتی و ثبت شماره سریال',
      },
      {
        icon: Headphones,
        title: 'پشتیبانی تخصصی ۲۴ ساعته',
        subtitle: 'همراه شما در مشاوره فنی و تمام مراحل خرید',
      },
    ],
  },
  {
    id: 'catalog',
    items: [
      {
        icon: ShieldCheck,
        title: 'ابزارآلات ساختمانی و صنعتی',
        subtitle: 'دریل شارژی، تراز لیزری و تجهیزات استاندارد کارگاهی',
      },
      {
        icon: Flame,
        title: 'تجهیزات اکسپدیشن و کمپینگ',
        subtitle: 'چادر دوپوش ارتفاعات، اجاق تیتانیوم و لوازم صعود',
      },
      {
        icon: Truck,
        title: 'تامین چندانباری و فروش عمده',
        subtitle: 'ارسال از انبارهای تهران و شیراز همراه با فاکتور رسمی',
      },
    ],
  },
];

const HEADER_NAV_LINKS = [
  { href: '/#catalog-grid', label: 'دسته‌بندی محصولات', icon: LayoutGrid },
  { href: '/#special-offers', label: 'تخفیف‌ها', icon: Tag },
  { href: '/#catalog-grid', label: 'پرفروش‌ترین‌ها', icon: Flame },
  { href: '/#catalog-grid', label: 'جدیدترین‌ها', icon: Star },
];

export default function AuthExperience({
  initialMode = 'register',
}: AuthExperienceProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [subView, setSubView] = useState<'form' | 'otp' | 'forgot'>('form');
  const [activeSlide, setActiveSlide] = useState(0);

  // Form fields
  const [fullNameFa, setFullNameFa] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(true);

  // OTP & Recovery fields
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sandboxCodeHint, setSandboxCodeHint] = useState<string | null>(null);

  // Status & Loading
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [authenticatedUser, setAuthenticatedUser] =
    useState<AuthenticatedProfile | null>(null);

  const mobileInspection = useMemo(() => {
    const clean = normalizePersianDigits(identifier).trim();
    if (!clean || !/^[\d+()\s-]+$/.test(clean)) {
      return null;
    }
    return validateIranianMobile(clean);
  }, [identifier]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setSubView('form');
    setFeedback(null);
    if (typeof window !== 'undefined') {
      const targetPath = nextMode === 'register' ? '/register' : '/login';
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, '', targetPath);
      }
    }
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/credentials', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: mode === 'register' ? 'REGISTER' : 'LOGIN',
          fullNameFa: mode === 'register' ? fullNameFa : undefined,
          identifier,
          password,
          rememberMe,
          acceptedTerms: mode === 'register' ? acceptedTerms : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در انجام عملیات.');
      }

      setAuthenticatedUser(json.user);
      setFeedback({
        type: 'success',
        text: json.messageFa,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'ارتباط با سرور با خطا مواجه شد.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const mobileCheck = validateIranianMobile(otpPhone);
    if (!mobileCheck.valid) {
      setFeedback({ type: 'error', text: mobileCheck.reasonFa });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'REQUEST_OTP',
          phone: mobileCheck.normalized,
          smsProvider: 'KAVENEGAR',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ارسال کد تایید پیامکی.');
      }
      const preview: string | undefined =
        json.otpResult?.otpRequest?.sandboxCodePreview;
      setOtpSent(true);
      if (preview) {
        setSandboxCodeHint(preview);
        setOtpCode(preview);
      }
      setFeedback({
        type: 'success',
        text: preview
          ? `کد تایید ۵ رقمی به شماره ${mobileCheck.normalized} ارسال شد (کد تست: ${preview}).`
          : `کد تایید ۵ رقمی به شماره ${mobileCheck.normalized} ارسال شد.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'امکان ارسال پیامک در این لحظه وجود ندارد.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const normalizedCode = normalizePersianDigits(otpCode).trim();
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'VERIFY_OTP',
          phone: otpPhone,
          otpCode: normalizedCode,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'کد واردشده صحیح نیست.');
      }

      setAuthenticatedUser({
        fullNameFa: json.authenticatedUser?.fullNameFa || 'کاربر گرامی',
        email: json.authenticatedUser?.email || '',
        phone: json.authenticatedUser?.phone || otpPhone,
        uid: json.authenticatedUser?.uid || 'OTP_USER',
      });
      setFeedback({
        type: 'success',
        text: 'احراز هویت پیامکی با موفقیت انجام شد و نشست امن شما فعال گردید.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'خطا در بررسی کد تایید پیامکی.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    setGoogleBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      await fetch('/api/auth/sync', {
        method: 'POST',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Requested-With': 'BFF-Client',
        },
      }).catch(() => null);

      setAuthenticatedUser({
        fullNameFa:
          cred.user.displayName || cred.user.email?.split('@')[0] || 'کاربر گوگل',
        email: cred.user.email || '',
        phone: cred.user.phoneNumber,
        uid: cred.user.uid,
      });
      setFeedback({
        type: 'success',
        text: `حساب ${cred.user.email} با موفقیت به فروشگاه متصل شد.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'ورود با حساب گوگل لغو شد یا با خطا مواجه گردید.',
      });
    } finally {
      setGoogleBusy(false);
    }
  };

  const currentSlide = SHOWCASE_SLIDES[activeSlide] ?? SHOWCASE_SLIDES[0];

  return (
    <div
      dir="rtl"
      className="min-h-screen flex flex-col bg-brand-canvas text-brand-ink"
    >
      {/* Top Bar Contract: Single row, 3 balanced zones */}
      <header className="sticky top-0 z-30 bg-brand-surface border-b border-brand-border">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 h-[72px] flex items-center justify-between gap-6 lg:gap-8">
          {/* Zone 1: Brand Emblem + Wordmark */}
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-brand-primary rounded-lg"
          >
            <span
              className="w-9 h-9 rounded-xl bg-brand-primary text-brand-on-primary flex items-center justify-center shadow-sm transition-transform duration-150 group-hover:scale-[1.03]"
              aria-hidden="true"
            >
              {/* Brand emblem: Summit peak + steel smile curve */}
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
            <span className="text-lg sm:text-xl font-extrabold tracking-tight text-brand-ink">
              فولاد و قله
            </span>
          </Link>

          {/* Zone 2: 4 Single-Line Navigation Links */}
          <nav
            aria-label="منوی اصلی فروشگاه"
            className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-medium text-brand-ink-secondary"
          >
            {HEADER_NAV_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="inline-flex items-center gap-1.5 hover:text-brand-primary transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-brand-primary rounded-md py-1"
                >
                  <Icon
                    className="w-4 h-4 text-brand-primary shrink-0"
                    strokeWidth={1.9}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action (Back to Home) */}
          <div className="flex items-center shrink-0">
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-brand-ink bg-brand-surface-subtle hover:bg-brand-surface-hover border border-brand-border hover:border-brand-border-strong rounded-xl transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-brand-primary"
            >
              <Home className="w-4 h-4 text-brand-ink-secondary shrink-0" />
              <span>بازگشت به صفحه اصلی</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Centered 2-Column Split Layout */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-10 py-8 lg:py-12">
        <div className="max-w-[1220px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Right Column in RTL: Authentication Card */}
          <section
            aria-label={
              mode === 'register' ? 'فرم ثبت‌نام در فروشگاه' : 'فرم ورود به حساب کاربری'
            }
            className="lg:col-span-5 bg-brand-surface rounded-[22px] border border-brand-border shadow-[0_14px_38px_-14px_rgba(15,23,42,0.08)] flex flex-col overflow-hidden"
          >
            {/* Tab Switcher */}
            <div
              role="tablist"
              aria-label="انتخاب ثبت‌نام یا ورود"
              className="grid grid-cols-2 border-b border-brand-border bg-brand-surface"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`relative py-4 px-3 text-sm sm:text-[15px] text-center transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-brand-primary ${
                  mode === 'login'
                    ? 'font-bold text-brand-ink'
                    : 'font-medium text-brand-ink-muted hover:text-brand-ink'
                }`}
              >
                <span>ورود به حساب کاربری</span>
                {mode === 'login' && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 inset-x-4 h-[2.5px] bg-brand-primary rounded-t-full"
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`relative py-4 px-3 text-sm sm:text-[15px] text-center transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-brand-primary ${
                  mode === 'register'
                    ? 'font-bold text-brand-ink'
                    : 'font-medium text-brand-ink-muted hover:text-brand-ink'
                }`}
              >
                <span>ثبت‌نام در فروشگاه</span>
                {mode === 'register' && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 inset-x-4 h-[2.5px] bg-brand-primary rounded-t-full"
                  />
                )}
              </button>
            </div>

            {/* Form Body */}
            <div className="p-6 sm:p-8 lg:p-9 flex-1 flex flex-col justify-center">
              {/* Feedback Banner (Icon + Explicit Text, never hue-only) */}
              {feedback && (
                <div
                  role="alert"
                  className={`mb-5 p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
                    feedback.type === 'success'
                      ? 'bg-brand-success-soft text-brand-success border-brand-success-border'
                      : 'bg-brand-danger-soft text-brand-danger border-brand-danger-border'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-relaxed">{feedback.text}</span>
                </div>
              )}

              {authenticatedUser ? (
                <div className="space-y-5 py-2">
                  <div className="space-y-1.5">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-brand-ink">
                      حساب کاربری شما فعال است
                    </h1>
                    <p className="text-xs sm:text-sm text-brand-ink-muted leading-relaxed">
                      می‌توانید خرید تجهیزات و ابزارآلات را با سبد خرید همگام‌سازی‌شده ادامه دهید.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-brand-surface-subtle border border-brand-border space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-brand-ink-muted">نام کاربر:</span>
                      <span className="font-bold text-brand-ink">
                        {authenticatedUser.fullNameFa || 'عضو فروشگاه'}
                      </span>
                    </div>
                    {authenticatedUser.phone && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-brand-ink-muted">موبایل:</span>
                        <span
                          dir="ltr"
                          className="font-mono tabular-nums font-medium text-brand-ink"
                        >
                          {authenticatedUser.phone}
                        </span>
                      </div>
                    )}
                    {authenticatedUser.email && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-brand-ink-muted">ایمیل / شناسه:</span>
                        <span
                          dir="ltr"
                          className="font-mono text-xs text-brand-ink truncate max-w-[200px]"
                        >
                          {authenticatedUser.email}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 pt-1">
                    <Link
                      href="/dashboard"
                      className="w-full h-12 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary font-bold text-sm flex items-center justify-center gap-2 transition-colors duration-150 whitespace-nowrap"
                    >
                      <span>ورود به داشبورد کاربری</span>
                      <ArrowLeft className="w-4 h-4" />
                    </Link>
                    <Link
                      href="/"
                      className="w-full h-11 rounded-xl border border-brand-border hover:border-brand-border-strong bg-brand-surface hover:bg-brand-surface-subtle text-brand-ink font-semibold text-xs sm:text-sm flex items-center justify-center transition-colors duration-150"
                    >
                      بازگشت به ویترین فروشگاه
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthenticatedUser(null);
                        setFeedback(null);
                      }}
                      className="w-full h-10 rounded-xl text-brand-ink-muted hover:text-brand-ink font-medium text-xs transition-colors duration-150 cursor-pointer"
                    >
                      ورود یا ثبت‌نام با حساب دیگر
                    </button>
                  </div>
                </div>
              ) : subView === 'otp' || subView === 'forgot' ? (
                /* OTP Quick Login / Password Recovery Subview */
                <form onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp} className="space-y-5">
                  <div className="space-y-1.5">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-brand-ink">
                      {subView === 'forgot'
                        ? 'بازیابی دسترسی با پیامک'
                        : 'ورود و ثبت‌نام سریع با پیامک'}
                    </h1>
                    <p className="text-xs sm:text-sm text-brand-ink-muted leading-relaxed">
                      شماره موبایل خود را وارد کنید تا کد تایید ۵ رقمی برایتان ارسال شود.
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    <div className="relative flex items-center h-12 rounded-xl border border-brand-border bg-brand-surface focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-[var(--brand-focus-ring)] transition-all">
                      <Smartphone
                        className="w-5 h-5 text-brand-ink-muted mr-3.5 shrink-0"
                        strokeWidth={1.7}
                      />
                      <input
                        type="tel"
                        dir="ltr"
                        inputMode="numeric"
                        value={otpPhone}
                        onChange={(e) => setOtpPhone(e.target.value)}
                        placeholder="09123456789"
                        required
                        aria-label="شماره موبایل"
                        className="w-full h-full bg-transparent px-3 text-sm text-brand-ink placeholder:text-brand-ink-muted focus:outline-none text-right font-mono tabular-nums"
                      />
                    </div>

                    {otpSent && (
                      <div className="space-y-1.5">
                        <div className="relative flex items-center h-12 rounded-xl border border-brand-border bg-brand-surface focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-[var(--brand-focus-ring)] transition-all">
                          <KeyRound
                            className="w-5 h-5 text-brand-ink-muted mr-3.5 shrink-0"
                            strokeWidth={1.7}
                          />
                          <input
                            type="text"
                            dir="ltr"
                            inputMode="numeric"
                            maxLength={5}
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            placeholder="کد ۵ رقمی تایید"
                            required
                            aria-label="کد تایید ۵ رقمی"
                            className="w-full h-full bg-transparent px-3 text-sm text-brand-ink placeholder:text-brand-ink-muted focus:outline-none text-center tracking-[0.35em] font-mono tabular-nums"
                          />
                        </div>
                        {sandboxCodeHint && (
                          <p className="text-xs text-brand-ink-muted tabular-nums">
                            کد تایید آزمایشی ارسال‌شده: <strong className="font-mono text-brand-ink">{sandboxCodeHint}</strong>
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-12 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary font-bold text-sm flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {submitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>در حال پردازش...</span>
                      </>
                    ) : (
                      <span>{otpSent ? 'تایید کد و ورود به حساب' : 'ارسال کد تایید پیامکی'}</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSubView('form');
                      setOtpSent(false);
                      setFeedback(null);
                    }}
                    className="w-full h-11 rounded-xl border border-brand-border hover:border-brand-border-strong bg-brand-surface hover:bg-brand-surface-subtle text-brand-ink font-medium text-xs sm:text-sm transition-colors duration-150 cursor-pointer"
                  >
                    بازگشت به فرم رمز عبور
                  </button>
                </form>
              ) : (
                /* Primary Register or Login Form (Matched to Reference Layout) */
                <form onSubmit={handleCredentialsSubmit} className="space-y-5">
                  <div className="space-y-1.5">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-brand-ink">
                      {mode === 'register' ? 'ثبت‌نام در فروشگاه' : 'ورود به حساب کاربری'}
                    </h1>
                    <p className="text-xs sm:text-sm text-brand-ink-muted leading-relaxed">
                      {mode === 'register'
                        ? 'برای ایجاد حساب کاربری در فولاد و قله، مشخصات خود را وارد کنید.'
                        : 'برای ادامه، شماره موبایل یا ایمیل و رمز عبور خود را وارد کنید.'}
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    {mode === 'register' && (
                      <div className="relative flex items-center h-12 rounded-xl border border-brand-border bg-brand-surface focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-[var(--brand-focus-ring)] transition-all">
                        <User
                          className="w-5 h-5 text-brand-ink-muted mr-3.5 shrink-0"
                          strokeWidth={1.7}
                        />
                        <input
                          type="text"
                          value={fullNameFa}
                          onChange={(e) => setFullNameFa(e.target.value)}
                          placeholder="نام و نام خانوادگی"
                          required
                          autoComplete="name"
                          aria-label="نام و نام خانوادگی"
                          className="w-full h-full bg-transparent px-3 text-sm text-brand-ink placeholder:text-brand-ink-muted focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="relative flex items-center h-12 rounded-xl border border-brand-border bg-brand-surface focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-[var(--brand-focus-ring)] transition-all">
                        {mode === 'register' ? (
                          <Smartphone
                            className="w-5 h-5 text-brand-ink-muted mr-3.5 shrink-0"
                            strokeWidth={1.7}
                          />
                        ) : (
                          <User
                            className="w-5 h-5 text-brand-ink-muted mr-3.5 shrink-0"
                            strokeWidth={1.7}
                          />
                        )}
                        <input
                          type="text"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="شماره موبایل یا ایمیل"
                          required
                          autoComplete="username"
                          aria-label="شماره موبایل یا ایمیل"
                          className="w-full h-full bg-transparent px-3 text-sm text-brand-ink placeholder:text-brand-ink-muted focus:outline-none"
                        />
                      </div>
                      {mobileInspection && mobileInspection.valid && (
                        <p className="text-[11px] text-brand-ink-muted px-1 tabular-nums">
                          شماره معتبر ({mobileInspection.operatorFa})
                        </p>
                      )}
                    </div>

                    <div className="relative flex items-center h-12 rounded-xl border border-brand-border bg-brand-surface focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-[var(--brand-focus-ring)] transition-all">
                      <Lock
                        className="w-5 h-5 text-brand-ink-muted mr-3.5 shrink-0"
                        strokeWidth={1.7}
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          mode === 'register'
                            ? 'رمز عبور (حداقل ۶ کاراکتر)'
                            : 'رمز عبور'
                        }
                        required
                        minLength={6}
                        autoComplete={
                          mode === 'register' ? 'new-password' : 'current-password'
                        }
                        aria-label="رمز عبور"
                        className="w-full h-full bg-transparent px-3 text-sm text-brand-ink placeholder:text-brand-ink-muted focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'
                        }
                        className="ml-3 p-1.5 text-brand-ink-muted hover:text-brand-ink rounded-lg transition-colors cursor-pointer"
                      >
                        {showPassword ? (
                          <Eye className="w-4 h-4" />
                        ) : (
                          <EyeOff className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Secondary Options Row */}
                  {mode === 'register' ? (
                    <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                      <label className="inline-flex items-center gap-2 text-brand-ink-secondary cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => setAcceptedTerms(e.target.checked)}
                          className="w-4 h-4 rounded border-brand-border-strong accent-[var(--brand-primary)] cursor-pointer"
                        />
                        <span>
                          <Link
                            href="/terms"
                            className="text-brand-primary hover:underline underline-offset-4 font-medium"
                          >
                            قوانین
                          </Link>{' '}
                          و{' '}
                          <Link
                            href="/privacy"
                            className="text-brand-primary hover:underline underline-offset-4 font-medium"
                          >
                            حریم خصوصی
                          </Link>{' '}
                          را می‌پذیرم
                        </span>
                      </label>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                      <label className="inline-flex items-center gap-2 text-brand-ink-secondary cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="w-4 h-4 rounded border-brand-border-strong accent-[var(--brand-primary)] cursor-pointer"
                        />
                        <span>مرا به خاطر بسپار</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          setSubView('forgot');
                          setFeedback(null);
                        }}
                        className="text-brand-primary hover:text-brand-primary-hover font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        فراموشی رمز عبور؟
                      </button>
                    </div>
                  )}

                  {/* Primary Submit CTA */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-12 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-brand-on-primary font-bold text-sm flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-60 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-primary"
                  >
                    {submitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>در حال ثبت اطلاعات...</span>
                      </>
                    ) : (
                      <span>{mode === 'register' ? 'ثبت‌نام' : 'ورود'}</span>
                    )}
                  </button>

                  {/* Divider "یا" */}
                  <div className="relative flex items-center justify-center py-0.5">
                    <div className="w-full border-t border-brand-border" />
                    <span className="px-3 text-xs text-brand-ink-muted bg-brand-surface shrink-0">
                      یا
                    </span>
                    <div className="w-full border-t border-brand-border" />
                  </div>

                  {/* Secondary Outlined Switch Action (Matching Reference Image) */}
                  <button
                    type="button"
                    onClick={() =>
                      switchMode(mode === 'register' ? 'login' : 'register')
                    }
                    className="w-full h-12 rounded-xl border border-brand-border hover:border-brand-border-strong bg-brand-surface hover:bg-brand-surface-subtle text-brand-ink font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-primary"
                  >
                    {mode === 'register' ? (
                      <>
                        <LogIn className="w-4 h-4 text-brand-ink-secondary" />
                        <span>ورود به حساب کاربری</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4 text-brand-ink-secondary" />
                        <span>ثبت‌نام در فروشگاه</span>
                      </>
                    )}
                  </button>

                  {/* Clean Compact Alternative Methods Row */}
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-brand-ink-muted">
                    <button
                      type="button"
                      onClick={() => {
                        setSubView('otp');
                        setFeedback(null);
                      }}
                      className="inline-flex items-center gap-1.5 hover:text-brand-primary transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>ورود / ثبت‌نام با کد پیامکی</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={googleBusy}
                      className="inline-flex items-center gap-1.5 hover:text-brand-primary transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <span>{googleBusy ? 'در حال اتصال...' : 'ادامه با حساب گوگل'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>

          {/* Left Column in RTL: Brand & Product Showcase Card */}
          <aside
            aria-label="معرفی مزایای فروشگاه فولاد و قله"
            className="lg:col-span-7 relative rounded-[22px] overflow-hidden border border-brand-border/70 bg-brand-showcase-surface min-h-[430px] lg:min-h-[580px] flex flex-col justify-between shadow-[0_14px_38px_-14px_rgba(15,23,42,0.06)]"
          >
            {/* Studio Product Photography Backdrop */}
            <Image
              src={getCatalogImageUrl('auth')}
              alt="تجهیزات ابزارآلات ساختمانی و لوازم کمپینگ فروشگاه فولاد و قله"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 58vw"
              referrerPolicy="no-referrer"
              className="object-cover object-left-bottom"
            />

            {/* Measured Scrim for WCAG AA Legibility over the right half in RTL */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-l from-[var(--brand-showcase-scrim)] via-[var(--brand-showcase-scrim-mid)] to-transparent"
            />

            {/* Content Layer: Right-aligned 3-pillar trust stack */}
            <div className="relative z-10 flex-1 flex items-center p-7 sm:p-10 lg:p-12">
              <div className="w-full max-w-[340px] space-y-8">
                {currentSlide.items.map((item) => {
                  const ItemIcon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-4 text-right"
                    >
                      <div
                        className="w-11 h-11 rounded-2xl bg-brand-surface/90 border border-brand-border/70 flex items-center justify-center text-brand-primary shadow-sm shrink-0"
                        aria-hidden="true"
                      >
                        <ItemIcon className="w-5 h-5" strokeWidth={1.9} />
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-base sm:text-lg font-extrabold text-brand-ink leading-snug">
                          {item.title}
                        </h2>
                        <p className="text-xs sm:text-sm text-brand-ink-secondary leading-relaxed">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Carousel Pagination Dots */}
            <div className="relative z-10 pb-6 flex items-center justify-center gap-2.5">
              {SHOWCASE_SLIDES.map((slide, idx) => {
                const isActive = idx === activeSlide;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`نمایش اسلاید ${idx + 1}`}
                    aria-current={isActive ? 'true' : undefined}
                    className={`h-2.5 rounded-full transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-brand-primary ${
                      isActive
                        ? 'w-2.5 bg-brand-dot-active shadow-sm'
                        : 'w-2.5 bg-brand-dot-inactive border border-brand-border-strong/50 hover:scale-110'
                    }`}
                  />
                );
              })}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
