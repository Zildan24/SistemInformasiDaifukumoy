-- ============================================================================
-- SIDAMOY: Cegah Duplikasi Pemasukan Otomatis Stock Opname
-- Jalankan query ini di Supabase SQL Editor.
-- ============================================================================

-- 1. Bersihkan duplikat pemasukan otomatis opname yang sudah terlanjur masuk
--    (pertahankan 1 baris terbaru berdasarkan id untuk setiap kombinasi tanggal + lokasi + notes)
WITH ranked_auto_income AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY
        COALESCE(transaction_date, recorded_at::DATE),
        COALESCE(location_id, 0),
        notes
      ORDER BY id DESC
    ) AS rn
  FROM public.financial_records
  WHERE type = 'Pemasukan'
    AND category = 'Penjualan'
    AND notes LIKE 'Pemasukan otomatis dari Opname Stand %'
)
DELETE FROM public.financial_records
WHERE id IN (
  SELECT id FROM ranked_auto_income WHERE rn > 1
);

-- 2. Partial UNIQUE Index pada financial_records:
--    1 stand/lokasi + 1 tanggal_opname hanya boleh punya 1 baris pemasukan otomatis opname
CREATE UNIQUE INDEX IF NOT EXISTS uq_financial_records_opname_auto_income
  ON public.financial_records (
    transaction_date,
    COALESCE(location_id, 0),
    notes
  )
  WHERE type = 'Pemasukan'
    AND category = 'Penjualan'
    AND notes LIKE 'Pemasukan otomatis dari Opname Stand %';

-- 3. Bersihkan duplikat baris stock_opnames lama jika ada
WITH ranked_opnames AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY date, channel_id, COALESCE(location_id, 0), product_id
      ORDER BY id DESC
    ) AS rn
  FROM public.stock_opnames
)
DELETE FROM public.stock_opnames
WHERE id IN (
  SELECT id FROM ranked_opnames WHERE rn > 1
);

-- 4. UNIQUE Index pada stock_opnames:
--    mencegah 2 baris opname identik untuk (tanggal, kanal, lokasi, produk)
CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_opnames_unique_session
  ON public.stock_opnames (
    date,
    channel_id,
    COALESCE(location_id, 0),
    product_id
  );
