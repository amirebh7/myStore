import { z } from 'zod';
import {
  normalizePersianDigits,
  validateIranianMobile,
  validateIranianPostalCode,
} from '../validators/iranian-zod.ts';

export type LegalPageSlug =
  | 'about'
  | 'contact'
  | 'terms'
  | 'privacy'
  | 'return-policy';

export const LEGAL_PAGE_SLUGS: LegalPageSlug[] = [
  'about',
  'contact',
  'terms',
  'privacy',
  'return-policy',
];

export interface LegalPageSection {
  headingFa: string;
  bodyFa: string;
  highlightsFa?: string[];
}

export interface LegalPageRecord {
  id?: number;
  slug: LegalPageSlug;
  titleFa: string;
  subtitleFa: string;
  seoDescriptionFa: string;
  effectiveDateFa: string;
  sectionsJson: LegalPageSection[];
  updatedByUid: string;
  updatedAt: string;
}

export interface LaunchSiteSettingsRecord {
  id?: number;
  configKey: string;
  storeBrandFa: string;
  supportPhone: string;
  supportEmail: string;
  supportHoursFa: string;
  storeAddressFa: string;
  storePostalCode: string;
  enamadEnabled: boolean;
  enamadCode: string;
  enamadVerifyUrl: string;
  enamadDomain: string;
  samandehiEnabled: boolean;
  samandehiCode: string;
  samandehiVerifyUrl: string;
  samandehiDomain: string;
  liveChatEnabled: boolean;
  liveChatGreetingFa: string;
  whatsappEnabled: boolean;
  whatsappNumber: string;
  telegramEnabled: boolean;
  telegramHandle: string;
  backupAutoEnabled: boolean;
  backupCronLabelFa: string;
  backupRetentionDays: number;
  backupStorageTarget: 'LOCAL_ENCRYPTED_VOLUME' | 'S3_ENCRYPTED_ARCHIVE';
  updatedByUid: string;
  updatedAt: string;
}

export interface BackupSnapshotRecord {
  id: number;
  backupCode: string;
  storageTarget: string;
  encryptionAlgorithm: string;
  ivHex: string;
  authTagHex: string;
  sha256Checksum: string;
  relativeFileName: string;
  sizeBytes: number;
  tableCountsJson: Record<string, number>;
  triggerSource: string;
  status: string;
  notesFa: string;
  createdByUid: string;
  lastVerifiedAt: string;
  createdAt: string;
}

export interface ConcurrencyTestRunRecord {
  id: number;
  runCode: string;
  variantId: number;
  warehouseId: number;
  sku: string;
  warehouseNameFa: string;
  concurrentBuyers: number;
  initialSellable: number;
  grantedCount: number;
  rejectedCount: number;
  oversellCount: number;
  avgLatencyMs: number;
  peakLatencyMs: number;
  status: string;
  traceSummaryJson: Array<{
    workerIndex: number;
    outcome: 'GRANTED' | 'REJECTED_OUT_OF_STOCK';
    durationMs: number;
  }>;
  actorUid: string;
  createdAt: string;
}

export interface SupportInquiryRecord {
  id: number;
  ticketCode: string;
  customerNameFa: string;
  customerPhone: string;
  channel: string;
  subjectFa: string;
  messageFa: string;
  status: string;
  createdAt: string;
}

export interface ChapterTenLaunchSnapshot {
  settings: LaunchSiteSettingsRecord;
  legalPages: LegalPageRecord[];
  backups: BackupSnapshotRecord[];
  concurrencyRuns: ConcurrencyTestRunRecord[];
  supportInquiries: SupportInquiryRecord[];
}

export function isLegalPageSlug(value: string): value is LegalPageSlug {
  return (LEGAL_PAGE_SLUGS as string[]).includes(value);
}

/**
 * اعتبارسنجی امن لینک‌های بیرونی (فقط HTTPS، مسدودسازی javascript: و data:)
 */
