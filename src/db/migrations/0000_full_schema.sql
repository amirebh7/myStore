-- Auto-generated idempotent PostgreSQL DDL matching src/db/schema.ts (84 tables).
-- Safe to execute directly in pgAdmin Query Tool or via scripts/db-push-lite.mjs.

CREATE TABLE IF NOT EXISTS "public"."vendors" (
  "id" serial PRIMARY KEY NOT NULL,
  "code" text NOT NULL UNIQUE,
  "name_fa" text NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "commission_rate_percent" integer DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'ACTIVE' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."warehouses" (
  "id" serial PRIMARY KEY NOT NULL,
  "code" text NOT NULL UNIQUE,
  "name_fa" text NOT NULL,
  "city_fa" text NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "is_merged_in_channels" boolean DEFAULT true NOT NULL,
  "priority" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."users" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL UNIQUE,
  "email" text NOT NULL,
  "phone" text,
  "full_name_fa" text,
  "password_hash" text,
  "national_code" text,
  "sheba_number" text,
  "roles" jsonb DEFAULT '["CUSTOMER"]'::jsonb NOT NULL,
  "allowed_warehouse_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "is_b2b_partner" boolean DEFAULT false NOT NULL,
  "b2b_tier" text DEFAULT 'STANDARD' NOT NULL,
  "wallet_balance_toman" integer DEFAULT 0 NOT NULL,
  "last_login_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."categories" (
  "id" serial PRIMARY KEY NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "name_fa" text NOT NULL,
  "domain_type" text NOT NULL,
  "requires_serial_tracking" boolean DEFAULT true NOT NULL,
  "parent_slug" text,
  "icon_key" text DEFAULT 'grid' NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."products" (
  "id" serial PRIMARY KEY NOT NULL,
  "vendor_id" integer NOT NULL REFERENCES "public"."vendors"("id"),
  "category_id" integer NOT NULL REFERENCES "public"."categories"("id"),
  "sku_base" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "brand_fa" text NOT NULL,
  "currency_code" text DEFAULT 'USD' NOT NULL,
  "base_currency_price" integer DEFAULT 0 NOT NULL,
  "floor_margin_percent" integer DEFAULT 12 NOT NULL,
  "is_returnable" boolean DEFAULT true NOT NULL,
  "requires_serial" boolean DEFAULT true NOT NULL,
  "is_inquire_only" boolean DEFAULT false NOT NULL,
  "weight_grams" integer DEFAULT 1000 NOT NULL,
  "dimensions_cm" text DEFAULT '30x20x15' NOT NULL,
  "image_key" text DEFAULT 'drill' NOT NULL,
  "unboxing_video_url" text,
  "catalog_pdf_url" text,
  "search_keywords_fa" text,
  "specs_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "sync_torob" boolean DEFAULT true NOT NULL,
  "sync_digikala" boolean DEFAULT true NOT NULL,
  "sync_basalam" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."product_variants" (
  "id" serial PRIMARY KEY NOT NULL,
  "product_id" integer NOT NULL REFERENCES "public"."products"("id"),
  "vendor_id" integer NOT NULL REFERENCES "public"."vendors"("id"),
  "sku" text NOT NULL UNIQUE,
  "color_fa" text NOT NULL,
  "size_or_model_fa" text NOT NULL,
  "warranty_fa" text NOT NULL,
  "price_toman" integer NOT NULL,
  "b2b_price_toman" integer NOT NULL,
  "weighted_avg_cost_toman" integer NOT NULL,
  "replacement_cost_toman" integer NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."inventory_stocks" (
  "id" serial PRIMARY KEY NOT NULL,
  "variant_id" integer NOT NULL REFERENCES "public"."product_variants"("id"),
  "warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "vendor_id" integer NOT NULL REFERENCES "public"."vendors"("id"),
  "on_hand" integer DEFAULT 0 NOT NULL,
  "reserved" integer DEFAULT 0 NOT NULL,
  "reorder_point" integer DEFAULT 5 NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."orders" (
  "id" serial PRIMARY KEY NOT NULL,
  "order_number" text NOT NULL UNIQUE,
  "user_id" integer REFERENCES "public"."users"("id"),
  "vendor_id" integer NOT NULL REFERENCES "public"."vendors"("id"),
  "warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "affiliate_code" text,
  "sales_channel" text DEFAULT 'WEBSITE' NOT NULL,
  "status" text DEFAULT 'PENDING_PAYMENT' NOT NULL,
  "shipping_carrier" text DEFAULT 'POST' NOT NULL,
  "tracking_code" text,
  "total_amount_toman" integer NOT NULL,
  "reserved_until" timestamp,
  "recipient_name_fa" text,
  "recipient_phone" text,
  "recipient_city_fa" text,
  "recipient_address_fa" text,
  "recipient_postal_code" text,
  "package_weight_grams" integer,
  "items_summary_json" jsonb,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."audit_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "actor_uid" text NOT NULL,
  "actor_role" text NOT NULL,
  "action" text NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" text NOT NULL,
  "diff_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "ip_address" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."otp_requests" (
  "id" serial PRIMARY KEY NOT NULL,
  "phone" text NOT NULL,
  "code_hash" text NOT NULL,
  "sandbox_code_preview" text NOT NULL,
  "sms_provider" text DEFAULT 'KAVENEGAR' NOT NULL,
  "pattern_name" text DEFAULT 'verify-otp-lookup' NOT NULL,
  "ip_address" text NOT NULL,
  "verify_attempts" integer DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "expires_at" timestamp NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."auth_sessions" (
  "id" serial PRIMARY KEY NOT NULL,
  "session_token_id" text NOT NULL UNIQUE,
  "user_id" integer NOT NULL REFERENCES "public"."users"("id"),
  "phone" text NOT NULL,
  "ip_address" text NOT NULL,
  "user_agent" text NOT NULL,
  "refresh_count" integer DEFAULT 0 NOT NULL,
  "is_revoked" boolean DEFAULT false NOT NULL,
  "expires_at" timestamp NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."media_assets" (
  "id" serial PRIMARY KEY NOT NULL,
  "title_fa" text NOT NULL,
  "file_name" text NOT NULL,
  "media_category" text NOT NULL,
  "storage_mode" text NOT NULL,
  "volume_path_or_s3_key" text NOT NULL,
  "public_or_signed_url" text NOT NULL,
  "mime_type" text NOT NULL,
  "size_bytes" integer NOT NULL,
  "sha256_checksum" text NOT NULL,
  "uploaded_by_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."price_inquiries" (
  "id" serial PRIMARY KEY NOT NULL,
  "product_id" integer NOT NULL REFERENCES "public"."products"("id"),
  "customer_name_fa" text NOT NULL,
  "phone" text NOT NULL,
  "company_name_fa" text,
  "requested_qty" integer DEFAULT 1 NOT NULL,
  "project_note_fa" text,
  "status" text DEFAULT 'PENDING_QUOTE' NOT NULL,
  "quoted_price_toman" integer,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."serial_numbers" (
  "id" serial PRIMARY KEY NOT NULL,
  "serial_code" text NOT NULL UNIQUE,
  "variant_id" integer NOT NULL REFERENCES "public"."product_variants"("id"),
  "product_id" integer NOT NULL REFERENCES "public"."products"("id"),
  "warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "vendor_id" integer NOT NULL REFERENCES "public"."vendors"("id"),
  "status" text DEFAULT 'IN_STOCK' NOT NULL,
  "batch_number" text DEFAULT 'BATCH-1404-A1' NOT NULL,
  "bound_order_number" text,
  "warranty_card_code" text,
  "warranty_expires_at" timestamp,
  "scanned_by_uid" text NOT NULL,
  "inbound_scanned_at" timestamp DEFAULT now() NOT NULL,
  "bound_at" timestamp
);

CREATE TABLE IF NOT EXISTS "public"."warehouse_transfers" (
  "id" serial PRIMARY KEY NOT NULL,
  "transfer_number" text NOT NULL UNIQUE,
  "variant_id" integer NOT NULL REFERENCES "public"."product_variants"("id"),
  "source_warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "target_warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "quantity" integer DEFAULT 1 NOT NULL,
  "serial_code" text,
  "reason_fa" text NOT NULL,
  "status" text DEFAULT 'IN_TRANSIT' NOT NULL,
  "initiated_by_uid" text NOT NULL,
  "received_by_uid" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "completed_at" timestamp
);

CREATE TABLE IF NOT EXISTS "public"."inventory_adjustments" (
  "id" serial PRIMARY KEY NOT NULL,
  "adjustment_number" text NOT NULL UNIQUE,
  "variant_id" integer NOT NULL REFERENCES "public"."product_variants"("id"),
  "warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "adjustment_type" text NOT NULL,
  "quantity_delta" integer DEFAULT 0 NOT NULL,
  "previous_on_hand" integer NOT NULL,
  "new_on_hand" integer NOT NULL,
  "reason_fa" text NOT NULL,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."cart_sessions" (
  "id" serial PRIMARY KEY NOT NULL,
  "session_key" text NOT NULL UNIQUE,
  "user_id" integer REFERENCES "public"."users"("id"),
  "merged_phone" text,
  "status" text DEFAULT 'ACTIVE_RESERVED' NOT NULL,
  "applied_discount_code" text,
  "discount_amount_toman" integer DEFAULT 0 NOT NULL,
  "subtotal_toman" integer DEFAULT 0 NOT NULL,
  "payable_toman" integer DEFAULT 0 NOT NULL,
  "reserved_until" timestamp,
  "abandoned_reminder_at" timestamp,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."cart_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "cart_session_id" integer NOT NULL REFERENCES "public"."cart_sessions"("id"),
  "variant_id" integer NOT NULL REFERENCES "public"."product_variants"("id"),
  "warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "quantity" integer DEFAULT 1 NOT NULL,
  "unit_price_toman" integer NOT NULL,
  "reservation_state" text DEFAULT 'IS_RESERVED' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."discount_codes" (
  "id" serial PRIMARY KEY NOT NULL,
  "code" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "discount_type" text NOT NULL,
  "discount_value" integer NOT NULL,
  "max_discount_toman" integer,
  "min_cart_toman" integer DEFAULT 0 NOT NULL,
  "allowed_domain_type" text DEFAULT 'ALL' NOT NULL,
  "first_order_only" boolean DEFAULT false NOT NULL,
  "usage_limit" integer DEFAULT 100 NOT NULL,
  "used_count" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "expires_at" timestamp NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."bullmq_reservation_jobs" (
  "id" serial PRIMARY KEY NOT NULL,
  "job_id" text NOT NULL UNIQUE,
  "queue_name" text DEFAULT 'cart-reservation-expiry-30m' NOT NULL,
  "cart_session_id" integer NOT NULL REFERENCES "public"."cart_sessions"("id"),
  "session_key" text NOT NULL,
  "status" text DEFAULT 'WAITING_DELAY' NOT NULL,
  "delay_minutes" integer DEFAULT 30 NOT NULL,
  "total_reserved_units" integer DEFAULT 0 NOT NULL,
  "scheduled_for" timestamp NOT NULL,
  "processed_at" timestamp,
  "result_summary_fa" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."shipping_configs" (
  "id" serial PRIMARY KEY NOT NULL,
  "config_key" text NOT NULL UNIQUE,
  "margin_percent" integer DEFAULT 15 NOT NULL,
  "free_shipping_threshold_toman" integer DEFAULT 18000000 NOT NULL,
  "post_base_toman" integer DEFAULT 85000 NOT NULL,
  "post_per_kg_toman" integer DEFAULT 24000 NOT NULL,
  "tipax_base_toman" integer DEFAULT 135000 NOT NULL,
  "tipax_per_kg_toman" integer DEFAULT 32000 NOT NULL,
  "mashhad_courier_base_toman" integer DEFAULT 75000 NOT NULL,
  "mashhad_courier_per_kg_toman" integer DEFAULT 12000 NOT NULL,
  "mashhad_courier_enabled" boolean DEFAULT true NOT NULL,
  "updated_by_uid" text DEFAULT 'SYSTEM_BOOTSTRAP' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."payment_transactions" (
  "id" serial PRIMARY KEY NOT NULL,
  "transaction_number" text NOT NULL UNIQUE,
  "order_number" text NOT NULL,
  "cart_session_key" text NOT NULL,
  "gateway_code" text NOT NULL,
  "authority_token" text NOT NULL UNIQUE,
  "shaparak_ref_id" text,
  "destination_city_fa" text NOT NULL,
  "shipping_carrier" text NOT NULL,
  "chargeable_weight_grams" integer DEFAULT 1000 NOT NULL,
  "base_carrier_toman" integer DEFAULT 0 NOT NULL,
  "margin_percent_applied" integer DEFAULT 15 NOT NULL,
  "margin_amount_toman" integer DEFAULT 0 NOT NULL,
  "is_free_shipping_applied" boolean DEFAULT false NOT NULL,
  "shipping_cost_toman" integer DEFAULT 0 NOT NULL,
  "cart_payable_toman" integer DEFAULT 0 NOT NULL,
  "total_gateway_payable_toman" integer DEFAULT 0 NOT NULL,
  "customer_phone" text NOT NULL,
  "status" text DEFAULT 'PENDING_GATEWAY' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "verified_at" timestamp
);

CREATE TABLE IF NOT EXISTS "public"."shipment_sms_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "order_number" text NOT NULL,
  "recipient_phone" text NOT NULL,
  "shipping_carrier" text NOT NULL,
  "stage" text NOT NULL,
  "pattern_code" text NOT NULL,
  "tracking_code" text,
  "tracking_url" text,
  "delivery_pin_code" text,
  "review_invite_scheduled_for" timestamp,
  "message_body_fa" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."api_ir_verifications" (
  "id" serial PRIMARY KEY NOT NULL,
  "verification_code" text NOT NULL UNIQUE,
  "user_id" integer REFERENCES "public"."users"("id"),
  "phone" text NOT NULL,
  "national_code" text NOT NULL,
  "card_number" text NOT NULL,
  "sheba_number" text NOT NULL,
  "execution_mode" text DEFAULT 'SANDBOX_SIMULATOR' NOT NULL,
  "mobile_national_matched" boolean DEFAULT false NOT NULL,
  "card_national_matched" boolean DEFAULT false NOT NULL,
  "is_fully_verified" boolean DEFAULT false NOT NULL,
  "provider_message_fa" text NOT NULL,
  "verified_at" timestamp DEFAULT now() NOT NULL,
  "expires_at" timestamp NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."rma_requests" (
  "id" serial PRIMARY KEY NOT NULL,
  "rma_code" text UNIQUE,
  "order_number" text NOT NULL,
  "user_id" integer REFERENCES "public"."users"("id"),
  "customer_name_fa" text NOT NULL,
  "customer_phone" text NOT NULL,
  "product_id" integer NOT NULL REFERENCES "public"."products"("id"),
  "variant_id" integer NOT NULL REFERENCES "public"."product_variants"("id"),
  "warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "serial_code" text,
  "quantity" integer DEFAULT 1 NOT NULL,
  "refund_amount_toman" integer NOT NULL,
  "reason_code" text NOT NULL,
  "shipping_cost_payer" text DEFAULT 'CUSTOMER' NOT NULL,
  "customer_note_fa" text NOT NULL,
  "evidence_files_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "refund_method" text DEFAULT 'WALLET' NOT NULL,
  "refund_card_number" text,
  "refund_sheba_number" text,
  "status" text DEFAULT 'REQUESTED' NOT NULL,
  "return_warehouse_address_fa" text,
  "tracking_deadline_at" timestamp,
  "return_carrier" text,
  "return_tracking_code" text,
  "return_receipt_ref" text,
  "inspection_outcome" text DEFAULT 'PENDING' NOT NULL,
  "inspection_note_fa" text,
  "api_ir_verification_id" integer REFERENCES "public"."api_ir_verifications"("id"),
  "reviewed_by_uid" text,
  "inspected_by_uid" text,
  "settled_by_uid" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."wallet_transactions" (
  "id" serial PRIMARY KEY NOT NULL,
  "transaction_number" text NOT NULL UNIQUE,
  "user_id" integer NOT NULL REFERENCES "public"."users"("id"),
  "tx_type" text NOT NULL,
  "amount_toman" integer NOT NULL,
  "balance_after_toman" integer NOT NULL,
  "reference_code" text NOT NULL,
  "destination_card_number" text,
  "destination_sheba" text,
  "api_ir_verification_id" integer REFERENCES "public"."api_ir_verifications"("id"),
  "status" text DEFAULT 'COMPLETED' NOT NULL,
  "description_fa" text NOT NULL,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."print_templates" (
  "id" serial PRIMARY KEY NOT NULL,
  "template_key" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "paper_size" text DEFAULT 'A5' NOT NULL,
  "font_family" text DEFAULT 'VAZIRMATN' NOT NULL,
  "base_font_size_px" integer DEFAULT 12 NOT NULL,
  "heading_font_size_px" integer DEFAULT 16 NOT NULL,
  "margin_mm" integer DEFAULT 8 NOT NULL,
  "store_title_fa" text NOT NULL,
  "sender_phone" text NOT NULL,
  "sender_address_fa" text NOT NULL,
  "sender_postal_code" text NOT NULL,
  "show_barcode" boolean DEFAULT true NOT NULL,
  "show_serial_warranty" boolean DEFAULT true NOT NULL,
  "show_order_note" boolean DEFAULT true NOT NULL,
  "footer_note_fa" text NOT NULL,
  "updated_by_uid" text DEFAULT 'STAFF-SUPER-01' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."admin_report_exports" (
  "id" serial PRIMARY KEY NOT NULL,
  "export_code" text NOT NULL UNIQUE,
  "report_type" text NOT NULL,
  "export_format" text NOT NULL,
  "jalali_date_range_fa" text NOT NULL,
  "record_count" integer DEFAULT 0 NOT NULL,
  "actor_uid" text NOT NULL,
  "summary_fa" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."launch_site_settings" (
  "id" serial PRIMARY KEY NOT NULL,
  "config_key" text NOT NULL UNIQUE,
  "store_brand_fa" text NOT NULL,
  "support_phone" text NOT NULL,
  "support_email" text NOT NULL,
  "support_hours_fa" text NOT NULL,
  "store_address_fa" text NOT NULL,
  "store_postal_code" text NOT NULL,
  "enamad_enabled" boolean DEFAULT true NOT NULL,
  "enamad_code" text NOT NULL,
  "enamad_verify_url" text NOT NULL,
  "enamad_domain" text NOT NULL,
  "samandehi_enabled" boolean DEFAULT true NOT NULL,
  "samandehi_code" text NOT NULL,
  "samandehi_verify_url" text NOT NULL,
  "samandehi_domain" text NOT NULL,
  "live_chat_enabled" boolean DEFAULT true NOT NULL,
  "live_chat_greeting_fa" text NOT NULL,
  "whatsapp_enabled" boolean DEFAULT true NOT NULL,
  "whatsapp_number" text NOT NULL,
  "telegram_enabled" boolean DEFAULT true NOT NULL,
  "telegram_handle" text NOT NULL,
  "backup_auto_enabled" boolean DEFAULT true NOT NULL,
  "backup_cron_label_fa" text NOT NULL,
  "backup_retention_days" integer DEFAULT 14 NOT NULL,
  "backup_storage_target" text DEFAULT 'LOCAL_ENCRYPTED_VOLUME' NOT NULL,
  "updated_by_uid" text DEFAULT 'STAFF-SUPER-01' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."legal_pages" (
  "id" serial PRIMARY KEY NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "subtitle_fa" text NOT NULL,
  "seo_description_fa" text NOT NULL,
  "effective_date_fa" text NOT NULL,
  "sections_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "updated_by_uid" text DEFAULT 'STAFF-SUPER-01' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."backup_snapshots" (
  "id" serial PRIMARY KEY NOT NULL,
  "backup_code" text NOT NULL UNIQUE,
  "storage_target" text DEFAULT 'LOCAL_ENCRYPTED_VOLUME' NOT NULL,
  "encryption_algorithm" text DEFAULT 'AES-256-GCM' NOT NULL,
  "iv_hex" text NOT NULL,
  "auth_tag_hex" text NOT NULL,
  "sha256_checksum" text NOT NULL,
  "relative_file_name" text NOT NULL,
  "size_bytes" integer DEFAULT 0 NOT NULL,
  "table_counts_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "trigger_source" text DEFAULT 'MANUAL' NOT NULL,
  "status" text DEFAULT 'VERIFIED' NOT NULL,
  "notes_fa" text NOT NULL,
  "created_by_uid" text NOT NULL,
  "last_verified_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."concurrency_test_runs" (
  "id" serial PRIMARY KEY NOT NULL,
  "run_code" text NOT NULL UNIQUE,
  "variant_id" integer NOT NULL REFERENCES "public"."product_variants"("id"),
  "warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "sku" text NOT NULL,
  "warehouse_name_fa" text NOT NULL,
  "concurrent_buyers" integer DEFAULT 10 NOT NULL,
  "initial_sellable" integer DEFAULT 0 NOT NULL,
  "granted_count" integer DEFAULT 0 NOT NULL,
  "rejected_count" integer DEFAULT 0 NOT NULL,
  "oversell_count" integer DEFAULT 0 NOT NULL,
  "avg_latency_ms" integer DEFAULT 0 NOT NULL,
  "peak_latency_ms" integer DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'PASSED_ZERO_OVERSELL' NOT NULL,
  "trace_summary_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."support_inquiries" (
  "id" serial PRIMARY KEY NOT NULL,
  "ticket_code" text NOT NULL UNIQUE,
  "customer_name_fa" text NOT NULL,
  "customer_phone" text NOT NULL,
  "channel" text DEFAULT 'CONTACT_FORM' NOT NULL,
  "subject_fa" text NOT NULL,
  "message_fa" text NOT NULL,
  "status" text DEFAULT 'OPEN' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."accounting_fx_feed_configs" (
  "id" serial PRIMARY KEY NOT NULL,
  "config_key" text NOT NULL UNIQUE,
  "usd_rate_toman" integer DEFAULT 82500 NOT NULL,
  "rate_source" text DEFAULT 'API_LIVE_FEED' NOT NULL,
  "provider_label_fa" text NOT NULL,
  "auto_sync_enabled" boolean DEFAULT true NOT NULL,
  "sync_interval_minutes" integer DEFAULT 60 NOT NULL,
  "rounding_step_toman" integer DEFAULT 10000 NOT NULL,
  "last_synced_at" timestamp DEFAULT now() NOT NULL,
  "next_sync_at" timestamp DEFAULT now() NOT NULL,
  "updated_by_uid" text DEFAULT 'STAFF-SUPER-01' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."accounting_variant_pricing_rules" (
  "id" serial PRIMARY KEY NOT NULL,
  "variant_id" integer NOT NULL UNIQUE REFERENCES "public"."product_variants"("id"),
  "sku" text NOT NULL,
  "title_fa" text NOT NULL,
  "pricing_mode" text DEFAULT 'FIXED_TOMAN' NOT NULL,
  "fixed_or_base_toman" integer DEFAULT 0 NOT NULL,
  "usd_factor_cents" integer DEFAULT 0 NOT NULL,
  "replacement_usd_factor_cents" integer DEFAULT 0 NOT NULL,
  "floor_margin_percent" integer DEFAULT 12 NOT NULL,
  "computed_price_toman" integer DEFAULT 0 NOT NULL,
  "computed_replacement_cost_toman" integer DEFAULT 0 NOT NULL,
  "updated_by_uid" text DEFAULT 'STAFF-SUPER-01' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."accounting_cost_receipts" (
  "id" serial PRIMARY KEY NOT NULL,
  "receipt_code" text NOT NULL UNIQUE,
  "variant_id" integer NOT NULL REFERENCES "public"."product_variants"("id"),
  "warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "sku" text NOT NULL,
  "title_fa" text NOT NULL,
  "warehouse_name_fa" text NOT NULL,
  "costing_method" text DEFAULT 'WEIGHTED_AVERAGE' NOT NULL,
  "quantity" integer DEFAULT 1 NOT NULL,
  "unit_purchase_toman" integer NOT NULL,
  "landed_overhead_per_unit_toman" integer DEFAULT 0 NOT NULL,
  "unit_landed_cost_toman" integer NOT NULL,
  "previous_weighted_avg_toman" integer NOT NULL,
  "new_weighted_avg_toman" integer NOT NULL,
  "replacement_cost_toman" integer NOT NULL,
  "batch_or_serial_list_fa" text NOT NULL,
  "supplier_name_fa" text NOT NULL,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."accounting_overhead_expenses" (
  "id" serial PRIMARY KEY NOT NULL,
  "expense_code" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "category" text NOT NULL,
  "warehouse_id" integer REFERENCES "public"."warehouses"("id"),
  "amount_toman" integer NOT NULL,
  "allocation_method" text DEFAULT 'REVENUE_SHARE_PRO_RATA' NOT NULL,
  "jalali_period_fa" text NOT NULL,
  "notes_fa" text DEFAULT '' NOT NULL,
  "actor_uid" text NOT NULL,
  "incurred_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."accounting_channel_rules" (
  "id" serial PRIMARY KEY NOT NULL,
  "channel_code" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "commission_percent_tenths" integer DEFAULT 0 NOT NULL,
  "packaging_cost_per_order_toman" integer DEFAULT 65000 NOT NULL,
  "shipping_subsidy_or_diff_toman" integer DEFAULT 0 NOT NULL,
  "payment_gateway_fee_percent_tenths" integer DEFAULT 10 NOT NULL,
  "updated_by_uid" text DEFAULT 'STAFF-SUPER-01' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."accounting_order_profit_ledgers" (
  "id" serial PRIMARY KEY NOT NULL,
  "order_number" text NOT NULL UNIQUE,
  "sales_channel" text DEFAULT 'WEBSITE' NOT NULL,
  "warehouse_id" integer NOT NULL REFERENCES "public"."warehouses"("id"),
  "warehouse_name_fa" text NOT NULL,
  "costing_method" text DEFAULT 'WEIGHTED_AVERAGE' NOT NULL,
  "gross_revenue_toman" integer NOT NULL,
  "discount_toman" integer DEFAULT 0 NOT NULL,
  "net_revenue_toman" integer NOT NULL,
  "accounting_cogs_toman" integer NOT NULL,
  "replacement_cogs_toman" integer NOT NULL,
  "channel_commission_toman" integer DEFAULT 0 NOT NULL,
  "packaging_and_gateway_toman" integer DEFAULT 0 NOT NULL,
  "allocated_fixed_overhead_toman" integer DEFAULT 0 NOT NULL,
  "nominal_net_profit_toman" integer NOT NULL,
  "real_replacement_net_profit_toman" integer NOT NULL,
  "inflation_illusion_gap_toman" integer NOT NULL,
  "real_net_margin_percent_tenths" integer DEFAULT 0 NOT NULL,
  "profit_status" text DEFAULT 'PROFITABLE_REAL' NOT NULL,
  "order_created_at" timestamp DEFAULT now() NOT NULL,
  "recalculated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."product_reviews" (
  "id" serial PRIMARY KEY NOT NULL,
  "review_code" text NOT NULL UNIQUE,
  "product_id" integer NOT NULL REFERENCES "public"."products"("id"),
  "author_name_fa" text NOT NULL,
  "author_phone" text,
  "is_verified_buyer" boolean DEFAULT false NOT NULL,
  "overall_rating" integer NOT NULL,
  "build_quality_rating" integer NOT NULL,
  "value_for_money_rating" integer NOT NULL,
  "ergonomics_durability_rating" integer NOT NULL,
  "title_fa" text NOT NULL,
  "body_fa" text NOT NULL,
  "pros_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "cons_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "helpful_count" integer DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "moderated_by_uid" text,
  "moderation_note_fa" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."product_questions" (
  "id" serial PRIMARY KEY NOT NULL,
  "question_code" text NOT NULL UNIQUE,
  "product_id" integer NOT NULL REFERENCES "public"."products"("id"),
  "asker_name_fa" text NOT NULL,
  "question_fa" text NOT NULL,
  "answer_fa" text,
  "answered_by_name_fa" text,
  "answered_by_uid" text,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "answered_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."blog_posts" (
  "id" serial PRIMARY KEY NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "category_fa" text NOT NULL,
  "excerpt_fa" text NOT NULL,
  "content_paragraphs_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "meta_title_fa" text NOT NULL,
  "meta_description_fa" text NOT NULL,
  "focus_keyword_fa" text NOT NULL,
  "reading_time_minutes" integer DEFAULT 5 NOT NULL,
  "related_product_ids_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "author_name_fa" text NOT NULL,
  "author_uid" text NOT NULL,
  "status" text DEFAULT 'PUBLISHED' NOT NULL,
  "published_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."currency_exchange_rates" (
  "id" serial PRIMARY KEY NOT NULL,
  "currency_code" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "rate_toman" integer NOT NULL,
  "previous_rate_toman" integer NOT NULL,
  "safety_buffer_percent" double precision DEFAULT 1.5 NOT NULL,
  "source_mode" text DEFAULT 'MANUAL_OVERRIDE' NOT NULL,
  "provider_label_fa" text NOT NULL,
  "updated_by_uid" text NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."currency_rate_history" (
  "id" serial PRIMARY KEY NOT NULL,
  "currency_code" text NOT NULL,
  "previous_rate_toman" integer NOT NULL,
  "new_rate_toman" integer NOT NULL,
  "delta_percent" double precision DEFAULT 0 NOT NULL,
  "source_mode" text NOT NULL,
  "note_fa" text NOT NULL,
  "actor_uid" text NOT NULL,
  "recorded_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."pricing_engine_rules" (
  "id" serial PRIMARY KEY NOT NULL,
  "rule_key" text NOT NULL UNIQUE,
  "rounding_step_toman" integer DEFAULT 50000 NOT NULL,
  "rounding_strategy" text DEFAULT 'CEIL_STEP' NOT NULL,
  "enforce_hard_floor_lock" boolean DEFAULT true NOT NULL,
  "cost_basis_mode" text DEFAULT 'MAX_OF_WEIGHTED_AND_REPLACEMENT' NOT NULL,
  "max_price_jump_warn_percent" integer DEFAULT 25 NOT NULL,
  "b2b_discount_percent" integer DEFAULT 10 NOT NULL,
  "allowed_telegram_chat_ids_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "telegram_bot_username" text DEFAULT 'FooladGhollehPricingBot' NOT NULL,
  "updated_by_uid" text NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."price_update_drafts" (
  "id" serial PRIMARY KEY NOT NULL,
  "draft_code" text NOT NULL UNIQUE,
  "source_type" text NOT NULL,
  "title_fa" text NOT NULL,
  "source_detail_fa" text NOT NULL,
  "currency_code" text,
  "applied_rate_toman" integer,
  "rounding_strategy_snapshot" text NOT NULL,
  "rounding_step_snapshot" integer NOT NULL,
  "total_items_count" integer DEFAULT 0 NOT NULL,
  "matched_items_count" integer DEFAULT 0 NOT NULL,
  "unmatched_skus_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "floor_violation_count" integer DEFAULT 0 NOT NULL,
  "jump_warning_count" integer DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'PENDING_APPROVAL' NOT NULL,
  "created_by_uid" text NOT NULL,
  "reviewed_by_uid" text,
  "review_note_fa" text,
  "published_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."price_update_draft_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "draft_id" integer NOT NULL REFERENCES "public"."price_update_drafts"("id"),
  "variant_id" integer NOT NULL,
  "product_id" integer NOT NULL,
  "sku" text NOT NULL,
  "product_title_fa" text NOT NULL,
  "variant_label_fa" text NOT NULL,
  "currency_code" text NOT NULL,
  "old_price_toman" integer NOT NULL,
  "raw_computed_price_toman" integer NOT NULL,
  "proposed_price_toman" integer NOT NULL,
  "proposed_b2b_price_toman" integer NOT NULL,
  "proposed_replacement_cost_toman" integer NOT NULL,
  "cost_basis_toman" integer NOT NULL,
  "floor_margin_percent" integer NOT NULL,
  "min_allowed_price_toman" integer NOT NULL,
  "computed_margin_percent" double precision NOT NULL,
  "price_change_percent" double precision NOT NULL,
  "is_floor_violation" boolean DEFAULT false NOT NULL,
  "is_jump_warning" boolean DEFAULT false NOT NULL,
  "is_selected_for_publish" boolean DEFAULT true NOT NULL,
  "validation_note_fa" text NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."telegram_pricing_ingestions" (
  "id" serial PRIMARY KEY NOT NULL,
  "ingestion_code" text NOT NULL UNIQUE,
  "telegram_chat_id" text NOT NULL,
  "sender_name_fa" text NOT NULL,
  "payload_kind" text NOT NULL,
  "file_name" text,
  "raw_lines_count" integer DEFAULT 0 NOT NULL,
  "matched_count" integer DEFAULT 0 NOT NULL,
  "unmatched_count" integer DEFAULT 0 NOT NULL,
  "draft_id" integer REFERENCES "public"."price_update_drafts"("id"),
  "draft_code" text,
  "status" text NOT NULL,
  "summary_fa" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."marketplace_channel_configs" (
  "id" serial PRIMARY KEY NOT NULL,
  "channel_code" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "auto_sync_enabled" boolean DEFAULT true NOT NULL,
  "sync_interval_minutes" integer DEFAULT 10 NOT NULL,
  "commission_percent_tenths" integer DEFAULT 120 NOT NULL,
  "extra_pack_and_ship_toman" integer DEFAULT 45000 NOT NULL,
  "safety_buffer_units" integer DEFAULT 2 NOT NULL,
  "rounding_step_toman" integer DEFAULT 50000 NOT NULL,
  "floor_margin_percent" integer DEFAULT 15 NOT NULL,
  "last_sync_at" timestamp DEFAULT now() NOT NULL,
  "updated_by_uid" text NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."marketplace_product_mappings" (
  "id" serial PRIMARY KEY NOT NULL,
  "channel_code" text NOT NULL,
  "variant_id" integer NOT NULL,
  "sku" text NOT NULL,
  "title_fa" text NOT NULL,
  "external_listing_id" text NOT NULL,
  "sync_enabled" boolean DEFAULT true NOT NULL,
  "pricing_strategy" text DEFAULT 'AUTO_COMMISSION_GROSS_UP' NOT NULL,
  "manual_price_toman" integer DEFAULT 0 NOT NULL,
  "commission_override_tenths" integer,
  "published_price_toman" integer NOT NULL,
  "published_stock" integer DEFAULT 0 NOT NULL,
  "last_synced_at" timestamp DEFAULT now() NOT NULL,
  "sync_status" text DEFAULT 'SYNCED' NOT NULL,
  "updated_by_uid" text NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."marketplace_orders" (
  "id" serial PRIMARY KEY NOT NULL,
  "external_order_code" text NOT NULL UNIQUE,
  "internal_order_number" text NOT NULL,
  "channel_code" text NOT NULL,
  "variant_id" integer NOT NULL,
  "sku" text NOT NULL,
  "product_title_fa" text NOT NULL,
  "quantity" integer NOT NULL,
  "warehouse_id" integer NOT NULL,
  "warehouse_name_fa" text NOT NULL,
  "customer_name_fa" text NOT NULL,
  "destination_city_fa" text NOT NULL,
  "gross_amount_toman" integer NOT NULL,
  "expected_commission_toman" integer NOT NULL,
  "expected_shipping_fee_toman" integer NOT NULL,
  "stock_deducted_atomically" boolean DEFAULT true NOT NULL,
  "fulfillment_status" text DEFAULT 'NEW_INBOUND' NOT NULL,
  "tracking_code" text,
  "ordered_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."marketplace_settlement_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "settlement_batch_code" text NOT NULL,
  "channel_code" text NOT NULL,
  "external_order_code" text NOT NULL,
  "jalali_period_fa" text NOT NULL,
  "gross_sale_toman" integer NOT NULL,
  "expected_commission_toman" integer NOT NULL,
  "expected_shipping_and_fees_toman" integer NOT NULL,
  "expected_net_payout_toman" integer NOT NULL,
  "actual_commission_deducted_toman" integer NOT NULL,
  "actual_penalty_or_extra_fee_toman" integer DEFAULT 0 NOT NULL,
  "actual_paid_toman" integer NOT NULL,
  "discrepancy_toman" integer NOT NULL,
  "reconciliation_status" text NOT NULL,
  "discrepancy_note_fa" text NOT NULL,
  "actor_uid" text NOT NULL,
  "settled_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."marketplace_sync_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "sync_code" text NOT NULL UNIQUE,
  "channel_code" text NOT NULL,
  "direction" text NOT NULL,
  "execution_mode" text NOT NULL,
  "status" text NOT NULL,
  "affected_count" integer DEFAULT 0 NOT NULL,
  "summary_fa" text NOT NULL,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."b2b_partners" (
  "id" serial PRIMARY KEY NOT NULL,
  "partner_code" text NOT NULL UNIQUE,
  "company_name_fa" text NOT NULL,
  "contact_name_fa" text NOT NULL,
  "mobile_phone" text NOT NULL,
  "national_id" text NOT NULL,
  "economic_code" text DEFAULT '' NOT NULL,
  "sheba_number" text NOT NULL,
  "guild_license_code" text DEFAULT '' NOT NULL,
  "tier_level" text DEFAULT 'BRONZE' NOT NULL,
  "verification_status" text DEFAULT 'PENDING' NOT NULL,
  "credit_limit_toman" integer DEFAULT 0 NOT NULL,
  "credit_used_toman" integer DEFAULT 0 NOT NULL,
  "credit_term_days" integer DEFAULT 30 NOT NULL,
  "notes_fa" text DEFAULT '' NOT NULL,
  "verified_by_uid" text,
  "verified_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."b2b_price_tiers" (
  "id" serial PRIMARY KEY NOT NULL,
  "variant_id" integer NOT NULL,
  "sku" text NOT NULL,
  "product_title_fa" text NOT NULL,
  "min_qty" integer NOT NULL,
  "max_qty" integer,
  "discount_percent_tenths" integer DEFAULT 50 NOT NULL,
  "override_unit_price_toman" integer DEFAULT 0 NOT NULL,
  "floor_margin_percent" integer DEFAULT 10 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "updated_by_uid" text NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."b2b_proforma_invoices" (
  "id" serial PRIMARY KEY NOT NULL,
  "proforma_code" text NOT NULL UNIQUE,
  "partner_id" integer NOT NULL REFERENCES "public"."b2b_partners"("id"),
  "partner_code" text NOT NULL,
  "company_name_fa" text NOT NULL,
  "items_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "subtotal_retail_toman" integer NOT NULL,
  "total_wholesale_toman" integer NOT NULL,
  "total_discount_toman" integer NOT NULL,
  "payment_mode" text DEFAULT 'INTERNAL_B2B_CREDIT' NOT NULL,
  "status" text DEFAULT 'ISSUED' NOT NULL,
  "valid_until_jalali_fa" text NOT NULL,
  "notes_fa" text DEFAULT '' NOT NULL,
  "created_by_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."product_bundles" (
  "id" serial PRIMARY KEY NOT NULL,
  "bundle_code" text NOT NULL UNIQUE,
  "slug" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "category_fa" text NOT NULL,
  "description_fa" text NOT NULL,
  "pricing_mode" text DEFAULT 'SUM_MINUS_PERCENT' NOT NULL,
  "bundle_discount_percent_tenths" integer DEFAULT 80 NOT NULL,
  "fixed_bundle_price_toman" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_by_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."product_bundle_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "bundle_id" integer NOT NULL REFERENCES "public"."product_bundles"("id"),
  "variant_id" integer NOT NULL,
  "sku" text NOT NULL,
  "title_fa" text NOT NULL,
  "qty_per_bundle" integer DEFAULT 1 NOT NULL,
  "unit_retail_price_toman" integer NOT NULL,
  "replacement_cost_toman" integer NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."bnpl_credit_transactions" (
  "id" serial PRIMARY KEY NOT NULL,
  "tx_code" text NOT NULL UNIQUE,
  "idempotency_key" text NOT NULL UNIQUE,
  "reference_code" text NOT NULL,
  "partner_id" integer,
  "partner_code" text,
  "customer_name_fa" text NOT NULL,
  "gateway_code" text NOT NULL,
  "total_amount_toman" integer NOT NULL,
  "down_payment_toman" integer DEFAULT 0 NOT NULL,
  "financed_amount_toman" integer NOT NULL,
  "installments_count" integer DEFAULT 4 NOT NULL,
  "fee_percent_tenths" integer DEFAULT 0 NOT NULL,
  "fee_amount_toman" integer DEFAULT 0 NOT NULL,
  "monthly_installment_toman" integer NOT NULL,
  "status" text DEFAULT 'APPROVED_ACTIVE' NOT NULL,
  "gateway_ref_code" text NOT NULL,
  "execution_mode" text DEFAULT 'SANDBOX_SIMULATION' NOT NULL,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."b2b_credit_installments" (
  "id" serial PRIMARY KEY NOT NULL,
  "installment_code" text NOT NULL UNIQUE,
  "tx_id" integer NOT NULL REFERENCES "public"."bnpl_credit_transactions"("id"),
  "tx_code" text NOT NULL,
  "partner_id" integer,
  "partner_code" text,
  "installment_number" integer NOT NULL,
  "due_date_jalali_fa" text NOT NULL,
  "amount_toman" integer NOT NULL,
  "status" text DEFAULT 'UPCOMING' NOT NULL,
  "paid_at" timestamp,
  "settled_by_uid" text
);

CREATE TABLE IF NOT EXISTS "public"."crm_customer_profiles" (
  "id" serial PRIMARY KEY NOT NULL,
  "customer_code" text NOT NULL UNIQUE,
  "full_name_fa" text NOT NULL,
  "mobile_phone" text NOT NULL UNIQUE,
  "birthday_jalali_fa" text DEFAULT '' NOT NULL,
  "city_fa" text DEFAULT 'تهران' NOT NULL,
  "total_orders_count" integer DEFAULT 0 NOT NULL,
  "total_spend_toman" integer DEFAULT 0 NOT NULL,
  "last_order_days_ago" integer DEFAULT 0 NOT NULL,
  "r_score" integer DEFAULT 3 NOT NULL,
  "f_score" integer DEFAULT 1 NOT NULL,
  "m_score" integer DEFAULT 1 NOT NULL,
  "rfm_segment" text DEFAULT 'POTENTIAL' NOT NULL,
  "loyalty_points" integer DEFAULT 0 NOT NULL,
  "loyalty_tier_fa" text DEFAULT 'برنزی' NOT NULL,
  "abandoned_cart_hours_ago" integer,
  "abandoned_cart_sku" text,
  "abandoned_cart_value_toman" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."loyalty_point_ledgers" (
  "id" serial PRIMARY KEY NOT NULL,
  "tx_code" text NOT NULL UNIQUE,
  "customer_id" integer NOT NULL REFERENCES "public"."crm_customer_profiles"("id"),
  "customer_code" text NOT NULL,
  "delta_points" integer NOT NULL,
  "reason_fa" text NOT NULL,
  "coupon_code_issued" text,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."crm_customer_notes" (
  "id" serial PRIMARY KEY NOT NULL,
  "customer_id" integer NOT NULL REFERENCES "public"."crm_customer_profiles"("id"),
  "customer_code" text NOT NULL,
  "note_text_fa" text NOT NULL,
  "category_fa" text DEFAULT 'پیگیری فروش' NOT NULL,
  "author_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."marketing_automation_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "log_code" text NOT NULL UNIQUE,
  "idempotency_key" text NOT NULL UNIQUE,
  "trigger_type" text NOT NULL,
  "customer_code" text NOT NULL,
  "mobile_phone" text NOT NULL,
  "discount_code" text,
  "message_fa" text NOT NULL,
  "delivery_status" text DEFAULT 'SIMULATED' NOT NULL,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."back_in_stock_alerts" (
  "id" serial PRIMARY KEY NOT NULL,
  "alert_code" text NOT NULL UNIQUE,
  "variant_id" integer NOT NULL,
  "sku" text NOT NULL,
  "product_title_fa" text NOT NULL,
  "customer_name_fa" text NOT NULL,
  "mobile_phone" text NOT NULL,
  "status" text DEFAULT 'WAITING' NOT NULL,
  "notified_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."product_complements" (
  "id" serial PRIMARY KEY NOT NULL,
  "rule_code" text NOT NULL UNIQUE,
  "source_variant_id" integer NOT NULL,
  "source_sku" text NOT NULL,
  "source_title_fa" text NOT NULL,
  "target_variant_id" integer NOT NULL,
  "target_sku" text NOT NULL,
  "target_title_fa" text NOT NULL,
  "reason_fa" text NOT NULL,
  "bundle_discount_percent" integer DEFAULT 5 NOT NULL,
  "co_occurrence_rate_percent" integer DEFAULT 42 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "updated_by_uid" text NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."campaign_landing_pages" (
  "id" serial PRIMARY KEY NOT NULL,
  "campaign_code" text NOT NULL UNIQUE,
  "slug" text NOT NULL UNIQUE,
  "title_fa" text NOT NULL,
  "subtitle_fa" text NOT NULL,
  "hero_cta_label_fa" text NOT NULL,
  "discount_code" text DEFAULT '' NOT NULL,
  "featured_skus_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "benefits_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "form_fields_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "status" text DEFAULT 'PUBLISHED' NOT NULL,
  "submissions_count" integer DEFAULT 0 NOT NULL,
  "created_by_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."campaign_form_submissions" (
  "id" serial PRIMARY KEY NOT NULL,
  "submission_code" text NOT NULL UNIQUE,
  "campaign_code" text NOT NULL,
  "slug" text NOT NULL,
  "customer_name_fa" text NOT NULL,
  "mobile_phone" text NOT NULL,
  "answers_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "linked_customer_code" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."competitor_monitor_targets" (
  "id" serial PRIMARY KEY NOT NULL,
  "target_code" text NOT NULL UNIQUE,
  "variant_id" integer NOT NULL,
  "sku" text NOT NULL,
  "source_channel" text NOT NULL,
  "competitor_name_fa" text NOT NULL,
  "target_url" text NOT NULL,
  "hostname" text NOT NULL,
  "price_selector_hint" text DEFAULT '' NOT NULL,
  "is_domain_approved" boolean DEFAULT true NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "last_scraped_at" timestamp,
  "last_scrape_status" text DEFAULT 'PENDING' NOT NULL,
  "created_by_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."competitor_price_snapshots" (
  "id" serial PRIMARY KEY NOT NULL,
  "snapshot_code" text NOT NULL UNIQUE,
  "target_code" text NOT NULL,
  "variant_id" integer NOT NULL,
  "sku" text NOT NULL,
  "source_channel" text NOT NULL,
  "seller_name_fa" text NOT NULL,
  "observed_price_toman" integer NOT NULL,
  "in_stock" boolean DEFAULT true NOT NULL,
  "capture_method" text DEFAULT 'URL_SCRAPE' NOT NULL,
  "scrape_mode" text DEFAULT 'SANDBOX_SIMULATED' NOT NULL,
  "source_url" text DEFAULT '' NOT NULL,
  "captured_by_uid" text NOT NULL,
  "captured_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."repricing_rules" (
  "id" serial PRIMARY KEY NOT NULL,
  "variant_id" integer NOT NULL UNIQUE,
  "sku" text NOT NULL,
  "strategy_mode" text DEFAULT 'UNDERCUT_FIXED' NOT NULL,
  "undercut_step_toman" integer DEFAULT 50000 NOT NULL,
  "rounding_step_toman" integer DEFAULT 10000 NOT NULL,
  "min_margin_percent" integer DEFAULT 10 NOT NULL,
  "require_manager_approval" boolean DEFAULT true NOT NULL,
  "ignore_out_of_stock_competitors" boolean DEFAULT true NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "updated_by_uid" text NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."repricing_drafts" (
  "id" serial PRIMARY KEY NOT NULL,
  "draft_code" text NOT NULL UNIQUE,
  "variant_id" integer NOT NULL,
  "sku" text NOT NULL,
  "product_title_fa" text NOT NULL,
  "current_price_toman" integer NOT NULL,
  "lowest_competitor_price_toman" integer NOT NULL,
  "lowest_competitor_source_fa" text NOT NULL,
  "replacement_cost_toman" integer NOT NULL,
  "floor_price_toman" integer NOT NULL,
  "proposed_price_toman" integer NOT NULL,
  "floor_lock_triggered" boolean DEFAULT false NOT NULL,
  "status" text DEFAULT 'PENDING_APPROVAL' NOT NULL,
  "reason_fa" text NOT NULL,
  "created_by_uid" text NOT NULL,
  "reviewed_by_uid" text,
  "reviewed_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."competitor_unfair_alerts" (
  "id" serial PRIMARY KEY NOT NULL,
  "alert_code" text NOT NULL UNIQUE,
  "variant_id" integer NOT NULL,
  "sku" text NOT NULL,
  "product_title_fa" text NOT NULL,
  "competitor_seller_fa" text NOT NULL,
  "source_channel" text NOT NULL,
  "competitor_price_toman" integer NOT NULL,
  "floor_price_toman" integer NOT NULL,
  "gap_below_floor_toman" integer NOT NULL,
  "status" text DEFAULT 'OPEN' NOT NULL,
  "note_fa" text DEFAULT '' NOT NULL,
  "resolved_by_uid" text,
  "resolved_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."taxpayer_profiles" (
  "id" serial PRIMARY KEY NOT NULL,
  "profile_code" text NOT NULL UNIQUE,
  "memory_id" text NOT NULL,
  "seller_title_fa" text NOT NULL,
  "seller_legal_national_id" text NOT NULL,
  "seller_economic_code" text NOT NULL,
  "seller_postal_code" text NOT NULL,
  "seller_address_fa" text NOT NULL,
  "default_vat_rate" integer DEFAULT 10 NOT NULL,
  "carpoosheh_endpoint" text DEFAULT 'https://tp.tax.gov.ir/requestsmanager' NOT NULL,
  "sandbox_mode" boolean DEFAULT true NOT NULL,
  "updated_by_uid" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."tax_product_mappings" (
  "id" serial PRIMARY KEY NOT NULL,
  "variant_id" integer NOT NULL UNIQUE,
  "sku" text NOT NULL UNIQUE,
  "product_title_fa" text NOT NULL,
  "sstid" text NOT NULL,
  "sstid_title_fa" text NOT NULL,
  "measurement_unit_fa" text DEFAULT 'عدد' NOT NULL,
  "vat_rate" integer DEFAULT 10 NOT NULL,
  "is_exempt" boolean DEFAULT false NOT NULL,
  "updated_by_uid" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."official_tax_invoices" (
  "id" serial PRIMARY KEY NOT NULL,
  "invoice_number" text NOT NULL UNIQUE,
  "order_number" text NOT NULL,
  "invoice_type" text NOT NULL,
  "buyer_type_fa" text NOT NULL,
  "buyer_name_fa" text NOT NULL,
  "buyer_national_or_legal_id" text DEFAULT '' NOT NULL,
  "buyer_economic_code" text DEFAULT '' NOT NULL,
  "buyer_postal_code" text DEFAULT '' NOT NULL,
  "buyer_phone" text DEFAULT '' NOT NULL,
  "buyer_address_fa" text DEFAULT '' NOT NULL,
  "items_json" jsonb NOT NULL,
  "subtotal_toman" integer NOT NULL,
  "discount_total_toman" integer DEFAULT 0 NOT NULL,
  "vat_total_toman" integer NOT NULL,
  "payable_total_toman" integer NOT NULL,
  "tax_id_22" text NOT NULL UNIQUE,
  "serial_number_10" text NOT NULL,
  "moadian_status" text DEFAULT 'READY_TO_SEND' NOT NULL,
  "moadian_reference_code" text,
  "moadian_message_fa" text DEFAULT '' NOT NULL,
  "issued_by_uid" text NOT NULL,
  "sent_at" timestamp,
  "settled_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."moadian_submission_logs" (
  "id" serial PRIMARY KEY NOT NULL,
  "log_code" text NOT NULL UNIQUE,
  "invoice_id" integer NOT NULL,
  "invoice_number" text NOT NULL,
  "tax_id_22" text NOT NULL,
  "action_type" text NOT NULL,
  "status_after" text NOT NULL,
  "reference_code" text,
  "payload_snapshot_json" jsonb NOT NULL,
  "response_message_fa" text NOT NULL,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."courier_shipments" (
  "id" serial PRIMARY KEY NOT NULL,
  "shipment_code" text NOT NULL UNIQUE,
  "order_number" text NOT NULL,
  "origin_warehouse_id" integer NOT NULL,
  "origin_warehouse_name_fa" text NOT NULL,
  "carrier_code" text NOT NULL,
  "service_name_fa" text NOT NULL,
  "recipient_name_fa" text NOT NULL,
  "recipient_phone" text NOT NULL,
  "destination_city_fa" text NOT NULL,
  "recipient_address_fa" text NOT NULL,
  "recipient_postal_code" text NOT NULL,
  "weight_grams" integer NOT NULL,
  "declared_value_toman" integer NOT NULL,
  "quoted_shipping_toman" integer NOT NULL,
  "estimated_days_fa" text NOT NULL,
  "tracking_barcode" text,
  "api_provider_ref" text,
  "shipment_status" text DEFAULT 'PENDING_BARCODE' NOT NULL,
  "batch_print_count" integer DEFAULT 0 NOT NULL,
  "last_printed_at" timestamp,
  "tracking_history_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "items_summary_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_by_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."vendor_applications" (
  "id" serial PRIMARY KEY NOT NULL,
  "vendor_code" text NOT NULL UNIQUE,
  "linked_vendor_id" integer,
  "shop_name_fa" text NOT NULL,
  "owner_name_fa" text NOT NULL,
  "entity_type" text NOT NULL,
  "national_or_legal_id" text NOT NULL,
  "mobile" text NOT NULL,
  "sheba_number" text NOT NULL,
  "primary_category_slug" text NOT NULL,
  "city_fa" text NOT NULL,
  "custom_commission_percent" integer,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "reviewed_by_uid" text,
  "reviewed_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."category_commission_rules" (
  "id" serial PRIMARY KEY NOT NULL,
  "category_slug" text NOT NULL UNIQUE,
  "category_title_fa" text NOT NULL,
  "domain_type" text NOT NULL,
  "commission_percent" integer NOT NULL,
  "payment_gateway_fee_percent" double precision DEFAULT 1.2 NOT NULL,
  "commission_vat_percent" integer DEFAULT 10 NOT NULL,
  "settlement_cycle_days" integer DEFAULT 7 NOT NULL,
  "updated_by_uid" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."vendor_ledger_entries" (
  "id" serial PRIMARY KEY NOT NULL,
  "entry_code" text NOT NULL UNIQUE,
  "vendor_code" text NOT NULL,
  "vendor_name_fa" text NOT NULL,
  "order_number" text NOT NULL,
  "category_slug" text NOT NULL,
  "gross_amount_toman" integer NOT NULL,
  "commission_rate_percent" integer NOT NULL,
  "marketplace_commission_toman" integer NOT NULL,
  "commission_vat_toman" integer NOT NULL,
  "gateway_fee_toman" integer NOT NULL,
  "net_vendor_payout_toman" integer NOT NULL,
  "payout_status" text DEFAULT 'AVAILABLE_FOR_PAYOUT' NOT NULL,
  "payout_reference_code" text,
  "settled_by_uid" text,
  "settled_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."affiliate_partners" (
  "id" serial PRIMARY KEY NOT NULL,
  "affiliate_code" text NOT NULL UNIQUE,
  "partner_name_fa" text NOT NULL,
  "mobile" text NOT NULL,
  "national_code" text NOT NULL,
  "sheba_number" text NOT NULL,
  "channel_title_fa" text NOT NULL,
  "commission_percent" integer DEFAULT 5 NOT NULL,
  "clicks_count" integer DEFAULT 0 NOT NULL,
  "conversions_count" integer DEFAULT 0 NOT NULL,
  "total_earned_toman" integer DEFAULT 0 NOT NULL,
  "paid_out_toman" integer DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'ACTIVE' NOT NULL,
  "created_by_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."affiliate_commission_events" (
  "id" serial PRIMARY KEY NOT NULL,
  "event_code" text NOT NULL UNIQUE,
  "affiliate_code" text NOT NULL,
  "partner_name_fa" text NOT NULL,
  "order_number" text NOT NULL,
  "buyer_mobile" text NOT NULL,
  "order_net_amount_toman" integer NOT NULL,
  "commission_percent" integer NOT NULL,
  "commission_amount_toman" integer NOT NULL,
  "fraud_check_status" text DEFAULT 'PASSED' NOT NULL,
  "payout_status" text DEFAULT 'APPROVED_PAYABLE' NOT NULL,
  "payout_reference_code" text,
  "note_fa" text DEFAULT '' NOT NULL,
  "actor_uid" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."mobile_app_configs" (
  "id" serial PRIMARY KEY NOT NULL,
  "config_key" text NOT NULL UNIQUE,
  "android_latest_version" text DEFAULT '1.4.0' NOT NULL,
  "android_min_supported_version" text DEFAULT '1.2.0' NOT NULL,
  "ios_latest_version" text DEFAULT '1.4.0' NOT NULL,
  "ios_min_supported_version" text DEFAULT '1.2.0' NOT NULL,
  "deep_link_scheme" text DEFAULT 'fajrgostar://' NOT NULL,
  "universal_link_domain" text DEFAULT 'https://fajrgostar.ir' NOT NULL,
  "mobile_api_enabled" boolean DEFAULT true NOT NULL,
  "push_notifications_enabled" boolean DEFAULT true NOT NULL,
  "force_update_message_fa" text DEFAULT 'نسخه جدید اپلیکیشن ابزار و کمپینگ فجر گستر منتشر شده است.' NOT NULL,
  "updated_by_uid" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
