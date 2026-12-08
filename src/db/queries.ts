import crypto from 'crypto';
import { and, desc, eq, gt } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  authSessions,
  categories,
  inventoryStocks,
  mediaAssets,
  orders,
  otpRequests,
  products,
  productVariants,
  users,
  vendors,
  warehouses,
} from './schema.ts';
import { validateIranianMobile } from '../../lib/validators/iranian-zod.ts';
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
 * تزریق داده‌های پایه فصل ۱ و ۲ (فروشنده پیش‌فرض، انبارها، کالاها، کارمندان چندنقشی RBAC و فایل‌های نمونه)
 */
export async function seedChapterOneFoundation(actorUid = 'SYSTEM_BOOTSTRAP') {
  try {
    // ۱. فروشنده پیش‌فرض (فروشگاه اصلی) برای پشتیبانی آینده از مارکت‌پلیس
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

    // ۲. انبارهای مرکزی (چندانباری در یک شهر با ادغام یکپارچه در کانال‌های فروش)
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

    // ۴. محصولات پایه با کلید vendor_id و وابستگی ارزی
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
        specsJson: {
          'ولتاژ باتری': '۲۰ ولت لیتیوم-یون (۴ آمپرساعت)',
          'حداکثر گشتاور': '۸۵ نیوتن‌متر واقعی',
          'نوع موتور': 'براش‌لس (بدون زغال صنعتی)',
          'نرخ ضربه': '۳۲,۰۰۰ ضربه در دقیقه',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: false,
        variant: {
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
        specsJson: {
          'ظرفیت': '۳ نفره اکسپدیشن ارتفاعات',
          'مقاومت آب پوش رویه': '۵۰۰۰ میلی‌متر (PU Coating)',
          'جنس تیرک‌ها': 'آلومینیوم ۷۰۰۱ هوافضا (۹.۵ میلی‌متر)',
          'تحمل باد': 'تا ۹۵ کیلومتر بر ساعت',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: true,
        variant: {
          sku: 'CP-TNT-ALP-4S-NVY-3P',
          colorFa: 'سرمه‌ای تیره / نوار قرمز',
          sizeOrModelFa: '۳ نفره دوپوش طوفان‌گیر',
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
        specsJson: {
          'برد کاری': '۴۵ متر (با گیرنده تا ۱۲۰ متر)',
          'دقت تراز': '±۰.۲ میلی‌متر در هر متر',
          'استاندارد حفاظتی': 'IP67 ضد غبار و رطوبت کارگاهی',
          'منبع تغذیه': 'باتری لیتیوم قابل شارژ Type-C',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: false,
        variant: {
          sku: 'TL-LSR-360-GRN-SLV-STD',
          colorFa: 'نقره‌ای / محافظ مشکی',
          sizeOrModelFa: 'پک کامل با پایه مگنتی و عینک',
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
        specsJson: {
          'جنس سرشعله': 'تیتانیوم خالص گرید ۵ (وزن ۶۸ گرم)',
          'جنس ظروف': 'آلومینیوم هارد آنادایز ۱.۲ لیتری',
          'توان حرارتی': '۳۲۰۰ وات (جوش آوردن ۱ لیتر در ۳ دقیقه)',
          'نوع سوخت': 'کپسول استاندارد ایزوبوتان/پروپان پیچی',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: true,
        variant: {
          sku: 'CP-STV-TIT-UL-GRY-1L',
          colorFa: 'خاکستری تیتانیوم مات',
          sizeOrModelFa: 'ست ۱.۲ لیتری + شلنگ بافت استیل',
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
          },
        })
        .returning();

      const [variant] = await db
        .insert(productVariants)
        .values({
          productId: prod.id,
          vendorId: item.vendorId,
          sku: item.variant.sku,
          colorFa: item.variant.colorFa,
          sizeOrModelFa: item.variant.sizeOrModelFa,
          warrantyFa: item.variant.warrantyFa,
          priceToman: item.variant.priceToman,
          b2bPriceToman: item.variant.b2bPriceToman,
          weightedAvgCostToman: item.variant.weightedAvgCostToman,
          replacementCostToman: item.variant.replacementCostToman,
        })
        .onConflictDoUpdate({
          target: productVariants.sku,
          set: {
            priceToman: item.variant.priceToman,
            b2bPriceToman: item.variant.b2bPriceToman,
            replacementCostToman: item.variant.replacementCostToman,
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
          warehouseId: item.variant.warehouseId,
          vendorId: item.vendorId,
          onHand: item.variant.onHand,
          reserved: item.variant.reserved,
          reorderPoint: item.variant.reorderPoint,
        });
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
        allowedWarehouseIds: [toolsWarehouse.id], // فقط دسترسی به انبار شماره ۱ (ابزارآلات)
      },
      {
        uid: 'STAFF-WH2-PRC-03',
        email: 'naderi.multi@foolad-gholleh.ir',
        phone: '09354445566',
        fullNameFa: 'سارا نادری (چندنقشی: انبار کمپینگ + قیمت‌گذاری)',
        nationalCode: '0081122334',
        shebaNumber: 'IR062960000000100324200001',
        roles: ['WAREHOUSE_MANAGER', 'PRICING_MANAGER'],
        allowedWarehouseIds: [campingWarehouse.id], // فقط دسترسی به انبار شماره ۲ (کمپینگ)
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

    // ۷. ایجاد فایل‌های رسانه نمونه دوحالته (والیوم رانفلر/لیارا + S3) در صورت خالی بودن جدول media_assets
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

    // ۸. ثبت در جدول Audit Log
    await db.insert(auditLogs).values({
      actorUid,
      actorRole: 'SUPER_ADMIN',
      action: 'CHAPTER_1_2_FOUNDATION_SEED',
      entityType: 'SYSTEM_SCHEMA',
      entityId: 'CH-02',
      diffJson: {
        vendorCode: mainVendor.code,
        warehouses: [toolsWarehouse.code, campingWarehouse.code],
        seededStaffCount: sampleStaff.length,
      },
      ipAddress: '127.0.0.1',
    });

    return { ok: true };
  } catch (error) {
    console.error('Database seed failed:', error);
    throw new Error('خطا در مقداردهی اولیه داده‌های پایه فصل ۱ و ۲.', {
      cause: error,
    });
  }
}

/**
 * خواندن وضعیت کامل جداول فصل ۱ و ۲ برای نمایش زنده در داشبورد
 */
export async function getChapterOneFoundationSnapshot() {
  try {
    const allVendors = await db.select().from(vendors);
    const allUsers = await db.select().from(users);
    if (allVendors.length === 0 || allUsers.length < 3) {
      await seedChapterOneFoundation('AUTO_BOOTSTRAP');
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
    ] = await Promise.all([
      db.select().from(vendors),
      db.select().from(warehouses),
      db.select().from(categories),
      db.select().from(products),
      db.select().from(productVariants),
      db.select().from(inventoryStocks),
      db.select().from(orders).orderBy(desc(orders.createdAt)).limit(10),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(12),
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
    };
  } catch (error) {
    console.error('Failed to fetch Chapter 1 & 2 snapshot:', error);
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
 * فصل ۲ — ارسال کد تایید پیامکی (OTP Lookup) همراه با سد ضدتقلب (Rate Limit بر اساس موبایل و IP)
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

    // بررسی پنجره ۱۰ دقیقه‌ای Rate Limit برای مقابله با SMS Bombing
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

    // تولید کد ۵ رقمی تصادفی امن
    const randomCode = String(crypto.randomInt(10000, 99999));
    const codeHash = hashOtpCode(randomCode, phone);
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000); // ۲ دقیقه اعتبار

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
 * فصل ۲ — بررسی کد OTP و ایجاد نشست امن در لایه BFF (HttpOnly Cookie Session)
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

    // تایید موفق کد OTP
    await db
      .update(otpRequests)
      .set({ status: 'VERIFIED' })
      .where(eq(otpRequests.id, latestOtp.id));

    // یافتن یا ایجاد خودکار حساب کاربری با شماره موبایل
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

    // ایجاد نشست در جدول auth_sessions برای لایه BFF
    const sessionTokenId = `bff_${crypto.randomBytes(18).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // ۲۴ ساعت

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
