import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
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
  passwordHash: text('password_hash'),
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
  // Hierarchy and display metadata are persisted so category editing survives deploys.
  parentSlug: text('parent_slug'),
  iconKey: text('icon_key').default('grid').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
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

// ============================================================================
// جداول فصل ۹: نظرات چندمعیاره خریدار واقعی، پرسش‌وپاسخ و مجله سئو (Storefront & SEO)
// ============================================================================

// ۴۰. جدول نظرات و امتیازهای چندمعیاره محصولات (Product Reviews - فصل ۹)
export const productReviews = pgTable('product_reviews', {
  id: serial('id').primaryKey(),
  reviewCode: text('review_code').notNull().unique(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  authorNameFa: text('author_name_fa').notNull(),
  authorPhone: text('author_phone'),
  isVerifiedBuyer: boolean('is_verified_buyer').default(false).notNull(),
  overallRating: integer('overall_rating').notNull(),
  buildQualityRating: integer('build_quality_rating').notNull(),
  valueForMoneyRating: integer('value_for_money_rating').notNull(),
  ergonomicsDurabilityRating: integer('ergonomics_durability_rating').notNull(),
  titleFa: text('title_fa').notNull(),
  bodyFa: text('body_fa').notNull(),
  prosJson: jsonb('pros_json').$type<string[]>().default([]).notNull(),
  consJson: jsonb('cons_json').$type<string[]>().default([]).notNull(),
  helpfulCount: integer('helpful_count').default(0).notNull(),
  status: text('status').default('PENDING').notNull(), // PENDING | APPROVED | REJECTED
  moderatedByUid: text('moderated_by_uid'),
  moderationNoteFa: text('moderation_note_fa'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۴۱. جدول پرسش‌وپاسخ فنی مشتریان روی صفحه محصول (Product Questions - فصل ۹)
export const productQuestions = pgTable('product_questions', {
  id: serial('id').primaryKey(),
  questionCode: text('question_code').notNull().unique(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  askerNameFa: text('asker_name_fa').notNull(),
  questionFa: text('question_fa').notNull(),
  answerFa: text('answer_fa'),
  answeredByNameFa: text('answered_by_name_fa'),
  answeredByUid: text('answered_by_uid'),
  status: text('status').default('PENDING').notNull(), // PENDING | APPROVED | REJECTED
  answeredAt: timestamp('answered_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۴۲. جدول مقالات تخصصی مجله سئو و راهنمای خرید (Blog Posts - فصل ۹)
export const blogPosts = pgTable('blog_posts', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  titleFa: text('title_fa').notNull(),
  categoryFa: text('category_fa').notNull(),
  excerptFa: text('excerpt_fa').notNull(),
  contentParagraphsJson: jsonb('content_paragraphs_json')
    .$type<string[]>()
    .default([])
    .notNull(),
  metaTitleFa: text('meta_title_fa').notNull(),
  metaDescriptionFa: text('meta_description_fa').notNull(),
  focusKeywordFa: text('focus_keyword_fa').notNull(),
  readingTimeMinutes: integer('reading_time_minutes').default(5).notNull(),
  relatedProductIdsJson: jsonb('related_product_ids_json')
    .$type<number[]>()
    .default([])
    .notNull(),
  authorNameFa: text('author_name_fa').notNull(),
  authorUid: text('author_uid').notNull(),
  status: text('status').default('PUBLISHED').notNull(), // DRAFT | PUBLISHED
  publishedAt: timestamp('published_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ============================================================================
// جداول فصل ۱۱: موتور قیمت‌گذاری ارزی، قفل سخت کف سود و ربات تلگرام (Pricing Engine)
// ============================================================================

// ۴۳. جدول نرخ ارزهای فعال (USD, EUR, AED, CNY - فصل ۱۱)
export const currencyExchangeRates = pgTable('currency_exchange_rates', {
  id: serial('id').primaryKey(),
  currencyCode: text('currency_code').notNull().unique(), // USD | EUR | AED | CNY
  titleFa: text('title_fa').notNull(),
  rateToman: integer('rate_toman').notNull(),
  previousRateToman: integer('previous_rate_toman').notNull(),
  safetyBufferPercent: doublePrecision('safety_buffer_percent')
    .default(1.5)
    .notNull(),
  sourceMode: text('source_mode').default('MANUAL_OVERRIDE').notNull(), // API_SYNC | MANUAL_OVERRIDE
  providerLabelFa: text('provider_label_fa').notNull(),
  updatedByUid: text('updated_by_uid').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۴۴. جدول تاریخچه نوسانات نرخ ارز (Currency Rate History - فصل ۱۱)
export const currencyRateHistory = pgTable('currency_rate_history', {
  id: serial('id').primaryKey(),
  currencyCode: text('currency_code').notNull(),
  previousRateToman: integer('previous_rate_toman').notNull(),
  newRateToman: integer('new_rate_toman').notNull(),
  deltaPercent: doublePrecision('delta_percent').default(0).notNull(),
  sourceMode: text('source_mode').notNull(), // API_SYNC | MANUAL_OVERRIDE
  noteFa: text('note_fa').notNull(),
  actorUid: text('actor_uid').notNull(),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});

// ۴۵. جدول قوانین رندسازی و قفل سخت کف سود (Pricing Engine Rules - فصل ۱۱)
export const pricingEngineRules = pgTable('pricing_engine_rules', {
  id: serial('id').primaryKey(),
  ruleKey: text('rule_key').notNull().unique(),
  roundingStepToman: integer('rounding_step_toman').default(50000).notNull(),
  roundingStrategy: text('rounding_strategy').default('CEIL_STEP').notNull(), // CEIL_STEP | NEAREST_STEP | CHARM_990
  enforceHardFloorLock: boolean('enforce_hard_floor_lock').default(true).notNull(),
  costBasisMode: text('cost_basis_mode')
    .default('MAX_OF_WEIGHTED_AND_REPLACEMENT')
    .notNull(),
  maxPriceJumpWarnPercent: integer('max_price_jump_warn_percent')
    .default(25)
    .notNull(),
  b2bDiscountPercent: integer('b2b_discount_percent').default(10).notNull(),
  allowedTelegramChatIdsJson: jsonb('allowed_telegram_chat_ids_json')
    .$type<string[]>()
    .default([])
    .notNull(),
  telegramBotUsername: text('telegram_bot_username')
    .default('FooladGhollehPricingBot')
    .notNull(),
  updatedByUid: text('updated_by_uid').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۴۶. جدول پیش‌نویس‌های به‌روزرسانی دسته‌ای قیمت (Price Update Drafts - فصل ۱۱)
export const priceUpdateDrafts = pgTable('price_update_drafts', {
  id: serial('id').primaryKey(),
  draftCode: text('draft_code').notNull().unique(),
  sourceType: text('source_type').notNull(), // CURRENCY_RECALC | EXCEL_UPLOAD | TELEGRAM_BOT
  titleFa: text('title_fa').notNull(),
  sourceDetailFa: text('source_detail_fa').notNull(),
  currencyCode: text('currency_code'),
  appliedRateToman: integer('applied_rate_toman'),
  roundingStrategySnapshot: text('rounding_strategy_snapshot').notNull(),
  roundingStepSnapshot: integer('rounding_step_snapshot').notNull(),
  totalItemsCount: integer('total_items_count').default(0).notNull(),
  matchedItemsCount: integer('matched_items_count').default(0).notNull(),
  unmatchedSkusJson: jsonb('unmatched_skus_json')
    .$type<string[]>()
    .default([])
    .notNull(),
  floorViolationCount: integer('floor_violation_count').default(0).notNull(),
  jumpWarningCount: integer('jump_warning_count').default(0).notNull(),
  status: text('status').default('PENDING_APPROVAL').notNull(), // PENDING_APPROVAL | APPROVED_PUBLISHED | REJECTED
  createdByUid: text('created_by_uid').notNull(),
  reviewedByUid: text('reviewed_by_uid'),
  reviewNoteFa: text('review_note_fa'),
  publishedAt: timestamp('published_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۴۷. جدول اقلام پیش‌نویس قیمت‌گذاری با محاسبه کف سود (Price Update Draft Items - فصل ۱۱)
export const priceUpdateDraftItems = pgTable('price_update_draft_items', {
  id: serial('id').primaryKey(),
  draftId: integer('draft_id')
    .references(() => priceUpdateDrafts.id)
    .notNull(),
  variantId: integer('variant_id').notNull(),
  productId: integer('product_id').notNull(),
  sku: text('sku').notNull(),
  productTitleFa: text('product_title_fa').notNull(),
  variantLabelFa: text('variant_label_fa').notNull(),
  currencyCode: text('currency_code').notNull(),
  oldPriceToman: integer('old_price_toman').notNull(),
  rawComputedPriceToman: integer('raw_computed_price_toman').notNull(),
  proposedPriceToman: integer('proposed_price_toman').notNull(),
  proposedB2bPriceToman: integer('proposed_b2b_price_toman').notNull(),
  proposedReplacementCostToman: integer('proposed_replacement_cost_toman').notNull(),
  costBasisToman: integer('cost_basis_toman').notNull(),
  floorMarginPercent: integer('floor_margin_percent').notNull(),
  minAllowedPriceToman: integer('min_allowed_price_toman').notNull(),
  computedMarginPercent: doublePrecision('computed_margin_percent').notNull(),
  priceChangePercent: doublePrecision('price_change_percent').notNull(),
  isFloorViolation: boolean('is_floor_violation').default(false).notNull(),
  isJumpWarning: boolean('is_jump_warning').default(false).notNull(),
  isSelectedForPublish: boolean('is_selected_for_publish').default(true).notNull(),
  validationNoteFa: text('validation_note_fa').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۴۸. جدول لاگ دریافت فایل‌های لیست قیمت از ربات تلگرام (Telegram Pricing Ingestions - فصل ۱۱)
export const telegramPricingIngestions = pgTable('telegram_pricing_ingestions', {
  id: serial('id').primaryKey(),
  ingestionCode: text('ingestion_code').notNull().unique(),
  telegramChatId: text('telegram_chat_id').notNull(),
  senderNameFa: text('sender_name_fa').notNull(),
  payloadKind: text('payload_kind').notNull(), // CSV_DOCUMENT | TEXT_LIST | XLSX_DOCUMENT
  fileName: text('file_name'),
  rawLinesCount: integer('raw_lines_count').default(0).notNull(),
  matchedCount: integer('matched_count').default(0).notNull(),
  unmatchedCount: integer('unmatched_count').default(0).notNull(),
  draftId: integer('draft_id').references(() => priceUpdateDrafts.id),
  draftCode: text('draft_code'),
  status: text('status').notNull(), // DRAFT_CREATED | REJECTED_UNAUTHORIZED | PARSE_ERROR
  summaryFa: text('summary_fa').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// جداول فصل ۱۳: همگام‌سازی دوطرفه دیجی‌کالا و باسلام (Marketplace Sync & Settlement)
// ============================================================================

// ۴۹. جدول تنظیمات کانال‌های فروش مارکت‌پلیس (دیجی‌کالا و باسلام - فصل ۱۳)
export const marketplaceChannelConfigs = pgTable('marketplace_channel_configs', {
  id: serial('id').primaryKey(),
  channelCode: text('channel_code').notNull().unique(), // DIGIKALA | BASALAM
  titleFa: text('title_fa').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  autoSyncEnabled: boolean('auto_sync_enabled').default(true).notNull(),
  syncIntervalMinutes: integer('sync_interval_minutes').default(10).notNull(),
  commissionPercentTenths: integer('commission_percent_tenths')
    .default(120)
    .notNull(),
  extraPackAndShipToman: integer('extra_pack_and_ship_toman')
    .default(45000)
    .notNull(),
  safetyBufferUnits: integer('safety_buffer_units').default(2).notNull(),
  roundingStepToman: integer('rounding_step_toman').default(50000).notNull(),
  floorMarginPercent: integer('floor_margin_percent').default(15).notNull(),
  lastSyncAt: timestamp('last_sync_at').defaultNow().notNull(),
  updatedByUid: text('updated_by_uid').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۵۰. جدول نگاشت تنوع کالا به آگهی دیجی‌کالا و غرفه باسلام (Product Mappings - فصل ۱۳)
export const marketplaceProductMappings = pgTable('marketplace_product_mappings', {
  id: serial('id').primaryKey(),
  channelCode: text('channel_code').notNull(), // DIGIKALA | BASALAM
  variantId: integer('variant_id').notNull(),
  sku: text('sku').notNull(),
  titleFa: text('title_fa').notNull(),
  externalListingId: text('external_listing_id').notNull(),
  syncEnabled: boolean('sync_enabled').default(true).notNull(),
  pricingStrategy: text('pricing_strategy')
    .default('AUTO_COMMISSION_GROSS_UP')
    .notNull(), // AUTO_COMMISSION_GROSS_UP | MANUAL_OVERRIDE
  manualPriceToman: integer('manual_price_toman').default(0).notNull(),
  commissionOverrideTenths: integer('commission_override_tenths'),
  publishedPriceToman: integer('published_price_toman').notNull(),
  publishedStock: integer('published_stock').default(0).notNull(),
  lastSyncedAt: timestamp('last_synced_at').defaultNow().notNull(),
  syncStatus: text('sync_status').default('SYNCED').notNull(), // SYNCED | PENDING | ERROR
  updatedByUid: text('updated_by_uid').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۵۱. جدول سفارش‌های ورودی از دیجی‌کالا و باسلام با کلید یکتای جلوگیری از کسر تکراری (Marketplace Orders - فصل ۱۳)
export const marketplaceOrders = pgTable('marketplace_orders', {
  id: serial('id').primaryKey(),
  externalOrderCode: text('external_order_code').notNull().unique(),
  internalOrderNumber: text('internal_order_number').notNull(),
  channelCode: text('channel_code').notNull(), // DIGIKALA | BASALAM
  variantId: integer('variant_id').notNull(),
  sku: text('sku').notNull(),
  productTitleFa: text('product_title_fa').notNull(),
  quantity: integer('quantity').notNull(),
  warehouseId: integer('warehouse_id').notNull(),
  warehouseNameFa: text('warehouse_name_fa').notNull(),
  customerNameFa: text('customer_name_fa').notNull(),
  destinationCityFa: text('destination_city_fa').notNull(),
  grossAmountToman: integer('gross_amount_toman').notNull(),
  expectedCommissionToman: integer('expected_commission_toman').notNull(),
  expectedShippingFeeToman: integer('expected_shipping_fee_toman').notNull(),
  stockDeductedAtomically: boolean('stock_deducted_atomically')
    .default(true)
    .notNull(),
  fulfillmentStatus: text('fulfillment_status').default('NEW_INBOUND').notNull(),
  trackingCode: text('tracking_code'),
  orderedAt: timestamp('ordered_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۵۲. جدول مغایرت‌گیری تسویه‌حساب دوره‌ای مارکت‌پلیس‌ها (Settlement Items - فصل ۱۳)
export const marketplaceSettlementItems = pgTable('marketplace_settlement_items', {
  id: serial('id').primaryKey(),
  settlementBatchCode: text('settlement_batch_code').notNull(),
  channelCode: text('channel_code').notNull(), // DIGIKALA | BASALAM
  externalOrderCode: text('external_order_code').notNull(),
  jalaliPeriodFa: text('jalali_period_fa').notNull(),
  grossSaleToman: integer('gross_sale_toman').notNull(),
  expectedCommissionToman: integer('expected_commission_toman').notNull(),
  expectedShippingAndFeesToman: integer('expected_shipping_and_fees_toman').notNull(),
  expectedNetPayoutToman: integer('expected_net_payout_toman').notNull(),
  actualCommissionDeductedToman: integer('actual_commission_deducted_toman').notNull(),
  actualPenaltyOrExtraFeeToman: integer('actual_penalty_or_extra_fee_toman')
    .default(0)
    .notNull(),
  actualPaidToman: integer('actual_paid_toman').notNull(),
  discrepancyToman: integer('discrepancy_toman').notNull(),
  reconciliationStatus: text('reconciliation_status').notNull(), // MATCHED | COMMISSION_OVERCHARGED | PENALTY_DEDUCTED | PENDING_SETTLEMENT
  discrepancyNoteFa: text('discrepancy_note_fa').notNull(),
  actorUid: text('actor_uid').notNull(),
  settledAt: timestamp('settled_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۵۳. جدول لاگ همگام‌سازی قیمت، موجودی و سفارش‌های کانال‌های فروش (Marketplace Sync Logs - فصل ۱۳)
export const marketplaceSyncLogs = pgTable('marketplace_sync_logs', {
  id: serial('id').primaryKey(),
  syncCode: text('sync_code').notNull().unique(),
  channelCode: text('channel_code').notNull(), // DIGIKALA | BASALAM
  direction: text('direction').notNull(), // OUTBOUND_PRICE_STOCK | INBOUND_ORDER | SETTLEMENT_RECONCILE
  executionMode: text('execution_mode').notNull(), // LIVE_API | SANDBOX_SIMULATION
  status: text('status').notNull(), // SUCCESS | PARTIAL | FAILED
  affectedCount: integer('affected_count').default(0).notNull(),
  summaryFa: text('summary_fa').notNull(),
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// جداول فصل ۱۴: فروش همکاری B2B، قیمت پلکانی، بسته‌های ترکیبی (Bundle/Kit) و درگاه‌های BNPL
// ============================================================================

// ۵۴. جدول همکاران تجاری و مشتریان عمده B2B (Partners - فصل ۱۴)
export const b2bPartners = pgTable('b2b_partners', {
  id: serial('id').primaryKey(),
  partnerCode: text('partner_code').notNull().unique(),
  companyNameFa: text('company_name_fa').notNull(),
  contactNameFa: text('contact_name_fa').notNull(),
  mobilePhone: text('mobile_phone').notNull(),
  nationalId: text('national_id').notNull(),
  economicCode: text('economic_code').default('').notNull(),
  shebaNumber: text('sheba_number').notNull(),
  guildLicenseCode: text('guild_license_code').default('').notNull(),
  tierLevel: text('tier_level').default('BRONZE').notNull(), // BRONZE | SILVER | GOLD
  verificationStatus: text('verification_status').default('PENDING').notNull(), // PENDING | APPROVED | SUSPENDED
  creditLimitToman: integer('credit_limit_toman').default(0).notNull(),
  creditUsedToman: integer('credit_used_toman').default(0).notNull(),
  creditTermDays: integer('credit_term_days').default(30).notNull(),
  notesFa: text('notes_fa').default('').notNull(),
  verifiedByUid: text('verified_by_uid'),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۵۵. جدول پله‌های قیمت‌گذاری عمده بر اساس تعداد (B2B Price Tiers - فصل ۱۴)
export const b2bPriceTiers = pgTable('b2b_price_tiers', {
  id: serial('id').primaryKey(),
  variantId: integer('variant_id').notNull(),
  sku: text('sku').notNull(),
  productTitleFa: text('product_title_fa').notNull(),
  minQty: integer('min_qty').notNull(),
  maxQty: integer('max_qty'),
  discountPercentTenths: integer('discount_percent_tenths').default(50).notNull(), // e.g., 50 => 5.0%
  overrideUnitPriceToman: integer('override_unit_price_toman').default(0).notNull(),
  floorMarginPercent: integer('floor_margin_percent').default(10).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  updatedByUid: text('updated_by_uid').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۵۶. جدول پیش‌فاکتورهای رسمی B2B (Proforma Invoices - فصل ۱۴)
export const b2bProformaInvoices = pgTable('b2b_proforma_invoices', {
  id: serial('id').primaryKey(),
  proformaCode: text('proforma_code').notNull().unique(),
  partnerId: integer('partner_id')
    .references(() => b2bPartners.id)
    .notNull(),
  partnerCode: text('partner_code').notNull(),
  companyNameFa: text('company_name_fa').notNull(),
  itemsJson: jsonb('items_json')
    .$type<
      Array<{
        variantId: number;
        sku: string;
        titleFa: string;
        qty: number;
        retailUnitPriceToman: number;
        wholesaleUnitPriceToman: number;
        discountPercent: number;
        lineTotalToman: number;
      }>
    >()
    .default([])
    .notNull(),
  subtotalRetailToman: integer('subtotal_retail_toman').notNull(),
  totalWholesaleToman: integer('total_wholesale_toman').notNull(),
  totalDiscountToman: integer('total_discount_toman').notNull(),
  paymentMode: text('payment_mode').default('INTERNAL_B2B_CREDIT').notNull(), // CASH_TRANSFER | INTERNAL_B2B_CREDIT | BNPL_INSTALLMENT
  status: text('status').default('ISSUED').notNull(), // DRAFT | ISSUED | CONVERTED_TO_ORDER | EXPIRED
  validUntilJalaliFa: text('valid_until_jalali_fa').notNull(),
  notesFa: text('notes_fa').default('').notNull(),
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۵۷. جدول بسته‌های ترکیبی و کیت‌های محصول (Product Bundles - فصل ۱۴)
export const productBundles = pgTable('product_bundles', {
  id: serial('id').primaryKey(),
  bundleCode: text('bundle_code').notNull().unique(),
  slug: text('slug').notNull().unique(),
  titleFa: text('title_fa').notNull(),
  categoryFa: text('category_fa').notNull(),
  descriptionFa: text('description_fa').notNull(),
  pricingMode: text('pricing_mode').default('SUM_MINUS_PERCENT').notNull(), // SUM_MINUS_PERCENT | FIXED_BUNDLE_PRICE
  bundleDiscountPercentTenths: integer('bundle_discount_percent_tenths')
    .default(80)
    .notNull(),
  fixedBundlePriceToman: integer('fixed_bundle_price_toman').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۵۸. جدول اقلام تشکیل‌دهنده هر بسته ترکیبی (Product Bundle Items - فصل ۱۴)
export const productBundleItems = pgTable('product_bundle_items', {
  id: serial('id').primaryKey(),
  bundleId: integer('bundle_id')
    .references(() => productBundles.id)
    .notNull(),
  variantId: integer('variant_id').notNull(),
  sku: text('sku').notNull(),
  titleFa: text('title_fa').notNull(),
  qtyPerBundle: integer('qty_per_bundle').default(1).notNull(),
  unitRetailPriceToman: integer('unit_retail_price_toman').notNull(),
  replacementCostToman: integer('replacement_cost_toman').notNull(),
});

// ۵۹. جدول تراکنش‌های اعتباری BNPL و خط اعتبار داخلی B2B (BNPL & Credit Transactions - فصل ۱۴)
export const bnplCreditTransactions = pgTable('bnpl_credit_transactions', {
  id: serial('id').primaryKey(),
  txCode: text('tx_code').notNull().unique(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  referenceCode: text('reference_code').notNull(),
  partnerId: integer('partner_id'),
  partnerCode: text('partner_code'),
  customerNameFa: text('customer_name_fa').notNull(),
  gatewayCode: text('gateway_code').notNull(), // SNAPP_PAY | TARA | DIGIPAY | INTERNAL_B2B_CREDIT
  totalAmountToman: integer('total_amount_toman').notNull(),
  downPaymentToman: integer('down_payment_toman').default(0).notNull(),
  financedAmountToman: integer('financed_amount_toman').notNull(),
  installmentsCount: integer('installments_count').default(4).notNull(),
  feePercentTenths: integer('fee_percent_tenths').default(0).notNull(),
  feeAmountToman: integer('fee_amount_toman').default(0).notNull(),
  monthlyInstallmentToman: integer('monthly_installment_toman').notNull(),
  status: text('status').default('APPROVED_ACTIVE').notNull(), // PENDING_GATEWAY | APPROVED_ACTIVE | SETTLED | CANCELLED
  gatewayRefCode: text('gateway_ref_code').notNull(),
  executionMode: text('execution_mode').default('SANDBOX_SIMULATION').notNull(), // LIVE_API | SANDBOX_SIMULATION
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۶۰. جدول اقساط سررسید اعتباری B2B و BNPL (Credit Installments - فصل ۱۴)
export const b2bCreditInstallments = pgTable('b2b_credit_installments', {
  id: serial('id').primaryKey(),
  installmentCode: text('installment_code').notNull().unique(),
  txId: integer('tx_id')
    .references(() => bnplCreditTransactions.id)
    .notNull(),
  txCode: text('tx_code').notNull(),
  partnerId: integer('partner_id'),
  partnerCode: text('partner_code'),
  installmentNumber: integer('installment_number').notNull(),
  dueDateJalaliFa: text('due_date_jalali_fa').notNull(),
  amountToman: integer('amount_toman').notNull(),
  status: text('status').default('UPCOMING').notNull(), // UPCOMING | PAID | OVERDUE
  paidAt: timestamp('paid_at'),
  settledByUid: text('settled_by_uid'),
});

// ============================================================================
// جداول فصل ۱۵: تحلیل RFM، باشگاه مشتریان، پیامک خودکار، خبرم کن، Mini-CRM و صفحه‌ساز
// ============================================================================

// ۶۱. جدول پروفایل مشتریان و سگمنت RFM (CRM Customer Profiles - فصل ۱۵)
export const crmCustomerProfiles = pgTable('crm_customer_profiles', {
  id: serial('id').primaryKey(),
  customerCode: text('customer_code').notNull().unique(),
  fullNameFa: text('full_name_fa').notNull(),
  mobilePhone: text('mobile_phone').notNull().unique(),
  birthdayJalaliFa: text('birthday_jalali_fa').default('').notNull(),
  cityFa: text('city_fa').default('تهران').notNull(),
  totalOrdersCount: integer('total_orders_count').default(0).notNull(),
  totalSpendToman: integer('total_spend_toman').default(0).notNull(),
  lastOrderDaysAgo: integer('last_order_days_ago').default(0).notNull(),
  rScore: integer('r_score').default(3).notNull(),
  fScore: integer('f_score').default(1).notNull(),
  mScore: integer('m_score').default(1).notNull(),
  rfmSegment: text('rfm_segment').default('POTENTIAL').notNull(), // CHAMPIONS | LOYAL | POTENTIAL | AT_RISK | HIBERNATING
  loyaltyPoints: integer('loyalty_points').default(0).notNull(),
  loyaltyTierFa: text('loyalty_tier_fa').default('برنزی').notNull(),
  abandonedCartHoursAgo: integer('abandoned_cart_hours_ago'),
  abandonedCartSku: text('abandoned_cart_sku'),
  abandonedCartValueToman: integer('abandoned_cart_value_toman').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۶۲. جدول دفترچه امتیازهای باشگاه مشتریان (Loyalty Point Ledgers - فصل ۱۵)
export const loyaltyPointLedgers = pgTable('loyalty_point_ledgers', {
  id: serial('id').primaryKey(),
  txCode: text('tx_code').notNull().unique(),
  customerId: integer('customer_id')
    .references(() => crmCustomerProfiles.id)
    .notNull(),
  customerCode: text('customer_code').notNull(),
  deltaPoints: integer('delta_points').notNull(),
  reasonFa: text('reason_fa').notNull(),
  couponCodeIssued: text('coupon_code_issued'),
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۶۳. جدول یادداشت‌های همکاران در Mini-CRM (CRM Customer Notes - فصل ۱۵)
export const crmCustomerNotes = pgTable('crm_customer_notes', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id')
    .references(() => crmCustomerProfiles.id)
    .notNull(),
  customerCode: text('customer_code').notNull(),
  noteTextFa: text('note_text_fa').notNull(),
  categoryFa: text('category_fa').default('پیگیری فروش').notNull(),
  authorUid: text('author_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۶۴. جدول لاگ اتوماسیون پیامکی (سبد رهاشده ۲ ساعته، تولد، ریزش و موجودی - فصل ۱۵)
export const marketingAutomationLogs = pgTable('marketing_automation_logs', {
  id: serial('id').primaryKey(),
  logCode: text('log_code').notNull().unique(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  triggerType: text('trigger_type').notNull(), // ABANDONED_CART_2H | BIRTHDAY_GREETING | RFM_CHURN_WINBACK | RESTOCK_ALERT
  customerCode: text('customer_code').notNull(),
  mobilePhone: text('mobile_phone').notNull(),
  discountCode: text('discount_code'),
  messageFa: text('message_fa').notNull(),
  deliveryStatus: text('delivery_status').default('SIMULATED').notNull(), // SENT_LIVE | SIMULATED
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۶۵. جدول صف انتظار «موجود شد خبرم کن» (Back-in-Stock Alerts - فصل ۱۵)
export const backInStockAlerts = pgTable('back_in_stock_alerts', {
  id: serial('id').primaryKey(),
  alertCode: text('alert_code').notNull().unique(),
  variantId: integer('variant_id').notNull(),
  sku: text('sku').notNull(),
  productTitleFa: text('product_title_fa').notNull(),
  customerNameFa: text('customer_name_fa').notNull(),
  mobilePhone: text('mobile_phone').notNull(),
  status: text('status').default('WAITING').notNull(), // WAITING | NOTIFIED | CONVERTED
  notifiedAt: timestamp('notified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۶۶. جدول قوانین توصیه‌گر کالاهای مکمل (Product Complements - فصل ۱۵)
export const productComplements = pgTable('product_complements', {
  id: serial('id').primaryKey(),
  ruleCode: text('rule_code').notNull().unique(),
  sourceVariantId: integer('source_variant_id').notNull(),
  sourceSku: text('source_sku').notNull(),
  sourceTitleFa: text('source_title_fa').notNull(),
  targetVariantId: integer('target_variant_id').notNull(),
  targetSku: text('target_sku').notNull(),
  targetTitleFa: text('target_title_fa').notNull(),
  reasonFa: text('reason_fa').notNull(),
  bundleDiscountPercent: integer('bundle_discount_percent').default(5).notNull(),
  coOccurrenceRatePercent: integer('co_occurrence_rate_percent')
    .default(42)
    .notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  updatedByUid: text('updated_by_uid').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۶۷. جدول صفحات کمپین و فرم‌ساز ساختاریافته (Campaign Landing Pages - فصل ۱۵)
export const campaignLandingPages = pgTable('campaign_landing_pages', {
  id: serial('id').primaryKey(),
  campaignCode: text('campaign_code').notNull().unique(),
  slug: text('slug').notNull().unique(),
  titleFa: text('title_fa').notNull(),
  subtitleFa: text('subtitle_fa').notNull(),
  heroCtaLabelFa: text('hero_cta_label_fa').notNull(),
  discountCode: text('discount_code').default('').notNull(),
  featuredSkusJson: jsonb('featured_skus_json')
    .$type<string[]>()
    .default([])
    .notNull(),
  benefitsJson: jsonb('benefits_json').$type<string[]>().default([]).notNull(),
  formFieldsJson: jsonb('form_fields_json')
    .$type<
      Array<{
        key: string;
        labelFa: string;
        type: 'text' | 'tel' | 'select';
        required: boolean;
        options?: string[];
      }>
    >()
    .default([])
    .notNull(),
  status: text('status').default('PUBLISHED').notNull(), // PUBLISHED | DRAFT
  submissionsCount: integer('submissions_count').default(0).notNull(),
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۶۸. جدول ثبت سرنخ‌ها و ورودی‌های فرم کمپین (Campaign Form Submissions - فصل ۱۵)
export const campaignFormSubmissions = pgTable('campaign_form_submissions', {
  id: serial('id').primaryKey(),
  submissionCode: text('submission_code').notNull().unique(),
  campaignCode: text('campaign_code').notNull(),
  slug: text('slug').notNull(),
  customerNameFa: text('customer_name_fa').notNull(),
  mobilePhone: text('mobile_phone').notNull(),
  answersJson: jsonb('answers_json')
    .$type<Record<string, string>>()
    .default({})
    .notNull(),
  linkedCustomerCode: text('linked_customer_code').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// جداول فصل ۱۶: پایش قیمت رقبا (ترب، ایمالز و سایت‌های منتخب)، Repricing و کف سود
// ============================================================================

// ۶۹. جدول اهداف و لینک‌های پایش قیمت رقبا (Competitor Monitor Targets - فصل ۱۶)
export const competitorMonitorTargets = pgTable('competitor_monitor_targets', {
  id: serial('id').primaryKey(),
  targetCode: text('target_code').notNull().unique(),
  variantId: integer('variant_id').notNull(),
  sku: text('sku').notNull(),
  sourceChannel: text('source_channel').notNull(), // TOROB | EMALLS | CUSTOM_SITE
  competitorNameFa: text('competitor_name_fa').notNull(),
  targetUrl: text('target_url').notNull(),
  hostname: text('hostname').notNull(),
  priceSelectorHint: text('price_selector_hint').default('').notNull(),
  isDomainApproved: boolean('is_domain_approved').default(true).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  lastScrapedAt: timestamp('last_scraped_at'),
  lastScrapeStatus: text('last_scrape_status').default('PENDING').notNull(), // SUCCESS | SIMULATED | FAILED | PENDING
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۷۰. جدول مشاهدات قیمتی رقبا (Competitor Price Snapshots - فصل ۱۶)
export const competitorPriceSnapshots = pgTable('competitor_price_snapshots', {
  id: serial('id').primaryKey(),
  snapshotCode: text('snapshot_code').notNull().unique(),
  targetCode: text('target_code').notNull(),
  variantId: integer('variant_id').notNull(),
  sku: text('sku').notNull(),
  sourceChannel: text('source_channel').notNull(), // TOROB | EMALLS | CUSTOM_SITE | CSV_FEED
  sellerNameFa: text('seller_name_fa').notNull(),
  observedPriceToman: integer('observed_price_toman').notNull(),
  inStock: boolean('in_stock').default(true).notNull(),
  captureMethod: text('capture_method').default('URL_SCRAPE').notNull(), // URL_SCRAPE | CSV_FEED | MANUAL
  scrapeMode: text('scrape_mode').default('SANDBOX_SIMULATED').notNull(), // LIVE_FETCH | SANDBOX_SIMULATED | FEED_IMPORT
  sourceUrl: text('source_url').default('').notNull(),
  capturedByUid: text('captured_by_uid').notNull(),
  capturedAt: timestamp('captured_at').defaultNow().notNull(),
});

// ۷۱. جدول قوانین تغییر قیمت خودکار و کف سود (Repricing Rules - فصل ۱۶)
export const repricingRules = pgTable('repricing_rules', {
  id: serial('id').primaryKey(),
  variantId: integer('variant_id').notNull().unique(),
  sku: text('sku').notNull(),
  strategyMode: text('strategy_mode').default('UNDERCUT_FIXED').notNull(), // UNDERCUT_FIXED | MATCH_LOWEST | MANUAL_LOCK
  undercutStepToman: integer('undercut_step_toman').default(50000).notNull(),
  roundingStepToman: integer('rounding_step_toman').default(10000).notNull(),
  minMarginPercent: integer('min_margin_percent').default(10).notNull(),
  requireManagerApproval: boolean('require_manager_approval').default(true).notNull(),
  ignoreOutOfStockCompetitors: boolean('ignore_out_of_stock_competitors')
    .default(true)
    .notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  updatedByUid: text('updated_by_uid').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۷۲. جدول پیش‌نویس‌های تغییر قیمت جهت تایید مدیر (Repricing Drafts - فصل ۱۶)
export const repricingDrafts = pgTable('repricing_drafts', {
  id: serial('id').primaryKey(),
  draftCode: text('draft_code').notNull().unique(),
  variantId: integer('variant_id').notNull(),
  sku: text('sku').notNull(),
  productTitleFa: text('product_title_fa').notNull(),
  currentPriceToman: integer('current_price_toman').notNull(),
  lowestCompetitorPriceToman: integer('lowest_competitor_price_toman').notNull(),
  lowestCompetitorSourceFa: text('lowest_competitor_source_fa').notNull(),
  replacementCostToman: integer('replacement_cost_toman').notNull(),
  floorPriceToman: integer('floor_price_toman').notNull(),
  proposedPriceToman: integer('proposed_price_toman').notNull(),
  floorLockTriggered: boolean('floor_lock_triggered').default(false).notNull(),
  status: text('status').default('PENDING_APPROVAL').notNull(), // PENDING_APPROVAL | APPLIED | REJECTED
  reasonFa: text('reason_fa').notNull(),
  createdByUid: text('created_by_uid').notNull(),
  reviewedByUid: text('reviewed_by_uid'),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۷۳. جدول هشدارهای رقابت غیرمنصفانه زیر کف سود (Competitor Unfair Alerts - فصل ۱۶)
export const competitorUnfairAlerts = pgTable('competitor_unfair_alerts', {
  id: serial('id').primaryKey(),
  alertCode: text('alert_code').notNull().unique(),
  variantId: integer('variant_id').notNull(),
  sku: text('sku').notNull(),
  productTitleFa: text('product_title_fa').notNull(),
  competitorSellerFa: text('competitor_seller_fa').notNull(),
  sourceChannel: text('source_channel').notNull(),
  competitorPriceToman: integer('competitor_price_toman').notNull(),
  floorPriceToman: integer('floor_price_toman').notNull(),
  gapBelowFloorToman: integer('gap_below_floor_toman').notNull(),
  status: text('status').default('OPEN').notNull(), // OPEN | ACKNOWLEDGED | DISMISSED
  noteFa: text('note_fa').default('').notNull(),
  resolvedByUid: text('resolved_by_uid'),
  resolvedAt: timestamp('resolved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۷۴. جدول پروفایل مالیاتی فروشنده (Taxpayer Profile - فصل ۱۷)
export const taxpayerProfiles = pgTable('taxpayer_profiles', {
  id: serial('id').primaryKey(),
  profileCode: text('profile_code').notNull().unique(),
  memoryId: text('memory_id').notNull(),
  sellerTitleFa: text('seller_title_fa').notNull(),
  sellerLegalNationalId: text('seller_legal_national_id').notNull(),
  sellerEconomicCode: text('seller_economic_code').notNull(),
  sellerPostalCode: text('seller_postal_code').notNull(),
  sellerAddressFa: text('seller_address_fa').notNull(),
  defaultVatRate: integer('default_vat_rate').default(10).notNull(),
  carpooshehEndpoint: text('carpoosheh_endpoint').default('https://tp.tax.gov.ir/requestsmanager').notNull(),
  sandboxMode: boolean('sandbox_mode').default(true).notNull(),
  updatedByUid: text('updated_by_uid'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۷۵. جدول نگاشت شناسه ۱۳ رقمی کالا در سامانه مودیان (SSTID Mapping - فصل ۱۷)
export const taxProductMappings = pgTable('tax_product_mappings', {
  id: serial('id').primaryKey(),
  variantId: integer('variant_id').notNull().unique(),
  sku: text('sku').notNull().unique(),
  productTitleFa: text('product_title_fa').notNull(),
  sstid: text('sstid').notNull(),
  sstidTitleFa: text('sstid_title_fa').notNull(),
  measurementUnitFa: text('measurement_unit_fa').default('عدد').notNull(),
  vatRate: integer('vat_rate').default(10).notNull(),
  isExempt: boolean('is_exempt').default(false).notNull(),
  updatedByUid: text('updated_by_uid'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۷۶. جدول فاکتورهای رسمی حقوقی و حقیقی (Official Tax Invoices - فصل ۱۷)
export const officialTaxInvoices = pgTable('official_tax_invoices', {
  id: serial('id').primaryKey(),
  invoiceNumber: text('invoice_number').notNull().unique(),
  orderNumber: text('order_number').notNull(),
  invoiceType: text('invoice_type').notNull(), // TYPE_1_LEGAL | TYPE_2_NATURAL
  buyerTypeFa: text('buyer_type_fa').notNull(),
  buyerNameFa: text('buyer_name_fa').notNull(),
  buyerNationalOrLegalId: text('buyer_national_or_legal_id').default('').notNull(),
  buyerEconomicCode: text('buyer_economic_code').default('').notNull(),
  buyerPostalCode: text('buyer_postal_code').default('').notNull(),
  buyerPhone: text('buyer_phone').default('').notNull(),
  buyerAddressFa: text('buyer_address_fa').default('').notNull(),
  itemsJson: jsonb('items_json').$type<
    Array<{
      variantId: number;
      sku: string;
      titleFa: string;
      sstid: string;
      qty: number;
      unitPriceToman: number;
      discountToman: number;
      vatRate: number;
      vatAmountToman: number;
      lineTotalToman: number;
    }>
  >().notNull(),
  subtotalToman: integer('subtotal_toman').notNull(),
  discountTotalToman: integer('discount_total_toman').default(0).notNull(),
  vatTotalToman: integer('vat_total_toman').notNull(),
  payableTotalToman: integer('payable_total_toman').notNull(),
  taxId22: text('tax_id_22').notNull().unique(),
  serialNumber10: text('serial_number_10').notNull(),
  moadianStatus: text('moadian_status').default('READY_TO_SEND').notNull(), // READY_TO_SEND | SENT_TO_MOADIAN | ACCEPTED | REJECTED
  moadianReferenceCode: text('moadian_reference_code'),
  moadianMessageFa: text('moadian_message_fa').default('').notNull(),
  issuedByUid: text('issued_by_uid').notNull(),
  sentAt: timestamp('sent_at'),
  settledAt: timestamp('settled_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۷۷. جدول لاگ ارسال و استعلام کارپوشه مودیان (Moadian Submission Logs - فصل ۱۷)
export const moadianSubmissionLogs = pgTable('moadian_submission_logs', {
  id: serial('id').primaryKey(),
  logCode: text('log_code').notNull().unique(),
  invoiceId: integer('invoice_id').notNull(),
  invoiceNumber: text('invoice_number').notNull(),
  taxId22: text('tax_id_22').notNull(),
  actionType: text('action_type').notNull(), // GENERATE_TAX_ID | SEND_CARPOOSHEH | INQUIRE_STATUS
  statusAfter: text('status_after').notNull(),
  referenceCode: text('reference_code'),
  payloadSnapshotJson: jsonb('payload_snapshot_json').$type<Record<string, unknown>>().notNull(),
  responseMessageFa: text('response_message_fa').notNull(),
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۷۸. جدول مرسولات پستی، بارکد API و چاپ دسته‌ای لیبل A5 (Courier Shipments - فصل ۱۷)
export const courierShipments = pgTable('courier_shipments', {
  id: serial('id').primaryKey(),
  shipmentCode: text('shipment_code').notNull().unique(),
  orderNumber: text('order_number').notNull(),
  originWarehouseId: integer('origin_warehouse_id').notNull(),
  originWarehouseNameFa: text('origin_warehouse_name_fa').notNull(),
  carrierCode: text('carrier_code').notNull(), // POST | TIPAX | POSTEX
  serviceNameFa: text('service_name_fa').notNull(),
  recipientNameFa: text('recipient_name_fa').notNull(),
  recipientPhone: text('recipient_phone').notNull(),
  destinationCityFa: text('destination_city_fa').notNull(),
  recipientAddressFa: text('recipient_address_fa').notNull(),
  recipientPostalCode: text('recipient_postal_code').notNull(),
  weightGrams: integer('weight_grams').notNull(),
  declaredValueToman: integer('declared_value_toman').notNull(),
  quotedShippingToman: integer('quoted_shipping_toman').notNull(),
  estimatedDaysFa: text('estimated_days_fa').notNull(),
  trackingBarcode: text('tracking_barcode'),
  apiProviderRef: text('api_provider_ref'),
  shipmentStatus: text('shipment_status').default('PENDING_BARCODE').notNull(), // PENDING_BARCODE | BARCODE_ISSUED | LABEL_PRINTED | IN_TRANSIT | DELIVERED
  batchPrintCount: integer('batch_print_count').default(0).notNull(),
  lastPrintedAt: timestamp('last_printed_at'),
  trackingHistoryJson: jsonb('tracking_history_json').$type<
    Array<{
      timeIso: string;
      locationFa: string;
      statusFa: string;
    }>
  >().default([]).notNull(),
  itemsSummaryJson: jsonb('items_summary_json').$type<
    Array<{
      sku: string;
      titleFa: string;
      qty: number;
      unitPriceToman: number;
      serialCode?: string | null;
    }>
  >().default([]).notNull(),
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۷۹. جدول درخواست و پروفایل فروشندگان همکار مارکت‌پلیس (Vendor Applications - فصل ۱۸)
export const vendorApplications = pgTable('vendor_applications', {
  id: serial('id').primaryKey(),
  vendorCode: text('vendor_code').notNull().unique(),
  linkedVendorId: integer('linked_vendor_id'),
  shopNameFa: text('shop_name_fa').notNull(),
  ownerNameFa: text('owner_name_fa').notNull(),
  entityType: text('entity_type').notNull(), // REAL_PERSON | LEGAL_COMPANY
  nationalOrLegalId: text('national_or_legal_id').notNull(),
  mobile: text('mobile').notNull(),
  shebaNumber: text('sheba_number').notNull(),
  primaryCategorySlug: text('primary_category_slug').notNull(),
  cityFa: text('city_fa').notNull(),
  customCommissionPercent: integer('custom_commission_percent'),
  status: text('status').default('PENDING').notNull(), // PENDING | APPROVED | SUSPENDED
  reviewedByUid: text('reviewed_by_uid'),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۸۰. جدول قوانین کارمزد و کمیسیون دسته‌بندی‌ها (Category Commission Rules - فصل ۱۸)
export const categoryCommissionRules = pgTable('category_commission_rules', {
  id: serial('id').primaryKey(),
  categorySlug: text('category_slug').notNull().unique(),
  categoryTitleFa: text('category_title_fa').notNull(),
  domainType: text('domain_type').notNull(), // CONSTRUCTION_TOOLS | CAMPING_GEAR
  commissionPercent: integer('commission_percent').notNull(),
  paymentGatewayFeePercent: doublePrecision('payment_gateway_fee_percent').default(1.2).notNull(),
  commissionVatPercent: integer('commission_vat_percent').default(10).notNull(),
  settlementCycleDays: integer('settlement_cycle_days').default(7).notNull(),
  updatedByUid: text('updated_by_uid'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ۸۱. جدول دفتر کل مالی فروشندگان مارکت‌پلیس (Vendor Ledger Entries - فصل ۱۸)
export const vendorLedgerEntries = pgTable('vendor_ledger_entries', {
  id: serial('id').primaryKey(),
  entryCode: text('entry_code').notNull().unique(),
  vendorCode: text('vendor_code').notNull(),
  vendorNameFa: text('vendor_name_fa').notNull(),
  orderNumber: text('order_number').notNull(),
  categorySlug: text('category_slug').notNull(),
  grossAmountToman: integer('gross_amount_toman').notNull(),
  commissionRatePercent: integer('commission_rate_percent').notNull(),
  marketplaceCommissionToman: integer('marketplace_commission_toman').notNull(),
  commissionVatToman: integer('commission_vat_toman').notNull(),
  gatewayFeeToman: integer('gateway_fee_toman').notNull(),
  netVendorPayoutToman: integer('net_vendor_payout_toman').notNull(),
  payoutStatus: text('payout_status').default('AVAILABLE_FOR_PAYOUT').notNull(), // HELD_IN_ESCROW | AVAILABLE_FOR_PAYOUT | SETTLED
  payoutReferenceCode: text('payout_reference_code'),
  settledByUid: text('settled_by_uid'),
  settledAt: timestamp('settled_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۸۲. جدول همکاران فروش و بازاریابان (Affiliate Partners - فصل ۱۸)
export const affiliatePartners = pgTable('affiliate_partners', {
  id: serial('id').primaryKey(),
  affiliateCode: text('affiliate_code').notNull().unique(),
  partnerNameFa: text('partner_name_fa').notNull(),
  mobile: text('mobile').notNull(),
  nationalCode: text('national_code').notNull(),
  shebaNumber: text('sheba_number').notNull(),
  channelTitleFa: text('channel_title_fa').notNull(),
  commissionPercent: integer('commission_percent').default(5).notNull(),
  clicksCount: integer('clicks_count').default(0).notNull(),
  conversionsCount: integer('conversions_count').default(0).notNull(),
  totalEarnedToman: integer('total_earned_toman').default(0).notNull(),
  paidOutToman: integer('paid_out_toman').default(0).notNull(),
  status: text('status').default('ACTIVE').notNull(), // ACTIVE | PAUSED
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۸۳. جدول رویدادهای کمیسیون همکاری در فروش (Affiliate Commission Events - فصل ۱۸)
export const affiliateCommissionEvents = pgTable('affiliate_commission_events', {
  id: serial('id').primaryKey(),
  eventCode: text('event_code').notNull().unique(),
  affiliateCode: text('affiliate_code').notNull(),
  partnerNameFa: text('partner_name_fa').notNull(),
  orderNumber: text('order_number').notNull(),
  buyerMobile: text('buyer_mobile').notNull(),
  orderNetAmountToman: integer('order_net_amount_toman').notNull(),
  commissionPercent: integer('commission_percent').notNull(),
  commissionAmountToman: integer('commission_amount_toman').notNull(),
  fraudCheckStatus: text('fraud_check_status').default('PASSED').notNull(), // PASSED | BLOCKED_SELF_REFERRAL
  payoutStatus: text('payout_status').default('APPROVED_PAYABLE').notNull(), // BLOCKED | PENDING_COOLING_OFF | APPROVED_PAYABLE | PAID
  payoutReferenceCode: text('payout_reference_code'),
  noteFa: text('note_fa').default('').notNull(),
  actorUid: text('actor_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ۸۴. جدول آماده‌سازی API و نسخه‌های اپلیکیشن موبایل (Mobile App Readiness Config - فصل ۱۸)
export const mobileAppConfigs = pgTable('mobile_app_configs', {
  id: serial('id').primaryKey(),
  configKey: text('config_key').notNull().unique(),
  androidLatestVersion: text('android_latest_version').default('1.4.0').notNull(),
  androidMinSupportedVersion: text('android_min_supported_version').default('1.2.0').notNull(),
  iosLatestVersion: text('ios_latest_version').default('1.4.0').notNull(),
  iosMinSupportedVersion: text('ios_min_supported_version').default('1.2.0').notNull(),
  deepLinkScheme: text('deep_link_scheme').default('fajrgostar://').notNull(),
  universalLinkDomain: text('universal_link_domain').default('https://fajrgostar.ir').notNull(),
  mobileApiEnabled: boolean('mobile_api_enabled').default(true).notNull(),
  pushNotificationsEnabled: boolean('push_notifications_enabled').default(true).notNull(),
  forceUpdateMessageFa: text('force_update_message_fa').default('نسخه جدید اپلیکیشن ابزار و کمپینگ فجر گستر منتشر شده است.').notNull(),
  updatedByUid: text('updated_by_uid'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});




