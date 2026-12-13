'use client';

import React from 'react';
import { formatJalaliDate, formatJalaliDateTime, formatToman } from '../lib/jalali.ts';

export interface PrintableOrderItem {
  id: number;
  orderNumber: string;
  warehouseId: number;
  salesChannel: string;
  status: string;
  shippingCarrier: string;
  trackingCode: string | null;
  totalAmountToman: number;
  recipientNameFa?: string | null;
  recipientPhone?: string | null;
  recipientCityFa?: string | null;
  recipientAddressFa?: string | null;
  recipientPostalCode?: string | null;
  packageWeightGrams?: number | null;
  itemsSummaryJson?: Array<{
    sku: string;
    titleFa: string;
    qty: number;
    unitPriceToman: number;
    serialCode?: string | null;
  }> | null;
  createdAt: string;
}

export interface PrintTemplateDraft {
  templateKey: 'A5_SHIPPING_LABEL' | 'A4_SALES_INVOICE';
  titleFa: string;
  paperSize: string;
  fontFamily: string;
  baseFontSizePx: number;
  headingFontSizePx: number;
  marginMm: number;
  storeTitleFa: string;
  senderPhone: string;
  senderAddressFa: string;
  senderPostalCode: string;
  showBarcode: boolean;
  showSerialWarranty: boolean;
  showOrderNote: boolean;
  footerNoteFa: string;
}

export const PRINT_FONT_OPTIONS: Array<{
  code: string;
  labelFa: string;
  cssFamily: string;
}> = [
  {
    code: 'VAZIRMATN',
    labelFa: 'وزیرمتن مدرن (Vazirmatn)',
    cssFamily: 'var(--font-vazirmatn), sans-serif',
  },
  {
    code: 'READEX_PRO',
    labelFa: 'ریدکس پرو هندسی (Readex Pro)',
    cssFamily: 'var(--font-readex-pro), var(--font-vazirmatn), sans-serif',
  },
  {
    code: 'NOTO_NASKH',
    labelFa: 'نسخ رسمی چاپی (Noto Naskh)',
    cssFamily: 'var(--font-noto-naskh), serif',
  },
  {
    code: 'TAHOMA_CLASSIC',
    labelFa: 'تاهوما اداری کلاسیک (Tahoma)',
    cssFamily: 'Tahoma, var(--font-vazirmatn), sans-serif',
  },
  {
    code: 'JETBRAINS_MONO',
    labelFa: 'تک‌عرض لیبل بارکدی (Mono)',
    cssFamily: 'var(--font-mono), var(--font-vazirmatn), monospace',
  },
];

export function resolvePrintCssFont(fontCode: string): string {
  return (
    PRINT_FONT_OPTIONS.find((f) => f.code === fontCode)?.cssFamily ||
    'var(--font-vazirmatn), sans-serif'
  );
}

const CARRIER_LABEL_FA: Record<string, string> = {
  POST: 'پست پیشتاز جمهوری اسلامی ایران',
  TIPAX: 'تیپاکس (ارسال سریع بین‌شهری)',
  POSTEX: 'پستکس (هاب تجمیعی ارسال هوشمند)',
  MASHHAD_COURIER: 'پیک موتوری سریع شهری مشهد',
};

/**
 * بارکد برداری خوانا مبتنی بر کد سفارش (بدون تزریق HTML خام)
 */
function OrderBarcodeSvg({ code }: { code: string }) {
  const bars: Array<{ x: number; w: number }> = [];
  let cursorX = 4;
  const safeStr = code || 'ORD-1404';
  for (let i = 0; i < safeStr.length; i += 1) {
    const ch = safeStr.charCodeAt(i);
    const w1 = (ch % 3) + 1;
    const g1 = ((ch >> 2) % 2) + 1;
    const w2 = ((ch >> 3) % 2) + 1;
    bars.push({ x: cursorX, w: w1 });
    cursorX += w1 + g1;
    bars.push({ x: cursorX, w: w2 });
    cursorX += w2 + 2;
  }

  return (
    <div className="inline-flex flex-col items-center gap-0.5">
      <svg
        width={Math.min(220, Math.max(130, cursorX + 6))}
        height={32}
        viewBox={`0 0 ${cursorX + 6} 32`}
        className="text-slate-900"
        aria-label={`بارکد سفارش ${safeStr}`}
      >
        {bars.map((b, idx) => (
          <rect
            key={idx}
            x={b.x}
            y={2}
            width={b.w}
            height={28}
            fill="currentColor"
          />
        ))}
      </svg>
      <span className="font-mono text-[10px] tracking-widest text-slate-800">
        {safeStr}
      </span>
    </div>
  );
}

