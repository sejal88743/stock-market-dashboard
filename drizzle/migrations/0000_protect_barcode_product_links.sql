CREATE OR REPLACE FUNCTION public.prevent_stock_barcode_reassignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.barcode := pg_catalog.btrim(NEW.barcode);
  IF NEW.barcode = '' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Barcode cannot be empty.';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.item_id <> NEW.item_id THEN
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Barcode is already linked to another product.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER prevent_stock_barcode_reassignment
BEFORE INSERT OR UPDATE ON public.stock_barcode_mappings
FOR EACH ROW
EXECUTE FUNCTION public.prevent_stock_barcode_reassignment();