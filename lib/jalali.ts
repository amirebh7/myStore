import { format } from 'date-fns-jalali';

const TEHRAN_PERSIAN_FORMATTER = new Intl.DateTimeFormat('en-US-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function extractTehranJalaliParts(d: Date) {
  const parts = TEHRAN_PERSIAN_FORMATTER.formatToParts(d);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  return {
    year: map.year || '1404',
    month: map.month || '01',
    day: map.day || '01',
    hour: map.hour || '00',
    minute: map.minute || '00',
  };
}

/**
 * تبدیل تاریخ UTC به تقویم شمسی استاندارد (جلالی) در منطقه زمانی ثابت تهران (Asia/Tehran)
 * جهت جلوگیری از ناهماهنگی Hydration بین سرور و مرورگر
 */
export function formatJalaliDate(
  dateInput: Date | string | number | null | undefined,
  pattern = 'yyyy/MM/dd'
): string {
  if (!dateInput) return '—';
  try {
    const d = typeof dateInput === 'object' ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return '—';

    if (
      pattern === 'yyyy/MM/dd' ||
      pattern === 'yyyy/MM' ||
      pattern === 'yyyy/MM/dd - HH:mm'
    ) {
      const p = extractTehranJalaliParts(d);
      if (pattern === 'yyyy/MM') {
        return `${p.year}/${p.month}`;
      }
      if (pattern === 'yyyy/MM/dd - HH:mm') {
        return `${p.year}/${p.month}/${p.day} - ${p.hour}:${p.minute}`;
      }
      return `${p.year}/${p.month}/${p.day}`;
    }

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