export function sanitizeHttpsUrl(
  rawUrl: string,
  fallbackUrl: string
): { valid: boolean; url: string; reasonFa?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, url: fallbackUrl, reasonFa: 'آدرس اینترنتی نمی‌تواند خالی باشد.' };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        url: fallbackUrl,
        reasonFa: 'برای امنیت نمادهای اعتماد و لینک‌ها، فقط پروتکل امن https:// مجاز است.',
      };
    }
    if (!parsed.hostname || parsed.hostname.includes('..')) {
      return {
        valid: false,
        url: fallbackUrl,
        reasonFa: 'دامنه آدرس اینترنتی نامعتبر است.',
      };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return {
      valid: false,
      url: fallbackUrl,
      reasonFa: 'فرمت آدرس اینترنتی معتبر نیست.',
    };
  }
}

export function buildSafeWhatsAppUrl(rawNumber: string, prefillTextFa?: string): string {
  const digits = normalizePersianDigits(rawNumber).replace(/[^0-9]/g, '');
  let normalizedIntl = digits;
  if (normalizedIntl.startsWith('09') && normalizedIntl.length === 11) {
    normalizedIntl = `98${normalizedIntl.slice(1)}`;
  } else if (normalizedIntl.startsWith('00')) {
    normalizedIntl = normalizedIntl.slice(2);
  }
  if (!normalizedIntl || normalizedIntl.length < 10) {
    normalizedIntl = '989151112233';
  }
  const base = `https://wa.me/${normalizedIntl}`;
  if (!prefillTextFa) return base;
  return `${base}?text=${encodeURIComponent(prefillTextFa)}`;
}

export function buildSafeTelegramUrl(rawHandle: string): string {
  const cleanHandle = rawHandle
    .trim()
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_]/g, '')
    .slice(0, 32);
  return `https://t.me/${cleanHandle || 'foolad_gholleh_support'}`;
}

export function formatBytesFa(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 بایت';
  if (bytes < 1024) return `${bytes} بایت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} کیلوبایت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} مگابایت`;
}

export const launchSettingsUpdateSchema = z.object({
  storeBrandFa: z.string().trim().min(2).max(120),
  supportPhone: z.string().trim().min(7).max(32),
  supportEmail: z.string().trim().email().max(120),
  supportHoursFa: z.string().trim().min(4).max(160),
  storeAddressFa: z.string().trim().min(10).max(350),
  storePostalCode: z.string().trim().refine((val) => validateIranianPostalCode(val).valid, {
    message: 'کد پستی فروشگاه باید ۱۰ رقم معتبر ایرانی باشد.',
  }),
  enamadEnabled: z.boolean(),
  enamadCode: z.string().trim().min(3).max(64),
  enamadVerifyUrl: z.string().trim().max(400),
  enamadDomain: z.string().trim().min(3).max(120),
  samandehiEnabled: z.boolean(),
  samandehiCode: z.string().trim().min(3).max(64),
  samandehiVerifyUrl: z.string().trim().max(400),
  samandehiDomain: z.string().trim().min(3).max(120),
  liveChatEnabled: z.boolean(),
  liveChatGreetingFa: z.string().trim().min(5).max(260),
  whatsappEnabled: z.boolean(),
  whatsappNumber: z.string().trim().min(10).max(24),
  telegramEnabled: z.boolean(),
  telegramHandle: z.string().trim().min(3).max(64),
  backupAutoEnabled: z.boolean(),
  backupCronLabelFa: z.string().trim().min(4).max(120),
  backupRetentionDays: z.number().int().min(3).max(365),
  backupStorageTarget: z.enum(['LOCAL_ENCRYPTED_VOLUME', 'S3_ENCRYPTED_ARCHIVE']),
});

export const legalPageUpdateSchema = z.object({
  slug: z.enum(['about', 'contact', 'terms', 'privacy', 'return-policy']),
  titleFa: z.string().trim().min(3).max(140),
  subtitleFa: z.string().trim().min(5).max(260),
  seoDescriptionFa: z.string().trim().min(10).max(320),
  effectiveDateFa: z.string().trim().min(4).max(40),
  sectionsJson: z
    .array(
      z.object({
        headingFa: z.string().trim().min(2).max(140),
        bodyFa: z.string().trim().min(10).max(2500),
        highlightsFa: z.array(z.string().trim().min(2).max(240)).max(8).optional(),
      })
    )
    .min(1)
    .max(12),
});

