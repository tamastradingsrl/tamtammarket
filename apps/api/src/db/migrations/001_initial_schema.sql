-- TamTamMarket - Schema initiala
-- Migrare 001: multi-tenant foundation

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- TENANTS (firme abonate la SaaS)
-- ============================================================
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  cui VARCHAR(20) UNIQUE NOT NULL,
  reg_com VARCHAR(20),
  address TEXT,
  county VARCHAR(100),
  phone VARCHAR(20),
  email VARCHAR(255) NOT NULL,
  subscription_plan VARCHAR(50) NOT NULL DEFAULT 'starter',
  subscription_status VARCHAR(20) NOT NULL DEFAULT 'trial',
  trial_ends_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '30 days'),
  stripe_customer_id VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- MAGAZINE (locatii fizice)
-- ============================================================
CREATE TABLE stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  address TEXT,
  county VARCHAR(100),
  phone VARCHAR(20),
  fiscal_serial VARCHAR(50),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_stores_tenant ON stores(tenant_id);

-- ============================================================
-- TERMINALE POS
-- ============================================================
CREATE TABLE terminals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  printer_type VARCHAR(20) DEFAULT 'none',
  printer_config JSONB DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_terminals_store ON terminals(store_id);
CREATE INDEX idx_terminals_tenant ON terminals(tenant_id);

-- ============================================================
-- UTILIZATORI
-- ============================================================
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  role VARCHAR(20) NOT NULL DEFAULT 'cashier',
  pin VARCHAR(6),
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_role_check CHECK (role IN ('admin', 'manager', 'cashier'))
);

CREATE INDEX idx_users_tenant ON users(tenant_id);
CREATE INDEX idx_users_email ON users(email);

-- Asociere user-magazin
CREATE TABLE user_stores (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, store_id)
);

-- Refresh tokens
CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token VARCHAR(512) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);

-- ============================================================
-- RATE TVA
-- ============================================================
CREATE TABLE vat_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  rate DECIMAL(5,2) NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT vat_rate_valid CHECK (rate >= 0 AND rate <= 100)
);

CREATE INDEX idx_vat_rates_tenant ON vat_rates(tenant_id);

-- ============================================================
-- CATEGORII PRODUSE
-- ============================================================
CREATE TABLE product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  parent_id UUID REFERENCES product_categories(id),
  color VARCHAR(7),
  icon VARCHAR(50),
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_categories_tenant ON product_categories(tenant_id);

-- ============================================================
-- PRODUSE
-- ============================================================
CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  category_id UUID REFERENCES product_categories(id) ON DELETE SET NULL,
  vat_rate_id UUID NOT NULL REFERENCES vat_rates(id),
  name VARCHAR(255) NOT NULL,
  barcode VARCHAR(100),
  sku VARCHAR(100),
  unit VARCHAR(20) NOT NULL DEFAULT 'buc',
  price DECIMAL(10,2) NOT NULL,
  price_without_vat DECIMAL(10,2) NOT NULL,
  purchase_price DECIMAL(10,2),
  min_stock DECIMAL(10,3) NOT NULL DEFAULT 0,
  is_weighed BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT product_price_positive CHECK (price >= 0)
);

CREATE INDEX idx_products_tenant ON products(tenant_id);
CREATE INDEX idx_products_barcode ON products(barcode) WHERE barcode IS NOT NULL;
CREATE INDEX idx_products_sku ON products(sku) WHERE sku IS NOT NULL;
CREATE INDEX idx_products_name ON products USING gin(to_tsvector('romanian', name));

-- ============================================================
-- STOC (per magazin)
-- ============================================================
CREATE TABLE stock (
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  quantity DECIMAL(10,3) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (product_id, store_id)
);

CREATE INDEX idx_stock_store ON stock(store_id);
CREATE INDEX idx_stock_low ON stock(product_id, store_id, quantity);

-- ============================================================
-- MISCARI STOC
-- ============================================================
CREATE TABLE stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  user_id UUID REFERENCES users(id),
  type VARCHAR(30) NOT NULL,
  quantity DECIMAL(10,3) NOT NULL,
  reference_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT movement_type_check CHECK (
    type IN ('reception','sale','return','adjustment','transfer_in','transfer_out','inventory')
  )
);

