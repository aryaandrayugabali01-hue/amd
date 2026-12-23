-- Approved investment products require an attributable approval before publication.
BEGIN;
ALTER TABLE public.investment_products
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.app_users(id) ON DELETE RESTRICT;
ALTER TABLE public.investment_products
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS investment_products_publication_approval_idx
  ON public.investment_products(status,approved_at,opens_at,closes_at)
  WHERE approved_by IS NOT NULL AND approved_at IS NOT NULL;
DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='investment_products_open_requires_approval'
      AND conrelid='public.investment_products'::regclass
  ) THEN
    ALTER TABLE public.investment_products
      ADD CONSTRAINT investment_products_open_requires_approval
      CHECK(status<>'open' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL));
  END IF;
END
$migration$;
COMMIT;
