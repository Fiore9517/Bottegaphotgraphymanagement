-- ============================================================================
-- Bottega Liber - Phase 1: Row Level Security (RLS) & Role-Scoped Functions
-- Enforces strict access control even when queries run under user JWTs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. AUTH & ROLE HELPER FUNCTIONS (SECURITY DEFINER)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_approved_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND approval_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND approval_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_production_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND role IN ('production_operator', 'admin')
      AND approval_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_photographer_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.photographers WHERE user_id = auth.uid() LIMIT 1;
$$;

-- Prevent non-admin users from escalating their own role, approval, or discount
CREATE OR REPLACE FUNCTION public.guard_user_profile_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
       OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
       OR NEW.assigned_price_list_id IS DISTINCT FROM OLD.assigned_price_list_id
       OR NEW.legacy_price_list_code IS DISTINCT FROM OLD.legacy_price_list_code
       OR NEW.manual_discount_type IS DISTINCT FROM OLD.manual_discount_type
       OR NEW.manual_discount_value IS DISTINCT FROM OLD.manual_discount_value
       OR NEW.affiliated_photographer_code IS DISTINCT FROM OLD.affiliated_photographer_code
    THEN
      RAISE EXCEPTION 'Operazione non consentita: modifica privilegi/listino riservata ad Admin.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_user_profile_self_update ON public.user_profiles;
CREATE TRIGGER trg_guard_user_profile_self_update
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_user_profile_self_update();

-- ----------------------------------------------------------------------------
-- 2. ENABLE & FORCE ROW LEVEL SECURITY ON ALL TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE public.price_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photographers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_compatibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_packagings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_single_photo_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_internal_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_bootstrap_state ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. RLS POLICIES BY TABLE
-- ----------------------------------------------------------------------------

-- user_profiles: own profile readable regardless of approval_status (for pending/rejected/suspended screen)
CREATE POLICY user_profiles_select_self_or_admin ON public.user_profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

CREATE POLICY user_profiles_insert_self_registration ON public.user_profiles
  FOR INSERT WITH CHECK (
    (id = auth.uid() AND role IN ('private_client', 'photographer') AND approval_status = 'pending')
    OR public.is_admin()
  );

CREATE POLICY user_profiles_update_self_or_admin ON public.user_profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

CREATE POLICY user_profiles_delete_admin_only ON public.user_profiles
  FOR DELETE USING (public.is_admin());

-- photographers: photographer sees ONLY own row; admin sees all; clients & production blocked
CREATE POLICY photographers_select_own_or_admin ON public.photographers
  FOR SELECT USING (
    public.is_admin()
    OR (user_id = auth.uid() AND public.current_app_role() = 'photographer' AND public.is_approved_user())
  );

CREATE POLICY photographers_admin_write ON public.photographers
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- price_lists & overrides: strictly Admin only (clients/photographers get resolved context via RPC)
CREATE POLICY price_lists_admin_only ON public.price_lists
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY price_list_overrides_admin_only ON public.price_list_overrides
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- catalog_items / variants / compatibility / pricing_rules: admin write; reads via role-filtered RPCs
CREATE POLICY catalog_items_admin_all ON public.catalog_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY catalog_variants_admin_all ON public.catalog_variants
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY catalog_compatibility_admin_all ON public.catalog_compatibility
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY pricing_rules_admin_only ON public.pricing_rules
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- coupons, leads, order_sequences, stripe_webhook_events, email_settings, email_logs: Admin only
CREATE POLICY coupons_admin_only ON public.coupons
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY leads_admin_only ON public.leads
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY order_sequences_admin_only ON public.order_sequences
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY stripe_webhook_events_admin_only ON public.stripe_webhook_events
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY email_settings_admin_only ON public.email_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY email_logs_admin_only ON public.email_logs
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY admin_bootstrap_state_admin_only ON public.admin_bootstrap_state
  FOR SELECT USING (public.is_admin());

