-- ============================================================================
-- Bottega Liber - Phase 5: Stripe Webhook Integrity & Unpaid Order Expiration
-- ============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;

-- Atomic server-side function (SECURITY DEFINER) to cancel unpaid online orders
-- past the Admin-configured grace period (default 7 days).
-- Bank transfer & deferred photographer orders remain manually confirmed by Admin.
CREATE OR REPLACE FUNCTION public.cancel_expired_unpaid_orders()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expiry_days INTEGER := 7;
  v_policy TEXT := 'archive_then_delete_after_30d';
  v_cancelled_ids UUID[] := ARRAY[]::UUID[];
  v_upload_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  SELECT
    COALESCE(unpaid_order_expiry_days, 7),
    COALESCE(unpaid_files_retention_policy, 'archive_then_delete_after_30d')
  INTO v_expiry_days, v_policy
  FROM public.pricing_rules
  WHERE id = 1;

  WITH expired AS (
    UPDATE public.orders
    SET
      status = 'cancelled',
      approved_for_production = FALSE,
      cancelled_at = NOW(),
      cancellation_reason = format('Pagamento online non completato entro %s giorni.', v_expiry_days),
      updated_at = NOW()
    WHERE payment_status IN ('awaiting_payment', 'failed')
      AND payment_method IN ('stripe', 'paypal')
      AND status <> 'cancelled'
      AND (
        (unpaid_expires_at IS NOT NULL AND unpaid_expires_at <= NOW())
        OR (unpaid_expires_at IS NULL AND created_at <= NOW() - make_interval(days => v_expiry_days))
      )
    RETURNING id
  )
  SELECT COALESCE(array_agg(id), ARRAY[]::UUID[]) INTO v_cancelled_ids FROM expired;

  IF array_length(v_cancelled_ids, 1) IS NOT NULL THEN
    IF v_policy = 'delete_immediately_on_cancel' THEN
      WITH cleaned_ups AS (
        UPDATE public.order_uploads
        SET
          upload_status = 'cleaned',
          local_temp_cleaned_at = COALESCE(local_temp_cleaned_at, NOW()),
          local_temp_path = NULL,
          error_message = 'Ordine scaduto senza pagamento: file rimosso secondo policy.'
        WHERE order_id = ANY(v_cancelled_ids)
        RETURNING id
      )
      SELECT COALESCE(array_agg(id), ARRAY[]::UUID[]) INTO v_upload_ids FROM cleaned_ups;
    ELSE
      WITH archived_ups AS (
        UPDATE public.order_uploads
        SET
          local_temp_cleaned_at = COALESCE(local_temp_cleaned_at, NOW()),
          local_temp_path = NULL
        WHERE order_id = ANY(v_cancelled_ids)
        RETURNING id
      )
      SELECT COALESCE(array_agg(id), ARRAY[]::UUID[]) INTO v_upload_ids FROM archived_ups;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'cancelledCount', COALESCE(array_length(v_cancelled_ids, 1), 0),
    'cancelledOrderIds', COALESCE(to_jsonb(v_cancelled_ids), '[]'::jsonb),
    'affectedUploadIds', COALESCE(to_jsonb(v_upload_ids), '[]'::jsonb),
    'policy', v_policy,
    'expiryDays', v_expiry_days
  );
END;
$$;
