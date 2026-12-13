import { NextRequest, NextResponse } from 'next/server';
import {
  addMatrixVariantToProduct,
  getChapterOneFoundationSnapshot,
  submitPriceInquiryRequest,
} from '../../../../src/db/queries.ts';
import {
  BffAuthenticationError,
  resolveBffActorUid,
} from '../../../../lib/security/bff-actor.ts';

export async function POST(req: NextRequest) {
  try {
    const requestedWith = req.headers.get('x-requested-with');
    if (requestedWith !== 'BFF-Client') {
      return NextResponse.json(
        { ok: false, error: 'هدر امنیتی X-Requested-With لایه BFF الزامی است.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { actorUid } = await resolveBffActorUid(
      req,
      body.actorUid,
      'CATALOG_MANAGER_01'
    );
    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

    if (body.action === 'SUBMIT_PRICE_INQUIRY') {
      const createdInquiry = await submitPriceInquiryRequest({
        productId: Number(body.productId),
        customerNameFa: String(body.customerNameFa || ''),
        rawPhone: String(body.phone || ''),
        companyNameFa: body.companyNameFa ? String(body.companyNameFa) : undefined,
        requestedQty: Number(body.requestedQty || 1),
        projectNoteFa: body.projectNoteFa ? String(body.projectNoteFa) : undefined,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        createdInquiry,
        data: snapshot,
      });
    }

    if (body.action === 'ADD_MATRIX_VARIANT') {
      const createdVariant = await addMatrixVariantToProduct({
        productId: Number(body.productId),
        sku: String(body.sku || ''),
        colorFa: String(body.colorFa || ''),
        sizeOrModelFa: String(body.sizeOrModelFa || ''),
        warrantyFa: String(body.warrantyFa || ''),
        priceToman: Number(body.priceToman || 0),
        b2bPriceToman: Number(body.b2bPriceToman || 0),
        warehouseId: Number(body.warehouseId || 1),
        initialOnHand: Number(body.initialOnHand || 10),
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        createdVariant,
        data: snapshot,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات کاتالوگ نامعتبر است.' },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'خطا در اجرای عملیات کاتالوگ فصل ۳.',
      },
      { status: 400 }
    );
  }
}
