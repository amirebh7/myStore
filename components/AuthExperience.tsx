'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import {
  normalizePersianDigits,
  validateIranianMobile,
} from '../lib/validators/iranian-zod.ts';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_RESEND_SECONDS = 120;
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

interface AuthExperienceProps {
  nextPath?: string;
}

interface AuthApiResponse {
  ok?: boolean;
  error?: string;
  otpResult?: {
    otpRequest?: {
      sandboxCodePreview?: string;
    };
  };
}

function toPersianDigits(value: string): string {
  return value.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return toPersianDigits(`${mins}:${secs}`);
}

function sanitizeNextPath(raw?: string): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return '/dashboard';
  }
  return raw;
}

async function readJsonSafely(res: Response): Promise<AuthApiResponse | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as AuthApiResponse;
  } catch {
    return null;
  }
}

export default function AuthExperience({ nextPath }: AuthExperienceProps) {
  const router = useRouter();
  const redirectTarget = sanitizeNextPath(nextPath);

  const [step, setStep] = useState<'identifier' | 'verify'>('identifier');
  const [verifyMethod, setVerifyMethod] = useState<'password' | 'otp'>('password');
  const [passwordIntent, setPasswordIntent] = useState<'login' | 'register'>('login');

  const [identifier, setIdentifier] = useState('');
  const [normalizedIdentifier, setNormalizedIdentifier] = useState('');
  const [identifierType, setIdentifierType] = useState<'phone' | 'email'>('phone');

  const [fullNameFa, setFullNameFa] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpCode, setOtpCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [sandboxCodeHint, setSandboxCodeHint] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (step !== 'verify' || verifyMethod !== 'otp' || secondsLeft <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, verifyMethod, secondsLeft]);

  const handleBack = () => {
    setError(null);
    if (step === 'verify') {
      setStep('identifier');
      setVerifyMethod('password');
      setPasswordIntent('login');
      setPassword('');
      setOtpCode('');
      setSandboxCodeHint(null);
      return;
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/');
    }
  };

  const handleIdentifierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleaned = normalizePersianDigits(identifier).trim();
    if (!cleaned) {
      setError('لطفا شماره موبایل یا ایمیل خود را وارد کنید.');
      return;
    }

    const looksLikePhone = /^[\d+()\s-]+$/.test(cleaned);
    if (looksLikePhone) {
      const check = validateIranianMobile(cleaned);
      if (!check.valid) {
        setError(check.reasonFa);
        return;
      }
      setNormalizedIdentifier(check.normalized);
      setIdentifierType('phone');
    } else if (EMAIL_REGEX.test(cleaned.toLowerCase())) {
      setNormalizedIdentifier(cleaned.toLowerCase());
      setIdentifierType('email');
    } else {
      setError('لطفا یک شماره موبایل معتبر (09xxxxxxxxx) یا ایمیل صحیح وارد کنید.');
      return;
    }

    // حالت پیش‌فرض مرحله دوم همیشه رمز عبور است.
    setVerifyMethod('password');
    setPasswordIntent('login');
    setStep('verify');
  };

  const requestOtp = async (phone: string): Promise<boolean> => {
    setError(null);
    setBusy(true);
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
          phone,
          smsProvider: 'KAVENEGAR',
        }),
      });
      const json = await readJsonSafely(res);
      if (!json) {
        throw new Error(`پاسخ سرور نامعتبر بود (کد HTTP ${res.status}).`);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ارسال کد یکبار مصرف.');
      }

      const preview = json.otpResult?.otpRequest?.sandboxCodePreview ?? null;
      setSandboxCodeHint(preview);
      setOtpCode(preview || '');
      setSecondsLeft(OTP_RESEND_SECONDS);
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'امکان ارسال پیامک در این لحظه وجود ندارد.'
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchToOtp = async () => {
    if (identifierType !== 'phone') {
      setError('ورود با کد یکبار مصرف فقط برای شماره موبایل فعال است.');
      return;
    }
    setVerifyMethod('otp');
    if (secondsLeft <= 0) {
      await requestOtp(normalizedIdentifier);
    } else {
      setError(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (passwordIntent === 'register') {
      if (fullNameFa.trim().length < 3) {
        setError('نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.');
        return;
      }
      if (password.length < 8) {
        setError('رمز عبور ثبت‌نام باید حداقل ۸ کاراکتر باشد.');
        return;
      }
    } else if (password.length < 6) {
      setError('رمز عبور را به‌صورت صحیح وارد کنید.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/credentials', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: passwordIntent === 'register' ? 'REGISTER' : 'LOGIN',
          fullNameFa: passwordIntent === 'register' ? fullNameFa.trim() : undefined,
          identifier: normalizedIdentifier,
          password,
          rememberMe: true,
          acceptedTerms: passwordIntent === 'register' ? true : undefined,
        }),
      });

      const json = await readJsonSafely(res);
      if (!json) {
        throw new Error(`پاسخ سرور نامعتبر بود (کد HTTP ${res.status}).`);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در تایید اطلاعات ورود.');
      }

      router.push(redirectTarget);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ارتباط با سرور با خطا مواجه شد.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedCode = normalizePersianDigits(otpCode).trim();
    if (!/^\d{5}$/.test(normalizedCode)) {
      setError('کد تایید ۵ رقمی را وارد کنید.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'VERIFY_OTP',
          phone: normalizedIdentifier,
          otpCode: normalizedCode,
        }),
      });
      const json = await readJsonSafely(res);
      if (!json) {
        throw new Error(`پاسخ سرور نامعتبر بود (کد HTTP ${res.status}).`);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'کد واردشده صحیح نیست.');
      }

      router.push(redirectTarget);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'خطا در بررسی کد تایید.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-white text-[#0c0c0c] flex flex-col">
      {/* Top Bar: Minimal back arrow matching reference */}
      <div className="w-full max-w-[440px] sm:max-w-none mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-center justify-start">
        <button
          type="button"
          onClick={handleBack}
          aria-label={step === 'verify' ? 'بازگشت به مرحله قبل' : 'بازگشت'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#0c0c0c] hover:bg-[#f2f2f2] transition-colors cursor-pointer"
        >
          <ArrowRight className="h-6 w-6" strokeWidth={2} />
        </button>
      </div>

      {/* Main Centered Auth Container */}
      <main className="flex-1 flex flex-col justify-center px-5 pb-12 sm:items-center sm:pb-16">
        <div className="w-full max-w-[400px] sm:rounded-xl sm:border sm:border-[#e0e0e2] sm:px-8 sm:py-9">
          {step === 'identifier' ? (
            <form onSubmit={handleIdentifierSubmit} noValidate>
              {/* Brand Wordmark */}
              <div className="mb-8 flex justify-center">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 text-[#ef394e] focus-visible:outline-2 focus-visible:outline-[#ef394e] rounded-md"
                >
                  <span className="text-[28px] font-black tracking-tight">
                    فولاد و قله
                  </span>
                  <svg
                    viewBox="0 0 36 24"
                    className="h-6 w-9 shrink-0"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 13c3.5 5 8.5 7.5 14 7.5S28.5 18 32 13"
                      stroke="currentColor"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </Link>
              </div>

              <h1 className="text-[19px] font-bold text-[#0c0c0c] leading-8">
                ورود یا ثبت‌نام در فولاد و قله
              </h1>
              <p className="mt-2.5 text-xs text-[#62666d] leading-6">
                لطفا شماره موبایل یا ایمیل خود را وارد کنید
              </p>

              {/* Floating-label outlined input matching Image 1 */}
              <div className="relative mt-6">
                <label
                  htmlFor="auth-identifier"
                  className="absolute -top-2.5 right-3 bg-white px-1.5 text-[11px] font-semibold text-[#3f4064]"
                >
                  شماره موبایل یا پست الکترونیک
                </label>
                <input
                  id="auth-identifier"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError(null);
                  }}
                  dir="auto"
                  className="h-12 w-full rounded-lg border-[1.5px] border-[#3f4064] bg-white px-3.5 text-sm text-[#0c0c0c] outline-none transition-colors focus:border-[#ef394e]"
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="mt-2.5 flex items-start gap-1.5 text-xs text-[#d32f2f] leading-5"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </p>
              )}

              <button
                type="submit"
                className="mt-6 h-12 w-full rounded-lg bg-[#ef394e] hover:bg-[#e03146] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                ورود به فولاد و قله
              </button>

              <p className="mt-4 text-[11px] text-[#62666d] leading-6">
                ورود شما به معنای پذیرش{' '}
                <Link
                  href="/terms"
                  className="text-[#008eb2] hover:underline underline-offset-4"
                >
                  شرایط فولاد و قله
                </Link>{' '}
                و{' '}
                <Link
                  href="/privacy"
                  className="text-[#008eb2] hover:underline underline-offset-4"
                >
                  قوانین حریم خصوصی
                </Link>{' '}
                است
              </p>
            </form>
          ) : verifyMethod === 'password' ? (
            <form onSubmit={handlePasswordSubmit} noValidate>
              <h1 className="text-[19px] font-bold text-[#0c0c0c] leading-8">
                {passwordIntent === 'register'
                  ? 'ایجاد حساب کاربری'
                  : 'رمز عبور را وارد کنید'}
              </h1>
              <p className="mt-2 text-xs text-[#62666d] leading-6">
                {passwordIntent === 'register' ? (
                  <>
                    اطلاعات زیر را برای ثبت‌نام با{' '}
                    <span dir="ltr" className="font-mono text-[#3f4064]">
                      {normalizedIdentifier}
                    </span>{' '}
                    تکمیل کنید
                  </>
                ) : (
                  <>
                    رمز عبور حساب{' '}
                    <span dir="ltr" className="font-mono text-[#3f4064]">
                      {normalizedIdentifier}
                    </span>{' '}
                    را وارد کنید
                  </>
                )}
              </p>

              {passwordIntent === 'register' && (
                <div className="relative mt-5">
                  <label
                    htmlFor="auth-fullname"
                    className="absolute -top-2.5 right-3 bg-white px-1.5 text-[11px] font-semibold text-[#3f4064]"
                  >
                    نام و نام خانوادگی
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    value={fullNameFa}
                    onChange={(e) => {
                      setFullNameFa(e.target.value);
                      if (error) setError(null);
                    }}
                    className="h-12 w-full rounded-lg border border-[#c0c2c5] bg-white px-3.5 text-sm text-[#0c0c0c] outline-none transition-colors focus:border-[#19bfd3]"
                  />
                </div>
              )}

              <div className="relative mt-5">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    passwordIntent === 'register' ? 'new-password' : 'current-password'
                  }
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={
                    passwordIntent === 'register'
                      ? 'رمز عبور (حداقل ۸ کاراکتر)'
                      : 'رمز عبور'
                  }
                  aria-label="رمز عبور"
                  className="h-12 w-full rounded-lg border border-[#c0c2c5] bg-white pr-3.5 pl-11 text-sm text-[#0c0c0c] placeholder:text-[#a1a3a8] outline-none transition-colors focus:border-[#19bfd3]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#62666d] hover:text-[#0c0c0c] transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <Eye className="h-4 w-4" />
                  ) : (
                    <EyeOff className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Switch link directly under input (matching Image 2 placement) */}
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                {identifierType === 'phone' ? (
                  <button
                    type="button"
                    onClick={handleSwitchToOtp}
                    disabled={busy}
                    className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#19bfd3] hover:text-[#008eb2] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span>ورود با کد یکبار مصرف</span>
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setPasswordIntent((prev) =>
                      prev === 'login' ? 'register' : 'login'
                    );
                  }}
                  className="text-xs text-[#62666d] hover:text-[#0c0c0c] transition-colors cursor-pointer"
                >
                  {passwordIntent === 'login'
                    ? 'حساب کاربری جدید؟ ثبت‌نام'
                    : 'حساب دارید؟ ورود'}
                </button>
              </div>

              {error && (
                <p
                  role="alert"
                  className="mt-3 flex items-start gap-1.5 text-xs text-[#d32f2f] leading-5"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-7 h-12 w-full rounded-lg bg-[#ef394e] hover:bg-[#e03146] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>تایید</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} noValidate>
              <h1 className="text-[19px] font-bold text-[#0c0c0c] leading-8">
                کد تایید را وارد کنید
              </h1>
              <p className="mt-2 text-xs text-[#62666d] leading-6">
                کد تایید برای شماره{' '}
                <span dir="ltr" className="font-mono text-[#3f4064]">
                  {normalizedIdentifier}
                </span>{' '}
                پیامک شد
              </p>

              <div className="mt-5">
                <input
                  id="auth-otp"
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={5}
                  value={otpCode}
                  onChange={(e) => {
                    const digits = normalizePersianDigits(e.target.value).replace(/\D/g, '').slice(0, 5);
                    setOtpCode(digits);
                    if (error) setError(null);
                  }}
                  aria-label="کد تایید ۵ رقمی"
                  className="h-12 w-full rounded-lg border border-[#c0c2c5] bg-white px-3.5 text-center text-base font-mono tracking-[0.4em] text-[#0c0c0c] outline-none transition-colors focus:border-[#19bfd3]"
                />
                {sandboxCodeHint && (
                  <p className="mt-2 text-[11px] text-[#62666d]">
                    کد آزمایشی محیط توسعه:{' '}
                    <strong className="font-mono text-[#0c0c0c]">
                      {sandboxCodeHint}
                    </strong>
                  </p>
                )}
              </div>

              {/* Switch back to password directly under input (matching Image 2) */}
              <div className="mt-3.5 flex items-center justify-start">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setVerifyMethod('password');
                  }}
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#19bfd3] hover:text-[#008eb2] transition-colors cursor-pointer"
                >
                  <span>ورود با رمز عبور</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>

              {/* Countdown Timer (matching Image 2 centered placement) */}
              <div className="mt-6 text-center text-xs">
                {secondsLeft > 0 ? (
                  <p className="text-[#62666d] tabular-nums">
                    {formatCountdown(secondsLeft)} مانده تا دریافت مجدد کد
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => requestOtp(normalizedIdentifier)}
                    className="font-semibold text-[#19bfd3] hover:text-[#008eb2] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    دریافت مجدد کد
                  </button>
                )}
              </div>

              {error && (
                <p
                  role="alert"
                  className="mt-3 flex items-start gap-1.5 text-xs text-[#d32f2f] leading-5"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-6 h-12 w-full rounded-lg bg-[#ef394e] hover:bg-[#e03146] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>تایید</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
