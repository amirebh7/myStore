'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Image, { StaticImageData } from 'next/image';
import { signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import {
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ShoppingBag,
  ShieldCheck,
  Lock,
  Unlock,
  LogIn,
  LogOut,
  Search,
  ArrowLeft,
  PackageCheck,
  Smartphone,
  KeyRound,
  UserCheck,
  HardDrive,
  CloudUpload,
  ShieldAlert,
  FileText,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../src/lib/firebase.ts';
import {
  normalizePersianDigits,
  validateIranianBankCard,
  validateIranianMobile,
  validateIranianNationalCode,
  validateIranianPostalCode,
  validateIranianSheba,
} from '../lib/validators/iranian-zod.ts';
import {
  OFFICIAL_RBAC_ROLES,
  PERMISSION_ACTIONS,
} from '../lib/security/rbac-roles.ts';
import {
  formatJalaliDate,
  formatJalaliDateTime,
  formatToman,
} from '../lib/jalali.ts';

import heroBannerImg from '../src/assets/images/hero_tools_camping_banner_1796745396290.jpg';
import drillImg from '../src/assets/images/product_cordless_impact_drill_1796745391341.jpg';
import tentImg from '../src/assets/images/product_alpine_expedition_tent_1796745391079.jpg';
import laserImg from '../src/assets/images/product_laser_level_meter_1796745393826.jpg';
import stoveImg from '../src/assets/images/product_titanium_camping_stove_1796745402291.jpg';

const PRODUCT_IMAGE_MAP: Record<string, StaticImageData> = {
  drill: drillImg,
  tent: tentImg,
  laser: laserImg,
  stove: stoveImg,
};

export interface FoundationSnapshot {
  vendors: Array<{
    id: number;
    code: string;
    nameFa: string;
    isDefault: boolean;
    commissionRatePercent: number;
    status: string;
    createdAt: string;
  }>;
  warehouses: Array<{
    id: number;
    code: string;
    nameFa: string;
    cityFa: string;
    isDefault: boolean;
    isMergedInChannels: boolean;
    priority: number;
    createdAt: string;
  }>;
  categories: Array<{
    id: number;
    slug: string;
    nameFa: string;
    domainType: string;
    requiresSerialTracking: boolean;
  }>;
  products: Array<{
    id: number;
    vendorId: number;
    categoryId: number;
    skuBase: string;
    titleFa: string;
    slug: string;
    brandFa: string;
    currencyCode: string;
    baseCurrencyPrice: number;
    floorMarginPercent: number;
    isReturnable: boolean;
    requiresSerial: boolean;
    isInquireOnly: boolean;
    weightGrams: number;
    dimensionsCm: string;
    imageKey: string;
    specsJson: Record<string, string>;
    syncTorob: boolean;
    syncDigikala: boolean;
    syncBasalam: boolean;
    createdAt: string;
  }>;
  variants: Array<{
    id: number;
    productId: number;
    vendorId: number;
    sku: string;
    colorFa: string;
    sizeOrModelFa: string;
    warrantyFa: string;
    priceToman: number;
    b2bPriceToman: number;
    weightedAvgCostToman: number;
    replacementCostToman: number;
  }>;
  stocks: Array<{
    id: number;
    variantId: number;
    warehouseId: number;
    vendorId: number;
    onHand: number;
    reserved: number;
    reorderPoint: number;
    updatedAt: string;
  }>;
  orders: Array<{
    id: number;
    orderNumber: string;
    userId: number | null;
    vendorId: number;
    warehouseId: number;
    affiliateCode: string | null;
    salesChannel: string;
    status: string;
    shippingCarrier: string;
    trackingCode: string | null;
    totalAmountToman: number;
    reservedUntil: string | null;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: number;
    actorUid: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    diffJson: Record<string, unknown>;
    ipAddress: string | null;
    createdAt: string;
  }>;
  users?: Array<{
    id: number;
    uid: string;
    email: string;
    phone: string | null;
    fullNameFa: string | null;
    nationalCode: string | null;
    shebaNumber: string | null;
    roles: string[];
    allowedWarehouseIds: number[];
    isB2bPartner: boolean;
    b2bTier: string;
    walletBalanceToman: number;
    lastLoginAt: string | null;
    createdAt: string;
  }>;
  otpRequests?: Array<{
    id: number;
    phone: string;
    codeHash: string;
    sandboxCodePreview: string;
    smsProvider: string;
    patternName: string;
    ipAddress: string;
    verifyAttempts: number;
    status: string;
    expiresAt: string;
    createdAt: string;
  }>;
  authSessions?: Array<{
    id: number;
    sessionTokenId: string;
    userId: number;
    phone: string;
    ipAddress: string;
    userAgent: string;
    refreshCount: number;
    isRevoked: boolean;
    expiresAt: string;
    createdAt: string;
  }>;
  mediaAssets?: Array<{
    id: number;
    titleFa: string;
    fileName: string;
    mediaCategory: string;
    storageMode: string;
    volumePathOrS3Key: string;
    publicOrSignedUrl: string;
    mimeType: string;
    sizeBytes: number;
    sha256Checksum: string;
    uploadedByUid: string;
    createdAt: string;
  }>;
}

const ROADMAP_CHAPTERS = [
  {
    ch: 1,
    phase: 1,
    title: 'زیرساخت پایه، اسکیمای آینده‌نگر PostgreSQL و موتور اعتبارسنجی ایرانی (Zod)',
    desc: 'تعبیه کلیدهای vendor_id، warehouse_id و affiliate_code از روز اول، نرمال‌سازی اعداد فارسی/عربی و الگوریتم‌های کد ملی، شبا، کارت و موبایل.',
    done: true,
  },
  {
    ch: 2,
    phase: 1,
    title: 'احراز هویت OTP با Rate Limit/IP، لایه BFF با کوکی امن، RBAC چندنقشی و آپلود دوحالته',
    desc: 'ورود پیامکی با نمایشگر زنده OTP، کوکی HttpOnly، ماتریس ۸ نقش با تفکیک دسترسی انبارها و ذخیره‌سازی دوحالته والیوم رانفلر/لیارا و S3.',
    done: true,
  },
  {
    ch: 3,
    phase: 1,
    title: 'کاتالوگ ماتریسی (رنگ/سایز/گارانتی)، مشخصات فنی، ویدیو/PDF و جستجوی هوشمند',
    desc: 'تنوع ترکیبی، جدول مشخصات فنی استاندارد ابزارآلات و کمپینگ، ابزار مقایسه، دکمه استعلام قیمت و تصحیح غلط املایی.',
    done: false,
  },
  {
    ch: 4,
    phase: 1,
    title: 'ماژول چندانباری، حواله انتقال بین‌انباری، انبارگردانی و ردیابی شماره سریال',
    desc: 'اسکن بارکد/سریال در ورود به انبار و بسته‌بندی، اتصال سریال به فاکتور و کارت گارانتی، و نقطه سفارش مجدد به تفکیک انبار.',
    done: false,
  },
  {
    ch: 5,
    phase: 1,
    title: 'سبد خرید مهمان + ادغام OTP، رزرو بی‌سروصدا و قفل ۳۰ دقیقه‌ای',
    desc: 'فرمول sellable = on_hand - reserved با قفل تراکنشی PostgreSQL و آزادسازی خودکار پس از ۳۰ دقیقه بدون نمایش پیام قفل به سایر کاربران.',
    done: false,
  },
  {
    ch: 6,
    phase: 1,
    title: 'محاسبه‌گر ارسال پست/تیپاکس (+ درصد حاشیه)، پیک شهری و پیامک ۳ مرحله‌ای',
    desc: 'ارسال رایگان شرطی، تفکیک اطلاع‌رسانی پیامکی خط خدماتی برای پست و تیپاکس در ۳ مرحله و لینک دعوت به نظردهی ۴۸ ساعت پس از تحویل.',
    done: false,
  },
  {
    ch: 7,
    phase: 1,
    title: 'فرآیند جامع مرجوعی کالا (RMA)، کیف پول داخلی و احراز هویت مقطعی api.ir',
    desc: 'صدور کد RMA، الزام ثبت کد رهگیری پستی توسط مشتری در مهلت ۷۲ ساعته، کارشناسی انبار و تطابق کارت/کد ملی/موبایل هنگام تسویه.',
    done: false,
  },
  {
    ch: 8,
    phase: 1,
    title: 'پنل مدیریت فارسی، تقویم شمسی، چاپ دسته‌ای لیبل A5 و گزارش‌های Excel/PDF',
    desc: 'چاپ فاکتور A4 و لیبل آدرس A5 با فونت قابل تغییر توسط مدیر و گزارش‌های فروش بازه‌ای، کالاهای رو به اتمام و بسته‌های روزانه.',
    done: false,
  },
  {
    ch: 9,
    phase: 1,
    title: 'فرانت‌اند Mobile-First، نظرات چندمعیاره، وبلاگ سئومحور و اتصال به ترب/ایمالز',
    desc: 'اسکیمای JSON-LD، لینک‌دهی مستقیم مقالات وبلاگ به کارت محصولات، برچسب خریدار محصول و متاتگ‌های اختصاصی خزنده ترب.',
    done: false,
  },
  {
    ch: 10,
    phase: 1,
    title: 'تست هم‌زمانی، بکاپ خودکار مستقل، چت آنلاین/واتساپ و مجوزهای اینماد/شامد',
    desc: 'تست بار روی رزرو موجودی، سیاست بکاپ‌گیری روی فضای ابری مجزا و آماده‌سازی کامل برای لانچ رسمی فاز اول.',
    done: false,
  },
  {
    ch: 11,
    phase: 2,
    title: 'موتور قیمت‌گذاری ارزی، ربات تلگرام (Excel/CSV)، پیش‌نویس مدیر و کف سود',
    desc: 'دریافت نرخ ارز از API یا دستی، خواندن لیست قیمت از ربات تلگرام، ایجاد پیش‌نویس (Human-in-the-Loop)، رندسازی هوشمند و قفل کف سود.',
    done: false,
  },
  {
    ch: 12,
    phase: 2,
    title: 'حسابداری داخلی کامل (میانگین موزون، قیمت جایگزینی ارزی و هزینه‌های سربار)',
    desc: 'ثبت فاکتور خرید تامین‌کنندگان، کارمزد درگاه و مارکت‌پلیس‌ها، هزینه بسته‌بندی و محاسبه سود خالص حسابداری و سود واقعی پس از نوسان ارز.',
    done: false,
  },
  {
    ch: 13,
    phase: 2,
    title: 'همگام‌سازی دوطرفه دیجی‌کالا و باسلام و فرمول قیمت‌گذاری مجزای هر کانال',
    desc: 'نگاشت انتخابی محصولات، کسر خودکار موجودی یکپارچه انبارها، تجمیع سفارش‌ها و مغایرت‌گیری تسویه‌حساب‌های دوره‌ای.',
    done: false,
  },
  {
    ch: 14,
    phase: 2,
    title: 'فروش همکاری (B2B)، تخفیف پلکانی، بسته‌های ترکیبی (Bundle/Kit) و خرید اقساطی',
    desc: 'احراز هویت همکاران، کسر خودکار موجودی تک‌تک اقلام تشکیل‌دهنده پکیج‌های ابزار/کمپینگ و اتصال ماژولار به درگاه‌های اعتباری.',
    done: false,
  },
  {
    ch: 15,
    phase: 2,
    title: 'تحلیل RFM خودکار، باشگاه مشتریان، Mini-CRM تب‌بندی‌شده و صفحه‌ساز کمپین',
    desc: 'شناسایی مشتریان در حال ریزش و ارسال کد تخفیف بازگشت، پیامک سبد رهاشده ۲ ساعت پس از انقضای رزرو و بارگذاری تنبل پروفایل مشتری.',
    done: false,
  },
  {
    ch: 16,
    phase: 3,
    title: 'داشبورد پایش قیمت رقبا در ترب و ایمالز و قیمت‌گذاری خودکار (Repricing)',
    desc: 'رصد نوسان قیمت رقبا و تنظیم خودکار قیمت در محدوده بالاتر از خط قرمز کف حاشیه سود (Floor Price).',
    done: false,
  },
  {
    ch: 17,
    phase: 3,
    title: 'ماژول مالیات، فاکتور رسمی حقوقی و اتصال مستقیم به سامانه مودیان و پستکس',
    desc: 'صدور فاکتور رسمی با کد اقتصادی و شناسه ملی، ارسال به سامانه مودیان و صدور خودکار بارکد پستی از طریق API.',
    done: false,
  },
  {
    ch: 18,
    phase: 3,
    title: 'فعال‌سازی کامل مارکت‌پلیس چندفروشندگی (Multi-Vendor) و همکاری در فروش',
    desc: 'پنل ثبت‌نام فروشندگان همکار، محاسبه خودکار کمیسیون هر دسته و فعال‌سازی لینک‌های Affiliate روی زیرساخت آماده فصل ۱.',
    done: false,
  },
];

export default function ChapterOneWorkspace({
  initialSnapshot,
}: {
  initialSnapshot: FoundationSnapshot;
}) {
  const [snapshot, setSnapshot] = useState<FoundationSnapshot>(initialSnapshot);
  const [loadingDb, setLoadingDb] = useState(false);
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Firebase Auth User & In-Memory Token
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [idTokenInMemory, setIdTokenInMemory] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Storefront Controls
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [priceMode, setPriceMode] = useState<'RETAIL' | 'B2B'>('RETAIL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cartReservedCount, setCartReservedCount] = useState<number>(0);

  // Chapter 2 Control Center Tabs
  const [activeCh2Tab, setActiveCh2Tab] = useState<
    'OTP_BFF' | 'RBAC_MATRIX' | 'DUAL_STORAGE'
  >('OTP_BFF');

  // Chapter 2 Tab 1: OTP & BFF Session State
  const [otpPhoneInput, setOtpPhoneInput] = useState('۰۹۱۲۱۱۱۲۲۳۳');
  const [smsProvider, setSmsProvider] = useState<
    'KAVENEGAR' | 'MELIPAYAMAK' | 'SMSIR'
  >('KAVENEGAR');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [activeBffSession, setActiveBffSession] = useState<{
    sessionTokenId: string;
    phone: string;
    refreshCount: number;
    expiresAt: string;
  } | null>(null);

  // Chapter 2 Tab 2: Multi-Role RBAC & Warehouse Guard State
  const [selectedGuardUserId, setSelectedGuardUserId] = useState<number>(
    initialSnapshot.users?.[1]?.id || initialSnapshot.users?.[0]?.id || 1
  );
  const [selectedPermissionCode, setSelectedPermissionCode] = useState<string>(
    'WAREHOUSE_STOCK_OP'
  );
  const [selectedTargetWarehouseId, setSelectedTargetWarehouseId] =
    useState<number>(initialSnapshot.warehouses[0]?.id || 1);
  const [guardDecision, setGuardDecision] = useState<{
    allowed: boolean;
    matchedRoles: string[];
    reasonFa: string;
  } | null>(null);

  // Chapter 2 Tab 3: Dual-Mode Storage (Runflare/Liara Volume + S3 Presigned URL) State
  const [mediaTitleFa, setMediaTitleFa] = useState(
    'کاتالوگ فنی و جدول گشتاور دریل چکشی صنعتی ۲۰۲۶'
  );
  const [mediaFileName, setMediaFileName] = useState(
    'industrial-drill-torque-chart.pdf'
  );
  const [mediaCategory, setMediaCategory] = useState<
    'PRODUCT_IMAGE' | 'UNBOXING_VIDEO' | 'TECHNICAL_PDF'
  >('TECHNICAL_PDF');
  const [storageMode, setStorageMode] = useState<
    'LIARA_RUNFLARE_VOLUME' | 'S3_PRESIGNED'
  >('LIARA_RUNFLARE_VOLUME');
  const [mediaSampleContent, setMediaSampleContent] = useState(
    'مشخصات فنی استاندارد ابزارآلات صنعتی فولاد و قله — ذخیره شده روی والیوم پایدار دیسک رانفلر و لیارا.'
  );
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Schema Inspector Tab & Roadmap Phase Filter
  const [activeSchemaTab, setActiveSchemaTab] = useState<
    'INVENTORY' | 'PRODUCTS' | 'ORDERS' | 'AUDIT'
  >('INVENTORY');
  const [roadmapPhase, setRoadmapPhase] = useState<number>(0);

  // Iranian Zod Validator Lab State
  const [fullNameFa, setFullNameFa] = useState('مهندس امیرمحمد رادمنش');
  const [mobileInput, setMobileInput] = useState('۰۹۱۲۳۴۵۶۷۸۹');
  const [nationalCodeInput, setNationalCodeInput] = useState('۰۰۷۹۰۲۶۹۴۵');
  const [shebaInput, setShebaInput] = useState('IR۰۶۲۹۶۰۰۰۰۰۰۱۰۰۳۲۴۲۰۰۰۱');
  const [bankCardInput, setBankCardInput] = useState('۶۰۳۷۹۹۷۵۵۴۴۰۱۰۸۹');
  const [postalCodeInput, setPostalCodeInput] = useState('۱۴۱۵۸۹۳۸۱۱');
  const [serverVerifyResult, setServerVerifyResult] = useState<{
    checkedAt: string;
    allValid: boolean;
    normalizedPayload: Record<string, string> | null;
  } | null>(null);
  const [verifyingServer, setVerifyingServer] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          const token = await user.getIdToken();
          setIdTokenInMemory(token);
          await fetch('/api/auth/sync', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
        } catch (err) {
          console.error('Failed to sync auth token:', err);
        }
      } else {
        setIdTokenInMemory(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setActionMessage(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const token = await cred.user.getIdToken();
      setIdTokenInMemory(token);
      setActionMessage({
        type: 'success',
        text: `ورود موفق: حساب ${cred.user.email} با جدول users در PostgreSQL همگام‌سازی شد.`,
      });
    } catch (err) {
      console.error('Google Sign-In error:', err);
      setActionMessage({
        type: 'error',
        text: 'فرآیند ورود با حساب گوگل لغو شد یا با خطا مواجه گردید.',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setIdTokenInMemory(null);
    setActionMessage({
      type: 'success',
      text: 'خروج از حساب کاربری انجام شد.',
    });
  };

  const triggerDbAction = useCallback(
    async (
      action: 'RESEED' | 'RESERVE_ONE' | 'RELEASE_ONE',
      stockId?: number
    ) => {
      setLoadingDb(true);
      setActionMessage(null);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (idTokenInMemory) {
          headers.Authorization = `Bearer ${idTokenInMemory}`;
        }

        const res = await fetch('/api/foundation', {
          method: 'POST',
          headers,
          body: JSON.stringify({ action, stockId }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'خطا در اجرای عملیات دیتابیس.');
        }

        setSnapshot(json.data);
        if (action === 'RESERVE_ONE') {
          setCartReservedCount((c) => c + 1);
          setActionMessage({
            type: 'success',
            text: '۱ واحد کالا به‌صورت بی‌سروصدا (Silent Reservation) در PostgreSQL رزرو شد و در Audit Log ثبت گردید.',
          });
        } else if (action === 'RELEASE_ONE') {
          setCartReservedCount((c) => Math.max(0, c - 1));
          setActionMessage({
            type: 'success',
            text: '۱ واحد از موجودی رزروشده آزاد شد و به موجودی قابل فروش (Sellable) بازگشت.',
          });
        } else {
          setActionMessage({
            type: 'success',
            text: 'داده‌های پایه فصل ۱ و ۲ با موفقیت در دیتابیس PostgreSQL بازنشانی و همگام‌سازی شد.',
          });
        }
      } catch (err) {
        setActionMessage({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'خطا در ارتباط با سرور دیتابیس.',
        });
      } finally {
        setLoadingDb(false);
      }
    },
    [idTokenInMemory]
  );

  // Chapter 2 Handler: Request OTP or Simulate Flood Attack
  const handleRequestOtp = async (simulateFloodAttack = false) => {
    setOtpBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'REQUEST_OTP',
          phone: otpPhoneInput,
          smsProvider,
          simulateFloodAttack,
        }),
      });
      const json = await res.json();
      if (json.data) {
        setSnapshot(json.data);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ارسال کد تایید پیامکی.');
      }

      const previewCode = json.otpResult?.otpRequest?.sandboxCodePreview || '';
      setOtpCodeInput(previewCode);
      setActionMessage({
        type: 'success',
        text: `پیامک خدماتی (پترن Lookup درگاه ${smsProvider}) تولید شد. کد ۵ رقمی (${previewCode}) در صندوق پیامک زنده قرار گرفت.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در درخواست ارسال کد تایید.',
      });
    } finally {
      setOtpBusy(false);
    }
  };

  // Chapter 2 Handler: Verify OTP & Issue BFF HttpOnly Cookie
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'VERIFY_OTP',
          phone: otpPhoneInput,
          otpCode: otpCodeInput,
        }),
      });
      const json = await res.json();
      if (json.data) {
        setSnapshot(json.data);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'کد تایید نامعتبر است.');
      }

      setActiveBffSession({
        sessionTokenId: json.bffSession.sessionTokenId,
        phone: json.authenticatedUser.phone || otpPhoneInput,
        refreshCount: 0,
        expiresAt: json.bffSession.expiresAt,
      });

      setActionMessage({
        type: 'success',
        text: `احراز هویت OTP موفق! توکن نشست در کوکی امن HttpOnly لایه BFF ذخیره شد (بدون ذخیره JWT در localStorage).`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'خطا در تایید کد OTP.',
      });
    } finally {
      setOtpBusy(false);
    }
  };

  // Chapter 2 Handler: Silent Refresh BFF Cookie
  const handleSilentRefresh = async () => {
    setOtpBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/bff/auth/otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'SILENT_REFRESH',
          sessionTokenId:
            activeBffSession?.sessionTokenId ||
            snapshot.authSessions?.[0]?.sessionTokenId ||
            '',
        }),
      });
      const json = await res.json();
      if (json.data) {
        setSnapshot(json.data);
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در نوسازی بی‌صدای نشست.');
      }

      setActiveBffSession({
        sessionTokenId: json.bffSession.sessionTokenId,
        phone: json.bffSession.phone,
        refreshCount: json.bffSession.refreshCount,
        expiresAt: json.bffSession.expiresAt,
      });
      setActionMessage({
        type: 'success',
        text: `نوسازی بی‌صدای توکن (Silent Refresh #${json.bffSession.refreshCount}) در لایه BFF انجام شد و مهلت کوکی HttpOnly تمدید گردید.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در نوسازی بی‌صدای کوکی BFF.',
      });
    } finally {
      setOtpBusy(false);
    }
  };

  // Chapter 2 Handler: Toggle Role or Allowed Warehouse for a Staff User
  const handleToggleUserRoleOrWarehouse = async (
    targetUser: NonNullable<FoundationSnapshot['users']>[number],
    roleCodeToToggle?: string,
    warehouseIdToToggle?: number
  ) => {
    setLoadingDb(true);
    setActionMessage(null);
    try {
      let nextRoles = [...(targetUser.roles || [])];
      let nextWarehouses = [...(targetUser.allowedWarehouseIds || [])];

      if (roleCodeToToggle) {
        if (nextRoles.includes(roleCodeToToggle)) {
          nextRoles = nextRoles.filter((r) => r !== roleCodeToToggle);
        } else {
          nextRoles.push(roleCodeToToggle);
        }
      }

      if (typeof warehouseIdToToggle === 'number') {
        if (nextWarehouses.includes(warehouseIdToToggle)) {
          nextWarehouses = nextWarehouses.filter(
            (id) => id !== warehouseIdToToggle
          );
        } else {
          nextWarehouses.push(warehouseIdToToggle);
        }
      }

      const res = await fetch('/api/bff/rbac', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
          ...(idTokenInMemory
            ? { Authorization: `Bearer ${idTokenInMemory}` }
            : {}),
        },
        body: JSON.stringify({
          action: 'UPDATE_USER_RBAC',
          targetUserId: targetUser.id,
          roles: nextRoles,
          allowedWarehouseIds: nextWarehouses,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در به‌روزرسانی نقش کارمند.');
      }

      setSnapshot(json.data);
      setActionMessage({
        type: 'success',
        text: `سطح دسترسی چندنقشی و انبارهای مجاز «${targetUser.fullNameFa || targetUser.email}» در PostgreSQL به‌روزرسانی و در Audit Log ثبت شد.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در تغییر نقش‌های کارمند.',
      });
    } finally {
      setLoadingDb(false);
    }
  };

  // Chapter 2 Handler: Evaluate Multi-Role + Warehouse Scope Guard
  const handleEvaluateGuard = async () => {
    const userList = snapshot.users || [];
    const targetUser =
      userList.find((u) => u.id === selectedGuardUserId) || userList[0];
    if (!targetUser) return;

    try {
      const res = await fetch('/api/bff/rbac', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action: 'EVALUATE_GUARD',
          userRoles: targetUser.roles,
          allowedWarehouseIds: targetUser.allowedWarehouseIds,
          permissionCode: selectedPermissionCode,
          targetWarehouseId: selectedTargetWarehouseId,
        }),
      });
      const json = await res.json();
      if (json.ok && json.decision) {
        setGuardDecision(json.decision);
      }
    } catch (err) {
      console.error('Guard evaluation error:', err);
    }
  };

  // Chapter 2 Handler: Dual-Mode Upload (Runflare/Liara Persistent Volume + S3 Presigned URL)
  const handleDualModeUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadingMedia(true);
    setActionMessage(null);
    try {
      const mimeType =
        mediaCategory === 'UNBOXING_VIDEO'
          ? 'video/mp4'
          : mediaCategory === 'TECHNICAL_PDF'
          ? 'application/pdf'
          : 'image/webp';
      const estimatedSize =
        mediaCategory === 'UNBOXING_VIDEO'
          ? 36400000
          : mediaCategory === 'TECHNICAL_PDF'
          ? 1850000
          : 420000;

      const res = await fetch('/api/bff/media', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
          ...(idTokenInMemory
            ? { Authorization: `Bearer ${idTokenInMemory}` }
            : {}),
        },
        body: JSON.stringify({
          titleFa: mediaTitleFa,
          originalFileName: mediaFileName,
          mediaCategory,
          storageMode,
          mimeType,
          sizeBytes: estimatedSize,
          sampleContentText: mediaSampleContent,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'خطا در ذخیره‌سازی رسانه.');
      }

      setSnapshot(json.data);
      setActionMessage({
        type: 'success',
        text:
          storageMode === 'LIARA_RUNFLARE_VOLUME'
            ? `فایل با موفقیت روی والیوم پایدار دیسک (رانفلر/لیارا) در مسیر ${json.createdAsset.volumePathOrS3Key} ذخیره شد.`
            : `لینک امضاشده AWS Signature V4 (Presigned PUT URL) برای کلید ${json.createdAsset.volumePathOrS3Key} صادر و در دیتابیس ثبت شد.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'خطا در آپلود فایل در موتور دوحالته.',
      });
    } finally {
      setUploadingMedia(false);
    }
  };

  // اعتبارسنجی لحظه‌ای سمت کلاینت با پکیج مشترک Zod
  const nationalReport = validateIranianNationalCode(nationalCodeInput);
  const mobileReport = validateIranianMobile(mobileInput);
  const shebaReport = validateIranianSheba(shebaInput);
  const bankCardReport = validateIranianBankCard(bankCardInput);
  const postalReport = validateIranianPostalCode(postalCodeInput);

  const handleServerZodVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyingServer(true);
    try {
      const res = await fetch('/api/validators/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullNameFa,
          mobile: mobileInput,
          nationalCode: nationalCodeInput,
          sheba: shebaInput,
          bankCard: bankCardInput,
          postalCode: postalCodeInput,
        }),
      });
      const json = await res.json();
      setServerVerifyResult({
        checkedAt: formatJalaliDateTime(new Date()),
        allValid: Boolean(json.allValid),
        normalizedPayload: json.normalizedPayload,
      });
    } catch (err) {
      console.error('Server validation error:', err);
    } finally {
      setVerifyingServer(false);
    }
  };

  const applyValidPersianPreset = () => {
    setFullNameFa('مهندس امیرمحمد رادمنش');
    setMobileInput('۰۹۱۲۳۴۵۶۷۸۹');
    setNationalCodeInput('۰۰۷۹۰۲۶۹۴۵');
    setShebaInput('IR۰۶۲۹۶۰۰۰۰۰۰۱۰۰۳۲۴۲۰۰۰۱');
    setBankCardInput('۶۰۳۷۹۹۷۵۵۴۴۰۱۰۸۹');
    setPostalCodeInput('۱۴۱۵۸۹۳۸۱۱');
    setServerVerifyResult(null);
  };

  const applyInvalidChecksumPreset = () => {
    setFullNameFa('کاربر آزمایشی خطا');
    setMobileInput('۰۹۱۲۳۴۵۶۷۸');
    setNationalCodeInput('۰۰۷۹۰۲۶۹۴۱');
    setShebaInput('IR۰۹۲۹۶۰۰۰۰۰۰۱۰۰۳۲۴۲۰۰۰۱');
    setBankCardInput('۶۰۳۷۹۹۷۵۵۴۴۰۱۰۸۲');
    setPostalCodeInput('۱۲۲۵۸۹۳۸۱۱');
    setServerVerifyResult(null);
  };

  // محاسبه شاخص‌های کلیدی از دیتابیس واقعی
  const totalOnHand = snapshot.stocks.reduce((acc, s) => acc + s.onHand, 0);
  const totalReserved = snapshot.stocks.reduce((acc, s) => acc + s.reserved, 0);
  const totalSellable = totalOnHand - totalReserved;

  const normalizedSearch = normalizePersianDigits(searchQuery).toLowerCase();

  const filteredProducts = snapshot.products.filter((prod) => {
    const category = snapshot.categories.find((c) => c.id === prod.categoryId);
    if (
      selectedCategory !== 'ALL' &&
      category?.domainType !== selectedCategory
    ) {
      return false;
    }
    if (!normalizedSearch) return true;
    const titleMatch = normalizePersianDigits(prod.titleFa)
      .toLowerCase()
      .includes(normalizedSearch);
    const skuMatch = prod.skuBase.toLowerCase().includes(normalizedSearch);
    const brandMatch = normalizePersianDigits(prod.brandFa)
      .toLowerCase()
      .includes(normalizedSearch);
    return titleMatch || skuMatch || brandMatch;
  });

  const filteredChapters = ROADMAP_CHAPTERS.filter((item) =>
    roadmapPhase === 0 ? true : item.phase === roadmapPhase
  );

  const staffList = snapshot.users || [];
  const otpList = snapshot.otpRequests || [];
  const mediaList = snapshot.mediaAssets || [];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Top Bar Contract: Strictly 1 row, 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 px-6 lg:px-12 py-4 bg-white/95 backdrop-blur border-b border-slate-200">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#storefront"
          className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          فولاد و قله
        </a>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a
            href="#storefront"
            className="hover:text-slate-900 hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0"
          >
            ویترین فروشگاه
          </a>
          <a
            href="#chapter-2-hub"
            className="text-blue-600 font-semibold hover:text-blue-700 hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0"
          >
            فصل ۲: OTP و RBAC
          </a>
          <a
            href="#zod-lab"
            className="hover:text-slate-900 hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0"
          >
            آزمایشگاه Zod
          </a>
          <a
            href="#schema-inspector"
            className="hover:text-slate-900 hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0"
          >
            اسکیمای دیتابیس
          </a>
          <a
            href="#roadmap"
            className="hover:text-slate-900 hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0"
          >
            نقشه راه ۱۸ فصلی
          </a>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          {currentUser ? (
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج ({currentUser.email?.split('@')[0]})</span>
            </button>
          ) : (
            <button
              onClick={handleGoogleLogin}
              disabled={authLoading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{authLoading ? 'در حال اتصال...' : 'ورود و همگام‌سازی حساب'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Action Notification Banner */}
      {actionMessage && (
        <div
          className={`px-6 lg:px-12 py-3 text-xs font-medium border-b flex items-center justify-between gap-4 ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-red-50 text-red-900 border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button
            onClick={() => setActionMessage(null)}
            className="text-xs underline whitespace-nowrap shrink-0"
          >
            بستن پیام
          </button>
        </div>
      )}

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 lg:px-12 py-10 space-y-20">
        {/* SECTION 1: Storefront Foundation & Split Hero */}
        <section id="storefront" className="space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Hero Text Column */}
            <div className="lg:col-span-7 flex flex-col justify-between p-8 lg:p-10 bg-slate-900 text-white rounded-2xl">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span>فصل ۱ و ۲ تکمیل‌شده</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-mono">
                    تقویم شمسی: {formatJalaliDate(new Date())}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>OTP + BFF + RBAC + والیوم/S3 فعال</span>
                </div>

                <h1
                  className="text-3xl lg:text-4xl font-bold leading-tight tracking-tight text-white"
                  style={{ textWrap: 'balance' }}
                >
                  مرجع تخصصی ابزارآلات صنعتی ساختمانی و تجهیزات اکسپدیشن کمپینگ
                </h1>

                <p className="text-sm lg:text-base text-slate-300 leading-relaxed max-w-2xl">
                  مجهز به احراز هویت پیامکی OTP با سد ضدتقلب (Rate Limit)، لایه
                  امنیتی BFF با کوکی HttpOnly، سیستم دسترسی چندنقشی ۸ گانه با
                  تفکیک انبارهای مجاز و موتور آپلود دوحالته روی والیوم
                  رانفلر/لیارا و S3.
                </p>
              </div>

              <div className="pt-8 mt-8 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <a
                    href="#chapter-2-hub"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>ورود به مرکز کنترل فصل ۲ (OTP / RBAC / آپلود)</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="#zod-lab"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-200 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>آزمایشگاه اعتبارسنج Zod</span>
                  </a>
                </div>

                <div className="text-xs text-slate-300 tabular-nums">
                  <span>سبد رزرو آزمایشی شما: </span>
                  <strong className="text-white font-mono">
                    {formatToman(cartReservedCount)}
                  </strong>
                  <span> قلم (قفل ۳۰ دقیقه‌ای)</span>
                </div>
              </div>
            </div>

            {/* Hero Media Column */}
            <div className="lg:col-span-5 relative min-h-[320px] lg:min-h-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200">
              <Image
                src={heroBannerImg}
                alt="ابزارآلات ساختمانی صنعتی و تجهیزات حرفه‌ای کمپینگ"
                fill
                priority
                referrerPolicy="no-referrer"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent flex flex-col justify-end p-6 text-white">
                <div className="text-xs text-slate-300">
                  <span>تضمین اصالت و ردیابی شماره سریال کالا</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>ارسال پست، تیپاکس و پیک شهری</span>
                </div>
                <p className="text-sm font-semibold mt-1">
                  پشتیبانی هم‌زمان از فروش تکی (B2C) و قیمت همکاری پلکانی (B2B)
                </p>
              </div>
            </div>
          </div>

          {/* Full-Width 4-Column KPI Strip Below Hero */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-xs text-slate-500">
                کارمندان و ماتریس دسترسی چندنقشی (RBAC)
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                ۸ نقش · {formatToman(staffList.length)} حساب فعال
              </div>
              <div className="mt-1 text-xs text-slate-500">
                با تفکیک انبارهای مجاز برای هر مدیر انبار
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-xs text-slate-500">
                موتور رسانه دوحالته (والیوم رانفلر/لیارا + S3)
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatToman(mediaList.length)} فایل ثبت‌شده
              </div>
              <div className="mt-1 text-xs text-slate-500">
                پشتیبانی هم‌زمان از Persistent Volume و S3
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-xs text-slate-500">
                موجودی قابل فروش (Sellable = OnHand - Reserved)
              </div>
              <div className="mt-2 text-2xl font-bold text-blue-600 font-mono tabular-nums">
                {formatToman(totalSellable)} واحد
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                فیزیکی کل: {formatToman(totalOnHand)} · رزرو بی‌سروصدا:{' '}
                {formatToman(totalReserved)}
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-xs text-slate-500">
                پیشرفت نقشه راه ۱۸ فصلی
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                فصل ۲ / ۱۸
              </div>
              <div className="mt-1 text-xs text-emerald-700 font-medium">
                احراز هویت OTP، لایه BFF و RBAC مستقر شد
              </div>
            </div>
          </div>

          {/* Storefront Filter & Pricing Mode Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-4 border-t border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                <button
                  onClick={() => setSelectedCategory('ALL')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategory === 'ALL'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  همه دسته‌ها ({formatToman(snapshot.products.length)})
                </button>
                <button
                  onClick={() => setSelectedCategory('CONSTRUCTION_TOOLS')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategory === 'CONSTRUCTION_TOOLS'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ابزارآلات ساختمانی
                </button>
                <button
                  onClick={() => setSelectedCategory('CAMPING_GEAR')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategory === 'CAMPING_GEAR'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  تجهیزات کمپینگ
                </button>
              </div>

              {/* Retail vs B2B Pricing Toggle */}
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                <button
                  onClick={() => setPriceMode('RETAIL')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    priceMode === 'RETAIL'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  قیمت تک‌فروشی
                </button>
                <button
                  onClick={() => setPriceMode('B2B')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    priceMode === 'B2B'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  قیمت همکاری (B2B)
                </button>
              </div>
            </div>

            {/* Search Input with Persian/Arabic digit normalization */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی نام کالا، برند یا کد SKU..."
                className="w-full pr-10 pl-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Product Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredProducts.map((product) => {
              const variant = snapshot.variants.find(
                (v) => v.productId === product.id
              );
              const stock = snapshot.stocks.find(
                (s) => s.variantId === variant?.id
              );
              const warehouse = snapshot.warehouses.find(
                (w) => w.id === stock?.warehouseId
              );
              const sellable = stock ? stock.onHand - stock.reserved : 0;
              const isOutOfStock = sellable <= 0;
              const imgSrc =
                PRODUCT_IMAGE_MAP[product.imageKey] || drillImg;
              const activePrice =
                priceMode === 'B2B'
                  ? variant?.b2bPriceToman
                  : variant?.priceToman;

              return (
                <article
                  key={product.id}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all duration-150"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-100">
                      <Image
                        src={imgSrc}
                        alt={product.titleFa}
                        fill
                        referrerPolicy="no-referrer"
                        className="object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>

                    <div className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{product.brandFa}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {product.skuBase}
                        </span>
                      </div>

                      <h3 className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2 min-h-[2.5rem]">
                        {product.titleFa}
                      </h3>

                      {variant && (
                        <div className="text-xs text-slate-600 space-y-1 pt-1 border-t border-slate-100">
                          <div>
                            <span>تنوع: </span>
                            <span className="font-medium text-slate-800">
                              {variant.colorFa} — {variant.sizeOrModelFa}
                            </span>
                          </div>
                          <div>
                            <span>گارانتی: </span>
                            <span>{variant.warrantyFa}</span>
                          </div>
                        </div>
                      )}

                      <div className="text-xs text-slate-500 pt-1">
                        <span>
                          ارز مبنا: {product.baseCurrencyPrice}{' '}
                          {product.currencyCode}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>کف سود: {product.floorMarginPercent}٪</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>
                          {product.isReturnable
                            ? 'قابل مرجوعی (۷ روز)'
                            : 'غیرقابل مرجوعی (پلمپ گازی)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 pt-3 border-t border-slate-100 bg-slate-50/50 space-y-3">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-slate-500">
                        {priceMode === 'B2B' ? 'قیمت همکار:' : 'قیمت مصرف‌کننده:'}
                      </span>
                      <div className="text-base font-bold text-slate-900 font-mono tabular-nums">
                        {formatToman(activePrice)}{' '}
                        <span className="text-xs font-normal text-slate-600">
                          تومان
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 truncate max-w-[150px]">
                        {warehouse?.cityFa || 'تهران'} ({warehouse?.code})
                      </span>
                      {isOutOfStock ? (
                        <span className="font-semibold text-red-600">
                          ناموجود
                        </span>
                      ) : (
                        <span className="font-medium text-emerald-700 tabular-nums">
                          موجود قابل فروش: {formatToman(sellable)} عدد
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() =>
                        stock && triggerDbAction('RESERVE_ONE', stock.id)
                      }
                      disabled={isOutOfStock || loadingDb || !stock}
                      className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                        isOutOfStock
                          ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          : 'bg-slate-900 text-white hover:bg-blue-600'
                      }`}
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>
                        {isOutOfStock
                          ? 'اتمام موجودی قابل فروش'
                          : 'رزرو بی‌سروصدا در سبد (۳۰ دقیقه)'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* SECTION 2 (NEW): CHAPTER 2 INTERACTIVE HUB — OTP/BFF, 8-ROLE RBAC & DUAL-MODE STORAGE */}
        <section
          id="chapter-2-hub"
          className="pt-12 border-t border-slate-200 space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>ماژول‌های اجرایی فصل ۲</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">
                  /api/bff/auth/otp · /api/bff/rbac · /api/bff/media
                </span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۱. مرکز کنترل فصل ۲: احراز هویت OTP، لایه BFF، ماتریس ۸ نقش RBAC و آپلود دوحالته
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                در این بخش می‌توانید ارسال پیامک خدماتی (کاوه‌نگار، ملی‌پیامک،
                SMS.ir) به همراه سد ضدتقلب (Rate Limit)، نشست امن کوکی{' '}
                <span className="font-mono">HttpOnly</span>، تفکیک دسترسی مدیر
                انبار به انبارهای مجاز و آپلود دوحالته روی والیوم رانفلر/لیارا و
                S3 را به‌صورت زنده آزمایش کنید.
              </p>
            </div>

            {/* Segmented Tab Controls for Chapter 2 Modules */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                onClick={() => setActiveCh2Tab('OTP_BFF')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh2Tab === 'OTP_BFF'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>۱. ورود OTP، ضدتقلب و کوکی BFF</span>
              </button>
              <button
                onClick={() => setActiveCh2Tab('RBAC_MATRIX')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh2Tab === 'RBAC_MATRIX'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>۲. ماتریس ۸ نقش RBAC و تفکیک انبار</span>
              </button>
              <button
                onClick={() => setActiveCh2Tab('DUAL_STORAGE')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCh2Tab === 'DUAL_STORAGE'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>۳. آپلود دوحالته (والیوم رانفلر/لیارا + S3)</span>
              </button>
            </div>
          </div>

          {/* CHAPTER 2 TAB 1: OTP Lookup + Sandbox SMS Inbox + Rate Limit + BFF HttpOnly Session */}
          {activeCh2Tab === 'OTP_BFF' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left/Right Form: Send & Verify OTP */}
              <div className="lg:col-span-6 p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-6">
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <h3 className="text-base font-bold text-slate-900">
                    درخواست پیامک خدماتی (Lookup Pattern) و ورود به نشست BFF
                  </h3>
                  <p className="text-xs text-slate-500">
                    پشتیبانی از اعداد فارسی و محدودیت ۳ درخواست در ۱۰ دقیقه برای
                    مقابله با SMS Bombing
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      انتخاب درگاه پیامکی خط خدماتی (آداپتور ماژولار)
                    </label>
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      {(['KAVENEGAR', 'MELIPAYAMAK', 'SMSIR'] as const).map(
                        (prov) => (
                          <button
                            key={prov}
                            type="button"
                            onClick={() => setSmsProvider(prov)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                              smsProvider === prov
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {prov === 'KAVENEGAR'
                              ? 'کاوه‌نگار (Lookup)'
                              : prov === 'MELIPAYAMAK'
                              ? 'ملی‌پیامک (پترن خدماتی)'
                              : 'SMS.ir (UltraFast)'}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      شماره موبایل مشتری یا کارمند (با ارقام فارسی یا انگلیسی)
                    </label>
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={otpPhoneInput}
                        onChange={(e) => setOtpPhoneInput(e.target.value)}
                        placeholder="09121112233"
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => handleRequestOtp(false)}
                        disabled={otpBusy}
                        className="px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 transition-colors whitespace-nowrap shrink-0"
                      >
                        ارسال کد ۵ رقمی OTP
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestOtp(true)}
                        disabled={otpBusy}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>تست سد ضدتقلب (Rate Limit)</span>
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={handleVerifyOtp}
                    className="pt-4 border-t border-slate-100 space-y-3"
                  >
                    <label className="block text-xs font-semibold text-slate-800">
                      کد تایید ۵ رقمی (تایید و صدور کوکی امن HttpOnly در لایه BFF)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={otpCodeInput}
                        onChange={(e) => setOtpCodeInput(e.target.value)}
                        placeholder="کد ۵ رقمی صندوق پیامک..."
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={otpBusy || !otpCodeInput}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap shrink-0"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>تایید کد و ایجاد نشست BFF</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Active BFF Session Box */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      وضعیت نشست لایه BFF (HttpOnly Cookie Session)
                    </span>
                    <button
                      type="button"
                      onClick={handleSilentRefresh}
                      disabled={otpBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>تست نوسازی بی‌صدا (Silent Refresh)</span>
                    </button>
                  </div>

                  {activeBffSession || snapshot.authSessions?.[0] ? (
                    <div className="text-xs space-y-1.5 text-slate-700">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">شناسه توکن نشست:</span>
                        <span
                          className="font-mono font-semibold text-slate-900 tabular-nums"
                          dir="ltr"
                        >
                          {(
                            activeBffSession || snapshot.authSessions?.[0]
                          )?.sessionTokenId.slice(0, 24)}
                          ...
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">موبایل احرازشده:</span>
                        <span
                          className="font-mono font-semibold text-slate-900 tabular-nums"
                          dir="ltr"
                        >
                          {(activeBffSession || snapshot.authSessions?.[0])?.phone}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">
                          تعداد نوسازی بی‌صدا (Refresh Count):
                        </span>
                        <span className="font-mono font-bold text-emerald-700 tabular-nums">
                          {formatToman(
                            (activeBffSession || snapshot.authSessions?.[0])
                              ?.refreshCount ?? 0
                          )}{' '}
                          مرتبه
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">انقضای کوکی (شمسی):</span>
                        <span className="font-mono tabular-nums">
                          {formatJalaliDateTime(
                            (activeBffSession || snapshot.authSessions?.[0])
                              ?.expiresAt
                          )}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      هنوز نشستی ثبت نشده است؛ یک کد OTP ارسال و تایید کنید تا
                      کوکی امن صادر شود.
                    </p>
                  )}
                </div>
              </div>

              {/* Sandbox OTP Inbox (Live SMS Preview Table) */}
              <div className="lg:col-span-6 p-6 lg:p-8 rounded-xl border border-slate-200 bg-slate-50 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      صندوق پیامک زنده محیط تست (Sandbox OTP Inbox)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      نمایش لحظه‌ای پیامک‌های پترن ارسالی و وضعیت سد ضدتقلب در
                      جدول <span className="font-mono">otp_requests</span>
                    </p>
                  </div>
                </div>

                {otpList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 bg-white rounded-lg border border-slate-200">
                    هنوز پیامکی ارسال نشده است. روی دکمه «ارسال کد ۵ رقمی OTP»
                    کلیک کنید تا پیامک در این صندوق ظاهر شود.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {otpList.slice(0, 5).map((otp) => (
                      <div
                        key={otp.id}
                        className={`p-4 rounded-lg border bg-white text-xs space-y-2 ${
                          otp.status === 'BLOCKED'
                            ? 'border-red-300 bg-red-50/40'
                            : otp.status === 'VERIFIED'
                            ? 'border-emerald-300'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="font-mono font-bold text-slate-900 tabular-nums">
                            گیرنده: {otp.phone} · درگاه: {otp.smsProvider}
                          </div>
                          <span
                            className={`font-semibold ${
                              otp.status === 'BLOCKED'
                                ? 'text-red-700'
                                : otp.status === 'VERIFIED'
                                ? 'text-emerald-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {otp.status === 'BLOCKED'
                              ? 'مسدودشده توسط Rate Limit'
                              : otp.status === 'VERIFIED'
                              ? 'مصرف و تاییدشده'
                              : 'در انتظار تایید (۲ دقیقه)'}
                          </span>
                        </div>

                        {otp.status === 'BLOCKED' ? (
                          <p className="text-red-700 leading-relaxed">
                            هشدار امنیتی: ارسال پیامک به دلیل عبور از سقف مجاز ۳
                            درخواست در ۱۰ دقیقه توسط سد ضدتقلب مسدود شد.
                          </p>
                        ) : (
                          <div className="p-2.5 rounded bg-slate-50 border border-slate-200/80 text-slate-800 flex items-center justify-between">
                            <span>
                              فولاد و قله — کد تایید ورود شما (پترن{' '}
                              <span className="font-mono">{otp.patternName}</span>
                              ):
                            </span>
                            <button
                              type="button"
                              onClick={() => setOtpCodeInput(otp.sandboxCodePreview)}
                              className="font-mono text-sm font-bold text-blue-600 hover:underline tabular-nums"
                            >
                              {otp.sandboxCodePreview} (کلیک جهت کپی در فرم)
                            </button>
                          </div>
                        )}

                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                          <span>IP: {otp.ipAddress} · تلاش خطا: {otp.verifyAttempts}/5</span>
                          <span>انقضا: {formatJalaliDateTime(otp.expiresAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CHAPTER 2 TAB 2: 8-Role Multi-Role RBAC Matrix & Warehouse Scope Guard Simulator */}
          {activeCh2Tab === 'RBAC_MATRIX' && (
            <div className="space-y-8">
              {/* Guard Simulator Panel */}
              <div className="p-6 lg:p-8 rounded-xl border border-slate-200 bg-slate-50 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      شبیه‌ساز زنده گارد دسترسی چندنقشی و محدوده انبار مجاز (RBAC Guard Tester)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      یک کارمند، یک عملیات و یک انبار هدف را انتخاب کنید تا هسته
                      RBAC سمت سرور اجازه یا رد دسترسی را بررسی کند.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleEvaluateGuard}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    بررسی مجوز دسترسی در سرور (BFF Guard)
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      ۱. انتخاب کارمند (دارای یک یا چند نقش هم‌زمان)
                    </label>
                    <select
                      value={selectedGuardUserId}
                      onChange={(e) =>
                        setSelectedGuardUserId(Number(e.target.value))
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {staffList.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullNameFa || u.email} — [{u.roles.join(' + ')}]
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      ۲. عملیات درخواستی در پنل مدیریت / انبار
                    </label>
                    <select
                      value={selectedPermissionCode}
                      onChange={(e) => setSelectedPermissionCode(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {PERMISSION_ACTIONS.map((act) => (
                        <option key={act.code} value={act.code}>
                          {act.titleFa}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      ۳. انبار هدف (برای عملیات انبارداری)
                    </label>
                    <select
                      value={selectedTargetWarehouseId}
                      onChange={(e) =>
                        setSelectedTargetWarehouseId(Number(e.target.value))
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {snapshot.warehouses.map((wh) => (
                        <option key={wh.id} value={wh.id}>
                          انبار #{wh.id}: {wh.nameFa} ({wh.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {guardDecision && (
                  <div
                    className={`p-4 rounded-lg border text-xs flex items-center justify-between gap-4 ${
                      guardDecision.allowed
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {guardDecision.allowed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                      <span className="font-medium">{guardDecision.reasonFa}</span>
                    </div>
                    <span className="font-mono font-bold shrink-0">
                      {guardDecision.allowed ? '200 OK ALLOWED' : '403 FORBIDDEN'}
                    </span>
                  </div>
                )}
              </div>

              {/* Live Multi-Role Staff Matrix Table */}
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      ماتریس تعاملی کارمندان، ۸ نقش سازمانی و تفکیک انبارهای مجاز
                    </h4>
                    <p className="text-xs text-slate-500">
                      با کلیک روی هر نقش یا انبار، دسترسی کارمند به‌صورت زنده در
                      جدول <span className="font-mono">users</span> دیتابیس
                      PostgreSQL تغییر می‌کند.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3.5 px-4">کارمند / مشخصات</th>
                        <th className="py-3.5 px-4">
                          تخصیص هم‌زمان از میان ۸ نقش سند (Multi-Role RBAC)
                        </th>
                        <th className="py-3.5 px-4">
                          انبارهای مجاز (ویژه نقش مدیر انبار)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {staffList.map((staff) => (
                        <tr key={staff.id} className="hover:bg-slate-50/60">
                          <td className="py-4 px-4 align-top w-64">
                            <div className="font-bold text-slate-900">
                              {staff.fullNameFa || staff.email}
                            </div>
                            <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                              {staff.phone || staff.uid}
                            </div>
                          </td>

                          <td className="py-4 px-4 align-top">
                            <div className="flex flex-wrap gap-1.5">
                              {OFFICIAL_RBAC_ROLES.map((roleDef) => {
                                const hasRole = staff.roles.includes(
                                  roleDef.code
                                );
                                return (
                                  <button
                                    key={roleDef.code}
                                    type="button"
                                    disabled={loadingDb}
                                    onClick={() =>
                                      handleToggleUserRoleOrWarehouse(
                                        staff,
                                        roleDef.code,
                                        undefined
                                      )
                                    }
                                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                                      hasRole
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                                    }`}
                                    title={roleDef.scopeDescriptionFa}
                                  >
                                    {hasRole ? '✓ ' : '+ '}
                                    {roleDef.titleFa}
                                  </button>
                                );
                              })}
                            </div>
                          </td>

                          <td className="py-4 px-4 align-top w-80">
                            <div className="flex flex-col gap-1.5">
                              {snapshot.warehouses.map((wh) => {
                                const isWhAllowed = (
                                  staff.allowedWarehouseIds || []
                                ).includes(wh.id);
                                return (
                                  <button
                                    key={wh.id}
                                    type="button"
                                    disabled={loadingDb}
                                    onClick={() =>
                                      handleToggleUserRoleOrWarehouse(
                                        staff,
                                        undefined,
                                        wh.id
                                      )
                                    }
                                    className={`px-3 py-1.5 text-xs font-medium rounded-md border text-right transition-colors flex items-center justify-between ${
                                      isWhAllowed
                                        ? 'bg-blue-50 text-blue-900 border-blue-300'
                                        : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
                                    }`}
                                  >
                                    <span className="truncate">
                                      انبار #{wh.id}: {wh.code}
                                    </span>
                                    <span className="font-semibold shrink-0 mr-2">
                                      {isWhAllowed ? 'مجاز ✓' : 'غیرمجاز'}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CHAPTER 2 TAB 3: Dual-Mode Media Uploader (Runflare/Liara Persistent Volume + S3 Presigned URL) */}
          {activeCh2Tab === 'DUAL_STORAGE' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Upload / Presign Form */}
              <form
                onSubmit={handleDualModeUpload}
                className="lg:col-span-5 p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-5"
              >
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <h3 className="text-base font-bold text-slate-900">
                    موتور آپلود دوحالته: والیوم پایدار رانفلر/لیارا + S3
                  </h3>
                  <p className="text-xs text-slate-500">
                    انتخاب بین ذخیره مستقیم روی دیسک والیوم متصل به کانتینر یا
                    صدور لینک امضاشده Presigned URL برای S3
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-800">
                    حالت ذخیره‌سازی (Storage Engine Mode)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStorageMode('LIARA_RUNFLARE_VOLUME')}
                      className={`p-3 rounded-lg border text-right transition-colors ${
                        storageMode === 'LIARA_RUNFLARE_VOLUME'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <HardDrive className="w-3.5 h-3.5" />
                        <span>والیوم پایدار رانفلر / لیارا</span>
                      </div>
                      <p
                        className={`text-[11px] mt-1 ${
                          storageMode === 'LIARA_RUNFLARE_VOLUME'
                            ? 'text-slate-300'
                            : 'text-slate-500'
                        }`}
                      >
                        ذخیره روی دیسک مونت‌شده (/storage/uploads)
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStorageMode('S3_PRESIGNED')}
                      className={`p-3 rounded-lg border text-right transition-colors ${
                        storageMode === 'S3_PRESIGNED'
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <CloudUpload className="w-3.5 h-3.5" />
                        <span>Object Storage (S3)</span>
                      </div>
                      <p
                        className={`text-[11px] mt-1 ${
                          storageMode === 'S3_PRESIGNED'
                            ? 'text-blue-100'
                            : 'text-slate-500'
                        }`}
                      >
                        صدور Presigned URL با امضای AWS V4
                      </p>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                    دسته‌بندی فایل فنی / چندرسانه‌ای کالا
                  </label>
                  <select
                    value={mediaCategory}
                    onChange={(e) =>
                      setMediaCategory(
                        e.target.value as
                          | 'PRODUCT_IMAGE'
                          | 'UNBOXING_VIDEO'
                          | 'TECHNICAL_PDF'
                      )
                    }
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    <option value="TECHNICAL_PDF">
                      کاتالوگ PDF و دفترچه راهنمای ابزار/کمپینگ
                    </option>
                    <option value="UNBOXING_VIDEO">
                      ویدیوی آنباکسینگ و تست عملی ابزار (MP4)
                    </option>
                    <option value="PRODUCT_IMAGE">
                      تصویر گالری زوم باکیفیت (WebP / JPG)
                    </option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      عنوان فارسی فایل
                    </label>
                    <input
                      type="text"
                      value={mediaTitleFa}
                      onChange={(e) => setMediaTitleFa(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      نام فایل (File Name)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={mediaFileName}
                      onChange={(e) => setMediaFileName(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                {storageMode === 'LIARA_RUNFLARE_VOLUME' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      محتوای متنی نمونه جهت نوشتن واقعی روی والیوم دیسک
                    </label>
                    <textarea
                      rows={2}
                      value={mediaSampleContent}
                      onChange={(e) => setMediaSampleContent(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={uploadingMedia}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 transition-colors whitespace-nowrap shrink-0"
                >
                  {uploadingMedia
                    ? 'در حال پردازش در موتور رسانه...'
                    : storageMode === 'LIARA_RUNFLARE_VOLUME'
                    ? 'ذخیره مستقیم روی والیوم پایدار (رانفلر / لیارا) و ثبت در دیتابیس'
                    : 'تولید لینک Presigned URL (S3 Signature V4) و ثبت در دیتابیس'}
                </button>
              </form>

              {/* Media Assets Table */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      فهرست فایل‌های ثبت‌شده در جدول{' '}
                      <span className="font-mono">media_assets</span>
                    </h4>
                    <p className="text-xs text-slate-500">
                      شامل مسیرهای والیوم پایدار رانفلر/لیارا و کلیدهای امضاشده
                      باکت S3 به همراه چک‌سام SHA-256
                    </p>
                  </div>
                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-3 px-4">عنوان و نام فایل</th>
                        <th className="py-3 px-4">حالت ذخیره‌سازی</th>
                        <th className="py-3 px-4">
                          مسیر والیوم یا لینک امضاشده S3
                        </th>
                        <th className="py-3 px-4">حجم و چک‌سام SHA-256</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {mediaList.map((asset) => (
                        <tr key={asset.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">
                              {asset.titleFa}
                            </div>
                            <div className="font-mono text-slate-500 mt-0.5" dir="ltr">
                              {asset.fileName}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`font-semibold ${
                                asset.storageMode === 'LIARA_RUNFLARE_VOLUME'
                                  ? 'text-emerald-700'
                                  : 'text-blue-700'
                              }`}
                            >
                              {asset.storageMode === 'LIARA_RUNFLARE_VOLUME'
                                ? 'والیوم پایدار (رانفلر/لیارا)'
                                : 'S3 Presigned URL (AWS V4)'}
                            </span>
                            <div className="text-slate-500 mt-0.5">
                              {asset.mediaCategory} · {asset.mimeType}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 max-w-xs">
                            <div
                              className="font-mono text-[11px] text-slate-800 truncate"
                              dir="ltr"
                              title={asset.volumePathOrS3Key}
                            >
                              {asset.volumePathOrS3Key}
                            </div>
                            {asset.storageMode === 'LIARA_RUNFLARE_VOLUME' ? (
                              <a
                                href={asset.publicOrSignedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-blue-600 hover:underline inline-block mt-0.5"
                              >
                                مشاهده محتوای فایل از والیوم دیسک
                              </a>
                            ) : (
                              <div
                                className="font-mono text-[10px] text-slate-500 truncate mt-0.5"
                                dir="ltr"
                                title={asset.publicOrSignedUrl}
                              >
                                {asset.publicOrSignedUrl}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-600">
                            <div>{formatToman(asset.sizeBytes)} بایت</div>
                            <div className="text-[10px] text-slate-400" dir="ltr">
                              SHA256: {asset.sha256Checksum.slice(0, 12)}...
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* SECTION 3: Interactive Iranian Zod Validator Lab */}
        <section
          id="zod-lab"
          className="pt-12 border-t border-slate-200 space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>پکیج مشترک اعتبارسنجی (فصل ۱)</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">lib/validators/iranian-zod.ts</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>کلاینت + سرور BFF</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۲. آزمایشگاه زنده اعتبارسنج‌های الگوریتمی ایران (Zod)
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                تمامی ورودی‌ها ابتدا از لایه نرمال‌ساز اعداد فارسی (`۰-۹`) و عربی
                (`٠-٩`) عبور کرده و سپس با الگوریتم‌های ریاضی کد ملی (Mod-11)،
                شماره شبا (ISO-7064 Mod 97-10)، کارت بانکی شتاب (Luhn Mod-10) و
                کد پستی ۱۰ رقمی پیش از ارسال به درگاه یا استعلام مقطعی{' '}
                <span className="font-mono">api.ir</span> اعتبارسنجی می‌شوند.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={applyValidPersianPreset}
                className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                پر کردن با نمونه معتبر (ارقام فارسی)
              </button>
              <button
                type="button"
                onClick={applyInvalidChecksumPreset}
                className="px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
              >
                تست نمونه دارای خطای رقم کنترل
              </button>
            </div>
          </div>

          <form
            onSubmit={handleServerZodVerification}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <div className="lg:col-span-7 p-6 lg:p-8 rounded-xl border border-slate-200 bg-white space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    شماره موبایل (پشتیبانی از ۰۹، +98 و ارقام فارسی)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={mobileInput}
                    onChange={(e) => setMobileInput(e.target.value)}
                    className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                      mobileReport.valid
                        ? 'border-slate-300 focus:border-blue-600'
                        : 'border-red-400 bg-red-50/30'
                    }`}
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={
                        mobileReport.valid ? 'text-emerald-700' : 'text-red-600'
                      }
                    >
                      {mobileReport.reasonFa}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    کد ملی ۱۰ رقمی (الگوریتم رقم کنترل Modulo-11)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={nationalCodeInput}
                    onChange={(e) => setNationalCodeInput(e.target.value)}
                    className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                      nationalReport.valid
                        ? 'border-slate-300 focus:border-blue-600'
                        : 'border-red-400 bg-red-50/30'
                    }`}
                  />
                  <div className="text-xs">
                    <span
                      className={
                        nationalReport.valid
                          ? 'text-emerald-700'
                          : 'text-red-600'
                      }
                    >
                      {nationalReport.reasonFa}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-800">
                  شماره شبا ۲۶ کاراکتری (استاندارد بانکی ISO 7064 Mod 97-10)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={shebaInput}
                  onChange={(e) => setShebaInput(e.target.value)}
                  className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                    shebaReport.valid
                      ? 'border-slate-300 focus:border-blue-600'
                      : 'border-red-400 bg-red-50/30'
                  }`}
                />
                <div className="text-xs">
                  <span
                    className={
                      shebaReport.valid ? 'text-emerald-700' : 'text-red-600'
                    }
                  >
                    {shebaReport.reasonFa}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    شماره کارت ۱۶ رقمی شتاب (الگوریتم Luhn Mod-10)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={bankCardInput}
                    onChange={(e) => setBankCardInput(e.target.value)}
                    className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                      bankCardReport.valid
                        ? 'border-slate-300 focus:border-blue-600'
                        : 'border-red-400 bg-red-50/30'
                    }`}
                  />
                  <div className="text-xs">
                    <span
                      className={
                        bankCardReport.valid
                          ? 'text-emerald-700'
                          : 'text-red-600'
                      }
                    >
                      {bankCardReport.reasonFa}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    کد پستی ۱۰ رقمی (استاندارد شرکت ملی پست ایران)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={postalCodeInput}
                    onChange={(e) => setPostalCodeInput(e.target.value)}
                    className={`w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border focus:outline-none ${
                      postalReport.valid
                        ? 'border-slate-300 focus:border-blue-600'
                        : 'border-red-400 bg-red-50/30'
                    }`}
                  />
                  <div className="text-xs">
                    <span
                      className={
                        postalReport.valid ? 'text-emerald-700' : 'text-red-600'
                      }
                    >
                      {postalReport.reasonFa}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
                <div className="text-xs text-slate-500">
                  آماده ارسال به لایه BFF جهت تایید نهایی سمت سرور
                </div>
                <button
                  type="submit"
                  disabled={verifyingServer}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                >
                  {verifyingServer
                    ? 'در حال بررسی در سرور BFF...'
                    : 'اجرای اعتبارسنجی هم‌زمان در سرور (BFF)'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 p-6 lg:p-8 rounded-xl border border-slate-200 bg-slate-50 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    خروجی نرمال‌سازی‌شده (Latin Normalized Output)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    مقادیر استانداردشده پیش از ذخیره در PostgreSQL یا ارسال به{' '}
                    <span className="font-mono">api.ir</span>
                  </p>
                </div>
                <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between py-2 border-b border-slate-200/80">
                  <span className="text-slate-600">موبایل استاندارد:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums" dir="ltr">
                    {mobileReport.normalized || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-200/80">
                  <span className="text-slate-600">کد ملی + رقم کنترل Mod-11:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums" dir="ltr">
                    {nationalReport.normalized || '—'} (Check:{' '}
                    {nationalReport.expectedCheckDigit ?? '—'})
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-200/80">
                  <span className="text-slate-600">شبا + باقیمانده Mod-97:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums" dir="ltr">
                    {shebaReport.normalized.slice(0, 10)}... (Mod97:{' '}
                    {shebaReport.mod97Remainder ?? '—'})
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-200/80">
                  <span className="text-slate-600">تشخیص بانک از پیش‌شماره کارت:</span>
                  <span className="font-semibold text-slate-900">
                    {bankCardReport.bankNameFa}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-600">کد پستی استاندارد:</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums" dir="ltr">
                    {postalReport.normalized || '—'}
                  </span>
                </div>
              </div>

              {serverVerifyResult && (
                <div
                  className={`p-4 rounded-lg border text-xs space-y-2 ${
                    serverVerifyResult.allValid
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <div className="font-bold flex items-center justify-between">
                    <span>
                      {serverVerifyResult.allValid
                        ? 'تایید نهایی اسکیمای Zod در لایه سرور (BFF)'
                        : 'رد درخواست در لایه سرور به دلیل خطای الگوریتمی'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {serverVerifyResult.checkedAt}
                    </span>
                  </div>
                  {serverVerifyResult.normalizedPayload && (
                    <div className="font-mono text-[11px] bg-white/80 p-2.5 rounded border border-emerald-200/60 overflow-x-auto" dir="ltr">
                      {JSON.stringify(serverVerifyResult.normalizedPayload)}
                    </div>
                  )}
                </div>
              )}
            </div>
          </form>
        </section>

        {/* SECTION 4: Future-Proof PostgreSQL Schema & Silent Reservation Inspector */}
        <section
          id="schema-inspector"
          className="pt-12 border-t border-slate-200 space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>دیتابیس رابطه‌ای PostgreSQL (Cloud SQL)</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">src/db/schema.ts</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>۱۲ جدول فعال در فصل ۱ و ۲</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۳. کاوشگر زنده جداول PostgreSQL و شبیه‌ساز رزرو بی‌سروصدا
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                در جدول زیر می‌توانید رکوردهای واقعی ثبت‌شده در دیتابیس
                PostgreSQL را بررسی کرده و فرمول{' '}
                <span className="font-mono">sellable = on_hand - reserved</span>{' '}
                و تاریخچه کامل <span className="font-mono">Audit Logs</span> را
                مشاهده کنید.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => triggerDbAction('RESEED')}
                disabled={loadingDb}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingDb ? 'animate-spin' : ''}`}
                />
                <span>همگام‌سازی مجدد داده‌های پایه فصل ۱ و ۲</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              onClick={() => setActiveSchemaTab('INVENTORY')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSchemaTab === 'INVENTORY'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              موجودی چندانباری و رزرو بی‌سروصدا ({formatToman(snapshot.stocks.length)})
            </button>
            <button
              onClick={() => setActiveSchemaTab('PRODUCTS')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSchemaTab === 'PRODUCTS'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              تنوع‌ها و بهای تمام‌شده (میانگین موزون / جایگزینی ارزی)
            </button>
            <button
              onClick={() => setActiveSchemaTab('ORDERS')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSchemaTab === 'ORDERS'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              سفارش‌ها و کلیدهای آینده‌نگر (vendor / warehouse / affiliate)
            </button>
            <button
              onClick={() => setActiveSchemaTab('AUDIT')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSchemaTab === 'AUDIT'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              تاریخچه ممیزی (Audit Logs — {formatToman(snapshot.auditLogs.length)})
            </button>
          </div>

          {activeSchemaTab === 'INVENTORY' && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3.5 px-4">کد تنوع (SKU) و نام کالا</th>
                      <th className="py-3.5 px-4">کلید انبار (warehouse_id)</th>
                      <th className="py-3.5 px-4">فروشنده (vendor_id)</th>
                      <th className="py-3.5 px-4">فیزیکی (on_hand)</th>
                      <th className="py-3.5 px-4">رزرو قفل‌شده (reserved)</th>
                      <th className="py-3.5 px-4">قابل فروش (sellable)</th>
                      <th className="py-3.5 px-4">نقطه سفارش مجدد</th>
                      <th className="py-3.5 px-4 text-left">
                        عملیات تست رزرو بی‌سروصدا
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.stocks.map((stock) => {
                      const variant = snapshot.variants.find(
                        (v) => v.id === stock.variantId
                      );
                      const product = snapshot.products.find(
                        (p) => p.id === variant?.productId
                      );
                      const warehouse = snapshot.warehouses.find(
                        (w) => w.id === stock.warehouseId
                      );
                      const sellable = stock.onHand - stock.reserved;
                      const isLowStock = sellable <= stock.reorderPoint;

                      return (
                        <tr
                          key={stock.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">
                              {product?.titleFa}
                            </div>
                            <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                              {variant?.sku} · {variant?.colorFa}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                            #{stock.warehouseId} ({warehouse?.code})
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                            #{stock.vendorId} (MAIN_STORE)
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-slate-900">
                            {formatToman(stock.onHand)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-amber-700">
                            {formatToman(stock.reserved)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums">
                            <span
                              className={`font-bold ${
                                sellable <= 0
                                  ? 'text-red-600'
                                  : isLowStock
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {formatToman(sellable)} واحد
                            </span>
                            {isLowStock && sellable > 0 && (
                              <span className="mr-2 text-[11px] text-amber-700">
                                (نزدیک به نقطه سفارش)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-600">
                            {formatToman(stock.reorderPoint)} واحد
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() =>
                                  triggerDbAction('RESERVE_ONE', stock.id)
                                }
                                disabled={loadingDb || sellable <= 0}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded hover:bg-blue-600 disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap shrink-0"
                              >
                                <Lock className="w-3 h-3" />
                                <span>+ رزرو ۱ واحد</span>
                              </button>
                              <button
                                onClick={() =>
                                  triggerDbAction('RELEASE_ONE', stock.id)
                                }
                                disabled={loadingDb || stock.reserved <= 0}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                              >
                                <Unlock className="w-3 h-3" />
                                <span>آزادسازی</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSchemaTab === 'PRODUCTS' && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3.5 px-4">کد SKU و تنوع ماتریسی</th>
                      <th className="py-3.5 px-4">قیمت تک‌فروشی (تومان)</th>
                      <th className="py-3.5 px-4">قیمت همکاری B2B (تومان)</th>
                      <th className="py-3.5 px-4">
                        بهای تمام‌شده میانگین موزون
                      </th>
                      <th className="py-3.5 px-4">
                        قیمت جایگزینی ارزی روز (Replacement)
                      </th>
                      <th className="py-3.5 px-4">
                        سود واقعی پس از جایگزینی ارزی
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.variants.map((v) => {
                      const realMarginToman =
                        v.priceToman - v.replacementCostToman;
                      const accountingMarginToman =
                        v.priceToman - v.weightedAvgCostToman;
                      return (
                        <tr key={v.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4">
                            <div className="font-mono font-semibold text-slate-900">
                              {v.sku}
                            </div>
                            <div className="text-slate-500 mt-0.5">
                              {v.colorFa} · {v.sizeOrModelFa}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-slate-900">
                            {formatToman(v.priceToman)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-blue-700 font-semibold">
                            {formatToman(v.b2bPriceToman)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                            {formatToman(v.weightedAvgCostToman)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                            {formatToman(v.replacementCostToman)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums">
                            <span className="font-bold text-emerald-700">
                              +{formatToman(realMarginToman)} تومان
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              (سود حسابداری: +{formatToman(accountingMarginToman)})
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSchemaTab === 'ORDERS' && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3.5 px-4">شماره سفارش</th>
                      <th className="py-3.5 px-4">فروشنده (vendor_id)</th>
                      <th className="py-3.5 px-4">انبار مبدا (warehouse_id)</th>
                      <th className="py-3.5 px-4">
                        کد معرف (affiliate_code)
                      </th>
                      <th className="py-3.5 px-4">کانال فروش و حامل</th>
                      <th className="py-3.5 px-4">مبلغ کل (تومان)</th>
                      <th className="py-3.5 px-4">
                        انقضای قفل ۳۰ دقیقه‌ای (شمسی)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.orders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900 tabular-nums">
                          {ord.orderNumber}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                          vendor_id: #{ord.vendorId}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                          warehouse_id: #{ord.warehouseId}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-blue-700">
                          {ord.affiliateCode || '—'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span>{ord.salesChannel}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>{ord.shippingCarrier}</span>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-slate-900">
                          {formatToman(ord.totalAmountToman)}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                          {formatJalaliDateTime(ord.reservedUntil)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSchemaTab === 'AUDIT' && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-3.5 px-4">شناسه</th>
                      <th className="py-3.5 px-4">کاربر عمل‌کننده و نقش</th>
                      <th className="py-3.5 px-4">نوع رویداد (Action)</th>
                      <th className="py-3.5 px-4">موجودیت هدف</th>
                      <th className="py-3.5 px-4">جزئیات تغییرات (Diff JSON)</th>
                      <th className="py-3.5 px-4">زمان ثبت (تقویم شمسی)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {snapshot.auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500">
                          #{log.id}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-mono font-semibold text-slate-900">
                            {log.actorUid}
                          </span>
                          <span className="mx-1.5 text-slate-400">·</span>
                          <span className="text-slate-600">{log.actorRole}</span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-blue-700 font-medium">
                          {log.action}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-700">
                          {log.entityType} ({log.entityId})
                        </td>
                        <td
                          className="py-3.5 px-4 font-mono text-[11px] text-slate-600 max-w-xs truncate"
                          dir="ltr"
                        >
                          {JSON.stringify(log.diffJson)}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                          {formatJalaliDateTime(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* SECTION 5: 18-Chapter Roadmap & Architecture Blueprint */}
        <section
          id="roadmap"
          className="pt-12 border-t border-slate-200 space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span>زنجیره هدایت پروژه</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono">docs/PROGRESS.md</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>فصل ۱ و ۲ تکمیل‌شده</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                ۰۴. نقشه راه فازبندی‌شده ۱۸ فصلی پروژه
              </h2>
              <p className="text-sm text-slate-600 max-w-3xl">
                فصل اول و دوم به‌طور کامل روی دیتابیس PostgreSQL پیاده‌سازی و
                تست شده‌اند. در گام بعدی آماده ورود به **فصل سوم (کاتالوگ
                ماتریسی، مشخصات فنی، ویدیو/PDF، ابزار مقایسه، استعلام قیمت و
                جستجوی هوشمند)** هستیم.
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                onClick={() => setRoadmapPhase(0)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roadmapPhase === 0
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                همه ۱۸ فصل
              </button>
              <button
                onClick={() => setRoadmapPhase(1)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roadmapPhase === 1
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                فاز ۱: MVP (فصل ۱ تا ۱۰)
              </button>
              <button
                onClick={() => setRoadmapPhase(2)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roadmapPhase === 2
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                فاز ۲: اتوماسیون و مالی (۱۱ تا ۱۵)
              </button>
              <button
                onClick={() => setRoadmapPhase(3)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roadmapPhase === 3
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                فاز ۳: مارکت‌پلیس (۱۶ تا ۱۸)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredChapters.map((item) => (
              <div
                key={item.ch}
                className={`p-5 rounded-xl border transition-colors flex flex-col justify-between gap-4 ${
                  item.done
                    ? 'border-blue-600 bg-blue-50/20'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-500 tabular-nums">
                      فصل {formatToman(item.ch)} · فاز {formatToman(item.phase)}
                    </span>
                    {item.done ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                        <PackageCheck className="w-3.5 h-3.5" />
                        <span>تکمیل و مستقرشده</span>
                      </span>
                    ) : (
                      <span className="text-slate-400">در نوبت ساخت</span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-8 px-6 lg:px-12 mt-16">
        <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            <span>
              فولاد و قله — سامانه فروشگاهی ابزارآلات ساختمانی و تجهیزات کمپینگ
            </span>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <span>فصل ۱ و ۲ از نقشه راه ۱۸ فصلی</span>
          </div>
          <div className="font-mono tabular-nums">
            تاریخ امروز: {formatJalaliDate(new Date())}
          </div>
        </div>
      </footer>
    </div>
  );
}
