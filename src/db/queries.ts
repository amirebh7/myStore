import crypto from 'crypto';
import { and, desc, eq, gt } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  authSessions,
  categories,
  inventoryAdjustments,
  inventoryStocks,
  mediaAssets,
  orders,
  otpRequests,
  priceInquiries,
  products,
  productVariants,
  serialNumbers,
  users,
  vendors,
  warehouses,
  warehouseTransfers,
} from './schema.ts';
import {
  normalizePersianDigits,
  validateIranianMobile,
} from '../../lib/validators/iranian-zod.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import {
  generateS3PresignedPutUrl,
  hashOtpCode,
  storeFileOnRunflareLiaraVolume,
} from '../../lib/security/rbac-and-storage.ts';

/**
 * ثبت یا به‌روزرسانی امن کاربر با Upsert (مطابق الزام هم‌زمانی Cloud SQL)
 */
export async function getOrCreateUser(uid: string, email: string) {
  try {
    const allWarehouses = await db.select().from(warehouses);
    const allWhIds = allWarehouses.map((w) => w.id);

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        fullNameFa: email.split('@')[0],
        roles: ['SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'PRICING_MANAGER'],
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
      .returning();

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

    // ۹. ثبت در جدول Audit Log
    await db.insert(auditLogs).values({
      actorUid,
      actorRole: 'SUPER_ADMIN',
      action: 'CHAPTER_1_TO_4_MULTI_WAREHOUSE_SERIAL_SEED',
      entityType: 'SYSTEM_SCHEMA',
      entityId: 'CH-04',
      diffJson: {
        vendorCode: mainVendor.code,
        productsCount: sampleProducts.length,
        multiWarehouseSerialReady: true,
      },
      ipAddress: '127.0.0.1',
    });

    return { ok: true };
  } catch (error) {
    console.error('Database seed failed:', error);
    throw new Error('خطا در مقداردهی اولیه داده‌های پایه فصل ۱ تا ۴.', {
      cause: error,
    });
  }
}

/**
 * خواندن وضعیت کامل جداول فصل ۱ تا ۴ برای نمایش زنده در داشبورد و ویترین
 */
export async function getChapterOneFoundationSnapshot() {
  try {
    const allVendors = await db.select().from(vendors);
    const allVariants = await db.select().from(productVariants);
    const allSerials = await db.select().from(serialNumbers);
    if (
      allVendors.length === 0 ||
      allVariants.length < 8 ||
      allSerials.length === 0
    ) {
      await seedChapterOneFoundation('AUTO_BOOTSTRAP_CH4');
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
    ] = await Promise.all([
      db.select().from(vendors),
      db.select().from(warehouses),
      db.select().from(categories),
      db.select().from(products).orderBy(products.id),
      db.select().from(productVariants).orderBy(productVariants.id),
      db.select().from(inventoryStocks).orderBy(inventoryStocks.id),
      db.select().from(orders).orderBy(desc(orders.createdAt)).limit(10),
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
      users: userRows,
      otpRequests: otpRows,
      authSessions: sessionRows,
      mediaAssets: mediaRows,
      priceInquiries: inquiryRows,
      serialNumbers: serialRows,
      warehouseTransfers: transferRows,
      inventoryAdjustments: adjustmentRows,
    };
  } catch (error) {
    console.error('Failed to fetch Chapter 1-4 snapshot:', error);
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

    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const recentRequests = await db
      .select()
      .from(otpRequests)
      .where(
        and(
          eq(otpRequests.phone, phone),
          gt(otpRequests.createdAt, tenMinutesAgo)
        )
      );

    if (params.simulateFloodAttack || recentRequests.length >= 3) {
      await db.insert(otpRequests).values({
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

      await db.insert(auditLogs).values({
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

    const randomCode = String(crypto.randomInt(10000, 99999));
    const codeHash = hashOtpCode(randomCode, phone);
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000);

    const [createdOtp] = await db
      .insert(otpRequests)
      .values({
        phone,
        codeHash,
        sandboxCodePreview: randomCode,
        smsProvider: params.smsProvider,
        patternName: 'verify-otp-lookup',
        ipAddress: params.ipAddress,
        verifyAttempts: 0,
        status: 'PENDING',
        expiresAt,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: phone,
      actorRole: 'GUEST_OTP',
      action: 'OTP_LOOKUP_DISPATCHED',
      entityType: 'OTP_REQUEST',
      entityId: String(createdOtp.id),
      diffJson: {
        provider: params.smsProvider,
        pattern: 'verify-otp-lookup',
        operator: phoneReport.operatorFa,
        expiresInSeconds: 120,
      },
      ipAddress: params.ipAddress,
    });

    return {
      otpRequest: createdOtp,
      normalizedPhone: phone,
      operatorFa: phoneReport.operatorFa,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('سد ضدتقلب') ||
        error.message.includes('شماره موبایل'))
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

    const latestPendingList = await db
      .select()
      .from(otpRequests)
      .where(
        and(eq(otpRequests.phone, phone), eq(otpRequests.status, 'PENDING'))
      )
      .orderBy(desc(otpRequests.createdAt))
      .limit(1);

    const latestOtp = latestPendingList[0];
    if (!latestOtp) {
      throw new Error(
        'کد فعالی برای این شماره موبایل یافت نشد. لطفاً ابتدا درخواست ارسال کد بدهید.'
      );
    }

    if (new Date() > new Date(latestOtp.expiresAt)) {
      await db
        .update(otpRequests)
        .set({ status: 'EXPIRED' })
        .where(eq(otpRequests.id, latestOtp.id));
      throw new Error('مهلت ۲ دقیقه‌ای کد تایید به پایان رسیده است.');
    }

    if (latestOtp.verifyAttempts >= 5) {
      await db
        .update(otpRequests)
        .set({ status: 'BLOCKED' })
        .where(eq(otpRequests.id, latestOtp.id));
      throw new Error(
        'به دلیل ۵ بار ورود کد اشتباه، این کد مسدود شد. لطفاً کد جدیدی دریافت کنید.'
      );
    }

    const expectedHash = hashOtpCode(params.rawCode.trim(), phone);
    if (expectedHash !== latestOtp.codeHash) {
      const nextAttempts = latestOtp.verifyAttempts + 1;
      await db
        .update(otpRequests)
        .set({
          verifyAttempts: nextAttempts,
          status: nextAttempts >= 5 ? 'BLOCKED' : 'PENDING',
        })
        .where(eq(otpRequests.id, latestOtp.id));

      await db.insert(auditLogs).values({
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

      throw new Error(
        `کد واردشده نادرست است (تلاش ${nextAttempts} از ۵). لطفاً کد ۵ رقمی نمایش‌داده‌شده در صندوق پیامک را وارد کنید.`
      );
    }

    await db
      .update(otpRequests)
      .set({ status: 'VERIFIED' })
      .where(eq(otpRequests.id, latestOtp.id));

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

    if (!existing || existing.isRevoked) {
      throw new Error('نشست کاربری معتبر نیست یا قبلاً باطل شده است.');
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
    if (error instanceof Error) throw error;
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
          `فایل ذخیره شده روی والیوم رانفلر/لیارا: ${params.titleFa}`,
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
    return {
      actorUid: fallbackActorUid,
      actorRole: 'WAREHOUSE_MANAGER',
    };
  }

  const [staff] = await db
    .select()
    .from(users)
    .where(eq(users.id, staffUserId));

  if (!staff) {
    return {
      actorUid: fallbackActorUid,
      actorRole: 'WAREHOUSE_MANAGER',
    };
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
    const [transfer] = await db
      .select()
      .from(warehouseTransfers)
      .where(eq(warehouseTransfers.id, params.transferId));

    if (!transfer) {
      throw new Error('سند حواله انتقال بین‌انباری یافت نشد.');
    }

    if (transfer.status !== 'IN_TRANSIT') {
      throw new Error('این حواله قبلاً دریافت و تکمیل شده است.');
    }

    const rbacActor = await enforceWarehouseRbacGuard(
      params.staffUserId,
      transfer.targetWarehouseId,
      params.actorUid
    );

    const [variant] = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, transfer.variantId));

    const existingTargetStock = await db
      .select()
      .from(inventoryStocks)
      .where(
        and(
          eq(inventoryStocks.variantId, transfer.variantId),
          eq(inventoryStocks.warehouseId, transfer.targetWarehouseId)
        )
      )
      .limit(1);

    if (existingTargetStock[0]) {
      await db
        .update(inventoryStocks)
        .set({
          onHand: existingTargetStock[0].onHand + transfer.quantity,
          updatedAt: new Date(),
        })
        .where(eq(inventoryStocks.id, existingTargetStock[0].id));
    } else {
      await db.insert(inventoryStocks).values({
        variantId: transfer.variantId,
        warehouseId: transfer.targetWarehouseId,
        vendorId: variant?.vendorId || 1,
        onHand: transfer.quantity,
        reserved: 0,
        reorderPoint: 4,
      });
    }

    if (transfer.serialCode) {
      await db
        .update(serialNumbers)
        .set({
          warehouseId: transfer.targetWarehouseId,
          status: 'IN_STOCK',
        })
        .where(eq(serialNumbers.serialCode, transfer.serialCode));
    }

    const [completedTransfer] = await db
      .update(warehouseTransfers)
      .set({
        status: 'COMPLETED',
        receivedByUid: rbacActor.actorUid,
        completedAt: new Date(),
      })
      .where(eq(warehouseTransfers.id, transfer.id))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: rbacActor.actorUid,
      actorRole: rbacActor.actorRole,
      action: 'WAREHOUSE_TRANSFER_RECEIVED',
      entityType: 'WAREHOUSE_TRANSFER',
      entityId: completedTransfer.transferNumber,
      diffJson: {
        targetWarehouseId: transfer.targetWarehouseId,
        quantityAdded: transfer.quantity,
        serialCode: transfer.serialCode,
        status: 'COMPLETED',
      },
      ipAddress: params.ipAddress,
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
    const [stock] = await db
      .select()
      .from(inventoryStocks)
      .where(eq(inventoryStocks.id, params.stockId));

    if (!stock) {
      throw new Error('ردیف موجودی انبار یافت نشد.');
    }

    const rbacActor = await enforceWarehouseRbacGuard(
      params.staffUserId,
      stock.warehouseId,
      params.actorUid
    );

    const amount = Math.max(1, Number(params.quantityOrThreshold) || 1);
    let nextOnHand = stock.onHand;
    let nextReorderPoint = stock.reorderPoint;
    let quantityDelta = 0;

    if (params.adjustmentType === 'SURPLUS') {
      quantityDelta = amount;
      nextOnHand = stock.onHand + amount;
    } else if (params.adjustmentType === 'DEFICIT') {
      if (stock.onHand - amount < stock.reserved) {
        throw new Error(
          `ثبت کسری ${amount} واحدی مجاز نیست؛ موجودی فیزیکی نمی‌تواند کمتر از تعداد رزروشده فعلی (${stock.reserved} واحد) شود.`
        );
      }
      quantityDelta = -amount;
      nextOnHand = stock.onHand - amount;
    } else {
      nextReorderPoint = amount;
      quantityDelta = 0;
    }

    await db
      .update(inventoryStocks)
      .set({
        onHand: nextOnHand,
        reorderPoint: nextReorderPoint,
        updatedAt: new Date(),
      })
      .where(eq(inventoryStocks.id, stock.id));

    const adjustmentNumber = `ADJ-1404-${crypto.randomInt(302, 999)}`;
    const [createdAdjustment] = await db
      .insert(inventoryAdjustments)
      .values({
        adjustmentNumber,
        variantId: stock.variantId,
        warehouseId: stock.warehouseId,
        adjustmentType: params.adjustmentType,
        quantityDelta,
        previousOnHand: stock.onHand,
        newOnHand: nextOnHand,
        reasonFa:
          params.reasonFa.trim() || 'سند شمارش دوره‌ای انبارگردانی و تعدیل موجودی',
        actorUid: rbacActor.actorUid,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: rbacActor.actorUid,
      actorRole: rbacActor.actorRole,
      action: `WAREHOUSE_STOCKTAKING_${params.adjustmentType}`,
      entityType: 'INVENTORY_ADJUSTMENT',
      entityId: createdAdjustment.adjustmentNumber,
      diffJson: {
        stockId: stock.id,
        warehouseId: stock.warehouseId,
        previousOnHand: stock.onHand,
        newOnHand: nextOnHand,
        reorderPoint: nextReorderPoint,
      },
      ipAddress: params.ipAddress,
    });

    return createdAdjustment;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('خطا در ثبت سند انبارگردانی.', { cause: error });
  }
}