export function A5ShippingLabelSheet({
  order,
  template,
  warehouseNameFa,
  isPrintMode = false,
}: {
  order: PrintableOrderItem;
  template: PrintTemplateDraft;
  warehouseNameFa: string;
  isPrintMode?: boolean;
}) {
  const fontFamily = resolvePrintCssFont(template.fontFamily);
  const items = order.itemsSummaryJson ?? [];

  return (
    <div
      dir="rtl"
      className={`bg-white text-slate-950 border-2 border-slate-900 rounded-lg overflow-hidden ${
        isPrintMode ? 'print-batch-page w-[148mm] min-h-[195mm] mx-auto' : 'w-full'
      }`}
      style={{
        fontFamily,
        fontSize: `${template.baseFontSizePx}px`,
        padding: `${template.marginMm * 2}px`,
      }}
    >
      {/* Top Carrier & Store Header */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-slate-900">
        <div className="space-y-1">
          <div
            className="font-bold text-slate-950 leading-snug"
            style={{ fontSize: `${template.headingFontSizePx}px` }}
          >
            {template.storeTitleFa}
          </div>
          <div className="text-[0.88em] text-slate-700">
            ناوگان ارسال:{' '}
            <strong>
              {CARRIER_LABEL_FA[order.shippingCarrier] || order.shippingCarrier}
            </strong>
          </div>
          <div className="text-[0.85em] text-slate-600">
            تاریخ چاپ شمسی:{' '}
            <span className="font-mono">{formatJalaliDate(new Date())}</span> ·
            مبدا: {warehouseNameFa}
          </div>
        </div>

        {template.showBarcode && <OrderBarcodeSvg code={order.orderNumber} />}
      </div>

      {/* Sender & Recipient Blocks */}
      <div className="grid grid-cols-1 gap-3 py-3 border-b border-slate-300">
        <div className="p-2.5 bg-slate-50 border border-slate-300 rounded">
          <div className="text-[0.85em] font-bold text-slate-700 mb-1">
            فرستنده (مرجع ارسال):
          </div>
          <div className="leading-relaxed text-slate-900">
            {template.senderAddressFa}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 text-[0.88em] font-mono text-slate-800">
            <span>تلفن پشتیبانی: {template.senderPhone}</span>
            <span>کد پستی فرستنده: {template.senderPostalCode}</span>
          </div>
        </div>

        <div className="p-3 bg-white border-2 border-slate-900 rounded">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[0.9em] font-bold text-slate-900">
              گیرنده (مقصد تحویل مرسوله):
            </span>
            <span className="font-bold text-[1.05em] text-slate-950">
              شهر مقصد: {order.recipientCityFa || 'مشهد'}
            </span>
          </div>
          <div className="font-bold text-[1.08em] text-slate-950">
            {order.recipientNameFa || 'مشتری تاییدشده فروشگاه'}
          </div>
          <div className="mt-1 leading-relaxed text-slate-900">
            {order.recipientAddressFa ||
              'نشانی ثبت‌شده در پرونده سفارش مشتری'}
          </div>
          <div className="mt-2 pt-1.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 font-mono text-[0.92em]">
            <span>موبایل گیرنده: {order.recipientPhone || '09121112233'}</span>
            <span>کد پستی: {order.recipientPostalCode || '9177948115'}</span>
          </div>
        </div>
      </div>

      {/* Parcel Weight, Tracking & Contents Summary */}
      <div className="py-3 space-y-2 border-b border-slate-300">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[0.88em]">
          <span>
            کد رهگیری:{' '}
            <strong className="font-mono">
              {order.trackingCode || 'در انتظار ثبت'}
            </strong>
          </span>
          <span>
            وزن مرسوله:{' '}
            <strong className="font-mono tabular-nums">
              {formatToman(order.packageWeightGrams ?? 1850)} گرم
            </strong>
          </span>
          <span>
            ارزش سفارش:{' '}
            <strong className="font-mono tabular-nums">
              {formatToman(order.totalAmountToman)} تومان
            </strong>
          </span>
        </div>

        {items.length > 0 && (
          <div className="text-[0.85em] text-slate-800 space-y-1 pt-1">
            <div className="font-bold text-slate-700">اقلام داخل بسته:</div>
            {items.map((it, idx) => (
              <div
                key={`${it.sku}-${idx}`}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate">
                  {formatToman(it.qty)} × {it.titleFa}
                </span>
                {template.showSerialWarranty && it.serialCode && (
                  <span className="font-mono text-[0.9em] shrink-0">
                    S/N: {it.serialCode}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {template.showOrderNote && (
        <div className="pt-2.5 text-[0.82em] text-slate-700 leading-relaxed">
          {template.footerNoteFa}
        </div>
      )}
    </div>
  );
}

export function A4SalesInvoiceSheet({
  order,
  template,
  warehouseNameFa,
  isPrintMode = false,
}: {
  order: PrintableOrderItem;
  template: PrintTemplateDraft;
  warehouseNameFa: string;
  isPrintMode?: boolean;
}) {
  const fontFamily = resolvePrintCssFont(template.fontFamily);
  const items =
    order.itemsSummaryJson && order.itemsSummaryJson.length > 0
      ? order.itemsSummaryJson
      : [
          {
            sku: 'FG-ORDER-ITEM',
            titleFa: `اقلام سفارش ${order.orderNumber}`,
            qty: 1,
            unitPriceToman: order.totalAmountToman,
            serialCode: null,
          },
        ];

  return (
    <div
      dir="rtl"
      className={`bg-white text-slate-950 border border-slate-900 rounded-lg overflow-hidden ${
        isPrintMode ? 'print-batch-page w-[200mm] min-h-[275mm] mx-auto' : 'w-full'
      }`}
      style={{
        fontFamily,
        fontSize: `${template.baseFontSizePx}px`,
        padding: `${template.marginMm * 2}px`,
      }}
    >
      {/* Invoice Top Header */}
      <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-slate-900">
        <div className="space-y-1">
          <div
            className="font-bold text-slate-950"
            style={{ fontSize: `${template.headingFontSizePx}px` }}
          >
            فاکتور فروش و گواهی اصالت کالا — {template.storeTitleFa}
          </div>
          <div className="text-[0.88em] text-slate-700">
            نشانی فروشنده: {template.senderAddressFa} · تلفن:{' '}
            <span className="font-mono">{template.senderPhone}</span>
          </div>
        </div>

        <div className="text-left space-y-1 shrink-0">
          <div className="font-mono font-bold">
            شماره فاکتور: {order.orderNumber}
          </div>
          <div className="text-[0.88em] font-mono text-slate-700">
            تاریخ شمسی: {formatJalaliDateTime(order.createdAt)}
          </div>
          {template.showBarcode && <OrderBarcodeSvg code={order.orderNumber} />}
        </div>
      </div>

      {/* Buyer Details */}
      <div className="grid grid-cols-2 gap-4 py-3 border-b border-slate-300 text-[0.9em]">
        <div className="space-y-1">
          <div>
            نام خریدار:{' '}
            <strong>{order.recipientNameFa || 'خریدار فروشگاه'}</strong>
          </div>
          <div>
            تلفن تماس:{' '}
            <span className="font-mono">
              {order.recipientPhone || '09121112233'}
            </span>
          </div>
          <div>
            نشانی ارسال: {order.recipientAddressFa || 'ثبت‌شده در پروفایل'}
          </div>
        </div>
        <div className="space-y-1">
          <div>
            شهر مقصد: <strong>{order.recipientCityFa || 'مشهد'}</strong> · کد
            پستی:{' '}
            <span className="font-mono">
              {order.recipientPostalCode || '9177948115'}
            </span>
          </div>
          <div>
            انبار صادرکننده: <strong>{warehouseNameFa}</strong>
          </div>
          <div>
            روش ارسال:{' '}
            <strong>
              {CARRIER_LABEL_FA[order.shippingCarrier] || order.shippingCarrier}
            </strong>{' '}
            {order.trackingCode ? `(رهگیری: ${order.trackingCode})` : ''}
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div className="py-4">
        <table className="w-full border-collapse text-right text-[0.92em]">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="py-2 px-2.5 border border-slate-900 w-10">ردیف</th>
              <th className="py-2 px-2.5 border border-slate-900">کد تنوع (SKU)</th>
              <th className="py-2 px-2.5 border border-slate-900">شرح کالا</th>
              {template.showSerialWarranty && (
                <th className="py-2 px-2.5 border border-slate-900">
                  سریال گارانتی
                </th>
              )}
              <th className="py-2 px-2.5 border border-slate-900">تعداد</th>
              <th className="py-2 px-2.5 border border-slate-900">
                فی واحد (تومان)
              </th>
              <th className="py-2 px-2.5 border border-slate-900">
                جمع کل (تومان)
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={`${item.sku}-${idx}`} className="border-b border-slate-300">
                <td className="py-2 px-2.5 border border-slate-300 font-mono tabular-nums">
                  {formatToman(idx + 1)}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 font-mono">
                  {item.sku}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 font-medium">
                  {item.titleFa}
                </td>
                {template.showSerialWarranty && (
                  <td className="py-2 px-2.5 border border-slate-300 font-mono">
                    {item.serialCode || '—'}
                  </td>
                )}
                <td className="py-2 px-2.5 border border-slate-300 font-mono tabular-nums">
                  {formatToman(item.qty)}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 font-mono tabular-nums">
                  {formatToman(item.unitPriceToman)}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 font-mono font-bold tabular-nums">
                  {formatToman(item.unitPriceToman * item.qty)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals & Signatures */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t-2 border-slate-900">
        <div className="text-[0.88em] text-slate-700 max-w-md">
          {template.showOrderNote ? template.footerNoteFa : ''}
        </div>
        <div className="bg-slate-50 border border-slate-300 rounded px-4 py-2.5 text-left space-y-0.5">
          <div className="text-[0.85em] text-slate-600">مبلغ کل قابل پرداخت</div>
          <div className="font-mono font-bold text-[1.2em] tabular-nums text-slate-950">
            {formatToman(order.totalAmountToman)} تومان
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 pt-8 mt-6 border-t border-slate-200 text-[0.85em] text-slate-600">
        <div>مهر و امضای فروشنده (فولاد و قله): ____________________</div>
        <div>امضای تحویل‌گیرنده (تایید سلامت فیزیکی): _______________</div>
      </div>
    </div>
  );
}
