import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import { auditLogs, categories, products } from '../../../../src/db/schema.ts';
import {
  buildMergedHierarchicalCategories,
  isBuiltInCategory,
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
  action: z.enum(['CREATE_CATEGORY', 'UPDATE_CATEGORY']),
  nameFa: z.string().trim().min(2, 'نام دسته‌بندی باید حداقل ۲ کاراکتر باشد.').max(60),
  slug: z
    .string()
    .trim()
    .min(2, 'شناسه لاتین (Slug) الزامی است.')
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'شناسه لاتین باید فقط شامل حروف کوچک انگلیسی، عدد و خط تیره باشد.'),
  domainType: z.enum(['CONSTRUCTION_TOOLS', 'CAMPING_GEAR']),
  parentSlug: z.string().trim().max(60).default(''),
  iconKey: z
    .enum(['drill', 'laser', 'tent', 'stove', 'backpack', 'lamp', 'wrench', 'generator', 'grid'])
    .default('drill'),
  requiresSerialTracking: z.boolean().default(true),
});

const deleteCategorySchema = z.object({
  action: z.literal('DELETE_CATEGORY'),
  slug: z.string().trim().min(2).max(60),
});

async function verifyAdminRequest(req: NextRequest): Promise<{
  uid: string;
  roles: string[];
}> {
  const cookieVal = req.cookies.get('fg_bff_session')?.value;
  if (process.env.NODE_ENV !== 'production' && cookieVal) {
    const tokenId = verifyBffSessionCookieValue(cookieVal);
    if (tokenId) {
      const previewSess = getPreviewSession(tokenId);
      if (previewSess && hasAdminOrStaffRole(previewSess.roles)) {
        return { uid: previewSess.uid, roles: previewSess.roles };
      }
    }
  }

  const { actorUid, authSource } = await resolveBffActorUid(req, '');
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
    let dbCats: Array<typeof categories.$inferSelect> = [];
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
    const deleteParsed = deleteCategorySchema.safeParse(body);
    if (deleteParsed.success) {
      const { slug } = deleteParsed.data;
      if (isBuiltInCategory(slug)) {
        return NextResponse.json(
          { ok: false, error: 'دسته‌های پیش‌فرض فروشگاه قابل حذف نیستند.' },
          { status: 400 }
        );
      }

      const [target] = await db
        .select()
        .from(categories)
        .where(eq(categories.slug, slug))
        .limit(1);
      if (!target) {
        return NextResponse.json(
          { ok: false, error: 'دسته‌بندی موردنظر پیدا نشد.' },
          { status: 404 }
        );
      }

      const [productUse] = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.categoryId, target.id))
        .limit(1);
      const [childUse] = await db
        .select({ slug: categories.slug })
        .from(categories)
        .where(eq(categories.parentSlug, slug))
        .limit(1);
      if (productUse || childUse) {
        return NextResponse.json(
          {
            ok: false,
            error: productUse
              ? 'این دسته به محصول متصل است؛ ابتدا محصولات را به دستهٔ دیگری منتقل کنید.'
              : 'این دسته زیرشاخه دارد؛ ابتدا زیرشاخه‌ها را منتقل یا حذف کنید.',
          },
          { status: 409 }
        );
      }

      await db.delete(categories).where(eq(categories.slug, slug));
      await db.insert(auditLogs).values({
        actorUid: admin.uid,
        actorRole: admin.roles[0] || 'SUPER_ADMIN',
        action: 'CATEGORY_DELETED',
        entityType: 'CATEGORY',
        entityId: slug,
        diffJson: { nameFa: target.nameFa },
        ipAddress:
          req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1',
      });
      const dbCats = await db.select().from(categories);
      return NextResponse.json({
        ok: true,
        categories: buildMergedHierarchicalCategories(dbCats),
        messageFa: `دستهٔ «${target.nameFa}» حذف شد.`,
      });
    }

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
    const currentDbCategories = await db.select().from(categories);
    const currentCategories = buildMergedHierarchicalCategories(currentDbCategories);
    if (data.parentSlug) {
      const parent = currentCategories.find((category) => category.slug === data.parentSlug);
      if (!parent || parent.slug === data.slug || parent.parentSlug || parent.domainType !== data.domainType) {
        return NextResponse.json(
          { ok: false, error: 'شاخهٔ والد باید یک دستهٔ اصلی در همان حوزه باشد.' },
          { status: 400 }
        );
      }
    }
    if (
      data.parentSlug &&
      currentCategories.some((category) => category.parentSlug === data.slug)
    ) {
      return NextResponse.json(
        { ok: false, error: 'دسته‌ای که زیرشاخه دارد را نمی‌توان به زیرشاخهٔ دستهٔ دیگری تبدیل کرد.' },
        { status: 409 }
      );
    }

    const existingNode = currentCategories.find((category) => category.slug === data.slug);
    const hasChildren = currentCategories.some((category) => category.parentSlug === data.slug);
    if (
      hasChildren &&
      currentCategories.some(
        (category) => category.parentSlug === data.slug && category.domainType !== data.domainType
      )
    ) {
      return NextResponse.json(
        { ok: false, error: 'حوزهٔ دستهٔ اصلی با زیرشاخه‌های آن یکسان نیست.' },
        { status: 409 }
      );
    }

    await db
      .insert(categories)
      .values({
        slug: data.slug,
        nameFa: data.nameFa,
        domainType: data.domainType,
        requiresSerialTracking: data.requiresSerialTracking,
        parentSlug: data.parentSlug || null,
        iconKey: data.iconKey,
        sortOrder: existingNode?.sortOrder ?? currentCategories.length + 1,
      })
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          nameFa: data.nameFa,
          domainType: data.domainType,
          requiresSerialTracking: data.requiresSerialTracking,
          parentSlug: data.parentSlug || null,
          iconKey: data.iconKey,
        },
      });

    await db.insert(auditLogs).values({
      actorUid: admin.uid,
      actorRole: admin.roles[0] || 'SUPER_ADMIN',
      action:
        data.action === 'UPDATE_CATEGORY'
          ? 'CATEGORY_UPDATED'
          : data.parentSlug
            ? 'SUBCATEGORY_CREATED'
            : 'CATEGORY_CREATED',
      entityType: 'CATEGORY',
      entityId: data.slug,
      diffJson: {
        nameFa: data.nameFa,
        parentSlug: data.parentSlug || null,
        iconKey: data.iconKey,
        domainType: data.domainType,
        requiresSerialTracking: data.requiresSerialTracking,
      },
      ipAddress:
        req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1',
    });

    const dbCats = await db.select().from(categories);

    const merged = buildMergedHierarchicalCategories(dbCats);
    return NextResponse.json({
      ok: true,
      createdCategory: merged.find((category) => category.slug === data.slug) || null,
      categories: merged,
      messageFa:
        data.action === 'UPDATE_CATEGORY'
          ? `تغییرات «${data.nameFa}» ذخیره شد.`
          : data.parentSlug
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
          'خطا در ذخیرهٔ دسته‌بندی.'
        ),
      },
      { status: 400 }
    );
  }
}
