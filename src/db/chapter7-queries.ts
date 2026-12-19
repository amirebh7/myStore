import crypto from 'crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  apiIrVerifications,
  auditLogs,
  orders,
  cartSessions,
  inventoryStocks,
  products,
  productVariants,
  rmaRequests,
  serialNumbers,
  shipmentSmsLogs,
  users,
  walletTransactions,
  warehouses,
} from './schema.ts';
import {
  normalizePersianDigits,
  validateIranianBankCard,
  validateIranianMobile,
  validateIranianSheba,
} from '../../lib/validators/iranian-zod.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import { verifyTripleIdentityWithApiIr } from '../../lib/integrations/api-ir-client.ts';

/**
 * تزریق داده‌های نمونه فصل ۷ (پرونده‌های مرجوعی RMA، دفتر کل کیف پول و سابقه احراز هویت مقطعی api.ir)
 */
export async function seedChapterSevenFoundation() {
  const existingRma = await db.select().from(rmaRequests);
  const existingApiIr = await db.select().from(apiIrVerifications);
  const existingWallet = await db.select().from(walletTransactions);

  if (
    existingRma.length > 0 &&
    existingApiIr.length > 0 &&
    existingWallet.length > 0
  ) {
    return;
  }

  const allUsers = await db.select().from(users);
  const primaryUser =
    allUsers.find((u) => u.uid === 'STAFF-SUPER-01') ?? allUsers[0];
  const allProducts = await db.select().from(products);
  const allVariants = await db.select().from(productVariants);
  const allWarehouses = await db.select().from(warehouses);

  const drillProduct =
    allProducts.find((p) => p.skuBase === 'TL-DRL-20V-PRO') ?? allProducts[0];
  const drillVariant =
    allVariants.find((v) => v.productId === drillProduct?.id) ?? allVariants[0];
  const stoveProduct =
    allProducts.find((p) => p.skuBase === 'CP-STV-TIT-3200') ??
    allProducts[1] ??
    allProducts[0];
  const stoveVariant =
    allVariants.find((v) => v.productId === stoveProduct?.id) ??
    allVariants[1] ??
    allVariants[0];
  const mainWh = allWarehouses[0];

  if (!primaryUser || !drillProduct || !drillVariant || !mainWh) {
    return;
  }

  // ۱. ثبت یک استعلام تاییدشده مقطعی api.ir برای تست فوری تسویه بانکی و برداشت کیف پول
  let verificationRow = existingApiIr[0];
  if (!verificationRow) {
    const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const [insertedKyc] = await db
      .insert(apiIrVerifications)
      .values({
        verificationCode: 'APIIR-1404-301',
        userId: primaryUser.id,
        phone: primaryUser.phone || '09121112233',
        nationalCode: primaryUser.nationalCode || '0079026945',
        cardNumber: '6037991899999999',
        shebaNumber: primaryUser.shebaNumber || 'IR062960000000100324200001',
        executionMode: 'SANDBOX_SIMULATOR',
        mobileNationalMatched: true,
        cardNationalMatched: true,
        isFullyVerified: true,
        providerMessageFa:
          'تطابق سه‌گانه موبایل (شاهکار)، کد ملی و شماره کارت/شبا در api.ir تایید شده است.',
        expiresAt: thirtyDaysLater,
      })
      .onConflictDoNothing()
      .returning();
    verificationRow = insertedKyc;
  }

  // ۲. ثبت دو پرونده مرجوعی نمونه (یک پرونده در مرحله انتظار ثبت کد رهگیری ۷۲ ساعته و یک پرونده تسویه‌شده در کیف پول)
  if (existingRma.length === 0) {
    const deadline72h = new Date(Date.now() + 72 * 60 * 60 * 1000);
    await db
      .insert(rmaRequests)
      .values([
        {
          rmaCode: 'RMA-1404-501',
          orderNumber: 'ORD-1404-1001',
          userId: primaryUser.id,
          customerNameFa: primaryUser.fullNameFa || 'مهندس امیرمحمد رادمنش',
          customerPhone: primaryUser.phone || '09121112233',
          productId: drillProduct.id,
          variantId: drillVariant.id,
          warehouseId: mainWh.id,
          serialCode: 'SN-VM20V-1404-8801',
          quantity: 1,
          refundAmountToman: drillVariant.priceToman,
          reasonCode: 'TECHNICAL_DEFECT',
          shippingCostPayer: 'STORE_ENAMAD_EXCEPTION',
          customerNoteFa:
            'پس از تست اولیه، کلید چپ‌گرد/راست‌گرد دریل در حالت چکشی گیر می‌کند؛ دو تصویر واضح از دستگاه و لیبل پستی بارگذاری شده است.',
          evidenceFilesJson: [
            {
              titleFa: 'تصویر پلاک سریال دستگاه دریل ۲۰ ولت',
              fileName: 'rma-501-serial-photo.jpg',
              mediaType: 'IMAGE',
            },
            {
              titleFa: 'تصویر لیبل پستی روی کارتن مرسوله',
              fileName: 'rma-501-shipping-label.jpg',
              mediaType: 'IMAGE',
            },
          ],
          refundMethod: 'WALLET',
          refundCardNumber: '6037991899999999',
          refundShebaNumber: 'IR062960000000100324200001',
          status: 'RMA_ISSUED_AWAITING_TRACKING',
          returnWarehouseAddressFa:
            'مشهد، بلوار وکیل‌آباد، واحد پذیرش مرجوعی و کارشناسی فنی فولاد و قله — کد RMA-1404-501 را با ماژیک مشکی روی کارتن درج نمایید.',
          trackingDeadlineAt: deadline72h,
          inspectionOutcome: 'PENDING',
          reviewedByUid: 'STAFF-FIN-RMA-04',
        },
        {
          rmaCode: 'RMA-1404-500',
          orderNumber: 'ORD-1404-0994',
          userId: primaryUser.id,
          customerNameFa: primaryUser.fullNameFa || 'مهندس امیرمحمد رادمنش',
          customerPhone: primaryUser.phone || '09121112233',
          productId: stoveProduct.id,
          variantId: stoveVariant.id,
          warehouseId: mainWh.id,
          serialCode: null,
          quantity: 1,
          refundAmountToman: 4200000,
          reasonCode: 'CUSTOMER_REMORSE',
          shippingCostPayer: 'CUSTOMER',
          customerNoteFa:
            'انصراف از خرید پیش از باز کردن پلمپ اصلی سرشعله تیتانیومی؛ درخواست شارژ آنی در کیف پول جهت خرید مدل بزرگ‌تر.',
          evidenceFilesJson: [
            {
              titleFa: 'عکس پلمپ سالم جعبه کالا',
              fileName: 'rma-500-sealed-box.jpg',
              mediaType: 'IMAGE',
            },
            {
              titleFa: 'عکس فاکتور و لیبل ارسال',
              fileName: 'rma-500-label.jpg',
              mediaType: 'IMAGE',
            },
          ],
          refundMethod: 'WALLET',
          refundCardNumber: '6037991899999999',
          refundShebaNumber: 'IR062960000000100324200001',
          status: 'SETTLED_COMPLETED',
          returnWarehouseAddressFa:
            'مشهد، بلوار وکیل‌آباد، واحد پذیرش مرجوعی و کارشناسی فنی فولاد و قله',
          returnCarrier: 'TIPAX',
          returnTrackingCode: 'TPX-1404-7721904',
          returnReceiptRef: 'receipt-tipax-500.jpg',
          inspectionOutcome: 'RESTOCK_SELLABLE',
          inspectionNoteFa:
            'پلمپ کارخانه کاملاً سالم تایید شد و ۱ واحد مجدداً به موجودی قابل فروش انبار بازگردانده شد.',
          apiIrVerificationId: verificationRow?.id ?? null,
          reviewedByUid: 'STAFF-FIN-RMA-04',
          inspectedByUid: 'STAFF-WH1-02',
          settledByUid: 'STAFF-FIN-RMA-04',
        },
      ])
      .onConflictDoNothing();
  }

  // ۳. ثبت تراکنش اولیه دفتر کل کیف پول و همگام‌سازی موجودی کاربر
  if (existingWallet.length === 0) {
    const initialCredit = 4200000;
    await db
      .update(users)
      .set({ walletBalanceToman: initialCredit })
      .where(eq(users.id, primaryUser.id));

    await db
      .insert(walletTransactions)
      .values({
        transactionNumber: 'WLT-1404-901',
        userId: primaryUser.id,
        txType: 'RMA_REFUND_CREDIT',
        amountToman: initialCredit,
        balanceAfterToman: initialCredit,
        referenceCode: 'RMA-1404-500',
        destinationCardNumber: '6037991899999999',
        destinationSheba: 'IR062960000000100324200001',
        apiIrVerificationId: verificationRow?.id ?? null,
        status: 'COMPLETED',
        descriptionFa:
          'واریز آنی مبلغ مرجوعی پرونده RMA-1404-500 به کیف پول داخلی (قابل استفاده در خرید بعدی یا برداشت به همان کارت).',
        actorUid: 'STAFF-FIN-RMA-04',
      })
      .onConflictDoNothing();
  }
}

