-- ============================================================================
-- Bottega Liber - Phase 3: Role-Scoped RPCs for Client Pricing, Coupons,
-- Orders Workflow, Production Updates, and Referral Resolution
-- All functions run under the caller's JWT (SECURITY DEFINER enforces checks).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. RESOLVE APPROVED USER PRICING CONTEXT (ZERO CROSS-USER LEAKS)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_pricing_context()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.user_profiles%ROWTYPE;
  v_rules public.pricing_rules%ROWTYPE;
  v_price_list public.price_lists%ROWTYPE;
  v_overrides JSONB;
  v_is_b2b BOOLEAN;
BEGIN
  IF NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Account non approvato.';
  END IF;

  SELECT * INTO v_profile FROM public.user_profiles WHERE id = auth.uid();
  SELECT * INTO v_rules FROM public.pricing_rules WHERE id = 1;

  v_is_b2b := v_profile.role IN ('photographer', 'admin');

  -- Look up ONLY the user's assigned price list
  IF v_profile.assigned_price_list_id IS NOT NULL THEN
    SELECT * INTO v_price_list FROM public.price_lists WHERE id = v_profile.assigned_price_list_id;
  ELSIF v_profile.legacy_price_list_code IS NOT NULL THEN
    SELECT * INTO v_price_list FROM public.price_lists WHERE code = v_profile.legacy_price_list_code LIMIT 1;
  END IF;

  IF v_price_list.id IS NOT NULL THEN
    SELECT COALESCE(jsonb_object_agg(
      target_key,
      jsonb_build_object(
        'type', override_type,
        'value', override_value,
        'scope', target_scope
      )
    ), '{}'::jsonb)
    INTO v_overrides
    FROM public.price_list_overrides
    WHERE price_list_id = v_price_list.id;
  ELSE
    v_overrides := '{}'::jsonb;
  END IF;

  RETURN jsonb_build_object(
    'pricingRules', jsonb_build_object(
      'includedPages', COALESCE(v_rules.included_pages, 30),
      'extraPagePricePublic', CASE WHEN v_profile.role = 'production_operator' THEN 0 ELSE COALESCE(v_rules.extra_page_price_public, 4) END,
      'extraPagePricePhotographer', CASE WHEN v_is_b2b THEN COALESCE(v_rules.extra_page_price_photographer, 3) ELSE COALESCE(v_rules.extra_page_price_public, 4) END,
      'miniAlbumBasePricePublic', CASE WHEN v_profile.role = 'production_operator' THEN 0 ELSE COALESCE(v_rules.mini_album_base_price_public, 80) END,
      'miniAlbumBasePricePhotographer', CASE WHEN v_is_b2b THEN COALESCE(v_rules.mini_album_base_price_photographer, 60) ELSE COALESCE(v_rules.mini_album_base_price_public, 80) END,
      'miniAlbumPaperDeltaMultiplier', COALESCE(v_rules.mini_album_paper_delta_multiplier, 0.5),
      'taxRatePercent', COALESCE(v_rules.tax_rate_percent, 22),
      'quantityTiers', CASE WHEN v_profile.role = 'production_operator' THEN '[]'::jsonb ELSE COALESCE(v_rules.quantity_tiers, '[]'::jsonb) END,
      'surcharges', CASE WHEN v_profile.role = 'production_operator' THEN '[]'::jsonb ELSE COALESCE(v_rules.surcharges, '[]'::jsonb) END,
      'priorityPricingEnabled', COALESCE(v_rules.priority_pricing_enabled, FALSE),
      'prioritySurcharges', CASE
        WHEN v_profile.role = 'production_operator' THEN '{"normal":{"type":"fixed","amount":0},"high":{"type":"fixed","amount":0},"urgent":{"type":"fixed","amount":0}}'::jsonb
        ELSE COALESCE(v_rules.priority_surcharges, '{}'::jsonb)
      END,
      'deferredPhotographerEnabled', COALESCE(v_rules.deferred_photographer_enabled, TRUE),
      'unpaidOrderExpiryDays', COALESCE(v_rules.unpaid_order_expiry_days, 7),
      'unpaidFilesRetentionPolicy', COALESCE(v_rules.unpaid_files_retention_policy, 'archive_then_delete_after_30d')
    ),
    'assignedPriceList', CASE
      WHEN v_price_list.id IS NOT NULL AND v_profile.role <> 'production_operator' THEN jsonb_build_object(
        'id', v_price_list.id,
        'code', v_price_list.code,
        'name', v_price_list.name,
        'targetRole', v_price_list.target_role,
        'discountType', v_price_list.discount_type,
        'discountValue', v_price_list.discount_value,
        'discountPercent', CASE WHEN v_price_list.discount_type = 'percentage' THEN v_price_list.discount_value ELSE 0 END,
        'includedProductIds', COALESCE(v_price_list.included_product_ids, ARRAY[]::TEXT[]),
        'productOverrides', COALESCE(v_overrides, '{}'::jsonb),
        'status', v_price_list.status,
        'description', v_price_list.description,
        'isDefault', v_price_list.is_default
      )
      ELSE NULL
    END
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. EXACT-MATCH COUPON VALIDATION (ZERO COUPON LIST EXPOSURE)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_coupon_code(
  p_code TEXT,
  p_order_amount NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coupon public.coupons%ROWTYPE;
BEGIN
  IF NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Account non approvato.';
  END IF;

  IF p_code IS NULL OR LENGTH(TRIM(p_code)) = 0 THEN
    RETURN jsonb_build_object('valid', FALSE, 'error', 'Inserisci un codice coupon.');
  END IF;

  SELECT * INTO v_coupon
  FROM public.coupons
  WHERE UPPER(code) = UPPER(TRIM(p_code))
    AND status = 'active'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', FALSE, 'error', 'Codice coupon non valido o disattivato.');
  END IF;

  IF v_coupon.valid_until IS NOT NULL AND v_coupon.valid_until < CURRENT_DATE THEN
    RETURN jsonb_build_object('valid', FALSE, 'error', 'Codice coupon scaduto.');
  END IF;

  IF v_coupon.max_usage_limit IS NOT NULL AND v_coupon.usage_count >= v_coupon.max_usage_limit THEN
    RETURN jsonb_build_object('valid', FALSE, 'error', 'Limite di utilizzo coupon raggiunto.');
  END IF;

  IF p_order_amount > 0 AND p_order_amount < v_coupon.min_order_amount THEN
    RETURN jsonb_build_object(
      'valid', FALSE,
      'error', format('Importo minimo per questo coupon: EUR %s.', v_coupon.min_order_amount)
    );
  END IF;

  RETURN jsonb_build_object(
    'valid', TRUE,
    'code', v_coupon.code,
    'discountType', v_coupon.discount_type,
    'value', v_coupon.value,
    'minOrderAmount', v_coupon.min_order_amount
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. CLIENT REFERRAL AFFILIATION UPDATE (VALIDATED)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_my_referral_affiliation(p_referral_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo public.photographers%ROWTYPE;
  v_profile public.user_profiles%ROWTYPE;
  v_affiliated_plist UUID;
BEGIN
  IF NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Account non approvato.';
  END IF;

  SELECT * INTO v_photo
  FROM public.photographers
  WHERE UPPER(referral_code) = UPPER(TRIM(COALESCE(p_referral_code, '')))
    AND stato_approvazione = 'approved'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Codice fotografo non trovato o non attivo.');
  END IF;

  SELECT id INTO v_affiliated_plist FROM public.price_lists WHERE code = 'affiliated_client' LIMIT 1;

  UPDATE public.user_profiles
  SET
    affiliated_photographer_code = v_photo.referral_code,
    legacy_price_list_code = CASE WHEN role = 'private_client' THEN 'affiliated_client' ELSE legacy_price_list_code END,
    assigned_price_list_id = CASE
      WHEN role = 'private_client' AND assigned_price_list_id IS NULL THEN v_affiliated_plist
      ELSE assigned_price_list_id
    END
  WHERE id = auth.uid()
  RETURNING * INTO v_profile;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'referralCode', v_photo.referral_code,
    'photographerStudio', v_photo.nome_studio,
    'priceListCode', v_profile.legacy_price_list_code
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. DRAFT APPROVAL & MODIFICATION REQUEST (OWNER OR REFERRING PHOTOGRAPHER)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_order_draft(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_profile public.user_profiles%ROWTYPE;
  v_photo_id UUID;
  v_is_released BOOLEAN;
BEGIN
  IF NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Account non approvato.';
  END IF;

  SELECT * INTO v_profile FROM public.user_profiles WHERE id = auth.uid();
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Ordine non trovato.');
  END IF;

  v_photo_id := public.current_photographer_id();

  IF NOT (
    public.is_admin()
    OR v_order.user_id = auth.uid()
    OR (v_profile.role = 'photographer' AND v_photo_id IS NOT NULL AND v_order.photographer_id = v_photo_id)
  ) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Non sei autorizzato ad approvare la bozza per questo ordine.');
  END IF;

  IF v_order.layout_mode <> 'bottega_liber' OR v_order.layout_status <> 'bozza_inviata' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'La bozza può essere approvata solo nello stato "Bozza inviata".');
  END IF;

  v_is_released := v_order.approved_for_production AND v_order.payment_status IN ('paid', 'deferred_approved');

  UPDATE public.orders
  SET
    layout_status = 'bozza_approvata',
    draft_approved_at = NOW(),
    draft_approved_by = auth.uid(),
    status = CASE WHEN v_is_released THEN 'in_production'::public.order_status ELSE status END
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'orderId', v_order.id,
    'layoutStatus', v_order.layout_status,
    'status', v_order.status,
    'approvedAt', v_order.draft_approved_at,
    'approvedByUserId', auth.uid(),
    'approvedByName', v_profile.name
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.request_order_modification(
  p_order_id UUID,
  p_message TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_profile public.user_profiles%ROWTYPE;
  v_photo_id UUID;
  v_mod JSONB;
BEGIN
  IF NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Account non approvato.';
  END IF;

  IF p_message IS NULL OR LENGTH(TRIM(p_message)) = 0 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Descrivi la modifica richiesta.');
  END IF;

  SELECT * INTO v_profile FROM public.user_profiles WHERE id = auth.uid();
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Ordine non trovato.');
  END IF;

  v_photo_id := public.current_photographer_id();

  IF NOT (
    public.is_admin()
    OR v_order.user_id = auth.uid()
    OR (v_profile.role = 'photographer' AND v_photo_id IS NOT NULL AND v_order.photographer_id = v_photo_id)
  ) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Non sei autorizzato per questo ordine.');
  END IF;

  v_mod := jsonb_build_object(
    'status', 'pending',
    'message', LEFT(TRIM(p_message), 1000),
    'requestedAt', NOW(),
    'requestedBy', format('%s (%s)', v_profile.name, v_profile.email)
  );

  UPDATE public.orders
  SET modification_request = v_mod
  WHERE id = p_order_id;

  RETURN jsonb_build_object('ok', TRUE, 'modificationRequest', v_mod);
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. PRODUCTION WORKFLOW UPDATE RPC (ENFORCES RELEASE GATE & SANITIZED ACCESS)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_production_order(
  p_order_id UUID,
  p_status public.order_status DEFAULT NULL,
  p_layout_status public.layout_work_status DEFAULT NULL,
  p_dropbox_url TEXT DEFAULT NULL,
  p_priority public.order_priority DEFAULT NULL,
  p_note_text TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_profile public.user_profiles%ROWTYPE;
BEGIN
  IF NOT public.is_production_staff() THEN
    RAISE EXCEPTION 'Accesso riservato a produzione o admin.';
  END IF;

  SELECT * INTO v_profile FROM public.user_profiles WHERE id = auth.uid();
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Ordine non trovato.');
  END IF;

  IF v_profile.role = 'production_operator' AND NOT (
    v_order.approved_for_production = TRUE
    AND v_order.payment_status IN ('paid', 'deferred_approved')
  ) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Ordine non ancora sbloccato per la produzione.');
  END IF;

  IF p_status IS NOT NULL
     AND v_profile.role = 'production_operator'
     AND COALESCE(v_order.modification_request->>'status', 'none') = 'pending' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Lavorazione sospesa per richiesta modifica cliente in attesa di verifica Admin.');
  END IF;

  UPDATE public.orders
  SET
    status = COALESCE(p_status, status),
    layout_status = COALESCE(p_layout_status, layout_status),
    priority = COALESCE(p_priority, priority),
    dropbox_folder_url = CASE
      WHEN p_dropbox_url IS NULL THEN dropbox_folder_url
      WHEN LENGTH(TRIM(p_dropbox_url)) = 0 THEN NULL
      ELSE TRIM(p_dropbox_url)
    END
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  IF p_note_text IS NOT NULL AND LENGTH(TRIM(p_note_text)) > 0 THEN
    INSERT INTO public.order_internal_notes (order_id, author_user_id, author_name, note_text)
    VALUES (p_order_id, auth.uid(), v_profile.name, LEFT(TRIM(p_note_text), 1000));
  END IF;

  RETURN jsonb_build_object('ok', TRUE, 'orderId', v_order.id, 'status', v_order.status);
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. BEFORE INSERT TRIGGER ON ORDERS (RESOLVE PHOTOGRAPHER & EXPIRY)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_order_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expiry_days INTEGER := 7;
  v_photo_id UUID;
BEGIN
  IF NEW.photographer_id IS NULL THEN
    -- Direct photographer order
    SELECT id INTO v_photo_id FROM public.photographers WHERE user_id = NEW.user_id LIMIT 1;
    IF v_photo_id IS NULL AND NEW.referral_code IS NOT NULL AND LENGTH(TRIM(NEW.referral_code)) > 0 THEN
      SELECT id INTO v_photo_id
      FROM public.photographers
      WHERE UPPER(referral_code) = UPPER(TRIM(NEW.referral_code))
        AND stato_approvazione = 'approved'
      LIMIT 1;
    END IF;
    NEW.photographer_id := v_photo_id;
  END IF;

  IF NEW.payment_status = 'awaiting_payment' AND NEW.unpaid_expires_at IS NULL THEN
    SELECT COALESCE(unpaid_order_expiry_days, 7) INTO v_expiry_days FROM public.pricing_rules WHERE id = 1;
    NEW.unpaid_expires_at := NOW() + make_interval(days => COALESCE(v_expiry_days, 7));
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_before_insert_resolve ON public.orders;
CREATE TRIGGER trg_orders_before_insert_resolve
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.resolve_order_before_insert();
