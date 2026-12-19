import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ingestInboundMarketplaceOrder } from '../../../../src/db/chapter13-queries.ts';
import { sanitizePublicErrorMessage } from '../../../../lib/security/bff-actor.ts';
import { extractTrustedClientIp } from '../../../../lib/security/request-guards.ts';

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * مسیر امن وب‌هوک دریافت آنی سفارش از دیجی‌کالا و باسلام
 * در محیط واقعی با هدر X-Marketplace-Webhook-Secret اعتبارسنجی شده و با کلید یکتا موجودی انبار را اتمیک کسر می‌کند.
 */
export async function POST(req: NextRequest) {
  try {
    const configuredSecret = process.env.MARKETPLACE_WEBHOOK_SECRET?.trim() || '';
    const providedSecret =
      req.headers.get('x-marketplace-webhook-secret')?.trim() || '';

    if (!configuredSecret) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'کلید امنیتی وب‌هوک مارکت‌پلیس (MARKETPLACE_WEBHOOK_SECRET) در تنظیمات سرور تعریف نشده است.',
        },
        { status: 503 }
      );
    }

    if (!providedSecret || !timingSafeCompare(providedSecret, configuredSecret)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'اعتبارسنجی کلید امنیتی وب‌هوک مارکت‌پلیس رد شد (403 Forbidden).',
        },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const ipAddress = extractTrustedClientIp(req);

    const result = await ingestInboundMarketplaceOrder({
      payload: body,
      actorUid: 'WEBHOOK-MARKETPLACE-SYNC',
      ipAddress,
      bypassRbacForVerifiedWebhook: true,
    });

    return NextResponse.json(
      {
        ok: true,
        deduplicated: result.deduplicated,
        order: result.order,
        message: result.messageFa,
      },
      { status: 200 }
    );
  } catch (error) {
    const message = sanitizePublicErrorMessage(
      error,
      'خطا در پردازش وب‌هوک سفارش مارکت‌پلیس.'
    );
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
