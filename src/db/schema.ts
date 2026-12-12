import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// ۱. جدول فروشندگان (Vendors) - کلید آینده‌نگر مارکت‌پلیس از فصل ۱
export const vendors = pgTable('vendors', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // e.g., MAIN_STORE
  nameFa: text('name_fa').notNull(),
  isDefault: boolean('is_default').default(false).notNull(),
  commissionRatePercent: integer('commission_rate_percent').default(0).notNull(),
  status: text('status').default('ACTIVE').notNull(), // ACTIVE | SUSPENDED | PENDING
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۲. جدول انبارها (Warehouses) - کلید آینده‌نگر چندانباری و ادغام کانال‌ها از فصل ۱
export const warehouses = pgTable('warehouses', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // e.g., WH-TEH-CENTRAL
  nameFa: text('name_fa').notNull(),
  cityFa: text('city_fa').notNull(),
  isDefault: boolean('is_default').default(false).notNull(),
  isMergedInChannels: boolean('is_merged_in_channels').default(true).notNull(),
  priority: integer('priority').default(1).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۳. جدول کاربران و همکاران (Users) - ارتقایافته در فصل ۲ با تفکیک انبارهای مجاز (allowed_warehouse_ids)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID or Phone UID
  email: text('email').notNull(),
  phone: text('phone'), // فرمت استاندارد 09xxxxxxxxx
  fullNameFa: text('full_name_fa'),
  nationalCode: text('national_code'), // کد ملی ۱۰ رقمی
  shebaNumber: text('sheba_number'), // شماره شبا ۲۶ کاراکتری IR...
  roles: jsonb('roles').$type<string[]>().default(['CUSTOMER']).notNull(),
  allowedWarehouseIds: jsonb('allowed_warehouse_ids')
    .$type<number[]>()
    .default([])
    .notNull(),
  isB2bPartner: boolean('is_b2b_partner').default(false).notNull(),
  b2bTier: text('b2b_tier').default('STANDARD').notNull(),
  walletBalanceToman: integer('wallet_balance_toman').default(0).notNull(),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۴. جدول دسته‌بندی‌ها (Categories) - ابزارآلات ساختمانی و تجهیزات کمپینگ
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameFa: text('name_fa').notNull(),
  domainType: text('domain_type').notNull(), // CONSTRUCTION_TOOLS | CAMPING_GEAR
  requiresSerialTracking: boolean('requires_serial_tracking').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۵. جدول محصولات پایه (Products) - ارتقایافته در فصل ۳ با لینک ویدیو آنباکسینگ، کاتالوگ PDF و کلیدواژه‌های جستجو
export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  vendorId: integer('vendor_id')
    .references(() => vendors.id)
    .notNull(),
  categoryId: integer('category_id')
    .references(() => categories.id)
    .notNull(),
  skuBase: text('sku_base').notNull().unique(),
  titleFa: text('title_fa').notNull(),
  slug: text('slug').notNull().unique(),
  brandFa: text('brand_fa').notNull(),
  currencyCode: text('currency_code').default('USD').notNull(),
  baseCurrencyPrice: integer('base_currency_price').default(0).notNull(),
  floorMarginPercent: integer('floor_margin_percent').default(12).notNull(),
  isReturnable: boolean('is_returnable').default(true).notNull(),
  requiresSerial: boolean('requires_serial').default(true).notNull(),
  isInquireOnly: boolean('is_inquire_only').default(false).notNull(), // دکمه استعلام قیمت / تماس بگیرید (فصل ۳)
  weightGrams: integer('weight_grams').default(1000).notNull(),
  dimensionsCm: text('dimensions_cm').default('30x20x15').notNull(),
  imageKey: text('image_key').default('drill').notNull(),
  unboxingVideoUrl: text('unboxing_video_url'), // ویدیوی آنباکسینگ و تست عملی ابزار (فصل ۳)
  catalogPdfUrl: text('catalog_pdf_url'), // فایل PDF کاتالوگ و دفترچه راهنما (فصل ۳)
  searchKeywordsFa: text('search_keywords_fa'), // کلیدواژه‌ها و مترادف‌های جستجوی هوشمند (فصل ۳)
  specsJson: jsonb('specs_json').$type<Record<string, string>>().default({}).notNull(),
  syncTorob: boolean('sync_torob').default(true).notNull(),
  syncDigikala: boolean('sync_digikala').default(true).notNull(),
  syncBasalam: boolean('sync_basalam').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۶. جدول تنوع‌های ماتریسی محصول (Product Variants)
export const productVariants = pgTable('product_variants', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  vendorId: integer('vendor_id')
    .references(() => vendors.id)
    .notNull(),
  sku: text('sku').notNull().unique(),
  colorFa: text('color_fa').notNull(),
  sizeOrModelFa: text('size_or_model_fa').notNull(),
  warrantyFa: text('warranty_fa').notNull(),
  priceToman: integer('price_toman').notNull(),
  b2bPriceToman: integer('b2b_price_toman').notNull(),
  weightedAvgCostToman: integer('weighted_avg_cost_toman').notNull(),
  replacementCostToman: integer('replacement_cost_toman').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۷. جدول موجودی چندانباری و رزرو بی‌سروصدا (Inventory Stocks)
export const inventoryStocks = pgTable('inventory_stocks', {
  id: serial('id').primaryKey(),
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  warehouseId: integer('warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  vendorId: integer('vendor_id')
    .references(() => vendors.id)
    .notNull(),
  onHand: integer('on_hand').default(0).notNull(),
  reserved: integer('reserved').default(0).notNull(),
  reorderPoint: integer('reorder_point').default(5).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۸. جدول سفارش‌ها (Orders)
export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  vendorId: integer('vendor_id')
    .references(() => vendors.id)
    .notNull(),
  warehouseId: integer('warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  affiliateCode: text('affiliate_code'),
  salesChannel: text('sales_channel').default('WEBSITE').notNull(),
  status: text('status').default('PENDING_PAYMENT').notNull(),
  shippingCarrier: text('shipping_carrier').default('POST').notNull(),
  trackingCode: text('tracking_code'),
  totalAmountToman: integer('total_amount_toman').notNull(),
  reservedUntil: timestamp('reserved_until'),
  recipientNameFa: text('recipient_name_fa'),
  recipientPhone: text('recipient_phone'),
  recipientCityFa: text('recipient_city_fa'),
  recipientAddressFa: text('recipient_address_fa'),
  recipientPostalCode: text('recipient_postal_code'),
  packageWeightGrams: integer('package_weight_grams'),
  itemsSummaryJson: jsonb('items_summary_json')
    .$type<
      Array<{
        sku: string;
        titleFa: string;
        qty: number;
        unitPriceToman: number;
        serialCode?: string | null;
      }>
    >(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۹. جدول تاریخچه تغییرات و ممیزی امنیتی (Audit Logs)
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUid: text('actor_uid').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  diffJson: jsonb('diff_json').$type<Record<string, unknown>>().default({}).notNull(),
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۱۰. جدول درخواست‌های پیامک OTP و سد ضدتقلب (Rate Limit / IP Guard - فصل ۲)
export const otpRequests = pgTable('otp_requests', {
  id: serial('id').primaryKey(),
  phone: text('phone').notNull(),
  codeHash: text('code_hash').notNull(),
  sandboxCodePreview: text('sandbox_code_preview').notNull(),
  smsProvider: text('sms_provider').default('KAVENEGAR').notNull(),
  patternName: text('pattern_name').default('verify-otp-lookup').notNull(),
  ipAddress: text('ip_address').notNull(),
  verifyAttempts: integer('verify_attempts').default(0).notNull(),
  status: text('status').default('PENDING').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۱۱. جدول نشست‌های امن لایه BFF (HttpOnly Cookie Sessions & Silent Refresh - فصل ۲)
export const authSessions = pgTable('auth_sessions', {
  id: serial('id').primaryKey(),
  sessionTokenId: text('session_token_id').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  phone: text('phone').notNull(),
  ipAddress: text('ip_address').notNull(),
  userAgent: text('user_agent').notNull(),
  refreshCount: integer('refresh_count').default(0).notNull(),
  isRevoked: boolean('is_revoked').default(false).notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۱۲. جدول فایل‌ها و رسانه‌ها با پشتیبانی دوحالته (والیوم پایدار رانفلر/لیارا + S3 Presigned URL - فصل ۲)
export const mediaAssets = pgTable('media_assets', {
  id: serial('id').primaryKey(),
  titleFa: text('title_fa').notNull(),
  fileName: text('file_name').notNull(),
  mediaCategory: text('media_category').notNull(),
  storageMode: text('storage_mode').notNull(),
  volumePathOrS3Key: text('volume_path_or_s3_key').notNull(),
  publicOrSignedUrl: text('public_or_signed_url').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256Checksum: text('sha256_checksum').notNull(),
  uploadedByUid: text('uploaded_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۱۳. جدول درخواست‌های استعلام قیمت برای کالاهای خاص و سنگین (Price Inquiries - فصل ۳)
export const priceInquiries = pgTable('price_inquiries', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  customerNameFa: text('customer_name_fa').notNull(),
  phone: text('phone').notNull(), // 09xxxxxxxxx
  companyNameFa: text('company_name_fa'),
  requestedQty: integer('requested_qty').default(1).notNull(),
  projectNoteFa: text('project_note_fa'),
  status: text('status').default('PENDING_QUOTE').notNull(), // PENDING_QUOTE | QUOTED | CLOSED
  quotedPriceToman: integer('quoted_price_toman'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۱۴. جدول ردیابی ۲ مرحله‌ای شماره سریال و صدور خودکار کارت گارانتی (Serial Numbers - فصل ۴)
export const serialNumbers = pgTable('serial_numbers', {
  id: serial('id').primaryKey(),
  serialCode: text('serial_code').notNull().unique(), // e.g., SN-VM20V-1404-8801
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  warehouseId: integer('warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  vendorId: integer('vendor_id')
    .references(() => vendors.id)
    .notNull(),
  status: text('status').default('IN_STOCK').notNull(), // IN_STOCK | IN_TRANSIT | SOLD_BOUND | RMA_RETURNED
  batchNumber: text('batch_number').default('BATCH-1404-A1').notNull(),
  boundOrderNumber: text('bound_order_number'), // شماره سفارش/فاکتور متصل‌شده در مرحله بسته‌بندی
  warrantyCardCode: text('warranty_card_code'), // کد یکتای کارت گارانتی دیجیتال صادرشده هنگام بسته‌بندی
  warrantyExpiresAt: timestamp('warranty_expires_at'),
  scannedByUid: text('scanned_by_uid').notNull(),
  inboundScannedAt: timestamp('inbound_scanned_at').defaultNow().notNull(),
  boundAt: timestamp('bound_at'),
});

// ۱۵. جدول حواله‌های انتقال بین‌انباری ۲ مرحله‌ای (Warehouse Transfers - فصل ۴)
export const warehouseTransfers = pgTable('warehouse_transfers', {
  id: serial('id').primaryKey(),
  transferNumber: text('transfer_number').notNull().unique(), // e.g., TRF-1404-201
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  sourceWarehouseId: integer('source_warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  targetWarehouseId: integer('target_warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  quantity: integer('quantity').default(1).notNull(),
  serialCode: text('serial_code'), // در صورت انتقال واحد سریالی مشخص
  reasonFa: text('reason_fa').notNull(),
  status: text('status').default('IN_TRANSIT').notNull(), // IN_TRANSIT | COMPLETED | CANCELLED
  initiatedByUid: text('initiated_by_uid').notNull(),
  receivedByUid: text('received_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

// ۱۶. جدول اسناد انبارگردانی (کسری/اضافی) و تعدیل نقطه سفارش مجدد (Inventory Adjustments - فصل ۴)
export const inventoryAdjustments = pgTable('inventory_adjustments', {
  id: serial('id').primaryKey(),
  adjustmentNumber: text('adjustment_number').notNull().unique(), // e.g., ADJ-1404-301
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  warehouseId: integer('warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  adjustmentType: text('adjustment_type').notNull(), // SURPLUS | DEFICIT | REORDER_THRESHOLD_UPDATE
  quantityDelta: integer('quantity_delta').default(0).notNull(),
  previousOnHand: integer('previous_on_hand').notNull(),
  newOnHand: integer('new_on_hand').notNull(),
  reasonFa: text('reason_fa').notNull(),
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۱۷. جدول نشست‌های سبد خرید مهمان و ادغام‌شده با OTP (Cart Sessions - فصل ۵)
export const cartSessions = pgTable('cart_sessions', {
  id: serial('id').primaryKey(),
  sessionKey: text('session_key').notNull().unique(), // e.g., GUEST-CART-1404-001
  userId: integer('user_id').references(() => users.id),
  mergedPhone: text('merged_phone'), // شماره موبایل تاییدشده با OTP هنگام ادغام سبد
  status: text('status').default('ACTIVE_RESERVED').notNull(), // ACTIVE_RESERVED | MERGED_WITH_OTP | ABANDONED_CART | CHECKED_OUT
  appliedDiscountCode: text('applied_discount_code'),
  discountAmountToman: integer('discount_amount_toman').default(0).notNull(),
  subtotalToman: integer('subtotal_toman').default(0).notNull(),
  payableToman: integer('payable_toman').default(0).notNull(),
  reservedUntil: timestamp('reserved_until'), // مهلت قفل ۳۰ دقیقه‌ای رزرو بی‌سروصدا
  abandonedReminderAt: timestamp('abandoned_reminder_at'), // زمان ارسال پیامک یادآوری ۲ ساعت پس از رها شدن سبد
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۱۸. جدول اقلام سبد خرید و وضعیت رزرو بی‌سروصدا (Cart Items - فصل ۵)
export const cartItems = pgTable('cart_items', {
  id: serial('id').primaryKey(),
  cartSessionId: integer('cart_session_id')
    .references(() => cartSessions.id)
    .notNull(),
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  warehouseId: integer('warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  quantity: integer('quantity').default(1).notNull(),
  unitPriceToman: integer('unit_price_toman').notNull(),
  reservationState: text('reservation_state').default('IS_RESERVED').notNull(), // IS_RESERVED | RELEASED_ABANDONED
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۱۹. جدول کدهای تخفیف پایه و شرطی با قانون Max Discount Wins (Discount Codes - فصل ۵)
export const discountCodes = pgTable('discount_codes', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // e.g., FOOLAD15, CAMP500, FIRST300
  titleFa: text('title_fa').notNull(),
  discountType: text('discount_type').notNull(), // PERCENTAGE | FIXED_TOMAN
  discountValue: integer('discount_value').notNull(),
  maxDiscountToman: integer('max_discount_toman'), // سقف تخفیف تومانی برای کدهای درصدی
  minCartToman: integer('min_cart_toman').default(0).notNull(), // شرط حداقل مبلغ سبد
  allowedDomainType: text('allowed_domain_type').default('ALL').notNull(), // ALL | CONSTRUCTION_TOOLS | CAMPING_GEAR
  firstOrderOnly: boolean('first_order_only').default(false).notNull(), // شرط اولین خرید
  usageLimit: integer('usage_limit').default(100).notNull(),
  usedCount: integer('used_count').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۲۰. جدول صف زمان‌بندی ۳۰ دقیقه‌ای BullMQ جهت آزادسازی خودکار رزرو (BullMQ Reservation Jobs - فصل ۵)
export const bullmqReservationJobs = pgTable('bullmq_reservation_jobs', {
  id: serial('id').primaryKey(),
  jobId: text('job_id').notNull().unique(), // e.g., BULLMQ-LOCK-30M-901
  queueName: text('queue_name')
    .default('cart-reservation-expiry-30m')
    .notNull(),
  cartSessionId: integer('cart_session_id')
    .references(() => cartSessions.id)
    .notNull(),
  sessionKey: text('session_key').notNull(),
  status: text('status').default('WAITING_DELAY').notNull(), // WAITING_DELAY | COMPLETED_RELEASED | CANCELLED_ON_MERGE_OR_CHECKOUT
  delayMinutes: integer('delay_minutes').default(30).notNull(),
  totalReservedUnits: integer('total_reserved_units').default(0).notNull(),
  scheduledFor: timestamp('scheduled_for').notNull(),
  processedAt: timestamp('processed_at'),
  resultSummaryFa: text('result_summary_fa'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۲۱. جدول تنظیمات محاسبه‌گر ارسال پست، تیپاکس، درصد حاشیه، ارسال رایگان و پیک شهری مشهد (Shipping Configs - فصل ۶)
export const shippingConfigs = pgTable('shipping_configs', {
  id: serial('id').primaryKey(),
  configKey: text('config_key').notNull().unique(), // DEFAULT_LOGISTICS_POLICY
  marginPercent: integer('margin_percent').default(15).notNull(), // درصد حاشیه اضافه ادمین روی تعرفه پست/تیپاکس
  freeShippingThresholdToman: integer('free_shipping_threshold_toman')
    .default(18000000)
    .notNull(),
  postBaseToman: integer('post_base_toman').default(85000).notNull(),
  postPerKgToman: integer('post_per_kg_toman').default(24000).notNull(),
  tipaxBaseToman: integer('tipax_base_toman').default(135000).notNull(),
  tipaxPerKgToman: integer('tipax_per_kg_toman').default(32000).notNull(),
  mashhadCourierBaseToman: integer('mashhad_courier_base_toman')
    .default(75000)
    .notNull(),
  mashhadCourierPerKgToman: integer('mashhad_courier_per_kg_toman')
    .default(12000)
    .notNull(),
  mashhadCourierEnabled: boolean('mashhad_courier_enabled')
    .default(true)
    .notNull(),
  updatedByUid: text('updated_by_uid').default('SYSTEM_BOOTSTRAP').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۲۲. جدول تراکنش‌های درگاه پرداخت شاپرکی و شبیه‌ساز Callback بانکی (Payment Transactions - فصل ۶)
export const paymentTransactions = pgTable('payment_transactions', {
  id: serial('id').primaryKey(),
  transactionNumber: text('transaction_number').notNull().unique(), // e.g., SHP-1404-701
  orderNumber: text('order_number').notNull(),
  cartSessionKey: text('cart_session_key').notNull(),
  gatewayCode: text('gateway_code').notNull(), // BEHPARDAKHT_MELLAT | SAMAN_SEP | ZARINPAL
  authorityToken: text('authority_token').notNull().unique(),
  shaparakRefId: text('shaparak_ref_id'),
  destinationCityFa: text('destination_city_fa').notNull(), // مشهد | تهران | اصفهان | ...
  shippingCarrier: text('shipping_carrier').notNull(), // POST | TIPAX | MASHHAD_COURIER
  chargeableWeightGrams: integer('chargeable_weight_grams')
    .default(1000)
    .notNull(),
  baseCarrierToman: integer('base_carrier_toman').default(0).notNull(),
  marginPercentApplied: integer('margin_percent_applied').default(15).notNull(),
  marginAmountToman: integer('margin_amount_toman').default(0).notNull(),
  isFreeShippingApplied: boolean('is_free_shipping_applied')
    .default(false)
    .notNull(),
  shippingCostToman: integer('shipping_cost_toman').default(0).notNull(),
  cartPayableToman: integer('cart_payable_toman').default(0).notNull(),
  totalGatewayPayableToman: integer('total_gateway_payable_toman')
    .default(0)
    .notNull(),
  customerPhone: text('customer_phone').notNull(),
  status: text('status').default('PENDING_GATEWAY').notNull(), // PENDING_GATEWAY | VERIFIED_SUCCESS | FAILED_PRESERVED_LOCK
  createdAt: timestamp('created_at').defaultNow().notNull(),
  verifiedAt: timestamp('verified_at'),
});

// ۲۳. جدول پیامک‌های خدماتی ۳ مرحله‌ای ارسال (پست / تیپاکس / پیک مشهد) + کد امنیتی و پیامک اضطراری (Shipment SMS Logs - فصل ۶)
export const shipmentSmsLogs = pgTable('shipment_sms_logs', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull(),
  recipientPhone: text('recipient_phone').notNull(),
  shippingCarrier: text('shipping_carrier').notNull(), // POST | TIPAX | MASHHAD_COURIER
  stage: text('stage').notNull(), // STAGE_1_PREPARING | STAGE_2_DISPATCHED | STAGE_3_DELIVERED_REVIEW | EMERGENCY_DELIVERY_ALERT | RMA_SETTLED_NOTIFICATION
  patternCode: text('pattern_code').notNull(),
  trackingCode: text('tracking_code'),
  trackingUrl: text('tracking_url'),
  deliveryPinCode: text('delivery_pin_code'), // کد تحویل امنیتی ۴ رقمی برای مرسولات باارزش
  reviewInviteScheduledFor: timestamp('review_invite_scheduled_for'), // زمان‌بندی ۲۴ تا ۴۸ ساعت بعد برای لینک ثبت نظر محصول
  messageBodyFa: text('message_body_fa').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۲۴. جدول سوابق احراز هویت مقطعی (Just-in-Time) تطابق کارت/شبا، کد ملی و موبایل در api.ir (فصل ۷)
export const apiIrVerifications = pgTable('api_ir_verifications', {
  id: serial('id').primaryKey(),
  verificationCode: text('verification_code').notNull().unique(), // مثال: APIIR-1404-301
  userId: integer('user_id').references(() => users.id),
  phone: text('phone').notNull(),
  nationalCode: text('national_code').notNull(),
  cardNumber: text('card_number').notNull(),
  shebaNumber: text('sheba_number').notNull(),
  executionMode: text('execution_mode').default('SANDBOX_SIMULATOR').notNull(), // LIVE_API_IR | SANDBOX_SIMULATOR
  mobileNationalMatched: boolean('mobile_national_matched').default(false).notNull(),
  cardNationalMatched: boolean('card_national_matched').default(false).notNull(),
  isFullyVerified: boolean('is_fully_verified').default(false).notNull(),
  providerMessageFa: text('provider_message_fa').notNull(),
  verifiedAt: timestamp('verified_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
});

// ۲۵. جدول پرونده‌های ۵ مرحله‌ای مرجوعی کالا (RMA Requests - فصل ۷)
export const rmaRequests = pgTable('rma_requests', {
  id: serial('id').primaryKey(),
  rmaCode: text('rma_code').unique(), // پس از بررسی مرحله ۲ صادر می‌شود: RMA-1404-501
  orderNumber: text('order_number').notNull(),
  userId: integer('user_id').references(() => users.id),
  customerNameFa: text('customer_name_fa').notNull(),
  customerPhone: text('customer_phone').notNull(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  warehouseId: integer('warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  serialCode: text('serial_code'),
  quantity: integer('quantity').default(1).notNull(),
  refundAmountToman: integer('refund_amount_toman').notNull(),
  reasonCode: text('reason_code').notNull(), // TECHNICAL_DEFECT | WRONG_ITEM | PHYSICAL_DAMAGE | CUSTOMER_REMORSE
  shippingCostPayer: text('shipping_cost_payer').default('CUSTOMER').notNull(), // CUSTOMER | STORE_ENAMAD_EXCEPTION
  customerNoteFa: text('customer_note_fa').notNull(),
  evidenceFilesJson: jsonb('evidence_files_json')
    .$type<Array<{ titleFa: string; fileName: string; mediaType: 'IMAGE' | 'VIDEO' }>>()
    .default([])
    .notNull(),
  refundMethod: text('refund_method').default('WALLET').notNull(), // WALLET | BANK_CARD
  refundCardNumber: text('refund_card_number'),
  refundShebaNumber: text('refund_sheba_number'),
  status: text('status').default('REQUESTED').notNull(), // REQUESTED | RMA_ISSUED_AWAITING_TRACKING | SHIPPED_BY_CUSTOMER | EXPIRED_NO_TRACKING | INSPECTED_APPROVED_FOR_SETTLEMENT | SETTLED_COMPLETED | REJECTED
  returnWarehouseAddressFa: text('return_warehouse_address_fa'),
  trackingDeadlineAt: timestamp('tracking_deadline_at'), // مهلت ۷۲ ساعته برای ثبت کد رهگیری پستی توسط مشتری
  returnCarrier: text('return_carrier'), // POST | TIPAX | MASHHAD_COURIER
  returnTrackingCode: text('return_tracking_code'),
  returnReceiptRef: text('return_receipt_ref'),
  inspectionOutcome: text('inspection_outcome').default('PENDING').notNull(), // PENDING | RESTOCK_SELLABLE | DAMAGED_QUARANTINE
  inspectionNoteFa: text('inspection_note_fa'),
  apiIrVerificationId: integer('api_ir_verification_id').references(
    () => apiIrVerifications.id
  ),
  reviewedByUid: text('reviewed_by_uid'),
  inspectedByUid: text('inspected_by_uid'),
  settledByUid: text('settled_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۲۶. جدول دفتر کل تغییرناپذیر کیف پول داخلی (Wallet Transactions Ledger - فصل ۷)
export const walletTransactions = pgTable('wallet_transactions', {
  id: serial('id').primaryKey(),
  transactionNumber: text('transaction_number').notNull().unique(), // مثال: WLT-1404-901
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  txType: text('tx_type').notNull(), // RMA_REFUND_CREDIT | PURCHASE_DEBIT | WITHDRAWAL_HOLD | WITHDRAWAL_SETTLED | WITHDRAWAL_REJECTED_REFUND
  amountToman: integer('amount_toman').notNull(),
  balanceAfterToman: integer('balance_after_toman').notNull(),
  referenceCode: text('reference_code').notNull(), // شماره RMA، شماره سبد/سفارش یا کد برداشت WDR
  destinationCardNumber: text('destination_card_number'),
  destinationSheba: text('destination_sheba'),
  apiIrVerificationId: integer('api_ir_verification_id').references(
    () => apiIrVerifications.id
  ),
  status: text('status').default('COMPLETED').notNull(), // COMPLETED | PENDING_FINANCE_SETTLEMENT | REJECTED
  descriptionFa: text('description_fa').notNull(),
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// روابط جداول (Relations)
export const vendorsRelations = relations(vendors, ({ many }) => ({
  products: many(products),
  variants: many(productVariants),
  stocks: many(inventoryStocks),
  orders: many(orders),
}));

export const warehousesRelations = relations(warehouses, ({ many }) => ({
  stocks: many(inventoryStocks),
  orders: many(orders),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  vendor: one(vendors, {
    fields: [products.vendorId],
    references: [vendors.id],
  }),
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  variants: many(productVariants),
  inquiries: many(priceInquiries),
}));

export const productVariantsRelations = relations(productVariants, ({ one, many }) => ({
  product: one(products, {
    fields: [productVariants.productId],
    references: [products.id],
  }),
  vendor: one(vendors, {
    fields: [productVariants.vendorId],
    references: [vendors.id],
  }),
  stocks: many(inventoryStocks),
}));

export const inventoryStocksRelations = relations(inventoryStocks, ({ one }) => ({
  variant: one(productVariants, {
    fields: [inventoryStocks.variantId],
    references: [productVariants.id],
  }),
  warehouse: one(warehouses, {
    fields: [inventoryStocks.warehouseId],
    references: [warehouses.id],
  }),
  vendor: one(vendors, {
    fields: [inventoryStocks.vendorId],
    references: [vendors.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  vendor: one(vendors, {
    fields: [orders.vendorId],
    references: [vendors.id],
  }),
  warehouse: one(warehouses, {
    fields: [orders.warehouseId],
    references: [warehouses.id],
  }),
}));

export const authSessionsRelations = relations(authSessions, ({ one }) => ({
  user: one(users, {
    fields: [authSessions.userId],
    references: [users.id],
  }),
}));

export const priceInquiriesRelations = relations(priceInquiries, ({ one }) => ({
  product: one(products, {
    fields: [priceInquiries.productId],
    references: [products.id],
  }),
}));

export const cartSessionsRelations = relations(cartSessions, ({ one, many }) => ({
  user: one(users, {
    fields: [cartSessions.userId],
    references: [users.id],
  }),
  items: many(cartItems),
  bullmqJobs: many(bullmqReservationJobs),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  cartSession: one(cartSessions, {
    fields: [cartItems.cartSessionId],
    references: [cartSessions.id],
  }),
  variant: one(productVariants, {
    fields: [cartItems.variantId],
    references: [productVariants.id],
  }),
  warehouse: one(warehouses, {
    fields: [cartItems.warehouseId],
    references: [warehouses.id],
  }),
}));

export const rmaRequestsRelations = relations(rmaRequests, ({ one }) => ({
  user: one(users, {
    fields: [rmaRequests.userId],
    references: [users.id],
  }),
  product: one(products, {
    fields: [rmaRequests.productId],
    references: [products.id],
  }),
  variant: one(productVariants, {
    fields: [rmaRequests.variantId],
    references: [productVariants.id],
  }),
  warehouse: one(warehouses, {
    fields: [rmaRequests.warehouseId],
    references: [warehouses.id],
  }),
  apiIrVerification: one(apiIrVerifications, {
    fields: [rmaRequests.apiIrVerificationId],
    references: [apiIrVerifications.id],
  }),
}));

export const walletTransactionsRelations = relations(walletTransactions, ({ one }) => ({
  user: one(users, {
    fields: [walletTransactions.userId],
    references: [users.id],
  }),
  apiIrVerification: one(apiIrVerifications, {
    fields: [walletTransactions.apiIrVerificationId],
    references: [apiIrVerifications.id],
  }),
}));

// ۲۷. جدول قالب‌های چاپ دسته‌ای لیبل A5 و فاکتور A4 با فونت قابل تغییر توسط ادمین (فصل ۸)
export const printTemplates = pgTable('print_templates', {
  id: serial('id').primaryKey(),
  templateKey: text('template_key').notNull().unique(), // A5_SHIPPING_LABEL | A4_SALES_INVOICE
  titleFa: text('title_fa').notNull(),
  paperSize: text('paper_size').default('A5').notNull(), // A5 | A4
  fontFamily: text('font_family').default('VAZIRMATN').notNull(), // VAZIRMATN | READEX_PRO | NOTO_NASKH | TAHOMA_CLASSIC | JETBRAINS_MONO
  baseFontSizePx: integer('base_font_size_px').default(12).notNull(),
  headingFontSizePx: integer('heading_font_size_px').default(16).notNull(),
  marginMm: integer('margin_mm').default(8).notNull(),
  storeTitleFa: text('store_title_fa').notNull(),
  senderPhone: text('sender_phone').notNull(),
  senderAddressFa: text('sender_address_fa').notNull(),
  senderPostalCode: text('sender_postal_code').notNull(),
  showBarcode: boolean('show_barcode').default(true).notNull(),
  showSerialWarranty: boolean('show_serial_warranty').default(true).notNull(),
  showOrderNote: boolean('show_order_note').default(true).notNull(),
  footerNoteFa: text('footer_note_fa').notNull(),
  updatedByUid: text('updated_by_uid').default('STAFF-SUPER-01').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۲۸. جدول تاریخچه گزارش‌های Excel/PDF و چاپ دسته‌ای پنل مدیریت (فصل ۸)
export const adminReportExports = pgTable('admin_report_exports', {
  id: serial('id').primaryKey(),
  exportCode: text('export_code').notNull().unique(), // e.g., RPT-1404-801
  reportType: text('report_type').notNull(), // SALES_RANGE | LOW_STOCK | DAILY_PARCELS | BATCH_A5_LABELS | BATCH_A4_INVOICES
  exportFormat: text('export_format').notNull(), // EXCEL_XLS | CSV_UTF8 | PDF_PRINT
  jalaliDateRangeFa: text('jalali_date_range_fa').notNull(),
  recordCount: integer('record_count').default(0).notNull(),
  actorUid: text('actor_uid').notNull(),
  summaryFa: text('summary_fa').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۲۹. جدول تنظیمات لانچ، نمادهای اعتماد (اینماد/شامد)، پشتیبانی آنلاین و سیاست بکاپ خودکار (فصل ۱۰)
export const launchSiteSettings = pgTable('launch_site_settings', {
  id: serial('id').primaryKey(),
  configKey: text('config_key').notNull().unique(), // DEFAULT_LAUNCH_SETTINGS
  storeBrandFa: text('store_brand_fa').notNull(),
  supportPhone: text('support_phone').notNull(),
  supportEmail: text('support_email').notNull(),
  supportHoursFa: text('support_hours_fa').notNull(),
  storeAddressFa: text('store_address_fa').notNull(),
  storePostalCode: text('store_postal_code').notNull(),
  enamadEnabled: boolean('enamad_enabled').default(true).notNull(),
  enamadCode: text('enamad_code').notNull(),
  enamadVerifyUrl: text('enamad_verify_url').notNull(),
  enamadDomain: text('enamad_domain').notNull(),
  samandehiEnabled: boolean('samandehi_enabled').default(true).notNull(),
  samandehiCode: text('samandehi_code').notNull(),
  samandehiVerifyUrl: text('samandehi_verify_url').notNull(),
  samandehiDomain: text('samandehi_domain').notNull(),
  liveChatEnabled: boolean('live_chat_enabled').default(true).notNull(),
  liveChatGreetingFa: text('live_chat_greeting_fa').notNull(),
  whatsappEnabled: boolean('whatsapp_enabled').default(true).notNull(),
  whatsappNumber: text('whatsapp_number').notNull(),
  telegramEnabled: boolean('telegram_enabled').default(true).notNull(),
  telegramHandle: text('telegram_handle').notNull(),
  backupAutoEnabled: boolean('backup_auto_enabled').default(true).notNull(),
  backupCronLabelFa: text('backup_cron_label_fa').notNull(),
  backupRetentionDays: integer('backup_retention_days').default(14).notNull(),
  backupStorageTarget: text('backup_storage_target')
    .default('LOCAL_ENCRYPTED_VOLUME')
    .notNull(), // LOCAL_ENCRYPTED_VOLUME | S3_ENCRYPTED_ARCHIVE
  updatedByUid: text('updated_by_uid').default('STAFF-SUPER-01').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۳۰. جدول صفحات قانونی و اطلاعاتی SSR (درباره ما، تماس با ما، قوانین، حریم خصوصی، رویه مرجوعی - فصل ۱۰)
export const legalPages = pgTable('legal_pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(), // about | contact | terms | privacy | return-policy
  titleFa: text('title_fa').notNull(),
  subtitleFa: text('subtitle_fa').notNull(),
  seoDescriptionFa: text('seo_description_fa').notNull(),
  effectiveDateFa: text('effective_date_fa').notNull(),
  sectionsJson: jsonb('sections_json')
    .$type<
      Array<{
        headingFa: string;
        bodyFa: string;
        highlightsFa?: string[];
      }>
    >()
    .default([])
    .notNull(),
  updatedByUid: text('updated_by_uid').default('STAFF-SUPER-01').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۳۱. جدول نسخه‌های پشتیبان رمزنگاری‌شده AES-256-GCM همراه با SHA-256 (فصل ۱۰)
export const backupSnapshots = pgTable('backup_snapshots', {
  id: serial('id').primaryKey(),
  backupCode: text('backup_code').notNull().unique(), // e.g., BKP-1404-1001
  storageTarget: text('storage_target')
    .default('LOCAL_ENCRYPTED_VOLUME')
    .notNull(),
  encryptionAlgorithm: text('encryption_algorithm')
    .default('AES-256-GCM')
    .notNull(),
  ivHex: text('iv_hex').notNull(),
  authTagHex: text('auth_tag_hex').notNull(),
  sha256Checksum: text('sha256_checksum').notNull(),
  relativeFileName: text('relative_file_name').notNull(),
  sizeBytes: integer('size_bytes').default(0).notNull(),
  tableCountsJson: jsonb('table_counts_json')
    .$type<Record<string, number>>()
    .default({})
    .notNull(),
  triggerSource: text('trigger_source').default('MANUAL').notNull(), // MANUAL | SCHEDULED
  status: text('status').default('VERIFIED').notNull(), // VERIFIED | FAILED
  notesFa: text('notes_fa').notNull(),
  createdByUid: text('created_by_uid').notNull(),
  lastVerifiedAt: timestamp('last_verified_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۳۲. جدول سوابق تست هم‌زمانی اتمیک موجودی (SELECT FOR UPDATE Concurrency Tests - فصل ۱۰)
export const concurrencyTestRuns = pgTable('concurrency_test_runs', {
  id: serial('id').primaryKey(),
  runCode: text('run_code').notNull().unique(), // e.g., LOAD-1404-901
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  warehouseId: integer('warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  sku: text('sku').notNull(),
  warehouseNameFa: text('warehouse_name_fa').notNull(),
  concurrentBuyers: integer('concurrent_buyers').default(10).notNull(),
  initialSellable: integer('initial_sellable').default(0).notNull(),
  grantedCount: integer('granted_count').default(0).notNull(),
  rejectedCount: integer('rejected_count').default(0).notNull(),
  oversellCount: integer('oversell_count').default(0).notNull(),
  avgLatencyMs: integer('avg_latency_ms').default(0).notNull(),
  peakLatencyMs: integer('peak_latency_ms').default(0).notNull(),
  status: text('status').default('PASSED_ZERO_OVERSELL').notNull(),
  traceSummaryJson: jsonb('trace_summary_json')
    .$type<
      Array<{
        workerIndex: number;
        outcome: 'GRANTED' | 'REJECTED_OUT_OF_STOCK';
        durationMs: number;
      }>
    >()
    .default([])
    .notNull(),
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۳۳. جدول پیام‌های پشتیبانی آنلاین و فرم تماس با ما (Support Inquiries - فصل ۱۰)
export const supportInquiries = pgTable('support_inquiries', {
  id: serial('id').primaryKey(),
  ticketCode: text('ticket_code').notNull().unique(), // e.g., SUP-1404-401
  customerNameFa: text('customer_name_fa').notNull(),
  customerPhone: text('customer_phone').notNull(),
  channel: text('channel').default('CONTACT_FORM').notNull(), // CONTACT_FORM | LIVE_CHAT_WIDGET | WHATSAPP_CALLBACK
  subjectFa: text('subject_fa').notNull(),
  messageFa: text('message_fa').notNull(),
  status: text('status').default('OPEN').notNull(), // OPEN | IN_PROGRESS | RESOLVED
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۳۴. جدول تنظیمات فید نرخ دلار API و بازه زمان‌بندی بروزرسانی قیمت‌های ارزی (فصل ۱۲)
export const accountingFxFeedConfigs = pgTable('accounting_fx_feed_configs', {
  id: serial('id').primaryKey(),
  configKey: text('config_key').notNull().unique(), // DEFAULT_USD_FX_FEED
  usdRateToman: integer('usd_rate_toman').default(82500).notNull(),
  rateSource: text('rate_source').default('API_LIVE_FEED').notNull(), // API_LIVE_FEED | MANUAL_OVERRIDE
  providerLabelFa: text('provider_label_fa').notNull(),
  autoSyncEnabled: boolean('auto_sync_enabled').default(true).notNull(),
  syncIntervalMinutes: integer('sync_interval_minutes').default(60).notNull(), // 15 | 60 | 240 | 1440
  roundingStepToman: integer('rounding_step_toman').default(10000).notNull(),
  lastSyncedAt: timestamp('last_synced_at').defaultNow().notNull(),
  nextSyncAt: timestamp('next_sync_at').defaultNow().notNull(),
  updatedByUid: text('updated_by_uid').default('STAFF-SUPER-01').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۳۵. جدول قواعد قیمت‌گذاری اختیاری هر تنوع کالا: ثابت دستی تومانی یا پایه تومانی + فاکتور نرخ دلار API (فصل ۱۲)
export const accountingVariantPricingRules = pgTable(
  'accounting_variant_pricing_rules',
  {
    id: serial('id').primaryKey(),
    variantId: integer('variant_id')
      .references(() => productVariants.id)
      .notNull()
      .unique(),
    sku: text('sku').notNull(),
    titleFa: text('title_fa').notNull(),
    pricingMode: text('pricing_mode').default('FIXED_TOMAN').notNull(), // FIXED_TOMAN | BASE_PLUS_USD_FACTOR
    fixedOrBaseToman: integer('fixed_or_base_toman').default(0).notNull(),
    usdFactorCents: integer('usd_factor_cents').default(0).notNull(), // مثال: 12050 = 120.50 دلار
    replacementUsdFactorCents: integer('replacement_usd_factor_cents')
      .default(0)
      .notNull(),
    floorMarginPercent: integer('floor_margin_percent').default(12).notNull(),
    computedPriceToman: integer('computed_price_toman').default(0).notNull(),
    computedReplacementCostToman: integer('computed_replacement_cost_toman')
      .default(0)
      .notNull(),
    updatedByUid: text('updated_by_uid').default('STAFF-SUPER-01').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  }
);

// ۳۶. جدول اسناد خرید و ورود بار برای محاسبه میانگین موزون متحرک و بهای تمام‌شده سریال‌ها (فصل ۱۲)
export const accountingCostReceipts = pgTable('accounting_cost_receipts', {
  id: serial('id').primaryKey(),
  receiptCode: text('receipt_code').notNull().unique(), // e.g., PUR-1404-201
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  warehouseId: integer('warehouse_id')
    .references(() => warehouses.id)
    .notNull(),
  sku: text('sku').notNull(),
  titleFa: text('title_fa').notNull(),
  warehouseNameFa: text('warehouse_name_fa').notNull(),
  costingMethod: text('costing_method').default('WEIGHTED_AVERAGE').notNull(), // SERIAL_SPECIFIC | WEIGHTED_AVERAGE
  quantity: integer('quantity').default(1).notNull(),
  unitPurchaseToman: integer('unit_purchase_toman').notNull(),
  landedOverheadPerUnitToman: integer('landed_overhead_per_unit_toman')
    .default(0)
    .notNull(),
  unitLandedCostToman: integer('unit_landed_cost_toman').notNull(),
  previousWeightedAvgToman: integer('previous_weighted_avg_toman').notNull(),
  newWeightedAvgToman: integer('new_weighted_avg_toman').notNull(),
  replacementCostToman: integer('replacement_cost_toman').notNull(),
  batchOrSerialListFa: text('batch_or_serial_list_fa').notNull(),
  supplierNameFa: text('supplier_name_fa').notNull(),
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۳۷. جدول هزینه‌های سربار عملیاتی و ثابت ماهانه (Overhead Expenses - فصل ۱۲)
export const accountingOverheadExpenses = pgTable(
  'accounting_overhead_expenses',
  {
    id: serial('id').primaryKey(),
    expenseCode: text('expense_code').notNull().unique(), // e.g., OVH-1404-301
    titleFa: text('title_fa').notNull(),
    category: text('category').notNull(), // WAREHOUSE_RENT | STAFF_PAYROLL | PACKAGING_MATERIALS | MARKETING_ADS | UTILITIES_OPS
    warehouseId: integer('warehouse_id').references(() => warehouses.id),
    amountToman: integer('amount_toman').notNull(),
    allocationMethod: text('allocation_method')
      .default('REVENUE_SHARE_PRO_RATA')
      .notNull(), // REVENUE_SHARE_PRO_RATA | PER_ORDER_FIXED
    jalaliPeriodFa: text('jalali_period_fa').notNull(),
    notesFa: text('notes_fa').default('').notNull(),
    actorUid: text('actor_uid').notNull(),
    incurredAt: timestamp('incurred_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  }
);

// ۳۸. جدول قواعد کمیسیون کانال‌های فروش و کسورات مستقیم بسته‌بندی/درگاه (Channel Rules - فصل ۱۲)
export const accountingChannelRules = pgTable('accounting_channel_rules', {
  id: serial('id').primaryKey(),
  channelCode: text('channel_code').notNull().unique(), // WEBSITE | DIGIKALA | BASALAM | B2B_PARTNER
  titleFa: text('title_fa').notNull(),
  commissionPercentTenths: integer('commission_percent_tenths')
    .default(0)
    .notNull(), // مثال: 85 = 8.5%
  packagingCostPerOrderToman: integer('packaging_cost_per_order_toman')
    .default(65000)
    .notNull(),
  shippingSubsidyOrDiffToman: integer('shipping_subsidy_or_diff_toman')
    .default(0)
    .notNull(),
  paymentGatewayFeePercentTenths: integer('payment_gateway_fee_percent_tenths')
    .default(10)
    .notNull(), // مثال: 10 = 1.0%
  updatedByUid: text('updated_by_uid').default('STAFF-SUPER-01').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۳۹. جدول دفتر سود و زیان تفکیکی سفارش‌ها با تحلیل توهم سود ارزی (Order Profit Ledgers - فصل ۱۲)
export const accountingOrderProfitLedgers = pgTable(
  'accounting_order_profit_ledgers',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    salesChannel: text('sales_channel').default('WEBSITE').notNull(),
    warehouseId: integer('warehouse_id')
      .references(() => warehouses.id)
      .notNull(),
    warehouseNameFa: text('warehouse_name_fa').notNull(),
    costingMethod: text('costing_method').default('WEIGHTED_AVERAGE').notNull(), // SERIAL_SPECIFIC | WEIGHTED_AVERAGE | HYBRID_MIXED
    grossRevenueToman: integer('gross_revenue_toman').notNull(),
    discountToman: integer('discount_toman').default(0).notNull(),
    netRevenueToman: integer('net_revenue_toman').notNull(),
    accountingCogsToman: integer('accounting_cogs_toman').notNull(),
    replacementCogsToman: integer('replacement_cogs_toman').notNull(),
    channelCommissionToman: integer('channel_commission_toman')
      .default(0)
      .notNull(),
    packagingAndGatewayToman: integer('packaging_and_gateway_toman')
      .default(0)
      .notNull(),
    allocatedFixedOverheadToman: integer('allocated_fixed_overhead_toman')
      .default(0)
      .notNull(),
    nominalNetProfitToman: integer('nominal_net_profit_toman').notNull(),
    realReplacementNetProfitToman: integer(
      'real_replacement_net_profit_toman'
    ).notNull(),
    inflationIllusionGapToman: integer('inflation_illusion_gap_toman').notNull(),
    realNetMarginPercentTenths: integer('real_net_margin_percent_tenths')
      .default(0)
      .notNull(),
    profitStatus: text('profit_status').default('PROFITABLE_REAL').notNull(), // PROFITABLE_REAL | INFLATION_ILLUSION_WARNING | NET_LOSS
    orderCreatedAt: timestamp('order_created_at').defaultNow().notNull(),
    recalculatedAt: timestamp('recalculated_at').defaultNow().notNull(),
  }
);
