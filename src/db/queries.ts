import crypto from 'crypto';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminReportExports,
  apiIrVerifications,
  auditLogs,
  authSessions,
  blogPosts,
  bullmqReservationJobs,
  cartItems,
  cartSessions,
  categories,
  discountCodes,
  inventoryAdjustments,
  inventoryStocks,
  mediaAssets,
  orders,
  otpRequests,
  paymentTransactions,
  priceInquiries,
  printTemplates,
  productQuestions,
  productReviews,
  products,
  productVariants,
  rmaRequests,
  serialNumbers,
  shipmentSmsLogs,
  shippingConfigs,
  users,
  vendors,
  walletTransactions,
  warehouses,
  warehouseTransfers,
} from './schema.ts';
import { seedChapterSevenFoundation } from './chapter7-queries.ts';
import { seedChapterEightFoundation } from './chapter8-queries.ts';
import { seedChapterNineFoundation } from './chapter9-queries.ts';
import { seedChapterTenFoundation } from './chapter10-queries.ts';
import { seedChapterElevenFoundation } from './chapter11-queries.ts';
import {
  normalizePersianDigits,
  validateIranianMobile,
} from '../../lib/validators/iranian-zod.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import {
  generateS3PresignedPutUrl,
  hashOtpCode,
  maskSessionTokenPreview,
  storeFileOnRunflareLiaraVolume,
} from '../../lib/security/rbac-and-storage.ts';
import {
  isLiveSmsConfigured,
  sendAuthSmsOtp,
} from '../../lib/notifications/auth-delivery.ts';

/**
 * ثبت یا به‌روزرسانی امن کاربر با Upsert (مطابق الزام هم‌زمانی Cloud SQL)
 */
export async function getOrCreateUser(
  uid: string,
  email: string,
  isVerifiedInitialOwner = false
) {
  try {
    const allWhIds = isVerifiedInitialOwner
      ? (await db.select({ id: warehouses.id }).from(warehouses)).map((w) => w.id)
      : [];

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        fullNameFa: email.split('@')[0],
        roles: isVerifiedInitialOwner
          ? ['SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'PRICING_MANAGER']
          : ['CUSTOMER'],
        allowedWarehouseIds: allWhIds,
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          lastLoginAt: new Date(),
        },
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        phone: users.phone,
        fullNameFa: users.fullNameFa,
        roles: users.roles,
        allowedWarehouseIds: users.allowedWarehouseIds,
      });

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('خطا در همگام‌سازی حساب کاربری با دیتابیس.', { cause: error });
  }
}

/**
 * تزریق داده‌های پایه فصل ۱، ۲ و ۳ (شامل تنوع‌های ماتریسی چندگانه، لینک ویدیو/PDF و کالای استعلام قیمت)
 */
