'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShoppingBag,
  Smartphone,
  Clock,
  RefreshCw,
  Tag,
  CheckCircle2,
  AlertCircle,
  Plus,
  Minus,
  Zap,
  RotateCcw,
  Lock,
  Layers,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import type { FoundationSnapshot } from './ChapterOneWorkspace.tsx';

interface ChapterFiveCartHubProps {
  snapshot: FoundationSnapshot;
  onSnapshotUpdate: (next: FoundationSnapshot) => void;
  onActionMessage: (msg: { type: 'success' | 'error'; text: string }) => void;
}

export default function ChapterFiveCartHub({
  snapshot,
  onSnapshotUpdate,
  onActionMessage,
}: ChapterFiveCartHubProps) {
  const [activeTab, setActiveTab] = useState<
    'GUEST_CART_LOCK' | 'OTP_CART_MERGE' | 'DISCOUNT_ENGINE' | 'BULLMQ_QUEUE'
  >('GUEST_CART_LOCK');

  const cartSessions = snapshot.cartSessions ?? [];
  const cartItems = snapshot.cartItems ?? [];
  const discountCodes = snapshot.discountCodes ?? [];
  const bullmqJobs = snapshot.bullmqReservationJobs ?? [];

  const [selectedSessionKey, setSelectedSessionKey] = useState<string>(
    'GUEST-CART-1404-001'
  );
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    snapshot.variants[0]?.id ?? 1
  );
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<number>(
    snapshot.warehouses[0]?.id ?? 1
  );

  // OTP Merge inputs
  const [mergePhone, setMergePhone] = useState<string>('09121112233');
  const [mergeOtpCode, setMergeOtpCode] = useState<string>('849201');

  // Conditional Discount inputs
  const [candidateDiscountCode, setCandidateDiscountCode] =
    useState<string>('FOOLAD15');
  const [forceReplaceDiscount, setForceReplaceDiscount] =
    useState<boolean>(false);
  const [lastDiscountComparison, setLastDiscountComparison] = useState<
    string | null
  >(null);

  const [loading, setLoading] = useState<boolean>(false);

  const activeCart =
    cartSessions.find((c) => c.sessionKey === selectedSessionKey) ??
    cartSessions[0];

  const activeCartItems = React.useMemo(() => {
    if (!activeCart) return [];
    const items = snapshot.cartItems ?? [];
    return items.filter((item) => item.cartSessionId === activeCart.id);
  }, [activeCart, snapshot.cartItems]);

  const browserLocalStorageSyncTime = activeCart?.updatedAt
    ? formatJalaliDateTime(activeCart.updatedAt)
    : 'همگام‌سازی زنده';

  // همگام‌سازی هم‌زمان سبد مهمان در localStorage مرورگر و PostgreSQL
  useEffect(() => {
    if (!activeCart || typeof window === 'undefined') return;
    try {
      const browserPayload = {
        sessionKey: activeCart.sessionKey,
        status: activeCart.status,
        payableToman: activeCart.payableToman,
        appliedDiscountCode: activeCart.appliedDiscountCode,
        reservedUntil: activeCart.reservedUntil,
        itemsCount: activeCartItems.reduce((acc, i) => acc + i.quantity, 0),
        syncedAtIso: new Date().toISOString(),
      };
      window.localStorage.setItem(
        'foolad_gholleh_guest_cart_v5',
        JSON.stringify(browserPayload)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [activeCart, activeCartItems]);

  const callCartBff = useCallback(
    async (payload: Record<string, unknown>) => {
      setLoading(true);
      try {
        const res = await fetch('/api/bff/cart', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-requested-with': 'BFF-Client',
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'خطا در اجرای عملیات فصل ۵.');
        }
        if (data.snapshot) {
          onSnapshotUpdate(data.snapshot);
        }
        if (data.result?.explanationFa) {
          setLastDiscountComparison(data.result.explanationFa);
        }
        onActionMessage({
          type: 'success',
          text: data.message || 'عملیات فصل ۵ با موفقیت انجام شد.',
        });
      } catch (err) {
        onActionMessage({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'خطا در ارتباط با لایه BFF فصل ۵.',
        });
      } finally {
        setLoading(false);
      }
    },
    [onSnapshotUpdate, onActionMessage]
  );

  const totalReservedUnitsInCart = activeCartItems
    .filter((i) => i.reservationState === 'IS_RESERVED')
    .reduce((acc, item) => acc + item.quantity, 0);

  return (
    <section
      id="chapter-5-hub"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="text-xs text-slate-500">
            <span>ماژول‌های اجرایی فصل ۵</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span className="font-mono">
              /api/bff/cart · SELECT FOR UPDATE · BullMQ 30m Queue
            </span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900">
            فصل ۵: سبد خرید مهمان، ادغام خودکار با OTP، رزرو بی‌سروصدای ۳۰ دقیقه‌ای
            (BullMQ) و موتور کد تخفیف شرطی
          </h2>
          <p className="text-sm text-slate-600 max-w-3xl">
            ذخیره هم‌زمان سبد خرید مهمان در مرورگر و PostgreSQL با قفل تراکنشی
            سطح سطر، ادغام خودکار اقلام پس از تایید OTP در تسویه‌حساب، موتور کد
            تخفیف با قانون «بیشترین تخفیف اعمال شود (Max Discount Wins)» و
            شبیه‌ساز آزادسازی ۳۰ دقیقه‌ای صف BullMQ.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          <button
            onClick={() => setActiveTab('GUEST_CART_LOCK')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'GUEST_CART_LOCK'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>۱. سبد مهمان و قفل ۳۰ دقیقه</span>
          </button>
          <button
            onClick={() => setActiveTab('OTP_CART_MERGE')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'OTP_CART_MERGE'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>۲. ادغام سبد مهمان با OTP</span>
          </button>
          <button
            onClick={() => setActiveTab('DISCOUNT_ENGINE')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'DISCOUNT_ENGINE'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>۳. کد تخفیف (Max Discount Wins)</span>
          </button>
          <button
            onClick={() => setActiveTab('BULLMQ_QUEUE')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'BULLMQ_QUEUE'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>۴. صف BullMQ و سبد رهاشده</span>
          </button>
        </div>
      </div>

      {/* نوار وضعیت نشست سبد خرید فعال و همگام‌سازی دوطرفه */}
      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-700">نشست سبد فعال:</span>
          <select
            value={selectedSessionKey}
            onChange={(e) => setSelectedSessionKey(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
          >
            {cartSessions.map((cs) => (
              <option key={cs.id} value={cs.sessionKey}>
                {cs.sessionKey} ({cs.status})
              </option>
            ))}
          </select>
          <span className="text-slate-500">·</span>
          <span>
            وضعیت قفل:{' '}
            <strong className="text-slate-900 font-mono">
              {activeCart?.status || 'ACTIVE_RESERVED'}
            </strong>
          </span>
          <span className="text-slate-500">·</span>
          <span className="tabular-nums">
            واحدهای قفل‌شده در انبار:{' '}
            <strong className="text-blue-700 font-mono">
              {formatToman(totalReservedUnitsInCart)} عدد
            </strong>
          </span>
        </div>

        <div className="text-slate-500 font-mono tabular-nums">
          همگام‌سازی localStorage + PostgreSQL:{' '}
          {browserLocalStorageSyncTime || 'فعال'}
        </div>
      </div>

      {/* TAB 1: Guest Cart & 30-Minute Silent Reservation Lock */}
      {activeTab === 'GUEST_CART_LOCK' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 bg-white space-y-5">
            <h3 className="text-base font-bold text-slate-900">
              افزودن به سبد خرید با رزرو بی‌سروصدا (Silent Reservation)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              به محض افزودن کالا، تراکنش{' '}
              <code className="font-mono text-slate-800">
                SELECT ... FOR UPDATE
              </code>{' '}
              روی ردیف موجودی اجرا شده و موجودی قابل فروش (
              <code className="font-mono">sellable = on_hand - reserved</code>)
              به‌مدت ۳۰ دقیقه قفل می‌شود. در صورت اتمام موجودی، بدون افشای قفل
              بودن در سبد سایر کاربران، وضعیت استاندارد «ناموجود» برگردانده
              می‌شود.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  انتخاب تنوع کالا (SKU):
                </label>
                <select
                  value={selectedVariantId}
                  onChange={(e) => setSelectedVariantId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  {snapshot.variants.map((v) => {
                    const prod = snapshot.products.find(
                      (p) => p.id === v.productId
                    );
                    return (
                      <option key={v.id} value={v.id}>
                        {prod?.titleFa} — {v.colorFa} / {v.sizeOrModelFa} (
                        {formatToman(v.priceToman)} تومان)
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  انبار تامین‌کننده:
                </label>
                <select
                  value={selectedWarehouseId}
                  onChange={(e) =>
                    setSelectedWarehouseId(Number(e.target.value))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  {snapshot.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.nameFa} ({w.code})
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() =>
                  callCartBff({
                    action: 'ADD_OR_UPDATE_ITEM',
                    sessionKey: activeCart?.sessionKey || 'GUEST-CART-1404-001',
                    variantId: selectedVariantId,
                    warehouseId: selectedWarehouseId,
                    quantityDelta: 1,
                  })
                }
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-600 transition-colors flex items-center justify-center gap-2"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>
                  {loading
                    ? 'در حال قفل تراکنشی موجودی...'
                    : 'افزودن ۱ واحد به سبد و قفل ۳۰ دقیقه‌ای در BullMQ'}
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 bg-white space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                اقلام سبد خرید فعال ({activeCart?.sessionKey})
              </h3>
              {activeCart?.reservedUntil && (
                <span className="text-xs font-mono text-blue-700 tabular-nums">
                  انقضای قفل ۳۰ دقیقه‌ای:{' '}
                  {formatJalaliDateTime(activeCart.reservedUntil)}
                </span>
              )}
            </div>

            {activeCartItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                سبد خرید انتخاب‌شده خالی است.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {activeCartItems.map((item) => {
                  const variant = snapshot.variants.find(
                    (v) => v.id === item.variantId
                  );
                  const product = snapshot.products.find(
                    (p) => p.id === variant?.productId
                  );
                  const wh = snapshot.warehouses.find(
                    (w) => w.id === item.warehouseId
                  );
                  return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="font-bold text-slate-900">
                          {product?.titleFa || 'کالا'}
                        </div>
                        <div className="text-slate-500">
                          <span>SKU: {variant?.sku}</span>
                          <span className="mx-1.5">·</span>
                          <span>انبار: {wh?.cityFa}</span>
                          <span className="mx-1.5">·</span>
                          <span
                            className={
                              item.reservationState === 'IS_RESERVED'
                                ? 'text-emerald-700 font-semibold'
                                : 'text-amber-700 font-semibold'
                            }
                          >
                            {item.reservationState === 'IS_RESERVED'
                              ? 'رزرو فعال ۳۰ دقیقه‌ای'
                              : 'آزادشده (سبد رهاشده)'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatToman(item.unitPriceToman * item.quantity)}{' '}
                          تومان
                        </div>
                        <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden">
                          <button
                            onClick={() =>
                              callCartBff({
                                action: 'ADD_OR_UPDATE_ITEM',
                                sessionKey: activeCart.sessionKey,
                                variantId: item.variantId,
                                warehouseId: item.warehouseId,
                                quantityDelta: 1,
                              })
                            }
                            disabled={loading}
                            className="p-1.5 hover:bg-slate-100 text-slate-700"
                            title="افزایش تعداد"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 font-mono font-semibold tabular-nums">
                            {formatToman(item.quantity)}
                          </span>
                          <button
                            onClick={() =>
                              callCartBff({
                                action: 'ADD_OR_UPDATE_ITEM',
                                sessionKey: activeCart.sessionKey,
                                variantId: item.variantId,
                                warehouseId: item.warehouseId,
                                quantityDelta: -1,
                              })
                            }
                            disabled={loading}
                            className="p-1.5 hover:bg-slate-100 text-slate-700"
                            title="کاهش تعداد و آزادسازی رزرو"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeCart && (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div>
                  <span>جمع کل اقلام: </span>
                  <strong className="font-mono tabular-nums">
                    {formatToman(activeCart.subtotalToman)} تومان
                  </strong>
                  <span className="mx-2">·</span>
                  <span>کد تخفیف فعال: </span>
                  <strong className="font-mono text-emerald-700">
                    {activeCart.appliedDiscountCode || 'ندارد'} (
                    {formatToman(activeCart.discountAmountToman)} تومان)
                  </strong>
                </div>
                <div className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                  مبلغ قابل پرداخت سبد: {formatToman(activeCart.payableToman)}{' '}
                  تومان
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Guest Cart Merge with OTP */}
      {activeTab === 'OTP_CART_MERGE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              ادغام خودکار سبد خرید مهمان پس از تایید OTP در تسویه‌حساب
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              کاربر بدون نیاز به ثبت‌نام قبلی کالاها را به سبد مهمان اضافه
              می‌کند. در مرحله تسویه‌حساب، به محض تایید شماره موبایل با کد پیامکی
              OTP، حساب کاربری ایجاد یا بازیابی شده و اقلام سبد مهمان بدون از
              دست رفتن قفل ۳۰ دقیقه‌ای با حساب کاربری ادغام می‌شوند.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  شماره موبایل خریدار:
                </label>
                <input
                  type="text"
                  value={mergePhone}
                  onChange={(e) => setMergePhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  placeholder="09121112233"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  کد تایید پیامکی (OTP):
                </label>
                <input
                  type="text"
                  value={mergeOtpCode}
                  onChange={(e) => setMergeOtpCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  placeholder="849201"
                />
              </div>
            </div>

            <button
              onClick={() =>
                callCartBff({
                  action: 'MERGE_WITH_OTP',
                  sessionKey: activeCart?.sessionKey || 'GUEST-CART-1404-001',
                  phoneRaw: mergePhone,
                  otpCodeRaw: mergeOtpCode,
                })
              }
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 transition-colors"
            >
              {loading
                ? 'در حال احراز هویت و ادغام سبد...'
                : 'تایید OTP و ادغام خودکار سبد مهمان با حساب کاربری'}
            </button>
          </div>

          <div className="lg:col-span-6 p-6 rounded-xl border border-slate-200 bg-slate-50 space-y-4 text-xs">
            <h4 className="text-sm font-bold text-slate-900">
              وضعیت اتصال سبد به حساب کاربری
            </h4>
            <div className="space-y-2">
              <div className="flex justify-between py-2 border-b border-slate-200">
                <span className="text-slate-500">شناسه نشست (Session Key):</span>
                <span className="font-mono font-semibold">
                  {activeCart?.sessionKey}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-200">
                <span className="text-slate-500">وضعیت ادغام OTP:</span>
                <span className="font-mono font-semibold text-blue-700">
                  {activeCart?.status}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-200">
                <span className="text-slate-500">شماره موبایل متصل‌شده:</span>
                <span className="font-mono font-semibold">
                  {activeCart?.mergedPhone || 'مهمان (هنوز ادغام نشده)'}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-500">شناسه کاربر دیتابیس:</span>
                <span className="font-mono font-semibold">
                  {activeCart?.userId ? `USER #${activeCart.userId}` : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Conditional Discount Engine with Max Discount Wins */}
      {activeTab === 'DISCOUNT_ENGINE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              موتور کد تخفیف شرطی (قانون بیشترین تخفیف اعمال شود)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              بررسی خودکار شروط: حداقل مبلغ سبد، سقف ریالی تخفیف درصدی، محدودیت
              دسته‌بندی (فقط ابزارآلات صنعتی یا فقط تجهیزات کمپینگ) و شرط اولین
              خرید. در صورت تداخل دو کد تخفیف، سامانه به‌طور خودکار کدی که مبلغ
              ریالی بیشتری به نفع مشتری دارد را نگه می‌دارد.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  انتخاب یا ورود کد تخفیف:
                </label>
                <select
                  value={candidateDiscountCode}
                  onChange={(e) => setCandidateDiscountCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono bg-white"
                >
                  {discountCodes.map((dc) => (
                    <option key={dc.id} value={dc.code}>
                      {dc.code} — {dc.titleFa}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceReplaceDiscount}
                  onChange={(e) => setForceReplaceDiscount(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>
                  جایگزینی اجباری کد (نادیده گرفتن مقایسه با کد قبلی)
                </span>
              </label>

              <button
                onClick={() =>
                  callCartBff({
                    action: 'APPLY_DISCOUNT',
                    sessionKey: activeCart?.sessionKey || 'GUEST-CART-1404-001',
                    candidateCodeRaw: candidateDiscountCode,
                    forceReplace: forceReplaceDiscount,
                  })
                }
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-600 transition-colors"
              >
                {loading
                  ? 'در حال ارزیابی شروط کد تخفیف...'
                  : 'بررسی شروط و اعمال با قانون Max Discount Wins'}
              </button>
            </div>

            {lastDiscountComparison && (
              <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 leading-relaxed">
                {lastDiscountComparison}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              فهرست کدهای تخفیف شرطی تعریف‌شده در دیتابیس
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {discountCodes.map((dc) => (
                <div
                  key={dc.id}
                  className={`p-4 rounded-lg border text-xs space-y-1.5 ${
                    activeCart?.appliedDiscountCode === dc.code
                      ? 'border-blue-600 bg-blue-50/30'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-900">
                      {dc.code}
                    </span>
                    <span className="text-slate-500">
                      حوزه: {dc.allowedDomainType}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-snug">{dc.titleFa}</p>
                  <div className="text-slate-500 font-mono tabular-nums pt-1">
                    حداقل سبد: {formatToman(dc.minCartToman)} تومان · سقف:{' '}
                    {formatToman(dc.maxDiscountToman ?? dc.discountValue)} تومان
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BullMQ 30-Minute Delayed Queue & Abandoned Cart Recovery */}
      {activeTab === 'BULLMQ_QUEUE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              شبیه‌ساز انقضای فوری ۳۰ دقیقه‌ای صف BullMQ و بازیابی سبد رهاشده
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              اگر مشتری تا ۳۰ دقیقه پرداخت را نهایی نکند، کارگر صف{' '}
              <code className="font-mono">cart-reservation-expiry-30m</code>{' '}
              موجودی رزروشده را به موجودی قابل فروش انبار برمی‌گرداند اما اقلام
              را در وضعیت «سبد رهاشده (ABANDONED_CART)» با زمان‌بندی پیامک
              یادآوری ۲ ساعته حفظ می‌کند.
            </p>

            <div className="space-y-3">
              <button
                onClick={() =>
                  callCartBff({
                    action: 'TRIGGER_BULLMQ_EXPIRY',
                    sessionKey: activeCart?.sessionKey || 'GUEST-CART-1404-001',
                  })
                }
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors flex items-center justify-center gap-2"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>
                  شبیه‌سازی انقضای فوری ۳۰ دقیقه (آزادسازی رزرو به انبار)
                </span>
              </button>

              <button
                onClick={() =>
                  callCartBff({
                    action: 'REVALIDATE_ABANDONED_CART',
                    sessionKey: activeCart?.sessionKey || 'GUEST-CART-1404-001',
                  })
                }
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-600 transition-colors flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  بازگشت مشتری به سبد رهاشده (استعلام مجدد موجودی و قفل ۳۰ دقیقه)
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              مانیتور زنده Jobهای صف تاخیری BullMQ (۳۰ دقیقه‌ای)
            </h3>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg max-h-[340px] overflow-y-auto">
              {bullmqJobs.map((job) => (
                <div key={job.id} className="p-3.5 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">
                      {job.jobId} · {job.sessionKey}
                    </span>
                    <span
                      className={`font-mono font-semibold ${
                        job.status === 'WAITING_DELAY'
                          ? 'text-blue-700'
                          : job.status === 'COMPLETED_RELEASED'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {job.status} ({formatToman(job.totalReservedUnits)} واحد)
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    {job.resultSummaryFa}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