-- admin_audit_logs: immutable (SELECT + INSERT for admin only, NEVER UPDATE/DELETE)
CREATE POLICY audit_logs_admin_select ON public.admin_audit_logs
  FOR SELECT USING (public.is_admin());

CREATE POLICY audit_logs_admin_insert ON public.admin_audit_logs
  FOR INSERT WITH CHECK (public.is_admin());

-- orders:
-- - Admin: full access
-- - Approved private_client / photographer: ONLY orders they created (user_id = auth.uid())
--   Note: Referral orders created by private clients are NEVER exposed on raw `orders`
--   to photographers (column-restricted access is enforced via get_photographer_referral_orders()).
-- - Production: ZERO direct access on raw `orders` (uses get_production_orders()).
CREATE POLICY orders_select_owner_or_admin ON public.orders
  FOR SELECT USING (
    public.is_admin()
    OR (
      public.is_approved_user()
      AND public.current_app_role() IN ('private_client', 'photographer', 'wedding_planner')
      AND user_id = auth.uid()
    )
  );

CREATE POLICY orders_insert_approved_owner ON public.orders
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (
      public.is_approved_user()
      AND public.current_app_role() IN ('private_client', 'photographer', 'wedding_planner')
      AND user_id = auth.uid()
      AND approved_for_production = FALSE
      AND payment_status IN ('awaiting_payment', 'deferred_pending')
      AND stripe_checkout_session_id IS NULL
      AND stripe_payment_intent_id IS NULL
      AND paid_at IS NULL
    )
  );

CREATE POLICY orders_update_admin_only ON public.orders
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY orders_delete_admin_only ON public.orders
  FOR DELETE USING (public.is_admin());

-- order_items / order_packagings / order_single_photo_groups
CREATE POLICY order_items_select_owner_or_admin ON public.order_items
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = auth.uid() AND public.is_approved_user()
    )
  );

CREATE POLICY order_items_insert_owner_or_admin ON public.order_items
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = auth.uid() AND public.is_approved_user()
    )
  );

CREATE POLICY order_items_admin_write ON public.order_items
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY order_packagings_select_owner_or_admin ON public.order_packagings
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = auth.uid() AND public.is_approved_user()
    )
  );

CREATE POLICY order_packagings_insert_owner_or_admin ON public.order_packagings
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = auth.uid() AND public.is_approved_user()
    )
  );

CREATE POLICY order_packagings_admin_write ON public.order_packagings
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY order_photo_groups_select_owner_or_admin ON public.order_single_photo_groups
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = auth.uid() AND public.is_approved_user()
    )
  );

CREATE POLICY order_photo_groups_insert_owner_or_admin ON public.order_single_photo_groups
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = auth.uid() AND public.is_approved_user()
    )
  );

CREATE POLICY order_photo_groups_admin_write ON public.order_single_photo_groups
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- order_internal_notes: ONLY Admin & Production (NEVER clients or photographers)
CREATE POLICY order_notes_staff_select ON public.order_internal_notes
  FOR SELECT USING (public.is_production_staff());

CREATE POLICY order_notes_staff_insert ON public.order_internal_notes
  FOR INSERT WITH CHECK (
    public.is_production_staff()
    AND author_user_id = auth.uid()
  );

-- order_uploads: owner sees/inserts own uploads; admin sees all; production sees uploads of released & paid orders
CREATE POLICY order_uploads_select_owner_or_admin ON public.order_uploads
  FOR SELECT USING (
    public.is_admin()
    OR (owner_user_id = auth.uid() AND public.is_approved_user())
    OR (
      public.is_production_staff()
      AND EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = order_id
          AND o.approved_for_production = TRUE
          AND o.payment_status IN ('paid', 'deferred_approved')
      )
    )
  );

CREATE POLICY order_uploads_insert_owner_or_admin ON public.order_uploads
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (owner_user_id = auth.uid() AND public.is_approved_user())
  );

