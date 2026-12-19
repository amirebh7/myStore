import { z } from 'zod';

/**
 * تبدیل خودکار ارقام فارسی (۰-۹) و عربی (٠-٩) به ارقام انگلیسی استاندارد
 * و حذف فاصله‌ها و کاراکترهای نامرئی (Zero-Width)
 */
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function normalizePersianDigits(input: unknown): string {
  if (typeof input !== 'string' && typeof input !== 'number') {
    return '';
  }
  let str = String(input).trim();
  for (let i = 0; i < 10; i++) {
    str = str.replace(new RegExp(PERSIAN_DIGITS[i], 'g'), String(i));
    str = str.replace(new RegExp(ARABIC_DIGITS[i], 'g'), String(i));
  }
  // یکسان‌سازی ی و ک عربی با فارسی
  str = str.replace(/ي/g, 'ی').replace(/ك/g, 'ک');
  return str.replace(/[\u200B-\u200D\uFEFF]/g, '');
}

/**
 * ۱. الگوریتم اعتبارسنجی کد ملی ایران (Modulo 11)
 */
export function validateIranianNationalCode(raw: string): {
  valid: boolean;
  normalized: string;
  checkDigit?: number;
  expectedCheckDigit?: number;
  reasonFa: string;
} {
  const normalized = normalizePersianDigits(raw).replace(/[\s-]/g, '');
  if (!/^\d{10}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reasonFa: 'کد ملی باید دقیقاً شامل ۱۰ رقم عددی باشد.',
    };
  }

  // بررسی یکسان نبودن تمام ارقام (مانند 1111111111 یا 0000000000)
  if (/^(\d)\1{9}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reasonFa: 'کد ملی با تمام ارقام یکسان نامعتبر است.',
    };
  }

  const checkDigit = parseInt(normalized[9], 10);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(normalized[i], 10) * (10 - i);
  }
  const remainder = sum % 11;
  const expectedCheckDigit = remainder < 2 ? remainder : 11 - remainder;

  if (checkDigit !== expectedCheckDigit) {
    return {
      valid: false,
      normalized,
      checkDigit,
      expectedCheckDigit,
      reasonFa: `رقم کنترل نامعتبر است (رقم دهم: ${checkDigit}، مقدار مورد انتظار الگوریتم Mod-11: ${expectedCheckDigit}).`,
    };
  }

  return {
    valid: true,
    normalized,
    checkDigit,
    expectedCheckDigit,
    reasonFa: `کد ملی معتبر است (تایید الگوریتم Modulo-11 با رقم کنترل ${checkDigit}).`,
  };
}

/**
 * ۲. نرمال‌سازی و اعتبارسنجی شماره موبایل ایران
 * پشتیبانی از ورودی‌های +98912..., 0098912..., 98912..., 0912..., 912...
 */
export function validateIranianMobile(raw: string): {
  valid: boolean;
  normalized: string;
  operatorFa: string;
  reasonFa: string;
} {
  let clean = normalizePersianDigits(raw).replace(/[\s\-().]/g, '');
  if (clean.startsWith('+98')) clean = '0' + clean.slice(3);
  else if (clean.startsWith('0098')) clean = '0' + clean.slice(4);
  else if (clean.startsWith('98') && clean.length === 12) clean = '0' + clean.slice(2);
  else if (clean.startsWith('9') && clean.length === 10) clean = '0' + clean;

  if (!/^09\d{9}$/.test(clean)) {
    return {
      valid: false,
      normalized: clean,
      operatorFa: 'نامشخص',
      reasonFa: 'شماره موبایل باید با 09 شروع شده و ۱۱ رقم باشد.',
    };
  }

  const prefix = clean.slice(0, 4);
  let operatorFa = 'اپراتور تلفن همراه ایران';
  if (['0910', '0911', '0912', '0913', '0914', '0915', '0916', '0917', '0918', '0919', '0990', '0991', '0992', '0993'].includes(prefix)) {
    operatorFa = 'همراه اول (MCI)';
  } else if (['0930', '0933', '0935', '0936', '0937', '0938', '0939', '0901', '0902', '0903', '0905'].includes(prefix)) {
    operatorFa = 'ایرانسل (MTN Irancell)';
  } else if (['0920', '0921', '0922'].includes(prefix)) {
    operatorFa = 'رایتل (RighTel)';
  }

  return {
    valid: true,
    normalized: clean,
    operatorFa,
    reasonFa: `شماره موبایل معتبر و نرمال‌سازی‌شده به فرمت استاندارد (${operatorFa}).`,
  };
}

