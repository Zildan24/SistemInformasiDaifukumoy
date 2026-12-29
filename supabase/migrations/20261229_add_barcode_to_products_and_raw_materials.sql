-- ============================================================================
-- SIDAMOY: Auto QR Code / Barcode Migration for products & raw_materials
-- Jalankan query ini di Supabase SQL Editor.
-- ============================================================================

-- 1. Tambah kolom `barcode` (TEXT) pada tabel products & raw_materials
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS barcode TEXT;

ALTER TABLE public.raw_materials
  ADD COLUMN IF NOT EXISTS barcode TEXT;

-- 2. Backfill (generate otomatis) barcode untuk data PRODUK yang masih NULL/kosong
--    Format: PRD-001, PRD-002, PRD-003, dst.
WITH existing_max AS (
  SELECT COALESCE(
    MAX(
      CASE
        WHEN barcode ~ '^PRD-[0-9]+$' THEN CAST(SUBSTRING(barcode FROM 5) AS INTEGER)
        ELSE 0
      END
    ),
    0
  ) AS max_num
  FROM public.products
),
numbered_products AS (
  SELECT
    p.id,
    em.max_num + ROW_NUMBER() OVER (ORDER BY p.id ASC) AS seq_num
  FROM public.products p
  CROSS JOIN existing_max em
  WHERE p.barcode IS NULL OR BTRIM(p.barcode) = ''
)
UPDATE public.products p
SET barcode = 'PRD-' || LPAD(np.seq_num::TEXT, 3, '0')
FROM numbered_products np
WHERE p.id = np.id;

-- 3. Backfill (generate otomatis) barcode untuk data BAHAN BAKU yang masih NULL/kosong
--    Format: BBK-001, BBK-002, BBK-003, dst.
WITH existing_max AS (
  SELECT COALESCE(
    MAX(
      CASE
        WHEN barcode ~ '^BBK-[0-9]+$' THEN CAST(SUBSTRING(barcode FROM 5) AS INTEGER)
        ELSE 0
      END
    ),
    0
  ) AS max_num
  FROM public.raw_materials
),
numbered_materials AS (
  SELECT
    rm.id,
    em.max_num + ROW_NUMBER() OVER (ORDER BY rm.id ASC) AS seq_num
  FROM public.raw_materials rm
  CROSS JOIN existing_max em
  WHERE rm.barcode IS NULL OR BTRIM(rm.barcode) = ''
)
UPDATE public.raw_materials rm
SET barcode = 'BBK-' || LPAD(nm.seq_num::TEXT, 3, '0')
FROM numbered_materials nm
WHERE rm.id = nm.id;

-- 4. Tambahkan constraint UNIQUE pada kolom `barcode` (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'products_barcode_unique'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_barcode_unique UNIQUE (barcode);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'raw_materials_barcode_unique'
  ) THEN
    ALTER TABLE public.raw_materials
      ADD CONSTRAINT raw_materials_barcode_unique UNIQUE (barcode);
  END IF;
END $$;

-- 5. (Opsional) Verifikasi hasil backfill
-- SELECT id, name, barcode FROM public.products ORDER BY id ASC;
-- SELECT id, name, barcode FROM public.raw_materials ORDER BY id ASC;