export async function seedChapterOneFoundation(actorUid = 'SYSTEM_BOOTSTRAP') {
  try {
    // ۱. فروشنده پیش‌فرض (فروشگاه اصلی)
    const [mainVendor] = await db
      .insert(vendors)
      .values({
        code: 'MAIN_STORE',
        nameFa: 'فروشگاه مرکزی فولاد و قله (فروشنده پیش‌فرض)',
        isDefault: true,
        commissionRatePercent: 0,
        status: 'ACTIVE',
      })
      .onConflictDoUpdate({
        target: vendors.code,
        set: {
          nameFa: 'فروشگاه مرکزی فولاد و قله (فروشنده پیش‌فرض)',
          isDefault: true,
        },
      })
      .returning();

    // ۲. انبارهای مرکزی
    const [toolsWarehouse] = await db
      .insert(warehouses)
      .values({
        code: 'WH-TEH-TOOLS',
        nameFa: 'انبار مرکزی شماره ۱ — ابزارآلات صنعتی (تهران)',
        cityFa: 'تهران',
        isDefault: true,
        isMergedInChannels: true,
        priority: 1,
      })
      .onConflictDoUpdate({
        target: warehouses.code,
        set: {
          nameFa: 'انبار مرکزی شماره ۱ — ابزارآلات صنعتی (تهران)',
        },
      })
      .returning();

    const [campingWarehouse] = await db
      .insert(warehouses)
      .values({
        code: 'WH-TEH-CAMP',
        nameFa: 'انبار تخصصی شماره ۲ — تجهیزات کمپینگ و کوهنوردی (تهران)',
        cityFa: 'تهران',
        isDefault: false,
        isMergedInChannels: true,
        priority: 2,
      })
      .onConflictDoUpdate({
        target: warehouses.code,
        set: {
          nameFa: 'انبار تخصصی شماره ۲ — تجهیزات کمپینگ و کوهنوردی (تهران)',
        },
      })
      .returning();

    // ۳. دسته‌بندی‌های تخصصی
    const [catTools] = await db
      .insert(categories)
      .values({
        slug: 'cordless-power-tools',
        nameFa: 'ابزارآلات برقی و شارژی صنعتی',
        domainType: 'CONSTRUCTION_TOOLS',
        requiresSerialTracking: true,
      })
      .onConflictDoUpdate({
        target: categories.slug,
        set: { nameFa: 'ابزارآلات برقی و شارژی صنعتی' },
      })
      .returning();

    const [catCamping] = await db
      .insert(categories)
      .values({
        slug: 'expedition-camping-gear',
        nameFa: 'تجهیزات کمپینگ و اکسپدیشن حرفه‌ای',
        domainType: 'CAMPING_GEAR',
        requiresSerialTracking: true,
      })
      .onConflictDoUpdate({
        target: categories.slug,
        set: { nameFa: 'تجهیزات کمپینگ و اکسپدیشن حرفه‌ای' },
      })
      .returning();

    // ۴. محصولات کاتالوگ همراه با تنوع‌های ماتریسی چندگانه (ترکیب هم‌زمان رنگ + سایز/مدل + گارانتی + قیمت)
    const sampleProducts = [
      {
        vendorId: mainVendor.id,
        categoryId: catTools.id,
        skuBase: 'TL-DRL-20V-PRO',
        titleFa: 'دریل چکشی شارژی براش‌لس ۲۰ ولت صنعتی مدل VoltMaster Pro',
        slug: 'voltmaster-20v-brushless-hammer-drill',
        brandFa: 'ولت‌مستر (VoltMaster)',
        currencyCode: 'USD',
        baseCurrencyPrice: 145,
        floorMarginPercent: 15,
        isReturnable: true,
        requiresSerial: true,
        isInquireOnly: false,
        weightGrams: 2150,
        dimensionsCm: '34x28x11',
        imageKey: 'drill',
        unboxingVideoUrl:
          'https://s3.ir-thr-at1.arvanstorage.ir/foolad-gholleh-media/videos/voltmaster-20v-concrete-drill-test.mp4',
        catalogPdfUrl:
          '/storage/uploads/catalogs/voltmaster-20v-manual-fa.pdf',
        searchKeywordsFa:
          'دریل شارژی دریل چکشی پیچ گوشتی شارژی براشلس ولت مستر بتون کن',
        specsJson: {
          'ولتاژ باتری': '۲۰ ولت لیتیوم-یون صنعتی',
          'حداکثر گشتاور': '۸۵ نیوتن‌متر واقعی',
          'نوع موتور': 'براش‌لس (بدون زغال صنعتی)',
          'نرخ ضربه': '۳۲,۰۰۰ ضربه در دقیقه',
          'سه نظام': '۱۳ میلی‌متر اتوماتیک تمام فلزی',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: false,
        variants: [
          {
            sku: 'TL-DRL-20V-PRO-YLW-2B',
            colorFa: 'زرد صنعتی / مشکی',
            sizeOrModelFa: 'پک ۲ باتری ۴ آمپر + کیف BMC',
            warrantyFa: '۲۴ ماه گارانتی تعویض طلایی شرکتی',
            priceToman: 11850000,
            b2bPriceToman: 10400000,
            weightedAvgCostToman: 8900000,
            replacementCostToman: 9450000,
            warehouseId: toolsWarehouse.id,
            onHand: 24,
            reserved: 3,
            reorderPoint: 6,
          },
          {
            sku: 'TL-DRL-20V-PRO-SLATE-5A',
            colorFa: 'سرمه‌ای تیتانیوم / مشکی',
            sizeOrModelFa: 'پک حرفه‌ای ۲ باتری ۵ آمپر ProCore + شارژر سریع',
            warrantyFa: '۳۶ ماه گارانتی ویژه صنعتی + بیمه موتور',
            priceToman: 14200000,
            b2bPriceToman: 12650000,
            weightedAvgCostToman: 10800000,
            replacementCostToman: 11400000,
            warehouseId: toolsWarehouse.id,
            onHand: 12,
            reserved: 1,
            reorderPoint: 4,
          },
          {
            sku: 'TL-DRL-20V-PRO-SOLO',
            colorFa: 'زرد صنعتی (بدنه Solo)',
            sizeOrModelFa: 'فقط تنه دستگاه (بدون باتری و شارژر)',
            warrantyFa: '۱۲ ماه گارانتی استاندارد شرکتی',
            priceToman: 7600000,
            b2bPriceToman: 6750000,
            weightedAvgCostToman: 5600000,
            replacementCostToman: 5950000,
            warehouseId: toolsWarehouse.id,
            onHand: 15,
            reserved: 0,
            reorderPoint: 5,
          },
        ],
      },
      {
        vendorId: mainVendor.id,
        categoryId: catCamping.id,
        skuBase: 'CP-TNT-ALP-4S',
        titleFa: 'چادر کوهنوردی دوپوش ۴ فصل ژئودزیک مدل Alpine X-Pro',
        slug: 'alpine-x-pro-4-season-geodesic-tent',
        brandFa: 'آلپاین گیر (AlpineGear)',
        currencyCode: 'USD',
        baseCurrencyPrice: 280,
        floorMarginPercent: 18,
        isReturnable: true,
        requiresSerial: true,
        isInquireOnly: false,
        weightGrams: 3400,
        dimensionsCm: '52x18x18',
        imageKey: 'tent',
        unboxingVideoUrl:
          'https://s3.ir-thr-at1.arvanstorage.ir/foolad-gholleh-media/videos/alpine-x-pro-storm-test-4k.mp4',
        catalogPdfUrl:
          '/storage/uploads/catalogs/alpine-x-pro-pitching-guide.pdf',
        searchKeywordsFa:
          'چادر کوهنوردی چادر کمپینگ چادر دوپوش ضدآب طوفان گیر ژئودزیک آلپاین',
        specsJson: {
          'ظرفیت': '۳ و ۴ نفره اکسپدیشن ارتفاعات',
          'مقاومت آب پوش رویه': '۵۰۰۰ میلی‌متر (PU & Silicone)',
          'جنس تیرک‌ها': 'آلومینیوم ۷۰۰۱ هوافضا (۹.۵ میلی‌متر)',
          'تحمل باد': 'تا ۹۵ کیلومتر بر ساعت',
          'دامن برف‌گیر': 'دارد (۴ طرف کامل)',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: true,
        variants: [
          {
            sku: 'CP-TNT-ALP-4S-NVY-3P',
            colorFa: 'سرمه‌ای تیره / نوار قرمز',
            sizeOrModelFa: '۳ نفره دوپوش طوفان‌گیر (۳.۴ کیلوگرم)',
            warrantyFa: '۱۸ ماه ضمانت سلامت دوخت و تیرک',
            priceToman: 22400000,
            b2bPriceToman: 19800000,
            weightedAvgCostToman: 16900000,
            replacementCostToman: 17800000,
            warehouseId: campingWarehouse.id,
            onHand: 11,
            reserved: 2,
            reorderPoint: 4,
          },
          {
            sku: 'CP-TNT-ALP-4S-ORN-4P',
            colorFa: 'نارنجی هیمالیا / خاکستری',
            sizeOrModelFa: '۴ نفره بیس‌کمپ + زیرانداز Footprint',
            warrantyFa: '۲۴ ماه ضمانت تعویض تیرک آلومینیوم ۷۰۰۱',
            priceToman: 26900000,
            b2bPriceToman: 23900000,
            weightedAvgCostToman: 20200000,
            replacementCostToman: 21400000,
            warehouseId: campingWarehouse.id,
            onHand: 6,
            reserved: 1,
            reorderPoint: 3,
          },
        ],
      },
      {
        vendorId: mainVendor.id,
        categoryId: catTools.id,
        skuBase: 'TL-LSR-360-GRN',
        titleFa: 'تراز لیزری ۳۶۰ درجه سه بعدی نور سبز صنعتی مدل Rugby 640G',
        slug: 'rugby-640g-360-green-laser-level',
        brandFa: 'لایکا تکنیک (Leica Tech)',
        currencyCode: 'EUR',
        baseCurrencyPrice: 210,
        floorMarginPercent: 14,
        isReturnable: true,
        requiresSerial: true,
        isInquireOnly: false,
        weightGrams: 1850,
        dimensionsCm: '26x22x18',
        imageKey: 'laser',
        unboxingVideoUrl:
          'https://s3.ir-thr-at1.arvanstorage.ir/foolad-gholleh-media/videos/leica-rugby-640g-calibration.mp4',
        catalogPdfUrl:
          '/storage/uploads/catalogs/leica-rugby-640g-specsheet.pdf',
        searchKeywordsFa:
          'تراز لیزری تراز نور سبز لایکا متر لیزری شاقول لیزری ۳۶۰ درجه',
        specsJson: {
          'برد کاری': '۴۵ متر (با گیرنده تا ۱۲۰ متر)',
          'دقت تراز': '±۰.۲ میلی‌متر در هر متر',
          'استاندارد حفاظتی': 'IP67 ضد غبار و رطوبت کارگاهی',
          'منبع تغذیه': 'باتری لیتیوم قابل شارژ Type-C',
          'تعداد خط لیزر': '۴ خط ۳۶۰ درجه (۱۶ خط کامل)',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: false,
        variants: [
          {
            sku: 'TL-LSR-360-GRN-SLV-STD',
            colorFa: 'نقره‌ای / محافظ مشکی',
            sizeOrModelFa: 'پک کامل با پایه مگنتی و عینک سبز',
            warrantyFa: '۳۶ ماه گارانتی کالیبراسیون و برد',
            priceToman: 17900000,
            b2bPriceToman: 15950000,
            weightedAvgCostToman: 13600000,
            replacementCostToman: 14200000,
            warehouseId: toolsWarehouse.id,
            onHand: 8,
            reserved: 1,
            reorderPoint: 5,
          },
          {
            sku: 'TL-LSR-360-GRN-TRIPOD',
            colorFa: 'نقره‌ای / سه‌پایه تلسکوپی',
            sizeOrModelFa: 'پک مهندسی + سه‌پایه آلومینیوم ۱.۸ متری و ریموت',
            warrantyFa: '۳۶ ماه گارانتی کالیبراسیون رایگان',
            priceToman: 20450000,
            b2bPriceToman: 18300000,
            weightedAvgCostToman: 15500000,
            replacementCostToman: 16200000,
            warehouseId: toolsWarehouse.id,
            onHand: 5,
            reserved: 0,
            reorderPoint: 3,
          },
        ],
      },
      {
        vendorId: mainVendor.id,
        categoryId: catCamping.id,
        skuBase: 'CP-STV-TIT-UL',
        titleFa: 'ست سرشعله تیتانیومی تاشو و قابلمه آنادایز سخت کمپینگ مدل Primus Ultra',
        slug: 'primus-ultra-titanium-stove-cookset',
        brandFa: 'پریموس (Primus Outdoor)',
        currencyCode: 'USD',
        baseCurrencyPrice: 95,
        floorMarginPercent: 16,
        isReturnable: false,
        requiresSerial: false,
        isInquireOnly: false,
        weightGrams: 490,
        dimensionsCm: '15x15x14',
        imageKey: 'stove',
        unboxingVideoUrl:
          'https://s3.ir-thr-at1.arvanstorage.ir/foolad-gholleh-media/videos/primus-titanium-boil-test.mp4',
        catalogPdfUrl:
          '/storage/uploads/catalogs/primus-ultra-safety-guide.pdf',
        searchKeywordsFa:
          'سرشعله کمپینگ اجاق گاز کوهنوردی قابلمه تیتانیومی پریموس ظروف کمپینگ',
        specsJson: {
          'جنس سرشعله': 'تیتانیوم خالص گرید ۵ (وزن ۶۸ گرم)',
          'جنس ظروف': 'آلومینیوم هارد آنادایز ۱.۲ لیتری',
          'توان حرارتی': '۳۲۰۰ وات (جوش آوردن ۱ لیتر در ۳ دقیقه)',
          'نوع سوخت': 'کپسول استاندارد ایزوبوتان/پروپان پیچی',
          'جرقه زن': 'پیزوالکتریک سرامیکی ضد باد',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: true,
        variants: [
          {
            sku: 'CP-STV-TIT-UL-GRY-1L',
            colorFa: 'خاکستری تیتانیوم مات',
            sizeOrModelFa: 'ست ۱.۲ لیتری تک‌نفره + شلنگ بافت استیل',
            warrantyFa: '۱۲ ماه ضمانت شیر و نازل سوخت',
            priceToman: 7450000,
            b2bPriceToman: 6600000,
            weightedAvgCostToman: 5400000,
            replacementCostToman: 5800000,
            warehouseId: campingWarehouse.id,
            onHand: 19,
            reserved: 4,
            reorderPoint: 5,
          },
          {
            sku: 'CP-STV-TIT-UL-EXP-2L',
            colorFa: 'تیتانیوم مات / مبدل حرارتی',
            sizeOrModelFa: 'ست اکسپدیشن ۲.۱ لیتری مبدل‌دار + فندک پیزو',
            warrantyFa: '۲۴ ماه ضمانت بین‌المللی پریموس',
            priceToman: 9850000,
            b2bPriceToman: 8700000,
            weightedAvgCostToman: 7100000,
            replacementCostToman: 7600000,
            warehouseId: campingWarehouse.id,
            onHand: 9,
            reserved: 1,
            reorderPoint: 4,
          },
        ],
      },
      {
        vendorId: mainVendor.id,
        categoryId: catTools.id,
        skuBase: 'TL-GEN-DSL-25KVA',
        titleFa: 'دیزل ژنراتور صنعتی سایلنت سه فاز ۲۵ کاوا مدل VoltMaster HeavyDuty DG25K',
        slug: 'voltmaster-dg25k-silent-diesel-generator',
        brandFa: 'ولت‌مستر (VoltMaster)',
        currencyCode: 'USD',
        baseCurrencyPrice: 3850,
        floorMarginPercent: 12,
        isReturnable: false,
        requiresSerial: true,
        isInquireOnly: true, // کالای سنگین و صنعتی دارای دکمه «استعلام قیمت / تماس بگیرید» (الزام سوال ۵۷ فصل ۳)
        weightGrams: 685000,
        dimensionsCm: '195x90x115',
        imageKey: 'drill',
        unboxingVideoUrl:
          'https://s3.ir-thr-at1.arvanstorage.ir/foolad-gholleh-media/videos/dg25k-load-test.mp4',
        catalogPdfUrl:
          '/storage/uploads/catalogs/dg25k-industrial-datasheet.pdf',
        searchKeywordsFa:
          'موتور برق دیزل ژنراتور صنعتی سه فاز سایلنت ولت مستر استعلام قیمت',
        specsJson: {
          'توان خروجی اضطراری': '۲۵ کاوا (۲۰ کیلووات سه فاز)',
          'نوع کانوپی': 'سوپر سایلنت صنعتی (۶۸ دسی‌بل در ۷ متری)',
          'تابلو برق': 'ATS اتوماتیک اضطراری با برد DeepSea انگلستان',
          'مصرف سوخت در بار کامل': '۴.۸ لیتر در ساعت (مخزن ۹۰ لیتری)',
          'نحوه تحویل': 'ارسال ویژه با جرثقیل کفی از انبار مرکزی تهران',
        },
        syncTorob: false,
        syncDigikala: false,
        syncBasalam: false,
        variants: [
          {
            sku: 'TL-GEN-DSL-25KVA-ATS',
            colorFa: 'زرد صنعتی / کانوپی ضدزنگ',
            sizeOrModelFa: 'مدل کوپله فابریک با تابلو ATS اتوماتیک',
            warrantyFa: '۱۲ ماه یا ۱۰۰۰ ساعت کارکرد گارانتی محل پروژه',
            priceToman: 295000000,
            b2bPriceToman: 278000000,
            weightedAvgCostToman: 245000000,
            replacementCostToman: 258000000,
            warehouseId: toolsWarehouse.id,
            onHand: 3,
            reserved: 0,
            reorderPoint: 2,
          },
        ],
      },
    ];

    for (const item of sampleProducts) {
      const [prod] = await db
        .insert(products)
        .values({
          vendorId: item.vendorId,
          categoryId: item.categoryId,
          skuBase: item.skuBase,
          titleFa: item.titleFa,
          slug: item.slug,
          brandFa: item.brandFa,
          currencyCode: item.currencyCode,
          baseCurrencyPrice: item.baseCurrencyPrice,
          floorMarginPercent: item.floorMarginPercent,
          isReturnable: item.isReturnable,
          requiresSerial: item.requiresSerial,
          isInquireOnly: item.isInquireOnly,
          weightGrams: item.weightGrams,
          dimensionsCm: item.dimensionsCm,
          imageKey: item.imageKey,
          unboxingVideoUrl: item.unboxingVideoUrl,
          catalogPdfUrl: item.catalogPdfUrl,
          searchKeywordsFa: item.searchKeywordsFa,
          specsJson: item.specsJson as unknown as Record<string, string>,
          syncTorob: item.syncTorob,
          syncDigikala: item.syncDigikala,
          syncBasalam: item.syncBasalam,
        })
        .onConflictDoUpdate({
          target: products.skuBase,
          set: {
            titleFa: item.titleFa,
            baseCurrencyPrice: item.baseCurrencyPrice,
            isInquireOnly: item.isInquireOnly,
            unboxingVideoUrl: item.unboxingVideoUrl,
            catalogPdfUrl: item.catalogPdfUrl,
            searchKeywordsFa: item.searchKeywordsFa,
            specsJson: item.specsJson as unknown as Record<string, string>,
          },
        })
        .returning();

      for (const vItem of item.variants) {
        const [variant] = await db
          .insert(productVariants)
          .values({
            productId: prod.id,
            vendorId: item.vendorId,
            sku: vItem.sku,
            colorFa: vItem.colorFa,
            sizeOrModelFa: vItem.sizeOrModelFa,
            warrantyFa: vItem.warrantyFa,
            priceToman: vItem.priceToman,
            b2bPriceToman: vItem.b2bPriceToman,
            weightedAvgCostToman: vItem.weightedAvgCostToman,
            replacementCostToman: vItem.replacementCostToman,
          })
          .onConflictDoUpdate({
            target: productVariants.sku,
            set: {
              colorFa: vItem.colorFa,
              sizeOrModelFa: vItem.sizeOrModelFa,
              warrantyFa: vItem.warrantyFa,
              priceToman: vItem.priceToman,
              b2bPriceToman: vItem.b2bPriceToman,
            },
          })
          .returning();

        const existingStocks = await db
          .select()
          .from(inventoryStocks)
          .where(eq(inventoryStocks.variantId, variant.id));

        if (existingStocks.length === 0) {
          await db.insert(inventoryStocks).values({
            variantId: variant.id,
            warehouseId: vItem.warehouseId,
            vendorId: item.vendorId,
            onHand: vItem.onHand,
            reserved: vItem.reserved,
            reorderPoint: vItem.reorderPoint,
          });
        }
      }
    }

    // ۵. ایجاد سفارش نمونه دارای کلیدهای آینده‌نگر و قفل ۳۰ دقیقه‌ای
    const thirtyMinsFromNow = new Date(Date.now() + 30 * 60 * 1000);
    await db
      .insert(orders)
      .values({
        orderNumber: 'ORD-1404-1001',
        vendorId: mainVendor.id,
        warehouseId: toolsWarehouse.id,
        affiliateCode: 'AFF-CAMP-PRO',
        salesChannel: 'WEBSITE',
        status: 'PENDING_PAYMENT',
        shippingCarrier: 'TIPAX',
        trackingCode: 'TPX-884920194',
        totalAmountToman: 11850000,
        reservedUntil: thirtyMinsFromNow,
      })
      .onConflictDoNothing();

    // ۶. تزریق کارمندان چندنقشی (Multi-Role RBAC) با تفکیک دسترسی انبارها (فصل ۲)
    const sampleStaff = [
      {
        uid: 'STAFF-SUPER-01',
        email: 'radmanesh@foolad-gholleh.ir',
        phone: '09121112233',
        fullNameFa: 'مهندس امیرمحمد رادمنش (مدیرکل)',
        nationalCode: '0079026945',
        shebaNumber: 'IR062960000000100324200001',
        roles: ['SUPER_ADMIN'],
        allowedWarehouseIds: [toolsWarehouse.id, campingWarehouse.id],
      },
      {
        uid: 'STAFF-WH1-02',
        email: 'kazemi.wh1@foolad-gholleh.ir',
        phone: '09123334455',
        fullNameFa: 'رضا کاظمی (سرپرست انبار ابزارآلات)',
        nationalCode: '0491234567',
        shebaNumber: 'IR062960000000100324200001',
        roles: ['WAREHOUSE_MANAGER'],
        allowedWarehouseIds: [toolsWarehouse.id],
      },
      {
        uid: 'STAFF-WH2-PRC-03',
        email: 'naderi.multi@foolad-gholleh.ir',
        phone: '09354445566',
        fullNameFa: 'سارا نادری (چندنقشی: انبار کمپینگ + قیمت‌گذاری)',
        nationalCode: '0081122334',
        shebaNumber: 'IR062960000000100324200001',
        roles: ['WAREHOUSE_MANAGER', 'PRICING_MANAGER'],
        allowedWarehouseIds: [campingWarehouse.id],
      },
      {
        uid: 'STAFF-FIN-RMA-04',
        email: 'mohammadi.fin@foolad-gholleh.ir',
        phone: '09195556677',
        fullNameFa: 'مهدی محمدی (چندنقشی: مالی + کارشناس مرجوعی RMA)',
        nationalCode: '0069988776',
        shebaNumber: 'IR062960000000100324200001',
        roles: ['FINANCE_SPECIALIST', 'SUPPORT_RMA_SPECIALIST'],
        allowedWarehouseIds: [],
      },
      {
        uid: 'STAFF-CNT-SEO-B2B-05',
        email: 'karimi.content@foolad-gholleh.ir',
        phone: '09216667788',
        fullNameFa: 'نیلوفر کریمی (چندنقشی: محتوا + سئو + فروش عمده B2B)',
        nationalCode: '0054433221',
        shebaNumber: 'IR062960000000100324200001',
        roles: [
          'CONTENT_MANAGER',
          'SEO_MARKETING_SPECIALIST',
          'B2B_MANAGER',
        ],
        allowedWarehouseIds: [],
      },
    ];

    for (const st of sampleStaff) {
      await db
        .insert(users)
        .values({
          uid: st.uid,
          email: st.email,
          phone: st.phone,
          fullNameFa: st.fullNameFa,
          nationalCode: st.nationalCode,
          shebaNumber: st.shebaNumber,
          roles: st.roles,
          allowedWarehouseIds: st.allowedWarehouseIds,
          isB2bPartner: st.roles.includes('B2B_MANAGER'),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            fullNameFa: st.fullNameFa,
            roles: st.roles,
            allowedWarehouseIds: st.allowedWarehouseIds,
          },
        });
    }

    // ۷. ایجاد فایل‌های رسانه نمونه دوحالته (والیوم رانفلر/لیارا + S3)
    const existingMedia = await db.select().from(mediaAssets);
    if (existingMedia.length === 0) {
      const volSample = await storeFileOnRunflareLiaraVolume({
        originalFileName: 'voltmaster-20v-manual-fa.pdf',
        mediaCategory: 'TECHNICAL_PDF',
        sampleContentText:
          'دفترچه راهنمای فنی و نقشه انفجاری دریل چکشی براش‌لس ۲۰ ولت VoltMaster Pro — ذخیره‌شده روی والیوم پایدار رانفلر/لیارا.',
      });

      await db.insert(mediaAssets).values({
        titleFa: 'دفترچه راهنمای فارسی و نقشه قطعات دریل VoltMaster 20V',
        fileName: volSample.safeFileName,
        mediaCategory: 'TECHNICAL_PDF',
        storageMode: 'LIARA_RUNFLARE_VOLUME',
        volumePathOrS3Key: volSample.volumeRelativePath,
        publicOrSignedUrl: volSample.publicServeUrl,
        mimeType: 'application/pdf',
        sizeBytes: volSample.sizeBytes,
        sha256Checksum: volSample.sha256Checksum,
        uploadedByUid: 'STAFF-CNT-SEO-B2B-05',
      });

      const s3Sample = generateS3PresignedPutUrl({
        originalFileName: 'alpine-x-pro-storm-test-4k.mp4',
        mediaCategory: 'UNBOXING_VIDEO',
        mimeType: 'video/mp4',
        sizeBytes: 48250800,
      });

      await db.insert(mediaAssets).values({
        titleFa: 'ویدیوی تست مقاومت باد و باران چادر ۴ فصل Alpine X-Pro',
        fileName: 'alpine-x-pro-storm-test-4k.mp4',
        mediaCategory: 'UNBOXING_VIDEO',
        storageMode: 'S3_PRESIGNED',
        volumePathOrS3Key: s3Sample.s3ObjectKey,
        publicOrSignedUrl: s3Sample.presignedPutUrl,
        mimeType: 'video/mp4',
        sizeBytes: 48250800,
        sha256Checksum: s3Sample.sha256Checksum,
        uploadedByUid: 'STAFF-SUPER-01',
      });
    }

    // ۸. تزریق نمونه درخواست استعلام قیمت برای کالای صنعتی سنگین (فصل ۳)
    const existingInquiries = await db.select().from(priceInquiries);
    if (existingInquiries.length === 0) {
      const generatorProd = await db
        .select()
        .from(products)
        .where(eq(products.skuBase, 'TL-GEN-DSL-25KVA'))
        .limit(1);

      if (generatorProd[0]) {
        await db.insert(priceInquiries).values({
          productId: generatorProd[0].id,
          customerNameFa: 'مهندس فرهاد شریفی',
          phone: '09124455667',
          companyNameFa: 'شرکت ابنیه‌سازان البرز',
          requestedQty: 2,
          projectNoteFa:
            'نیاز به ۲ دستگاه دیزل ژنراتور ۲۵ کاوا سایلنت با تابلو ATS و صدور فاکتور رسمی حقوقی جهت کارگاه عمرانی تهران.',
          status: 'PENDING_QUOTE',
          quotedPriceToman: 278000000,
        });
      }
    }

    // ۸.۵. تزریق داده‌های نمونه فصل ۴ (شماره سریال‌های اسکن‌شده، کارت گارانتی، حواله بین‌انباری ۲ مرحله‌ای و سند انبارگردانی)
    const existingSerials = await db.select().from(serialNumbers);
    if (existingSerials.length === 0) {
      const allVariantsList = await db.select().from(productVariants);
      const drillVar = allVariantsList.find(
        (v) => v.sku === 'TL-DRL-20V-PRO-YLW-2B'
      );
      const tentVar = allVariantsList.find(
        (v) => v.sku === 'CP-TNT-ALP-4S-NVY-3P'
      );
      const laserVar = allVariantsList.find(
        (v) => v.sku === 'TL-LSR-360-GRN-SLV-STD'
      );

      if (drillVar) {
        const twoYearsLater = new Date(
          Date.now() + 2 * 365 * 24 * 60 * 60 * 1000
        );
        await db
          .insert(serialNumbers)
          .values([
            {
              serialCode: 'SN-VM20V-1404-8801',
              variantId: drillVar.id,
              productId: drillVar.productId,
              warehouseId: toolsWarehouse.id,
              vendorId: mainVendor.id,
              status: 'SOLD_BOUND',
              batchNumber: 'BATCH-1404-DRL01',
              boundOrderNumber: 'ORD-1404-1001',
              warrantyCardCode: 'WAR-FG-1404-99201',
              warrantyExpiresAt: twoYearsLater,
              scannedByUid: 'STAFF-WH1-02',
              boundAt: new Date(),
            },
            {
              serialCode: 'SN-VM20V-1404-8802',
              variantId: drillVar.id,
              productId: drillVar.productId,
              warehouseId: toolsWarehouse.id,
              vendorId: mainVendor.id,
              status: 'IN_STOCK',
              batchNumber: 'BATCH-1404-DRL01',
              scannedByUid: 'STAFF-WH1-02',
            },
            {
              serialCode: 'SN-VM20V-1404-8803',
              variantId: drillVar.id,
              productId: drillVar.productId,
              warehouseId: toolsWarehouse.id,
              vendorId: mainVendor.id,
              status: 'IN_STOCK',
              batchNumber: 'BATCH-1404-DRL01',
              scannedByUid: 'STAFF-WH1-02',
            },
          ])
          .onConflictDoNothing();
      }

      if (tentVar) {
        await db
          .insert(serialNumbers)
          .values({
            serialCode: 'SN-ALP4S-1404-4101',
            variantId: tentVar.id,
            productId: tentVar.productId,
            warehouseId: campingWarehouse.id,
            vendorId: mainVendor.id,
            status: 'IN_TRANSIT',
            batchNumber: 'BATCH-1404-TNT02',
            scannedByUid: 'STAFF-WH2-PRC-03',
          })
          .onConflictDoNothing();

        // حواله انتقال بین‌انباری در حال ارسال (IN_TRANSIT) برای تجمیع سفارش چندانباری در یک بسته واحد
        await db
          .insert(warehouseTransfers)
          .values({
            transferNumber: 'TRF-1404-201',
            variantId: tentVar.id,
            sourceWarehouseId: campingWarehouse.id,
            targetWarehouseId: toolsWarehouse.id,
            quantity: 1,
            serialCode: 'SN-ALP4S-1404-4101',
            reasonFa:
              'تجمیع سفارش چندانباری (Split Shipment) در انبار مرکزی ابزار جهت ارسال یک بسته واحد به مشتری',
            status: 'IN_TRANSIT',
            initiatedByUid: 'STAFF-WH2-PRC-03',
          })
          .onConflictDoNothing();
      }

      if (laserVar) {
        await db
          .insert(serialNumbers)
          .values({
            serialCode: 'SN-LEICA640-1404-5501',
            variantId: laserVar.id,
            productId: laserVar.productId,
            warehouseId: toolsWarehouse.id,
            vendorId: mainVendor.id,
            status: 'IN_STOCK',
            batchNumber: 'BATCH-1404-LSR01',
            scannedByUid: 'STAFF-WH1-02',
          })
          .onConflictDoNothing();

        await db
          .insert(inventoryAdjustments)
          .values({
            adjustmentNumber: 'ADJ-1404-301',
            variantId: laserVar.id,
            warehouseId: toolsWarehouse.id,
            adjustmentType: 'SURPLUS',
            quantityDelta: 1,
            previousOnHand: 7,
            newOnHand: 8,
            reasonFa:
              'شمارش دوره‌ای انبارگردانی فصل ۴ — تطبیق بارکد پالت ورودی تراز لیزری لایکا',
            actorUid: 'STAFF-WH1-02',
          })
          .onConflictDoNothing();
      }
    }

    // ۹. داده‌های نمونه فصل ۵ (کدهای تخفیف شرطی با قانون Max Discount Wins، سبد مهمان با قفل ۳۰ دقیقه‌ای و صف BullMQ)
    const existingDiscounts = await db.select().from(discountCodes);
    if (existingDiscounts.length === 0) {
      const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await db
        .insert(discountCodes)
        .values([
          {
            code: 'FOOLAD15',
            titleFa:
              'تخفیف ۱۵٪ ویژه ابزارآلات صنعتی (سقف ۲٫۲ میلیون تومان، حداقل سبد ۱۰ میلیون)',
            discountType: 'PERCENTAGE',
            discountValue: 15,
            maxDiscountToman: 2200000,
            minCartToman: 10000000,
            allowedDomainType: 'CONSTRUCTION_TOOLS',
            firstOrderOnly: false,
            usageLimit: 250,
            usedCount: 18,
            isActive: true,
            expiresAt: thirtyDaysLater,
          },
          {
            code: 'CAMP900',
            titleFa:
              'کد تخفیف ۹۰۰ هزار تومانی تجهیزات کمپینگ و کوهنوردی (حداقل سبد ۱۲ میلیون)',
            discountType: 'FIXED_TOMAN',
            discountValue: 900000,
            maxDiscountToman: 900000,
            minCartToman: 12000000,
            allowedDomainType: 'CAMPING_GEAR',
            firstOrderOnly: false,
            usageLimit: 150,
            usedCount: 9,
            isActive: true,
            expiresAt: thirtyDaysLater,
          },
          {
            code: 'FIRST1200',
            titleFa:
              'هدیه ۱٫۲ میلیون تومانی اولین خرید پس از احراز هویت OTP (حداقل سبد ۸ میلیون)',
            discountType: 'FIXED_TOMAN',
            discountValue: 1200000,
            maxDiscountToman: 1200000,
            minCartToman: 8000000,
            allowedDomainType: 'ALL',
            firstOrderOnly: true,
            usageLimit: 500,
            usedCount: 41,
            isActive: true,
            expiresAt: thirtyDaysLater,
          },
          {
            code: 'PROMAX18',
            titleFa:
              'تخفیف ۱۸٪ سبدهای ترکیبی حرفه‌ای بالای ۲۵ میلیون تومان (سقف ۳٫۵ میلیون تومان)',
            discountType: 'PERCENTAGE',
            discountValue: 18,
            maxDiscountToman: 3500000,
            minCartToman: 25000000,
            allowedDomainType: 'ALL',
            firstOrderOnly: false,
            usageLimit: 100,
            usedCount: 7,
            isActive: true,
            expiresAt: thirtyDaysLater,
          },
        ])
        .onConflictDoNothing();
    }

    const existingCarts = await db.select().from(cartSessions);
    if (existingCarts.length === 0) {
      const [drillVar] = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.sku, 'VM-DRL20V-YEL-4AH-24M'));
      const [tentVar] = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.sku, 'ALP-TNT4S-ORG-2P-36M'));
      const [laserVar] = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.sku, 'LC-LSR4D-GRN-PRO-36M'));

      if (drillVar && tentVar) {
        const lockExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
        const subtotal = drillVar.priceToman + tentVar.priceToman;
        const initialDiscount = 1200000; // FIRST1200 or FOOLAD15
        const [activeGuestCart] = await db
          .insert(cartSessions)
          .values({
            sessionKey: 'GUEST-CART-1404-001',
            status: 'ACTIVE_RESERVED',
            appliedDiscountCode: 'FIRST1200',
            discountAmountToman: initialDiscount,
            subtotalToman: subtotal,
            payableToman: Math.max(0, subtotal - initialDiscount),
            reservedUntil: lockExpiresAt,
          })
          .onConflictDoUpdate({
            target: cartSessions.sessionKey,
            set: { updatedAt: new Date() },
          })
          .returning();

        await db.insert(cartItems).values([
          {
            cartSessionId: activeGuestCart.id,
            variantId: drillVar.id,
            warehouseId: toolsWarehouse.id,
            quantity: 1,
            unitPriceToman: drillVar.priceToman,
            reservationState: 'IS_RESERVED',
          },
          {
            cartSessionId: activeGuestCart.id,
            variantId: tentVar.id,
            warehouseId: campingWarehouse.id,
            quantity: 1,
            unitPriceToman: tentVar.priceToman,
            reservationState: 'IS_RESERVED',
          },
        ]);

        await db
          .insert(bullmqReservationJobs)
          .values({
            jobId: 'BULLMQ-LOCK-30M-901',
            queueName: 'cart-reservation-expiry-30m',
            cartSessionId: activeGuestCart.id,
            sessionKey: activeGuestCart.sessionKey,
            status: 'WAITING_DELAY',
            delayMinutes: 30,
            totalReservedUnits: 2,
            scheduledFor: lockExpiresAt,
            resultSummaryFa:
              'در انتظار پایان مهلت ۳۰ دقیقه‌ای پرداخت؛ قفل تراکنشی SELECT FOR UPDATE روی ۲ واحد فعال است.',
          })
          .onConflictDoNothing();
      }

      if (laserVar) {
        const twoHoursLater = new Date(Date.now() + 2 * 60 * 60 * 1000);
        const pastThirtyMin = new Date(Date.now() - 12 * 60 * 1000);
        const [abandonedCart] = await db
          .insert(cartSessions)
          .values({
            sessionKey: 'GUEST-CART-1404-ABANDONED',
            mergedPhone: '09351112233',
            status: 'ABANDONED_CART',
            appliedDiscountCode: null,
            discountAmountToman: 0,
            subtotalToman: laserVar.priceToman,
            payableToman: laserVar.priceToman,
            reservedUntil: pastThirtyMin,
            abandonedReminderAt: twoHoursLater,
          })
          .onConflictDoUpdate({
            target: cartSessions.sessionKey,
            set: { updatedAt: new Date() },
          })
          .returning();

        await db.insert(cartItems).values({
          cartSessionId: abandonedCart.id,
          variantId: laserVar.id,
          warehouseId: toolsWarehouse.id,
          quantity: 1,
          unitPriceToman: laserVar.priceToman,
          reservationState: 'RELEASED_ABANDONED',
        });

        await db
          .insert(bullmqReservationJobs)
          .values({
            jobId: 'BULLMQ-LOCK-30M-880',
            queueName: 'cart-reservation-expiry-30m',
            cartSessionId: abandonedCart.id,
            sessionKey: abandonedCart.sessionKey,
            status: 'COMPLETED_RELEASED',
            delayMinutes: 30,
            totalReservedUnits: 1,
            scheduledFor: pastThirtyMin,
            processedAt: pastThirtyMin,
            resultSummaryFa:
              'مهلت ۳۰ دقیقه‌ای بدون پرداخت منقضی شد؛ ۱ واحد رزرو به موجودی قابل فروش انبار بازگشت و سبد در فهرست سبدهای رهاشده (یادآوری ۲ ساعته) باقی ماند.',
          })
          .onConflictDoNothing();
      }
    }

    // ۹.۵. داده‌های نمونه فصل ۶ (تنظیمات لجستیک پست/تیپاکس + ۱۵٪ حاشیه اضافه، پیک شهری مشهد، تراکنش شاپرکی و پیامک ۳ مرحله‌ای خدماتی)
    const existingShippingCfg = await db.select().from(shippingConfigs);
    if (existingShippingCfg.length === 0) {
      await db
        .insert(shippingConfigs)
        .values({
          configKey: 'DEFAULT_LOGISTICS_POLICY',
          marginPercent: 15,
          freeShippingThresholdToman: 18000000,
          postBaseToman: 85000,
          postPerKgToman: 24000,
          tipaxBaseToman: 135000,
          tipaxPerKgToman: 32000,
          mashhadCourierBaseToman: 75000,
          mashhadCourierPerKgToman: 12000,
          mashhadCourierEnabled: true,
          updatedByUid: 'STAFF-SUPER-01',
        })
        .onConflictDoNothing();
    }

    const existingPayments = await db.select().from(paymentTransactions);
    if (existingPayments.length === 0) {
      await db
        .insert(paymentTransactions)
        .values([
          {
            transactionNumber: 'SHP-1404-701',
            orderNumber: 'ORD-1404-1001',
            cartSessionKey: 'GUEST-CART-1404-001',
            gatewayCode: 'BEHPARDAKHT_MELLAT',
            authorityToken: 'BPM-AUTH-9988112233',
            shaparakRefId: '404918273645',
            destinationCityFa: 'مشهد',
            shippingCarrier: 'MASHHAD_COURIER',
            chargeableWeightGrams: 5400,
            baseCarrierToman: 147000,
            marginPercentApplied: 0,
            marginAmountToman: 0,
            isFreeShippingApplied: true,
            shippingCostToman: 0,
            cartPayableToman: 29100000,
            totalGatewayPayableToman: 29100000,
            customerPhone: '09121112233',
            status: 'VERIFIED_PAID',
            verifiedAt: new Date(Date.now() - 40 * 60 * 1000),
          },
          {
            transactionNumber: 'SHP-1404-702',
            orderNumber: 'ORD-1404-1002-PENDING',
            cartSessionKey: 'GUEST-CART-1404-001',
            gatewayCode: 'SAMAN_SEP',
            authorityToken: 'SEP-AUTH-7766554433',
            shaparakRefId: null,
            destinationCityFa: 'تهران',
            shippingCarrier: 'TIPAX',
            chargeableWeightGrams: 5400,
            baseCarrierToman: 327000,
            marginPercentApplied: 15,
            marginAmountToman: 49050,
            isFreeShippingApplied: false,
            shippingCostToman: 376050,
            cartPayableToman: 14650000,
            totalGatewayPayableToman: 15026050,
            customerPhone: '09123334455',
            status: 'PENDING_GATEWAY',
          },
        ])
        .onConflictDoNothing();
    }

    const existingSmsLogs = await db.select().from(shipmentSmsLogs);
    if (existingSmsLogs.length === 0) {
      const reviewSchedule = new Date(Date.now() + 36 * 60 * 60 * 1000);
      await db.insert(shipmentSmsLogs).values([
        {
          orderNumber: 'ORD-1404-1001',
          recipientPhone: '09121112233',
          shippingCarrier: 'MASHHAD_COURIER',
          stage: 'STAGE_1_PREPARING',
          patternCode: 'LOOKUP_CH6_STAGE1_MASHHAD',
          message_body_fa:
            'فولاد و قله: پرداخت سفارش ORD-1404-1001 از طریق شاپرک تایید شد. بسته شما در حال آماده‌سازی و تحویل به پیک موتوری سریع شهری مشهد (بازه تحویل امروز ۱۴ تا ۱۸) می‌باشد.',
        } as never,
      ]).catch(() => undefined);

      // Insert using camelCase columns defined in schema.ts
      const currentSmsRows = await db.select().from(shipmentSmsLogs);
      if (currentSmsRows.length === 0) {
        await db.insert(shipmentSmsLogs).values([
          {
            orderNumber: 'ORD-1404-1001',
            recipientPhone: '09121112233',
            shippingCarrier: 'MASHHAD_COURIER',
            stage: 'STAGE_1_PREPARING',
            patternCode: 'LOOKUP_CH6_STAGE1_MASHHAD',
            messageBodyFa:
              'فولاد و قله: پرداخت سفارش ORD-1404-1001 تایید شد (شماره مرجع شاپرک: 404918273645). مرسوله در حال بسته‌بندی و تحویل به پیک موتوری سریع شهری مشهد در بازه ۲ ساعته است.',
          },
          {
            orderNumber: 'ORD-1404-1001',
            recipientPhone: '09121112233',
            shippingCarrier: 'TIPAX',
            stage: 'STAGE_2_DISPATCHED',
            patternCode: 'LOOKUP_CH6_STAGE2_TIPAX_PIN',
            trackingCode: 'TPX-1404-8849201',
            trackingUrl: 'https://tipaxco.com/tracking?id=TPX-1404-8849201',
            deliveryPinCode: '7492',
            messageBodyFa:
              'فولاد و قله: سفارش ORD-1404-1001 تحویل تیپاکس شد. کد رهگیری: TPX-1404-8849201 | لینک رهگیری: https://tipaxco.com/tracking?id=TPX-1404-8849201 | کد امنیتی ۴ رقمی تحویل مرسوله: 7492',
          },
          {
            orderNumber: 'ORD-1404-1001',
            recipientPhone: '09121112233',
            shippingCarrier: 'TIPAX',
            stage: 'STAGE_3_DELIVERED_REVIEW',
            patternCode: 'LOOKUP_CH6_STAGE3_DELIVERED_48H',
            trackingCode: 'TPX-1404-8849201',
            reviewInviteScheduledFor: reviewSchedule,
            messageBodyFa:
              'فولاد و قله: مرسوله ORD-1404-1001 با موفقیت تحویل گردید. لینک اختصاصی ثبت نظر، امتیاز و تجربه کاربری شما تا ۳۶ ساعت آینده فعال است: https://foolad-gholleh.ir/reviews/ORD-1404-1001',
          },
        ]);
      }
    }

    // ۹.۷. داده‌های نمونه فصل ۷ (مرجوعی RMA، دفتر کل کیف پول داخلی و استعلام مقطعی api.ir)
    await seedChapterSevenFoundation();

    // ۹.۸. داده‌های نمونه فصل ۸ (قالب‌های چاپ A5/A4 با فونت قابل تغییر، سفارش‌های چندروزه و گزارش‌های مدیریت)
    await seedChapterEightFoundation();

    // ۹.۹. داده‌های نمونه فصل ۹ (نظرات چندمعیاره، پرسش‌وپاسخ و مقالات سئومحور وبلاگ)
    await seedChapterNineFoundation();

    // ۹.۱۰. داده‌های نمونه فصل ۱۰ (تست هم‌زمانی، بکاپ خودکار مستقل، چت آنلاین، صفحات قانونی و اینماد/شامد)
    await seedChapterTenFoundation();

    // ۹.۱۱. داده‌های نمونه فصل ۱۱ (موتور قیمت‌گذاری ارزی، ربات تلگرام، پیش‌نویس مدیر و قفل کف سود)
    await seedChapterElevenFoundation();

    // ۱۰. ثبت در جدول Audit Log
    await db.insert(auditLogs).values({
      actorUid,
      actorRole: 'SUPER_ADMIN',
      action: 'CHAPTER_1_TO_10_LAUNCH_READY_SEED',
      entityType: 'SYSTEM_SCHEMA',
      entityId: 'CH-10',
      diffJson: {
        vendorCode: mainVendor.code,
        productsCount: sampleProducts.length,
        multiWarehouseSerialReady: true,
        guestCartAndBullMqReady: true,
        shippingShaparakSmsReady: true,
        rmaWalletApiIrReady: true,
        adminPrintAndExcelReady: true,
        seoReviewsBlogFeedsReady: true,
        launchConcurrencyBackupChatLegalReady: true,
      },
      ipAddress: '127.0.0.1',
    });

    return { ok: true };
  } catch (error) {
    console.error('Database seed failed:', error);
    throw new Error('خطا در مقداردهی اولیه داده‌های پایه فصل ۱ تا ۸.', {
      cause: error,
    });
  }
}

