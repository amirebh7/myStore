import { NextRequest, NextResponse } from 'next/server';
import {
  addOrUpdateGuestCartItemWithSilentReservation,
  applyDiscountCodeWithMaxWinsRule,
  getChapterOneFoundationSnapshot,
  mergeGuestCartWithOtpCheckout,
  revalidateAndRestoreAbandonedCart,
  triggerBullMq30MinExpirySimulation,
} from '../../../../src/db/queries.ts';
import {
  BffAuthenticationError,
  resolveBffActorUid,
} from '../../../../lib/security/bff-actor.ts';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return '127.0.0.1';
}

export async function POST(req: NextRequest) {
  try {
    // ۱. بررسی هدر امنیتی لایه BFF (جلوگیری از CSRF)
    const bffHeader = req.headers.get('x-requested-with');
    if (bffHeader !== 'BFF-Client') {
      return NextResponse.json(
        {
          ok: false,
          error: 'درخواست نامعتبر؛ هدر امنیتی لایه BFF تایید نشد.',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = String(body.action || '');
    const ipAddress = getClientIp(req);
    const { actorUid } = await resolveBffActorUid(
      req,
      body.actorUid,
      'GUEST-CHECKOUT-CLIENT'
    );
    const sessionKey = String(body.sessionKey || 'GUEST-CART-1404-001');

    if (action === 'ADD_OR_UPDATE_ITEM') {
      const result = await addOrUpdateGuestCartItemWithSilentReservation({
        sessionKey,
        variantId: Number(body.variantId),
        warehouseId: Number(body.warehouseId),
        quantityDelta: Number(body.quantityDelta),
        actorUid,
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        result,
        messageFa:
          Number(body.quantityDelta) > 0
            ? 'کالا با قفل تراکنشی ۳۰ دقیقه‌ای (SELECT FOR UPDATE) به‌صورت بی‌سروصدا رزرو و در صف BullMQ زمان‌بندی شد.'
            : 'تعداد کالا در سبد کاهش یافت و موجودی متناظر به انبار بازگردانده شد.',
        snapshot,
      });
    }

    if (action === 'MERGE_WITH_OTP') {
      const result = await mergeGuestCartWithOtpCheckout({
        sessionKey,
        phoneRaw: String(body.phone || ''),
        otpCodeRaw: String(body.otpCode || ''),
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        result,
        messageFa: result.messageFa,
        snapshot,
      });
    }

    if (action === 'APPLY_DISCOUNT') {
      const result = await applyDiscountCodeWithMaxWinsRule({
        sessionKey,
        candidateCodeRaw: String(body.discountCode || ''),
        forceReplace: Boolean(body.forceReplace),
        actorUid,
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        result,
        messageFa: result.explanationFa,
        snapshot,
      });
    }

    if (action === 'TRIGGER_BULLMQ_EXPIRY') {
      const result = await triggerBullMq30MinExpirySimulation({
        sessionKey,
        actorUid,
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        result,
        messageFa: result.messageFa,
        snapshot,
      });
    }

    if (action === 'REVALIDATE_ABANDONED_CART') {
      const result = await revalidateAndRestoreAbandonedCart({
        sessionKey,
        actorUid,
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        result,
        messageFa: result.messageFa,
        snapshot,
      });
    }

    return NextResponse.json(
      {
        ok: false,
        error: `عملیات سبد خرید فصل ۵ نامعتبر است: ${action}`,
      },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    const message =
      error instanceof Error
        ? error.message
        : 'خطای داخلی در پردازش سبد خرید و صف رزرو فصل ۵.';
    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 400 }
    );
  }
}