export const supportInquiryCreateSchema = z.object({
  customerNameFa: z.string().trim().min(2, 'نام و نام خانوادگی را وارد کنید.').max(100),
  customerPhone: z
    .string()
    .trim()
    .refine((val) => validateIranianMobile(val).valid, {
      message: 'شماره موبایل معتبر ایرانی (09xxxxxxxxx) وارد کنید.',
    }),
  channel: z
    .enum(['CONTACT_FORM', 'LIVE_CHAT_WIDGET', 'WHATSAPP_CALLBACK'])
    .default('CONTACT_FORM'),
  subjectFa: z.string().trim().min(3, 'موضوع پیام حداقل ۳ کاراکتر باشد.').max(140),
  messageFa: z.string().trim().min(8, 'متن پیام حداقل ۸ کاراکتر باشد.').max(1500),
});

export const DEFAULT_LAUNCH_SITE_SETTINGS: LaunchSiteSettingsRecord = {
  configKey: 'DEFAULT_LAUNCH_SETTINGS',
  storeBrandFa: 'فولاد و قله — مرجع تخصصی ابزارآلات ساختمانی و تجهیزات کمپینگ',
  supportPhone: '051-38429000',
  supportEmail: 'support@foolad-gholleh.ir',
  supportHoursFa: 'شنبه تا پنج‌شنبه از ساعت ۸:۳۰ تا ۲۰:۰۰ (پاسخگویی اضطراری پروژه‌ها تا ۲۲:۰۰)',
  storeAddressFa:
    'خراسان رضوی، مشهد، بلوار وکیل‌آباد، پلاک ۴۱۲، مرکز پردازش، انبار مرکزی و نمایشگاه تخصصی فولاد و قله',
  storePostalCode: '9177948115',
  enamadEnabled: true,
  enamadCode: 'ENAMAD-40489215',
  enamadVerifyUrl: 'https://trustseal.enamad.ir/?id=40489215&Code=FG404TRUST',
  enamadDomain: 'foolad-gholleh.ir',
  samandehiEnabled: true,
  samandehiCode: 'SAMANDEHI-9084112',
  samandehiVerifyUrl: 'https://logo.samandehi.ir/Verify.aspx?id=9084112&p=fgshamed',
  samandehiDomain: 'foolad-gholleh.ir',
  liveChatEnabled: true,
  liveChatGreetingFa:
    'سلام! کارشناسان فنی ابزارآلات و تجهیزات کمپینگ فولاد و قله آماده مشاوره تخصصی، استعلام موجودی انبار و پیگیری سفارش شما هستند.',
  whatsappEnabled: true,
  whatsappNumber: '09153842900',
  telegramEnabled: true,
  telegramHandle: '@foolad_gholleh_support',
  backupAutoEnabled: true,
  backupCronLabelFa: 'هر شب ساعت ۰۳:۳۰ بامداد (تهران) + نسخه قبل از تغییرات حساس',
  backupRetentionDays: 30,
  backupStorageTarget: 'LOCAL_ENCRYPTED_VOLUME',
  updatedByUid: 'STAFF-SUPER-01',
  updatedAt: '2025-04-04T08:00:00.000Z',
};