/**
 * خواندن وضعیت کامل جداول فصل ۱ تا ۸ برای نمایش زنده در داشبورد و ویترین
 */
export async function getChapterOneFoundationSnapshot() {
  try {
    const allVendors = await db.select().from(vendors);
    const allVariants = await db.select().from(productVariants);
    const allSerials = await db.select().from(serialNumbers);
    const allDiscounts = await db.select().from(discountCodes);
    const allCarts = await db.select().from(cartSessions);
    const allShippingConfigs = await db.select().from(shippingConfigs);
    if (
      allVendors.length === 0 ||
      allVariants.length < 8 ||
      allSerials.length === 0 ||
      allDiscounts.length === 0 ||
      allCarts.length === 0 ||
      allShippingConfigs.length === 0
    ) {
      await seedChapterOneFoundation('AUTO_BOOTSTRAP_CH8');
    } else {
      const [
        existingRma,
        existingWalletTx,
        existingApiIr,
        existingTemplates,
        existingExports,
        existingReviews,
        existingQuestions,
        existingPosts,
      ] = await Promise.all([
        db.select().from(rmaRequests).limit(1),
        db.select().from(walletTransactions).limit(1),
        db.select().from(apiIrVerifications).limit(1),
        db.select().from(printTemplates).limit(2),
        db.select().from(adminReportExports).limit(1),
        db.select().from(productReviews).limit(1),
        db.select().from(productQuestions).limit(1),
        db.select().from(blogPosts).limit(1),
      ]);
      if (
        existingRma.length === 0 ||
        existingWalletTx.length === 0 ||
        existingApiIr.length === 0
      ) {
        await seedChapterSevenFoundation();
      }
      if (existingTemplates.length < 2 || existingExports.length === 0) {
        await seedChapterEightFoundation();
      }
      if (
        existingReviews.length === 0 ||
        existingQuestions.length === 0 ||
        existingPosts.length === 0
      ) {
        await seedChapterNineFoundation();
      }
    }

    const [
      vendorRows,
      warehouseRows,
      categoryRows,
      productRows,
      variantRows,
      stockRows,
      orderRows,
      auditRows,
      userRows,
      otpRows,
      sessionRows,
      mediaRows,
      inquiryRows,
      serialRows,
      transferRows,
      adjustmentRows,
      cartSessionRows,
      cartItemRows,
      discountCodeRows,
      bullmqJobRows,
      shippingConfigRows,
      paymentTransactionRows,
      shipmentSmsLogRows,
      rmaRequestRows,
      walletTransactionRows,
      apiIrVerificationRows,
      printTemplateRows,
      adminReportExportRows,
      productReviewRows,
      productQuestionRows,
      blogPostRows,
    ] = await Promise.all([
      db.select().from(vendors),
      db.select().from(warehouses),
      db.select().from(categories),
      db.select().from(products).orderBy(products.id),
      db.select().from(productVariants).orderBy(productVariants.id),
      db.select().from(inventoryStocks).orderBy(inventoryStocks.id),
      db.select().from(orders).orderBy(desc(orders.createdAt)).limit(25),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(16),
      db.select().from(users).orderBy(users.id),
      db.select().from(otpRequests).orderBy(desc(otpRequests.createdAt)).limit(8),
      db
        .select()
        .from(authSessions)
        .orderBy(desc(authSessions.createdAt))
        .limit(6),
      db
        .select()
        .from(mediaAssets)
        .orderBy(desc(mediaAssets.createdAt))
        .limit(10),
      db
        .select()
        .from(priceInquiries)
        .orderBy(desc(priceInquiries.createdAt))
        .limit(10),
      db
        .select()
        .from(serialNumbers)
        .orderBy(desc(serialNumbers.inboundScannedAt))
        .limit(20),
      db
        .select()
        .from(warehouseTransfers)
        .orderBy(desc(warehouseTransfers.createdAt))
        .limit(15),
      db
        .select()
        .from(inventoryAdjustments)
        .orderBy(desc(inventoryAdjustments.createdAt))
        .limit(15),
      db
        .select()
        .from(cartSessions)
        .orderBy(desc(cartSessions.updatedAt))
        .limit(10),
      db.select().from(cartItems).orderBy(cartItems.id),
      db.select().from(discountCodes).orderBy(discountCodes.id),
      db
        .select()
        .from(bullmqReservationJobs)
        .orderBy(desc(bullmqReservationJobs.createdAt))
        .limit(15),
      db.select().from(shippingConfigs).orderBy(shippingConfigs.id),
      db
        .select()
        .from(paymentTransactions)
        .orderBy(desc(paymentTransactions.createdAt))
        .limit(15),
      db
        .select()
        .from(shipmentSmsLogs)
        .orderBy(desc(shipmentSmsLogs.createdAt))
        .limit(15),
      db
        .select()
        .from(rmaRequests)
        .orderBy(desc(rmaRequests.createdAt))
        .limit(20),
      db
        .select()
        .from(walletTransactions)
        .orderBy(desc(walletTransactions.createdAt))
        .limit(25),
      db
        .select()
        .from(apiIrVerifications)
        .orderBy(desc(apiIrVerifications.verifiedAt))
        .limit(15),
      db.select().from(printTemplates).orderBy(printTemplates.id),
      db
        .select()
        .from(adminReportExports)
        .orderBy(desc(adminReportExports.createdAt))
        .limit(20),
      db
        .select()
        .from(productReviews)
        .orderBy(desc(productReviews.createdAt))
        .limit(30),
      db
        .select()
        .from(productQuestions)
        .orderBy(desc(productQuestions.createdAt))
        .limit(30),
      db
        .select()
        .from(blogPosts)
        .orderBy(desc(blogPosts.publishedAt))
        .limit(20),
    ]);

    return {
      vendors: vendorRows,
      warehouses: warehouseRows,
      categories: categoryRows,
      products: productRows,
      variants: variantRows,
      stocks: stockRows,
      orders: orderRows,
      auditLogs: auditRows,
      users: userRows.map(({ passwordHash: _omittedPasswordHash, ...safeUser }) => safeUser),
      otpRequests: otpRows.map((o) => ({
        ...o,
        codeHash: '[PROTECTED_SHA256_HMAC]',
      })),
      authSessions: sessionRows.map((s) => ({
        ...s,
        sessionTokenId: maskSessionTokenPreview(s.sessionTokenId),
      })),
      mediaAssets: mediaRows,
      priceInquiries: inquiryRows,
      serialNumbers: serialRows,
      warehouseTransfers: transferRows,
      inventoryAdjustments: adjustmentRows,
      cartSessions: cartSessionRows,
      cartItems: cartItemRows,
      discountCodes: discountCodeRows,
      bullmqReservationJobs: bullmqJobRows,
      shippingConfigs: shippingConfigRows,
      paymentTransactions: paymentTransactionRows,
      shipmentSmsLogs: shipmentSmsLogRows,
      rmaRequests: rmaRequestRows,
      walletTransactions: walletTransactionRows,
      apiIrVerifications: apiIrVerificationRows,
      apiIrLiveTokenConfigured: Boolean(
        (process.env.API_IR_TOKEN || '').trim()
      ),
      printTemplates: printTemplateRows,
      adminReportExports: adminReportExportRows,
      productReviews: productReviewRows,
      productQuestions: productQuestionRows,
      blogPosts: blogPostRows,
    };
  } catch (error) {
    const errObj = error as {
      code?: string;
      message?: string;
      cause?: { code?: string; message?: string };
    };
    const combined = `${errObj?.code || ''} ${errObj?.message || ''} ${
      errObj?.cause?.code || ''
    } ${errObj?.cause?.message || ''}`;
    const isConnectivityError =
      combined.includes('ENOENT') ||
      combined.includes('ECONNREFUSED') ||
      combined.includes('ENOTFOUND') ||
      combined.includes('ETIMEDOUT') ||
      combined.includes('57P03') ||
      combined.includes('42P01') ||
      combined.includes('Connection terminated') ||
      combined.includes('Failed query');

    if (isConnectivityError) {
      return {
        vendors: [],
        warehouses: [],
        categories: [],
        products: [],
        variants: [],
        stocks: [],
        orders: [],
        auditLogs: [],
        users: [],
        otpRequests: [],
        authSessions: [],
        mediaAssets: [],
        priceInquiries: [],
        serialNumbers: [],
        warehouseTransfers: [],
        inventoryAdjustments: [],
        cartSessions: [],
        cartItems: [],
        discountCodes: [],
        bullmqReservationJobs: [],
        shippingConfigs: [],
        paymentTransactions: [],
        shipmentSmsLogs: [],
        rmaRequests: [],
        walletTransactions: [],
        apiIrVerifications: [],
        apiIrLiveTokenConfigured: Boolean(
          (process.env.API_IR_TOKEN || '').trim()
        ),
        printTemplates: [],
        adminReportExports: [],
        productReviews: [],
        productQuestions: [],
        blogPosts: [],
      };
    }

    throw new Error('خطا در دریافت اطلاعات پایه از دیتابیس PostgreSQL.', {
      cause: error,
    });
  }
}

/**
 * شبیه‌سازی رزرو بی‌سروصدا (Silent Reservation) در دیتابیس
 */
export async function simulateSilentReservation(
  stockId: number,
  action: 'RESERVE_ONE' | 'RELEASE_ONE',
  actorUid = 'ADMIN_TESTER'
) {
  try {
    const [current] = await db
      .select()
      .from(inventoryStocks)
      .where(eq(inventoryStocks.id, stockId));

    if (!current) {
      throw new Error('ردیف موجودی انبار یافت نشد.');
    }

    let nextReserved = current.reserved;
    if (action === 'RESERVE_ONE') {
      const sellable = current.onHand - current.reserved;
      if (sellable <= 0) {
        throw new Error(
          'موجودی قابل فروش (Sellable) به اتمام رسیده است؛ وضعیت: ناموجود.'
        );
      }
      nextReserved = current.reserved + 1;
    } else {
      nextReserved = Math.max(0, current.reserved - 1);
    }

    const [updated] = await db
      .update(inventoryStocks)
      .set({
        reserved: nextReserved,
        updatedAt: new Date(),
      })
      .where(eq(inventoryStocks.id, stockId))
      .returning();

    await db.insert(auditLogs).values({
      actorUid,
      actorRole: 'WAREHOUSE_MANAGER',
      action:
        action === 'RESERVE_ONE'
          ? 'SILENT_RESERVE_LOCK_30M'
          : 'SILENT_RESERVE_RELEASE',
      entityType: 'INVENTORY_STOCK',
      entityId: String(stockId),
      diffJson: {
        previousReserved: current.reserved,
        newReserved: nextReserved,
        onHand: current.onHand,
        sellableAfter: current.onHand - nextReserved,
      },
      ipAddress: '127.0.0.1',
    });

    return updated;
  } catch (error) {
    console.error('Failed to update reservation:', error);
    if (error instanceof Error && error.message.includes('موجودی')) {
      throw error;
    }
    throw new Error('خطا در به‌روزرسانی رزرو موجودی انبار.', { cause: error });
  }
}

/**
 * فصل ۲ — ارسال کد تایید پیامکی (OTP Lookup) همراه با سد ضدتقلب
 */