CREATE INDEX idx_movements_product ON stock_movements(product_id);
CREATE INDEX idx_movements_store ON stock_movements(store_id);
CREATE INDEX idx_movements_created ON stock_movements(created_at DESC);

-- ============================================================
-- FURNIZORI
-- ============================================================
CREATE TABLE suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  cui VARCHAR(20),
  address TEXT,
  phone VARCHAR(20),
  email VARCHAR(255),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_suppliers_tenant ON suppliers(tenant_id);

-- ============================================================
-- TURE (schimburi casier)
-- ============================================================
CREATE TABLE shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  terminal_id UUID NOT NULL REFERENCES terminals(id),
  user_id UUID NOT NULL REFERENCES users(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  opening_cash DECIMAL(10,2) NOT NULL DEFAULT 0,
  closing_cash DECIMAL(10,2),
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  CONSTRAINT shift_status_check CHECK (status IN ('open', 'closed'))
);

CREATE INDEX idx_shifts_terminal ON shifts(terminal_id);
CREATE INDEX idx_shifts_user ON shifts(user_id);

-- ============================================================
-- BONURI FISCALE
-- ============================================================
CREATE TABLE receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  terminal_id UUID NOT NULL REFERENCES terminals(id),
  shift_id UUID REFERENCES shifts(id),
  user_id UUID NOT NULL REFERENCES users(id),
  receipt_number VARCHAR(50) NOT NULL,
  fiscal_number VARCHAR(50),
  type VARCHAR(20) NOT NULL DEFAULT 'sale',
  original_receipt_id UUID REFERENCES receipts(id),
  subtotal DECIMAL(10,2) NOT NULL,
  discount_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  vat_total DECIMAL(10,2) NOT NULL,
  total DECIMAL(10,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'completed',
  printed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT receipt_type_check CHECK (type IN ('sale','return')),
  CONSTRAINT receipt_status_check CHECK (status IN ('completed','voided','pending'))
);

CREATE UNIQUE INDEX idx_receipts_number ON receipts(store_id, receipt_number);
CREATE INDEX idx_receipts_tenant ON receipts(tenant_id);
CREATE INDEX idx_receipts_store ON receipts(store_id);
CREATE INDEX idx_receipts_created ON receipts(created_at DESC);
CREATE INDEX idx_receipts_shift ON receipts(shift_id);

-- ============================================================
-- ARTICOLE BON
-- ============================================================
CREATE TABLE receipt_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name VARCHAR(255) NOT NULL,
  product_barcode VARCHAR(100),
  unit VARCHAR(20) NOT NULL DEFAULT 'buc',
  quantity DECIMAL(10,3) NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  unit_price_without_vat DECIMAL(10,2) NOT NULL,
  vat_rate DECIMAL(5,2) NOT NULL,
  discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  subtotal DECIMAL(10,2) NOT NULL,
  vat_amount DECIMAL(10,2) NOT NULL,
  total DECIMAL(10,2) NOT NULL
);

CREATE INDEX idx_items_receipt ON receipt_items(receipt_id);

-- ============================================================
-- PLATI (per bon)
-- ============================================================
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  method VARCHAR(20) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  change_given DECIMAL(10,2) NOT NULL DEFAULT 0,
  reference VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT payment_method_check CHECK (method IN ('cash','card','voucher'))
);

CREATE INDEX idx_payments_receipt ON payments(receipt_id);

-- ============================================================
-- TRIGGER: updated_at auto
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_tenants_updated BEFORE UPDATE ON tenants
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_stores_updated BEFORE UPDATE ON stores
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_products_updated BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- TRIGGER: stoc auto-update la miscare
-- ============================================================
CREATE OR REPLACE FUNCTION update_stock_on_movement()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO stock (product_id, store_id, quantity)
  VALUES (NEW.product_id, NEW.store_id, NEW.quantity)
  ON CONFLICT (product_id, store_id)
  DO UPDATE SET
    quantity = stock.quantity + NEW.quantity,
    updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_movement AFTER INSERT ON stock_movements
  FOR EACH ROW EXECUTE FUNCTION update_stock_on_movement();