CREATE POLICY order_uploads_update_owner_or_admin ON public.order_uploads
  FOR UPDATE USING (
    public.is_admin()
    OR (owner_user_id = auth.uid() AND public.is_approved_user())
  )
  WITH CHECK (
    public.is_admin()
    OR (owner_user_id = auth.uid() AND public.is_approved_user())
  );

-- ----------------------------------------------------------------------------
-- 4. COLUMN-FILTERED & ROLE-SCOPED SECURITY DEFINER FUNCTIONS
-- ----------------------------------------------------------------------------

-- A) Public Showcase (unauthenticated safe: NO prices, NO emails, NO internal data)
CREATE OR REPLACE FUNCTION public.get_public_showcase()
RETURNS TABLE (
  id TEXT,
  name TEXT,
  description TEXT,
  image_url TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, name, description, image_url
  FROM public.catalog_items
  WHERE category = 'model' AND active = TRUE
  ORDER BY sort_order ASC, name ASC;
$$;

-- B) Configured Catalog for Approved Users (hides photographer/B2B pricing from private clients)
CREATE OR REPLACE FUNCTION public.get_configured_catalog_for_user()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
  v_is_b2b BOOLEAN;
BEGIN
  IF NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Account non approvato.';
  END IF;

  v_role := public.current_app_role();
  v_is_b2b := v_role IN ('photographer', 'admin');

  RETURN jsonb_build_object(
    'items', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', ci.id,
          'category', ci.category,
          'code', ci.code,
          'name', ci.name,
          'description', ci.description,
          'price', CASE
            WHEN v_role = 'production_operator' THEN NULL
            WHEN v_is_b2b THEN ci.photographer_price
            ELSE ci.base_price
          END,
          'imageUrl', ci.image_url,
          'notes', ci.notes,
          'compatibilityNotes', ci.compatibility_notes,
          'attributes', ci.attributes
        )
        ORDER BY ci.sort_order ASC, ci.name ASC
      )
      FROM public.catalog_items ci
      WHERE ci.active = TRUE
    ), '[]'::jsonb),
    'variants', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'catalogItemId', cv.catalog_item_id,
          'name', cv.variant_name,
          'type', cv.variant_type,
          'hex', cv.hex_code,
          'priceDelta', CASE WHEN v_role = 'production_operator' THEN NULL ELSE cv.price_delta END
        )
        ORDER BY cv.sort_order ASC
      )
      FROM public.catalog_variants cv
      WHERE cv.active = TRUE
    ), '[]'::jsonb),
    'compatibility', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'parentId', cc.parent_item_id,
          'allowedId', cc.allowed_item_id,
          'relationType', cc.relation_type
        )
      )
      FROM public.catalog_compatibility cc
    ), '[]'::jsonb)
  );
END;
$$;

