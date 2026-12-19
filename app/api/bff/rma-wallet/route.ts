import { NextRequest, NextResponse } from 'next/server';
import { getChapterOneFoundationSnapshot } from '../../../../src/db/queries.ts';
import {
  createRmaRequestByCustomer,
  inspectRmaParcelInWarehouse,
  issueRmaCodeBySupportAdmin,
  requestOrSettleWalletWithdrawal,
  runJustInTimeApiIrVerification,
  settleRmaRefundAndNotify,
  spendWalletBalanceOnCart,
  submitRmaTrackingOrSimulate72hExpiry,
} from '../../../../src/db/chapter7-queries.ts';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  requireBffUserActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import { verifyBffSessionCookieValue } from '../../../../lib/security/rbac-and-storage.ts';
import {
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';

/**
 * لایه BFF فصل ۷ — چرخه ۵ مرحله‌ای مرجوعی کالا (RMA)، دفتر کل کیف پول داخلی و احراز هویت مقطعی api.ir
 */
export async function POST(req: NextRequest) {
  try {
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: csrf.reasonFa || 'دسترسی مستقیم مجاز نیست.',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = String(body.action || '');
    const ipAddress = extractTrustedClientIp(req);
    const customerActions = [
      'CREATE_RMA_REQUEST',
      'SUBMIT_RMA_TRACKING',
      'SPEND_WALLET_ON_CART',
      'REQUEST_WALLET_WITHDRAWAL',
    ];
    let actorUid: string;
    let authenticatedUserId: number | null = null;
    let authenticatedUserPhone: string | null = null;
    let authenticatedUserName: string | null = null;
    if (customerActions.includes(action)) {
      const user = await requireBffUserActor(req);
      if (action === 'CREATE_RMA_REQUEST' && process.env.NODE_ENV === 'production' && !user.phone) {
        throw new BffAuthenticationError('شماره تلفن تاییدشده‌ای برای حساب فعلی ثبت نشده است.', 403);
      }
      actorUid = user.actorUid;
      authenticatedUserId = user.userId;
      authenticatedUserPhone = user.phone;
      authenticatedUserName = user.fullNameFa;
    } else {
      const permissionByAction: Record<string, string> = {
        ISSUE_RMA_CODE: 'MODERATE_REVIEWS_RMA',
        SIMULATE_RMA_72H_EXPIRY: 'MANAGE_SYSTEM',
        INSPECT_RMA_WAREHOUSE: 'WAREHOUSE_STOCK_OP',
        SETTLE_RMA_REFUND: 'SETTLE_RMA_WALLET',
        VERIFY_API_IR: 'SETTLE_RMA_WALLET',
        SETTLE_WALLET_WITHDRAWAL: 'SETTLE_RMA_WALLET',
        REJECT_WALLET_WITHDRAWAL: 'SETTLE_RMA_WALLET',
      };
      const permission = permissionByAction[action];
      if (!permission) {
        return NextResponse.json({ ok: false, error: 'عملیات درخواستی فصل ۷ نامعتبر است.' }, { status: 400 });
      }
      actorUid = (await requireBffStaffActor(req, permission)).actorUid;
    }

    if (action === 'CREATE_RMA_REQUEST') {
      const reasonRaw = String(body.reasonCode || 'TECHNICAL_DEFECT');
      const reasonCode =
        reasonRaw === 'WRONG_ITEM'
          ? 'WRONG_ITEM'
          : reasonRaw === 'PHYSICAL_DAMAGE'
            ? 'PHYSICAL_DAMAGE'
            : reasonRaw === 'CUSTOMER_REMORSE'
              ? 'CUSTOMER_REMORSE'
              : 'TECHNICAL_DEFECT';

      const result = await createRmaRequestByCustomer({
        orderNumber: String(body.orderNumber || ''),
        userId: authenticatedUserId ?? undefined,
        customerNameFa: authenticatedUserName || String(body.customerNameFa || 'خریدار فروشگاه'),
        customerPhoneRaw: authenticatedUserPhone || String(body.customerPhoneRaw || ''),
        variantId: Number(body.variantId || 1),
        warehouseId: Number(body.warehouseId || 1),
        serialCode: body.serialCode ? String(body.serialCode) : undefined,
        quantity: Number(body.quantity || 1),
        reasonCode,
        customerNoteFa: String(body.customerNoteFa || ''),
        evidenceFiles: Array.isArray(body.evidenceFiles)
          ? body.evidenceFiles
          : [],
        refundMethod: body.refundMethod === 'BANK_CARD' ? 'BANK_CARD' : 'WALLET',
        refundCardNumberRaw: body.refundCardNumberRaw
          ? String(body.refundCardNumberRaw)
          : undefined,
        refundShebaNumberRaw: body.refundShebaNumberRaw
          ? String(body.refundShebaNumberRaw)
          : undefined,
        actorUid,
        ipAddress,
      });

      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
      });
    }

    if (action === 'ISSUE_RMA_CODE') {
      const result = await issueRmaCodeBySupportAdmin({
        rmaRequestId: Number(body.rmaRequestId),
        decision:
          body.decision === 'REJECT' ? 'REJECT' : 'APPROVE_ISSUE_RMA',
        actorUid,
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
    }

    if (action === 'SUBMIT_RMA_TRACKING' || action === 'SIMULATE_RMA_72H_EXPIRY') {
      const carrierRaw = String(body.returnCarrier || 'POST');
      const returnCarrier =
        carrierRaw === 'TIPAX'
          ? 'TIPAX'
          : carrierRaw === 'MASHHAD_COURIER'
            ? 'MASHHAD_COURIER'
            : 'POST';

      const result = await submitRmaTrackingOrSimulate72hExpiry({
        rmaRequestId: Number(body.rmaRequestId),
        requestingUserId: action === 'SUBMIT_RMA_TRACKING' ? authenticatedUserId ?? undefined : undefined,
        mode:
          action === 'SIMULATE_RMA_72H_EXPIRY'
            ? 'SIMULATE_72H_EXPIRY'
            : 'SUBMIT_TRACKING',
        returnCarrier,
        returnTrackingCodeRaw: body.returnTrackingCodeRaw
          ? String(body.returnTrackingCodeRaw)
          : undefined,
        returnReceiptRef: body.returnReceiptRef
          ? String(body.returnReceiptRef)
          : undefined,
        actorUid,
        ipAddress,
      });
      if (action === 'SUBMIT_RMA_TRACKING') {
        return NextResponse.json({ ok: true, action, result, message: result.messageFa });
      }
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({ ok: true, action, result, message: result.messageFa, snapshot });
    }

    if (action === 'INSPECT_RMA_WAREHOUSE') {
      const result = await inspectRmaParcelInWarehouse({
        rmaRequestId: Number(body.rmaRequestId),
        inspectionOutcome:
          body.inspectionOutcome === 'DAMAGED_QUARANTINE'
            ? 'DAMAGED_QUARANTINE'
            : 'RESTOCK_SELLABLE',
        inspectionNoteFa: String(body.inspectionNoteFa || ''),
        actorUid,
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
    }

    if (action === 'SETTLE_RMA_REFUND') {
      await requireBffStaffActor(req, 'SETTLE_RMA_WALLET');
      const result = await settleRmaRefundAndNotify({
        rmaRequestId: Number(body.rmaRequestId),
        apiIrVerificationId: body.apiIrVerificationId
          ? Number(body.apiIrVerificationId)
          : undefined,
        actorUid,
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
    }

    if (action === 'VERIFY_API_IR') {
      const simModeRaw = String(body.simulationMode || 'AUTO_OR_MATCH');
      const simulationMode =
        simModeRaw === 'SIMULATE_MISMATCH'
          ? 'SIMULATE_MISMATCH'
          : simModeRaw === 'SIMULATE_MATCH'
            ? 'SIMULATE_MATCH'
            : 'AUTO_OR_MATCH';

      const result = await runJustInTimeApiIrVerification({
        userId: body.userId ? Number(body.userId) : undefined,
        phoneRaw: String(body.phoneRaw || ''),
        nationalCodeRaw: String(body.nationalCodeRaw || ''),
        cardNumberRaw: String(body.cardNumberRaw || ''),
        shebaNumberRaw: String(body.shebaNumberRaw || ''),
        simulationMode,
        actorUid,
        ipAddress,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
    }

    if (action === 'SPEND_WALLET_ON_CART') {
      if (!authenticatedUserId) {
        throw new BffAuthenticationError(
          'برای استفاده از کیف پول باید حساب کاربری معتبر و ثبت‌شده داشته باشید.',
          401
        );
      }
      const verifiedGuestCookie = verifyBffSessionCookieValue(
        req.cookies.get('fg_guest_cart')?.value,
        'guest_cart'
      );
      const requestedKey = String(body.sessionKey || '').trim();
      const effectiveSessionKey =
        process.env.NODE_ENV !== 'production' && requestedKey
          ? requestedKey
          : verifiedGuestCookie || requestedKey;
      if (!effectiveSessionKey) {
        return NextResponse.json(
          { ok: false, error: 'شناسه سبد خرید معتبر ارسال نشده است.' },
          { status: 400 }
        );
      }
      const result = await spendWalletBalanceOnCart({
        userId: authenticatedUserId,
        sessionKey: effectiveSessionKey,
        verifiedGuestSessionKey: verifiedGuestCookie,
        amountToman: Number(body.amountToman || 0),
        actorUid,
        ipAddress,
      });
      return NextResponse.json({ ok: true, action, result, message: result.messageFa });
    }

    if (
      action === 'REQUEST_WALLET_WITHDRAWAL' ||
      action === 'SETTLE_WALLET_WITHDRAWAL' ||
      action === 'REJECT_WALLET_WITHDRAWAL'
    ) {
      if (action !== 'REQUEST_WALLET_WITHDRAWAL') {
        await requireBffStaffActor(req, 'SETTLE_RMA_WALLET');
      }
      const mode =
        action === 'SETTLE_WALLET_WITHDRAWAL'
          ? 'SETTLE_WITHDRAWAL'
          : action === 'REJECT_WALLET_WITHDRAWAL'
            ? 'REJECT_WITHDRAWAL'
            : 'REQUEST_WITHDRAWAL';

      if (action === 'REQUEST_WALLET_WITHDRAWAL' && !authenticatedUserId) {
        throw new BffAuthenticationError(
          'برای ثبت درخواست برداشت از کیف پول باید وارد حساب کاربری معتبر شوید.',
          401
        );
      }
      const result = await requestOrSettleWalletWithdrawal({
        mode,
        userId:
          action === 'REQUEST_WALLET_WITHDRAWAL'
            ? authenticatedUserId ?? undefined
            : body.userId
              ? Number(body.userId)
              : undefined,
        amountToman: body.amountToman ? Number(body.amountToman) : undefined,
        cardNumberRaw: body.cardNumberRaw
          ? String(body.cardNumberRaw)
          : undefined,
        shebaNumberRaw: body.shebaNumberRaw
          ? String(body.shebaNumberRaw)
          : undefined,
        walletTransactionId: body.walletTransactionId
          ? Number(body.walletTransactionId)
          : undefined,
        actorUid,
        ipAddress,
      });
      if (action === 'REQUEST_WALLET_WITHDRAWAL') {
        return NextResponse.json({ ok: true, action, result, message: result.messageFa });
      }
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({ ok: true, action, result, message: result.messageFa, snapshot });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات درخواستی فصل ۷ نامعتبر است.' },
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
      'خطای داخلی در لایه BFF مرجوعی، کیف پول و api.ir فصل ۷.'
    );
    return NextResponse.json(
      { ok: false, error: message },
      { status: message.includes('403') ? 403 : 400 }
    );
  }
}
