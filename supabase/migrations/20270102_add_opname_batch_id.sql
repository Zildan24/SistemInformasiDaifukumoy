-- ============================================================================
-- SIDAMOY: Tambah batch_id (UUID) untuk Sesi/Batch Stock Opname
-- Jalankan query ini di Supabase SQL Editor.
-- ============================================================================

ALTER TABLE public.stock_opnames
  ADD COLUMN IF NOT EXISTS batch_id UUID;

ALTER TABLE public.financial_records
  ADD COLUMN IF NOT EXISTS batch_id UUID;

CREATE INDEX IF NOT EXISTS idx_stock_opnames_batch_id
  ON public.stock_opnames (batch_id)
  WHERE batch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_financial_records_batch_id
  ON public.financial_records (batch_id)
  WHERE batch_id IS NOT NULL;