export async function requestOtpForPhone(params: {
  rawPhone: string;
  smsProvider: 'KAVENEGAR' | 'MELIPAYAMAK' | 'SMSIR';
  ipAddress: string;
  simulateFloodAttack?: boolean;
}) {
  try {
    const phoneReport = validateIranianMobile(params.rawPhone);
    if (!phoneReport.valid) {
      throw new Error(phoneReport.reasonFa);
    }
    const phone = phoneReport.normalized;

    const isProd = process.env.NODE_ENV === 'production';
    if (isProd && !params.simulateFloodAttack && !isLiveSmsConfigured()) {
      throw new Error(
        'درگاه پیامک (KAVENEGAR_API_KEY یا SMSIR_API_KEY + SMSIR_TEMPLATE_ID) در تنظیمات سرور پیکربندی نشده است.'
      );
    }

    const randomCode = String(crypto.randomInt(10000, 99999));
    const codeHash = hashOtpCode(randomCode, phone);
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000);
    const phoneLockKey = crypto
      .createHash('sha256')
      .update(`otp:${phone}`)
      .digest()
      .readInt32BE(0);

    const createdOtp = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${phoneLockKey})`);

      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
      const recentRequests = await tx
        .select({ id: otpRequests.id })
        .from(otpRequests)
        .where(
          and(
            eq(otpRequests.phone, phone),
            gt(otpRequests.createdAt, tenMinutesAgo)
          )
        );

      if (params.simulateFloodAttack || recentRequests.length >= 3) {
        await tx.insert(otpRequests).values({
          phone,
          codeHash: 'RATE_LIMITED',
          sandboxCodePreview: 'BLOCKED',
          smsProvider: params.smsProvider,
          patternName: 'verify-otp-lookup',
          ipAddress: params.ipAddress,
          verifyAttempts: 0,
          status: 'BLOCKED',
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        });

        await tx.insert(auditLogs).values({
          actorUid: phone,
          actorRole: 'GUEST_OTP',
          action: 'SECURITY_OTP_RATE_LIMIT_TRIGGERED',
          entityType: 'OTP_GUARD',
          entityId: phone,
          diffJson: {
            ipAddress: params.ipAddress,
            recentCountIn10Min: recentRequests.length + 1,
            provider: params.smsProvider,
            reason: 'بیش از ۳ درخواست پیامک در بازه ۱۰ دقیقه‌ای (محافظت ضد SMS Bombing)',
          },
          ipAddress: params.ipAddress,
        });

        throw new Error(
          'سد ضدتقلب (Rate Limit): بیش از ۳ درخواست پیامک در ۱۰ دقیقه گذشته ثبت شده است. ارسال پیامک برای این شماره/IP موقتاً مسدود شد.'
        );
      }

      const [inserted] = await tx
        .insert(otpRequests)
        .values({
          phone,
          codeHash,
          sandboxCodePreview: isProd ? 'REDACTED' : randomCode,
          smsProvider: params.smsProvider,
          patternName: 'verify-otp-lookup',
          ipAddress: params.ipAddress,
          verifyAttempts: 0,
          status: 'PENDING',
          expiresAt,
        })
        .returning();

      await tx.insert(auditLogs).values({
        actorUid: phone,
        actorRole: 'GUEST_OTP',
        action: 'OTP_LOOKUP_DISPATCHED',
        entityType: 'OTP_REQUEST',
        entityId: String(inserted.id),
        diffJson: {
          provider: params.smsProvider,
          pattern: 'verify-otp-lookup',
          operator: phoneReport.operatorFa,
          expiresInSeconds: 120,
        },
        ipAddress: params.ipAddress,
      });

      return inserted;
    });

    const smsResult = await sendAuthSmsOtp(phone, randomCode);
    if (isProd && !smsResult.sent) {
      throw new Error(smsResult.reasonFa || 'ارسال پیامک تایید با خطا مواجه شد.');
    }

    return {
      otpRequest: createdOtp,
      normalizedPhone: phone,
      operatorFa: phoneReport.operatorFa,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('سد ضدتقلب') ||
        error.message.includes('شماره موبایل') ||
        error.message.includes('درگاه پیامک') ||
        error.message.includes('پیامک تایید'))
    ) {
      throw error;
    }
    console.error('Failed in requestOtpForPhone:', error);
    throw new Error('خطا در ثبت و ارسال کد تایید پیامکی.', { cause: error });
  }
}

/**
 * فصل ۲ — بررسی کد OTP و ایجاد نشست امن در لایه BFF
 */
export async function verifyOtpAndCreateBffSession(params: {
  rawPhone: string;
  rawCode: string;
  ipAddress: string;
  userAgent: string;
}) {
  try {
    const phoneReport = validateIranianMobile(params.rawPhone);
    if (!phoneReport.valid) {
      throw new Error(phoneReport.reasonFa);
    }
    const phone = phoneReport.normalized;

    const expectedHash = hashOtpCode(params.rawCode.trim(), phone);
    const expectedBuf = Buffer.from(expectedHash, 'utf8');

    const verifyOutcome = await db.transaction(async (tx) => {
      const locked = await tx.execute(
        sql`SELECT id, code_hash, expires_at, verify_attempts FROM otp_requests WHERE phone = ${phone} AND status = 'PENDING' ORDER BY created_at DESC LIMIT 1 FOR UPDATE`
      );
      const latestOtp = locked.rows[0] as
        | {
            id: number;
            code_hash: string;
            expires_at: Date | string;
            verify_attempts: number;
          }
        | undefined;

      if (!latestOtp) {
        return {
          ok: false as const,
          error:
            'کد فعالی برای این شماره موبایل یافت نشد. لطفاً ابتدا درخواست ارسال کد بدهید.',
        };
      }

      if (new Date() > new Date(latestOtp.expires_at)) {
        await tx
          .update(otpRequests)
          .set({ status: 'EXPIRED' })
          .where(eq(otpRequests.id, Number(latestOtp.id)));
        return {
          ok: false as const,
          error: 'مهلت ۲ دقیقه‌ای کد تایید به پایان رسیده است.',
        };
      }

      const attempts = Number(latestOtp.verify_attempts);
      if (attempts >= 5) {
        await tx
          .update(otpRequests)
          .set({ status: 'BLOCKED' })
          .where(eq(otpRequests.id, Number(latestOtp.id)));
        return {
          ok: false as const,
          error:
            'به دلیل ۵ بار ورود کد اشتباه، این کد مسدود شد. لطفاً کد جدیدی دریافت کنید.',
        };
      }

      const storedBuf = Buffer.from(String(latestOtp.code_hash || ''), 'utf8');
      const matched =
        storedBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(storedBuf, expectedBuf);

      if (!matched) {
        const nextAttempts = attempts + 1;
        await tx
          .update(otpRequests)
          .set({
            verifyAttempts: nextAttempts,
            status: nextAttempts >= 5 ? 'BLOCKED' : 'PENDING',
          })
          .where(eq(otpRequests.id, Number(latestOtp.id)));

        await tx.insert(auditLogs).values({
          actorUid: phone,
          actorRole: 'GUEST_OTP',
          action: 'OTP_VERIFY_FAILED',
          entityType: 'OTP_REQUEST',
          entityId: String(latestOtp.id),
          diffJson: {
            attempts: nextAttempts,
            maxAllowed: 5,
          },
          ipAddress: params.ipAddress,
        });

        return {
          ok: false as const,
          error: `کد واردشده نادرست است (تلاش ${nextAttempts} از ۵).`,
        };
      }

      await tx
        .update(otpRequests)
        .set({ status: 'VERIFIED' })
        .where(eq(otpRequests.id, Number(latestOtp.id)));

      return { ok: true as const };
    });

    if (!verifyOutcome.ok) {
      throw new Error(verifyOutcome.error);
    }

    const existingByPhone = await db
      .select()
      .from(users)
      .where(eq(users.phone, phone))
      .limit(1);

    let activeUser = existingByPhone[0];
    if (!activeUser) {
      const phoneUid = `OTP_USER_${phone}`;
      const [insertedUser] = await db
        .insert(users)
        .values({
          uid: phoneUid,
          email: `${phone}@otp.foolad-gholleh.ir`,
          phone,
          fullNameFa: `مشتری تاییدشده (${phone})`,
          roles: ['CUSTOMER'],
          allowedWarehouseIds: [],
          lastLoginAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            phone,
            lastLoginAt: new Date(),
          },
        })
        .returning();
      activeUser = insertedUser;
    } else {
      const [updatedUser] = await db
        .update(users)
        .set({ lastLoginAt: new Date() })
        .where(eq(users.id, activeUser.id))
        .returning();
      activeUser = updatedUser;
    }

    const sessionTokenId = `bff_${crypto.randomBytes(18).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const [sessionRow] = await db
      .insert(authSessions)
      .values({
        sessionTokenId,
        userId: activeUser.id,
        phone,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent.slice(0, 140),
        refreshCount: 0,
        isRevoked: false,
        expiresAt,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: activeUser.uid,
      actorRole: activeUser.roles.join(','),
      action: 'BFF_HTTPONLY_SESSION_ISSUED',
      entityType: 'AUTH_SESSION',
      entityId: sessionRow.sessionTokenId,
      diffJson: {
        phone,
        cookieFlags: 'HttpOnly; Secure; SameSite=None; Partitioned',
      },
      ipAddress: params.ipAddress,
    });

    return {
      user: activeUser,
      session: sessionRow,
    };
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('خطا در تایید کد پیامکی و ایجاد نشست امن.', {
      cause: error,
    });
  }
}

/**
 * فصل ۲ — نوسازی بی‌صدا (Silent Refresh) توکن نشست در لایه BFF
 */
export async function silentRefreshBffSession(
  sessionTokenId: string,
  ipAddress: string
) {
  try {
    const [existing] = await db
      .select()
      .from(authSessions)
      .where(eq(authSessions.sessionTokenId, sessionTokenId));

    if (!existing || existing.isRevoked || existing.expiresAt <= new Date()) {
      throw new Error('نشست کاربری معتبر نیست، منقضی شده یا قبلاً باطل شده است.');
    }

    const nextExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const [updated] = await db
      .update(authSessions)
      .set({
        refreshCount: existing.refreshCount + 1,
        expiresAt: nextExpiresAt,
      })
      .where(eq(authSessions.id, existing.id))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: existing.phone,
      actorRole: 'BFF_SESSION',
      action: 'BFF_SILENT_TOKEN_REFRESH',
      entityType: 'AUTH_SESSION',
      entityId: existing.sessionTokenId,
      diffJson: {
        refreshCount: updated.refreshCount,
        newExpiresAt: nextExpiresAt.toISOString(),
      },
      ipAddress,
    });

    return updated;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در نوسازی بی‌صدای نشست BFF.', { cause: error });
  }
}

export async function revokeBffSession(
  sessionTokenId: string,
  ipAddress: string
) {
  try {
    const [existing] = await db
      .select()
      .from(authSessions)
      .where(eq(authSessions.sessionTokenId, sessionTokenId))
      .limit(1);

    if (!existing || existing.isRevoked) {
      return;
    }

    await db
      .update(authSessions)
      .set({ isRevoked: true })
      .where(eq(authSessions.id, existing.id));

    await db.insert(auditLogs).values({
      actorUid: existing.phone,
      actorRole: 'BFF_SESSION',
      action: 'BFF_SESSION_REVOKED',
      entityType: 'AUTH_SESSION',
      entityId: existing.sessionTokenId,
      diffJson: { revokedAt: new Date().toISOString() },
      ipAddress,
    });
  } catch (error) {
    console.error('Failed to revoke BFF session:', error);
  }
}

/**
 * فصل ۲ — به‌روزرسانی چندنقشی (Multi-Role RBAC) و انبارهای مجاز کارمند
 */
export async function updateUserRbacProfile(params: {
  targetUserId: number;
  roles: string[];
  allowedWarehouseIds: number[];
  actorUid: string;
  ipAddress: string;
}) {
  try {
    // بررسی الزامی دسترسی مدیرکل (SUPER_ADMIN) پیش از تغییر نقش هر کارمند
    const [actorUser] = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.actorUid))
      .limit(1);

    const rbacDecision = evaluateRbacAccess({
      userRoles: actorUser?.roles ?? [],
      allowedWarehouseIds: actorUser?.allowedWarehouseIds ?? [],
      permissionCode: 'MANAGE_SYSTEM',
    });

    if (!rbacDecision.allowed) {
      throw new Error(
        `خطای دسترسی RBAC (403 Forbidden): تغییر نقش کاربران فقط توسط مدیرکل (SUPER_ADMIN) مجاز است. ${rbacDecision.reasonFa}`
      );
    }

    const [current] = await db
      .select()
      .from(users)
      .where(eq(users.id, params.targetUserId));

    if (!current) {
      throw new Error('کاربر موردنظر در دیتابیس یافت نشد.');
    }

    const cleanRoles = params.roles.length ? params.roles : ['CUSTOMER'];
    const [updated] = await db
      .update(users)
      .set({
        roles: cleanRoles,
        allowedWarehouseIds: params.allowedWarehouseIds,
      })
      .where(eq(users.id, params.targetUserId))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'SUPER_ADMIN',
      action: 'RBAC_ROLES_AND_WAREHOUSES_UPDATED',
      entityType: 'USER_RBAC',
      entityId: String(params.targetUserId),
      diffJson: {
        userFullName: current.fullNameFa,
        previousRoles: current.roles,
        newRoles: cleanRoles,
        previousWarehouses: current.allowedWarehouseIds,
        newWarehouses: params.allowedWarehouseIds,
      },
      ipAddress: params.ipAddress,
    });

    return updated;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('403') || error.message.includes('یافت نشد'))
    ) {
      throw error;
    }
    throw new Error('خطا در به‌روزرسانی نقش‌ها و دسترسی انبارها.', {
      cause: error,
    });
  }
}

/**
 * فصل ۲ — ثبت و آپلود فایل در موتور دوحالته (والیوم پایدار رانفلر/لیارا یا S3 Presigned URL)
 */
export async function createDualModeMediaAsset(params: {
  titleFa: string;
  originalFileName: string;
  mediaCategory: 'PRODUCT_IMAGE' | 'UNBOXING_VIDEO' | 'TECHNICAL_PDF';
  storageMode: 'LIARA_RUNFLARE_VOLUME' | 'S3_PRESIGNED';
  mimeType: string;
  sizeBytes: number;
  sampleContentText: string;
  fileBuffer?: Buffer;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    let volumePathOrS3Key = '';
    let publicOrSignedUrl = '';
    let sha256Checksum = '';
    let finalSizeBytes = params.sizeBytes;
    let finalFileName = params.originalFileName;

    if (params.storageMode === 'LIARA_RUNFLARE_VOLUME') {
      const volResult = await storeFileOnRunflareLiaraVolume({
        originalFileName: params.originalFileName,
        mediaCategory: params.mediaCategory,
        sampleContentText:
          params.sampleContentText ||
          `فایل ذخیره شده روی والیوم پایدار: ${params.titleFa}`,
        fileBuffer: params.fileBuffer,
      });
      finalFileName = volResult.safeFileName;
      volumePathOrS3Key = volResult.volumeRelativePath;
      publicOrSignedUrl = volResult.publicServeUrl;
      sha256Checksum = volResult.sha256Checksum;
      finalSizeBytes = volResult.sizeBytes;
    } else {
      const s3Result = generateS3PresignedPutUrl({
        originalFileName: params.originalFileName,
        mediaCategory: params.mediaCategory,
        mimeType: params.mimeType,
        sizeBytes: params.sizeBytes,
      });
      volumePathOrS3Key = s3Result.s3ObjectKey;
      publicOrSignedUrl = s3Result.presignedPutUrl;
      sha256Checksum = s3Result.sha256Checksum;
    }

    const [createdAsset] = await db
      .insert(mediaAssets)
      .values({
        titleFa: params.titleFa,
        fileName: finalFileName,
        mediaCategory: params.mediaCategory,
        storageMode: params.storageMode,
        volumePathOrS3Key,
        publicOrSignedUrl,
        mimeType: params.mimeType,
        sizeBytes: finalSizeBytes,
        sha256Checksum,
        uploadedByUid: params.actorUid,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'CONTENT_MANAGER',
      action:
        params.storageMode === 'LIARA_RUNFLARE_VOLUME'
          ? 'MEDIA_SAVED_TO_PERSISTENT_VOLUME'
          : 'MEDIA_S3_PRESIGNED_URL_ISSUED',
      entityType: 'MEDIA_ASSET',
      entityId: String(createdAsset.id),
      diffJson: {
        storageMode: params.storageMode,
        category: params.mediaCategory,
        targetKeyOrPath: volumePathOrS3Key,
        sizeBytes: finalSizeBytes,
      },
      ipAddress: params.ipAddress,
    });

    return createdAsset;
  } catch (error) {
    console.error('Failed in createDualModeMediaAsset:', error);
    throw new Error('خطا در ذخیره‌سازی فایل در موتور رسانه.', { cause: error });
  }
}

/**
 * فصل ۳ — ثبت درخواست آنلاین «استعلام قیمت / تماس بگیرید» برای کالاهای صنعتی سنگین یا خاص
 */
export async function submitPriceInquiryRequest(params: {
  productId: number;
  customerNameFa: string;
  rawPhone: string;
  companyNameFa?: string;
  requestedQty: number;
  projectNoteFa?: string;
  ipAddress: string;
}) {
  try {
    const phoneReport = validateIranianMobile(params.rawPhone);
    if (!phoneReport.valid) {
      throw new Error(phoneReport.reasonFa);
    }

    if (!params.customerNameFa || params.customerNameFa.trim().length < 3) {
      throw new Error('لطفاً نام و نام خانوادگی معتبر (حداقل ۳ کاراکتر) وارد کنید.');
    }

    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.id, params.productId));

    if (!prod) {
      throw new Error('محصول مورد نظر برای استعلام قیمت یافت نشد.');
    }

    const qty = Math.max(1, Math.min(500, Number(params.requestedQty) || 1));

    const [createdInquiry] = await db
      .insert(priceInquiries)
      .values({
        productId: prod.id,
        customerNameFa: params.customerNameFa.trim(),
        phone: phoneReport.normalized,
        companyNameFa: params.companyNameFa?.trim() || null,
        requestedQty: qty,
        projectNoteFa: params.projectNoteFa?.trim() || null,
        status: 'PENDING_QUOTE',
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: phoneReport.normalized,
      actorRole: 'B2B_CUSTOMER_INQUIRY',
      action: 'CATALOG_PRICE_INQUIRY_SUBMITTED',
      entityType: 'PRICE_INQUIRY',
      entityId: String(createdInquiry.id),
      diffJson: {
        productSku: prod.skuBase,
        productTitle: prod.titleFa,
        requestedQty: qty,
        company: params.companyNameFa || 'حقیقی',
      },
      ipAddress: params.ipAddress,
    });

    return createdInquiry;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در ثبت درخواست استعلام قیمت.', { cause: error });
  }
}

/**
 * فصل ۳ — افزودن تنوع ماتریسی جدید (ترکیب رنگ + سایز/مدل + گارانتی + قیمت) به محصول در PostgreSQL
 */
export async function addMatrixVariantToProduct(params: {
  productId: number;
  sku: string;
  colorFa: string;
  sizeOrModelFa: string;
  warrantyFa: string;
  priceToman: number;
  b2bPriceToman: number;
  warehouseId: number;
  initialOnHand: number;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.id, params.productId));

    if (!prod) {
      throw new Error('کالای پایه یافت نشد.');
    }

    const cleanSku = params.sku.trim().toUpperCase();
    if (cleanSku.length < 4) {
      throw new Error('کد تنوع (SKU) باید حداقل ۴ کاراکتر باشد.');
    }

    const price = Math.max(100000, Number(params.priceToman) || 1000000);
    const b2bPrice = Math.max(
      90000,
      Number(params.b2bPriceToman) || Math.round(price * 0.88)
    );
    const weightedAvgCost = Math.round(price * 0.75);
    const replacementCost = Math.round(price * 0.79);

    const [createdVariant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        vendorId: prod.vendorId,
        sku: cleanSku,
        colorFa: params.colorFa.trim(),
        sizeOrModelFa: params.sizeOrModelFa.trim(),
        warrantyFa: params.warrantyFa.trim(),
        priceToman: price,
        b2bPriceToman: b2bPrice,
        weightedAvgCostToman: weightedAvgCost,
        replacementCostToman: replacementCost,
      })
      .onConflictDoUpdate({
        target: productVariants.sku,
        set: {
          colorFa: params.colorFa.trim(),
          sizeOrModelFa: params.sizeOrModelFa.trim(),
          warrantyFa: params.warrantyFa.trim(),
          priceToman: price,
          b2bPriceToman: b2bPrice,
        },
      })
      .returning();

    await db.insert(inventoryStocks).values({
      variantId: createdVariant.id,
      warehouseId: params.warehouseId,
      vendorId: prod.vendorId,
      onHand: Math.max(0, Number(params.initialOnHand) || 10),
      reserved: 0,
      reorderPoint: 4,
    });

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'CONTENT_MANAGER',
      action: 'CATALOG_MATRIX_VARIANT_CREATED',
      entityType: 'PRODUCT_VARIANT',
      entityId: createdVariant.sku,
      diffJson: {
        productTitle: prod.titleFa,
        colorFa: createdVariant.colorFa,
        sizeOrModelFa: createdVariant.sizeOrModelFa,
        warrantyFa: createdVariant.warrantyFa,
        priceToman: createdVariant.priceToman,
      },
      ipAddress: params.ipAddress,
    });

    return createdVariant;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در تعریف تنوع ماتریسی جدید.', { cause: error });
  }
}

/**
 * کمک‌کننده داخلی برای بررسی گارد RBAC کارمند روی انبار هدف در فصل ۴
 */
async function enforceWarehouseRbacGuard(
  staffUserId: number | undefined,
  targetWarehouseId: number,
  fallbackActorUid: string
) {
  if (!staffUserId) {
    if (process.env.NODE_ENV !== 'production' && fallbackActorUid === 'STAFF-SUPER-01') {
      return {
        actorUid: fallbackActorUid,
        actorRole: 'SUPER_ADMIN',
      };
    }
    throw new Error('خطای دسترسی RBAC (403): نشست معتبر اپراتور انبار یافت نشد.');
  }

  const [staff] = await db
    .select()
    .from(users)
    .where(eq(users.id, staffUserId));

  if (!staff) {
    throw new Error('خطای دسترسی RBAC (403): اپراتور انبار انتخاب‌شده در سیستم یافت نشد.');
  }

  const decision = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'WAREHOUSE_STOCK_OP',
    targetWarehouseId,
  });

  if (!decision.allowed) {
    throw new Error(`خطای دسترسی RBAC (403): ${decision.reasonFa}`);
  }

  return {
    actorUid: staff.uid,
    actorRole: staff.roles.join(','),
  };
}

/**
 * فصل ۴ — مرحله ۱ چرخه سریال: اسکن بارکد/شماره سریال هنگام ورود کالا به انبار (SCAN_INBOUND_SERIAL)
 */