async function resolveStaffActor(actorUid: string) {
  const [staff] = await db
    .select()
    .from(users)
    .where(eq(users.uid, actorUid))
    .limit(1);
  if (!staff) {
    throw new Error(`کاربر/کارمند با شناسه «${actorUid}» در سیستم یافت نشد.`);
  }
  return staff;
}

/**
 * فصل ۷ — مرحله ۱ مرجوعی: ثبت درخواست مرجوعی کالا توسط مشتری
 * کنترل قابلیت مرجوعی کالا (isReturnable)، الزام حداقل ۲ مدرک عکس/ویدیو و سیاست هزینه ارسال مرجوعی
 */
export async function createRmaRequestByCustomer(params: {
  orderNumber: string;
  userId?: number;
  customerNameFa: string;
  customerPhoneRaw: string;
  variantId: number;
  warehouseId: number;
  serialCode?: string;
  quantity: number;
  reasonCode:
    | 'TECHNICAL_DEFECT'
    | 'WRONG_ITEM'
    | 'PHYSICAL_DAMAGE'
    | 'CUSTOMER_REMORSE';
  customerNoteFa: string;
  evidenceFiles: Array<{
    titleFa: string;
    fileName: string;
    mediaType: 'IMAGE' | 'VIDEO';
  }>;
  refundMethod: 'WALLET' | 'BANK_CARD';
  refundCardNumberRaw?: string;
  refundShebaNumberRaw?: string;
  actorUid: string;
  ipAddress: string;
}) {
  const mobileCheck = validateIranianMobile(params.customerPhoneRaw);
  if (!mobileCheck.valid) {
    throw new Error(mobileCheck.reasonFa);
  }
  if (!params.userId) {
    throw new Error('برای ثبت درخواست مرجوعی باید به حساب کاربری متصل به سفارش وارد شوید.');
  }
  const orderNumber = normalizePersianDigits(params.orderNumber).trim();
  if (orderNumber.length < 5 || orderNumber.length > 40) {
    throw new Error('شماره سفارش نامعتبر است.');
  }
  const [ownedOrder] = await db
    .select()
    .from(orders)
    .where(eq(orders.orderNumber, orderNumber))
    .limit(1);
  if (!ownedOrder || ownedOrder.userId !== params.userId) {
    throw new Error('سفارش برای حساب کاربری فعلی یافت نشد.');
  }

  if (!Array.isArray(params.evidenceFiles) || params.evidenceFiles.length < 2) {
    throw new Error(
      'طبق قوانین مرجوعی فصل ۷، بارگذاری حداقل ۲ عکس یا ویدیو (از کالا و لیبل پستی روی کارتن) الزامی است.'
    );
  }

  const [variant] = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.id, params.variantId));
  if (!variant) {
    throw new Error('تنوع کالای انتخاب‌شده برای مرجوعی یافت نشد.');
  }
  const purchasedLine = ownedOrder.itemsSummaryJson?.find((item) => item.sku === variant.sku);
  if (!purchasedLine) {
    throw new Error('کالای انتخاب‌شده در سفارش متعلق به این حساب نیست.');
  }
  const requestedQuantity = Math.round(Number(params.quantity));
  if (!Number.isSafeInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > purchasedLine.qty) {
    throw new Error('تعداد مرجوعی از تعداد کالای ثبت‌شده در سفارش بیشتر است.');
  }
  if (params.serialCode && purchasedLine.serialCode && params.serialCode !== purchasedLine.serialCode) {
    throw new Error('شماره سریال با شماره ثبت‌شده برای کالای این سفارش تطبیق ندارد.');
  }

  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, variant.productId));
  if (!product) {
    throw new Error('کالای اصلی یافت نشد.');
  }

  // کنترل کالاهای غیرقابل مرجوعی (سوال ۲۲ سند)
  if (!product.isReturnable) {
    throw new Error(
      `کالای «${product.titleFa}» در فهرست کالاهای غیرقابل مرجوعی (isReturnable = false) قرار دارد و امکان ثبت درخواست مرجوعی برای آن وجود ندارد.`
    );
  }

  let normalizedCard: string | null = null;
  let normalizedSheba: string | null = null;

  if (params.refundMethod === 'BANK_CARD') {
    const cardCheck = validateIranianBankCard(params.refundCardNumberRaw || '');
    if (!cardCheck.valid) {
      throw new Error(`برای عودت بانکی، ${cardCheck.reasonFa}`);
    }
    normalizedCard = cardCheck.normalized;

    if (params.refundShebaNumberRaw?.trim()) {
      const shebaCheck = validateIranianSheba(params.refundShebaNumberRaw);
      if (!shebaCheck.valid) {
        throw new Error(shebaCheck.reasonFa);
      }
      normalizedSheba = shebaCheck.normalized;
    }
  }

  const qty = requestedQuantity;
  const refundAmountToman = variant.priceToman * qty;

  // سیاست هزینه ارسال در مرجوعی (سوال ۲۱ سند): در انصراف از خرید بر عهده مشتری و در ایراد فنی/مغایرت استثنای قانونی اینماد (فروشگاه)
  const shippingCostPayer =
    params.reasonCode === 'CUSTOMER_REMORSE'
      ? 'CUSTOMER'
      : 'STORE_ENAMAD_EXCEPTION';

  const [targetUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, params.userId));
  if (!targetUser) {
    throw new Error('حساب کاربری مالک سفارش یافت نشد.');
  }

  const [created] = await db
    .insert(rmaRequests)
    .values({
      orderNumber: normalizePersianDigits(params.orderNumber).trim() || 'ORD-1404-1001',
      userId: targetUser?.id ?? null,
      customerNameFa: params.customerNameFa.trim() || 'خریدار تاییدشده',
      customerPhone: mobileCheck.normalized,
      productId: product.id,
      variantId: variant.id,
      warehouseId: ownedOrder.warehouseId,
      serialCode: params.serialCode?.trim() || null,
      quantity: qty,
      refundAmountToman,
      reasonCode: params.reasonCode,
      shippingCostPayer,
      customerNoteFa: params.customerNoteFa.trim() || 'درخواست بررسی مرجوعی کالا',
      evidenceFilesJson: params.evidenceFiles,
      refundMethod: params.refundMethod,
      refundCardNumber: normalizedCard,
      refundShebaNumber: normalizedSheba,
      status: 'REQUESTED',
      inspectionOutcome: 'PENDING',
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: 'CUSTOMER',
    action: 'RMA_STAGE1_REQUEST_CREATED',
    entityType: 'RMA_REQUEST',
    entityId: `RMA-REQ-${created.id}`,
    diffJson: {
      orderNumber: created.orderNumber,
      productId: product.id,
      reasonCode: created.reasonCode,
      shippingCostPayer,
      evidenceCount: params.evidenceFiles.length,
      refundMethod: created.refundMethod,
    },
    ipAddress: params.ipAddress,
  });

  return {
    rma: created,
    messageFa: `درخواست مرجوعی #${created.id} با ${params.evidenceFiles.length} مستند تصویری ثبت شد و در صف بررسی اولیه کارشناس RMA قرار گرفت (هزینه ارسال عودت: ${
      shippingCostPayer === 'CUSTOMER'
        ? 'بر عهده خریدار'
        : 'استثنای ایراد فنی/مغایرت — بر عهده فروشگاه'
    }).`,
  };
}

