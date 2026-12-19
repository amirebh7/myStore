import { NextRequest, NextResponse } from 'next/server';
import {
  bindSerialToOrderAndWarranty,
  getChapterOneFoundationSnapshot,
  initiateWarehouseTransfer,
  receiveWarehouseTransfer,
  recordStocktakingOrReorderPoint,
  scanInboundSerialToWarehouse,
} from '../../../../src/db/queries.ts';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';

export async function POST(req: NextRequest) {
  try {
    const csrf = verifyBffCsrfHeaders(req);
    if (!csrf.ok) {
      return NextResponse.json(
        { ok: false, error: csrf.reasonFa || 'هدر امنیتی X-Requested-With لایه BFF الزامی است.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = String(body.action || '');
    const scopeWarehouseId =
      action === 'SCAN_INBOUND_SERIAL'
        ? Number(body.warehouseId)
        : action === 'INITIATE_TRANSFER'
          ? Number(body.sourceWarehouseId)
          : undefined;
    const authenticatedStaff = await requireBffStaffActor(
      req,
      'WAREHOUSE_STOCK_OP',
      scopeWarehouseId
    );
    if (action === 'INITIATE_TRANSFER') {
      await requireBffStaffActor(req, 'WAREHOUSE_STOCK_OP', Number(body.targetWarehouseId));
    }
    const actorUid = authenticatedStaff.actorUid;
    const ipAddress = extractTrustedClientIp(req);
    // Never trust the operator ID sent by the browser; use the verified session actor.
    const staffUserId = authenticatedStaff.userId ?? undefined;

    if (body.action === 'SCAN_INBOUND_SERIAL') {
      const createdSerial = await scanInboundSerialToWarehouse({
        rawSerialCode: String(body.serialCode || ''),
        variantId: Number(body.variantId),
        warehouseId: Number(body.warehouseId),
        batchNumber: body.batchNumber ? String(body.batchNumber) : undefined,
        staffUserId,
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        createdSerial,
        data: snapshot,
      });
    }

    if (body.action === 'BIND_SERIAL_TO_ORDER') {
      const boundSerial = await bindSerialToOrderAndWarranty({
        rawSerialCode: String(body.serialCode || ''),
        orderNumber: String(body.orderNumber || 'ORD-1404-1001'),
        warrantyMonths: Number(body.warrantyMonths || 24),
        staffUserId,
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        boundSerial,
        data: snapshot,
      });
    }

    if (body.action === 'INITIATE_TRANSFER') {
      const createdTransfer = await initiateWarehouseTransfer({
        variantId: Number(body.variantId),
        sourceWarehouseId: Number(body.sourceWarehouseId),
        targetWarehouseId: Number(body.targetWarehouseId),
        quantity: Number(body.quantity || 1),
        serialCode: body.serialCode ? String(body.serialCode) : undefined,
        reasonFa: String(body.reasonFa || ''),
        staffUserId,
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        createdTransfer,
        data: snapshot,
      });
    }

    if (body.action === 'RECEIVE_TRANSFER') {
      const completedTransfer = await receiveWarehouseTransfer({
        transferId: Number(body.transferId),
        staffUserId,
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        completedTransfer,
        data: snapshot,
      });
    }

    if (body.action === 'RECORD_STOCKTAKING') {
      const createdAdjustment = await recordStocktakingOrReorderPoint({
        stockId: Number(body.stockId),
        adjustmentType: body.adjustmentType as
          | 'SURPLUS'
          | 'DEFICIT'
          | 'REORDER_THRESHOLD_UPDATE',
        quantityOrThreshold: Number(body.quantityOrThreshold || 1),
        reasonFa: String(body.reasonFa || ''),
        staffUserId,
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        createdAdjustment,
        data: snapshot,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات انبارداری فصل ۴ نامعتبر است.' },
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
      'خطا در اجرای عملیات انبارداری فصل ۴.'
    );
    return NextResponse.json(
      { ok: false, error: message },
      { status: message.includes('403') ? 403 : 400 }
    );
  }
}
