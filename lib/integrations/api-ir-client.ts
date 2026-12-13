import crypto from 'crypto';
import {
  validateIranianBankCard,
  validateIranianMobile,
  validateIranianNationalCode,
  validateIranianSheba,
} from '../validators/iranian-zod.ts';

export interface ApiIrTripleMatchRequest {
  phoneRaw: string;
  nationalCodeRaw: string;
  cardNumberRaw: string;
  shebaNumberRaw: string;
  simulationMode?: 'AUTO_OR_MATCH' | 'SIMULATE_MATCH' | 'SIMULATE_MISMATCH';
}

export interface ApiIrTripleMatchResult {
  verificationCode: string;
  normalizedPhone: string;
  normalizedNationalCode: string;
  normalizedCardNumber: string;
  normalizedShebaNumber: string;
  executionMode: 'LIVE_API_IR' | 'SANDBOX_SIMULATOR';
  mobileNationalMatched: boolean;
  cardNationalMatched: boolean;
  isFullyVerified: boolean;
  providerMessageFa: string;
  liveTokenConfigured: boolean;
}

const ALLOWED_API_IR_HOSTS = new Set(['s.api.ir', 'api.ir']);

function resolveSafeApiIrBaseUrl(): string {
  const rawBase = (
    process.env.API_IR_BASE_URL || 'https://s.api.ir/api/sw1'
  ).trim();
  try {
    const parsed = new URL(rawBase);
    if (
      parsed.protocol !== 'https:' ||
      !ALLOWED_API_IR_HOSTS.has(parsed.hostname)
    ) {
      return 'https://s.api.ir/api/sw1';
    }
    return rawBase.replace(/\/+$/, '');
  } catch {
    return 'https://s.api.ir/api/sw1';
  }
}

/**
 * فصل ۷ — کلاینت سرور-محور اتصال مقطعی (Just-in-Time) به سرویس api.ir
 * ۱. پیش‌اعتبارسنجی کامل الگوریتمی با Zod ایرانی (موبایل، کد ملی، کارت ۱۶ رقمی لوهن، شبا مود ۹۷) جهت جلوگیری از مصرف بی‌رویه هزینه API
 * ۲. در صورت وجود API_IR_TOKEN در متغیر محیطی سرور و عدم انتخاب شبیه‌ساز مغایرت، فراخوانی مستقیم api.ir (Shahkar + تطابق کارت و کد ملی)
 * ۳. پشتیبانی هم‌زمان از شبیه‌ساز دقیق تطابق موفق/ناموفق در محیط پیش‌نمایش
 */
