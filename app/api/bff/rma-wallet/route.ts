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
  resolveBffActorUid,
} from '../../../../lib/security/bff-actor.ts';

/**
 * لایه BFF فصل ۷ — چرخه ۵ مرحله‌ای مرجوعی کالا (RMA)، دفتر کل کیف پول داخلی و احراز هویت مقطعی api.ir
 */
export async function POST(req: NextRequest) {
  try {
    const bffHeader = req.headers.get('x-requested-with');
    if (bffHeader !== 'BFF-Client') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'دسترسی مستقیم مجاز نیست؛ درخواست باید از طریق لایه BFF ارسال شود.',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = String(body.action || '');
    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const { actorUid } = await resolveBffActorUid(
      req,
      body.actorUid,
      'STAFF-SUPER-01'
    );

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
        orderNumber: String(body.orderNumber || 'ORD-1404-1001'),
        userId: body.userId ? Number(body.userId) : undefined,
        customerNameFa: String(body.customerNameFa || 'خریدار فروشگاه'),
        customerPhoneRaw: String(body.customerPhoneRaw || '09121112233'),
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

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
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
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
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
      const result = await spendWalletBalanceOnCart({
        userId: Number(body.userId || 1),
        sessionKey: String(body.sessionKey || 'GUEST-CART-1404-001'),
        amountToman: Number(body.amountToman || 0),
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

    if (
      action === 'REQUEST_WALLET_WITHDRAWAL' ||
      action === 'SETTLE_WALLET_WITHDRAWAL' ||
      action === 'REJECT_WALLET_WITHDRAWAL'
    ) {
      const mode =
        action === 'SETTLE_WALLET_WITHDRAWAL'
          ? 'SETTLE_WITHDRAWAL'
          : action === 'REJECT_WALLET_WITHDRAWAL'
            ? 'REJECT_WITHDRAWAL'
            : 'REQUEST_WITHDRAWAL';

      const result = await requestOrSettleWalletWithdrawal({
        mode,
        userId: body.userId ? Number(body.userId) : undefined,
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
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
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
    const message =
      error instanceof Error
        ? error.message
        : 'خطای داخلی در لایه BFF مرجوعی، کیف پول و api.ir فصل ۷.';
    return NextResponse.json(
      { ok: false, error: message },
      { status: message.includes('403') ? 403 : 400 }
    );
  }
}