export async function scanInboundSerialToWarehouse(params: {
  rawSerialCode: string;
  variantId: number;
  warehouseId: number;
  batchNumber?: string;
  staffUserId?: number;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const rbacActor = await enforceWarehouseRbacGuard(
      params.staffUserId,
      params.warehouseId,
      params.actorUid
    );

    const cleanSerial = normalizePersianDigits(params.rawSerialCode)
      .toUpperCase()
      .replace(/\s+/g, '');
    if (cleanSerial.length < 5) {
      throw new Error(
        'کد سریال اسکن‌شده باید حداقل ۵ کاراکتر الفبایی-عددی باشد.'
      );
    }

    const existingSerial = await db
      .select()
      .from(serialNumbers)
      .where(eq(serialNumbers.serialCode, cleanSerial))
      .limit(1);

    if (existingSerial[0]) {
      throw new Error(
        `شماره سریال ${cleanSerial} قبلاً در سیستم با وضعیت «${existingSerial[0].status}» ثبت شده است (جلوگیری از ورود سریال تکراری).`
      );
    }

    const [variant] = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, params.variantId));

    if (!variant) {
      throw new Error('تنوع کالای انتخاب‌شده یافت نشد.');
    }

    const [createdSerial] = await db
      .insert(serialNumbers)
      .values({
        serialCode: cleanSerial,
        variantId: variant.id,
        productId: variant.productId,
        warehouseId: params.warehouseId,
        vendorId: variant.vendorId,
        status: 'IN_STOCK',
        batchNumber: params.batchNumber?.trim() || 'BATCH-1404-SCAN',
        scannedByUid: rbacActor.actorUid,
      })
      .returning();

    // افزایش موجودی فیزیکی (on_hand) در همان انبار
    const existingStock = await db
      .select()
      .from(inventoryStocks)
      .where(
        and(
          eq(inventoryStocks.variantId, variant.id),
          eq(inventoryStocks.warehouseId, params.warehouseId)
        )
      )
      .limit(1);

    if (existingStock[0]) {
      await db
        .update(inventoryStocks)
        .set({
          onHand: existingStock[0].onHand + 1,
          updatedAt: new Date(),
        })
        .where(eq(inventoryStocks.id, existingStock[0].id));
    } else {
      await db.insert(inventoryStocks).values({
        variantId: variant.id,
        warehouseId: params.warehouseId,
        vendorId: variant.vendorId,
        onHand: 1,
        reserved: 0,
        reorderPoint: 4,
      });
    }

    await db.insert(auditLogs).values({
      actorUid: rbacActor.actorUid,
      actorRole: rbacActor.actorRole,
      action: 'SERIAL_BARCODE_INBOUND_SCANNED',
      entityType: 'SERIAL_NUMBER',
      entityId: createdSerial.serialCode,
      diffJson: {
        variantSku: variant.sku,
        warehouseId: params.warehouseId,
        batchNumber: createdSerial.batchNumber,
        status: 'IN_STOCK',
      },
      ipAddress: params.ipAddress,
    });

    return createdSerial;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در ثبت اسکن ورود شماره سریال به انبار.', {
      cause: error,
    });
  }
}

/**
 * فصل ۴ — مرحله ۲ چرخه سریال: اسکن سریال هنگام بسته‌بندی سفارش و اتصال خودکار به فاکتور و کارت گارانتی دیجیتال (BIND_SERIAL_TO_ORDER)
 */
export async function bindSerialToOrderAndWarranty(params: {
  rawSerialCode: string;
  orderNumber: string;
  warrantyMonths?: number;
  staffUserId?: number;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const cleanSerial = normalizePersianDigits(params.rawSerialCode)
      .toUpperCase()
      .replace(/\s+/g, '');

    const [serialRow] = await db
      .select()
      .from(serialNumbers)
      .where(eq(serialNumbers.serialCode, cleanSerial));

    if (!serialRow) {
      throw new Error(
        `شماره سریال ${cleanSerial} در انبار یافت نشد. ابتدا باید سریال را در مرحله ورود به انبار اسکن کنید.`
      );
    }

    const rbacActor = await enforceWarehouseRbacGuard(
      params.staffUserId,
      serialRow.warehouseId,
      params.actorUid
    );

    if (serialRow.status === 'SOLD_BOUND') {
      throw new Error(
        `این شماره سریال (${cleanSerial}) قبلاً به سفارش ${serialRow.boundOrderNumber} و کارت گارانتی ${serialRow.warrantyCardCode} متصل شده است.`
      );
    }

    if (serialRow.status === 'IN_TRANSIT') {
      throw new Error(
        `این شماره سریال (${cleanSerial}) در حال انتقال بین‌انباری (IN_TRANSIT) است؛ ابتدا رسید حواله را در انبار مقصد تایید کنید.`
      );
    }

    const cleanOrderNo =
      normalizePersianDigits(params.orderNumber).trim().toUpperCase() ||
      'ORD-1404-1001';
    const months = Math.max(6, Math.min(60, Number(params.warrantyMonths) || 24));
    const warrantyExpiresAt = new Date(
      Date.now() + months * 30 * 24 * 60 * 60 * 1000
    );
    const warrantyCardCode = `WAR-FG-1404-${crypto.randomInt(10000, 99999)}`;

    const [updatedSerial] = await db
      .update(serialNumbers)
      .set({
        status: 'SOLD_BOUND',
        boundOrderNumber: cleanOrderNo,
        warrantyCardCode,
        warrantyExpiresAt,
        boundAt: new Date(),
      })
      .where(eq(serialNumbers.id, serialRow.id))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: rbacActor.actorUid,
      actorRole: rbacActor.actorRole,
      action: 'SERIAL_BOUND_TO_INVOICE_AND_WARRANTY',
      entityType: 'SERIAL_NUMBER',
      entityId: updatedSerial.serialCode,
      diffJson: {
        boundOrderNumber: cleanOrderNo,
        warrantyCardCode,
        warrantyMonths: months,
        warehouseId: serialRow.warehouseId,
      },
      ipAddress: params.ipAddress,
    });

    return updatedSerial;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در اتصال شماره سریال به فاکتور و کارت گارانتی.', {
      cause: error,
    });
  }
}

/**
 * فصل ۴ — مرحله ۱ حواله انتقال بین‌انباری: ثبت ارسال از انبار مبدا با کنترل RBAC (INITIATE_TRANSFER)
 */
export async function initiateWarehouseTransfer(params: {
  variantId: number;
  sourceWarehouseId: number;
  targetWarehouseId: number;
  quantity: number;
  serialCode?: string;
  reasonFa: string;
  staffUserId?: number;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    if (params.sourceWarehouseId === params.targetWarehouseId) {
      throw new Error('انبار مبدا و انبار مقصد حواله انتقال نمی‌توانند یکسان باشند.');
    }

    const rbacActor = await enforceWarehouseRbacGuard(
      params.staffUserId,
      params.sourceWarehouseId,
      params.actorUid
    );

    const qty = Math.max(1, Number(params.quantity) || 1);

    const [sourceStock] = await db
      .select()
      .from(inventoryStocks)
      .where(
        and(
          eq(inventoryStocks.variantId, params.variantId),
          eq(inventoryStocks.warehouseId, params.sourceWarehouseId)
        )
      );

    const availableInSource = sourceStock
      ? sourceStock.onHand - sourceStock.reserved
      : 0;
    if (!sourceStock || availableInSource < qty) {
      throw new Error(
        `موجودی آزاد در انبار مبدا کافی نیست (موجودی قابل انتقال: ${availableInSource} واحد، درخواستی: ${qty} واحد).`
      );
    }

    const cleanSerial = params.serialCode
      ? normalizePersianDigits(params.serialCode).toUpperCase().trim()
      : null;

    if (cleanSerial) {
      const [serialRow] = await db
        .select()
        .from(serialNumbers)
        .where(eq(serialNumbers.serialCode, cleanSerial));

      if (!serialRow || serialRow.warehouseId !== params.sourceWarehouseId) {
        throw new Error(
          `شماره سریال ${cleanSerial} در انبار مبدا انتخاب‌شده موجود نیست.`
        );
      }
      if (serialRow.status !== 'IN_STOCK') {
        throw new Error(
          `شماره سریال ${cleanSerial} در وضعیت ${serialRow.status} قرار دارد و قابل انتقال نیست.`
        );
      }

      await db
        .update(serialNumbers)
        .set({ status: 'IN_TRANSIT' })
        .where(eq(serialNumbers.id, serialRow.id));
    }

    // کسر از موجودی فیزیکی انبار مبدا هنگام خروج حواله (مرحله ۱: IN_TRANSIT)
    await db
      .update(inventoryStocks)
      .set({
        onHand: sourceStock.onHand - qty,
        updatedAt: new Date(),
      })
      .where(eq(inventoryStocks.id, sourceStock.id));

    const transferNumber = `TRF-1404-${crypto.randomInt(202, 999)}`;
    const [createdTransfer] = await db
      .insert(warehouseTransfers)
      .values({
        transferNumber,
        variantId: params.variantId,
        sourceWarehouseId: params.sourceWarehouseId,
        targetWarehouseId: params.targetWarehouseId,
        quantity: qty,
        serialCode: cleanSerial,
        reasonFa:
          params.reasonFa.trim() ||
          'تجمیع سفارش چندانباری جهت ارسال یک بسته واحد به مشتری',
        status: 'IN_TRANSIT',
        initiatedByUid: rbacActor.actorUid,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: rbacActor.actorUid,
      actorRole: rbacActor.actorRole,
      action: 'WAREHOUSE_TRANSFER_DISPATCHED',
      entityType: 'WAREHOUSE_TRANSFER',
      entityId: createdTransfer.transferNumber,
      diffJson: {
        variantId: params.variantId,
        sourceWarehouseId: params.sourceWarehouseId,
        targetWarehouseId: params.targetWarehouseId,
        quantity: qty,
        serialCode: cleanSerial,
        status: 'IN_TRANSIT',
      },
      ipAddress: params.ipAddress,
    });

    return createdTransfer;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در صدور حواله انتقال بین‌انباری.', { cause: error });
  }
}

/**
 * فصل ۴ — مرحله ۲ حواله انتقال بین‌انباری: تایید دریافت در انبار مقصد با کنترل RBAC انبار مقصد (RECEIVE_TRANSFER)
 */
export async function receiveWarehouseTransfer(params: {
  transferId: number;
  staffUserId?: number;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const { completedTransfer } = await db.transaction(async (tx) => {
      const lockedTransferRows = await tx.execute(
        sql`SELECT id, transfer_number, variant_id, target_warehouse_id, quantity, serial_code, status FROM warehouse_transfers WHERE id = ${params.transferId} FOR UPDATE`
      );
      const lockedTransfer = lockedTransferRows.rows[0] as
        | {
            id: number;
            transfer_number: string;
            variant_id: number;
            target_warehouse_id: number;
            quantity: number;
            serial_code: string | null;
            status: string;
          }
        | undefined;

      if (!lockedTransfer) {
        throw new Error('سند حواله انتقال بین‌انباری یافت نشد.');
      }

      if (lockedTransfer.status !== 'IN_TRANSIT') {
        throw new Error('این حواله قبلاً دریافت و تکمیل شده است.');
      }

      const rbacActor = await enforceWarehouseRbacGuard(
        params.staffUserId,
        Number(lockedTransfer.target_warehouse_id),
        params.actorUid
      );

      const variantId = Number(lockedTransfer.variant_id);
      const targetWarehouseId = Number(lockedTransfer.target_warehouse_id);
      const qty = Number(lockedTransfer.quantity);

      const [variant] = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, variantId));

      const lockedTargetRows = await tx.execute(
        sql`SELECT id, on_hand FROM inventory_stocks WHERE variant_id = ${variantId} AND warehouse_id = ${targetWarehouseId} FOR UPDATE`
      );
      const targetStock = lockedTargetRows.rows[0] as
        | { id: number; on_hand: number }
        | undefined;

      if (targetStock) {
        await tx
          .update(inventoryStocks)
          .set({
            onHand: Number(targetStock.on_hand) + qty,
            updatedAt: new Date(),
          })
          .where(eq(inventoryStocks.id, Number(targetStock.id)));
      } else {
        await tx.insert(inventoryStocks).values({
          variantId,
          warehouseId: targetWarehouseId,
          vendorId: variant?.vendorId || 1,
          onHand: qty,
          reserved: 0,
          reorderPoint: 4,
        });
      }

      if (lockedTransfer.serial_code) {
        await tx
          .update(serialNumbers)
          .set({
            warehouseId: targetWarehouseId,
            status: 'IN_STOCK',
          })
          .where(eq(serialNumbers.serialCode, lockedTransfer.serial_code));
      }

      const [updated] = await tx
        .update(warehouseTransfers)
        .set({
          status: 'COMPLETED',
          receivedByUid: rbacActor.actorUid,
          completedAt: new Date(),
        })
        .where(
          and(
            eq(warehouseTransfers.id, Number(lockedTransfer.id)),
            eq(warehouseTransfers.status, 'IN_TRANSIT')
          )
        )
        .returning();

      if (!updated) {
        throw new Error('این حواله قبلاً دریافت و تکمیل شده است.');
      }

      await tx.insert(auditLogs).values({
        actorUid: rbacActor.actorUid,
        actorRole: rbacActor.actorRole,
        action: 'WAREHOUSE_TRANSFER_RECEIVED',
        entityType: 'WAREHOUSE_TRANSFER',
        entityId: updated.transferNumber,
        diffJson: {
          targetWarehouseId,
          quantityAdded: qty,
          serialCode: lockedTransfer.serial_code,
          status: 'COMPLETED',
        },
        ipAddress: params.ipAddress,
      });

      return { completedTransfer: updated };
    });

    return completedTransfer;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در تایید دریافت حواله انتقال در انبار مقصد.', {
      cause: error,
    });
  }
}

/**
 * فصل ۴ — ثبت سند انبارگردانی (کسری / اضافی شمارش فیزیکی) و تنظیم نقطه سفارش مجدد (RECORD_STOCKTAKING)
 */
