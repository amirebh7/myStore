export type RoleCode =
  | 'SUPER_ADMIN'
  | 'CONTENT_MANAGER'
  | 'PRICING_MANAGER'
  | 'WAREHOUSE_MANAGER'
  | 'FINANCE_SPECIALIST'
  | 'B2B_MANAGER'
  | 'SUPPORT_RMA_SPECIALIST'
  | 'SEO_MARKETING_SPECIALIST';

export interface RoleDefinition {
  code: RoleCode;
  titleFa: string;
  scopeDescriptionFa: string;
  permissions: string[];
}

/**
 * جدول ۸ نقش رسمی پنل مدیریت (مطابق بخش ۴ سند جامع نیازمندی‌ها)
 */
export const OFFICIAL_RBAC_ROLES: RoleDefinition[] = [
  {
    code: 'SUPER_ADMIN',
    titleFa: 'مدیرکل (Super Admin)',
    scopeDescriptionFa:
      'دسترسی کامل به تمام انبارها، تنظیمات ماژول‌ها، مشاهده کامل Audit Log، مدیریت نقش‌ها و سیاست بکاپ',
    permissions: [
      'MANAGE_SYSTEM',
      'EDIT_CATALOG',
      'APPROVE_TELEGRAM_PRICE',
      'WAREHOUSE_STOCK_OP',
      'SETTLE_RMA_WALLET',
      'APPROVE_B2B_PARTNER',
      'MODERATE_REVIEWS_RMA',
      'MANAGE_SEO_BLOG',
    ],
  },
  {
    code: 'CONTENT_MANAGER',
    titleFa: 'مدیر محتوا و محصول',
    scopeDescriptionFa:
      'تعریف کالا، تنوع‌های ماتریسی، مشخصات فنی، ویدیوی تست/کاتالوگ PDF، دسته‌بندی و فیلترها',
    permissions: ['EDIT_CATALOG'],
  },
  {
    code: 'PRICING_MANAGER',
    titleFa: 'مدیر قیمت‌گذاری و کانال‌ها',
    scopeDescriptionFa:
      'تنظیم نرخ ارز، تایید پیش‌نویس لیست قیمت ربات تلگرام، مدیریت سینک و قیمت دیجی‌کالا/باسلام/ترب',
    permissions: ['APPROVE_TELEGRAM_PRICE'],
  },
  {
    code: 'WAREHOUSE_MANAGER',
    titleFa: 'مدیر انبار (به تفکیک هر انبار)',
    scopeDescriptionFa:
      'مدیریت موجودی صرفاً در انبارهای مجاز تعیین‌شده، ثبت سریال کالا، چاپ دسته‌ای لیبل A5 و تحویل به پست/تیپاکس',
    permissions: ['WAREHOUSE_STOCK_OP'],
  },
  {
    code: 'FINANCE_SPECIALIST',
    titleFa: 'کارشناس مالی و حسابداری',
    scopeDescriptionFa:
      'ثبت قیمت خرید، گزارش سود و زیان میانگین موزون/جایگزینی، تایید تسویه مرجوعی، فاکتور رسمی و کیف پول',
    permissions: ['SETTLE_RMA_WALLET'],
  },
  {
    code: 'B2B_MANAGER',
    titleFa: 'مدیر فروش عمده (B2B)',
    scopeDescriptionFa:
      'تایید مدارک و حساب همکاران، تنظیم سقف تخفیف پلکانی و مدیریت سفارش‌های عمده',
    permissions: ['APPROVE_B2B_PARTNER'],
  },
  {
    code: 'SUPPORT_RMA_SPECIALIST',
    titleFa: 'کارشناس پشتیبانی و مرجوعی (RMA)',
    scopeDescriptionFa:
      'تایید/رد نظرات و پرسش‌وپاسخ، بررسی اولیه درخواست مرجوعی و صدور کد RMA',
    permissions: ['MODERATE_REVIEWS_RMA'],
  },
  {
    code: 'SEO_MARKETING_SPECIALIST',
    titleFa: 'کارشناس سئو و بازاریابی',
    scopeDescriptionFa:
      'مدیریت وبلاگ، متاتگ‌ها، کمپین‌های پیامکی/ایمیلی، کدهای تخفیف و باشگاه مشتریان',
    permissions: ['MANAGE_SEO_BLOG'],
  },
];

