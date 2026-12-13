import { NextRequest, NextResponse } from 'next/server';
import {
  calculateShippingQuotesForCart,
  getChapterOneFoundationSnapshot,
  initiateShaparakGatewayTransaction,
  simulateShaparakGatewayCallback,
  triggerThreeStageShipmentSms,
  updateShippingLogisticsConfig,
} from '../../../../src/db/queries.ts';
import {
  BffAuthenticationError,
  resolveBffActorUid,
} from '../../../../lib/security/bff-actor.ts';

/**
 * لایه BFF فصل ۶ — محاسبه‌گر هوشمند هزینه ارسال پست/تیپاکس (+ درصد حاشیه اضافه ادمین)،
 * پیک موتوری سریع شهری مشهد، ارسال رایگان شرطی، آداپتور چنددرگاهی شاپرکی و موتور پیامک ۳ مرحله‌ای خدماتی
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

    if (action === 'CALCULATE_SHIPPING') {
      const quoteSummary = await calculateShippingQuotesForCart({
        sessionKey: String(body.sessionKey || 'GUEST-CART-1404-001'),
        destinationCityFa: String(body.destinationCityFa || 'مشهد'),
        customLengthCm: body.customLengthCm ? Number(body.customLengthCm) : undefined,
        customWidthCm: body.customWidthCm ? Number(body.customWidthCm) : undefined,
        customHeightCm: body.customHeightCm ? Number(body.customHeightCm) : undefined,
      });
      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        quoteSummary,
        message: `محاسبه هوشمند وزن حجمی و تعرفه پست، تیپاکس (+${quoteSummary.marginPercent}٪) و پیک شهری مشهد برای مقصد «${quoteSummary.destinationCityFa}» انجام شد.`,
        snapshot,
      });
    }

    if (action === 'UPDATE_SHIPPING_CONFIG') {
      const result = await updateShippingLogisticsConfig({
        marginPercent: Number(body.marginPercent ?? 15),
        freeShippingThresholdToman: Number(
          body.freeShippingThresholdToman ?? 18000000
        ),
        mashhadCourierBaseToman: Number(body.mashhadCourierBaseToman ?? 75000),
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

    if (action === 'INITIATE_SHAPARAK_PAYMENT') {
      const result = await initiateShaparakGatewayTransaction({
        sessionKey: String(body.sessionKey || 'GUEST-CART-1404-001'),
        gatewayCode:
          body.gatewayCode === 'SAMAN_SEP'
            ? 'SAMAN_SEP'
            : body.gatewayCode === 'ZARINPAL'
              ? 'ZARINPAL'
              : 'BEHPARDAKHT_MELLAT',
        destinationCityFa: String(body.destinationCityFa || 'مشهد'),
        shippingCarrier:
          body.shippingCarrier === 'POST'
            ? 'POST'
            : body.shippingCarrier === 'TIPAX'
              ? 'TIPAX'
              : 'MASHHAD_COURIER',
        customerPhoneRaw: String(body.customerPhoneRaw || '09121112233'),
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

    if (action === 'SIMULATE_SHAPARAK_CALLBACK') {
      const result = await simulateShaparakGatewayCallback({
        transactionNumber: String(body.transactionNumber || ''),
        outcome:
          body.outcome === 'VERIFY_FAILED' ? 'VERIFY_FAILED' : 'VERIFY_SUCCESS',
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

    if (action === 'TRIGGER_SHIPMENT_STAGE_SMS') {
      const stageRaw = String(body.stage || 'STAGE_2_DISPATCHED');
      const stage =
        stageRaw === 'STAGE_1_PREPARING'
          ? 'STAGE_1_PREPARING'
          : stageRaw === 'STAGE_3_DELIVERED_REVIEW'
            ? 'STAGE_3_DELIVERED_REVIEW'
            : stageRaw === 'EMERGENCY_DELIVERY_ALERT'
              ? 'EMERGENCY_DELIVERY_ALERT'
              : 'STAGE_2_DISPATCHED';

      const result = await triggerThreeStageShipmentSms({
        orderNumber: String(body.orderNumber || 'ORD-1404-1001'),
        recipientPhoneRaw: String(body.recipientPhoneRaw || '09121112233'),
        shippingCarrier:
          body.shippingCarrier === 'POST'
            ? 'POST'
            : body.shippingCarrier === 'MASHHAD_COURIER'
              ? 'MASHHAD_COURIER'
              : 'TIPAX',
        stage,
        customTrackingCode: body.customTrackingCode
          ? String(body.customTrackingCode)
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
      { ok: false, error: 'عملیات درخواستی فصل ۶ نامعتبر است.' },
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
        : 'خطای داخلی در سرور BFF لجستیک و درگاه شاپرکی فصل ۶.';
    return NextResponse.json(
      { ok: false, error: message },
      { status: message.includes('403') ? 403 : 400 }
    );
  }
}