export const DEFAULT_LEGAL_PAGES: Record<LegalPageSlug, LegalPageRecord> = {
  about: {
    slug: 'about',
    titleFa: 'درباره فولاد و قله',
    subtitleFa:
      'تامین مستقیم ابزارآلات صنعتی ساختمانی و تجهیزات حرفه‌ای کمپینگ با ردیابی شماره سریال و گارانتی اصالت',
    seoDescriptionFa:
      'آشنایی با فروشگاه تخصصی فولاد و قله، انبارهای تفکیک‌شده تهران و مشهد، کنترل اصالت با شماره سریال و خدمات فروش B2B.',
    effectiveDateFa: '۱۴۰۴/۰۱/۱۵',
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: '2025-04-04T08:00:00.000Z',
    sectionsJson: [
      {
        headingFa: 'ماموریت و تخصص ما',
        bodyFa:
          'مجموعه «فولاد و قله» با هدف ایجاد شفافیت واقعی در بازار ابزارآلات ساختمانی و تجهیزات کوهنوردی و کمپینگ بنیان‌گذاری شده است. تمامی کالاهای عرضه‌شده پیش از ثبت در کاتالوگ از نظر مشخصات فنی، اصالت برند و کارایی در شرایط سخت کارگاهی و ارتفاعات ارزیابی می‌شوند.',
        highlightsFa: [
          'دو انبار مجزا و هوشمند برای ابزارآلات صنعتی (تهران) و تجهیزات کمپینگ (مشهد)',
          'ثبت شماره سریال یکتا برای ابزارهای برقی و صدور کارت گارانتی دیجیتال هنگام بسته‌بندی',
          'امکان ارسال سریع با پست پیشتاز، تیپاکس و پیک شهری مشهد با کد امنیتی تحویل',
        ],
      },
      {
        headingFa: 'تضمین اصالت و شفافیت قیمت‌گذاری',
        bodyFa:
          'در سامانه فولاد و قله، موجودی انبار به صورت لحظه‌ای مدیریت می‌شود و هر سفارش پس از ثبت، با مکانیزم رزرو اتمیک ۳۰ دقیقه‌ای محافظت می‌گردد تا هیچ‌گونه فروش بیش از موجودی (Oversell) رخ ندهد. همچنین مشتریان سازمانی و پیمانکاران می‌توانند از طریق بخش استعلام قیمت، پیش‌فاکتور رسمی دریافت کنند.',
      },
      {
        headingFa: 'پشتیبانی تخصصی پیش و پس از خرید',
        bodyFa:
          'تیم پشتیبانی ما علاوه بر راهنمایی انتخاب ابزار مناسب پروژه یا سفر، در تمام مراحل ارسال، نصب، گارانتی و در صورت نیاز فرآیند شفاف مرجوعی (RMA) در کنار خریداران است.',
      },
    ],
  },
  contact: {
    slug: 'contact',
    titleFa: 'تماس با ما و پشتیبانی',
    subtitleFa:
      'راه‌های ارتباطی مستقیم با واحد فروش، مشاوره فنی ابزارآلات، پشتیبانی سفارش‌ها و ارسال پیام فوری',
    seoDescriptionFa:
      'شماره تماس، آدرس مرکز پردازش مشهد، ساعات پاسخگویی، واتساپ، تلگرام و فرم ثبت درخواست پشتیبانی فروشگاه فولاد و قله.',
    effectiveDateFa: '۱۴۰۴/۰۱/۱۵',
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: '2025-04-04T08:00:00.000Z',
    sectionsJson: [
      {
        headingFa: 'مرکز پردازش و دفتر مرکزی',
        bodyFa:
          'مشتریان گرامی جهت پیگیری سفارش‌ها، مشاوره تخصصی خرید ابزارآلات صنعتی و تجهیزات کمپینگ، یا هماهنگی خریدهای سازمانی می‌توانند در ساعات کاری با تلفن پشتیبانی تماس بگیرند یا از طریق فرم ثبت پیام در همین صفحه درخواست خود را ثبت کنند تا کد رهگیری پشتیبانی دریافت نمایند.',
        highlightsFa: [
          'پاسخگویی تلفنی و چت آنلاین: شنبه تا پنج‌شنبه، ۸:۳۰ تا ۲۰:۰۰',
          'امکان هماهنگی تحویل فوری با پیک شهری در محدوده کلان‌شهر مشهد',
          'پشتیبانی ویژه مرجوعی (RMA) و پیگیری کد رهگیری پستی و تیپاکس',
        ],
      },
      {
        headingFa: 'ارتباط سریع از طریق پیام‌رسان‌ها',
        bodyFa:
          'برای ارسال تصویر یا ویدیوی کارکرد ابزار، استعلام سریع موجودی عمده یا دریافت کاتالوگ فنی PDF می‌توانید از دکمه‌های رسمی واتساپ و تلگرام پشتیبانی که در پایین صفحه و ویجت شناور قرار گرفته‌اند استفاده نمایید.',
      },
    ],
  },
  terms: {
    slug: 'terms',
    titleFa: 'قوانین و مقررات استفاده از سامانه',
    subtitleFa:
      'ضوابط رسمی ثبت سفارش، رزرو ۳۰ دقیقه‌ای سبد خرید، پرداخت شاپرکی، ارسال و گارانتی محصولات',
    seoDescriptionFa:
      'قوانین و مقررات خرید از فروشگاه اینترنتی فولاد و قله مطابق ضوابط تجارت الکترونیک ایران و نماد اعتماد الکترونیکی.',
    effectiveDateFa: '۱۴۰۴/۰۱/۱۵',
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: '2025-04-04T08:00:00.000Z',
    sectionsJson: [
      {
        headingFa: '۱. ثبت سفارش و رزرو ۳۰ دقیقه‌ای موجودی',
        bodyFa:
          'ثبت کالا در سبد خرید و ورود به مرحله تسویه به معنای رزرو موقت کالا به مدت دقیقاً ۳۰ دقیقه است. چنانچه پرداخت بانکی در بازه ۳۰ دقیقه‌ای تکمیل نشود، سیستم به صورت خودکار رزرو را آزاد کرده و موجودی به انبار بازمی‌گردد. قیمت نهایی سفارش مطابق مبلغ ثبت‌شده در لحظه صدور فاکتور قطعی خواهد بود.',
      },
      {
        headingFa: '۲. احراز هویت و مسئولیت اطلاعات گیرنده',
        bodyFa:
          'ورود به حساب کاربری از طریق کد تایید یک‌بارمصرف (OTP) پیامکی انجام می‌شود. مشتری موظف است نام کامل، شماره موبایل در دسترس، نشانی دقیق و کد پستی ۱۰ رقمی صحیح را ثبت نماید. در صورت بروز خطا در آدرس یا کد پستی، مسئولیت تاخیر یا هزینه ارسال مجدد بر عهده خریدار است.',
        highlightsFa: [
          'تطابق شماره موبایل، کد ملی و شماره شبا در زمان عودت وجه بانکی الزامی است.',
          'برای مرسولات باارزش، کد تحویل امنیتی ۴ رقمی از طریق پیامک ارسال می‌شود.',
        ],
      },
      {
        headingFa: '۳. ارسال مرسولات و تحویل فیزیکی',
        bodyFa:
          'ارسال سفارش‌ها از طریق پست پیشتاز، تیپاکس و برای شهر مشهد از طریق پیک شهری انجام می‌شود. خریدار موظف است هنگام تحویل بسته از مامور ارسال، سلامت ظاهری بسته‌بندی و پلمپ امنیتی را بررسی کرده و در صورت مشاهده آسیب‌دیدگی فیزیکی، موضوع را در صورت‌جلسه مامور قید نماید.',
      },
    ],
  },
  privacy: {
    slug: 'privacy',
    titleFa: 'حریم خصوصی و امنیت داده‌ها',
    subtitleFa:
      'تعهد فولاد و قله به حفاظت از اطلاعات هویتی، نشست‌های امن کوکی و رمزنگاری نسخه‌های پشتیبان',
    seoDescriptionFa:
      'سیاست حفظ حریم خصوصی کاربران، امنیت نشست‌های احراز هویت و رمزنگاری داده‌ها در فروشگاه فولاد و قله.',
    effectiveDateFa: '۱۴۰۴/۰۱/۱۵',
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: '2025-04-04T08:00:00.000Z',
    sectionsJson: [
      {
        headingFa: '۱. داده‌هایی که جمع‌آوری می‌کنیم',
        bodyFa:
          'فولاد و قله صرفاً اطلاعات ضروری برای پردازش سفارش، ارسال مرسوله، صدور گارانتی و تسویه مرجوعی را دریافت می‌کند؛ شامل نام و نام خانوادگی، شماره موبایل، نشانی پستی، کد پستی و در صورت درخواست استرداد بانکی یا فاکتور رسمی، کد ملی و شماره شبا.',
      },
      {
        headingFa: '۲. استانداردهای حفاظت فنی و رمزنگاری',
        bodyFa:
          'نشست‌های کاربری از طریق لایه BFF و کوکی‌های امن محافظت‌شده (HttpOnly و Secure) مدیریت می‌شوند. دسترسی کارمندان پنل مدیریت به صورت دقیق و مبتنی بر نقش (RBAC) تفکیک شده و تمامی نسخه‌های پشتیبان دیتابیس با الگوریتم استاندارد AES-256-GCM و بررسی اصالت SHA-256 رمزنگاری و نگهداری می‌شوند.',
        highlightsFa: [
          'عدم ذخیره رمز دوم یا اطلاعات محرمانه کارت بانکی در سرورهای فروشگاه',
          'ثبت کامل رویدادهای حساس دسترسی در گزارش ممیزی امنیتی (Audit Log)',
          'عدم واگذاری یا فروش اطلاعات مشتریان به اشخاص ثالث تحت هیچ شرایطی',
        ],
      },
      {
        headingFa: '۳. حقوق کاربر و حذف یا اصلاح اطلاعات',
        bodyFa:
          'کاربران در هر زمان می‌توانند از طریق پشتیبانی رسمی نسبت به ویرایش نشانی‌ها، بررسی سوابق سفارش یا ثبت درخواست محدودسازی پیامک‌های اطلاع‌رسانی غیرضروری اقدام نمایند.',
      },
    ],
  },
  'return-policy': {
    slug: 'return-policy',
    titleFa: 'رویه مرجوعی کالا (RMA) و بازگشت وجه',
    subtitleFa:
      'ضمانت ۷ روزه بازگشت کالا مطابق ضوابط اینماد، فرآیند ۵ مرحله‌ای RMA و واریز سریع به کیف پول یا کارت بانکی',
    seoDescriptionFa:
      'شرایط و مراحل مرجوعی کالا (RMA)، مهلت ۷۲ ساعته ثبت کد رهگیری پستی و بازگشت وجه به کیف پول یا حساب بانکی در فولاد و قله.',
    effectiveDateFa: '۱۴۰۴/۰۱/۱۵',
    updatedByUid: 'STAFF-SUPER-01',
    updatedAt: '2025-04-04T08:00:00.000Z',
    sectionsJson: [
      {
        headingFa: '۱. شرایط عمومی بازگشت کالا تا ۷ روز پس از تحویل',
        bodyFa:
          'خریدار در صورت وجود ایراد فنی تاییدشده، مغایرت کالا با مشخصات ثبت‌شده در سایت، آسیب‌دیدگی حین ارسال یا انصراف از خرید (در صورت پلمپ بودن و عدم استفاده از کالا) می‌تواند حداکثر تا ۷ روز تقویمی پس از تحویل مرسوله، درخواست مرجوعی (RMA) ثبت کند.',
        highlightsFa: [
          'ثبت مستندات تصویری یا ویدیویی از وضعیت کالا و شماره سریال دستگاه',
          'در موارد ایراد فنی یا مغایرت، هزینه ارسال برگشتی بر عهده فروشگاه است.',
          'در حالت انصراف از خرید، کالا باید در بسته‌بندی اصلی و بدون مخدوش شدن پلمپ و شماره سریال باشد.',
        ],
      },
      {
        headingFa: '۲. صدور کد RMA و الزام ثبت کد رهگیری پستی ظرف ۷۲ ساعت',
        bodyFa:
          'پس از بررسی درخواست توسط کارشناس مرجوعی، کد یکتای RMA و نشانی انبار مرجوعی صادر می‌شود. مشتری موظف است ظرف ۷۲ ساعت پس از صدور کد RMA کالا را از طریق پست یا تیپاکس ارسال کرده و کد رهگیری مرسوله را در سامانه ثبت نماید؛ در غیر این صورت پرونده به صورت خودکار منقضی خواهد شد.',
      },
      {
        headingFa: '۳. کارشناسی انبار و تسویه به کیف پول یا حساب بانکی',
        bodyFa:
          'بلافاصله پس از دریافت بسته در انبار و تایید تطابق شماره سریال توسط کارشناس فنی، مبلغ سفارش بنا به انتخاب مشتری به صورت آنی به کیف پول داخلی فولاد و قله واریز شده یا پس از استعلام تطابق کد ملی، موبایل و شماره شبا (به نام خریدار) به حساب بانکی عودت داده می‌شود.',
      },
    ],
  },
};