export const PERMISSION_ACTIONS: Array<{
  code: string;
  titleFa: string;
  requiresWarehouseCheck: boolean;
}> = [
  {
    code: 'WAREHOUSE_STOCK_OP',
    titleFa: 'ثبت سند انبار، اسکن سریال و چاپ لیبل A5 در انبار انتخابی',
    requiresWarehouseCheck: true,
  },
  {
    code: 'APPROVE_TELEGRAM_PRICE',
    titleFa: 'تایید پیش‌نویس لیست قیمت ارزی ربات تلگرام و انتشار در سایت/ترب',
    requiresWarehouseCheck: false,
  },
  {
    code: 'EDIT_CATALOG',
    titleFa: 'تعریف کالای جدید و آپلود ویدیوی آنباکسینگ / کاتالوگ PDF',
    requiresWarehouseCheck: false,
  },
  {
    code: 'SETTLE_RMA_WALLET',
    titleFa: 'تایید سند مالی عودت وجه مرجوعی و استعلام تطابق شبا با api.ir',
    requiresWarehouseCheck: false,
  },
  {
    code: 'APPROVE_B2B_PARTNER',
    titleFa: 'تایید مدارک همکار B2B و فعال‌سازی سطح قیمت همکاری پلکانی',
    requiresWarehouseCheck: false,
  },
  {
    code: 'MODERATE_REVIEWS_RMA',
    titleFa: 'بررسی عکس‌های مرجوعی مشتری و صدور کد RMA انبار',
    requiresWarehouseCheck: false,
  },
  {
    code: 'MANAGE_SEO_BLOG',
    titleFa: 'انتشار مقاله سئومحور وبلاگ و تنظیم کمپین کد تخفیف بازگشت (RFM)',
    requiresWarehouseCheck: false,
  },
];

/**
 * گارد دسترسی چندنقشی (Multi-Role RBAC) همراه با کنترل انبارهای مجاز برای مدیر انبار
 */
export function evaluateRbacAccess(params: {
  userRoles: string[];
  allowedWarehouseIds: number[];
  permissionCode: string;
  targetWarehouseId?: number | null;
}): {
  allowed: boolean;
  matchedRoles: string[];
  reasonFa: string;
} {
  const { userRoles, allowedWarehouseIds, permissionCode, targetWarehouseId } =
    params;

  if (userRoles.includes('SUPER_ADMIN')) {
    return {
      allowed: true,
      matchedRoles: ['SUPER_ADMIN'],
      reasonFa:
        'دسترسی مجاز: کاربر دارای نقش «مدیرکل (Super Admin)» است و به تمامی بخش‌ها و انبارها دسترسی کامل دارد.',
    };
  }

  const matchingRoles = OFFICIAL_RBAC_ROLES.filter(
    (r) =>
      userRoles.includes(r.code) && r.permissions.includes(permissionCode)
  ).map((r) => r.code);

  if (matchingRoles.length === 0) {
    return {
      allowed: false,
      matchedRoles: [],
      reasonFa: `دسترسی رد شد (403 Forbidden): هیچ‌یک از نقش‌های فعلی کاربر (${
        userRoles.join('، ') || 'بدون نقش'
      }) مجوز اجرای عملیات «${permissionCode}» را ندارد.`,
    };
  }

  if (
    permissionCode === 'WAREHOUSE_STOCK_OP' &&
    typeof targetWarehouseId === 'number'
  ) {
    if (!allowedWarehouseIds.includes(targetWarehouseId)) {
      return {
        allowed: false,
        matchedRoles: matchingRoles,
        reasonFa: `دسترسی انبار رد شد (403 Warehouse Scope): کاربر دارای نقش «مدیر انبار» است اما شناسه انبار #${targetWarehouseId} در لیست انبارهای مجاز او (${
          allowedWarehouseIds.length
            ? allowedWarehouseIds.map((id) => `#${id}`).join('، ')
            : 'هیچ انباری مجاز نیست'
        }) قرار ندارد.`,
      };
    }
    return {
      allowed: true,
      matchedRoles: matchingRoles,
      reasonFa: `دسترسی مجاز: نقش «مدیر انبار» تایید شد و انبار #${targetWarehouseId} در فهرست انبارهای مجاز این کارمند قرار دارد.`,
    };
  }

  return {
    allowed: true,
    matchedRoles: matchingRoles,
    reasonFa: `دسترسی مجاز: عملیات از طریق نقش [${matchingRoles.join(
      ' + '
    )}] تایید گردید.`,
  };
}