export async function verifyTripleIdentityWithApiIr(
  input: ApiIrTripleMatchRequest
): Promise<ApiIrTripleMatchResult> {
  // گام ۱: پیش‌اعتبارسنجی الگوریتمی پیش از ارسال درخواست به سرور بیرونی api.ir
  const mobileRes = validateIranianMobile(input.phoneRaw);
  if (!mobileRes.valid) {
    throw new Error(`پیش‌اعتبارسنجی موبایل ناموفق: ${mobileRes.reasonFa}`);
  }

  const nationalRes = validateIranianNationalCode(input.nationalCodeRaw);
  if (!nationalRes.valid) {
    throw new Error(`پیش‌اعتبارسنجی کد ملی ناموفق: ${nationalRes.reasonFa}`);
  }

  const cardRes = validateIranianBankCard(input.cardNumberRaw);
  if (!cardRes.valid) {
    throw new Error(`پیش‌اعتبارسنجی شماره کارت ناموفق: ${cardRes.reasonFa}`);
  }

  const shebaRes = validateIranianSheba(input.shebaNumberRaw);
  if (!shebaRes.valid) {
    throw new Error(`پیش‌اعتبارسنجی شماره شبا ناموفق: ${shebaRes.reasonFa}`);
  }

  const verificationCode = `APIIR-1404-${crypto.randomInt(1000, 9999)}`;
  const serverToken = (process.env.API_IR_TOKEN || '').trim();
  const liveTokenConfigured = serverToken.length > 0;
  const modePref = input.simulationMode || 'AUTO_OR_MATCH';

  // گام ۲: فراخوانی واقعی سرور api.ir در صورت تنظیم توکن سرور و درخواست حالت عادی/واقعی
  if (liveTokenConfigured && modePref === 'AUTO_OR_MATCH') {
    const baseUrl = resolveSafeApiIrBaseUrl();
    try {
      const [shahkarResp, cardMatchResp] = await Promise.all([
        fetch(`${baseUrl}/Shahkar`, {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${serverToken}`,
          },
          body: JSON.stringify({
            mobile: mobileRes.normalized,
            nationalCode: nationalRes.normalized,
          }),
          signal: AbortSignal.timeout(8000),
        }),
        fetch(`${baseUrl}/CardToNationalCode`, {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${serverToken}`,
          },
          body: JSON.stringify({
            cardNumber: cardRes.normalized,
            nationalCode: nationalRes.normalized,
            iban: shebaRes.normalized,
          }),
          signal: AbortSignal.timeout(8000),
        }),
      ]);

      const shahkarJson = (await shahkarResp.json().catch(() => ({}))) as {
        success?: boolean;
        data?: { matched?: boolean };
        message?: string;
      };
      const cardJson = (await cardMatchResp.json().catch(() => ({}))) as {
        success?: boolean;
        data?: { matched?: boolean };
        message?: string;
      };

      const mobileNationalMatched = Boolean(
        shahkarResp.ok && (shahkarJson.data?.matched ?? shahkarJson.success)
      );
      const cardNationalMatched = Boolean(
        cardMatchResp.ok && (cardJson.data?.matched ?? cardJson.success)
      );
      const isFullyVerified = mobileNationalMatched && cardNationalMatched;

      return {
        verificationCode,
        normalizedPhone: mobileRes.normalized,
        normalizedNationalCode: nationalRes.normalized,
        normalizedCardNumber: cardRes.normalized,
        normalizedShebaNumber: shebaRes.normalized,
        executionMode: 'LIVE_API_IR',
        mobileNationalMatched,
        cardNationalMatched,
        isFullyVerified,
        providerMessageFa: isFullyVerified
          ? 'استعلام واقعی از سرویس api.ir تایید شد: مالکیت شماره موبایل، کد ملی و کارت/شبا کاملاً مطابقت دارد.'
          : 'استعلام واقعی از api.ir مغایرت هویتی گزارش داد؛ تسویه بانکی تا اصلاح مالکیت حساب مسدود است.',
        liveTokenConfigured: true,
      };
    } catch {
      return {
        verificationCode,
        normalizedPhone: mobileRes.normalized,
        normalizedNationalCode: nationalRes.normalized,
        normalizedCardNumber: cardRes.normalized,
        normalizedShebaNumber: shebaRes.normalized,
        executionMode: 'LIVE_API_IR',
        mobileNationalMatched: false,
        cardNationalMatched: false,
        isFullyVerified: false,
        providerMessageFa:
          'عدم دسترسی موقت به سرویس بیرونی api.ir؛ جهت حفظ ایمنی مالی، تسویه تا استعلام مجدد متوقف شد.',
        liveTokenConfigured: true,
      };
    }
  }

  // گام ۳: حالت شبیه‌ساز تطابق سه‌گانه در پیش‌نمایش زنده (موفق یا ناموفق)
  const simulateMismatch = modePref === 'SIMULATE_MISMATCH';
  const mobileNationalMatched = !simulateMismatch;
  const cardNationalMatched = !simulateMismatch;
  const isFullyVerified = mobileNationalMatched && cardNationalMatched;

  return {
    verificationCode,
    normalizedPhone: mobileRes.normalized,
    normalizedNationalCode: nationalRes.normalized,
    normalizedCardNumber: cardRes.normalized,
    normalizedShebaNumber: shebaRes.normalized,
    executionMode: 'SANDBOX_SIMULATOR',
    mobileNationalMatched,
    cardNationalMatched,
    isFullyVerified,
    providerMessageFa: isFullyVerified
      ? 'شبیه‌ساز api.ir (تطابق موفق): پس از عبور از اعتبارسنجی الگوریتمی Zod، تطابق سه‌گانه موبایل (شاهکار)، کد ملی و شماره کارت/شبا تایید گردید و تسویه مجاز است.'
      : 'شبیه‌ساز api.ir (مغایرت هویتی): مالک شماره کارت/شبا با کد ملی و شماره موبایل خریدار مطابقت ندارد؛ عودت وجه و برداشت از کیف پول مسدود شد.',
    liveTokenConfigured,
  };
}
