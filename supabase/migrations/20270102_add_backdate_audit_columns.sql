-- ============================================================================
-- SIDAMOY: Backdate & Audit Trail Migration
-- Jalankan query ini di Supabase SQL Editor.
-- ============================================================================

-- 1. Tabel `stock_mutations` (Mutasi Stok)
ALTER TABLE public.stock_mutations
  ADD COLUMN IF NOT EXISTS transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS is_backdated BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS backdate_reason TEXT,
  ADD COLUMN IF NOT EXISTS affects_current_stock BOOLEAN NOT NULL DEFAULT true;

-- Backfill transaction_date dari created_at untuk data lama
UPDATE public.stock_mutations
SET transaction_date = (created_at AT TIME ZONE 'Asia/Jakarta')::DATE
WHERE transaction_date = CURRENT_DATE
  AND created_at::DATE < CURRENT_DATE;

CREATE INDEX IF NOT EXISTS idx_stock_mutations_transaction_date
  ON public.stock_mutations (transaction_date DESC);

-- 2. Tabel `stock_opnames` (Stock Opname)
ALTER TABLE public.stock_opnames
  ADD COLUMN IF NOT EXISTS transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS is_backdated BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS backdate_reason TEXT;

-- Backfill transaction_date dari kolom date untuk data lama
UPDATE public.stock_opnames
SET transaction_date = COALESCE(date, (created_at AT TIME ZONE 'Asia/Jakarta')::DATE)
WHERE transaction_date = CURRENT_DATE
  AND COALESCE(date, created_at::DATE) < CURRENT_DATE;

CREATE INDEX IF NOT EXISTS idx_stock_opnames_transaction_date
  ON public.stock_opnames (transaction_date DESC);

-- 3. Tabel `financial_records` (Keuangan)
ALTER TABLE public.financial_records
  ADD COLUMN IF NOT EXISTS transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS is_backdated BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS backdate_reason TEXT;

-- Backfill transaction_date dari recorded_at untuk data lama
UPDATE public.financial_records
SET transaction_date = (recorded_at AT TIME ZONE 'Asia/Jakarta')::DATE
WHERE transaction_date = CURRENT_DATE
  AND recorded_at::DATE < CURRENT_DATE;

CREATE INDEX IF NOT EXISTS idx_financial_records_transaction_date
  ON public.financial_records (transaction_date DESC);

-- 4. Atomic RPC untuk Mutasi Stok dengan Aturan Cut-Off Stock Opname
--    Menjamin perubahan `global_stocks` bersifat atomik (FOR UPDATE lock)
--    dan `created_at` tidak pernah ditimpa oleh input user.
CREATE OR REPLACE FUNCTION public.create_stock_mutation_with_cutoff(
  p_product_id BIGINT,
  p_type TEXT,
  p_qty NUMERIC,
  p_destination_location_id BIGINT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_created_by UUID DEFAULT NULL,
  p_transaction_date DATE DEFAULT CURRENT_DATE,
  p_backdate_reason TEXT DEFAULT NULL
)
RETURNS public.stock_mutations
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_last_opname_date DATE;
  v_is_backdated BOOLEAN;
  v_affects_current_stock BOOLEAN;
  v_current_qty NUMERIC;
  v_new_qty NUMERIC;
  v_inserted public.stock_mutations;
BEGIN
  IF p_transaction_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Tanggal transaksi tidak boleh di masa depan.';
  END IF;

  v_is_backdated := p_transaction_date < CURRENT_DATE;

  IF v_is_backdated AND (p_backdate_reason IS NULL OR BTRIM(p_backdate_reason) = '') THEN
    RAISE EXCEPTION 'Alasan backdate wajib diisi untuk transaksi tanggal lampau.';
  END IF;

  -- Cek tanggal Stock Opname terakhir untuk produk & lokasi terkait
  SELECT MAX(COALESCE(transaction_date, date))
  INTO v_last_opname_date
  FROM public.stock_opnames
  WHERE product_id = p_product_id
    AND (
      p_destination_location_id IS NULL
      OR location_id = p_destination_location_id
    );

  -- Aturan Cut-off:
  -- Jika transaction_date > last_opname_date (atau belum pernah opname): update Stock Global
  -- Jika transaction_date <= last_opname_date: simpan sebagai arsip historis saja
  v_affects_current_stock := (v_last_opname_date IS NULL OR p_transaction_date > v_last_opname_date);

  IF v_affects_current_stock THEN
    SELECT qty_gudang
    INTO v_current_qty
    FROM public.global_stocks
    WHERE product_id = p_product_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data global_stocks untuk product_id % tidak ditemukan.', p_product_id;
    END IF;

    IF p_type = 'Tambah Produksi' THEN
      v_new_qty := v_current_qty + p_qty;
    ELSE
      IF p_qty > v_current_qty THEN
        RAISE EXCEPTION 'Stok gudang tidak mencukupi! (Sisa stok: %)', v_current_qty;
      END IF;
      v_new_qty := v_current_qty - p_qty;
    END IF;

    UPDATE public.global_stocks
    SET qty_gudang = v_new_qty,
        updated_at = NOW()
    WHERE product_id = p_product_id;
  END IF;

  INSERT INTO public.stock_mutations (
    product_id,
    type,
    qty,
    destination_location_id,
    notes,
    created_by,
    transaction_date,
    is_backdated,
    backdate_reason,
    affects_current_stock
  )
  VALUES (
    p_product_id,
    p_type,
    p_qty,
    p_destination_location_id,
    p_notes,
    p_created_by,
    p_transaction_date,
    v_is_backdated,
    CASE WHEN v_is_backdated THEN BTRIM(p_backdate_reason) ELSE NULL END,
    v_affects_current_stock
  )
  RETURNING * INTO v_inserted;

  RETURN v_inserted;
END;
$$;

-- 5. Constraint integritas opsional (pastikan alasan backdate selalu ada)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_stock_mutations_backdate_reason') THEN
    ALTER TABLE public.stock_mutations
      ADD CONSTRAINT chk_stock_mutations_backdate_reason
      CHECK (NOT is_backdated OR (backdate_reason IS NOT NULL AND BTRIM(backdate_reason) <> ''));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_stock_opnames_backdate_reason') THEN
    ALTER TABLE public.stock_opnames
      ADD CONSTRAINT chk_stock_opnames_backdate_reason
      CHECK (NOT is_backdated OR (backdate_reason IS NOT NULL AND BTRIM(backdate_reason) <> ''));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_financial_records_backdate_reason') THEN
    ALTER TABLE public.financial_records
      ADD CONSTRAINT chk_financial_records_backdate_reason
      CHECK (NOT is_backdated OR (backdate_reason IS NOT NULL AND BTRIM(backdate_reason) <> ''));
  END IF;
END $$;