/**
 * فصل ۷ — مرحله ۲ مرجوعی: بررسی اولیه کارشناس پشتیبانی/RMA و صدور کد یکتای RMA + ضرب‌الاجل ۷۲ ساعته
 */
export async function issueRmaCodeBySupportAdmin(params: {
  rmaRequestId: number;
  decision: 'APPROVE_ISSUE_RMA' | 'REJECT';
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);
  const rbac = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'MODERATE_REVIEWS_RMA',
  });
  if (!rbac.allowed) {
    throw new Error(rbac.reasonFa);
  }

  const [existing] = await db
    .select()
    .from(rmaRequests)
    .where(eq(rmaRequests.id, params.rmaRequestId));
  if (!existing) {
    throw new Error('پرونده مرجوعی یافت نشد.');
  }

  if (existing.status !== 'REQUESTED') {
    throw new Error(
      `این پرونده در وضعیت «${existing.status}» است و امکان صدور مجدد کد RMA وجود ندارد.`
    );
  }

  if (params.decision === 'REJECT') {
    const [rejected] = await db
      .update(rmaRequests)
      .set({
        status: 'REJECTED',
        reviewedByUid: staff.uid,
        updatedAt: new Date(),
      })
      .where(eq(rmaRequests.id, existing.id))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: staff.uid,
      actorRole: rbac.matchedRoles.join('+'),
      action: 'RMA_STAGE2_REJECTED_BY_SUPPORT',
      entityType: 'RMA_REQUEST',
      entityId: `RMA-REQ-${existing.id}`,
      diffJson: { status: 'REJECTED' },
      ipAddress: params.ipAddress,
    });

    return {
      rma: rejected,
      messageFa: `درخواست مرجوعی #${existing.id} توسط کارشناس پشتیبانی رد شد.`,
    };
  }

  const issuedRmaCode = `RMA-1404-${crypto.randomInt(502, 9999)}`;
  const deadline72h = new Date(Date.now() + 72 * 60 * 60 * 1000);
  const returnAddressFa = `مشهد، بلوار وکیل‌آباد، واحد پذیرش مرجوعی و کارشناسی فنی فولاد و قله — کد ${issuedRmaCode} را با ماژیک مشکی خوانا روی کارتن درج نمایید.`;

  const [updated] = await db
    .update(rmaRequests)
    .set({
      rmaCode: issuedRmaCode,
      status: 'RMA_ISSUED_AWAITING_TRACKING',
      returnWarehouseAddressFa: returnAddressFa,
      trackingDeadlineAt: deadline72h,
      reviewedByUid: staff.uid,
      updatedAt: new Date(),
    })
    .where(eq(rmaRequests.id, existing.id))
    .returning();

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: rbac.matchedRoles.join('+'),
    action: 'RMA_STAGE2_CODE_ISSUED_72H_TIMER_STARTED',
    entityType: 'RMA_REQUEST',
    entityId: issuedRmaCode,
    diffJson: {
      rmaCode: issuedRmaCode,
      trackingDeadlineAt: deadline72h.toISOString(),
      matchedRoles: rbac.matchedRoles,
    },
    ipAddress: params.ipAddress,
  });

  return {
    rma: updated,
    messageFa: `کد یکتای مرجوعی «${issuedRmaCode}» با موفقیت صادر شد و مهلت ۷۲ ساعته ثبت کد رهگیری پستی برای مشتری فعال گردید.`,
  };
}

