-- ============================================================================
-- FINGER CHOPS VENTURES — SUPABASE POSTGRESQL SCHEMA (45 TABLES + SYSTEM)
-- Removes Google Apps Script concurrency & timeout limits.
-- Multi-tenant ready (tenant_id), ACID transactions, Row-Level Security.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Auto-update _updated_at trigger function
CREATE OR REPLACE FUNCTION public.fcv_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW._updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- SYSTEM TABLES (Replaces CacheService & PropertiesService for Horizontal Scale)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.app_sessions (
  token TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  staff_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_sessions_staff ON public.app_sessions (tenant_id, staff_id);
CREATE INDEX IF NOT EXISTS idx_app_sessions_exp ON public.app_sessions (expires_at);

CREATE TABLE IF NOT EXISTS public.app_session_revocations (
  tenant_id TEXT NOT NULL DEFAULT 'default',
  staff_id TEXT NOT NULL,
  revoked_at_ms BIGINT NOT NULL,
  PRIMARY KEY (tenant_id, staff_id)
);

CREATE TABLE IF NOT EXISTS public.auth_challenges (
  challenge_token TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  payload JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_auth_challenges_exp ON public.auth_challenges (expires_at);

CREATE TABLE IF NOT EXISTS public.totp_replay_guard (
  replay_key TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS public.app_properties (
  tenant_id TEXT NOT NULL DEFAULT 'default',
  prop_key TEXT NOT NULL,
  prop_value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, prop_key)
);

-- ============================================================================
-- 45 CORE BUSINESS TABLES (1:1 Normalized Migration from Google Sheets)
-- ============================================================================

-- Sheet: Orders (29 columns)
CREATE TABLE IF NOT EXISTS public.orders (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  order_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  phone_whatsapp TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  pickup_date TEXT NOT NULL DEFAULT '',
  pickup_time TEXT NOT NULL DEFAULT '',
  notify_channels TEXT NOT NULL DEFAULT '',
  items_ordered TEXT NOT NULL DEFAULT '',
  total_units TEXT NOT NULL DEFAULT '',
  total_amount_ngn TEXT NOT NULL DEFAULT '',
  payment_ref TEXT NOT NULL DEFAULT '',
  receipt_link TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  last_notified_at TEXT NOT NULL DEFAULT '',
  last_notified_via TEXT NOT NULL DEFAULT '',
  driver_pickup_notes TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '',
  customer_code TEXT NOT NULL DEFAULT '',
  payment_type TEXT NOT NULL DEFAULT '',
  credit_due_date TEXT NOT NULL DEFAULT '',
  credit_approval_status TEXT NOT NULL DEFAULT '',
  credit_approved_by TEXT NOT NULL DEFAULT '',
  amount_paid_ngn TEXT NOT NULL DEFAULT '',
  balance_due_ngn TEXT NOT NULL DEFAULT '',
  credit_payment_status TEXT NOT NULL DEFAULT '',
  order_source TEXT NOT NULL DEFAULT '',
  placed_by_staff TEXT NOT NULL DEFAULT '',
  placed_by_role TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_tenant ON public.orders (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_orders_biz_id ON public.orders (tenant_id, order_id);
DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Customers (16 columns)
CREATE TABLE IF NOT EXISTS public.customers (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  customer_code TEXT NOT NULL DEFAULT '',
  customer_business_name TEXT NOT NULL DEFAULT '',
  phone_whatsapp TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  access_pin TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  default_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT '',
  mfa_enabled TEXT NOT NULL DEFAULT '',
  mfa_method TEXT NOT NULL DEFAULT '',
  totp_secret TEXT NOT NULL DEFAULT '',
  must_change_password TEXT NOT NULL DEFAULT '',
  credit_enabled TEXT NOT NULL DEFAULT '',
  credit_limit_ngn TEXT NOT NULL DEFAULT '',
  credit_terms_days TEXT NOT NULL DEFAULT '',
  credit_used_ngn TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_tenant ON public.customers (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_customers_biz_id ON public.customers (tenant_id, customer_code);
DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Staff_Users (14 columns)
CREATE TABLE IF NOT EXISTS public.staff_users (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  staff_id TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  pin TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT '',
  last_login TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  mfa_enabled TEXT NOT NULL DEFAULT '',
  mfa_method TEXT NOT NULL DEFAULT '',
  totp_secret TEXT NOT NULL DEFAULT '',
  must_change_password TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_staff_users_tenant ON public.staff_users (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_staff_users_biz_id ON public.staff_users (tenant_id, staff_id);
DROP TRIGGER IF EXISTS trg_staff_users_updated_at ON public.staff_users;
CREATE TRIGGER trg_staff_users_updated_at BEFORE UPDATE ON public.staff_users FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Products (6 columns)
CREATE TABLE IF NOT EXISTS public.products (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  product_id TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  wholesale_price_ngn TEXT NOT NULL DEFAULT '',
  tag TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  active TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_tenant ON public.products (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_products_biz_id ON public.products (tenant_id, product_id);
DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Settings (2 columns)
CREATE TABLE IF NOT EXISTS public.settings (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  col_key TEXT NOT NULL DEFAULT '',
  col_value TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_settings_tenant ON public.settings (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_settings_biz_id ON public.settings (tenant_id, col_key);
DROP TRIGGER IF EXISTS trg_settings_updated_at ON public.settings;
CREATE TRIGGER trg_settings_updated_at BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Audit_Log (5 columns)
CREATE TABLE IF NOT EXISTS public.audit_log (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  timestamp TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_log_tenant ON public.audit_log (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_biz_id ON public.audit_log (tenant_id, timestamp);
DROP TRIGGER IF EXISTS trg_audit_log_updated_at ON public.audit_log;
CREATE TRIGGER trg_audit_log_updated_at BEFORE UPDATE ON public.audit_log FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Marketer_Sales (24 columns)
CREATE TABLE IF NOT EXISTS public.marketer_sales (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  record_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  marketer_name TEXT NOT NULL DEFAULT '',
  marketer_staff_id TEXT NOT NULL DEFAULT '',
  sales_point TEXT NOT NULL DEFAULT '',
  items_collected_summary TEXT NOT NULL DEFAULT '',
  total_collected TEXT NOT NULL DEFAULT '',
  total_pickup_value_ngn TEXT NOT NULL DEFAULT '',
  pickup_approval_status TEXT NOT NULL DEFAULT '',
  pickup_approved_by TEXT NOT NULL DEFAULT '',
  pickup_approved_at TEXT NOT NULL DEFAULT '',
  pickup_notes TEXT NOT NULL DEFAULT '',
  total_sold TEXT NOT NULL DEFAULT '',
  total_returned TEXT NOT NULL DEFAULT '',
  variance TEXT NOT NULL DEFAULT '',
  expected_sales_value_ngn TEXT NOT NULL DEFAULT '',
  amount_remitted_ngn TEXT NOT NULL DEFAULT '',
  remittance_balance_ngn TEXT NOT NULL DEFAULT '',
  return_approval_status TEXT NOT NULL DEFAULT '',
  return_approved_by TEXT NOT NULL DEFAULT '',
  return_approved_at TEXT NOT NULL DEFAULT '',
  return_settlement_notes TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_marketer_sales_tenant ON public.marketer_sales (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_marketer_sales_biz_id ON public.marketer_sales (tenant_id, record_id);
DROP TRIGGER IF EXISTS trg_marketer_sales_updated_at ON public.marketer_sales;
CREATE TRIGGER trg_marketer_sales_updated_at BEFORE UPDATE ON public.marketer_sales FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Raw_Materials (13 columns)
CREATE TABLE IF NOT EXISTS public.raw_materials (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  material_id TEXT NOT NULL DEFAULT '',
  material_name TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  current_stock TEXT NOT NULL DEFAULT '',
  reorder_level_min TEXT NOT NULL DEFAULT '',
  max_par_level TEXT NOT NULL DEFAULT '',
  unit_cost_ngn TEXT NOT NULL DEFAULT '',
  stock_value_ngn TEXT NOT NULL DEFAULT '',
  stock_status TEXT NOT NULL DEFAULT '',
  storage_location TEXT NOT NULL DEFAULT '',
  last_restocked_at TEXT NOT NULL DEFAULT '',
  active TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_raw_materials_tenant ON public.raw_materials (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_raw_materials_biz_id ON public.raw_materials (tenant_id, material_id);
DROP TRIGGER IF EXISTS trg_raw_materials_updated_at ON public.raw_materials;
CREATE TRIGGER trg_raw_materials_updated_at BEFORE UPDATE ON public.raw_materials FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Inventory_Transactions (33 columns)
CREATE TABLE IF NOT EXISTS public.inventory_transactions (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  txn_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  txn_type TEXT NOT NULL DEFAULT '',
  material_id TEXT NOT NULL DEFAULT '',
  material_name TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  quantity TEXT NOT NULL DEFAULT '',
  unit_cost_ngn TEXT NOT NULL DEFAULT '',
  total_value_ngn TEXT NOT NULL DEFAULT '',
  supplier_destination TEXT NOT NULL DEFAULT '',
  waybill_invoice_ref TEXT NOT NULL DEFAULT '',
  storage_location TEXT NOT NULL DEFAULT '',
  stock_before TEXT NOT NULL DEFAULT '',
  stock_after TEXT NOT NULL DEFAULT '',
  requested_by TEXT NOT NULL DEFAULT '',
  requested_role TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT '',
  l1_approved_by TEXT NOT NULL DEFAULT '',
  l1_approved_at TEXT NOT NULL DEFAULT '',
  l2_approved_by TEXT NOT NULL DEFAULT '',
  l2_approved_at TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  waybill_receipt_url TEXT NOT NULL DEFAULT '',
  batch_lot_no TEXT NOT NULL DEFAULT '',
  manufacture_date TEXT NOT NULL DEFAULT '',
  expiry_date TEXT NOT NULL DEFAULT '',
  shelf_life_status TEXT NOT NULL DEFAULT '',
  qaqc_status TEXT NOT NULL DEFAULT '',
  qaqc_checklist_json TEXT NOT NULL DEFAULT '',
  qaqc_vetted_by TEXT NOT NULL DEFAULT '',
  qaqc_vetted_at TEXT NOT NULL DEFAULT '',
  qaqc_notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_tenant ON public.inventory_transactions (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_biz_id ON public.inventory_transactions (tenant_id, txn_id);
DROP TRIGGER IF EXISTS trg_inventory_transactions_updated_at ON public.inventory_transactions;
CREATE TRIGGER trg_inventory_transactions_updated_at BEFORE UPDATE ON public.inventory_transactions FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: PreMix_Stock (10 columns)
CREATE TABLE IF NOT EXISTS public.premix_stock (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  material_id TEXT NOT NULL DEFAULT '',
  material_name TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  total_received TEXT NOT NULL DEFAULT '',
  total_issued TEXT NOT NULL DEFAULT '',
  current_premix_stock TEXT NOT NULL DEFAULT '',
  unit_cost_ngn TEXT NOT NULL DEFAULT '',
  stock_value_ngn TEXT NOT NULL DEFAULT '',
  last_updated_at TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_premix_stock_tenant ON public.premix_stock (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_premix_stock_biz_id ON public.premix_stock (tenant_id, material_id);
DROP TRIGGER IF EXISTS trg_premix_stock_updated_at ON public.premix_stock;
CREATE TRIGGER trg_premix_stock_updated_at BEFORE UPDATE ON public.premix_stock FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: PreMix_Receives (18 columns)
CREATE TABLE IF NOT EXISTS public.premix_receives (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  receive_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  store_txn_id TEXT NOT NULL DEFAULT '',
  material_id TEXT NOT NULL DEFAULT '',
  material_name TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  qty_issued_by_store TEXT NOT NULL DEFAULT '',
  qty_confirmed_by_premix TEXT NOT NULL DEFAULT '',
  transit_variance TEXT NOT NULL DEFAULT '',
  unit_cost_ngn TEXT NOT NULL DEFAULT '',
  total_value_ngn TEXT NOT NULL DEFAULT '',
  batch_ref TEXT NOT NULL DEFAULT '',
  store_approved_by TEXT NOT NULL DEFAULT '',
  receipt_status TEXT NOT NULL DEFAULT '',
  received_by TEXT NOT NULL DEFAULT '',
  received_at TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_premix_receives_tenant ON public.premix_receives (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_premix_receives_biz_id ON public.premix_receives (tenant_id, receive_id);
DROP TRIGGER IF EXISTS trg_premix_receives_updated_at ON public.premix_receives;
CREATE TRIGGER trg_premix_receives_updated_at BEFORE UPDATE ON public.premix_receives FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: PreMix_Issues (19 columns)
CREATE TABLE IF NOT EXISTS public.premix_issues (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  issue_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  issue_mode TEXT NOT NULL DEFAULT '',
  premix_batch_name TEXT NOT NULL DEFAULT '',
  target_bread_product TEXT NOT NULL DEFAULT '',
  output_qty TEXT NOT NULL DEFAULT '',
  output_unit TEXT NOT NULL DEFAULT '',
  production_shift_team TEXT NOT NULL DEFAULT '',
  receiving_operator TEXT NOT NULL DEFAULT '',
  ingredients_summary TEXT NOT NULL DEFAULT '',
  total_material_cost_ngn TEXT NOT NULL DEFAULT '',
  prepared_by TEXT NOT NULL DEFAULT '',
  prepared_role TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT '',
  approved_by TEXT NOT NULL DEFAULT '',
  approved_at TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  ingredients_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_premix_issues_tenant ON public.premix_issues (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_premix_issues_biz_id ON public.premix_issues (tenant_id, issue_id);
DROP TRIGGER IF EXISTS trg_premix_issues_updated_at ON public.premix_issues;
CREATE TRIGGER trg_premix_issues_updated_at BEFORE UPDATE ON public.premix_issues FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Mixing_Stock (11 columns)
CREATE TABLE IF NOT EXISTS public.mixing_stock (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  item_id TEXT NOT NULL DEFAULT '',
  item_name TEXT NOT NULL DEFAULT '',
  item_type TEXT NOT NULL DEFAULT '',
  source_unit TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  total_received TEXT NOT NULL DEFAULT '',
  total_used_in_dough TEXT NOT NULL DEFAULT '',
  current_mixing_stock TEXT NOT NULL DEFAULT '',
  unit_cost_ngn TEXT NOT NULL DEFAULT '',
  stock_value_ngn TEXT NOT NULL DEFAULT '',
  last_updated_at TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mixing_stock_tenant ON public.mixing_stock (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_mixing_stock_biz_id ON public.mixing_stock (tenant_id, item_id);
DROP TRIGGER IF EXISTS trg_mixing_stock_updated_at ON public.mixing_stock;
CREATE TRIGGER trg_mixing_stock_updated_at BEFORE UPDATE ON public.mixing_stock FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Mixing_Receives (19 columns)
CREATE TABLE IF NOT EXISTS public.mixing_receives (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  receive_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  source_unit TEXT NOT NULL DEFAULT '',
  source_ref_id TEXT NOT NULL DEFAULT '',
  item_type TEXT NOT NULL DEFAULT '',
  item_id TEXT NOT NULL DEFAULT '',
  item_name TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  qty_issued TEXT NOT NULL DEFAULT '',
  qty_confirmed TEXT NOT NULL DEFAULT '',
  transit_variance TEXT NOT NULL DEFAULT '',
  unit_cost_ngn TEXT NOT NULL DEFAULT '',
  total_value_ngn TEXT NOT NULL DEFAULT '',
  source_approved_by TEXT NOT NULL DEFAULT '',
  receipt_status TEXT NOT NULL DEFAULT '',
  received_by TEXT NOT NULL DEFAULT '',
  received_at TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mixing_receives_tenant ON public.mixing_receives (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_mixing_receives_biz_id ON public.mixing_receives (tenant_id, receive_id);
DROP TRIGGER IF EXISTS trg_mixing_receives_updated_at ON public.mixing_receives;
CREATE TRIGGER trg_mixing_receives_updated_at BEFORE UPDATE ON public.mixing_receives FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Mixing_Batches (22 columns)
CREATE TABLE IF NOT EXISTS public.mixing_batches (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  dough_batch_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  production_shift TEXT NOT NULL DEFAULT '',
  mixer_machine TEXT NOT NULL DEFAULT '',
  target_bread_product TEXT NOT NULL DEFAULT '',
  dough_output_qty TEXT NOT NULL DEFAULT '',
  dough_unit TEXT NOT NULL DEFAULT '',
  expected_loaf_yield TEXT NOT NULL DEFAULT '',
  mixing_time_mins TEXT NOT NULL DEFAULT '',
  water_ice_qty_l TEXT NOT NULL DEFAULT '',
  dough_temp_c TEXT NOT NULL DEFAULT '',
  inputs_summary TEXT NOT NULL DEFAULT '',
  total_input_cost_ngn TEXT NOT NULL DEFAULT '',
  prepared_by TEXT NOT NULL DEFAULT '',
  prepared_role TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT '',
  verified_by TEXT NOT NULL DEFAULT '',
  verified_at TEXT NOT NULL DEFAULT '',
  receiving_baker TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  inputs_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mixing_batches_tenant ON public.mixing_batches (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_mixing_batches_biz_id ON public.mixing_batches (tenant_id, dough_batch_id);
DROP TRIGGER IF EXISTS trg_mixing_batches_updated_at ON public.mixing_batches;
CREATE TRIGGER trg_mixing_batches_updated_at BEFORE UPDATE ON public.mixing_batches FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Baking_Batches (21 columns)
CREATE TABLE IF NOT EXISTS public.baking_batches (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  batch_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  production_shift TEXT NOT NULL DEFAULT '',
  oven_line TEXT NOT NULL DEFAULT '',
  lead_baker TEXT NOT NULL DEFAULT '',
  baker_staff_id TEXT NOT NULL DEFAULT '',
  linked_premix_issue_id TEXT NOT NULL DEFAULT '',
  premix_input_ref TEXT NOT NULL DEFAULT '',
  baked_products_summary TEXT NOT NULL DEFAULT '',
  total_successful_loaves TEXT NOT NULL DEFAULT '',
  total_rejected_damaged TEXT NOT NULL DEFAULT '',
  yield_rate_pct TEXT NOT NULL DEFAULT '',
  wholesale_output_value_ngn TEXT NOT NULL DEFAULT '',
  crates_trays TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT '',
  verified_by TEXT NOT NULL DEFAULT '',
  verified_at TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '',
  logged_by_role TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_baking_batches_tenant ON public.baking_batches (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_baking_batches_biz_id ON public.baking_batches (tenant_id, batch_id);
DROP TRIGGER IF EXISTS trg_baking_batches_updated_at ON public.baking_batches;
CREATE TRIGGER trg_baking_batches_updated_at BEFORE UPDATE ON public.baking_batches FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Finished_Goods_Stock (10 columns)
CREATE TABLE IF NOT EXISTS public.finished_goods_stock (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  product_id TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  wholesale_price_ngn TEXT NOT NULL DEFAULT '',
  total_baked_successful TEXT NOT NULL DEFAULT '',
  total_released TEXT NOT NULL DEFAULT '',
  current_baked_stock TEXT NOT NULL DEFAULT '',
  stock_value_ngn TEXT NOT NULL DEFAULT '',
  last_baked_at TEXT NOT NULL DEFAULT '',
  last_updated_at TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_finished_goods_stock_tenant ON public.finished_goods_stock (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_finished_goods_stock_biz_id ON public.finished_goods_stock (tenant_id, product_id);
DROP TRIGGER IF EXISTS trg_finished_goods_stock_updated_at ON public.finished_goods_stock;
CREATE TRIGGER trg_finished_goods_stock_updated_at BEFORE UPDATE ON public.finished_goods_stock FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Packaging_QAQC (21 columns)
CREATE TABLE IF NOT EXISTS public.packaging_qaqc (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  pkg_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  baking_batch_id TEXT NOT NULL DEFAULT '',
  production_shift TEXT NOT NULL DEFAULT '',
  oven_line TEXT NOT NULL DEFAULT '',
  lead_baker TEXT NOT NULL DEFAULT '',
  total_baked_received TEXT NOT NULL DEFAULT '',
  total_perfect_grade_a TEXT NOT NULL DEFAULT '',
  total_non_perfect_sellable_grade_b TEXT NOT NULL DEFAULT '',
  total_damaged_grade_c TEXT NOT NULL DEFAULT '',
  sorting_variance TEXT NOT NULL DEFAULT '',
  wraps_nylons_used TEXT NOT NULL DEFAULT '',
  packaging_line TEXT NOT NULL DEFAULT '',
  sorting_summary TEXT NOT NULL DEFAULT '',
  qaqc_status TEXT NOT NULL DEFAULT '',
  sorted_packed_by TEXT NOT NULL DEFAULT '',
  qaqc_inspector TEXT NOT NULL DEFAULT '',
  qaqc_approved_at TEXT NOT NULL DEFAULT '',
  qaqc_notes TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_packaging_qaqc_tenant ON public.packaging_qaqc (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_packaging_qaqc_biz_id ON public.packaging_qaqc (tenant_id, pkg_id);
DROP TRIGGER IF EXISTS trg_packaging_qaqc_updated_at ON public.packaging_qaqc;
CREATE TRIGGER trg_packaging_qaqc_updated_at BEFORE UPDATE ON public.packaging_qaqc FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: FG_Receives (19 columns)
CREATE TABLE IF NOT EXISTS public.fg_receives (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  receive_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  pkg_id TEXT NOT NULL DEFAULT '',
  baking_batch_id TEXT NOT NULL DEFAULT '',
  product_id TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  grade TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  qty_issued_by_packaging TEXT NOT NULL DEFAULT '',
  qty_confirmed_by_fg_store TEXT NOT NULL DEFAULT '',
  transit_variance TEXT NOT NULL DEFAULT '',
  unit_price_ngn TEXT NOT NULL DEFAULT '',
  total_value_ngn TEXT NOT NULL DEFAULT '',
  qaqc_approved_by TEXT NOT NULL DEFAULT '',
  receipt_status TEXT NOT NULL DEFAULT '',
  received_by TEXT NOT NULL DEFAULT '',
  received_at TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fg_receives_tenant ON public.fg_receives (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_fg_receives_biz_id ON public.fg_receives (tenant_id, receive_id);
DROP TRIGGER IF EXISTS trg_fg_receives_updated_at ON public.fg_receives;
CREATE TRIGGER trg_fg_receives_updated_at BEFORE UPDATE ON public.fg_receives FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: FG_Stock (12 columns)
CREATE TABLE IF NOT EXISTS public.fg_stock (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  stock_key TEXT NOT NULL DEFAULT '',
  product_id TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  grade TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  unit_price_ngn TEXT NOT NULL DEFAULT '',
  total_received TEXT NOT NULL DEFAULT '',
  total_issued_to_sales TEXT NOT NULL DEFAULT '',
  current_fg_stock TEXT NOT NULL DEFAULT '',
  stock_value_ngn TEXT NOT NULL DEFAULT '',
  last_received_at TEXT NOT NULL DEFAULT '',
  last_updated_at TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fg_stock_tenant ON public.fg_stock (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_fg_stock_biz_id ON public.fg_stock (tenant_id, stock_key);
DROP TRIGGER IF EXISTS trg_fg_stock_updated_at ON public.fg_stock;
CREATE TRIGGER trg_fg_stock_updated_at BEFORE UPDATE ON public.fg_stock FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: FG_Issues (17 columns)
CREATE TABLE IF NOT EXISTS public.fg_issues (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  issue_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  destination_sales_unit TEXT NOT NULL DEFAULT '',
  receiving_sales_officer TEXT NOT NULL DEFAULT '',
  items_summary TEXT NOT NULL DEFAULT '',
  total_perfect_qty TEXT NOT NULL DEFAULT '',
  total_non_perfect_qty TEXT NOT NULL DEFAULT '',
  total_qty TEXT NOT NULL DEFAULT '',
  total_value_ngn TEXT NOT NULL DEFAULT '',
  issued_by TEXT NOT NULL DEFAULT '',
  issued_role TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT '',
  approved_by TEXT NOT NULL DEFAULT '',
  approved_at TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fg_issues_tenant ON public.fg_issues (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_fg_issues_biz_id ON public.fg_issues (tenant_id, issue_id);
DROP TRIGGER IF EXISTS trg_fg_issues_updated_at ON public.fg_issues;
CREATE TRIGGER trg_fg_issues_updated_at BEFORE UPDATE ON public.fg_issues FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Sales_Receives (18 columns)
CREATE TABLE IF NOT EXISTS public.sales_receives (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  receive_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  fg_issue_id TEXT NOT NULL DEFAULT '',
  product_id TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  grade TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  qty_issued_by_fg_store TEXT NOT NULL DEFAULT '',
  qty_confirmed_by_sales_unit TEXT NOT NULL DEFAULT '',
  transit_variance TEXT NOT NULL DEFAULT '',
  unit_price_ngn TEXT NOT NULL DEFAULT '',
  total_value_ngn TEXT NOT NULL DEFAULT '',
  fg_approved_by TEXT NOT NULL DEFAULT '',
  receipt_status TEXT NOT NULL DEFAULT '',
  received_by TEXT NOT NULL DEFAULT '',
  received_at TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sales_receives_tenant ON public.sales_receives (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_sales_receives_biz_id ON public.sales_receives (tenant_id, receive_id);
DROP TRIGGER IF EXISTS trg_sales_receives_updated_at ON public.sales_receives;
CREATE TRIGGER trg_sales_receives_updated_at BEFORE UPDATE ON public.sales_receives FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Sales_Stock (11 columns)
CREATE TABLE IF NOT EXISTS public.sales_stock (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  stock_key TEXT NOT NULL DEFAULT '',
  product_id TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  grade TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  unit_price_ngn TEXT NOT NULL DEFAULT '',
  total_received TEXT NOT NULL DEFAULT '',
  total_released TEXT NOT NULL DEFAULT '',
  current_sales_stock TEXT NOT NULL DEFAULT '',
  stock_value_ngn TEXT NOT NULL DEFAULT '',
  last_updated_at TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sales_stock_tenant ON public.sales_stock (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_sales_stock_biz_id ON public.sales_stock (tenant_id, stock_key);
DROP TRIGGER IF EXISTS trg_sales_stock_updated_at ON public.sales_stock;
CREATE TRIGGER trg_sales_stock_updated_at BEFORE UPDATE ON public.sales_stock FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Sales_Releases (23 columns)
CREATE TABLE IF NOT EXISTS public.sales_releases (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  release_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  recipient_type TEXT NOT NULL DEFAULT '',
  recipient_name TEXT NOT NULL DEFAULT '',
  recipient_ref_code TEXT NOT NULL DEFAULT '',
  phone_contact TEXT NOT NULL DEFAULT '',
  sales_point_counter TEXT NOT NULL DEFAULT '',
  items_summary TEXT NOT NULL DEFAULT '',
  total_units TEXT NOT NULL DEFAULT '',
  total_amount_ngn TEXT NOT NULL DEFAULT '',
  release_status TEXT NOT NULL DEFAULT '',
  prepared_by TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT '',
  payment_ref_receipt_no TEXT NOT NULL DEFAULT '',
  amount_confirmed_ngn TEXT NOT NULL DEFAULT '',
  cashier_confirmed_by TEXT NOT NULL DEFAULT '',
  cashier_confirmed_at TEXT NOT NULL DEFAULT '',
  cashier_notes TEXT NOT NULL DEFAULT '',
  released_by TEXT NOT NULL DEFAULT '',
  released_at TEXT NOT NULL DEFAULT '',
  release_notes TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sales_releases_tenant ON public.sales_releases (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_sales_releases_biz_id ON public.sales_releases (tenant_id, release_id);
DROP TRIGGER IF EXISTS trg_sales_releases_updated_at ON public.sales_releases;
CREATE TRIGGER trg_sales_releases_updated_at BEFORE UPDATE ON public.sales_releases FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: HR_Employees (59 columns)
CREATE TABLE IF NOT EXISTS public.hr_employees (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  employee_id TEXT NOT NULL DEFAULT '',
  staff_id TEXT NOT NULL DEFAULT '',
  biometric_machine_id TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  employment_type TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  hire_date TEXT NOT NULL DEFAULT '',
  work_shift TEXT NOT NULL DEFAULT '',
  basic_salary_ngn TEXT NOT NULL DEFAULT '',
  housing_allowance_ngn TEXT NOT NULL DEFAULT '',
  transport_allowance_ngn TEXT NOT NULL DEFAULT '',
  other_allowances_ngn TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL DEFAULT '',
  account_name TEXT NOT NULL DEFAULT '',
  guarantor_emergency_contact TEXT NOT NULL DEFAULT '',
  annual_leave_days TEXT NOT NULL DEFAULT '',
  employment_status TEXT NOT NULL DEFAULT '',
  onboarding_checklist_json TEXT NOT NULL DEFAULT '',
  offboarding_checklist_json TEXT NOT NULL DEFAULT '',
  exit_date TEXT NOT NULL DEFAULT '',
  exit_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  date_of_birth TEXT NOT NULL DEFAULT '',
  marital_status TEXT NOT NULL DEFAULT '',
  nationality TEXT NOT NULL DEFAULT '',
  state_of_origin TEXT NOT NULL DEFAULT '',
  lga_of_origin TEXT NOT NULL DEFAULT '',
  residential_address TEXT NOT NULL DEFAULT '',
  alternate_phone TEXT NOT NULL DEFAULT '',
  nin TEXT NOT NULL DEFAULT '',
  means_of_id_type TEXT NOT NULL DEFAULT '',
  id_card_number TEXT NOT NULL DEFAULT '',
  blood_group TEXT NOT NULL DEFAULT '',
  genotype TEXT NOT NULL DEFAULT '',
  highest_qualification TEXT NOT NULL DEFAULT '',
  tax_pension_pin TEXT NOT NULL DEFAULT '',
  next_of_kin_name TEXT NOT NULL DEFAULT '',
  next_of_kin_relationship TEXT NOT NULL DEFAULT '',
  next_of_kin_phone TEXT NOT NULL DEFAULT '',
  next_of_kin_email TEXT NOT NULL DEFAULT '',
  next_of_kin_address TEXT NOT NULL DEFAULT '',
  guarantor_1_name TEXT NOT NULL DEFAULT '',
  guarantor_1_relationship TEXT NOT NULL DEFAULT '',
  guarantor_1_phone TEXT NOT NULL DEFAULT '',
  guarantor_1_occupation_workplace TEXT NOT NULL DEFAULT '',
  guarantor_1_address TEXT NOT NULL DEFAULT '',
  guarantor_1_id_type_no TEXT NOT NULL DEFAULT '',
  guarantor_2_name TEXT NOT NULL DEFAULT '',
  guarantor_2_relationship TEXT NOT NULL DEFAULT '',
  guarantor_2_phone TEXT NOT NULL DEFAULT '',
  guarantor_2_address_occupation TEXT NOT NULL DEFAULT '',
  staff_photo_url TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hr_employees_tenant ON public.hr_employees (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_hr_employees_biz_id ON public.hr_employees (tenant_id, employee_id);
DROP TRIGGER IF EXISTS trg_hr_employees_updated_at ON public.hr_employees;
CREATE TRIGGER trg_hr_employees_updated_at BEFORE UPDATE ON public.hr_employees FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: HR_Attendance (16 columns)
CREATE TABLE IF NOT EXISTS public.hr_attendance (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  log_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  attendance_date TEXT NOT NULL DEFAULT '',
  employee_id TEXT NOT NULL DEFAULT '',
  employee_name TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  biometric_machine_id TEXT NOT NULL DEFAULT '',
  work_shift TEXT NOT NULL DEFAULT '',
  clock_in TEXT NOT NULL DEFAULT '',
  clock_out TEXT NOT NULL DEFAULT '',
  hours_worked TEXT NOT NULL DEFAULT '',
  late_minutes TEXT NOT NULL DEFAULT '',
  overtime_hours TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  source_device TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hr_attendance_tenant ON public.hr_attendance (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_hr_attendance_biz_id ON public.hr_attendance (tenant_id, log_id);
DROP TRIGGER IF EXISTS trg_hr_attendance_updated_at ON public.hr_attendance;
CREATE TRIGGER trg_hr_attendance_updated_at BEFORE UPDATE ON public.hr_attendance FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: HR_Leave_Requests (16 columns)
CREATE TABLE IF NOT EXISTS public.hr_leave_requests (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  leave_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  employee_id TEXT NOT NULL DEFAULT '',
  employee_name TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  leave_type TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL DEFAULT '',
  end_date TEXT NOT NULL DEFAULT '',
  days_requested TEXT NOT NULL DEFAULT '',
  paid_unpaid TEXT NOT NULL DEFAULT '',
  relief_officer TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT NOT NULL DEFAULT '',
  review_notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hr_leave_requests_tenant ON public.hr_leave_requests (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_hr_leave_requests_biz_id ON public.hr_leave_requests (tenant_id, leave_id);
DROP TRIGGER IF EXISTS trg_hr_leave_requests_updated_at ON public.hr_leave_requests;
CREATE TRIGGER trg_hr_leave_requests_updated_at BEFORE UPDATE ON public.hr_leave_requests FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: HR_Staff_Loans (21 columns)
CREATE TABLE IF NOT EXISTS public.hr_staff_loans (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  loan_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  employee_id TEXT NOT NULL DEFAULT '',
  employee_name TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  loan_type TEXT NOT NULL DEFAULT '',
  principal_ngn TEXT NOT NULL DEFAULT '',
  interest_rate_pct TEXT NOT NULL DEFAULT '',
  total_payable_ngn TEXT NOT NULL DEFAULT '',
  tenor_months TEXT NOT NULL DEFAULT '',
  monthly_deduction_ngn TEXT NOT NULL DEFAULT '',
  total_repaid_ngn TEXT NOT NULL DEFAULT '',
  outstanding_balance_ngn TEXT NOT NULL DEFAULT '',
  start_month TEXT NOT NULL DEFAULT '',
  purpose_guarantor TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT '',
  l1_hr_approved_by TEXT NOT NULL DEFAULT '',
  l2_accounts_disbursed_by TEXT NOT NULL DEFAULT '',
  disbursed_at TEXT NOT NULL DEFAULT '',
  repayment_history_json TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hr_staff_loans_tenant ON public.hr_staff_loans (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_hr_staff_loans_biz_id ON public.hr_staff_loans (tenant_id, loan_id);
DROP TRIGGER IF EXISTS trg_hr_staff_loans_updated_at ON public.hr_staff_loans;
CREATE TRIGGER trg_hr_staff_loans_updated_at BEFORE UPDATE ON public.hr_staff_loans FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: HR_Payroll (27 columns)
CREATE TABLE IF NOT EXISTS public.hr_payroll (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  payroll_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  pay_period_yyyymm TEXT NOT NULL DEFAULT '',
  employee_id TEXT NOT NULL DEFAULT '',
  employee_name TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  bank_details TEXT NOT NULL DEFAULT '',
  basic_salary TEXT NOT NULL DEFAULT '',
  housing_allowance TEXT NOT NULL DEFAULT '',
  transport_allowance TEXT NOT NULL DEFAULT '',
  other_allowances TEXT NOT NULL DEFAULT '',
  overtime_bonus TEXT NOT NULL DEFAULT '',
  gross_pay_ngn TEXT NOT NULL DEFAULT '',
  absent_unpaid_days TEXT NOT NULL DEFAULT '',
  attendance_deduction TEXT NOT NULL DEFAULT '',
  loan_deduction TEXT NOT NULL DEFAULT '',
  linked_loan_ids TEXT NOT NULL DEFAULT '',
  tax_paye TEXT NOT NULL DEFAULT '',
  pension_deduction TEXT NOT NULL DEFAULT '',
  other_deductions TEXT NOT NULL DEFAULT '',
  total_deductions_ngn TEXT NOT NULL DEFAULT '',
  net_pay_ngn TEXT NOT NULL DEFAULT '',
  payroll_status TEXT NOT NULL DEFAULT '',
  approved_by_hr TEXT NOT NULL DEFAULT '',
  paid_by_accounts TEXT NOT NULL DEFAULT '',
  paid_at TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hr_payroll_tenant ON public.hr_payroll (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_hr_payroll_biz_id ON public.hr_payroll (tenant_id, payroll_id);
DROP TRIGGER IF EXISTS trg_hr_payroll_updated_at ON public.hr_payroll;
CREATE TRIGGER trg_hr_payroll_updated_at BEFORE UPDATE ON public.hr_payroll FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: HR_Staff_Photos (14 columns)
CREATE TABLE IF NOT EXISTS public.hr_staff_photos (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  photo_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  employee_id TEXT NOT NULL DEFAULT '',
  staff_id TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  photo_type TEXT NOT NULL DEFAULT '',
  photo_drive_url TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT '',
  branch_location_tag TEXT NOT NULL DEFAULT '',
  captured_by TEXT NOT NULL DEFAULT '',
  captured_role TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hr_staff_photos_tenant ON public.hr_staff_photos (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_hr_staff_photos_biz_id ON public.hr_staff_photos (tenant_id, photo_id);
DROP TRIGGER IF EXISTS trg_hr_staff_photos_updated_at ON public.hr_staff_photos;
CREATE TRIGGER trg_hr_staff_photos_updated_at BEFORE UPDATE ON public.hr_staff_photos FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Expenses (22 columns)
CREATE TABLE IF NOT EXISTS public.expenses (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  expense_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  expense_date TEXT NOT NULL DEFAULT '',
  account_code TEXT NOT NULL DEFAULT '',
  category_account_name TEXT NOT NULL DEFAULT '',
  department_unit TEXT NOT NULL DEFAULT '',
  vendor_payee TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  amount_ngn TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT '',
  payment_account_code TEXT NOT NULL DEFAULT '',
  payment_ref_receipt_no TEXT NOT NULL DEFAULT '',
  voucher_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  submitted_by TEXT NOT NULL DEFAULT '',
  submitted_role TEXT NOT NULL DEFAULT '',
  l1_approved_by TEXT NOT NULL DEFAULT '',
  l1_approved_at TEXT NOT NULL DEFAULT '',
  paid_posted_by TEXT NOT NULL DEFAULT '',
  paid_at TEXT NOT NULL DEFAULT '',
  gl_entry_id TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant ON public.expenses (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_expenses_biz_id ON public.expenses (tenant_id, expense_id);
DROP TRIGGER IF EXISTS trg_expenses_updated_at ON public.expenses;
CREATE TRIGGER trg_expenses_updated_at BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Chart_of_Accounts (8 columns)
CREATE TABLE IF NOT EXISTS public.chart_of_accounts (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  account_code TEXT NOT NULL DEFAULT '',
  account_name TEXT NOT NULL DEFAULT '',
  account_type TEXT NOT NULL DEFAULT '',
  sub_category TEXT NOT NULL DEFAULT '',
  normal_balance TEXT NOT NULL DEFAULT '',
  opening_balance_ngn TEXT NOT NULL DEFAULT '',
  active TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chart_of_accounts_tenant ON public.chart_of_accounts (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_chart_of_accounts_biz_id ON public.chart_of_accounts (tenant_id, account_code);
DROP TRIGGER IF EXISTS trg_chart_of_accounts_updated_at ON public.chart_of_accounts;
CREATE TRIGGER trg_chart_of_accounts_updated_at BEFORE UPDATE ON public.chart_of_accounts FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: GL_Journal (13 columns)
CREATE TABLE IF NOT EXISTS public.gl_journal (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  entry_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  entry_date TEXT NOT NULL DEFAULT '',
  source_module TEXT NOT NULL DEFAULT '',
  source_ref_id TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  total_debit_ngn TEXT NOT NULL DEFAULT '',
  total_credit_ngn TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  posted_by TEXT NOT NULL DEFAULT '',
  posted_role TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  lines_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gl_journal_tenant ON public.gl_journal (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_gl_journal_biz_id ON public.gl_journal (tenant_id, entry_id);
DROP TRIGGER IF EXISTS trg_gl_journal_updated_at ON public.gl_journal;
CREATE TRIGGER trg_gl_journal_updated_at BEFORE UPDATE ON public.gl_journal FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Executive_Control_Flags (15 columns)
CREATE TABLE IF NOT EXISTS public.executive_control_flags (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  flag_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  ref_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  details_action_required TEXT NOT NULL DEFAULT '',
  assigned_role TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  raised_by TEXT NOT NULL DEFAULT '',
  raised_role TEXT NOT NULL DEFAULT '',
  resolution_notes TEXT NOT NULL DEFAULT '',
  resolved_by TEXT NOT NULL DEFAULT '',
  resolved_at TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_executive_control_flags_tenant ON public.executive_control_flags (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_executive_control_flags_biz_id ON public.executive_control_flags (tenant_id, flag_id);
DROP TRIGGER IF EXISTS trg_executive_control_flags_updated_at ON public.executive_control_flags;
CREATE TRIGGER trg_executive_control_flags_updated_at BEFORE UPDATE ON public.executive_control_flags FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Customer_Tickets (30 columns)
CREATE TABLE IF NOT EXISTS public.customer_tickets (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  ticket_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT '',
  sla_due_at TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  phone_whatsapp TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  customer_code TEXT NOT NULL DEFAULT '',
  order_ref_id TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  evidence_url TEXT NOT NULL DEFAULT '',
  assigned_dept_role TEXT NOT NULL DEFAULT '',
  assigned_staff_id TEXT NOT NULL DEFAULT '',
  assigned_staff_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  logged_by TEXT NOT NULL DEFAULT '',
  logged_role TEXT NOT NULL DEFAULT '',
  resolution_type TEXT NOT NULL DEFAULT '',
  root_cause TEXT NOT NULL DEFAULT '',
  compensation_ngn TEXT NOT NULL DEFAULT '',
  resolution_notes TEXT NOT NULL DEFAULT '',
  resolved_by TEXT NOT NULL DEFAULT '',
  resolved_at TEXT NOT NULL DEFAULT '',
  last_customer_notified_at TEXT NOT NULL DEFAULT '',
  last_notified_via TEXT NOT NULL DEFAULT '',
  csat_rating TEXT NOT NULL DEFAULT '',
  activity_log_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_tickets_tenant ON public.customer_tickets (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_customer_tickets_biz_id ON public.customer_tickets (tenant_id, ticket_id);
DROP TRIGGER IF EXISTS trg_customer_tickets_updated_at ON public.customer_tickets;
CREATE TRIGGER trg_customer_tickets_updated_at BEFORE UPDATE ON public.customer_tickets FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Customer_Credit_Payments (14 columns)
CREATE TABLE IF NOT EXISTS public.customer_credit_payments (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  payment_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  payment_date TEXT NOT NULL DEFAULT '',
  order_id TEXT NOT NULL DEFAULT '',
  customer_code TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  amount_paid_ngn TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT '',
  payment_ref TEXT NOT NULL DEFAULT '',
  receipt_url TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL DEFAULT '',
  recorded_role TEXT NOT NULL DEFAULT '',
  gl_entry_id TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_credit_payments_tenant ON public.customer_credit_payments (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_customer_credit_payments_biz_id ON public.customer_credit_payments (tenant_id, payment_id);
DROP TRIGGER IF EXISTS trg_customer_credit_payments_updated_at ON public.customer_credit_payments;
CREATE TRIGGER trg_customer_credit_payments_updated_at BEFORE UPDATE ON public.customer_credit_payments FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Cashier_Payments (21 columns)
CREATE TABLE IF NOT EXISTS public.cashier_payments (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  receipt_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  payment_date TEXT NOT NULL DEFAULT '',
  order_id TEXT NOT NULL DEFAULT '',
  customer_code TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  order_total_ngn TEXT NOT NULL DEFAULT '',
  amount_paid_now_ngn TEXT NOT NULL DEFAULT '',
  payment_summary TEXT NOT NULL DEFAULT '',
  cash_tendered_ngn TEXT NOT NULL DEFAULT '',
  change_given_ngn TEXT NOT NULL DEFAULT '',
  payment_ref TEXT NOT NULL DEFAULT '',
  proof_slip_url TEXT NOT NULL DEFAULT '',
  counter_shift TEXT NOT NULL DEFAULT '',
  cashier_name TEXT NOT NULL DEFAULT '',
  cashier_role TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  gl_entry_id TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  split_legs_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_cashier_payments_tenant ON public.cashier_payments (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_cashier_payments_biz_id ON public.cashier_payments (tenant_id, receipt_id);
DROP TRIGGER IF EXISTS trg_cashier_payments_updated_at ON public.cashier_payments;
CREATE TRIGGER trg_cashier_payments_updated_at BEFORE UPDATE ON public.cashier_payments FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Maintenance_Equipment (13 columns)
CREATE TABLE IF NOT EXISTS public.maintenance_equipment (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  equipment_id TEXT NOT NULL DEFAULT '',
  equipment_name TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  location_line TEXT NOT NULL DEFAULT '',
  serial_model_no TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  last_serviced_date TEXT NOT NULL DEFAULT '',
  next_service_date TEXT NOT NULL DEFAULT '',
  service_interval_days TEXT NOT NULL DEFAULT '',
  vendor_technician_contact TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_maintenance_equipment_tenant ON public.maintenance_equipment (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_equipment_biz_id ON public.maintenance_equipment (tenant_id, equipment_id);
DROP TRIGGER IF EXISTS trg_maintenance_equipment_updated_at ON public.maintenance_equipment;
CREATE TRIGGER trg_maintenance_equipment_updated_at BEFORE UPDATE ON public.maintenance_equipment FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Maintenance_WorkOrders (26 columns)
CREATE TABLE IF NOT EXISTS public.maintenance_workorders (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  work_order_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  reported_date TEXT NOT NULL DEFAULT '',
  equipment_id TEXT NOT NULL DEFAULT '',
  equipment_name TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  issue_type TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT '',
  issue_description TEXT NOT NULL DEFAULT '',
  photo_evidence_url TEXT NOT NULL DEFAULT '',
  reported_by TEXT NOT NULL DEFAULT '',
  reported_role TEXT NOT NULL DEFAULT '',
  assigned_technician_vendor TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  diagnosis_root_cause TEXT NOT NULL DEFAULT '',
  repair_action_taken TEXT NOT NULL DEFAULT '',
  downtime_hours TEXT NOT NULL DEFAULT '',
  labor_vendor_cost_ngn TEXT NOT NULL DEFAULT '',
  spare_parts_cost_ngn TEXT NOT NULL DEFAULT '',
  total_repair_cost_ngn TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT '',
  approved_signed_off_by TEXT NOT NULL DEFAULT '',
  completed_at TEXT NOT NULL DEFAULT '',
  gl_entry_id TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  parts_used_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_maintenance_workorders_tenant ON public.maintenance_workorders (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_workorders_biz_id ON public.maintenance_workorders (tenant_id, work_order_id);
DROP TRIGGER IF EXISTS trg_maintenance_workorders_updated_at ON public.maintenance_workorders;
CREATE TRIGGER trg_maintenance_workorders_updated_at BEFORE UPDATE ON public.maintenance_workorders FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Spare_Parts_Inventory (15 columns)
CREATE TABLE IF NOT EXISTS public.spare_parts_inventory (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  part_id TEXT NOT NULL DEFAULT '',
  part_name TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  compatible_equipment TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  current_stock TEXT NOT NULL DEFAULT '',
  reorder_level_min TEXT NOT NULL DEFAULT '',
  max_par_level TEXT NOT NULL DEFAULT '',
  unit_cost_ngn TEXT NOT NULL DEFAULT '',
  stock_value_ngn TEXT NOT NULL DEFAULT '',
  stock_status TEXT NOT NULL DEFAULT '',
  storage_bin_shelf TEXT NOT NULL DEFAULT '',
  supplier_vendor TEXT NOT NULL DEFAULT '',
  last_restocked_at TEXT NOT NULL DEFAULT '',
  active TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_spare_parts_inventory_tenant ON public.spare_parts_inventory (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_spare_parts_inventory_biz_id ON public.spare_parts_inventory (tenant_id, part_id);
DROP TRIGGER IF EXISTS trg_spare_parts_inventory_updated_at ON public.spare_parts_inventory;
CREATE TRIGGER trg_spare_parts_inventory_updated_at BEFORE UPDATE ON public.spare_parts_inventory FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Spare_Parts_Txns (26 columns)
CREATE TABLE IF NOT EXISTS public.spare_parts_txns (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  txn_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  business_date TEXT NOT NULL DEFAULT '',
  txn_type TEXT NOT NULL DEFAULT '',
  part_id TEXT NOT NULL DEFAULT '',
  part_name TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  quantity TEXT NOT NULL DEFAULT '',
  unit_cost_ngn TEXT NOT NULL DEFAULT '',
  total_cost_ngn TEXT NOT NULL DEFAULT '',
  work_order_id TEXT NOT NULL DEFAULT '',
  equipment_name TEXT NOT NULL DEFAULT '',
  old_part_returned TEXT NOT NULL DEFAULT '',
  technician_supplier TEXT NOT NULL DEFAULT '',
  stock_before TEXT NOT NULL DEFAULT '',
  stock_after TEXT NOT NULL DEFAULT '',
  logged_by TEXT NOT NULL DEFAULT '',
  logged_role TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT '',
  ic_approved_by TEXT NOT NULL DEFAULT '',
  ic_approved_role TEXT NOT NULL DEFAULT '',
  ic_approved_at TEXT NOT NULL DEFAULT '',
  ic_notes TEXT NOT NULL DEFAULT '',
  released_by_store_officer TEXT NOT NULL DEFAULT '',
  released_at TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_spare_parts_txns_tenant ON public.spare_parts_txns (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_spare_parts_txns_biz_id ON public.spare_parts_txns (tenant_id, txn_id);
DROP TRIGGER IF EXISTS trg_spare_parts_txns_updated_at ON public.spare_parts_txns;
CREATE TRIGGER trg_spare_parts_txns_updated_at BEFORE UPDATE ON public.spare_parts_txns FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Customer_Register (75 columns)
CREATE TABLE IF NOT EXISTS public.customer_register (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  customer_code TEXT NOT NULL DEFAULT '',
  registration_date TEXT NOT NULL DEFAULT '',
  customer_type TEXT NOT NULL DEFAULT '',
  sales_representative TEXT NOT NULL DEFAULT '',
  business_shop_name TEXT NOT NULL DEFAULT '',
  owner_contact_person TEXT NOT NULL DEFAULT '',
  business_reg_no TEXT NOT NULL DEFAULT '',
  phone_number TEXT NOT NULL DEFAULT '',
  alternative_phone TEXT NOT NULL DEFAULT '',
  email_address TEXT NOT NULL DEFAULT '',
  business_address TEXT NOT NULL DEFAULT '',
  town_community TEXT NOT NULL DEFAULT '',
  lga TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  landmark_gps_address TEXT NOT NULL DEFAULT '',
  years_in_business TEXT NOT NULL DEFAULT '',
  type_of_outlet TEXT NOT NULL DEFAULT '',
  other_outlet_specify TEXT NOT NULL DEFAULT '',
  est_daily_weekly_sales_ngn TEXT NOT NULL DEFAULT '',
  main_products_sold TEXT NOT NULL DEFAULT '',
  no_of_sales_outlets TEXT NOT NULL DEFAULT '',
  preferred_order_delivery_days TEXT NOT NULL DEFAULT '',
  preferred_order_method TEXT NOT NULL DEFAULT '',
  normal_loaf TEXT NOT NULL DEFAULT '',
  wheat_loaf TEXT NOT NULL DEFAULT '',
  mix_fruit TEXT NOT NULL DEFAULT '',
  small TEXT NOT NULL DEFAULT '',
  large TEXT NOT NULL DEFAULT '',
  xtra_large TEXT NOT NULL DEFAULT '',
  mini TEXT NOT NULL DEFAULT '',
  delight TEXT NOT NULL DEFAULT '',
  crown TEXT NOT NULL DEFAULT '',
  est_qty_per_order TEXT NOT NULL DEFAULT '',
  est_orders_week TEXT NOT NULL DEFAULT '',
  expected_monthly_volume TEXT NOT NULL DEFAULT '',
  preferred_pack_quantity TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT '',
  payment_terms_requested TEXT NOT NULL DEFAULT '',
  delivery_required TEXT NOT NULL DEFAULT '',
  delivery_address_if_different TEXT NOT NULL DEFAULT '',
  person_to_receive_orders TEXT NOT NULL DEFAULT '',
  receiver_phone_no TEXT NOT NULL DEFAULT '',
  ref_1_name TEXT NOT NULL DEFAULT '',
  ref_1_phone TEXT NOT NULL DEFAULT '',
  ref_1_business_relationship TEXT NOT NULL DEFAULT '',
  ref_1_address TEXT NOT NULL DEFAULT '',
  ref_2_name TEXT NOT NULL DEFAULT '',
  ref_2_phone TEXT NOT NULL DEFAULT '',
  ref_2_business_relationship TEXT NOT NULL DEFAULT '',
  ref_2_address TEXT NOT NULL DEFAULT '',
  valid_id_attached TEXT NOT NULL DEFAULT '',
  business_reg_doc TEXT NOT NULL DEFAULT '',
  proof_of_address TEXT NOT NULL DEFAULT '',
  other_documents TEXT NOT NULL DEFAULT '',
  declaration_signed TEXT NOT NULL DEFAULT '',
  signatory_name TEXT NOT NULL DEFAULT '',
  declaration_date TEXT NOT NULL DEFAULT '',
  business_stamp_applied TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT '',
  category_approved TEXT NOT NULL DEFAULT '',
  assigned_sales_rep TEXT NOT NULL DEFAULT '',
  territory_route TEXT NOT NULL DEFAULT '',
  credit_facility TEXT NOT NULL DEFAULT '',
  approved_credit_limit_ngn TEXT NOT NULL DEFAULT '',
  price_category TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT NOT NULL DEFAULT '',
  approval_date TEXT NOT NULL DEFAULT '',
  management_approval TEXT NOT NULL DEFAULT '',
  documents_drive_url TEXT NOT NULL DEFAULT '',
  portal_synced TEXT NOT NULL DEFAULT '',
  logged_by TEXT NOT NULL DEFAULT '',
  logged_role TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  customer_photo_url TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_register_tenant ON public.customer_register (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_customer_register_biz_id ON public.customer_register (tenant_id, customer_code);
DROP TRIGGER IF EXISTS trg_customer_register_updated_at ON public.customer_register;
CREATE TRIGGER trg_customer_register_updated_at BEFORE UPDATE ON public.customer_register FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Customer_Photos (13 columns)
CREATE TABLE IF NOT EXISTS public.customer_photos (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  photo_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  customer_code TEXT NOT NULL DEFAULT '',
  business_shop_name TEXT NOT NULL DEFAULT '',
  owner_contact_person TEXT NOT NULL DEFAULT '',
  phone_number TEXT NOT NULL DEFAULT '',
  photo_type TEXT NOT NULL DEFAULT '',
  photo_drive_url TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT '',
  gps_location_tag TEXT NOT NULL DEFAULT '',
  captured_by TEXT NOT NULL DEFAULT '',
  captured_role TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_photos_tenant ON public.customer_photos (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_customer_photos_biz_id ON public.customer_photos (tenant_id, photo_id);
DROP TRIGGER IF EXISTS trg_customer_photos_updated_at ON public.customer_photos;
CREATE TRIGGER trg_customer_photos_updated_at BEFORE UPDATE ON public.customer_photos FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Backup_Logs (15 columns)
CREATE TABLE IF NOT EXISTS public.backup_logs (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  backup_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  trigger_type TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT '',
  sheets_count TEXT NOT NULL DEFAULT '',
  total_rows TEXT NOT NULL DEFAULT '',
  file_size_kb TEXT NOT NULL DEFAULT '',
  sha_256_checksum TEXT NOT NULL DEFAULT '',
  google_drive_url TEXT NOT NULL DEFAULT '',
  host_email_assigned TEXT NOT NULL DEFAULT '',
  email_delivered TEXT NOT NULL DEFAULT '',
  external_system_status TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  triggered_by TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_backup_logs_tenant ON public.backup_logs (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_backup_logs_biz_id ON public.backup_logs (tenant_id, backup_id);
DROP TRIGGER IF EXISTS trg_backup_logs_updated_at ON public.backup_logs;
CREATE TRIGGER trg_backup_logs_updated_at BEFORE UPDATE ON public.backup_logs FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- Sheet: Staff_HelpDesk_Tickets (25 columns)
CREATE TABLE IF NOT EXISTS public.staff_helpdesk_tickets (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  ticket_id TEXT NOT NULL DEFAULT '',
  timestamp TEXT NOT NULL DEFAULT '',
  desk_type TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT '',
  sla_due_at TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  location_workstation_equipment TEXT NOT NULL DEFAULT '',
  equipment_id TEXT NOT NULL DEFAULT '',
  evidence_url TEXT NOT NULL DEFAULT '',
  reporter_staff_id TEXT NOT NULL DEFAULT '',
  reporter_name TEXT NOT NULL DEFAULT '',
  reporter_role TEXT NOT NULL DEFAULT '',
  reporter_contact TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  assigned_technician TEXT NOT NULL DEFAULT '',
  assigned_role TEXT NOT NULL DEFAULT '',
  linked_work_order_id TEXT NOT NULL DEFAULT '',
  resolution_summary TEXT NOT NULL DEFAULT '',
  root_cause TEXT NOT NULL DEFAULT '',
  resolved_by TEXT NOT NULL DEFAULT '',
  resolved_at TEXT NOT NULL DEFAULT '',
  staff_rating_1_5 TEXT NOT NULL DEFAULT '',
  activity_log_json TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_staff_helpdesk_tickets_tenant ON public.staff_helpdesk_tickets (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_staff_helpdesk_tickets_biz_id ON public.staff_helpdesk_tickets (tenant_id, ticket_id);
DROP TRIGGER IF EXISTS trg_staff_helpdesk_tickets_updated_at ON public.staff_helpdesk_tickets;
CREATE TRIGGER trg_staff_helpdesk_tickets_updated_at BEFORE UPDATE ON public.staff_helpdesk_tickets FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS) — Block direct browser table access
-- ============================================================================
ALTER TABLE public.app_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_app_sessions ON public.app_sessions;
CREATE POLICY service_role_all_app_sessions ON public.app_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.app_session_revocations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_app_session_revocations ON public.app_session_revocations;
CREATE POLICY service_role_all_app_session_revocations ON public.app_session_revocations FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.auth_challenges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_auth_challenges ON public.auth_challenges;
CREATE POLICY service_role_all_auth_challenges ON public.auth_challenges FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.totp_replay_guard ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_totp_replay_guard ON public.totp_replay_guard;
CREATE POLICY service_role_all_totp_replay_guard ON public.totp_replay_guard FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.app_properties ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_app_properties ON public.app_properties;
CREATE POLICY service_role_all_app_properties ON public.app_properties FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_orders ON public.orders;
CREATE POLICY service_role_all_orders ON public.orders FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_customers ON public.customers;
CREATE POLICY service_role_all_customers ON public.customers FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.staff_users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_staff_users ON public.staff_users;
CREATE POLICY service_role_all_staff_users ON public.staff_users FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_products ON public.products;
CREATE POLICY service_role_all_products ON public.products FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_settings ON public.settings;
CREATE POLICY service_role_all_settings ON public.settings FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_audit_log ON public.audit_log;
CREATE POLICY service_role_all_audit_log ON public.audit_log FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.marketer_sales ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_marketer_sales ON public.marketer_sales;
CREATE POLICY service_role_all_marketer_sales ON public.marketer_sales FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.raw_materials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_raw_materials ON public.raw_materials;
CREATE POLICY service_role_all_raw_materials ON public.raw_materials FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_inventory_transactions ON public.inventory_transactions;
CREATE POLICY service_role_all_inventory_transactions ON public.inventory_transactions FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.premix_stock ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_premix_stock ON public.premix_stock;
CREATE POLICY service_role_all_premix_stock ON public.premix_stock FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.premix_receives ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_premix_receives ON public.premix_receives;
CREATE POLICY service_role_all_premix_receives ON public.premix_receives FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.premix_issues ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_premix_issues ON public.premix_issues;
CREATE POLICY service_role_all_premix_issues ON public.premix_issues FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.mixing_stock ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_mixing_stock ON public.mixing_stock;
CREATE POLICY service_role_all_mixing_stock ON public.mixing_stock FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.mixing_receives ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_mixing_receives ON public.mixing_receives;
CREATE POLICY service_role_all_mixing_receives ON public.mixing_receives FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.mixing_batches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_mixing_batches ON public.mixing_batches;
CREATE POLICY service_role_all_mixing_batches ON public.mixing_batches FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.baking_batches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_baking_batches ON public.baking_batches;
CREATE POLICY service_role_all_baking_batches ON public.baking_batches FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.finished_goods_stock ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_finished_goods_stock ON public.finished_goods_stock;
CREATE POLICY service_role_all_finished_goods_stock ON public.finished_goods_stock FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.packaging_qaqc ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_packaging_qaqc ON public.packaging_qaqc;
CREATE POLICY service_role_all_packaging_qaqc ON public.packaging_qaqc FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.fg_receives ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_fg_receives ON public.fg_receives;
CREATE POLICY service_role_all_fg_receives ON public.fg_receives FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.fg_stock ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_fg_stock ON public.fg_stock;
CREATE POLICY service_role_all_fg_stock ON public.fg_stock FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.fg_issues ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_fg_issues ON public.fg_issues;
CREATE POLICY service_role_all_fg_issues ON public.fg_issues FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.sales_receives ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_sales_receives ON public.sales_receives;
CREATE POLICY service_role_all_sales_receives ON public.sales_receives FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.sales_stock ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_sales_stock ON public.sales_stock;
CREATE POLICY service_role_all_sales_stock ON public.sales_stock FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.sales_releases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_sales_releases ON public.sales_releases;
CREATE POLICY service_role_all_sales_releases ON public.sales_releases FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.hr_employees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_hr_employees ON public.hr_employees;
CREATE POLICY service_role_all_hr_employees ON public.hr_employees FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.hr_attendance ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_hr_attendance ON public.hr_attendance;
CREATE POLICY service_role_all_hr_attendance ON public.hr_attendance FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.hr_leave_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_hr_leave_requests ON public.hr_leave_requests;
CREATE POLICY service_role_all_hr_leave_requests ON public.hr_leave_requests FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.hr_staff_loans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_hr_staff_loans ON public.hr_staff_loans;
CREATE POLICY service_role_all_hr_staff_loans ON public.hr_staff_loans FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.hr_payroll ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_hr_payroll ON public.hr_payroll;
CREATE POLICY service_role_all_hr_payroll ON public.hr_payroll FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.hr_staff_photos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_hr_staff_photos ON public.hr_staff_photos;
CREATE POLICY service_role_all_hr_staff_photos ON public.hr_staff_photos FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_expenses ON public.expenses;
CREATE POLICY service_role_all_expenses ON public.expenses FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_chart_of_accounts ON public.chart_of_accounts;
CREATE POLICY service_role_all_chart_of_accounts ON public.chart_of_accounts FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.gl_journal ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_gl_journal ON public.gl_journal;
CREATE POLICY service_role_all_gl_journal ON public.gl_journal FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.executive_control_flags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_executive_control_flags ON public.executive_control_flags;
CREATE POLICY service_role_all_executive_control_flags ON public.executive_control_flags FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.customer_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_customer_tickets ON public.customer_tickets;
CREATE POLICY service_role_all_customer_tickets ON public.customer_tickets FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.customer_credit_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_customer_credit_payments ON public.customer_credit_payments;
CREATE POLICY service_role_all_customer_credit_payments ON public.customer_credit_payments FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.cashier_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_cashier_payments ON public.cashier_payments;
CREATE POLICY service_role_all_cashier_payments ON public.cashier_payments FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.maintenance_equipment ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_maintenance_equipment ON public.maintenance_equipment;
CREATE POLICY service_role_all_maintenance_equipment ON public.maintenance_equipment FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.maintenance_workorders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_maintenance_workorders ON public.maintenance_workorders;
CREATE POLICY service_role_all_maintenance_workorders ON public.maintenance_workorders FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.spare_parts_inventory ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_spare_parts_inventory ON public.spare_parts_inventory;
CREATE POLICY service_role_all_spare_parts_inventory ON public.spare_parts_inventory FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.spare_parts_txns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_spare_parts_txns ON public.spare_parts_txns;
CREATE POLICY service_role_all_spare_parts_txns ON public.spare_parts_txns FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.customer_register ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_customer_register ON public.customer_register;
CREATE POLICY service_role_all_customer_register ON public.customer_register FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.customer_photos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_customer_photos ON public.customer_photos;
CREATE POLICY service_role_all_customer_photos ON public.customer_photos FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.backup_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_backup_logs ON public.backup_logs;
CREATE POLICY service_role_all_backup_logs ON public.backup_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
ALTER TABLE public.staff_helpdesk_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_staff_helpdesk_tickets ON public.staff_helpdesk_tickets;
CREATE POLICY service_role_all_staff_helpdesk_tickets ON public.staff_helpdesk_tickets FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================================================
-- SUPABASE STORAGE BUCKETS (Replaces Google Drive Folders)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public) VALUES ('receipts', 'receipts', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('waybills', 'waybills', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('expense-vouchers', 'expense-vouchers', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('support-evidence', 'support-evidence', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('maintenance-photos', 'maintenance-photos', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('customer-docs', 'customer-docs', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('customer-photos', 'customer-photos', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('staff-photos', 'staff-photos', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('helpdesk-attachments', 'helpdesk-attachments', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('backups', 'backups', false) ON CONFLICT (id) DO NOTHING;


-- Sheet: Registered_Devices (16 columns)
CREATE TABLE IF NOT EXISTS public.registered_devices (
  _row_id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'default',
  device_id TEXT NOT NULL DEFAULT '',
  account_type TEXT NOT NULL DEFAULT '',
  account_id TEXT NOT NULL DEFAULT '',
  account_name TEXT NOT NULL DEFAULT '',
  account_role TEXT NOT NULL DEFAULT '',
  device_name TEXT NOT NULL DEFAULT '',
  browser TEXT NOT NULL DEFAULT '',
  operating_system TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT '',
  screen_timezone TEXT NOT NULL DEFAULT '',
  fingerprint_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  otp_verified_at TEXT NOT NULL DEFAULT '',
  registered_at TEXT NOT NULL DEFAULT '',
  last_seen_at TEXT NOT NULL DEFAULT '',
  login_count TEXT NOT NULL DEFAULT '',
  _created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  _updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_registered_devices_tenant ON public.registered_devices (tenant_id, _row_id);
CREATE INDEX IF NOT EXISTS idx_registered_devices_biz_id ON public.registered_devices (tenant_id, device_id);
DROP TRIGGER IF EXISTS trg_registered_devices_updated_at ON public.registered_devices;
CREATE TRIGGER trg_registered_devices_updated_at BEFORE UPDATE ON public.registered_devices FOR EACH ROW EXECUTE FUNCTION public.fcv_set_updated_at();

ALTER TABLE public.registered_devices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_role_all_registered_devices ON public.registered_devices;
CREATE POLICY service_role_all_registered_devices ON public.registered_devices FOR ALL TO service_role USING (true) WITH CHECK (true);