-- C) Photographer Referral Orders (ONLY orderNumber, date, status, amounts & commission;
--    NEVER customer address, email, phone, or fiscal codes!)
CREATE OR REPLACE FUNCTION public.get_photographer_referral_orders()
RETURNS TABLE (
  order_id UUID,
  order_number TEXT,
  created_at TIMESTAMPTZ,
  status public.order_status,
  payment_status public.payment_status,
  subtotal NUMERIC(10, 2),
  total_amount NUMERIC(10, 2),
  manual_commission_percent NUMERIC(5, 2),
  manual_commission_amount NUMERIC(10, 2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo_id UUID;
BEGIN
  IF NOT (public.current_app_role() = 'photographer' AND public.is_approved_user()) THEN
    RAISE EXCEPTION 'Accesso riservato ai fotografi approvati.';
  END IF;

  v_photo_id := public.current_photographer_id();
  IF v_photo_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    o.id,
    o.order_number,
    o.created_at,
    o.status,
    o.payment_status,
    o.subtotal,
    o.total_amount,
    o.manual_commission_percent,
    o.manual_commission_amount
  FROM public.orders o
  WHERE o.photographer_id = v_photo_id
    AND o.user_id <> auth.uid()
  ORDER BY o.created_at DESC;
END;
$$;

-- D) Production Queue Orders (ONLY approved + paid orders; ZERO prices/commissions/fiscal/email/phone;
--    shipping address exposed ONLY when status = 'ready')
CREATE OR REPLACE FUNCTION public.get_production_orders()
RETURNS TABLE (
  order_id UUID,
  order_number TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  status public.order_status,
  priority public.order_priority,
  layout_mode public.layout_mode,
  layout_status public.layout_work_status,
  dropbox_folder_url TEXT,
  customer_name TEXT,
  event_name TEXT,
  event_date TEXT,
  shipping_address JSONB,
  modification_request JSONB
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_production_staff() THEN
    RAISE EXCEPTION 'Accesso riservato a produzione o admin.';
  END IF;

  RETURN QUERY
  SELECT
    o.id,
    o.order_number,
    o.created_at,
    o.updated_at,
    o.status,
    o.priority,
    o.layout_mode,
    o.layout_status,
    o.dropbox_folder_url,
    COALESCE(o.customer_snapshot->>'nomeCliente', '') AS customer_name,
    COALESCE(o.customer_snapshot->>'nomeEvento', '') AS event_name,
    COALESCE(o.customer_snapshot->>'dataEvento', '') AS event_date,
    CASE WHEN o.status = 'ready' THEN o.shipping_snapshot ELSE NULL END AS shipping_address,
    o.modification_request
  FROM public.orders o
  WHERE o.approved_for_production = TRUE
    AND o.payment_status IN ('paid', 'deferred_approved')
  ORDER BY o.created_at DESC;
END;
$$;

-- E) Sanitized Production Order Details (items, packagings, photo groups, uploads & internal notes; NO prices)
CREATE OR REPLACE FUNCTION public.get_production_order_details(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  IF NOT public.is_production_staff() THEN
    RAISE EXCEPTION 'Accesso riservato a produzione o admin.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
    AND approved_for_production = TRUE
    AND payment_status IN ('paid', 'deferred_approved');

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'itemType', oi.item_type,
        'label', oi.label,
        'quantity', oi.quantity,
        'config', oi.config_snapshot
      ))
      FROM public.order_items oi WHERE oi.order_id = p_order_id
    ), '[]'::jsonb),
    'packagings', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'modello', op.modello,
        'materiale', op.materiale,
        'colore', op.colore,
        'quantity', op.quantity,
        'info', op.info
      ))
      FROM public.order_packagings op WHERE op.order_id = p_order_id
    ), '[]'::jsonb),
    'photoGroups', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', og.id,
        'label', og.label,
        'formato', og.formato,
        'carta', og.carta,
        'quantity', og.quantity,
        'packagingModello', og.packaging_modello,
        'packagingMateriale', og.packaging_materiale,
        'packagingColore', og.packaging_colore,
        'packagingQuantity', og.packaging_quantity,
        'indicazioni', og.indicazioni
      ))
      FROM public.order_single_photo_groups og WHERE og.order_id = p_order_id
    ), '[]'::jsonb),
    'uploads', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', ou.id,
        'scope', ou.scope,
        'photoGroupId', ou.photo_group_id,
        'fileName', ou.file_name,
        'expectedBytes', ou.expected_bytes,
        'uploadStatus', ou.upload_status,
        'dropboxUrl', ou.dropbox_url
      ))
      FROM public.order_uploads ou WHERE ou.order_id = p_order_id
    ), '[]'::jsonb),
    'internalNotes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'authorName', n.author_name,
        'noteText', n.note_text,
        'createdAt', n.created_at
      ) ORDER BY n.created_at ASC)
      FROM public.order_internal_notes n WHERE n.order_id = p_order_id
    ), '[]'::jsonb)
  );
END;
$$;