/**
 * فصل ۷ — مرحله ۳ مرجوعی: ثبت کد رهگیری پستی/تیپاکس توسط مشتری یا شبیه‌ساز انقضای ۷۲ ساعته
 */
export async function submitRmaTrackingOrSimulate72hExpiry(params: {
  rmaRequestId: number;
  requestingUserId?: number;
  mode: 'SUBMIT_TRACKING' | 'SIMULATE_72H_EXPIRY';
  returnCarrier?: 'POST' | 'TIPAX' | 'MASHHAD_COURIER';
  returnTrackingCodeRaw?: string;
  returnReceiptRef?: string;
  actorUid: string;
  ipAddress: string;
}) {
  const [existing] = await db
    .select()
    .from(rmaRequests)
    .where(eq(rmaRequests.id, params.rmaRequestId));
  if (!existing) {
    throw new Error('پرونده مرجوعی یافت نشد.');
  }
  if (params.requestingUserId && existing.userId !== params.requestingUserId) {
    throw new Error('این پرونده مرجوعی متعلق به حساب کاربری شما نیست.');
  }

  if (existing.status !== 'RMA_ISSUED_AWAITING_TRACKING') {
    throw new Error(
      `این عملیات فقط برای پرونده‌های دارای وضعیت «RMA_ISSUED_AWAITING_TRACKING» مجاز است (وضعیت فعلی: ${existing.status}).`
    );
  }

  if (params.mode === 'SIMULATE_72H_EXPIRY') {
    const [expired] = await db
      .update(rmaRequests)
      .set({
        status: 'EXPIRED_NO_TRACKING',
        trackingDeadlineAt: new Date(Date.now() - 60 * 1000),
        updatedAt: new Date(),
      })
      .where(eq(rmaRequests.id, existing.id))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'SYSTEM_SCHEDULER',
      action: 'RMA_STAGE3_EXPIRED_AFTER_72H_WITHOUT_TRACKING',
      entityType: 'RMA_REQUEST',
      entityId: existing.rmaCode || `RMA-REQ-${existing.id}`,
      diffJson: { previousStatus: existing.status, newStatus: 'EXPIRED_NO_TRACKING' },
      ipAddress: params.ipAddress,
    });

    return {
      rma: expired,
      messageFa: `شبیه‌ساز انقضای ۷۲ ساعته اجرا شد: به علت عدم ثبت کد رهگیری پستی در مهلت قانونی، پرونده ${existing.rmaCode} به‌صورت خودکار منقضی (EXPIRED_NO_TRACKING) گردید.`,
    };
  }

  const cleanTracking = normalizePersianDigits(
    params.returnTrackingCodeRaw || ''
  ).trim();
  if (cleanTracking.length < 6) {
    throw new Error(
      'ثبت کد رهگیری معتبر پست/تیپاکس (حداقل ۶ کاراکتر) جهت جلوگیری از گم شدن بسته الزامی است.'
    );
  }

  const carrier = params.returnCarrier || 'POST';
  const receiptRef =
    params.returnReceiptRef?.trim() || `receipt-${carrier.toLowerCase()}-${Date.now().toString().slice(-5)}.jpg`;

  const [updated] = await db
    .update(rmaRequests)
    .set({
      returnCarrier: carrier,
      returnTrackingCode: cleanTracking,
      returnReceiptRef: receiptRef,
      status: 'SHIPPED_BY_CUSTOMER',
      updatedAt: new Date(),
    })
    .where(eq(rmaRequests.id, existing.id))
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: 'CUSTOMER',
    action: 'RMA_STAGE3_TRACKING_CODE_SUBMITTED',
    entityType: 'RMA_REQUEST',
    entityId: existing.rmaCode || `RMA-REQ-${existing.id}`,
    diffJson: {
      returnCarrier: carrier,
      returnTrackingCode: cleanTracking,
      returnReceiptRef: receiptRef,
    },
    ipAddress: params.ipAddress,
  });

  return {
    rma: updated,
    messageFa: `کد رهگیری «${cleanTracking}» (${carrier}) و تصویر رسید برای پرونده ${existing.rmaCode} ثبت شد؛ مرسوله در انتظار دریافت و کارشناسی انبار است.`,
  };
}

/**
 * فصل ۷ — مرحله ۴ مرجوعی: دریافت بسته در انبار، تطبیق کد RMA و کارشناسی فنی (بازگشت به موجودی فروش یا انتقال به ضایعات/تعمیر)
 */
