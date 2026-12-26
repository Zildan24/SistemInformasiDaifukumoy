import type { Channel, Location } from "../context/DataContext";

// ============================================================================
// FORMATTER
// ============================================================================
export const formatRp = (val: number) => `Rp ${Math.round(val || 0).toLocaleString("id-ID")}`;
export const formatNumber = (val: number) => (val || 0).toLocaleString("id-ID");
export const formatPercent = (val: number) => `${(val || 0).toFixed(1)}%`;

export const monthNames = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

export const monthShortNames = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
];

// ============================================================================
// AGREGASI PRODUK / KANAL
// ============================================================================
export type AggregateRow = {
  id: string;
  name: string;
  transferred: number; // jumlah unit yang dimutasi/dikirim ke kanal
  sold: number;        // jumlah unit terjual
  reusable: number;    // sisa yang masih layak pakai
  waste: number;       // sisa yang sudah basi/terbuang
  hppUnit: number;     // snapshot HPP per unit
  priceUnit: number;   // snapshot harga jual per unit
  cogs: number;        // modal barang yang terjual (sold * hpp)
  wasteCost: number;   // kerugian dari barang basi (waste * hpp)
  gross: number;       // pendapatan kotor (sold * price)
  net: number;         // pendapatan bersih (gross - cogs - wasteCost)
};

export type AggregateTotals = Omit<AggregateRow, "id" | "name" | "hppUnit" | "priceUnit">;

export const createAggregateRow = (id: string, name: string): AggregateRow => ({
  id,
  name,
  transferred: 0,
  sold: 0,
  reusable: 0,
  waste: 0,
  hppUnit: 0,
  priceUnit: 0,
  cogs: 0,
  wasteCost: 0,
  gross: 0,
  net: 0
});

export const sumAggregates = (rows: AggregateRow[]): AggregateTotals =>
  rows.reduce(
    (acc, row) => ({
      transferred: acc.transferred + row.transferred,
      sold: acc.sold + row.sold,
      reusable: acc.reusable + row.reusable,
      waste: acc.waste + row.waste,
      cogs: acc.cogs + row.cogs,
      wasteCost: acc.wasteCost + row.wasteCost,
      gross: acc.gross + row.gross,
      net: acc.net + row.net
    }),
    { transferred: 0, sold: 0, reusable: 0, waste: 0, cogs: 0, wasteCost: 0, gross: 0, net: 0 }
  );

/** Persentase barang basi dibanding total barang yang ditangani (terjual + basi + layak). */
export const wasteRatio = (row: { sold: number; reusable: number; waste: number }) => {
  const handled = row.sold + row.reusable + row.waste;
  return handled > 0 ? (row.waste / handled) * 100 : 0;
};

/**
 * Menerjemahkan nama tujuan mutasi stok (bisa berupa nama kanal atau nama lokasi/sub-lokasi)
 * menjadi nama kanal induknya.
 */
export const resolveChannelName = (
  destination: string,
  channels: Pick<Channel, "id" | "name">[],
  locations: Pick<Location, "id" | "name" | "channelId">[]
) => {
  const directChannel = channels.find((c) => c.name === destination);
  if (directChannel) return directChannel.name;

  const matchedLocation = locations.find((l) => l.name === destination);
  if (matchedLocation) {
    const parentChannel = channels.find((c) => c.id === matchedLocation.channelId);
    if (parentChannel) return parentChannel.name;
  }

  return destination;
};