/**
 * ۳. الگوریتم اعتبارسنجی شماره شبا (IBAN ایران - ISO 7064 Mod 97-10)
 * ضروری برای تسویه کیف پول، عودت وجه مرجوعی (RMA) و استعلام api.ir
 */
export function validateIranianSheba(raw: string): {
  valid: boolean;
  normalized: string;
  mod97Remainder?: number;
  reasonFa: string;
} {
  let clean = normalizePersianDigits(raw).replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{24}$/.test(clean)) {
    clean = 'IR' + clean;
  }

  if (!/^IR\d{24}$/.test(clean)) {
    return {
      valid: false,
      normalized: clean,
      reasonFa: 'شماره شبا باید با IR شروع شده و شامل ۲۴ رقم (مجموعاً ۲۶ کاراکتر) باشد.',
    };
  }

  // جابه‌جایی ۴ کاراکتر اول به انتهای رشته و جایگزینی I=18 و R=27
  const rearranged = clean.slice(4) + '1827' + clean.slice(2, 4);

  // محاسبه باقیمانده بر ۹۷ برای عدد ۲۸ رقمی
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i++) {
    remainder = (remainder * 10 + parseInt(rearranged[i], 10)) % 97;
  }

  if (remainder !== 1) {
    return {
      valid: false,
      normalized: clean,
      mod97Remainder: remainder,
      reasonFa: `شماره شبا در الگوریتم استاندارد ISO 7064 Mod 97-10 رد شد (باقیمانده: ${remainder} به جای 1).`,
    };
  }

  return {
    valid: true,
    normalized: clean,
    mod97Remainder: remainder,
    reasonFa: 'شماره شبا معتبر است (تایید استاندارد بانکی ISO 7064 Mod 97-10 با باقیمانده ۱).',
  };
}

/**
 * ۴. الگوریتم اعتبارسنجی شماره کارت ۱۶ رقمی شبکه شتاب (Luhn Algorithm / Mod-10)
 */
const BANK_BIN_MAP: Record<string, string> = {
  '603799': 'بانک ملی ایران',
  '610433': 'بانک ملت',
  '621986': 'بانک سامان',
  '622106': 'بانک پارسیان',
  '627412': 'بانک اقتصاد نوین',
  '603770': 'بانک کشاورزی',
  '603769': 'بانک صادرات ایران',
  '589210': 'بانک سپه',
  '502229': 'بانک پاسارگاد',
  '627353': 'بانک تجارت',
  '628023': 'بانک مسکن',
};

export function validateIranianBankCard(raw: string): {
  valid: boolean;
  normalized: string;
  bankNameFa: string;
  reasonFa: string;
} {
  const clean = normalizePersianDigits(raw).replace(/[\s-]/g, '');
  if (!/^\d{16}$/.test(clean)) {
    return {
      valid: false,
      normalized: clean,
      bankNameFa: 'نامشخص',
      reasonFa: 'شماره کارت بانکی باید دقیقاً ۱۶ رقم باشد.',
    };
  }

  let sum = 0;
  for (let i = 0; i < 16; i++) {
    const digit = parseInt(clean[i], 10);
    const weight = i % 2 === 0 ? 2 : 1;
    let product = digit * weight;
    if (product > 9) product -= 9;
    sum += product;
  }

  const bin = clean.slice(0, 6);
  const bankNameFa = BANK_BIN_MAP[bin] || 'شبکه شتاب بانکی ایران';

  if (sum % 10 !== 0) {
    return {
      valid: false,
      normalized: clean,
      bankNameFa,
      reasonFa: 'شماره کارت در الگوریتم Luhn (Modulo-10) نامعتبر تشخیص داده شد.',
    };
  }

  return {
    valid: true,
    normalized: clean,
    bankNameFa,
    reasonFa: `شماره کارت معتبر است (${bankNameFa} — تایید الگوریتم Luhn).`,
  };
}