export async function inspectRmaParcelInWarehouse(params: {
  rmaRequestId: number;
  inspectionOutcome: 'RESTOCK_SELLABLE' | 'DAMAGED_QUARANTINE';
  inspectionNoteFa: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);

  const [existing] = await db
    .select()
    .from(rmaRequests)
    .where(eq(rmaRequests.id, params.rmaRequestId));
  if (!existing) {
    throw new Error('پرونده مرجوعی یافت نشد.');
  }

  const rbac = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'WAREHOUSE_STOCK_OP',
    targetWarehouseId: existing.warehouseId,
  });
  if (!rbac.allowed) {
    throw new Error(rbac.reasonFa);
  }

  if (existing.status !== 'SHIPPED_BY_CUSTOMER') {
    throw new Error(
      `کارشناسی انبار فقط پس از ثبت کد رهگیری مشتری (SHIPPED_BY_CUSTOMER) مجاز است (وضعیت فعلی: ${existing.status}).`
    );
  }

  const txResult = await db.transaction(async (tx) => {
    let stockRestored = false;
    if (params.inspectionOutcome === 'RESTOCK_SELLABLE') {
      const lockedStock = await tx.execute(
        sql`SELECT id, on_hand FROM inventory_stocks WHERE variant_id = ${existing.variantId} AND warehouse_id = ${existing.warehouseId} FOR UPDATE`
      );
      const row = lockedStock.rows[0] as
        | { id: number; on_hand: number }
        | undefined;
      if (row) {
        await tx
          .update(inventoryStocks)
          .set({
            onHand: Number(row.on_hand) + existing.quantity,
            updatedAt: new Date(),
          })
          .where(eq(inventoryStocks.id, Number(row.id)));
        stockRestored = true;
      }

      if (existing.serialCode) {
        await tx
          .update(serialNumbers)
          .set({
            status: 'IN_STOCK',
            boundOrderNumber: null,
          })
          .where(eq(serialNumbers.serialCode, existing.serialCode));
      }
    } else if (existing.serialCode) {
      await tx
        .update(serialNumbers)
        .set({
          status: 'DEFECTIVE_RMA',
        })
        .where(eq(serialNumbers.serialCode, existing.serialCode));
    }

    const [updatedRma] = await tx
      .update(rmaRequests)
      .set({
        inspectionOutcome: params.inspectionOutcome,
        inspectionNoteFa:
          params.inspectionNoteFa.trim() ||
          (params.inspectionOutcome === 'RESTOCK_SELLABLE'
            ? 'کالا سالم و کامل تایید شد و به موجودی فروش بازگشت.'
            : 'ایراد فنی/آسیب تایید شد؛ کالا به انبار ضایعات و تعمیرات منتقل گردید.'),
        inspectedByUid: staff.uid,
        status: 'INSPECTED_APPROVED_FOR_SETTLEMENT',
        updatedAt: new Date(),
      })
      .where(eq(rmaRequests.id, existing.id))
      .returning();

    return { updatedRma, stockRestored };
  });

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: rbac.matchedRoles.join('+'),
    action: 'RMA_STAGE4_WAREHOUSE_INSPECTED',
    entityType: 'RMA_REQUEST',
    entityId: existing.rmaCode || `RMA-REQ-${existing.id}`,
    diffJson: {
      inspectionOutcome: params.inspectionOutcome,
      stockRestored: txResult.stockRestored,
      quantity: existing.quantity,
      warehouseId: existing.warehouseId,
    },
    ipAddress: params.ipAddress,
  });

  return {
    rma: txResult.updatedRma,
    messageFa:
      params.inspectionOutcome === 'RESTOCK_SELLABLE'
        ? `کارشناسی انبار تایید شد: ${existing.quantity} واحد کالای سالم مجدداً به موجودی قابل فروش انبار بازگردانده شد و پرونده ${existing.rmaCode} آماده تسویه مالی (مرحله ۵) است.`
        : `کارشناسی انبار ثبت شد: کالا به انبار ضایعات/تعمیر منتقل گردید و پرونده ${existing.rmaCode} آماده تسویه مالی (مرحله ۵) است.`,
  };
}

/**
 * فصل ۷ — مرحله ۵ مرجوعی: تسویه نهایی مالی (شارژ آنی کیف پول یا عودت به کارت پس از تایید تطابق api.ir) + پیامک اتمام فرآیند
 */
export async function settleRmaRefundAndNotify(params: {
  rmaRequestId: number;
  apiIrVerificationId?: number;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);
  const rbac = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'SETTLE_RMA_WALLET',
  });
  if (!rbac.allowed) {
    throw new Error(rbac.reasonFa);
  }

  const [existing] = await db
    .select()
    .from(rmaRequests)
    .where(eq(rmaRequests.id, params.rmaRequestId));
  if (!existing) {
    throw new Error('پرونده مرجوعی یافت نشد.');
  }

  if (existing.status !== 'INSPECTED_APPROVED_FOR_SETTLEMENT') {
    throw new Error(
      `تسویه نهایی فقط پس از تایید کارشناسی انبار (INSPECTED_APPROVED_FOR_SETTLEMENT) امکان‌پذیر است (وضعیت فعلی: ${existing.status}).`
    );
  }

  // برای عودت بانکی به کارت/شبا، الزام وجود استعلام تاییدشده مقطعی api.ir
  let verifiedKycId: number | null = params.apiIrVerificationId ?? null;
  if (existing.refundMethod === 'BANK_CARD') {
    const kycRows = verifiedKycId
      ? await db
          .select()
          .from(apiIrVerifications)
          .where(eq(apiIrVerifications.id, verifiedKycId))
      : await db
          .select()
          .from(apiIrVerifications)
          .where(
            and(
              eq(apiIrVerifications.phone, existing.customerPhone),
              eq(apiIrVerifications.isFullyVerified, true)
            )
          )
          .orderBy(desc(apiIrVerifications.verifiedAt))
          .limit(1);

    const kyc = kycRows[0];
    const ownerMatched =
      Boolean(kyc) &&
      kyc.phone === existing.customerPhone &&
      (!existing.userId || !kyc.userId || kyc.userId === existing.userId);
    if (!kyc || !kyc.isFullyVerified || !ownerMatched) {
      throw new Error(
        'تسویه به کارت بانکی مسدود شد: استعلام تطابق سه‌گانه معتبر و متعلق به همین خریدار در کنسول api.ir یافت نشد.'
      );
    }
    verifiedKycId = kyc.id;
  }

  const txResult = await db.transaction(async (tx) => {
    let walletTx = null;

    if (existing.refundMethod === 'WALLET') {
      const targetUserId = existing.userId ?? staff.id;
      const lockedUsers = await tx.execute(
        sql`SELECT id, wallet_balance_toman FROM users WHERE id = ${targetUserId} FOR UPDATE`
      );
      const uRow = lockedUsers.rows[0] as
        | { id: number; wallet_balance_toman: number }
        | undefined;
      if (!uRow) {
        throw new Error('حساب کاربر جهت شارژ کیف پول یافت نشد.');
      }

      const nextBalance =
        Number(uRow.wallet_balance_toman) + existing.refundAmountToman;

      await tx
        .update(users)
        .set({ walletBalanceToman: nextBalance })
        .where(eq(users.id, Number(uRow.id)));

      const txNumber = `WLT-1404-${crypto.randomInt(1000, 9999)}`;
      [walletTx] = await tx
        .insert(walletTransactions)
        .values({
          transactionNumber: txNumber,
          userId: Number(uRow.id),
          txType: 'RMA_REFUND_CREDIT',
          amountToman: existing.refundAmountToman,
          balanceAfterToman: nextBalance,
          referenceCode: existing.rmaCode || `RMA-${existing.id}`,
          destinationCardNumber: existing.refundCardNumber,
          destinationSheba: existing.refundShebaNumber,
          apiIrVerificationId: verifiedKycId,
          status: 'COMPLETED',
          descriptionFa: `شارژ آنی کیف پول بابت تسویه نهایی مرجوعی ${existing.rmaCode} (سفارش ${existing.orderNumber}).`,
          actorUid: staff.uid,
        })
        .returning();
    }

    const [settledRma] = await tx
      .update(rmaRequests)
      .set({
        status: 'SETTLED_COMPLETED',
        apiIrVerificationId: verifiedKycId,
        settledByUid: staff.uid,
        updatedAt: new Date(),
      })
      .where(eq(rmaRequests.id, existing.id))
      .returning();

    const smsBodyFa =
      existing.refundMethod === 'WALLET'
        ? `فولاد و قله [اتمام مرجوعی ${existing.rmaCode}]: مبلغ ${existing.refundAmountToman.toLocaleString('fa-IR')} تومان به کیف پول داخلی شما واریز شد و هم‌اکنون قابل استفاده در خرید یا برداشت به همان کارت است.`
        : `فولاد و قله [اتمام مرجوعی ${existing.rmaCode}]: پس از تایید تطابق هویت api.ir، دستور عودت مبلغ ${existing.refundAmountToman.toLocaleString('fa-IR')} تومان به کارت/شبای شما ثبت و تسویه شد.`;

    await tx.insert(shipmentSmsLogs).values({
      orderNumber: existing.orderNumber,
      recipientPhone: existing.customerPhone,
      shippingCarrier: existing.returnCarrier || 'POST',
      stage: 'RMA_SETTLED_NOTIFICATION',
      patternCode: 'LOOKUP_CH7_RMA_SETTLED',
      trackingCode: existing.returnTrackingCode,
      messageBodyFa: smsBodyFa,
    });

    return { settledRma, walletTx };
  });

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: rbac.matchedRoles.join('+'),
    action: 'RMA_STAGE5_SETTLED_AND_SMS_SENT',
    entityType: 'RMA_REQUEST',
    entityId: existing.rmaCode || `RMA-REQ-${existing.id}`,
    diffJson: {
      refundMethod: existing.refundMethod,
      refundAmountToman: existing.refundAmountToman,
      apiIrVerificationId: verifiedKycId,
      walletTransactionNumber: txResult.walletTx?.transactionNumber ?? null,
    },
    ipAddress: params.ipAddress,
  });

  return {
    rma: txResult.settledRma,
    walletTransaction: txResult.walletTx,
    messageFa:
      existing.refundMethod === 'WALLET'
        ? `تسویه نهایی مرجوعی ${existing.rmaCode} انجام شد: مبلغ ${existing.refundAmountToman.toLocaleString('fa-IR')} تومان به کیف پول داخلی واریز و پیامک اتمام فرآیند ارسال گردید.`
        : `تسویه بانکی مرجوعی ${existing.rmaCode} پس از تطابق هویت api.ir نهایی شد و پیامک اتمام فرآیند ارسال گردید.`,
  };
}

