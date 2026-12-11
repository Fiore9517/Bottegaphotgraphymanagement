-- ============================================================================
-- Bottega Liber - Phase 1: Initial PostgreSQL Schema & Atomic Order Sequence
-- Target: Supabase PostgreSQL 15+
-- Note: Zero demo users or seed orders included in migrations.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. ENUM TYPES
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM (
    'private_client',
    'photographer',
    'wedding_planner',
    'production_operator',
    'admin'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.approval_status AS ENUM (
    'pending',
    'approved',
    'rejected',
    'suspended'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.order_status AS ENUM (
    'draft',
    'awaiting_files',
    'awaiting_payment',
    'to_layout',
    'in_layout',
    'in_production',
    'ready',
    'shipped',
    'completed',
    'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.order_priority AS ENUM (
    'normal',
    'high',
    'urgent'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.layout_mode AS ENUM (
    'ready_file',
    'bottega_liber'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.layout_work_status AS ENUM (
    'file_pronto',
    'da_impaginare',
    'bozza_inviata',
    'bozza_approvata'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_method AS ENUM (
    'stripe',
    'paypal',
    'bank_transfer',
    'deferred_photographer'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_status AS ENUM (
    'awaiting_payment',
    'paid',
    'failed',
    'refunded',
    'deferred_pending',
    'deferred_approved'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.upload_status AS ENUM (
    'uploading',
    'temp_verified',
    'dropbox_synced',
    'failed',
    'cleaned'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. PRICE LISTS & OVERRIDES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.price_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  target_role TEXT NOT NULL DEFAULT 'private_client',
  discount_type TEXT NOT NULL DEFAULT 'percentage' CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  valid_from DATE,
  valid_to DATE,
  included_product_ids TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.price_list_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  price_list_id UUID NOT NULL REFERENCES public.price_lists(id) ON DELETE CASCADE,
  target_scope TEXT NOT NULL CHECK (target_scope IN ('product', 'layout_mode', 'priority')),
  target_key TEXT NOT NULL,
  override_type TEXT NOT NULL DEFAULT 'fixed' CHECK (override_type IN ('fixed', 'percentage')),
  override_value NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (override_value >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (price_list_id, target_scope, target_key)
);

-- ----------------------------------------------------------------------------
-- 3. USERS & PHOTOGRAPHERS (linked to auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT,
  role public.user_role NOT NULL DEFAULT 'private_client',
  approval_status public.approval_status NOT NULL DEFAULT 'pending',
  rejection_reason TEXT,
  assigned_price_list_id UUID REFERENCES public.price_lists(id) ON DELETE SET NULL,
  legacy_price_list_code TEXT NOT NULL DEFAULT 'standard_public',
  manual_discount_type TEXT NOT NULL DEFAULT 'percentage' CHECK (manual_discount_type IN ('percentage', 'fixed')),
  manual_discount_value NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (manual_discount_value >= 0),
  affiliated_photographer_code TEXT,
  shipping_address JSONB,
  fiscal_data JSONB,
  notes TEXT,
  approval_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.photographers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  nome_studio TEXT NOT NULL,
  titolare TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  telefono TEXT NOT NULL DEFAULT '',
  referral_code TEXT NOT NULL UNIQUE,
  sconto_percentuale NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (sconto_percentuale >= 0 AND sconto_percentuale <= 100),
  provvigione_percentuale NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (provvigione_percentuale >= 0 AND provvigione_percentuale <= 100),
  stato_approvazione public.approval_status NOT NULL DEFAULT 'pending',
  pagamento_differito_abilitato BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_price_list_id UUID REFERENCES public.price_lists(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_role_status
  ON public.user_profiles (role, approval_status);

CREATE INDEX IF NOT EXISTS idx_photographers_referral
  ON public.photographers (UPPER(referral_code));

-- ----------------------------------------------------------------------------
-- 4. DYNAMIC CATALOG, VARIANTS, COMPATIBILITY & PRICING RULES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.catalog_items (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (
    category IN (
      'format',
      'block_type',
      'paper',
      'model',
      'material',
      'customization',
      'packaging',
      'single_photo_format',
      'layout_mode',
      'extra'
    )
  ),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  base_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  photographer_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (photographer_price >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  image_url TEXT,
  notes TEXT,
  compatibility_notes TEXT,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (category, code)
);

CREATE TABLE IF NOT EXISTS public.catalog_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_item_id TEXT NOT NULL REFERENCES public.catalog_items(id) ON DELETE CASCADE,
  variant_name TEXT NOT NULL,
  variant_type TEXT NOT NULL DEFAULT 'color' CHECK (variant_type IN ('color', 'option', 'size')),
  hex_code TEXT,
  price_delta NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price_delta >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (catalog_item_id, variant_type, variant_name)
);

CREATE TABLE IF NOT EXISTS public.catalog_compatibility (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_item_id TEXT NOT NULL REFERENCES public.catalog_items(id) ON DELETE CASCADE,
  allowed_item_id TEXT NOT NULL REFERENCES public.catalog_items(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL CHECK (
    relation_type IN ('model_material', 'model_customization', 'packaging_material')
  ),
  UNIQUE (parent_item_id, allowed_item_id, relation_type)
);

CREATE TABLE IF NOT EXISTS public.pricing_rules (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  included_pages INTEGER NOT NULL DEFAULT 30 CHECK (included_pages >= 2),
  extra_page_price_public NUMERIC(10, 2) NOT NULL DEFAULT 4 CHECK (extra_page_price_public >= 0),
  extra_page_price_photographer NUMERIC(10, 2) NOT NULL DEFAULT 3 CHECK (extra_page_price_photographer >= 0),
  mini_album_base_price_public NUMERIC(10, 2) NOT NULL DEFAULT 80 CHECK (mini_album_base_price_public >= 0),
  mini_album_base_price_photographer NUMERIC(10, 2) NOT NULL DEFAULT 60 CHECK (mini_album_base_price_photographer >= 0),
  mini_album_paper_delta_multiplier NUMERIC(6, 3) NOT NULL DEFAULT 0.5 CHECK (mini_album_paper_delta_multiplier >= 0),
  tax_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 22 CHECK (tax_rate_percent >= 0 AND tax_rate_percent <= 100),
  quantity_tiers JSONB NOT NULL DEFAULT '[]'::jsonb,
  surcharges JSONB NOT NULL DEFAULT '[]'::jsonb,
  priority_pricing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  priority_surcharges JSONB NOT NULL DEFAULT '{"normal":{"type":"fixed","amount":0},"high":{"type":"fixed","amount":0},"urgent":{"type":"fixed","amount":0}}'::jsonb,
  deferred_photographer_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  unpaid_order_expiry_days INTEGER NOT NULL DEFAULT 7 CHECK (unpaid_order_expiry_days >= 1 AND unpaid_order_expiry_days <= 90),
  unpaid_files_retention_policy TEXT NOT NULL DEFAULT 'archive_then_delete_after_30d'
    CHECK (unpaid_files_retention_policy IN ('delete_immediately_on_cancel', 'archive_then_delete_after_30d')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. COUPONS & MARKETING LEADS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  value NUMERIC(10, 2) NOT NULL CHECK (value >= 0),
  min_order_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  valid_until DATE,
  usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  max_usage_limit INTEGER CHECK (max_usage_limit IS NULL OR max_usage_limit >= 1),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  cart_status TEXT NOT NULL DEFAULT 'active_draft' CHECK (cart_status IN ('abandoned', 'recovered', 'active_draft')),
  album_draft_preview TEXT,
  referral_code TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. ATOMIC ORDER NUMBER SEQUENCE (BL-AAAA-NNNNNN)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_sequences (
  year INTEGER PRIMARY KEY,
  last_number INTEGER NOT NULL DEFAULT 0 CHECK (last_number >= 0)
);

CREATE OR REPLACE FUNCTION public.next_order_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year INT := EXTRACT(YEAR FROM TIMEZONE('Europe/Rome', NOW()))::INT;
  v_seq  INT;
BEGIN
  INSERT INTO public.order_sequences (year, last_number)
  VALUES (v_year, 1)
  ON CONFLICT (year) DO UPDATE
    SET last_number = public.order_sequences.last_number + 1
  RETURNING last_number INTO v_seq;

  RETURN 'BL-' || v_year::TEXT || '-' || LPAD(v_seq::TEXT, 6, '0');
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. ORDERS, LINE ITEMS, PACKAGINGS, SINGLE PHOTO GROUPS & INTERNAL NOTES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE DEFAULT public.next_order_number(),
  idempotency_key TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  photographer_id UUID REFERENCES public.photographers(id) ON DELETE SET NULL,
  referral_code TEXT,
  status public.order_status NOT NULL DEFAULT 'awaiting_payment',
  priority public.order_priority NOT NULL DEFAULT 'normal',
  priority_surcharge_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (priority_surcharge_amount >= 0),
  approved_for_production BOOLEAN NOT NULL DEFAULT FALSE,
  approved_for_production_at TIMESTAMPTZ,
  approved_for_production_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  layout_mode public.layout_mode NOT NULL,
  layout_status public.layout_work_status NOT NULL DEFAULT 'file_pronto',
  needs_manual_layout BOOLEAN NOT NULL DEFAULT FALSE,
  draft_approved_at TIMESTAMPTZ,
  draft_approved_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  dropbox_folder_url TEXT,
  customer_snapshot JSONB NOT NULL,
  shipping_snapshot JSONB NOT NULL,
  fiscal_snapshot JSONB NOT NULL,
  applied_price_list_id UUID REFERENCES public.price_lists(id) ON DELETE SET NULL,
  coupon_code TEXT,
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  manual_commission_percent NUMERIC(5, 2) CHECK (manual_commission_percent IS NULL OR (manual_commission_percent >= 0 AND manual_commission_percent <= 100)),
  manual_commission_amount NUMERIC(10, 2) CHECK (manual_commission_amount IS NULL OR manual_commission_amount >= 0),
  payment_method public.payment_method NOT NULL DEFAULT 'stripe',
  payment_status public.payment_status NOT NULL DEFAULT 'awaiting_payment',
  stripe_checkout_session_id TEXT UNIQUE,
  stripe_payment_intent_id TEXT UNIQUE,
  paid_at TIMESTAMPTZ,
  unpaid_expires_at TIMESTAMPTZ,
  modification_request JSONB NOT NULL DEFAULT '{"status":"none"}'::jsonb,
  terms_accepted_at TIMESTAMPTZ,
  pdf_generated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_user_created ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_photographer_created ON public.orders (photographer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_production_gate ON public.orders (approved_for_production, payment_status, status);
CREATE INDEX IF NOT EXISTS idx_orders_unpaid_expiry ON public.orders (unpaid_expires_at)
  WHERE payment_status = 'awaiting_payment' AND status = 'awaiting_payment';

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('main_album', 'mini_album', 'extra')),
  catalog_item_id TEXT REFERENCES public.catalog_items(id) ON DELETE SET NULL,
  label TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  config_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  unit_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  total_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (total_price >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items (order_id);

CREATE TABLE IF NOT EXISTS public.order_packagings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  modello TEXT NOT NULL,
  materiale TEXT NOT NULL,
  colore TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  info TEXT NOT NULL DEFAULT '',
  price_per_unit NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price_per_unit >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_packagings_order ON public.order_packagings (order_id);

CREATE TABLE IF NOT EXISTS public.order_single_photo_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Stampe Singole',
  formato TEXT NOT NULL,
  carta TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  packaging_modello TEXT NOT NULL DEFAULT 'Nessuna',
  packaging_materiale TEXT NOT NULL DEFAULT '',
  packaging_colore TEXT NOT NULL DEFAULT '',
  packaging_quantity INTEGER NOT NULL DEFAULT 0 CHECK (packaging_quantity >= 0),
  indicazioni TEXT NOT NULL DEFAULT 'Nessuna',
  unit_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  total_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (total_price >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_photo_groups_order ON public.order_single_photo_groups (order_id);

-- Note interne scritte SOLO manualmente da admin e produzione (mai automatiche)
CREATE TABLE IF NOT EXISTS public.order_internal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  author_name TEXT NOT NULL,
  note_text TEXT NOT NULL CHECK (LENGTH(TRIM(note_text)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_notes_order ON public.order_internal_notes (order_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 8. CHUNKED UPLOADS & DROPBOX TRACKING
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  owner_user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('album', 'photo_group')),
  photo_group_id UUID REFERENCES public.order_single_photo_groups(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  expected_bytes BIGINT NOT NULL CHECK (expected_bytes > 0),
  received_bytes BIGINT NOT NULL DEFAULT 0 CHECK (received_bytes >= 0),
  sha256_hash TEXT,
  width_px INTEGER,
  height_px INTEGER,
  dpi_calculated INTEGER,
  quality_warning BOOLEAN NOT NULL DEFAULT FALSE,
  upload_status public.upload_status NOT NULL DEFAULT 'uploading',
  dropbox_path TEXT,
  dropbox_url TEXT,
  local_temp_path TEXT,
  local_temp_cleaned_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_order_uploads_owner ON public.order_uploads (owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_uploads_order ON public.order_uploads (order_id);
CREATE INDEX IF NOT EXISTS idx_order_uploads_temp_cleanup ON public.order_uploads (created_at)
  WHERE local_temp_path IS NOT NULL AND local_temp_cleaned_at IS NULL;

-- ----------------------------------------------------------------------------
-- 9. STRIPE WEBHOOK IDEMPOTENCY, AUDIT LOGS, EMAIL & BOOTSTRAP STATE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  processing_status TEXT NOT NULL DEFAULT 'processed',
  payload_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_user_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL,
  before_summary TEXT,
  after_summary TEXT
);

CREATE TABLE IF NOT EXISTS public.email_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  provider TEXT NOT NULL DEFAULT 'resend' CHECK (provider IN ('resend', 'sendgrid', 'log_only')),
  from_email TEXT NOT NULL DEFAULT 'ordini@bottegaliber.it',
  from_name TEXT NOT NULL DEFAULT 'Bottega Liber Atelier',
  templates JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  order_number TEXT,
  recipient TEXT NOT NULL,
  template_key TEXT NOT NULL,
  subject TEXT NOT NULL,
  has_pdf_attachment BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL CHECK (status IN ('sent', 'logged_no_key', 'error')),
  provider TEXT NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_bootstrap_state (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  bootstrapped BOOLEAN NOT NULL DEFAULT FALSE,
  bootstrapped_at TIMESTAMPTZ,
  bootstrapped_user_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL
);

INSERT INTO public.admin_bootstrap_state (id, bootstrapped)
VALUES (1, FALSE)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 10. UPDATED_AT TRIGGER HELPER
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'price_lists',
    'user_profiles',
    'photographers',
    'catalog_items',
    'pricing_rules',
    'coupons',
    'orders',
    'email_settings'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_touch_%I ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_touch_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();',
      t,
      t
    );
  END LOOP;
END $$;