/**
 * ۵. الگوریتم اعتبارسنجی کد پستی ۱۰ رقمی ایران
 * طبق استاندارد پست ایران: رقم پنجم نباید ۵ باشد و ۵ رقم اول نباید شامل ۰ یا ۲ باشد
 */
export function validateIranianPostalCode(raw: string): {
  valid: boolean;
  normalized: string;
  reasonFa: string;
} {
  const clean = normalizePersianDigits(raw).replace(/[\s-]/g, '');
  if (!/^\d{10}$/.test(clean)) {
    return {
      valid: false,
      normalized: clean,
      reasonFa: 'کد پستی باید دقیقاً ۱۰ رقم باشد.',
    };
  }

  const iranianPostalRegex = /\b(?!(\d)\1{3})[13-9]{4}[1346-9][013-9]{5}\b/;
  if (!iranianPostalRegex.test(clean)) {
    return {
      valid: false,
      normalized: clean,
      reasonFa: 'الگوی کد پستی با استاندارد شرکت ملی پست ایران مطابقت ندارد (ارقام ۰ و ۲ در ۵ رقم اول مجاز نیستند).',
    };
  }

  return {
    valid: true,
    normalized: clean,
    reasonFa: 'کد پستی ۱۰ رقمی معتبر و منطبق با استاندارد شرکت ملی پست ایران است.',
  };
}

/**
 * اسکیماهای یکپارچه Zod برای استفاده مشترک در کلاینت (React Hook Form) و سرور (BFF / API)
 */
export const iranianNationalCodeSchema = z.preprocess(
  (val) => normalizePersianDigits(val).replace(/[\s-]/g, ''),
  z
    .string()
    .length(10, 'کد ملی باید ۱۰ رقم باشد.')
    .refine((val) => validateIranianNationalCode(val).valid, {
      message: 'کد ملی واردشده بر اساس الگوریتم رقم کنترل نامعتبر است.',
    })
);

export const iranianMobileSchema = z.preprocess(
  (val) => validateIranianMobile(String(val ?? '')).normalized,
  z
    .string()
    .regex(/^09\d{9}$/, 'شماره موبایل معتبر نیست (فرمت صحیح: 09123456789).')
);

export const iranianShebaSchema = z.preprocess(
  (val) => validateIranianSheba(String(val ?? '')).normalized,
  z
    .string()
    .regex(/^IR\d{24}$/, 'شماره شبا باید ۲۶ کاراکتر با پیشوند IR باشد.')
    .refine((val) => validateIranianSheba(val).valid, {
      message: 'شماره شبا در الگوریتم بانکی ISO-7064 معتبر نیست.',
    })
);

export const iranianBankCardSchema = z.preprocess(
  (val) => normalizePersianDigits(val).replace(/[\s-]/g, ''),
  z
    .string()
    .length(16, 'شماره کارت باید ۱۶ رقم باشد.')
    .refine((val) => validateIranianBankCard(val).valid, {
      message: 'شماره کارت بانکی نامعتبر است.',
    })
);

export const iranianPostalCodeSchema = z.preprocess(
  (val) => normalizePersianDigits(val).replace(/[\s-]/g, ''),
  z
    .string()
    .length(10, 'کد پستی باید ۱۰ رقم باشد.')
    .refine((val) => validateIranianPostalCode(val).valid, {
      message: 'کد پستی منطبق با الگوی پستی ایران نیست.',
    })
);

export const chapterOneCombinedValidatorSchema = z.object({
  fullNameFa: z
    .string()
    .min(3, 'نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.'),
  mobile: iranianMobileSchema,
  nationalCode: iranianNationalCodeSchema,
  sheba: iranianShebaSchema,
  bankCard: iranianBankCardSchema,
  postalCode: iranianPostalCodeSchema,
});