/**
 * فصل ۷ — اجرای استعلام مقطعی (Just-in-Time) تطابق سه‌گانه در api.ir و ذخیره سابقه در دیتابیس
 */
export async function runJustInTimeApiIrVerification(params: {
  userId?: number;
  phoneRaw: string;
  nationalCodeRaw: string;
  cardNumberRaw: string;
  shebaNumberRaw: string;
  simulationMode?: 'AUTO_OR_MATCH' | 'SIMULATE_MATCH' | 'SIMULATE_MISMATCH';
  actorUid: string;
  ipAddress: string;
}) {
  const result = await verifyTripleIdentityWithApiIr({
    phoneRaw: params.phoneRaw,
    nationalCodeRaw: params.nationalCodeRaw,
    cardNumberRaw: params.cardNumberRaw,
    shebaNumberRaw: params.shebaNumberRaw,
    simulationMode: params.simulationMode,
  });

  const targetUser = params.userId
    ? (await db.select().from(users).where(eq(users.id, params.userId)))[0]
    : (await db.select().from(users).where(eq(users.uid, 'STAFF-SUPER-01')))[0];

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const [saved] = await db
    .insert(apiIrVerifications)
    .values({
      verificationCode: result.verificationCode,
      userId: targetUser?.id ?? null,
      phone: result.normalizedPhone,
      nationalCode: result.normalizedNationalCode,
      cardNumber: result.normalizedCardNumber,
      shebaNumber: result.normalizedShebaNumber,
      executionMode: result.executionMode,
      mobileNationalMatched: result.mobileNationalMatched,
      cardNationalMatched: result.cardNationalMatched,
      isFullyVerified: result.isFullyVerified,
      providerMessageFa: result.providerMessageFa,
      expiresAt,
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: 'FINANCE_KYC',
    action: result.isFullyVerified
      ? 'API_IR_TRIPLE_MATCH_VERIFIED'
      : 'API_IR_TRIPLE_MATCH_MISMATCH_BLOCKED',
    entityType: 'API_IR_VERIFICATION',
    entityId: saved.verificationCode,
    diffJson: {
      executionMode: saved.executionMode,
      mobileNationalMatched: saved.mobileNationalMatched,
      cardNationalMatched: saved.cardNationalMatched,
      isFullyVerified: saved.isFullyVerified,
    },
    ipAddress: params.ipAddress,
  });

  return {
    verification: saved,
    liveTokenConfigured: result.liveTokenConfigured,
    messageFa: saved.providerMessageFa,
  };
}

/**
 * فصل ۷ — خرید و پرداخت بخشی یا تمام مبلغ سبد خرید فعال از محل موجودی کیف پول داخلی (PURCHASE_DEBIT)
 */
