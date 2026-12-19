import { NextRequest, NextResponse } from 'next/server';
import {
  addOrUpdateGuestCartItemWithSilentReservation,
  applyDiscountCodeWithMaxWinsRule,
  getChapterOneFoundationSnapshot,
  mergeGuestCartWithOtpCheckout,
  revalidateAndRestoreAbandonedCart,
  triggerBullMq30MinExpirySimulation,
} from '../../../../src/db/queries.ts';
import { resolveGuestCartSession } from '../../../../lib/security/guest-cart-session.ts';
import { readJsonRequest } from '../../../../lib/validators/api-request.ts';
import { cartRequestSchema } from '../../../../lib/validators/bff-input-schemas.ts';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  resolveOptionalBffActorUid,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  consumeRateLimit,
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';

export async function POST(req: NextRequest) {
  try {
    // ۱. بررسی چندلایه هدر امنیتی لایه BFF (جلوگیری از CSRF)
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: csrf.reasonFa || 'درخواست نامعتبر؛ هدر امنیتی لایه BFF تایید نشد.',
        },
        { status: 403 }
      );
    }

    const parsedBody = await readJsonRequest(req, cartRequestSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data;
    // Accept the two legacy storefront action names while routing them through the
    // same validated reservation operation as the cart workspace.
    const action = body.action === 'ADD_ITEM' || body.action === 'RESERVE_ITEM'
      ? 'ADD_OR_UPDATE_ITEM'
      : body.action;
    const ipAddress = extractTrustedClientIp(req);
    const rateCheck = consumeRateLimit({
      bucket: 'bff-cart-ip',
      key: ipAddress,
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { ok: false, error: 'تعداد درخواست‌های سبد خرید بیش از حد مجاز است.' },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfterSeconds) } }
      );
    }
    const identity = await resolveOptionalBffActorUid(req);
    const actorUid = identity.actorUid;
    let includeAdminSnapshot = identity.authSource === 'PREVIEW_CONSOLE';
    if (identity.authSource !== 'ANONYMOUS' && !includeAdminSnapshot) {
      try {
        await requireBffStaffActor(req);
        includeAdminSnapshot = true;
      } catch (error) {
        if (!(error instanceof BffAuthenticationError && error.statusCode === 403)) {
          throw error;
        }
      }
    }
    if (action === 'TRIGGER_BULLMQ_EXPIRY' || action === 'REVALIDATE_ABANDONED_CART') {
      const staffActor = await requireBffStaffActor(req, 'MANAGE_SYSTEM');
      if (staffActor.actorUid !== actorUid) {
        throw new BffAuthenticationError('شناسه عامل نشست با عامل عملیات سازگار نیست.', 401);
      }
    }
    const requestedSessionKey = String(body.sessionKey || 'GUEST-CART-1404-001');
    const adminCartAction = action === 'TRIGGER_BULLMQ_EXPIRY' || action === 'REVALIDATE_ABANDONED_CART';
    if (
      adminCartAction &&
      (requestedSessionKey.length > 120 || !/^[A-Za-z0-9._:-]+$/.test(requestedSessionKey))
    ) {
      return NextResponse.json({ ok: false, error: 'شناسه نشست سبد نامعتبر است.' }, { status: 400 });
    }
    const guestCartSession = resolveGuestCartSession(
      req,
      body.sessionKey,
      identity.authSource === 'PREVIEW_CONSOLE'
    );
    if (guestCartSession.setCookieHeader && !adminCartAction) {
      const newCartLimit = consumeRateLimit({
        bucket: 'guest-cart-create-ip',
        key: ipAddress,
        limit: 15,
        windowMs: 10 * 60 * 1000,
      });
      if (!newCartLimit.allowed) {
        return NextResponse.json(
          { ok: false, error: 'سقف ایجاد سبد خرید جدید از این IP موقتاً پر شده است.' },
          { status: 429, headers: { 'Retry-After': String(newCartLimit.retryAfterSeconds) } }
        );
      }
    }
    const sessionKey = adminCartAction ? requestedSessionKey : guestCartSession.sessionKey;
    const send = (payload: unknown) => {
      const response = NextResponse.json(payload);
      if (guestCartSession.setCookieHeader) {
        response.headers.set('Set-Cookie', guestCartSession.setCookieHeader);
      }
      return response;
    };

    if (action === 'ADD_OR_UPDATE_ITEM') {
      const quantityDelta = body.action === 'ADD_ITEM'
        ? body.quantity
        : body.action === 'ADD_OR_UPDATE_ITEM' || body.action === 'RESERVE_ITEM'
          ? body.quantityDelta
          : 0;
      const variantId = body.action === 'ADD_ITEM' || body.action === 'ADD_OR_UPDATE_ITEM' || body.action === 'RESERVE_ITEM'
        ? body.variantId
        : 0;
      const warehouseId = body.action === 'ADD_OR_UPDATE_ITEM' || body.action === 'RESERVE_ITEM'
        ? body.warehouseId ?? 1
        : 1;
      if (
        !Number.isSafeInteger(variantId) || variantId < 1 ||
        !Number.isSafeInteger(warehouseId) || warehouseId < 1 ||
        !Number.isSafeInteger(quantityDelta) || quantityDelta === 0 || Math.abs(quantityDelta) > 20
      ) {
        return NextResponse.json({ ok: false, error: 'شناسه کالا، انبار یا تعداد درخواستی نامعتبر است.' }, { status: 400 });
      }
      const result = await addOrUpdateGuestCartItemWithSilentReservation({
        sessionKey,
        variantId,
        warehouseId,
        quantityDelta,
        actorUid,
        ipAddress,
      });
      return send({
        ok: true,
        result,
        messageFa:
          quantityDelta > 0
            ? 'کالا با قفل تراکنشی ۳۰ دقیقه‌ای (SELECT FOR UPDATE) به‌صورت بی‌سروصدا رزرو و در صف BullMQ زمان‌بندی شد.'
            : 'تعداد کالا در سبد کاهش یافت و موجودی متناظر به انبار بازگردانده شد.',
        ...(includeAdminSnapshot ? { snapshot: await getChapterOneFoundationSnapshot() } : {}),
      });
    }

    if (body.action === 'MERGE_WITH_OTP') {
      const result = await mergeGuestCartWithOtpCheckout({
        sessionKey,
        phoneRaw: body.phone || body.phoneRaw || '',
        otpCodeRaw: body.otpCode || body.otpCodeRaw || '',
        ipAddress,
      });
      return send({
        ok: true,
        result,
        messageFa: result.messageFa,
        ...(includeAdminSnapshot ? { snapshot: await getChapterOneFoundationSnapshot() } : {}),
      });
    }

    if (body.action === 'APPLY_DISCOUNT') {
      if (body.forceReplace) {
        const staff = await requireBffStaffActor(req, 'MANAGE_SEO_BLOG');
        if (staff.actorUid !== actorUid) {
          throw new BffAuthenticationError('شناسه عامل نشست با عامل عملیات سازگار نیست.', 401);
        }
        includeAdminSnapshot = true;
      }
      const result = await applyDiscountCodeWithMaxWinsRule({
        sessionKey,
        candidateCodeRaw: body.discountCode || body.candidateCodeRaw || '',
        forceReplace: Boolean(body.forceReplace),
        actorUid,
        ipAddress,
      });
      return send({
        ok: true,
        result,
        messageFa: result.explanationFa,
        ...(includeAdminSnapshot ? { snapshot: await getChapterOneFoundationSnapshot() } : {}),
      });
    }

    if (action === 'TRIGGER_BULLMQ_EXPIRY') {
      const result = await triggerBullMq30MinExpirySimulation({
        sessionKey,
        actorUid,
        ipAddress,
      });
      return send({
        ok: true,
        result,
        messageFa: result.messageFa,
        ...(includeAdminSnapshot ? { snapshot: await getChapterOneFoundationSnapshot() } : {}),
      });
    }

    if (action === 'REVALIDATE_ABANDONED_CART') {
      const result = await revalidateAndRestoreAbandonedCart({
        sessionKey,
        actorUid,
        ipAddress,
      });
      return send({
        ok: true,
        result,
        messageFa: result.messageFa,
        ...(includeAdminSnapshot ? { snapshot: await getChapterOneFoundationSnapshot() } : {}),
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
    const message = sanitizePublicErrorMessage(
      error,
      'خطای داخلی در پردازش سبد خرید و صف رزرو فصل ۵.'
    );
    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 400 }
    );
  }
}