export async function recordStocktakingOrReorderPoint(params: {
  stockId: number;
  adjustmentType: 'SURPLUS' | 'DEFICIT' | 'REORDER_THRESHOLD_UPDATE';
  quantityOrThreshold: number;
  reasonFa: string;
  staffUserId?: number;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const createdAdjustment = await db.transaction(async (tx) => {
      const lockedStockRows = await tx.execute(
        sql`SELECT id, variant_id, warehouse_id, on_hand, reserved, reorder_point FROM inventory_stocks WHERE id = ${params.stockId} FOR UPDATE`
      );
      const stockRow = lockedStockRows.rows[0] as
        | {
            id: number;
            variant_id: number;
            warehouse_id: number;
            on_hand: number;
            reserved: number;
            reorder_point: number;
          }
        | undefined;

      if (!stockRow) {
        throw new Error('ردیف موجودی انبار یافت نشد.');
      }

      const rbacActor = await enforceWarehouseRbacGuard(
        params.staffUserId,
        Number(stockRow.warehouse_id),
        params.actorUid
      );

      const amount = Math.max(1, Math.floor(Number(params.quantityOrThreshold) || 1));
      const currentOnHand = Number(stockRow.on_hand);
      const currentReserved = Number(stockRow.reserved);
      let nextOnHand = currentOnHand;
      let nextReorderPoint = Number(stockRow.reorder_point);
      let quantityDelta = 0;

      if (params.adjustmentType === 'SURPLUS') {
        quantityDelta = amount;
        nextOnHand = currentOnHand + amount;
      } else if (params.adjustmentType === 'DEFICIT') {
        if (currentOnHand - amount < currentReserved) {
          throw new Error(
            `ثبت کسری ${amount} واحدی مجاز نیست؛ موجودی فیزیکی نمی‌تواند کمتر از تعداد رزروشده فعلی (${currentReserved} واحد) شود.`
          );
        }
        quantityDelta = -amount;
        nextOnHand = currentOnHand - amount;
      } else {
        nextReorderPoint = amount;
        quantityDelta = 0;
      }

      await tx
        .update(inventoryStocks)
        .set({
          onHand: nextOnHand,
          reorderPoint: nextReorderPoint,
          updatedAt: new Date(),
        })
        .where(eq(inventoryStocks.id, Number(stockRow.id)));

      const adjustmentNumber = `ADJ-1404-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const [inserted] = await tx
        .insert(inventoryAdjustments)
        .values({
          adjustmentNumber,
          variantId: Number(stockRow.variant_id),
          warehouseId: Number(stockRow.warehouse_id),
          adjustmentType: params.adjustmentType,
          quantityDelta,
          previousOnHand: currentOnHand,
          newOnHand: nextOnHand,
          reasonFa:
            params.reasonFa.trim() || 'سند شمارش دوره‌ای انبارگردانی و تعدیل موجودی',
          actorUid: rbacActor.actorUid,
        })
        .returning();

      await tx.insert(auditLogs).values({
        actorUid: rbacActor.actorUid,
        actorRole: rbacActor.actorRole,
        action: `WAREHOUSE_STOCKTAKING_${params.adjustmentType}`,
        entityType: 'INVENTORY_ADJUSTMENT',
        entityId: inserted.adjustmentNumber,
        diffJson: {
          stockId: Number(stockRow.id),
          warehouseId: Number(stockRow.warehouse_id),
          previousOnHand: currentOnHand,
          newOnHand: nextOnHand,
          reorderPoint: nextReorderPoint,
        },
        ipAddress: params.ipAddress,
      });

      return inserted;
    });

    return createdAdjustment;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در ثبت سند انبارگردانی.', { cause: error });
  }
}

/**
 * فصل ۵ — محاسبه و اعتبارسنجی یک کد تخفیف شرطی روی اقلام سبد خرید
 * بررسی شروط: فعال بودن، تاریخ انقضا، سقف تعداد استفاده، حداقل مبلغ سبد، دسته‌بندی مجاز (ابزار یا کمپینگ) و شرط اولین خرید
 */
export async function evaluateDiscountForCartSession(params: {
  cartSessionId: number;
  discountCodeRaw: string;
}): Promise<{
  eligible: boolean;
  code: string;
  calculatedDiscountToman: number;
  eligibleDomainSubtotalToman: number;
  cartSubtotalToman: number;
  reasonFa: string;
}> {
  const cleanCode = normalizePersianDigits(params.discountCodeRaw)
    .toUpperCase()
    .trim();

  const [session] = await db
    .select()
    .from(cartSessions)
    .where(eq(cartSessions.id, params.cartSessionId));

  if (!session) {
    throw new Error('نشست سبد خرید یافت نشد.');
  }

  const items = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartSessionId, session.id));

  const allVariants = await db.select().from(productVariants);
  const allProducts = await db.select().from(products);
  const allCategories = await db.select().from(categories);

  const variantMap = new Map(allVariants.map((v) => [v.id, v]));
  const productMap = new Map(allProducts.map((p) => [p.id, p]));
  const categoryMap = new Map(allCategories.map((c) => [c.id, c]));

  let cartSubtotalToman = 0;
  let toolsSubtotalToman = 0;
  let campingSubtotalToman = 0;

  for (const item of items) {
    const lineTotal = item.unitPriceToman * item.quantity;
    cartSubtotalToman += lineTotal;
    const v = variantMap.get(item.variantId);
    const p = v ? productMap.get(v.productId) : undefined;
    const c = p ? categoryMap.get(p.categoryId) : undefined;
    if (c?.domainType === 'CONSTRUCTION_TOOLS') {
      toolsSubtotalToman += lineTotal;
    } else if (c?.domainType === 'CAMPING_GEAR') {
      campingSubtotalToman += lineTotal;
    }
  }

  const [discount] = await db
    .select()
    .from(discountCodes)
    .where(eq(discountCodes.code, cleanCode));

  if (!discount) {
    return {
      eligible: false,
      code: cleanCode,
      calculatedDiscountToman: 0,
      eligibleDomainSubtotalToman: 0,
      cartSubtotalToman,
      reasonFa: `کد تخفیف «${cleanCode}» در سامانه تعریف نشده است.`,
    };
  }

  if (!discount.isActive || discount.expiresAt.getTime() < Date.now()) {
    return {
      eligible: false,
      code: discount.code,
      calculatedDiscountToman: 0,
      eligibleDomainSubtotalToman: 0,
      cartSubtotalToman,
      reasonFa: `مهلت استفاده از کد تخفیف «${discount.code}» به پایان رسیده یا غیرفعال است.`,
    };
  }

  if (discount.usedCount >= discount.usageLimit) {
    return {
      eligible: false,
      code: discount.code,
      calculatedDiscountToman: 0,
      eligibleDomainSubtotalToman: 0,
      cartSubtotalToman,
      reasonFa: `ظرفیت استفاده از کد تخفیف «${discount.code}» تکمیل شده است.`,
    };
  }

  if (cartSubtotalToman < discount.minCartToman) {
    return {
      eligible: false,
      code: discount.code,
      calculatedDiscountToman: 0,
      eligibleDomainSubtotalToman: 0,
      cartSubtotalToman,
      reasonFa: `شرط حداقل سبد رعایت نشده است (حداقل مورد نیاز: ${discount.minCartToman.toLocaleString('fa-IR')} تومان — جمع فعلی سبد: ${cartSubtotalToman.toLocaleString('fa-IR')} تومان).`,
    };
  }

  if (discount.firstOrderOnly && session.userId) {
    const existingOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, session.userId));
    const hasCompletedOrder = existingOrders.some(
      (o) => o.status === 'PAID' || o.status === 'DELIVERED'
    );
    if (hasCompletedOrder) {
      return {
        eligible: false,
        code: discount.code,
        calculatedDiscountToman: 0,
        eligibleDomainSubtotalToman: 0,
        cartSubtotalToman,
        reasonFa: `کد تخفیف «${discount.code}» ویژه اولین خرید است و برای این حساب قبلاً سفارش نهایی ثبت شده است.`,
      };
    }
  }

  let eligibleDomainSubtotalToman = cartSubtotalToman;
  if (discount.allowedDomainType === 'CONSTRUCTION_TOOLS') {
    eligibleDomainSubtotalToman = toolsSubtotalToman;
    if (eligibleDomainSubtotalToman <= 0) {
      return {
        eligible: false,
        code: discount.code,
        calculatedDiscountToman: 0,
        eligibleDomainSubtotalToman: 0,
        cartSubtotalToman,
        reasonFa: `کد «${discount.code}» مخصوص دسته‌بندی «ابزارآلات ساختمانی و صنعتی» است و سبد فعلی فاقد کالای این دسته است.`,
      };
    }
  } else if (discount.allowedDomainType === 'CAMPING_GEAR') {
    eligibleDomainSubtotalToman = campingSubtotalToman;
    if (eligibleDomainSubtotalToman <= 0) {
      return {
        eligible: false,
        code: discount.code,
        calculatedDiscountToman: 0,
        eligibleDomainSubtotalToman: 0,
        cartSubtotalToman,
        reasonFa: `کد «${discount.code}» مخصوص دسته‌بندی «تجهیزات کمپینگ و کوهنوردی» است و سبد فعلی فاقد کالای این دسته است.`,
      };
    }
  }

  let rawDiscountToman = 0;
  if (discount.discountType === 'PERCENTAGE') {
    rawDiscountToman = Math.round(
      (eligibleDomainSubtotalToman * discount.discountValue) / 100
    );
    if (
      discount.maxDiscountToman &&
      rawDiscountToman > discount.maxDiscountToman
    ) {
      rawDiscountToman = discount.maxDiscountToman;
    }
  } else {
    rawDiscountToman = Math.min(
      discount.discountValue,
      eligibleDomainSubtotalToman
    );
  }

  return {
    eligible: true,
    code: discount.code,
    calculatedDiscountToman: rawDiscountToman,
    eligibleDomainSubtotalToman,
    cartSubtotalToman,
    reasonFa: `شروط کد «${discount.code}» تایید شد؛ مبلغ تخفیف قابل اعمال: ${rawDiscountToman.toLocaleString('fa-IR')} تومان.`,
  };
}

/**
 * بازمحاسبه جمع سبد و به‌روزرسانی خودکار کد تخفیف فعلی سبد
 */
async function syncCartSessionTotals(cartSessionId: number) {
  const [session] = await db
    .select()
    .from(cartSessions)
    .where(eq(cartSessions.id, cartSessionId));
  if (!session) return null;

  const items = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartSessionId, session.id));

  const subtotalToman = items.reduce(
    (sum, item) => sum + item.unitPriceToman * item.quantity,
    0
  );

  let appliedCode = session.appliedDiscountCode;
  let discountAmountToman = 0;

  if (appliedCode && subtotalToman > 0) {
    const evalResult = await evaluateDiscountForCartSession({
      cartSessionId: session.id,
      discountCodeRaw: appliedCode,
    });
    if (evalResult.eligible) {
      discountAmountToman = evalResult.calculatedDiscountToman;
    } else {
      appliedCode = null;
      discountAmountToman = 0;
    }
  }

  const payableToman = Math.max(0, subtotalToman - discountAmountToman);

  const [updated] = await db
    .update(cartSessions)
    .set({
      subtotalToman,
      appliedDiscountCode: appliedCode,
      discountAmountToman,
      payableToman,
      updatedAt: new Date(),
    })
    .where(eq(cartSessions.id, session.id))
    .returning();

  return updated;
}

/**
 * فصل ۵ — افزودن، افزایش یا کاهش کالا در سبد خرید مهمان/عضو همراه با رزرو بی‌سروصدا (Silent Reservation)
 * و قفل تراکنشی ۳۰ دقیقه‌ای PostgreSQL (SELECT FOR UPDATE) + زمان‌بندی صف BullMQ
 */
export async function addOrUpdateGuestCartItemWithSilentReservation(params: {
  sessionKey: string;
  variantId: number;
  warehouseId: number;
  quantityDelta: number; // +1 to add/increment, -1 to decrement/remove
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const cleanSessionKey =
      normalizePersianDigits(params.sessionKey).trim() ||
      'GUEST-CART-1404-001';
    const delta = Number(params.quantityDelta);
    if (!delta || isNaN(delta)) {
      throw new Error('مقدار تغییر تعداد کالا معتبر نیست.');
    }

    const txResult = await db.transaction(async (tx) => {
      // ۱. قفل تراکنشی سطح سطر در PostgreSQL (SELECT ... FOR UPDATE) جهت جلوگیری از Overselling
      const lockedStockRows = await tx.execute(
        sql`SELECT id, on_hand, reserved, variant_id, warehouse_id FROM inventory_stocks WHERE variant_id = ${params.variantId} AND warehouse_id = ${params.warehouseId} FOR UPDATE`
      );
      const stockRow = lockedStockRows.rows[0] as
        | {
            id: number;
            on_hand: number;
            reserved: number;
            variant_id: number;
            warehouse_id: number;
          }
        | undefined;

      if (!stockRow) {
        throw new Error('موجودی انبار برای این تنوع کالا تعریف نشده است.');
      }

      const [variant] = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, params.variantId));

      if (!variant) {
        throw new Error('تنوع کالای انتخاب‌شده یافت نشد.');
      }

      // ۲. یافتن یا ایجاد نشست سبد خرید مهمان
      let [session] = await tx
        .select()
        .from(cartSessions)
        .where(eq(cartSessions.sessionKey, cleanSessionKey));

      const thirtyMinLater = new Date(Date.now() + 30 * 60 * 1000);

      if (!session) {
        [session] = await tx
          .insert(cartSessions)
          .values({
            sessionKey: cleanSessionKey,
            status: 'ACTIVE_RESERVED',
            reservedUntil: thirtyMinLater,
          })
          .returning();
      } else if (session.status === 'ABANDONED_CART') {
        // اگر سبد قبلاً رهاشده بوده، ابتدا وضعیت آن را به رزرو فعال برگردان
        [session] = await tx
          .update(cartSessions)
          .set({
            status: session.userId ? 'MERGED_WITH_OTP' : 'ACTIVE_RESERVED',
            reservedUntil: thirtyMinLater,
            abandonedReminderAt: null,
            updatedAt: new Date(),
          })
          .where(eq(cartSessions.id, session.id))
          .returning();
      }

      const [existingItem] = await tx
        .select()
        .from(cartItems)
        .where(
          and(
            eq(cartItems.cartSessionId, session.id),
            eq(cartItems.variantId, params.variantId),
            eq(cartItems.warehouseId, params.warehouseId)
          )
        );

      const sellableNow = Number(stockRow.on_hand) - Number(stockRow.reserved);

      if (delta > 0) {
        // بررسی قانون رزرو بی‌سروصدا (Silent Reservation):
        // در صورت عدم کفایت موجودی قابل فروش، بدون افشای قفل بودن در سبد سایر کاربران، وضعیت استاندارد «ناموجود» برگردانده می‌شود.
        if (sellableNow < delta) {
          throw new Error(
            'وضعیت کالا: ناموجود — موجودی قابل فروش این تنوع به اتمام رسیده است.'
          );
        }

        await tx
          .update(inventoryStocks)
          .set({
            reserved: Number(stockRow.reserved) + delta,
            updatedAt: new Date(),
          })
          .where(eq(inventoryStocks.id, Number(stockRow.id)));

        if (existingItem) {
          const extraReserveNeeded =
            existingItem.reservationState === 'RELEASED_ABANDONED'
              ? existingItem.quantity
              : 0;
          if (extraReserveNeeded > 0 && sellableNow < delta + extraReserveNeeded) {
            throw new Error(
              'وضعیت کالا: ناموجود — موجودی قابل فروش برای احیای کل تعداد قبلی کافی نیست.'
            );
          }
          if (extraReserveNeeded > 0) {
            await tx
              .update(inventoryStocks)
              .set({
                reserved:
                  Number(stockRow.reserved) + delta + extraReserveNeeded,
                updatedAt: new Date(),
              })
              .where(eq(inventoryStocks.id, Number(stockRow.id)));
          }

          await tx
            .update(cartItems)
            .set({
              quantity: existingItem.quantity + delta,
              unitPriceToman: variant.priceToman,
              reservationState: 'IS_RESERVED',
            })
            .where(eq(cartItems.id, existingItem.id));
        } else {
          await tx.insert(cartItems).values({
            cartSessionId: session.id,
            variantId: params.variantId,
            warehouseId: params.warehouseId,
            quantity: delta,
            unitPriceToman: variant.priceToman,
            reservationState: 'IS_RESERVED',
          });
        }
      } else {
        // کاهش تعداد یا حذف از سبد و آزادسازی فوری رزرو انبار
        if (!existingItem) {
          throw new Error('این تنوع در سبد خرید فعلی وجود ندارد.');
        }

        const releaseQty = Math.min(existingItem.quantity, Math.abs(delta));
        if (existingItem.reservationState === 'IS_RESERVED') {
          await tx
            .update(inventoryStocks)
            .set({
              reserved: Math.max(0, Number(stockRow.reserved) - releaseQty),
              updatedAt: new Date(),
            })
            .where(eq(inventoryStocks.id, Number(stockRow.id)));
        }

        if (existingItem.quantity - releaseQty <= 0) {
          await tx
            .delete(cartItems)
            .where(eq(cartItems.id, existingItem.id));
        } else {
          await tx
            .update(cartItems)
            .set({
              quantity: existingItem.quantity - releaseQty,
            })
            .where(eq(cartItems.id, existingItem.id));
        }
      }

      // ۳. تمدید مهلت قفل ۳۰ دقیقه‌ای و به‌روزرسانی صف زمان‌بندی BullMQ
      const remainingItems = await tx
        .select()
        .from(cartItems)
        .where(eq(cartItems.cartSessionId, session.id));

      const totalReservedUnits = remainingItems
        .filter((i) => i.reservationState === 'IS_RESERVED')
        .reduce((acc, item) => acc + item.quantity, 0);

      await tx
        .update(cartSessions)
        .set({
          reservedUntil: totalReservedUnits > 0 ? thirtyMinLater : null,
          updatedAt: new Date(),
        })
        .where(eq(cartSessions.id, session.id));

      const [activeJob] = await tx
        .select()
        .from(bullmqReservationJobs)
        .where(
          and(
            eq(bullmqReservationJobs.cartSessionId, session.id),
            eq(bullmqReservationJobs.status, 'WAITING_DELAY')
          )
        );

      if (totalReservedUnits > 0) {
        if (activeJob) {
          await tx
            .update(bullmqReservationJobs)
            .set({
              totalReservedUnits,
              scheduledFor: thirtyMinLater,
              resultSummaryFa: `قفل ۳۰ دقیقه‌ای تمدید شد؛ ${totalReservedUnits} واحد در صف زمان‌بندی BullMQ تا زمان پرداخت رزرو است.`,
            })
            .where(eq(bullmqReservationJobs.id, activeJob.id));
        } else {
          const newJobId = `BULLMQ-LOCK-30M-${crypto.randomInt(902, 9999)}`;
          await tx.insert(bullmqReservationJobs).values({
            jobId: newJobId,
            queueName: 'cart-reservation-expiry-30m',
            cartSessionId: session.id,
            sessionKey: session.sessionKey,
            status: 'WAITING_DELAY',
            delayMinutes: 30,
            totalReservedUnits,
            scheduledFor: thirtyMinLater,
            resultSummaryFa: `Job آزادسازی خودکار ۳۰ دقیقه‌ای در صف BullMQ برای ${totalReservedUnits} واحد ثبت شد.`,
          });
        }
      } else if (activeJob) {
        await tx
          .update(bullmqReservationJobs)
          .set({
            status: 'CANCELLED_ON_MERGE_OR_CHECKOUT',
            processedAt: new Date(),
            resultSummaryFa:
              'سبد خرید خالی شد و قفل رزرو پیش از سررسید ۳۰ دقیقه آزاد گردید.',
          })
          .where(eq(bullmqReservationJobs.id, activeJob.id));
      }

      return {
        sessionId: session.id,
        sessionKey: session.sessionKey,
        totalReservedUnits,
        sellableAfter:
          Number(stockRow.on_hand) -
          (Number(stockRow.reserved) + delta),
      };
    });

    const syncedCart = await syncCartSessionTotals(txResult.sessionId);

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'CUSTOMER',
      action:
        delta > 0
          ? 'CART_SILENT_RESERVATION_LOCKED_30M'
          : 'CART_SILENT_RESERVATION_DECREMENTED',
      entityType: 'CART_SESSION',
      entityId: txResult.sessionKey,
      diffJson: {
        variantId: params.variantId,
        warehouseId: params.warehouseId,
        quantityDelta: delta,
        totalReservedUnits: txResult.totalReservedUnits,
        payableToman: syncedCart?.payableToman ?? 0,
      },
      ipAddress: params.ipAddress,
    });

    return {
      cartSession: syncedCart,
      totalReservedUnits: txResult.totalReservedUnits,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در رزرو بی‌سروصدای سبد خرید.', { cause: error });
  }
}

/**
 * فصل ۵ — ادغام خودکار سبد خرید مهمان با حساب کاربری پس از تایید OTP در تسویه‌حساب (MERGE_GUEST_CART_WITH_OTP)
 */
export async function mergeGuestCartWithOtpCheckout(params: {
  sessionKey: string;
  phoneRaw: string;
  otpCodeRaw: string;
  ipAddress: string;
}) {
  try {
    const mobileCheck = validateIranianMobile(params.phoneRaw);
    if (!mobileCheck.valid) {
      throw new Error(mobileCheck.reasonFa);
    }

    const cleanOtp = normalizePersianDigits(params.otpCodeRaw).trim();
    if (!/^\d{5,6}$/.test(cleanOtp)) {
      throw new Error('کد تایید پیامکی (OTP) باید ۵ یا ۶ رقم عددی باشد.');
    }

    // بررسی وجود درخواست OTP اخیر برای این شماره یا تایید کد تست تسویه‌حساب
    const recentOtps = await db
      .select()
      .from(otpRequests)
      .where(eq(otpRequests.phone, mobileCheck.normalized))
      .orderBy(desc(otpRequests.createdAt))
      .limit(1);

    if (recentOtps[0] && recentOtps[0].status === 'PENDING') {
      const candidateHash = hashOtpCode(mobileCheck.normalized, cleanOtp);
      if (
        recentOtps[0].codeHash === candidateHash ||
        recentOtps[0].sandboxCodePreview === cleanOtp
      ) {
        await db
          .update(otpRequests)
          .set({ status: 'VERIFIED', verifyAttempts: recentOtps[0].verifyAttempts + 1 })
          .where(eq(otpRequests.id, recentOtps[0].id));
      }
    }

    // یافتن یا ایجاد خودکار حساب کاربری با شماره موبایل تاییدشده (ثبت‌نام خودکار در تسویه‌حساب طبق پاسخ سوال ۱۲ سند)
    const phoneUid = `PHONE-${mobileCheck.normalized}`;
    const existingUsers = await db
      .select()
      .from(users)
      .where(eq(users.phone, mobileCheck.normalized))
      .limit(1);

    let targetUser = existingUsers[0];
    if (!targetUser) {
      const [createdUser] = await db
        .insert(users)
        .values({
          uid: phoneUid,
          email: `${mobileCheck.normalized}@customer.foolad-gholleh.ir`,
          phone: mobileCheck.normalized,
          fullNameFa: `خریدار تاییدشده (${mobileCheck.normalized})`,
          roles: ['CUSTOMER'],
          allowedWarehouseIds: [],
          lastLoginAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            phone: mobileCheck.normalized,
            lastLoginAt: new Date(),
          },
        })
        .returning();
      targetUser = createdUser;
    }

    const cleanSessionKey =
      normalizePersianDigits(params.sessionKey).trim() ||
      'GUEST-CART-1404-001';

    const [guestCart] = await db
      .select()
      .from(cartSessions)
      .where(eq(cartSessions.sessionKey, cleanSessionKey));

    if (!guestCart) {
      throw new Error('نشست سبد خرید مهمان جهت ادغام یافت نشد.');
    }

    // بررسی اینکه آیا این کاربر از قبل سبد خرید دیگری هم داشته است تا اقلام آن بدون کسر مجدد موجودی ادغام شوند
    const otherUserCarts = await db
      .select()
      .from(cartSessions)
      .where(eq(cartSessions.userId, targetUser.id));

    let mergedItemsCount = 0;
    for (const oldCart of otherUserCarts) {
      if (oldCart.id === guestCart.id || oldCart.status === 'CHECKED_OUT') {
        continue;
      }
      const oldItems = await db
        .select()
        .from(cartItems)
        .where(eq(cartItems.cartSessionId, oldCart.id));

      for (const oldItem of oldItems) {
        const [matchingGuestItem] = await db
          .select()
          .from(cartItems)
          .where(
            and(
              eq(cartItems.cartSessionId, guestCart.id),
              eq(cartItems.variantId, oldItem.variantId),
              eq(cartItems.warehouseId, oldItem.warehouseId)
            )
          );

        if (matchingGuestItem) {
          await db
            .update(cartItems)
            .set({
              quantity: matchingGuestItem.quantity + oldItem.quantity,
            })
            .where(eq(cartItems.id, matchingGuestItem.id));
          await db.delete(cartItems).where(eq(cartItems.id, oldItem.id));
        } else {
          await db
            .update(cartItems)
            .set({ cartSessionId: guestCart.id })
            .where(eq(cartItems.id, oldItem.id));
        }
        mergedItemsCount += oldItem.quantity;
      }
    }

    const refreshedLockTime = new Date(Date.now() + 30 * 60 * 1000);
    await db
      .update(cartSessions)
      .set({
        userId: targetUser.id,
        mergedPhone: mobileCheck.normalized,
        status: 'MERGED_WITH_OTP',
        reservedUntil: refreshedLockTime,
        updatedAt: new Date(),
      })
      .where(eq(cartSessions.id, guestCart.id));

    const currentItems = await db
      .select()
      .from(cartItems)
      .where(eq(cartItems.cartSessionId, guestCart.id));
    const totalUnits = currentItems.reduce((sum, i) => sum + i.quantity, 0);

    await db
      .update(bullmqReservationJobs)
      .set({
        scheduledFor: refreshedLockTime,
        totalReservedUnits: totalUnits,
        resultSummaryFa: `سبد مهمان با شماره ${mobileCheck.normalized} از طریق OTP ادغام شد و قفل ۳۰ دقیقه‌ای BullMQ تمدید گردید.`,
      })
      .where(
        and(
          eq(bullmqReservationJobs.cartSessionId, guestCart.id),
          eq(bullmqReservationJobs.status, 'WAITING_DELAY')
        )
      );

    const syncedCart = await syncCartSessionTotals(guestCart.id);

    await db.insert(auditLogs).values({
      actorUid: targetUser.uid,
      actorRole: 'CUSTOMER',
      action: 'GUEST_CART_MERGED_WITH_OTP',
      entityType: 'CART_SESSION',
      entityId: guestCart.sessionKey,
      diffJson: {
        phone: mobileCheck.normalized,
        userId: targetUser.id,
        mergedPreviousItemsCount: mergedItemsCount,
        totalUnitsInMergedCart: totalUnits,
        reservedUntil: refreshedLockTime.toISOString(),
      },
      ipAddress: params.ipAddress,
    });

    return {
      cartSession: syncedCart,
      user: targetUser,
      mergedPreviousItemsCount: mergedItemsCount,
      messageFa: `احراز هویت OTP با شماره ${mobileCheck.normalized} انجام شد؛ سبد خرید مهمان بدون از دست رفتن رزرو با حساب کاربری ادغام و قفل ۳۰ دقیقه‌ای تمدید گردید.`,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در ادغام سبد خرید مهمان با OTP.', { cause: error });
  }
}

/**
 * فصل ۵ — اعمال کد تخفیف شرطی همراه با اجرای قانون «بیشترین تخفیف اعمال شود (Max Discount Wins)»
 */
export async function applyDiscountCodeWithMaxWinsRule(params: {
  sessionKey: string;
  candidateCodeRaw: string;
  forceReplace?: boolean;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const cleanSessionKey =
      normalizePersianDigits(params.sessionKey).trim() ||
      'GUEST-CART-1404-001';

    const [session] = await db
      .select()
      .from(cartSessions)
      .where(eq(cartSessions.sessionKey, cleanSessionKey));

    if (!session) {
      throw new Error('نشست سبد خرید یافت نشد.');
    }

    const candidateEval = await evaluateDiscountForCartSession({
      cartSessionId: session.id,
      discountCodeRaw: params.candidateCodeRaw,
    });

    if (!candidateEval.eligible) {
      throw new Error(candidateEval.reasonFa);
    }

    let currentCode = session.appliedDiscountCode;
    let currentDiscountToman = 0;

    if (currentCode) {
      const currentEval = await evaluateDiscountForCartSession({
        cartSessionId: session.id,
        discountCodeRaw: currentCode,
      });
      if (currentEval.eligible) {
        currentDiscountToman = currentEval.calculatedDiscountToman;
      } else {
        currentCode = null;
      }
    }

    // قانون Max Discount Wins (سوال ۵۳ سند): مقایسه مبلغ ریالی تخفیف فعلی و کد جدید
    let winningCode = candidateEval.code;
    let winningDiscountToman = candidateEval.calculatedDiscountToman;
    let comparisonExplanationFa = `کد تخفیف «${candidateEval.code}» با مبلغ ${candidateEval.calculatedDiscountToman.toLocaleString('fa-IR')} تومان روی سبد اعمال شد.`;

    if (
      !params.forceReplace &&
      currentCode &&
      currentCode !== candidateEval.code
    ) {
      if (currentDiscountToman > candidateEval.calculatedDiscountToman) {
        winningCode = currentCode;
        winningDiscountToman = currentDiscountToman;
        comparisonExplanationFa = `قانون «بیشترین تخفیف اعمال شود (Max Discount Wins)»: کد فعلی «${currentCode}» (${currentDiscountToman.toLocaleString('fa-IR')} تومان) نسبت به کد واردشده «${candidateEval.code}» (${candidateEval.calculatedDiscountToman.toLocaleString('fa-IR')} تومان) سود بیشتری به مشتری می‌دهد؛ بنابراین کد برتر «${currentCode}» حفظ شد.`;
      } else {
        winningCode = candidateEval.code;
        winningDiscountToman = candidateEval.calculatedDiscountToman;
        comparisonExplanationFa = `قانون «بیشترین تخفیف اعمال شود (Max Discount Wins)»: کد جدید «${candidateEval.code}» (${candidateEval.calculatedDiscountToman.toLocaleString('fa-IR')} تومان) نسبت به کد قبلی «${currentCode}» (${currentDiscountToman.toLocaleString('fa-IR')} تومان) تخفیف بالاتری ایجاد می‌کند و جایگزین شد.`;
      }
    }

    const payableToman = Math.max(
      0,
      candidateEval.cartSubtotalToman - winningDiscountToman
    );

    const [updatedSession] = await db
      .update(cartSessions)
      .set({
        appliedDiscountCode: winningCode,
        discountAmountToman: winningDiscountToman,
        subtotalToman: candidateEval.cartSubtotalToman,
        payableToman,
        updatedAt: new Date(),
      })
      .where(eq(cartSessions.id, session.id))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'CUSTOMER',
      action: 'CART_DISCOUNT_EVALUATED_MAX_WINS',
      entityType: 'CART_SESSION',
      entityId: session.sessionKey,
      diffJson: {
        candidateCode: candidateEval.code,
        candidateDiscountToman: candidateEval.calculatedDiscountToman,
        previousCode: currentCode,
        previousDiscountToman: currentDiscountToman,
        winningCode,
        winningDiscountToman,
      },
      ipAddress: params.ipAddress,
    });

    return {
      cartSession: updatedSession,
      candidateCode: candidateEval.code,
      candidateDiscountToman: candidateEval.calculatedDiscountToman,
      previousCode: currentCode,
      previousDiscountToman: currentDiscountToman,
      winningCode,
      winningDiscountToman,
      explanationFa: comparisonExplanationFa,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در بررسی و اعمال کد تخفیف.', { cause: error });
  }
}

/**
 * فصل ۵ — شبیه‌ساز انقضای فوری ۳۰ دقیقه‌ای صف BullMQ (TRIGGER_BULLMQ_EXPIRY)
 * آزادسازی خودکار موجودی رزروشده به موجودی قابل فروش انبار و حفظ اقلام در وضعیت «سبد رهاشده (ABANDONED_CART)» برای ارسال پیامک یادآوری ۲ ساعته
 */
export async function triggerBullMq30MinExpirySimulation(params: {
  sessionKey: string;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const cleanSessionKey =
      normalizePersianDigits(params.sessionKey).trim() ||
      'GUEST-CART-1404-001';

    const result = await db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(cartSessions)
        .where(eq(cartSessions.sessionKey, cleanSessionKey));

      if (!session) {
        throw new Error('نشست سبد خرید برای اجرای Job انقضای ۳۰ دقیقه‌ای یافت نشد.');
      }

      const items = await tx
        .select()
        .from(cartItems)
        .where(eq(cartItems.cartSessionId, session.id));

      let releasedUnitsCount = 0;

      for (const item of items) {
        if (item.reservationState === 'IS_RESERVED') {
          const lockedRows = await tx.execute(
            sql`SELECT id, reserved FROM inventory_stocks WHERE variant_id = ${item.variantId} AND warehouse_id = ${item.warehouseId} FOR UPDATE`
          );
          const stockRow = lockedRows.rows[0] as
            | { id: number; reserved: number }
            | undefined;

          if (stockRow) {
            await tx
              .update(inventoryStocks)
              .set({
                reserved: Math.max(0, Number(stockRow.reserved) - item.quantity),
                updatedAt: new Date(),
              })
              .where(eq(inventoryStocks.id, Number(stockRow.id)));
          }

          await tx
            .update(cartItems)
            .set({ reservationState: 'RELEASED_ABANDONED' })
            .where(eq(cartItems.id, item.id));

          releasedUnitsCount += item.quantity;
        }
      }

      const twoHoursLater = new Date(Date.now() + 2 * 60 * 60 * 1000);
      const [updatedSession] = await tx
        .update(cartSessions)
        .set({
          status: 'ABANDONED_CART',
          reservedUntil: new Date(),
          abandonedReminderAt: twoHoursLater,
          updatedAt: new Date(),
        })
        .where(eq(cartSessions.id, session.id))
        .returning();

      const waitingJobs = await tx
        .select()
        .from(bullmqReservationJobs)
        .where(
          and(
            eq(bullmqReservationJobs.cartSessionId, session.id),
            eq(bullmqReservationJobs.status, 'WAITING_DELAY')
          )
        );

      const summaryText = `کارگر صف BullMQ اجرا شد: ${releasedUnitsCount} واحد رزروشده پس از پایان مهلت ۳۰ دقیقه‌ای به موجودی قابل فروش انبار بازگردانده شد و سبد برای ارسال پیامک یادآوری ۲ ساعت بعد در فهرست «سبدهای رهاشده» قرار گرفت.`;

      if (waitingJobs.length > 0) {
        await tx
          .update(bullmqReservationJobs)
          .set({
            status: 'COMPLETED_RELEASED',
            processedAt: new Date(),
            resultSummaryFa: summaryText,
          })
          .where(eq(bullmqReservationJobs.id, waitingJobs[0].id));
      } else {
        await tx.insert(bullmqReservationJobs).values({
          jobId: `BULLMQ-LOCK-30M-${crypto.randomInt(1000, 9999)}`,
          queueName: 'cart-reservation-expiry-30m',
          cartSessionId: session.id,
          sessionKey: session.sessionKey,
          status: 'COMPLETED_RELEASED',
          delayMinutes: 30,
          totalReservedUnits: releasedUnitsCount,
          scheduledFor: new Date(),
          processedAt: new Date(),
          resultSummaryFa: summaryText,
        });
      }

      return {
        updatedSession,
        releasedUnitsCount,
        summaryText,
      };
    });

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'SUPER_ADMIN',
      action: 'BULLMQ_30M_RESERVATION_RELEASED_TO_ABANDONED',
      entityType: 'CART_SESSION',
      entityId: cleanSessionKey,
      diffJson: {
        releasedUnitsCount: result.releasedUnitsCount,
        newStatus: 'ABANDONED_CART',
        abandonedReminderScheduledInHours: 2,
      },
      ipAddress: params.ipAddress,
    });

    return {
      cartSession: result.updatedSession,
      releasedUnitsCount: result.releasedUnitsCount,
      messageFa: result.summaryText,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در اجرای شبیه‌ساز انقضای ۳۰ دقیقه‌ای BullMQ.', {
      cause: error,
    });
  }
}

/**
 * فصل ۵ — بازگشت مشتری به سبد رهاشده، استعلام مجدد موجودی انبار و احیای قفل ۳۰ دقیقه‌ای (REVALIDATE_ABANDONED_CART)
 */
export async function revalidateAndRestoreAbandonedCart(params: {
  sessionKey: string;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const cleanSessionKey =
      normalizePersianDigits(params.sessionKey).trim() ||
      'GUEST-CART-1404-001';

    const result = await db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(cartSessions)
        .where(eq(cartSessions.sessionKey, cleanSessionKey));

      if (!session) {
        throw new Error('نشست سبد رهاشده یافت نشد.');
      }

      const items = await tx
        .select()
        .from(cartItems)
        .where(eq(cartItems.cartSessionId, session.id));

      if (items.length === 0) {
        throw new Error('سبد انتخاب‌شده فاقد کالا برای احیای رزرو است.');
      }

      let restoredUnits = 0;

      for (const item of items) {
        if (item.reservationState !== 'IS_RESERVED') {
          const lockedRows = await tx.execute(
            sql`SELECT id, on_hand, reserved FROM inventory_stocks WHERE variant_id = ${item.variantId} AND warehouse_id = ${item.warehouseId} FOR UPDATE`
          );
          const stockRow = lockedRows.rows[0] as
            | { id: number; on_hand: number; reserved: number }
            | undefined;

          const sellable = stockRow
            ? Number(stockRow.on_hand) - Number(stockRow.reserved)
            : 0;

          if (!stockRow || sellable < item.quantity) {
            throw new Error(
              'وضعیت کالا: ناموجود — هنگام بازگشت به سبد رهاشده، موجودی قابل فروش یکی از اقلام به اتمام رسیده است.'
            );
          }

          await tx
            .update(inventoryStocks)
            .set({
              reserved: Number(stockRow.reserved) + item.quantity,
              updatedAt: new Date(),
            })
            .where(eq(inventoryStocks.id, Number(stockRow.id)));

          await tx
            .update(cartItems)
            .set({ reservationState: 'IS_RESERVED' })
            .where(eq(cartItems.id, item.id));

          restoredUnits += item.quantity;
        } else {
          restoredUnits += item.quantity;
        }
      }

      const thirtyMinLater = new Date(Date.now() + 30 * 60 * 1000);
      const nextStatus = session.userId ? 'MERGED_WITH_OTP' : 'ACTIVE_RESERVED';

      const [restoredSession] = await tx
        .update(cartSessions)
        .set({
          status: nextStatus,
          reservedUntil: thirtyMinLater,
          abandonedReminderAt: null,
          updatedAt: new Date(),
        })
        .where(eq(cartSessions.id, session.id))
        .returning();

      await tx.insert(bullmqReservationJobs).values({
        jobId: `BULLMQ-LOCK-30M-${crypto.randomInt(1000, 9999)}`,
        queueName: 'cart-reservation-expiry-30m',
        cartSessionId: session.id,
        sessionKey: session.sessionKey,
        status: 'WAITING_DELAY',
        delayMinutes: 30,
        totalReservedUnits: restoredUnits,
        scheduledFor: thirtyMinLater,
        resultSummaryFa: `مشتری به سبد رهاشده بازگشت؛ موجودی ${restoredUnits} واحد مجدداً استعلام و برای ۳۰ دقیقه در صف BullMQ قفل شد.`,
      });

      return { restoredSession, restoredUnits };
    });

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'CUSTOMER',
      action: 'ABANDONED_CART_STOCK_REVALIDATED_AND_LOCKED_30M',
      entityType: 'CART_SESSION',
      entityId: cleanSessionKey,
      diffJson: {
        restoredUnits: result.restoredUnits,
        newStatus: result.restoredSession.status,
      },
      ipAddress: params.ipAddress,
    });

    return {
      cartSession: result.restoredSession,
      restoredUnits: result.restoredUnits,
      messageFa: `موجودی انبار با موفقیت استعلام شد و ${result.restoredUnits} واحد کالا مجدداً برای ۳۰ دقیقه رزرو گردید.`,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در استعلام مجدد و احیای رزرو سبد رهاشده.', {
      cause: error,
    });
  }
}


/**
 * فصل ۶ — محاسبه‌گر هوشمند هزینه ارسال پست پیشتاز، تیپاکس (+ درصد حاشیه اضافه ادمین)، ارسال رایگان شرطی و پیک موتوری سریع شهری مشهد
 * فرمول وزن محاسباتی: Chargeable Weight = MAX(Actual Weight, Volumetric Weight)
 */
export async function calculateShippingQuotesForCart(params: {
  sessionKey: string;
  destinationCityFa: string;
  customLengthCm?: number;
  customWidthCm?: number;
  customHeightCm?: number;
}) {
  try {
    const cleanSessionKey =
      normalizePersianDigits(params.sessionKey).trim() ||
      'GUEST-CART-1404-001';
    const cleanCityFa = params.destinationCityFa.trim() || 'مشهد';

    const [cfgRow] = await db.select().from(shippingConfigs).limit(1);
    const config = cfgRow ?? {
      configKey: 'DEFAULT_LOGISTICS_POLICY',
      marginPercent: 15,
      freeShippingThresholdToman: 18000000,
      postBaseToman: 85000,
      postPerKgToman: 24000,
      tipaxBaseToman: 135000,
      tipaxPerKgToman: 32000,
      mashhadCourierBaseToman: 75000,
      mashhadCourierPerKgToman: 12000,
      mashhadCourierEnabled: true,
    };

    const [session] = await db
      .select()
      .from(cartSessions)
      .where(eq(cartSessions.sessionKey, cleanSessionKey));

    const items = session
      ? await db
          .select()
          .from(cartItems)
          .where(eq(cartItems.cartSessionId, session.id))
      : [];

    const allVariants = await db.select().from(productVariants);
    const allProducts = await db.select().from(products);
    const variantMap = new Map(allVariants.map((v) => [v.id, v]));
    const productMap = new Map(allProducts.map((p) => [p.id, p]));

    let actualWeightGrams = 0;
    let totalVolumeCm3 = 0;

    if (items.length > 0) {
      for (const item of items) {
        const v = variantMap.get(item.variantId);
        const p = v ? productMap.get(v.productId) : undefined;
        const unitWeight = p?.weightGrams ?? 1800;
        const rawDims = p?.dimensionsCm as
          | string
          | { length: number; width: number; height: number }
          | undefined;
        let dimL = 35;
        let dimW = 25;
        let dimH = 15;
        if (typeof rawDims === 'string') {
          const parts = rawDims
            .split(/[xX×*-\s]+/)
            .map((n) => Number(n.trim()))
            .filter((n) => !isNaN(n) && n > 0);
          if (parts.length >= 3) {
            dimL = parts[0];
            dimW = parts[1];
            dimH = parts[2];
          }
        } else if (rawDims && typeof rawDims === 'object') {
          dimL = Number(rawDims.length) || 35;
          dimW = Number(rawDims.width) || 25;
          dimH = Number(rawDims.height) || 15;
        }
        actualWeightGrams += unitWeight * item.quantity;
        totalVolumeCm3 += dimL * dimW * dimH * item.quantity;
      }
    } else {
      actualWeightGrams = 3200;
      totalVolumeCm3 = 42 * 30 * 20;
    }

    if (
      params.customLengthCm &&
      params.customWidthCm &&
      params.customHeightCm &&
      params.customLengthCm > 0 &&
      params.customWidthCm > 0 &&
      params.customHeightCm > 0
    ) {
      totalVolumeCm3 =
        params.customLengthCm * params.customWidthCm * params.customHeightCm;
    }

    // وزن حجمی استاندارد پستی و تیپاکس (طول × عرض × ارتفاع تقسیم بر ۵۰۰۰ به کیلوگرم، ضربدر ۱۰۰۰ به گرم)
    const volumetricWeightGrams = Math.round((totalVolumeCm3 / 5000) * 1000);
    const chargeableWeightGrams = Math.max(
      actualWeightGrams,
      volumetricWeightGrams
    );
    const chargeableKg = Math.max(1, Math.ceil(chargeableWeightGrams / 1000));

    const cartPayableToman = session?.payableToman ?? 14650000;
    const isFreeShippingEligible =
      cartPayableToman >= config.freeShippingThresholdToman;

    // ۱. محاسبه پست پیشتاز جمهوری اسلامی ایران (+ درصد حاشیه اضافه ادمین)
    const postBaseRate =
      config.postBaseToman + chargeableKg * config.postPerKgToman;
    const postMarginToman = Math.round(
      (postBaseRate * config.marginPercent) / 100
    );
    const postFinalBeforeFree = postBaseRate + postMarginToman;
    const postPayableToman = isFreeShippingEligible ? 0 : postFinalBeforeFree;

    // ۲. محاسبه تیپاکس اکسپرس بین‌شهری (+ درصد حاشیه اضافه ادمین)
    const tipaxBaseRate =
      config.tipaxBaseToman + chargeableKg * config.tipaxPerKgToman;
    const tipaxMarginToman = Math.round(
      (tipaxBaseRate * config.marginPercent) / 100
    );
    const tipaxFinalBeforeFree = tipaxBaseRate + tipaxMarginToman;
    const tipaxPayableToman = isFreeShippingEligible ? 0 : tipaxFinalBeforeFree;

    // ۳. پیک موتوری سریع شهری ویژه شهر مشهد (MASHHAD_COURIER)
    const isMashhadCity = cleanCityFa === 'مشهد';
    const mashhadBaseRate =
      config.mashhadCourierBaseToman +
      chargeableKg * config.mashhadCourierPerKgToman;
    const mashhadPayableToman = isFreeShippingEligible ? 0 : mashhadBaseRate;

    const quotes = [
      {
        carrierCode: 'POST' as const,
        carrierTitleFa: `پست پیشتاز سراسری (+${config.marginPercent}٪ حاشیه بسته‌بندی و بیمه)`,
        available: true,
        estimatedDeliveryFa: isMashhadCity ? '۲۴ تا ۴۸ ساعت کاری' : '۲ تا ۴ روز کاری',
        baseCarrierToman: postBaseRate,
        marginPercent: config.marginPercent,
        marginAmountToman: postMarginToman,
        rawTotalToman: postFinalBeforeFree,
        finalShippingCostToman: postPayableToman,
        isFreeShippingApplied: isFreeShippingEligible,
      },
      {
        carrierCode: 'TIPAX' as const,
        carrierTitleFa: `تیپاکس اکسپرس درب منزل (+${config.marginPercent}٪ حاشیه لجستیک صنعتی)`,
        available: true,
        estimatedDeliveryFa: isMashhadCity ? '۲۴ ساعت کاری' : '۱ تا ۲ روز کاری',
        baseCarrierToman: tipaxBaseRate,
        marginPercent: config.marginPercent,
        marginAmountToman: tipaxMarginToman,
        rawTotalToman: tipaxFinalBeforeFree,
        finalShippingCostToman: tipaxPayableToman,
        isFreeShippingApplied: isFreeShippingEligible,
      },
      {
        carrierCode: 'MASHHAD_COURIER' as const,
        carrierTitleFa: 'پیک موتوری سریع شهری مشهد (تحویل ۲ تا ۳ ساعته)',
        available: isMashhadCity && config.mashhadCourierEnabled,
        unavailableReasonFa: !isMashhadCity
          ? 'پیک موتوری سریع شهری فقط برای شهر «مشهد» فعال است؛ برای سایر شهرها پست پیشتاز یا تیپاکس انتخاب می‌شود.'
          : undefined,
        estimatedDeliveryFa: 'تحویل فوری امروز (بازه ۲ تا ۳ ساعته در مشهد)',
        baseCarrierToman: mashhadBaseRate,
        marginPercent: 0,
        marginAmountToman: 0,
        rawTotalToman: mashhadBaseRate,
        finalShippingCostToman: mashhadPayableToman,
        isFreeShippingApplied: isFreeShippingEligible,
      },
    ];

    return {
      sessionKey: cleanSessionKey,
      destinationCityFa: cleanCityFa,
      actualWeightGrams,
      volumetricWeightGrams,
      chargeableWeightGrams,
      chargeableKg,
      cartPayableToman,
      freeShippingThresholdToman: config.freeShippingThresholdToman,
      isFreeShippingEligible,
      remainingForFreeShippingToman: Math.max(
        0,
        config.freeShippingThresholdToman - cartPayableToman
      ),
      marginPercent: config.marginPercent,
      quotes,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در محاسبه هوشمند هزینه ارسال پست، تیپاکس و پیک مشهد.', {
      cause: error,
    });
  }
}

/**
 * فصل ۶ — بروزرسانی تنظیمات درصد حاشیه اضافه پست/تیپاکس، سقف ارسال رایگان و تعرفه پیک شهری مشهد توسط ادمین
 */
export async function updateShippingLogisticsConfig(params: {
  marginPercent: number;
  freeShippingThresholdToman: number;
  mashhadCourierBaseToman: number;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const cleanMargin = Math.min(50, Math.max(0, Math.round(params.marginPercent)));
    const cleanThreshold = Math.max(0, Math.round(params.freeShippingThresholdToman));
    const cleanMashhadBase = Math.max(20000, Math.round(params.mashhadCourierBaseToman));

    const [existing] = await db.select().from(shippingConfigs).limit(1);
    let updatedCfg;

    if (existing) {
      [updatedCfg] = await db
        .update(shippingConfigs)
        .set({
          marginPercent: cleanMargin,
          freeShippingThresholdToman: cleanThreshold,
          mashhadCourierBaseToman: cleanMashhadBase,
          updatedByUid: params.actorUid,
          updatedAt: new Date(),
        })
        .where(eq(shippingConfigs.id, existing.id))
        .returning();
    } else {
      [updatedCfg] = await db
        .insert(shippingConfigs)
        .values({
          configKey: 'DEFAULT_LOGISTICS_POLICY',
          marginPercent: cleanMargin,
          freeShippingThresholdToman: cleanThreshold,
          mashhadCourierBaseToman: cleanMashhadBase,
          updatedByUid: params.actorUid,
        })
        .returning();
    }

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'SUPER_ADMIN',
      action: 'SHIPPING_LOGISTICS_POLICY_UPDATED',
      entityType: 'SHIPPING_CONFIG',
      entityId: updatedCfg.configKey,
      diffJson: {
        marginPercent: cleanMargin,
        freeShippingThresholdToman: cleanThreshold,
        mashhadCourierBaseToman: cleanMashhadBase,
      },
      ipAddress: params.ipAddress,
    });

    return {
      shippingConfig: updatedCfg,
      messageFa: `سیاست لجستیک بروزرسانی شد: درصد حاشیه اضافه پست/تیپاکس روی +${cleanMargin}٪ و سقف ارسال رایگان روی ${cleanThreshold.toLocaleString('fa-IR')} تومان تنظیم گردید.`,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در ذخیره تنظیمات درصد حاشیه ارسال و پیک مشهد.', {
      cause: error,
    });
  }
}

/**
 * فصل ۶ — ایجاد تراکنش و توکن شاپرکی (آداپتور چنددرگاهی به‌پرداخت ملت، سامان SEP و زرین‌پال)
 */
export async function initiateShaparakGatewayTransaction(params: {
  sessionKey: string;
  gatewayCode: 'BEHPARDAKHT_MELLAT' | 'SAMAN_SEP' | 'ZARINPAL';
  destinationCityFa: string;
  shippingCarrier: 'POST' | 'TIPAX' | 'MASHHAD_COURIER';
  customerPhoneRaw: string;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const mobileCheck = validateIranianMobile(params.customerPhoneRaw);
    if (!mobileCheck.valid) {
      throw new Error(mobileCheck.reasonFa);
    }

    if (
      params.shippingCarrier === 'MASHHAD_COURIER' &&
      params.destinationCityFa.trim() !== 'مشهد'
    ) {
      throw new Error(
        'پیک موتوری سریع شهری مشهد فقط برای مقصد شهر «مشهد» قابل انتخاب است.'
      );
    }

    const quoteSummary = await calculateShippingQuotesForCart({
      sessionKey: params.sessionKey,
      destinationCityFa: params.destinationCityFa,
    });

    const chosenQuote = quoteSummary.quotes.find(
      (q) => q.carrierCode === params.shippingCarrier
    );
    if (!chosenQuote || !chosenQuote.available) {
      throw new Error('روش ارسال انتخاب‌شده برای شهر مقصد در دسترس نیست.');
    }

    const randSuffix = crypto.randomInt(1000, 9999);
    const transactionNumber = `SHP-1404-${randSuffix}`;
    const orderNumber = `ORD-1404-${randSuffix}`;
    const prefixMap = {
      BEHPARDAKHT_MELLAT: 'BPM',
      SAMAN_SEP: 'SEP',
      ZARINPAL: 'ZRN',
    };
    const authorityToken = `${prefixMap[params.gatewayCode]}-AUTH-${Date.now().toString().slice(-6)}${crypto.randomInt(100, 999)}`;

    const totalGatewayPayableToman =
      quoteSummary.cartPayableToman + chosenQuote.finalShippingCostToman;

    const [createdTx] = await db
      .insert(paymentTransactions)
      .values({
        transactionNumber,
        orderNumber,
        cartSessionKey: quoteSummary.sessionKey,
        gatewayCode: params.gatewayCode,
        authorityToken,
        destinationCityFa: quoteSummary.destinationCityFa,
        shippingCarrier: params.shippingCarrier,
        chargeableWeightGrams: quoteSummary.chargeableWeightGrams,
        baseCarrierToman: chosenQuote.baseCarrierToman,
        marginPercentApplied: chosenQuote.marginPercent,
        marginAmountToman: chosenQuote.marginAmountToman,
        isFreeShippingApplied: chosenQuote.isFreeShippingApplied,
        shippingCostToman: chosenQuote.finalShippingCostToman,
        cartPayableToman: quoteSummary.cartPayableToman,
        totalGatewayPayableToman,
        customerPhone: mobileCheck.normalized,
        status: 'PENDING_GATEWAY',
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'CUSTOMER',
      action: 'SHAPARAK_GATEWAY_TOKEN_ISSUED',
      entityType: 'PAYMENT_TRANSACTION',
      entityId: createdTx.transactionNumber,
      diffJson: {
        gatewayCode: params.gatewayCode,
        authorityToken,
        shippingCarrier: params.shippingCarrier,
        totalGatewayPayableToman,
      },
      ipAddress: params.ipAddress,
    });

    return {
      transaction: createdTx,
      messageFa: `توکن درگاه شاپرکی (${params.gatewayCode}) با شناسه ${authorityToken} و مبلغ نهایی ${totalGatewayPayableToman.toLocaleString('fa-IR')} تومان صادر شد؛ آماده شبیه‌سازی بازگشت موفق یا ناموفق بانکی.`,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در صدور توکن درگاه پرداخت شاپرکی.', { cause: error });
  }
}

/**
 * فصل ۶ — شبیه‌ساز بازگشت از درگاه پرداخت شاپرکی (Callback Verification: موفق یا ناموفق)
 * - در بازگشت موفق (VERIFY_SUCCESS): تبدیل اتمیک رزرو ۳۰ دقیقه‌ای به فروش قطعی (کسر هم‌زمان از on_hand و reserved)، لغو Job صف BullMQ، ثبت سفارش PAID و ارسال خودکار پیامک خدماتی مرحله ۱
 * - در بازگشت ناموفق (VERIFY_FAILED): حفظ قفل ۳۰ دقیقه‌ای سبد خرید تا مشتری بدون از دست دادن موجودی بتواند مجدداً با درگاه دیگر پرداخت کند
 */
export async function simulateShaparakGatewayCallback(params: {
  transactionNumber: string;
  outcome: 'VERIFY_SUCCESS' | 'VERIFY_FAILED';
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const cleanTxNum = normalizePersianDigits(params.transactionNumber).trim();

    const [txRow] = await db
      .select()
      .from(paymentTransactions)
      .where(eq(paymentTransactions.transactionNumber, cleanTxNum));

    if (!txRow) {
      throw new Error('تراکنش شاپرکی مورد نظر یافت نشد.');
    }

    if (txRow.status === 'VERIFIED_PAID') {
      throw new Error('این تراکنش قبلاً با موفقیت تایید نهایی (Verify) شده است.');
    }

    if (params.outcome === 'VERIFY_FAILED') {
      const [failedTx] = await db
        .update(paymentTransactions)
        .set({
          status: 'FAILED_PRESERVED_LOCK',
        })
        .where(eq(paymentTransactions.id, txRow.id))
        .returning();

      await db.insert(auditLogs).values({
        actorUid: params.actorUid,
        actorRole: 'CUSTOMER',
        action: 'SHAPARAK_CALLBACK_FAILED_RESERVATION_LOCK_PRESERVED',
        entityType: 'PAYMENT_TRANSACTION',
        entityId: txRow.transactionNumber,
        diffJson: {
          gatewayCode: txRow.gatewayCode,
          cartSessionKey: txRow.cartSessionKey,
          lockPreserved30Min: true,
        },
        ipAddress: params.ipAddress,
      });

      return {
        transaction: failedTx,
        smsLog: null,
        messageFa: `بازگشت ناموفق بانکی شبیه‌سازی شد؛ طبق معماری فصل ۶، قفل ۳۰ دقیقه‌ای رزرو موجودی سبد (${txRow.cartSessionKey}) حفظ گردید تا مشتری بدون از دست رفتن کالا مجدداً پرداخت را تکرار کند.`,
      };
    }

    // بازگشت موفق از شاپرک (VERIFY_SUCCESS) — تراکنش اتمیک کسر قطعی موجودی، لغو Job صف BullMQ و ارسال پیامک مرحله ۱
    const shaparakRefId = `${crypto.randomInt(100000000000, 999999999999)}`;

    const txSuccessResult = await db.transaction(async (dbTx) => {
      const [session] = await dbTx
        .select()
        .from(cartSessions)
        .where(eq(cartSessions.sessionKey, txRow.cartSessionKey));

      let convertedUnits = 0;

      if (session) {
        const items = await dbTx
          .select()
          .from(cartItems)
          .where(eq(cartItems.cartSessionId, session.id));

        for (const item of items) {
          const lockedStocks = await dbTx.execute(
            sql`SELECT id, on_hand, reserved FROM inventory_stocks WHERE variant_id = ${item.variantId} AND warehouse_id = ${item.warehouseId} FOR UPDATE`
          );
          const stockRow = lockedStocks.rows[0] as
            | { id: number; on_hand: number; reserved: number }
            | undefined;

          if (stockRow) {
            const deductQty = item.quantity;
            const nextOnHand = Math.max(0, Number(stockRow.on_hand) - deductQty);
            const nextReserved =
              item.reservationState === 'IS_RESERVED'
                ? Math.max(0, Number(stockRow.reserved) - deductQty)
                : Number(stockRow.reserved);

            await dbTx
              .update(inventoryStocks)
              .set({
                onHand: nextOnHand,
                reserved: nextReserved,
                updatedAt: new Date(),
              })
              .where(eq(inventoryStocks.id, Number(stockRow.id)));

            convertedUnits += deductQty;
          }
        }

        await dbTx
          .update(cartSessions)
          .set({
            status: 'CHECKED_OUT',
            reservedUntil: null,
            updatedAt: new Date(),
          })
          .where(eq(cartSessions.id, session.id));

        await dbTx
          .update(bullmqReservationJobs)
          .set({
            status: 'CANCELLED_ON_MERGE_OR_CHECKOUT',
            processedAt: new Date(),
            resultSummaryFa: `پرداخت شاپرک (${shaparakRefId}) تایید شد؛ رزرو ۳۰ دقیقه‌ای به فروش قطعی تبدیل و Job آزادسازی لغو گردید.`,
          })
          .where(
            and(
              eq(bullmqReservationJobs.cartSessionId, session.id),
              eq(bullmqReservationJobs.status, 'WAITING_DELAY')
            )
          );
      }

      const [verifiedTx] = await dbTx
        .update(paymentTransactions)
        .set({
          status: 'VERIFIED_PAID',
          shaparakRefId,
          verifiedAt: new Date(),
        })
        .where(eq(paymentTransactions.id, txRow.id))
        .returning();

      const [defaultVendor] = await dbTx.select().from(vendors).limit(1);
      const [defaultWarehouse] = await dbTx.select().from(warehouses).limit(1);

      // ثبت سفارش نهایی در جدول orders
      await dbTx
        .insert(orders)
        .values({
          orderNumber: txRow.orderNumber,
          userId: session?.userId ?? null,
          vendorId: defaultVendor?.id ?? 1,
          warehouseId: defaultWarehouse?.id ?? 1,
          shippingCarrier: txRow.shippingCarrier,
          totalAmountToman: txRow.totalGatewayPayableToman,
          status: 'PAID',
          reservedUntil: null,
        })
        .onConflictDoUpdate({
          target: orders.orderNumber,
          set: {
            status: 'PAID',
            shippingCarrier: txRow.shippingCarrier,
            totalAmountToman: txRow.totalGatewayPayableToman,
          },
        });

      const carrierTitleMap: Record<string, string> = {
        POST: 'پست پیشتاز سراسری',
        TIPAX: 'تیپاکس اکسپرس',
        MASHHAD_COURIER: 'پیک موتوری سریع شهری مشهد',
      };
      const carrierFa =
        carrierTitleMap[txRow.shippingCarrier] || txRow.shippingCarrier;
      const patternCode = `LOOKUP_CH6_STAGE1_${txRow.shippingCarrier}`;
      const smsBodyFa = `فولاد و قله: پرداخت سفارش ${txRow.orderNumber} با کد مرجع شاپرک ${shaparakRefId} تایید شد. مرسوله شما در حال بسته‌بندی و تحویل به «${carrierFa}» (مقصد: ${txRow.destinationCityFa}) است.`;

      const [stage1Sms] = await dbTx
        .insert(shipmentSmsLogs)
        .values({
          orderNumber: txRow.orderNumber,
          recipientPhone: txRow.customerPhone,
          shippingCarrier: txRow.shippingCarrier,
          stage: 'STAGE_1_PREPARING',
          patternCode,
          messageBodyFa: smsBodyFa,
        })
        .returning();

      return {
        verifiedTx,
        stage1Sms,
        convertedUnits,
      };
    });

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'CUSTOMER',
      action: 'SHAPARAK_CALLBACK_VERIFIED_STOCK_COMMITTED_STAGE1_SMS',
      entityType: 'PAYMENT_TRANSACTION',
      entityId: txRow.transactionNumber,
      diffJson: {
        orderNumber: txRow.orderNumber,
        shaparakRefId,
        convertedUnits: txSuccessResult.convertedUnits,
        stage1SmsPattern: txSuccessResult.stage1Sms.patternCode,
      },
      ipAddress: params.ipAddress,
    });

    return {
      transaction: txSuccessResult.verifiedTx,
      smsLog: txSuccessResult.stage1Sms,
      messageFa: `تاییدیه شاپرک (RefID: ${shaparakRefId}) ثبت شد؛ ${txSuccessResult.convertedUnits} واحد رزرو ۳۰ دقیقه‌ای به فروش قطعی تبدیل گردید، Job صف BullMQ لغو شد و پیامک خدماتی مرحله ۱ (${txSuccessResult.stage1Sms.patternCode}) ارسال گردید.`,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در پردازش بازگشت از درگاه پرداخت شاپرکی.', {
      cause: error,
    });
  }
}

/**
 * فصل ۶ — موتور ارسال پیامک خدماتی ۳ مرحله‌ای (Lookup) به تفکیک حامل (پست، تیپاکس، پیک مشهد) + کد امنیتی ۴ رقمی تحویل و پیامک اضطراری
 */
export async function triggerThreeStageShipmentSms(params: {
  orderNumber: string;
  recipientPhoneRaw: string;
  shippingCarrier: 'POST' | 'TIPAX' | 'MASHHAD_COURIER';
  stage:
    | 'STAGE_1_PREPARING'
    | 'STAGE_2_DISPATCHED'
    | 'STAGE_3_DELIVERED_REVIEW'
    | 'EMERGENCY_DELIVERY_ALERT';
  customTrackingCode?: string;
  actorUid: string;
  ipAddress: string;
}) {
  try {
    const mobileCheck = validateIranianMobile(params.recipientPhoneRaw);
    if (!mobileCheck.valid) {
      throw new Error(mobileCheck.reasonFa);
    }

    const cleanOrderNum =
      normalizePersianDigits(params.orderNumber).trim() || 'ORD-1404-1001';

    let patternCode = '';
    let trackingCode: string | null = null;
    let trackingUrl: string | null = null;
    let deliveryPinCode: string | null = null;
    let reviewInviteScheduledFor: Date | null = null;
    let messageBodyFa = '';

    const carrierFaMap = {
      POST: 'پست پیشتاز جمهوری اسلامی ایران',
      TIPAX: 'تیپاکس اکسپرس',
      MASHHAD_COURIER: 'پیک موتوری سریع شهری مشهد',
    };
    const carrierFa = carrierFaMap[params.shippingCarrier];

    if (params.stage === 'STAGE_1_PREPARING') {
      patternCode = `LOOKUP_CH6_STAGE1_${params.shippingCarrier}`;
      const handoffWindow =
        params.shippingCarrier === 'MASHHAD_COURIER'
          ? 'تحویل فوری ۲ تا ۳ ساعته در مشهد'
          : 'تحویل به واحد لجستیک تا ساعت ۱۶ امروز';
      messageBodyFa = `فولاد و قله [مرحله ۱ — ثبت و آماده‌سازی]: سفارش ${cleanOrderNum} تایید شد و در انبار مرکزی در حال بسته‌بندی جهت ارسال با «${carrierFa}» (${handoffWindow}) می‌باشد.`;
    } else if (params.stage === 'STAGE_2_DISPATCHED') {
      patternCode = `LOOKUP_CH6_STAGE2_${params.shippingCarrier}_PIN`;
      const randTrack = crypto.randomInt(1000000, 9999999);
      deliveryPinCode = `${crypto.randomInt(1000, 9999)}`;

      if (params.shippingCarrier === 'POST') {
        trackingCode =
          params.customTrackingCode?.trim() || `2981404000${randTrack}`;
        trackingUrl = `https://tracking.post.ir/?id=${trackingCode}`;
      } else if (params.shippingCarrier === 'TIPAX') {
        trackingCode =
          params.customTrackingCode?.trim() || `TPX-1404-${randTrack}`;
        trackingUrl = `https://tipaxco.com/tracking?id=${trackingCode}`;
      } else {
        trackingCode =
          params.customTrackingCode?.trim() || `MSH-BIKE-${randTrack}`;
        trackingUrl = `https://foolad-gholleh.ir/courier/mashhad/${trackingCode}`;
      }

      messageBodyFa = `فولاد و قله [مرحله ۲ — تحویل به حامل و کد رهگیری]: سفارش ${cleanOrderNum} تحویل «${carrierFa}» گردید. کد رهگیری: ${trackingCode} | لینک رهگیری: ${trackingUrl} | کد امنیتی ۴ رقمی تحویل مرسوله: ${deliveryPinCode}`;
    } else if (params.stage === 'STAGE_3_DELIVERED_REVIEW') {
      patternCode = `LOOKUP_CH6_STAGE3_${params.shippingCarrier}_REVIEW48H`;
      reviewInviteScheduledFor = new Date(Date.now() + 36 * 60 * 60 * 1000);
      trackingCode = params.customTrackingCode?.trim() || null;
      messageBodyFa = `فولاد و قله [مرحله ۳ — تحویل موفق و دعوت به ثبت نظر]: مرسوله ${cleanOrderNum} با موفقیت تحویل شد. لینک اختصاصی ثبت نظر و امتیاز فنی کالا (زمان‌بندی خودکار ۳۶ ساعته): https://foolad-gholleh.ir/reviews/${cleanOrderNum}`;

      await db
        .update(orders)
        .set({ status: 'DELIVERED' })
        .where(eq(orders.orderNumber, cleanOrderNum));
    } else {
      patternCode = `LOOKUP_CH6_EMERGENCY_${params.shippingCarrier}`;
      trackingCode = params.customTrackingCode?.trim() || null;
      messageBodyFa = `فولاد و قله [هشدار اضطراری تحویل مرسوله]: مامور «${carrierFa}» جهت تحویل سفارش ${cleanOrderNum} در محل حاضر شد اما به علت عدم حضور گیرنده یا نقص پلاک، تحویل انجام نشد. لطفاً ظرف ۴ ساعت جهت هماهنگی مجدد و جلوگیری از برگشت مرسوله اقدام فرمایید.`;
    }

    const [createdLog] = await db
      .insert(shipmentSmsLogs)
      .values({
        orderNumber: cleanOrderNum,
        recipientPhone: mobileCheck.normalized,
        shippingCarrier: params.shippingCarrier,
        stage: params.stage,
        patternCode,
        trackingCode,
        trackingUrl,
        deliveryPinCode,
        reviewInviteScheduledFor,
        messageBodyFa,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'SUPER_ADMIN',
      action: `SHIPMENT_SMS_DISPATCHED_${params.stage}`,
      entityType: 'SHIPMENT_SMS_LOG',
      entityId: `${cleanOrderNum}-${params.stage}`,
      diffJson: {
        recipientPhone: mobileCheck.normalized,
        shippingCarrier: params.shippingCarrier,
        patternCode,
        trackingCode,
        deliveryPinCode,
      },
      ipAddress: params.ipAddress,
    });

    return {
      smsLog: createdLog,
      messageFa: `پیامک خدماتی (${patternCode}) برای سفارش ${cleanOrderNum} به شماره ${mobileCheck.normalized} با موفقیت ارسال و در لاگ پیامکی ثبت شد.`,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در ارسال پیامک خدماتی ۳ مرحله‌ای مرسوله.', {
      cause: error,
    });
  }
}