export async function spendWalletBalanceOnCart(params: {
  userId: number;
  sessionKey: string;
  verifiedGuestSessionKey?: string | null;
  amountToman: number;
  actorUid: string;
  ipAddress: string;
}) {
  if (!Number.isSafeInteger(params.userId) || params.userId <= 0) {
    throw new Error('شناسه کاربر معتبر برای استفاده از کیف پول یافت نشد.');
  }
  const spendAmount = Math.round(Number(params.amountToman || 0));
  if (spendAmount <= 0) {
    throw new Error('مبلغ کسر از کیف پول باید بزرگ‌تر از صفر تومان باشد.');
  }

  const cleanSessionKey = normalizePersianDigits(params.sessionKey).trim();
  if (!cleanSessionKey) {
    throw new Error('شناسه سبد خرید معتبر ارسال نشده است.');
  }

  const txResult = await db.transaction(async (tx) => {
    const lockedUsers = await tx.execute(
      sql`SELECT id, wallet_balance_toman FROM users WHERE id = ${params.userId} FOR UPDATE`
    );
    const uRow = lockedUsers.rows[0] as
      | { id: number; wallet_balance_toman: number }
      | undefined;
    if (!uRow) {
      throw new Error('کاربر انتخاب‌شده یافت نشد.');
    }

    const currentBalance = Number(uRow.wallet_balance_toman);
    if (currentBalance < spendAmount) {
      throw new Error(
        `موجودی کیف پول کافی نیست (موجودی فعلی: ${currentBalance.toLocaleString('fa-IR')} تومان).`
      );
    }

    const [cart] = await tx
      .select()
      .from(cartSessions)
      .where(eq(cartSessions.sessionKey, cleanSessionKey));
    if (!cart) {
      throw new Error('سبد خرید انتخاب‌شده یافت نشد.');
    }

    if (cart.userId !== null && cart.userId !== params.userId) {
      throw new Error('دسترسی رد شد (403): این سبد خرید متعلق به حساب کاربری شما نیست.');
    }
    if (
      cart.userId === null &&
      process.env.NODE_ENV === 'production' &&
      params.verifiedGuestSessionKey !== cleanSessionKey
    ) {
      throw new Error('دسترسی رد شد (403): مالکیت نشست سبد خرید مهمان تایید نشد.');
    }

    const actualDebit = Math.min(spendAmount, Math.max(0, cart.payableToman));
    if (actualDebit <= 0) {
      throw new Error('مبلغ قابل پرداخت سبد خرید فعلی صفر است.');
    }

    const nextBalance = currentBalance - actualDebit;
    await tx
      .update(users)
      .set({ walletBalanceToman: nextBalance })
      .where(eq(users.id, Number(uRow.id)));

    await tx
      .update(cartSessions)
      .set({
        payableToman: Math.max(0, cart.payableToman - actualDebit),
        updatedAt: new Date(),
      })
      .where(eq(cartSessions.id, cart.id));

    const txNum = `WLT-1404-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const [walletTx] = await tx
      .insert(walletTransactions)
      .values({
        transactionNumber: txNum,
        userId: Number(uRow.id),
        txType: 'PURCHASE_DEBIT',
        amountToman: -actualDebit,
        balanceAfterToman: nextBalance,
        referenceCode: cart.sessionKey,
        status: 'COMPLETED',
        descriptionFa: `کسر مبلغ ${actualDebit.toLocaleString('fa-IR')} تومان از موجودی کیف پول جهت پرداخت سبد خرید ${cart.sessionKey}.`,
        actorUid: params.actorUid,
      })
      .returning();

    return { walletTx, actualDebit, nextBalance };
  });

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorRole: 'CUSTOMER',
    action: 'WALLET_PURCHASE_DEBIT_APPLIED',
    entityType: 'WALLET_TRANSACTION',
    entityId: txResult.walletTx.transactionNumber,
    diffJson: {
      sessionKey: cleanSessionKey,
      actualDebit: txResult.actualDebit,
      balanceAfterToman: txResult.nextBalance,
    },
    ipAddress: params.ipAddress,
  });

  return {
    walletTransaction: txResult.walletTx,
    messageFa: `مبلغ ${txResult.actualDebit.toLocaleString('fa-IR')} تومان از کیف پول کسر و از مانده قابل پرداخت سبد ${cleanSessionKey} کاسته شد (مانده کیف پول: ${txResult.nextBalance.toLocaleString('fa-IR')} تومان).`,
  };
}

/**
 * فصل ۷ — ثبت درخواست برداشت وجه از کیف پول به همان کارت/شبا (با الزام تطابق api.ir) و تایید یا رد تسویه توسط کارشناس مالی
 */
export async function requestOrSettleWalletWithdrawal(params: {
  mode: 'REQUEST_WITHDRAWAL' | 'SETTLE_WITHDRAWAL' | 'REJECT_WITHDRAWAL';
  userId?: number;
  amountToman?: number;
  cardNumberRaw?: string;
  shebaNumberRaw?: string;
  walletTransactionId?: number;
  actorUid: string;
  ipAddress: string;
}) {
  if (params.mode === 'REQUEST_WITHDRAWAL') {
    if (!params.userId || !Number.isSafeInteger(params.userId) || params.userId <= 0) {
      throw new Error('حساب کاربری معتبر برای ثبت درخواست برداشت یافت نشد.');
    }
    const targetUserId = params.userId;
    const amount = Math.round(Number(params.amountToman || 0));
    if (amount < 50000) {
      throw new Error('حداقل مبلغ برداشت از کیف پول ۵۰,۰۰۰ تومان است.');
    }

    const cardCheck = validateIranianBankCard(params.cardNumberRaw || '');
    if (!cardCheck.valid) {
      throw new Error(cardCheck.reasonFa);
    }

    const shebaCheck = validateIranianSheba(params.shebaNumberRaw || '');
    if (!shebaCheck.valid) {
      throw new Error(shebaCheck.reasonFa);
    }

    // الزام وجود استعلام تاییدشده api.ir متعلق به همین کاربر برای همین شماره کارت و شبا
    const [verifiedKyc] = await db
      .select()
      .from(apiIrVerifications)
      .where(
        and(
          eq(apiIrVerifications.userId, targetUserId),
          eq(apiIrVerifications.cardNumber, cardCheck.normalized),
          eq(apiIrVerifications.shebaNumber, shebaCheck.normalized),
          eq(apiIrVerifications.isFullyVerified, true)
        )
      )
      .orderBy(desc(apiIrVerifications.verifiedAt))
      .limit(1);

    if (!verifiedKyc) {
      throw new Error(
        'برداشت به کارت/شبا مسدود شد: ابتدا در تب «کنسول احراز هویت api.ir» تطابق سه‌گانه شماره کارت، شبا، کد ملی و موبایل را تایید نمایید.'
      );
    }

    const txResult = await db.transaction(async (tx) => {
      const lockedUsers = await tx.execute(
        sql`SELECT id, wallet_balance_toman FROM users WHERE id = ${targetUserId} FOR UPDATE`
      );
      const uRow = lockedUsers.rows[0] as
        | { id: number; wallet_balance_toman: number }
        | undefined;
      if (!uRow) {
        throw new Error('حساب کاربری یافت نشد.');
      }
      const currentBal = Number(uRow.wallet_balance_toman);
      if (currentBal < amount) {
        throw new Error(
          `موجودی قابل برداشت کافی نیست (موجودی فعلی: ${currentBal.toLocaleString('fa-IR')} تومان).`
        );
      }

      const nextBal = currentBal - amount;
      await tx
        .update(users)
        .set({ walletBalanceToman: nextBal })
        .where(eq(users.id, Number(uRow.id)));

      const wdrCode = `WDR-1404-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const txNum = `WLT-1404-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const [createdTx] = await tx
        .insert(walletTransactions)
        .values({
          transactionNumber: txNum,
          userId: Number(uRow.id),
          txType: 'WITHDRAWAL_HOLD',
          amountToman: -amount,
          balanceAfterToman: nextBal,
          referenceCode: wdrCode,
          destinationCardNumber: cardCheck.normalized,
          destinationSheba: shebaCheck.normalized,
          apiIrVerificationId: verifiedKyc.id,
          status: 'PENDING_FINANCE_SETTLEMENT',
          descriptionFa: `بلوکه مبلغ ${amount.toLocaleString('fa-IR')} تومان جهت برداشت به کارت ${cardCheck.normalized} (تطابق تاییدشده ${verifiedKyc.verificationCode}) — در انتظار تایید کارشناس مالی.`,
          actorUid: params.actorUid,
        })
        .returning();

      return { createdTx, wdrCode };
    });

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorRole: 'CUSTOMER',
      action: 'WALLET_WITHDRAWAL_REQUESTED_WITH_API_IR_MATCH',
      entityType: 'WALLET_TRANSACTION',
      entityId: txResult.createdTx.transactionNumber,
      diffJson: {
        amountToman: amount,
        cardNumber: cardCheck.normalized,
        apiIrCode: verifiedKyc.verificationCode,
      },
      ipAddress: params.ipAddress,
    });

    return {
      walletTransaction: txResult.createdTx,
      messageFa: `درخواست برداشت ${txResult.wdrCode} پس از تایید تطابق هویت (${verifiedKyc.verificationCode}) ثبت شد و در انتظار واریز پایا/ساتنا توسط کارشناس مالی است.`,
    };
  }

  // تایید یا رد برداشت توسط کارشناس مالی (کنترل RBAC: SETTLE_RMA_WALLET)
  const staff = await resolveStaffActor(params.actorUid);
  const rbac = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'SETTLE_RMA_WALLET',
  });
  if (!rbac.allowed) {
    throw new Error(rbac.reasonFa);
  }

  if (!params.walletTransactionId) {
    throw new Error('شناسه تراکنش برداشت مشخص نشده است.');
  }

  const [pendingTx] = await db
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.id, params.walletTransactionId));
  if (!pendingTx || pendingTx.status !== 'PENDING_FINANCE_SETTLEMENT') {
    throw new Error('درخواست برداشت در انتظار تسویه یافت نشد.');
  }

  if (params.mode === 'SETTLE_WITHDRAWAL') {
    const [settled] = await db
      .update(walletTransactions)
      .set({
        txType: 'WITHDRAWAL_SETTLED',
        status: 'COMPLETED',
        descriptionFa: `${pendingTx.descriptionFa} — تسویه پایا/کارت به کارت توسط ${staff.fullNameFa || staff.uid} تایید و واریز شد.`,
      })
      .where(eq(walletTransactions.id, pendingTx.id))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: staff.uid,
      actorRole: rbac.matchedRoles.join('+'),
      action: 'WALLET_WITHDRAWAL_SETTLED_BY_FINANCE',
      entityType: 'WALLET_TRANSACTION',
      entityId: pendingTx.transactionNumber,
      diffJson: { referenceCode: pendingTx.referenceCode },
      ipAddress: params.ipAddress,
    });

    return {
      walletTransaction: settled,
      messageFa: `درخواست برداشت ${pendingTx.referenceCode} توسط کارشناس مالی تایید و تسویه نهایی ثبت شد.`,
    };
  }

  // رد درخواست برداشت و بازگشت خودکار وجه به موجودی کیف پول
  const refundAmount = Math.abs(pendingTx.amountToman);
  const rejectRes = await db.transaction(async (tx) => {
    const lockedUsers = await tx.execute(
      sql`SELECT id, wallet_balance_toman FROM users WHERE id = ${pendingTx.userId} FOR UPDATE`
    );
    const uRow = lockedUsers.rows[0] as
      | { id: number; wallet_balance_toman: number }
      | undefined;
    const nextBal = Number(uRow?.wallet_balance_toman ?? 0) + refundAmount;

    await tx
      .update(users)
      .set({ walletBalanceToman: nextBal })
      .where(eq(users.id, pendingTx.userId));

    await tx
      .update(walletTransactions)
      .set({ status: 'REJECTED' })
      .where(eq(walletTransactions.id, pendingTx.id));

    const [refundTx] = await tx
      .insert(walletTransactions)
      .values({
        transactionNumber: `WLT-1404-${crypto.randomInt(1000, 9999)}`,
        userId: pendingTx.userId,
        txType: 'WITHDRAWAL_REJECTED_REFUND',
        amountToman: refundAmount,
        balanceAfterToman: nextBal,
        referenceCode: pendingTx.referenceCode,
        status: 'COMPLETED',
        descriptionFa: `بازگشت مبلغ ${refundAmount.toLocaleString('fa-IR')} تومان به کیف پول به علت رد درخواست برداشت ${pendingTx.referenceCode}.`,
        actorUid: staff.uid,
      })
      .returning();

    return refundTx;
  });

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: rbac.matchedRoles.join('+'),
    action: 'WALLET_WITHDRAWAL_REJECTED_AND_REFUNDED',
    entityType: 'WALLET_TRANSACTION',
    entityId: rejectRes.transactionNumber,
    diffJson: { refundedAmount: refundAmount, referenceCode: pendingTx.referenceCode },
    ipAddress: params.ipAddress,
  });

  return {
    walletTransaction: rejectRes,
    messageFa: `درخواست برداشت ${pendingTx.referenceCode} رد شد و مبلغ ${refundAmount.toLocaleString('fa-IR')} تومان مجدداً به کیف پول کاربر بازگردانده شد.`,
  };
}
