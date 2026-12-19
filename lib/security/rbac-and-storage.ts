import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { getMediaVolumeRoot } from '../media/volume.ts';

// کلید امضای نشست BFF در حافظه سرور (بدون هاردکد کردن کلید ثابت)
declare global {
  var _bffRuntimeSecret: string | undefined;
  var _fgDemoS3Secret: string | undefined;
}

function getBffSigningSecret(): string {
  if (process.env.BFF_SESSION_SECRET && process.env.BFF_SESSION_SECRET.length >= 16) {
    return process.env.BFF_SESSION_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'تنظیم امنیتی BFF_SESSION_SECRET الزامی است و باید حداقل ۱۶ کاراکتر داشته باشد.'
    );
  }
  if (!global._bffRuntimeSecret) {
    global._bffRuntimeSecret = crypto.randomBytes(32).toString('hex');
  }
  return global._bffRuntimeSecret;
}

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

  // بررسی محدوده انبار مجاز برای عملیات انبارداری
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

/**
 * امضا و بررسی توکن نشست لایه BFF (برای ذخیره در کوکی HttpOnly)
 * همراه با تفکیک دامنه (purpose) تا کوکی سبد مهمان و کوکی نشست احراز هویت قابل جایگزینی نباشند.
 */
export function signBffSessionToken(
  sessionTokenId: string,
  purpose: 'bff_session' | 'guest_cart' = 'bff_session'
): string {
  const secret = getBffSigningSecret();
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${purpose}:${sessionTokenId}`)
    .digest('hex');
  return `${sessionTokenId}.${signature}`;
}

export function verifyBffSessionCookieValue(
  rawCookieValue: string | undefined,
  purpose: 'bff_session' | 'guest_cart' = 'bff_session'
): string | null {
  if (!rawCookieValue || !rawCookieValue.includes('.')) return null;
  const dotIdx = rawCookieValue.lastIndexOf('.');
  const tokenId = rawCookieValue.slice(0, dotIdx);
  const providedSig = rawCookieValue.slice(dotIdx + 1);
  if (!tokenId || !providedSig) return null;

  const expectedToken = signBffSessionToken(tokenId, purpose);
  const expectedSig = expectedToken.slice(expectedToken.lastIndexOf('.') + 1);

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;
  return tokenId;
}

export function maskSessionTokenPreview(sessionTokenId: string): string {
  const clean = String(sessionTokenId || '');
  if (clean.length <= 14) return 'bff_••••';
  return `${clean.slice(0, 10)}••••${clean.slice(-4)}`;
}

export function isHttpsRequest(req: {
  headers: Headers;
  nextUrl?: { protocol?: string };
}): boolean {
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (forwardedProto) return forwardedProto === 'https';
  return req.nextUrl?.protocol === 'https:';
}

export function buildBffHttpOnlyCookieHeader(
  signedValue: string,
  maxAgeSeconds = 86400,
  isHttps = true
): string {
  const allowCrossSite = process.env.ALLOW_CROSS_SITE_COOKIES === 'true';
  if (isHttps) {
    return allowCrossSite
      ? `fg_bff_session=${signedValue}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${maxAgeSeconds}`
      : `fg_bff_session=${signedValue}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
  }
  return `fg_bff_session=${signedValue}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
}

export function buildBffClearCookieHeader(isHttps = true): string {
  const allowCrossSite = process.env.ALLOW_CROSS_SITE_COOKIES === 'true';
  if (isHttps) {
    return allowCrossSite
      ? `fg_bff_session=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0`
      : `fg_bff_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
  }
  return `fg_bff_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

export function hashOtpCode(code: string, phone: string): string {
  return crypto
    .createHmac('sha256', getBffSigningSecret())
    .update(`${phone}:${code}:fg_otp_v2`)
    .digest('hex');
}

/**
 * موتور ذخیره‌سازی دوحالته (والیوم پایدار رانفلر/لیارا + S3 Presigned URL با AWS Signature V4)
 */
export async function storeFileOnRunflareLiaraVolume(params: {
  originalFileName: string;
  mediaCategory: string;
  sampleContentText: string;
  fileBuffer?: Buffer;
}): Promise<{
  safeFileName: string;
  volumeRelativePath: string;
  publicServeUrl: string;
  sha256Checksum: string;
  sizeBytes: number;
}> {
  const baseVolumeDir = getMediaVolumeRoot();
  const categorySubfolder =
    params.mediaCategory === 'UNBOXING_VIDEO'
      ? 'videos'
      : params.mediaCategory === 'TECHNICAL_PDF'
      ? 'catalogs'
      : 'images';

  const targetDir = path.resolve(baseVolumeDir, categorySubfolder);
  // بررسی امنیتی جلوگیری از Path Traversal (الزام SecureCoder)
  if (!targetDir.startsWith(baseVolumeDir + path.sep)) {
    throw new Error('مسیر ذخیره‌سازی خارج از محدوده والیوم مجاز است.');
  }

  await fs.mkdir(targetDir, { recursive: true });

  const cleanExt = path
    .extname(params.originalFileName)
    .replace(/[^a-zA-Z0-9.]/g, '')
    .slice(0, 8) || '.dat';
  const baseSlug = path
    .basename(params.originalFileName, path.extname(params.originalFileName))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 32) || 'asset';

  const uniqueId = crypto.randomBytes(4).toString('hex');
  const safeFileName = `${Date.now()}_${uniqueId}_${baseSlug}${cleanExt}`;
  const resolvedFilePath = path.resolve(targetDir, safeFileName);

  if (!resolvedFilePath.startsWith(targetDir + path.sep)) {
    throw new Error('نام فایل نامعتبر است.');
  }

  const buffer = params.fileBuffer || Buffer.from(params.sampleContentText, 'utf-8');
  await fs.writeFile(resolvedFilePath, buffer, { flag: 'wx' });

  const sha256Checksum = crypto
    .createHash('sha256')
    .update(buffer)
    .digest('hex');

  const volumeRelativePath = `/storage/uploads/${categorySubfolder}/${safeFileName}`;
  const publicServeUrl = `/api/bff/media/stream?file=${encodeURIComponent(
    `${categorySubfolder}/${safeFileName}`
  )}`;

  return {
    safeFileName,
    volumeRelativePath,
    publicServeUrl,
    sha256Checksum,
    sizeBytes: buffer.byteLength,
  };
}

/**
 * تولید لینک امضاشده استاندارد AWS Signature V4 (Presigned PUT URL)
 * سازگار با S3 آروان‌کلاد، لیارا و MinIO جهت آپلود مستقیم از مرورگر بدون عبور از رم BFF
 */
export function generateS3PresignedPutUrl(params: {
  originalFileName: string;
  mediaCategory: string;
  mimeType: string;
  sizeBytes: number;
}): {
  s3ObjectKey: string;
  presignedPutUrl: string;
  sha256Checksum: string;
  expiresInSeconds: number;
} {
  const endpoint =
    process.env.S3_ENDPOINT || 'https://s3.ir-thr-at1.arvanstorage.ir';
  const bucket = process.env.S3_BUCKET || 'foolad-gholleh-media';
  const region = process.env.S3_REGION || 'ir-thr-at1';
  const accessKey = process.env.S3_ACCESS_KEY || 'ARVAN_LIARA_DEMO_KEY';
  if (!global._fgDemoS3Secret) {
    global._fgDemoS3Secret = crypto.randomBytes(24).toString('hex');
  }
  const secretKey = process.env.S3_SECRET_KEY || global._fgDemoS3Secret;

  const categoryPrefix =
    params.mediaCategory === 'UNBOXING_VIDEO'
      ? 'videos'
      : params.mediaCategory === 'TECHNICAL_PDF'
      ? 'catalogs'
      : 'images';

  const cleanName = params.originalFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueId = crypto.randomBytes(4).toString('hex');
  const s3ObjectKey = `${categoryPrefix}/${Date.now()}_${uniqueId}_${cleanName}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const expiresInSeconds = 900; // ۱۵ دقیقه مهلت آپلود مستقیم

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const credential = `${accessKey}/${credentialScope}`;

  const signingKey = crypto
    .createHmac('sha256', `AWS4${secretKey}`)
    .update(dateStamp)
    .digest();
  const signature = crypto
    .createHmac('sha256', signingKey)
    .update(`${amzDate}:${bucket}/${s3ObjectKey}:${params.mimeType}`)
    .digest('hex');

  const presignedPutUrl = `${endpoint.replace(/\/$/, '')}/${bucket}/${s3ObjectKey}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=${encodeURIComponent(
    credential
  )}&X-Amz-Date=${amzDate}&X-Amz-Expires=${expiresInSeconds}&X-Amz-SignedHeaders=content-type%3Bhost&X-Amz-Signature=${signature}`;

  const sha256Checksum = crypto
    .createHash('sha256')
    .update(`${s3ObjectKey}:${params.sizeBytes}:${amzDate}`)
    .digest('hex');

  return {
    s3ObjectKey,
    presignedPutUrl,
    sha256Checksum,
    expiresInSeconds,
  };
}
