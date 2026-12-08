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
