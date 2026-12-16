import { NextRequest, NextResponse } from 'next/server';
import {
  addMatrixVariantToProduct,
  getChapterOneFoundationSnapshot,
  submitPriceInquiryRequest,
} from '../../../../src/db/queries.ts';
import {
  BffAuthenticationError,
  requireBffStaffActor,
} from '../../../../lib/security/bff-actor.ts';
import { readJsonRequest } from '../../../../lib/validators/api-request.ts';
import { catalogRequestSchema } from '../../../../lib/validators/bff-input-schemas.ts';

export async function POST(req: NextRequest) {
  try {
    const requestedWith = req.headers.get('x-requested-with');
    if (requestedWith !== 'BFF-Client') {
      return NextResponse.json(
        { ok: false, error: 'هدر امنیتی X-Requested-With لایه BFF الزامی است.' },
        { status: 403 }
      );
    }

    const { actorUid } = await requireBffStaffActor(req, 'EDIT_CATALOG');
    const parsedBody = await readJsonRequest(req, catalogRequestSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data;
    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

    if (body.action === 'SUBMIT_PRICE_INQUIRY') {
      const createdInquiry = await submitPriceInquiryRequest({
        productId: body.productId,
        customerNameFa: body.customerNameFa,
        rawPhone: body.phone,
        companyNameFa: body.companyNameFa,
        requestedQty: body.requestedQty,
        projectNoteFa: body.projectNoteFa,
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
        productId: body.productId,
        sku: body.sku,
        colorFa: body.colorFa,
        sizeOrModelFa: body.sizeOrModelFa,
        warrantyFa: body.warrantyFa,
        priceToman: body.priceToman,
        b2bPriceToman: body.b2bPriceToman,
        warehouseId: body.warehouseId,
        initialOnHand: body.initialOnHand,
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
