import { NextRequest, NextResponse } from 'next/server';
import {
  chapterOneCombinedValidatorSchema,
  validateIranianBankCard,
  validateIranianMobile,
  validateIranianNationalCode,
  validateIranianPostalCode,
  validateIranianSheba,
} from '../../../../lib/validators/iranian-zod.ts';

import {
  consumeRateLimit,
  extractTrustedClientIp,
} from '../../../../lib/security/request-guards.ts';

export async function POST(req: NextRequest) {
  try {
    const ipAddress = extractTrustedClientIp(req);
    const rate = consumeRateLimit({
      bucket: 'validators-verify-ip',
      key: ipAddress,
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { ok: false, error: 'تعداد درخواست‌های اعتبارسنجی بیش از حد مجاز است.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }
    const payload = await req.json();

    const nationalCodeReport = validateIranianNationalCode(payload.nationalCode || '');
    const mobileReport = validateIranianMobile(payload.mobile || '');
    const shebaReport = validateIranianSheba(payload.sheba || '');
    const bankCardReport = validateIranianBankCard(payload.bankCard || '');
    const postalCodeReport = validateIranianPostalCode(payload.postalCode || '');

    const parsed = chapterOneCombinedValidatorSchema.safeParse(payload);

    return NextResponse.json({
      ok: true,
      allValid: parsed.success,
      zodIssues: parsed.success ? [] : parsed.error.issues,
      normalizedPayload: parsed.success ? parsed.data : null,
      reports: {
        nationalCode: nationalCodeReport,
        mobile: mobileReport,
        sheba: shebaReport,
        bankCard: bankCardReport,
        postalCode: postalCodeReport,
      },
    });
  } catch (error) {
    console.error('POST /api/validators/verify error:', error);
    return NextResponse.json(
      { ok: false, error: 'خطا در پردازش اعتبارسنجی سمت سرور (BFF).' },
      { status: 400 }
    );
  }
}
