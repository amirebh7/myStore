import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { confirmBnplWebhookCallback } from '../../../../src/db/chapter14-queries.ts';
import { sanitizePublicErrorMessage } from '../../../../lib/security/bff-actor.ts';
import { extractTrustedClientIp } from '../../../../lib/security/request-guards.ts';

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * وب‌هوک تایید درگاه‌های اقساطی اسنپ‌پی، تارا و دیجی‌پی
 * نیازمند هدر X-Bnpl-Webhook-Secret مطابق متغیر محیطی BNPL_WEBHOOK_SECRET
 */
export async function POST(req: NextRequest) {
  try {
    const configuredSecret = process.env.BNPL_WEBHOOK_SECRET?.trim() || '';
    const providedSecret =
      req.headers.get('x-bnpl-webhook-secret')?.trim() || '';

    if (!configuredSecret) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'کلید امنیتی وب‌هوک درگاه‌های اقساطی (BNPL_WEBHOOK_SECRET) در تنظیمات سرور تعریف نشده است.',
        },
        { status: 503 }
      );
    }

    if (!providedSecret || !timingSafeCompare(providedSecret, configuredSecret)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'اعتبارسنجی کلید امنیتی وب‌هوک درگاه اقساطی رد شد (403 Forbidden).',
        },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const ipAddress = extractTrustedClientIp(req);

    const result = await confirmBnplWebhookCallback({
      payload: body,
      ipAddress,
    });

    return NextResponse.json(
      {
        ok: true,
        deduplicated: result.deduplicated,
        transaction: result.transaction,
        message: result.messageFa,
      },
      { status: 200 }
    );
  } catch (error) {
    const message = sanitizePublicErrorMessage(
      error,
      'خطا در پردازش وب‌هوک درگاه اقساطی.'
    );
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
