-- ============================================================================
-- SIDAMOY: Hapus seluruh data transaksi/angka sebelum tahun 2027
-- ============================================================================
-- YANG DIHAPUS (tanggal < 2027-01-01):
--   1. financial_records       (Pemasukan & Pengeluaran)
--   2. stock_opnames           (Omset harian, Terjual, Real/Reusable Waste)
--   3. stock_mutations         (Riwayat tambah produksi & transfer stok ke stand)
--   4. raw_material_mutations  (Riwayat barang masuk & pemakaian bahan baku)
--   5. pre_orders              (PO lama sebelum 2027)
--   6. production_plans        (Rencana produksi sebelum 2027)
--
-- YANG TETAP UTUH (TIDAK DIUBAH):
--   - products, product_channel_prices
--   - raw_materials (termasuk current_stock & safety_stock)
--   - global_stocks (stok gudang saat ini)
--   - channels, locations, users, promo_banners
-- ============================================================================

-- (Opsional) CEK JUMLAH DATA YANG AKAN DIHAPUS TERLEBIH DAHULU:
SELECT 'financial_records' AS tabel, COUNT(*) AS jumlah_sebelum_2027
FROM public.financial_records WHERE recorded_at < '2027-01-01'
UNION ALL
SELECT 'stock_opnames', COUNT(*)
FROM public.stock_opnames WHERE date < '2027-01-01'
UNION ALL
SELECT 'stock_mutations', COUNT(*)
FROM public.stock_mutations WHERE created_at < '2027-01-01'
UNION ALL
SELECT 'raw_material_mutations', COUNT(*)
FROM public.raw_material_mutations WHERE created_at < '2027-01-01'
UNION ALL
SELECT 'pre_orders', COUNT(*)
FROM public.pre_orders
WHERE created_at < '2027-01-01' AND (pickup_date IS NULL OR pickup_date < '2027-01-01')
UNION ALL
SELECT 'production_plans', COUNT(*)
FROM public.production_plans WHERE target_date < '2027-01-01';

-- EKSEKUSI PENGHAPUSAN SECARA AMAN (ATOMIC TRANSACTION)
BEGIN;

DELETE FROM public.financial_records
WHERE recorded_at < '2027-01-01';

DELETE FROM public.stock_opnames
WHERE date < '2027-01-01';

DELETE FROM public.stock_mutations
WHERE created_at < '2027-01-01';

DELETE FROM public.raw_material_mutations
WHERE created_at < '2027-01-01';

DELETE FROM public.pre_orders
WHERE created_at < '2027-01-01'
  AND (pickup_date IS NULL OR pickup_date < '2027-01-01');

DELETE FROM public.production_plans
WHERE target_date < '2027-01-01';

COMMIT;
