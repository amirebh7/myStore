export interface AdminNavItem {
  id: string;
  title: string;
  description: string;
  keywords: string;
}

export interface AdminNavGroup {
  id: string;
  title: string;
  isTechnical?: boolean;
  items: readonly AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    id: 'dashboard',
    title: 'پیشخوان',
    items: [
      {
        id: 'overview',
        title: 'نمای کلی مدیریت',
        description: 'خلاصه وضعیت فروشگاه و دسترسی سریع به تمام بخش‌ها',
        keywords: 'پیشخوان داشبورد خانه overview',
      },
    ],
  },
  {
    id: 'catalog',
    title: 'فروشگاه و کاتالوگ',
    items: [
      {
        id: 'categories',
        title: 'مدیریت دسته‌بندی‌ها',
        description: 'ایجاد و ویرایش دسته‌های اصلی و زیرشاخه‌ها',
        keywords: 'دسته دسته‌بندی شاخه کاتالوگ categories',
      },
      {
        id: 'chapter-3-hub',
        title: 'محصولات و تنوع کالا',
        description: 'مدیریت کالاها، رنگ/مدل، کاتالوگ PDF و استعلام قیمت',
        keywords: 'محصول کالا تنوع کاتالوگ استعلام قیمت product sku',
      },
      {
        id: 'storefront',
        title: 'ویترین و مقایسه کالا',
        description: 'پیش‌نمایش ویترین، مقایسه فنی محصولات و ساختار صفحه اول',
        keywords: 'ویترین مقایسه storefront hero',
      },
      {
        id: 'chapter-9-hub',
        title: 'محتوا، نظرات و سئو',
        description: 'تایید نظرات خریداران، وبلاگ سئو و خروجی ترب/ایمالز',
        keywords: 'محتوا نظر دیدگاه وبلاگ سئو ترب ایمالز seo blog reviews',
      },
    ],
  },
  {
    id: 'orders-warehouse',
    title: 'سفارش، ارسال و انبار',
    items: [
      {
        id: 'chapter-8-hub',
        title: 'سفارش‌ها و چاپ A5/A4',
        description: 'گزارش فروش شمسی، طراحی لیبل ارسال و خروجی Excel/PDF',
        keywords: 'سفارش چاپ فاکتور لیبل گزارش اکسل پی‌دی‌اف order print',
      },
      {
        id: 'chapter-5-hub',
        title: 'سبد خرید و کد تخفیف',
        description: 'مدیریت رزرو ۳۰ دقیقه‌ای سبد، تخفیف‌ها و ادغام سبد',
        keywords: 'سبد خرید کد تخفیف کوپن رزرو cart discount',
      },
      {
        id: 'chapter-6-hub',
        title: 'ارسال و درگاه پرداخت',
        description: 'تعرفه پست و تیپاکس، پیک شهری مشهد، شاپرک و پیامک',
        keywords: 'ارسال پست تیپاکس پیک پرداخت شاپرک پیامک shipping payment',
      },
      {
        id: 'chapter-7-hub',
        title: 'مرجوعی و کیف پول',
        description: 'پرونده‌های مرجوعی ۵ مرحله‌ای، تراکنش کیف پول و احراز هویت',
        keywords: 'مرجوعی کیف پول واریز برداشت کارشناسی rma wallet',
      },
      {
        id: 'chapter-4-hub',
        title: 'انبار، بارکد و گارانتی',
        description: 'موجودی چندانباری، انتقال بین انبار، سریال و کارت گارانتی',
        keywords: 'انبار موجودی بارکد سریال گارانتی انتقال warehouse stock',
      },
    ],
  },
  {
    id: 'finance-pricing',
    title: 'مالی، قیمت‌گذاری و مالیات',
    items: [
      {
        id: 'currency-pricing-hub',
        title: 'موتور قیمت‌گذاری ارزی',
        description: 'تبدیل نرخ ارز، رندسازی هوشمند، قفل کف سود و ربات تلگرام',
        keywords: 'ارز دلار قیمت‌گذاری تلگرام رند سود pricing currency',
      },
      {
        id: 'competitor-repricing-hub',
        title: 'پایش و تنظیم قیمت رقبا',
        description: 'رصد قیمت ترب/ایمالز و تنظیم خودکار با حفظ کف حاشیه سود',
        keywords: 'رقبا ترب ایمالز قیمت‌گذاری خودکار repricing',
      },
      {
        id: 'accounting-hub',
        title: 'حسابداری و سود/زیان',
        description: 'بهای تمام‌شده، سربار، دفتر سود سفارش‌ها و خروجی اکسل',
        keywords: 'حسابداری سود زیان هزینه سربار مالی accounting',
      },
      {
        id: 'tax-shipping-hub',
        title: 'مالیات مودیان و برچسب پست',
        description: 'صورتحساب رسمی مودیان (SSTID) و لیبل پستی A5',
        keywords: 'مالیات مودیان فاکتور رسمی ارزش افزوده پست tax moadian',
      },
    ],
  },
  {
    id: 'growth-marketplace',
    title: 'بازارگاه، سازمانی و رشد',
    items: [
      {
        id: 'crm-marketing-hub',
        title: 'باشگاه مشتریان و پیامک',
        description: 'تحلیل RFM، اطلاع‌رسانی موجودی، پیامک خودکار و کمپین‌ها',
        keywords: 'مشتریان باشگاه پیامک کمپین لندینگ crm marketing rfm',
      },
      {
        id: 'b2b-bnpl-hub',
        title: 'فروش عمده (B2B) و اقساط',
        description: 'همکاران تجاری، قیمت پلکانی، پیش‌فاکتور، باندل و خرید اعتباری',
        keywords: 'عمده همکار پیش‌فاکتور باندل اقساط اعتباری b2b bnpl',
      },
      {
        id: 'marketplace-hub',
        title: 'دیجی‌کالا و باسلام',
        description: 'همگام‌سازی موجودی، سفارش‌های بازارگاه و تسویه‌حساب',
        keywords: 'دیجی‌کالا باسلام مارکت‌پلیس بازارگاه marketplace',
      },
      {
        id: 'ecosystem-hub',
        title: 'چندفروشندگی و همکاری',
        description: 'تایید فروشندگان، نرخ کمیسیون، تسویه و لینک همکاری در فروش',
        keywords: 'فروشنده کمیسیون همکاری افیلیت اپلیکیشن ecosystem affiliate',
      },
    ],
  },
  {
    id: 'system',
    title: 'کاربران و تنظیمات سیستم',
    items: [
      {
        id: 'chapter-2-hub',
        title: 'کاربران، نقش‌ها و نشست‌ها',
        description: 'مدیریت نقش‌های ۸گانه RBAC، کدهای OTP و فضای ذخیره رسانه',
        keywords: 'کاربران دسترسی نقش ادمین نشست رسانه فایل rbac users media',
      },
      {
        id: 'launch-ops',
        title: 'تنظیمات سایت و پشتیبان‌گیری',
        description: 'نمادها، صفحات قانونی، بکاپ رمزنگاری‌شده و تست فشار',
        keywords: 'تنظیمات اینماد بکاپ پشتیبان امنیت قوانین backup settings',
      },
    ],
  },
  {
    id: 'developer-tools',
    title: 'ابزارهای فنی و دیباگ',
    isTechnical: true,
    items: [
      {
        id: 'zod-lab',
        title: 'بررسی اعتبار کد ملی و شبا',
        description: 'تست الگوریتم‌های Mod-11، شبا و شماره موبایل ایران',
        keywords: 'کد ملی شبا موبایل اعتبارسنجی zod validator',
      },
      {
        id: 'schema-inspector',
        title: 'بازرس ساختار پایگاه داده',
        description: 'وضعیت مدل‌ها و رزروهای دیتابیس',
        keywords: 'اسکیما دیتابیس جدول ساختار schema database',
      },
      {
        id: 'roadmap',
        title: 'نقشهٔ راه و ماژول‌ها',
        description: 'فهرست وضعیت تکمیل ماژول‌های سامانه',
        keywords: 'نقشه راه ماژول roadmap',
      },
    ],
  },
] as const;

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap(
  (g) => g.items
);

export function findAdminNavSection(sectionId: string): {
  group: AdminNavGroup;
  item: AdminNavItem;
} | null {
  for (const group of ADMIN_NAV_GROUPS) {
    const item = group.items.find((i) => i.id === sectionId);
    if (item) {
      return { group, item };
    }
  }
  return null;
}
