import { NextRequest, NextResponse } from 'next/server';
import {
  getChapterOneFoundationSnapshot,
  updateUserRbacProfile,
} from '../../../../src/db/queries.ts';
import { evaluateRbacAccess } from '../../../../lib/security/rbac-and-storage.ts';
import { adminAuth } from '../../../../src/lib/firebase-admin.ts';

async function resolveActorUid(req: NextRequest, fallback = 'SUPER_ADMIN_CONSOLE') {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.split('Bearer ')[1];
      const decoded = await adminAuth.verifyIdToken(token);
      return decoded.email || decoded.uid;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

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
    const actorUid = await resolveActorUid(req);
    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

    if (body.action === 'UPDATE_USER_RBAC') {
      await updateUserRbacProfile({
        targetUserId: Number(body.targetUserId),
        roles: Array.isArray(body.roles) ? body.roles : ['CUSTOMER'],
        allowedWarehouseIds: Array.isArray(body.allowedWarehouseIds)
          ? body.allowedWarehouseIds.map(Number)
          : [],
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        data: snapshot,
      });
    }

    if (body.action === 'EVALUATE_GUARD') {
      const decision = evaluateRbacAccess({
        userRoles: Array.isArray(body.userRoles) ? body.userRoles : [],
        allowedWarehouseIds: Array.isArray(body.allowedWarehouseIds)
          ? body.allowedWarehouseIds.map(Number)
          : [],
        permissionCode: String(body.permissionCode || ''),
        targetWarehouseId:
          body.targetWarehouseId !== null && body.targetWarehouseId !== undefined
            ? Number(body.targetWarehouseId)
            : null,
      });

      return NextResponse.json({
        ok: true,
        decision,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات RBAC نامعتبر است.' },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'خطا در اجرای عملیات کنترل دسترسی RBAC.',
      },
      { status: 400 }
    );
  }
}
