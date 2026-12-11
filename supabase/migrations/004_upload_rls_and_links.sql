-- ============================================================================
-- Bottega Liber - Phase 4: Order Uploads Delete Policy & Integrity Safeguards
-- ============================================================================

-- Allow approved owners to cancel/delete their own unattached uploads
-- (once linked to an order, only Admin can remove upload records).
DROP POLICY IF EXISTS order_uploads_delete_owner_or_admin ON public.order_uploads;
CREATE POLICY order_uploads_delete_owner_or_admin ON public.order_uploads
  FOR DELETE USING (
    public.is_admin()
    OR (
      owner_user_id = auth.uid()
      AND public.is_approved_user()
      AND order_id IS NULL
    )
  );

-- Ensure approved owners cannot reassign an upload once it is already linked to an order
CREATE OR REPLACE FUNCTION public.guard_order_upload_link()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF OLD.order_id IS NOT NULL AND NEW.order_id IS DISTINCT FROM OLD.order_id THEN
      RAISE EXCEPTION 'Impossibile riassegnare un upload gia collegato a un ordine.';
    END IF;
    IF NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id THEN
      RAISE EXCEPTION 'Impossibile modificare il proprietario dell upload.';
    END IF;
    IF NEW.order_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = NEW.order_id AND o.user_id = auth.uid()
      ) THEN
        RAISE EXCEPTION 'Ordine non associato al proprietario dell upload.';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_upload_link ON public.order_uploads;
CREATE TRIGGER trg_guard_order_upload_link
  BEFORE UPDATE ON public.order_uploads
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_order_upload_link();
