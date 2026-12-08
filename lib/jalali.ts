import { format } from 'date-fns-jalali';

/**
 * تبدیل تاریخ UTC به تقویم شمسی استاندارد (جلالی)
 * طبق الزام بند ۵ سند: ذخیره‌سازی دیتابیس به صورت UTC و نمایش سرتاسری به صورت شمسی
 */
export function formatJalaliDate(
  dateInput: Date | string | number | null | undefined,
  pattern = 'yyyy/MM/dd'
): string {
  if (!dateInput) return '—';
  try {
    const d = typeof dateInput === 'object' ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return '—';
    return format(d, pattern);
  } catch {
    return '—';
  }
}

export function formatJalaliDateTime(
  dateInput: Date | string | number | null | undefined
): string {
  return formatJalaliDate(dateInput, 'yyyy/MM/dd - HH:mm');
}

/**
 * فرمت‌دهی قیمت به تومان با جداکننده هزارگان استاندارد
 */
export function formatToman(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '۰';
  return new Intl.NumberFormat('fa-IR').format(amount);
}
