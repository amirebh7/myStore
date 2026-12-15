import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { auditLogs, categories } from '../../../../src/db/schema.ts';
import {
  buildMergedHierarchicalCategories,
  registerCustomCategoryNode,
} from '../../../../lib/catalog/storefront-data.ts';
import {
  BffAuthenticationError,
  resolveBffActorUid,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import { verifyBffSessionCookieValue } from '../../../../lib/security/rbac-and-storage.ts';
import {
  getPreviewSession,
  hasAdminOrStaffRole,
} from '../../../../lib/security/session-store.ts';
import { users } from '../../../../src/db/schema.ts';

const createCategorySchema = z.object({
  action: z.literal('CREATE_CATEGORY'),
  nameFa: z.string().trim().min(2, 'نام دسته‌بندی باید حداقل ۲ کاراکتر باشد.').max(60),
  slug: z
    .string()
    .trim()
    .min(2, 'شناسه لاتین (Slug) الزامی است.')
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'شناسه لاتین باید فقط شامل حروف کوچک انگلیسی، عدد و خط تیره باشد.'),
  domainType: z.enum(['CONSTRUCTION_TOOLS', 'CAMPING_GEAR']),
  parentSlug: z.string().trim().nullable().optional(),
  iconKey: z
    .enum(['drill', 'laser', 'tent', 'stove', 'backpack', 'lamp', 'wrench', 'generator', 'grid'])
    .default('drill'),
  requiresSerialTracking: z.boolean().default(true),
});

async function verifyAdminRequest(req: NextRequest): Promise<{
  uid: string;
  roles: string[];
}> {
  const cookieVal = req.cookies.get('fg_bff_session')?.value;
  if (cookieVal) {
    const tokenId = verifyBffSessionCookieValue(cookieVal);
    if (tokenId) {
      const previewSess = getPreviewSession(tokenId);
      if (previewSess && hasAdminOrStaffRole(previewSess.roles)) {
        return { uid: previewSess.uid, roles: previewSess.roles };
      }
    }
  }

  const { actorUid, authSource } = await resolveBffActorUid(req, undefined, '');
  if (!actorUid || authSource === 'PREVIEW_CONSOLE') {
    throw new BffAuthenticationError(
      'برای مدیریت دسته‌بندی‌ها باید با حساب مدیر وارد شوید.',
      401
    );
  }

  try {
    const [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.uid, actorUid))
      .limit(1);
    if (dbUser && hasAdminOrStaffRole(dbUser.roles)) {
      return { uid: dbUser.uid, roles: dbUser.roles };
    }
  } catch {
    // DB unavailable fallback already handled by preview session above
  }

  throw new BffAuthenticationError(
    'حساب شما مجوز مدیریتی برای تغییر دسته‌بندی‌ها را ندارد.',
    403
  );
}

export async function GET() {
  try {
    let dbCats: Array<{
      id: number;
      slug: string;
      nameFa: string;
      domainType: string;
      requiresSerialTracking: boolean;
    }> = [];
    try {
      dbCats = await db.select().from(categories);
    } catch {
      // Graceful preview fallback
    }
    const merged = buildMergedHierarchicalCategories(dbCats);
    return NextResponse.json({
      ok: true,
      categories: merged,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: sanitizePublicErrorMessage(error, 'خطا در دریافت دسته‌بندی‌ها.'),
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const requestedWith = req.headers.get('x-requested-with');
    if (requestedWith !== 'BFF-Client') {
      return NextResponse.json(
        { ok: false, error: 'هدر امنیتی X-Requested-With الزامی است.' },
        { status: 403 }
      );
    }

    const admin = await verifyAdminRequest(req);
    const body = await req.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || 'اطلاعات دسته‌بندی معتبر نیست.',
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const createdNode = registerCustomCategoryNode({
      slug: data.slug,
      nameFa: data.nameFa,
      domainType: data.domainType,
      requiresSerialTracking: data.requiresSerialTracking,
      parentSlug: data.parentSlug || null,
      iconKey: data.iconKey,
    });

    let dbCats: Array<{
      id: number;
      slug: string;
      nameFa: string;
      domainType: string;
      requiresSerialTracking: boolean;
    }> = [];

    try {
      await db
        .insert(categories)
        .values({
          slug: data.slug,
          nameFa: data.nameFa,
          domainType: data.domainType,
          requiresSerialTracking: data.requiresSerialTracking,
        })
        .onConflictDoUpdate({
          target: categories.slug,
          set: {
            nameFa: data.nameFa,
            domainType: data.domainType,
            requiresSerialTracking: data.requiresSerialTracking,
          },
        });

      await db.insert(auditLogs).values({
        actorUid: admin.uid,
        actorRole: admin.roles[0] || 'SUPER_ADMIN',
        action: data.parentSlug ? 'SUBCATEGORY_CREATED' : 'CATEGORY_CREATED',
        entityType: 'CATEGORY',
        entityId: data.slug,
        diffJson: {
          nameFa: data.nameFa,
          parentSlug: data.parentSlug || null,
          iconKey: data.iconKey,
        },
        ipAddress:
          req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1',
      });

      dbCats = await db.select().from(categories);
    } catch {
      // Graceful fallback when Cloud SQL socket is not attached in preview
    }

    const merged = buildMergedHierarchicalCategories(dbCats);
    return NextResponse.json({
      ok: true,
      createdCategory: createdNode,
      categories: merged,
      messageFa: data.parentSlug
        ? `زیرشاخه جدید «${data.nameFa}» با موفقیت ایجاد شد و در منوی فروشگاه فعال گردید.`
        : `دسته‌بندی اصلی «${data.nameFa}» با موفقیت ایجاد شد و در منوی فروشگاه فعال گردید.`,
    });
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
        error: sanitizePublicErrorMessage(
          error,
          'خطا در ایجاد دسته‌بندی جدید.'
        ),
      },
      { status: 400 }
    );
  }
}
