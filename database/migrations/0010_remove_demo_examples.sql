-- Remove legacy demo-only rows and tables.
-- Keep migration 0003 as historical installation history; after this migration
-- none of its demo-only tables or sample records remain.
BEGIN;

DROP TABLE IF EXISTS public.demo_investor_activity;
DROP TABLE IF EXISTS public.demo_investment_valuations;
DROP TABLE IF EXISTS public.demo_investment_products;

COMMIT;
