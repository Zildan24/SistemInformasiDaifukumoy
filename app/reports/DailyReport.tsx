"use client";

import React, { useMemo, useState } from "react";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { format, parseISO, isSameDay } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import {
  formatRp,
  formatPercent,
  createAggregateRow,
  sumAggregates,
  resolveChannelName,
  wasteRatio,
  AggregateRow,
  AggregateTotals
} from "./reportUtils";

const tableHeadClass = "p-3 font-bold uppercase text-[10px] tracking-wider print:p-1.5";

/**
 * Tabel rincian barang per produk / per kanal.
 * Dipakai dua kali: rekap seluruh kanal, dan detail produk di kanal terpilih.
 */
const AggregateTable = ({
  rows,
  totals,
  firstColumnLabel
}: {
  rows: AggregateRow[];
  totals: AggregateTotals;
  firstColumnLabel: string;
}) => (
  <div className="overflow-x-auto rounded-2xl border border-slate-100 print:rounded-none">
    <table className="w-full text-left border-collapse text-sm print:text-[8.5pt] min-w-[860px]">
      <thead>
        <tr className="bg-slate-50 border-b border-slate-100 text-slate-500">
          <th className={tableHeadClass}>{firstColumnLabel}</th>
          <th className={`${tableHeadClass} text-center`}>Dimutasi</th>
          <th className={`${tableHeadClass} text-center`}>Terjual</th>
          <th className={`${tableHeadClass} text-center`}>Sisa Layak</th>
          <th className={`${tableHeadClass} text-center`}>Sisa Basi</th>
          <th className={`${tableHeadClass} text-right`}>Modal (HPP)</th>
          <th className={`${tableHeadClass} text-right`}>Pendapatan Kotor</th>
          <th className={`${tableHeadClass} text-right`}>Pendapatan Bersih</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={8} className="p-8 text-center text-slate-400 text-xs italic">
              Belum ada data penjualan maupun mutasi stok pada periode ini.
            </td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr key={row.id} className="border-b border-slate-50">
              <td className="p-3 font-bold text-slate-700 print:p-1.5">{row.name}</td>
              <td className="p-3 text-center font-bold text-blue-600 print:p-1.5">{row.transferred}</td>
              <td className="p-3 text-center font-bold text-slate-700 print:p-1.5">{row.sold}</td>
              <td className="p-3 text-center font-bold text-amber-600 print:p-1.5">{row.reusable}</td>
              <td className="p-3 text-center font-bold text-red-500 print:p-1.5">{row.waste}</td>
              <td className="p-3 text-right text-slate-600 print:p-1.5">{formatRp(row.cogs)}</td>
              <td className="p-3 text-right font-bold text-slate-700 print:p-1.5">{formatRp(row.gross)}</td>
              <td className={`p-3 text-right font-bold print:p-1.5 ${row.net < 0 ? "text-red-500" : "text-primary"}`}>
                {formatRp(row.net)}
              </td>
            </tr>
          ))
        )}
        {rows.length > 0 && (
          <tr className="bg-slate-800 text-white print:bg-slate-100 print:text-slate-900 border-t-2 border-slate-800">
            <td className="p-3 font-bold uppercase tracking-tight print:p-1.5">TOTAL</td>
            <td className="p-3 text-center font-bold print:p-1.5">{totals.transferred}</td>
            <td className="p-3 text-center font-bold print:p-1.5">{totals.sold}</td>
            <td className="p-3 text-center font-bold print:p-1.5">{totals.reusable}</td>
            <td className="p-3 text-center font-bold print:p-1.5">{totals.waste}</td>
            <td className="p-3 text-right font-bold print:p-1.5">{formatRp(totals.cogs)}</td>
            <td className="p-3 text-right font-bold print:p-1.5">{formatRp(totals.gross)}</td>
            <td className="p-3 text-right font-bold print:p-1.5">{formatRp(totals.net)}</td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

export default function DailyReport() {
  const { products, transactions, productionLogs, channels, locations, stockTransfers } = useData();
  const { currentUser } = useAuth();

  // --- Filter State ---
  const [selectedDate, setSelectedDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [selectedCanal, setSelectedCanal] = useState("all");

  const periodDate = useMemo(() => parseISO(selectedDate), [selectedDate]);

  // --- Filter Logic ---
  const dayLogs = useMemo(
    () => productionLogs.filter((log) => isSameDay(parseISO(log.date), periodDate)),
    [productionLogs, periodDate]
  );

  const dayTransactions = useMemo(
    () => transactions.filter((t) => isSameDay(parseISO(t.date), periodDate)),
    [transactions, periodDate]
  );

  const dayTransfers = useMemo(
    () => stockTransfers.filter((t) => isSameDay(parseISO(t.date), periodDate)),
    [stockTransfers, periodDate]
  );

  // --- Ringkasan Harian ---
  const stats = useMemo(() => {
    let income = 0;
    let cogs = 0;
    let wasteCost = 0;
    let wasteUnits = 0;
    let reusableUnits = 0;
    let soldUnits = 0;

    dayLogs.forEach((log) => {
      const product = products.find((p) => p.id === log.productId);
      const hpp = log.hppSnapshot ?? product?.hpp ?? 0;
      const price = log.priceSnapshot ?? product?.price ?? 0;

      income += log.soldQuantity * price;
      cogs += log.soldQuantity * hpp;
      wasteCost += (log.realWaste || 0) * hpp;
      wasteUnits += log.realWaste || 0;
      reusableUnits += log.reusableWaste || 0;
      soldUnits += log.soldQuantity;
    });

    const expenseList = dayTransactions.filter((t) => t.type === "expense");
    const operatingExpense = expenseList.reduce((acc, curr) => acc + curr.amount, 0);
    const totalExpense = cogs + wasteCost + operatingExpense;
    const netProfit = income - totalExpense;
    const margin = income > 0 ? (netProfit / income) * 100 : 0;

    return {
      income,
      cogs,
      wasteCost,
      wasteUnits,
      reusableUnits,
      soldUnits,
      expenseList,
      operatingExpense,
      totalExpense,
      netProfit,
      margin
    };
  }, [dayLogs, dayTransactions, products]);

  // --- Rekap seluruh kanal pada tanggal terpilih ---
  const canalSummary = useMemo(() => {
    const rows: Record<string, AggregateRow> = {};
    const ensure = (name: string) => {
      if (!rows[name]) rows[name] = createAggregateRow(name, name);
      return rows[name];
    };

    channels.forEach((c) => ensure(c.name));

    dayTransfers.forEach((transfer) => {
      ensure(resolveChannelName(transfer.destination, channels, locations)).transferred += transfer.quantity;
    });

    dayLogs.forEach((log) => {
      const row = ensure(log.canal || "Uncategorized");
      const product = products.find((p) => p.id === log.productId);
      const hpp = log.hppSnapshot ?? product?.hpp ?? 0;
      const price = log.priceSnapshot ?? product?.price ?? 0;

      row.sold += log.soldQuantity;
      row.reusable += log.reusableWaste || 0;
      row.waste += log.realWaste || 0;
      row.hppUnit = hpp;
      row.priceUnit = price;
      row.cogs += log.soldQuantity * hpp;
      row.wasteCost += (log.realWaste || 0) * hpp;
      row.gross += log.soldQuantity * price;
      row.net += log.soldQuantity * price - log.soldQuantity * hpp - (log.realWaste || 0) * hpp;
    });

    const list = Object.values(rows)
      .filter((row) => row.transferred > 0 || row.sold > 0 || row.waste > 0 || row.reusable > 0)
      .sort((a, b) => b.gross - a.gross);

    return { list, totals: sumAggregates(list) };
  }, [channels, locations, dayLogs, dayTransfers, products]);

  // --- Pilihan kanal (kanal resmi + nama kanal dari data opname) ---
  const canalOptions = useMemo(() => {
    const official = channels.map((c) => c.name);
    const extras: string[] = [];

    const pushIfNew = (name: string) => {
      if (official.indexOf(name) < 0 && extras.indexOf(name) < 0) extras.push(name);
    };

    dayLogs.forEach((log) => pushIfNew(log.canal || "Uncategorized"));
    dayTransfers.forEach((t) => pushIfNew(resolveChannelName(t.destination, channels, locations)));

    return official.concat(extras);
  }, [channels, locations, dayLogs, dayTransfers]);

  // --- Detail produk pada kanal terpilih ---
  const canalDetail = useMemo(() => {
    if (selectedCanal === "all") return null;

    const canal = channels.find((c) => c.name === selectedCanal);
    const canalLocationNames = canal
      ? locations.filter((l) => l.channelId === canal.id).map((l) => l.name)
      : [];
    const isDestinationOfCanal = (destination: string) =>
      destination === selectedCanal || canalLocationNames.indexOf(destination) >= 0;

    const map: Record<string, AggregateRow> = {};
    const ensure = (productId: string) => {
      if (!map[productId]) {
        const product = products.find((p) => p.id === productId);
        map[productId] = createAggregateRow(productId, product?.name || productId);
      }
      return map[productId];
    };

    dayTransfers.filter((t) => isDestinationOfCanal(t.destination)).forEach((t) => {
      ensure(t.productId).transferred += t.quantity;
    });

    const canalLogs = dayLogs.filter((log) => log.canal === selectedCanal);

    canalLogs.forEach((log) => {
      const product = products.find((p) => p.id === log.productId);
      const hpp = log.hppSnapshot ?? product?.hpp ?? 0;
      const price = log.priceSnapshot ?? product?.price ?? 0;
      const row = ensure(log.productId);

      row.sold += log.soldQuantity;
      row.reusable += log.reusableWaste || 0;
      row.waste += log.realWaste || 0;
      row.hppUnit = hpp;
      row.priceUnit = price;
      row.cogs += log.soldQuantity * hpp;
      row.wasteCost += (log.realWaste || 0) * hpp;
      row.gross += log.soldQuantity * price;
      row.net += log.soldQuantity * price - log.soldQuantity * hpp - (log.realWaste || 0) * hpp;
    });

    const rows = Object.values(map)
      .filter((row) => row.transferred > 0 || row.sold > 0 || row.waste > 0 || row.reusable > 0)
      .sort((a, b) => b.gross - a.gross || a.name.localeCompare(b.name));

    return { rows, totals: sumAggregates(rows), canal, subLocationNames: canalLocationNames };
  }, [selectedCanal, channels, locations, dayLogs, dayTransfers, products]);

  // --- Rincian pengeluaran operasional hari ini ---
  const expenseByCategory = useMemo(() => {
    const grouped: Record<string, number> = {};
    stats.expenseList.forEach((t) => {
      const key = t.category || "Lainnya";
      grouped[key] = (grouped[key] || 0) + t.amount;
    });
    return Object.entries(grouped).sort((a, b) => b[1] - a[1]);
  }, [stats.expenseList]);

  const hasAnyData = dayLogs.length > 0 || dayTransfers.length > 0 || dayTransactions.length > 0;

  return (
    <div className="space-y-6">

      {/* --- Filter Bar --- */}
      <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col">
            <label htmlFor="daily-date" className="text-[10px] font-bold text-gray-400 uppercase ml-1 mb-1">Tanggal Laporan</label>
            <input
              id="daily-date"
              type="date"
              value={selectedDate}
              max={format(new Date(), "yyyy-MM-dd")}
              onChange={(e) => setSelectedDate(e.target.value || format(new Date(), "yyyy-MM-dd"))}
              className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5">
            <CalendarDays size={16} className="text-primary" />
            <span className="text-xs font-bold text-slate-600">
              {format(periodDate, "EEEE, d MMMM yyyy", { locale: localeId })}
            </span>
          </div>
        </div>
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
          {dayLogs.length} baris opname · {dayTransfers.length} mutasi stok · {dayTransactions.length} transaksi
        </p>
      </div>

      {/* --- REPORT CONTAINER --- */}
      <div className="bg-white shadow-xl rounded-3xl overflow-hidden print:shadow-none print:rounded-none report-container">

        {/* Header Laporan */}
        <div className="p-8 pb-4 border-b border-primary/20 bg-slate-50/30 print:p-0 print:pb-2 print:border-b print:bg-transparent">
          <div className="flex items-center justify-between w-full relative z-10 print:gap-3">
            <img src="/logo.png" alt="Daifukumoy Logo" className="h-16 w-auto object-contain print:h-[40px]" />
            <div className="text-center flex-1">
              <h1 className="text-2xl font-bold text-gray-800 tracking-tight print:text-[14pt] uppercase">LAPORAN HARIAN DAIFUKUMOY</h1>
              <p className="text-[#FF65C5] font-bold uppercase tracking-widest text-xs print:text-[9pt] print:tracking-normal">
                Periode: {format(periodDate, "EEEE, dd MMMM yyyy", { locale: localeId })}
              </p>
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                Kanal: {selectedCanal === "all" ? "Semua Kanal" : selectedCanal}
              </p>
            </div>
            <img src="/logo.png" alt="Daifukumoy Logo" className="h-16 w-auto object-contain print:h-[40px]" />
          </div>
        </div>

        <div className="p-8 pt-6 space-y-8 print:p-0 print:space-y-4 print:pt-4">

          {/* Section I: Ringkasan Harian */}
          <section className="print:space-y-2">
            <div className="flex items-center gap-2 mb-4 print:mb-1">
              <div className="w-1.5 h-4 bg-primary rounded-full"></div>
              <h3 className="text-sm font-bold text-gray-800 uppercase tracking-tight print:text-[10pt]">I. Ringkasan Eksekutif Harian</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 print:grid-cols-4 print:gap-2">
              <div className="bg-white border border-slate-100 p-5 rounded-2xl print:p-2 print:border-slate-200">
                <p className="text-[10px] font-bold text-emerald-500 uppercase mb-1 print:text-[7pt]">Pemasukan</p>
                <p className="text-xl font-bold text-gray-800 print:text-[11pt]">{formatRp(stats.income)}</p>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">{stats.soldUnits.toLocaleString("id-ID")} pcs terjual</p>
              </div>

              <div className="bg-white border border-slate-100 p-5 rounded-2xl print:p-2 print:border-slate-200">
                <p className="text-[10px] font-bold text-red-500 uppercase mb-1 print:text-[7pt]">Pengeluaran</p>
                <p className="text-xl font-bold text-gray-800 print:text-[11pt]">{formatRp(stats.totalExpense)}</p>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">
                  HPP {formatRp(stats.cogs)} · Ops {formatRp(stats.operatingExpense)}
                </p>
              </div>

              <div className="bg-white border border-slate-100 p-5 rounded-2xl print:p-2 print:border-slate-200">
                <p className="text-[10px] font-bold text-amber-500 uppercase mb-1 print:text-[7pt]">Volume &amp; Sisa</p>
                <p className="text-xl font-bold text-gray-800 print:text-[11pt]">{stats.soldUnits.toLocaleString("id-ID")} pcs</p>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">
                  {stats.reusableUnits.toLocaleString("id-ID")} layak · {stats.wasteUnits.toLocaleString("id-ID")} basi
                </p>
              </div>

              <div className="bg-primary/5 border border-primary/20 p-5 rounded-2xl print:p-2 print:bg-transparent print:border-primary">
                <p className="text-[10px] font-bold text-[#FF65C5] uppercase mb-1 print:text-[7pt]">Pendapatan Bersih</p>
                <p className="text-xl font-bold text-[#FF65C5] print:text-[11pt]">{formatRp(stats.netProfit)}</p>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">Margin {formatPercent(stats.margin)}</p>
              </div>
            </div>
            <p className="text-[10px] text-slate-400 italic mt-3 print:mt-1">
              Pengeluaran = HPP barang terjual + kerugian barang basi ({formatRp(stats.wasteCost)}) + biaya operasional.
              Pendapatan Bersih dihitung sebelum zakat (zakat dihitung pada laporan bulanan).
            </p>
          </section>

          {/* Section II: Rincian Per Kanal */}
          <section className="print:space-y-2">
            <div className="flex items-center gap-2 mb-4 print:mb-1">
              <div className="w-1.5 h-4 bg-primary rounded-full"></div>
              <h3 className="text-sm font-bold text-gray-800 uppercase tracking-tight print:text-[10pt]">
                II. Rincian Per Kanal {selectedCanal !== "all" ? `- ${selectedCanal}` : ""}
              </h3>
            </div>

            {/* Filter Kanal */}
            <div className="flex flex-wrap gap-2 mb-4 print:hidden">
              <button
                type="button"
                onClick={() => setSelectedCanal("all")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all border ${
                  selectedCanal === "all"
                    ? "bg-primary text-white border-primary shadow-md shadow-primary/20"
                    : "bg-white text-slate-500 border-slate-200 hover:border-primary/40"
                }`}
              >
                Semua Kanal
              </button>
              {canalOptions.map((canalName) => (
                <button
                  key={canalName}
                  type="button"
                  onClick={() => setSelectedCanal(canalName)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all border ${
                    selectedCanal === canalName
                      ? "bg-primary text-white border-primary shadow-md shadow-primary/20"
                      : "bg-white text-slate-500 border-slate-200 hover:border-primary/40"
                  }`}
                >
                  {canalName}
                </button>
              ))}
            </div>

            {canalDetail ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 print:grid-cols-4 print:gap-2">
                  <div className="bg-blue-50/60 border border-blue-100 p-4 rounded-2xl print:p-2">
                    <p className="text-[10px] font-bold text-blue-600 uppercase print:text-[7pt]">Dimutasi ke Kanal</p>
                    <p className="text-lg font-bold text-gray-800 print:text-[10pt]">{canalDetail.totals.transferred} pcs</p>
                  </div>
                  <div className="bg-white border border-slate-100 p-4 rounded-2xl print:p-2">
                    <p className="text-[10px] font-bold text-slate-400 uppercase print:text-[7pt]">Terjual</p>
                    <p className="text-lg font-bold text-gray-800 print:text-[10pt]">{canalDetail.totals.sold} pcs</p>
                  </div>
                  <div className="bg-white border border-slate-100 p-4 rounded-2xl print:p-2">
                    <p className="text-[10px] font-bold text-slate-400 uppercase print:text-[7pt]">Sisa Layak / Basi</p>
                    <p className="text-lg font-bold text-gray-800 print:text-[10pt]">
                      {canalDetail.totals.reusable} <span className="text-amber-600">/</span> {canalDetail.totals.waste}
                    </p>
                  </div>
                  <div className="bg-red-50/60 border border-red-100 p-4 rounded-2xl print:p-2">
                    <p className="text-[10px] font-bold text-red-500 uppercase print:text-[7pt]">Nilai Barang Basi</p>
                    <p className="text-lg font-bold text-gray-800 print:text-[10pt]">{formatRp(canalDetail.totals.wasteCost)}</p>
                    <p className="text-[10px] font-semibold text-slate-400">Rasio {formatPercent(wasteRatio(canalDetail.totals))}</p>
                  </div>
                </div>

                {canalDetail.subLocationNames.length > 0 && (
                  <p className="text-[10px] text-slate-400 italic mb-3">
                    Angka mutasi mencakup pengiriman ke sub-lokasi: {canalDetail.subLocationNames.join(", ")}.
                  </p>
                )}

                <AggregateTable
                  rows={canalDetail.rows}
                  totals={canalDetail.totals}
                  firstColumnLabel="Nama Produk"
                />
              </>
            ) : (
              <AggregateTable
                rows={canalSummary.list}
                totals={canalSummary.totals}
                firstColumnLabel="Nama Kanal"
              />
            )}
          </section>

          {/* Section III & IV */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 print:grid-cols-2 print:gap-4">
            {/* III: Struktur Biaya */}
            <section className="print:space-y-1">
              <div className="flex items-center gap-2 mb-4 print:mb-1">
                <div className="w-1.5 h-4 bg-primary rounded-full"></div>
                <h3 className="text-sm font-bold text-gray-800 uppercase tracking-tight print:text-[10pt]">III. Struktur Biaya Harian</h3>
              </div>
              <div className="space-y-2 text-[11pt] font-quicksand font-normal text-slate-700">
                <div className="flex justify-between py-1.5 border-b border-slate-50">
                  <span>Modal / HPP Barang Terjual</span>
                  <span>{formatRp(stats.cogs)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-50 text-red-500">
                  <span>Kerugian Barang Basi ({stats.wasteUnits.toLocaleString("id-ID")} unit)</span>
                  <span>{formatRp(stats.wasteCost)}</span>
                </div>

                <div className="pt-1">
                  <p className="mb-1 text-gray-800">Biaya Operasional ({stats.expenseList.length} transaksi):</p>
                  <div className="space-y-1.5 pl-4">
                    {expenseByCategory.length === 0 ? (
                      <p className="text-slate-400 italic text-xs">Tidak ada pengeluaran operasional pada tanggal ini.</p>
                    ) : (
                      expenseByCategory.map(([category, amount]) => (
                        <div key={category} className="flex justify-between text-slate-500 italic">
                          <span>└ {category}</span>
                          <span>{formatRp(amount)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="flex justify-between py-2 mt-2 border-t-2 border-slate-800 font-bold text-slate-800">
                  <span>TOTAL PENGELUARAN</span>
                  <span>{formatRp(stats.totalExpense)}</span>
                </div>
              </div>
            </section>

            {/* IV: Catatan */}
            <section className="print:space-y-1">
              <div className="flex items-center gap-2 mb-4 print:mb-1">
                <div className="w-1.5 h-4 bg-primary rounded-full"></div>
                <h3 className="text-sm font-bold text-gray-800 uppercase tracking-tight print:text-[10pt]">IV. Keterangan Kolom</h3>
              </div>
              <ul className="list-disc pl-4 space-y-1.5 text-[11px] text-slate-600 leading-relaxed">
                <li><b className="text-slate-700">Dimutasi</b> = jumlah unit yang dikirim dari gudang pusat ke kanal/sub-lokasi pada tanggal ini.</li>
                <li><b className="text-slate-700">Terjual</b> = unit yang tercatat terjual pada opname harian.</li>
                <li><b className="text-slate-700">Sisa Layak</b> = stok yang masih bisa dijual kembali.</li>
                <li><b className="text-slate-700">Sisa Basi</b> = stok yang tidak layak (dibebankan sebagai kerugian sebesar HPP).</li>
                <li><b className="text-slate-700">Pendapatan Kotor</b> = unit terjual × harga jual snapshot.</li>
                <li><b className="text-slate-700">Pendapatan Bersih</b> = pendapatan kotor − HPP − kerugian barang basi.</li>
              </ul>
              <p className="text-[10px] text-slate-400 italic mt-3">
                {hasAnyData
                  ? "*Sumber data: opname harian (stock opname), mutasi stok gudang pusat, dan pencatatan keuangan."
                  : "*Belum ada aktivitas tercatat pada tanggal ini."}
              </p>
            </section>
          </div>

          {/* Footer & Signature */}
          <div className="pt-6 flex justify-between items-end">
            <div className="hidden print:block opacity-30 grayscale">
              <img src="/logo.png" alt="mochi" className="h-10 w-auto" />
            </div>
            <div className="text-right space-y-10 print:space-y-6">
              <p className="text-[10px] text-slate-400 font-medium print:text-[7pt]">Dicetak: {format(new Date(), "dd/MM/yyyy HH:mm")}</p>
              <div className="w-48 ml-auto border-t-2 border-slate-800 pt-3 text-center">
                <p className="text-sm font-bold text-gray-800 uppercase print:text-[9pt]">{currentUser?.name || "-"}</p>
                <p className="text-[10px] text-slate-500 font-normal print:text-[7pt]">Founder Daifukumoy</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
