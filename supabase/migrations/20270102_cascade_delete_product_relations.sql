-- ============================================================================
-- Ubah semua foreign key yang mereferensikan products(id) menjadi ON DELETE CASCADE
-- sehingga menghapus produk otomatis menghapus data turunannya di tabel lain.
-- ============================================================================

DO $$
DECLARE
  fk RECORD;
  col_name TEXT;
BEGIN
  FOR fk IN
    SELECT
      con.conname AS constraint_name,
      rel.relname AS table_name,
      nsp.nspname AS schema_name,
      con.conkey AS column_numbers
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE con.contype = 'f'
      AND con.confrelid = 'public.products'::regclass
      AND array_length(con.conkey, 1) = 1
  LOOP
    SELECT attname INTO col_name
    FROM pg_attribute
    WHERE attrelid = (
      SELECT c.oid FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = fk.schema_name AND c.relname = fk.table_name
    )
    AND attnum = fk.column_numbers[1];

    EXECUTE format(
      'ALTER TABLE %I.%I DROP CONSTRAINT %I',
      fk.schema_name, fk.table_name, fk.constraint_name
    );

    EXECUTE format(
      'ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.products(id) ON DELETE CASCADE',
      fk.schema_name, fk.table_name, fk.constraint_name, col_name
    );
  END LOOP;
END $$;
