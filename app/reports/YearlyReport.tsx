"use client";

import React, { useMemo, useState } from "react";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import {
  format,
  parseISO,
  isWithinInterval,
  startOfYear,
  endOfYear,
  startOfMonth,
  endOfMonth,
  eachMonthOfInterval,
  subMonths
} from "date-fns";
import { id as localeId } from "date-fns/locale";
import { AlertTriangle, Award, CalendarRange } from "lucide-react";
import {
  formatRp,
  formatPercent,
  monthNames,
  monthShortNames,
  createAggregateRow,
  sumAggregates,
  resolveChannelName,
  wasteRatio,
  AggregateRow
} from "./reportUtils";

const sectionTitleClass = "text-sm font-bold text-gray-800 uppercase tracking-tight print:text-[10pt]";
const thClass = "p-3 font-bold uppercase text-[10px] tracking-wider print:p-1.5";

type MonthlyStat = {
  index: number;
  label: string;
  short: string;
  income: number;
  cogs: number;
  expense: number;
  wasteCost: number;
  businessNet: number;
  zakat: number;
  net: number;
  margin: number;
  sold: number;
  reusable: number;
  waste: number;
};

export default function YearlyReport() {
  const { products, transactions, productionLogs, channels, locations, stockTransfers } = useData();
  const { currentUser } = useAuth();

  // --- Filter State ---
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  const years = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return [currentYear, currentYear - 1];
  }, []);

  const period = useMemo(() => {
    const base = new Date(selectedYear, 0, 1);
    return { start: startOfYear(base), end: endOfYear(base) };
  }, [selectedYear]);

  // --- Kalkulasi Tahunan (1 tahun retensi data) ---
  const stats = useMemo(() => {
    const oneYearAgo = startOfYear(subMonths(new Date(), 12));
    const outOfRetention = period.start < oneYearAgo;

    const yearLogs = outOfRetention
      ? []
      : productionLogs.filter((log) => isWithinInterval(parseISO(log.date), period));
    const yearTransactions = outOfRetention
      ? []
      : transactions.filter((t) => isWithinInterval(parseISO(t.date), period));
    const yearTransfers = outOfRetention
      ? []
      : stockTransfers.filter((t) => isWithinInterval(parseISO(t.date), period));

    // 1. Bucket per bulan
    const monthly: MonthlyStat[] = eachMonthOfInterval(period).map((monthStart, index) => {
      const interval = { start: startOfMonth(monthStart), end: endOfMonth(monthStart) };

      let income = 0;
      let cogs = 0;
      let wasteCost = 0;
      let sold = 0;
      let reusable = 0;
      let waste = 0;

      yearLogs
        .filter((log) => isWithinInterval(parseISO(log.date), interval))
        .forEach((log) => {
          const product = products.find((p) => p.id === log.productId);
          const hpp = log.hppSnapshot ?? product?.hpp ?? 0;
          const price = log.priceSnapshot ?? product?.price ?? 0;

          income += log.soldQuantity * price;
          cogs += log.soldQuantity * hpp;
          wasteCost += (log.realWaste || 0) * hpp;
          sold += log.soldQuantity;
          reusable += log.reusableWaste || 0;
          waste += log.realWaste || 0;
        });

      const expense = yearTransactions
        .filter((t) => t.type === "expense" && isWithinInterval(parseISO(t.date), interval))
        .reduce((acc, curr) => acc + curr.amount, 0);

      const businessNet = income - cogs - wasteCost - expense;
      const zakat = businessNet > 0 ? businessNet * 0.025 : 0;
      const net = businessNet - zakat;

      return {
        index,
        label: monthNames[index],
        short: monthShortNames[index],
        income,
        cogs,
        expense,
        wasteCost,
        businessNet,
        zakat,
        net,
        margin: income > 0 ? (net / income) * 100 : 0,
        sold,
        reusable,
        waste
      };
    });

    // 2. Total setahun
    const totals = monthly.reduce(
      (acc, m) => ({
        income: acc.income + m.income,
        cogs: acc.cogs + m.cogs,
        expense: acc.expense + m.expense,
        wasteCost: acc.wasteCost + m.wasteCost,
        businessNet: acc.businessNet + m.businessNet,
        zakat: acc.zakat + m.zakat,
        net: acc.net + m.net,
        sold: acc.sold + m.sold,
        reusable: acc.reusable + m.reusable,
        waste: acc.waste + m.waste
      }),
      {
        income: 0,
        cogs: 0,
        expense: 0,
        wasteCost: 0,
        businessNet: 0,
        zakat: 0,
        net: 0,
        sold: 0,
        reusable: 0,
        waste: 0
      }
    );

    const monthsWithData = monthly.filter((m) => m.income > 0 || m.sold > 0 || m.expense > 0);
    const bestMonth = monthsWithData.length
      ? monthsWithData.reduce((best, m) => (m.net > best.net ? m : best), monthsWithData[0])
      : null;
    const worstMonth = monthsWithData.length
      ? monthsWithData.reduce((worst, m) => (m.net < worst.net ? m : worst), monthsWithData[0])
      : null;

    // 3. Agregasi per kanal
    const canalRows: Record<string, AggregateRow> = {};
    const ensureCanal = (name: string) => {
      if (!canalRows[name]) canalRows[name] = createAggregateRow(name, name);
      return canalRows[name];
    };

    channels.forEach((c) => ensureCanal(c.name));

    yearTransfers.forEach((transfer) => {
      ensureCanal(resolveChannelName(transfer.destination, channels, locations)).transferred += transfer.quantity;
    });

    const applyLog = (row: AggregateRow, log: typeof yearLogs[number]) => {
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
    };

    yearLogs.forEach((log) => applyLog(ensureCanal(log.canal || "Uncategorized"), log));

    const canalList = Object.values(canalRows)
      .filter((row) => row.transferred > 0 || row.sold > 0 || row.waste > 0 || row.reusable > 0)
      .sort((a, b) => b.gross - a.gross);

    // 4. Agregasi per produk
    const productRows: Record<string, AggregateRow> = {};
    const ensureProduct = (productId: string) => {
      if (!productRows[productId]) {
        const product = products.find((p) => p.id === productId);
        productRows[productId] = createAggregateRow(productId, product?.name || productId);
      }
      return productRows[productId];
    };

    yearLogs.forEach((log) => applyLog(ensureProduct(log.productId), log));

    const productList = Object.values(productRows).filter((row) => row.sold > 0 || row.waste > 0);
    const topSold = [...productList].sort((a, b) => b.sold - a.sold).slice(0, 5);
    const topWaste = [...productList].sort((a, b) => b.waste - a.waste).slice(0, 5);

    // 5. Struktur biaya operasional setahun
    const expenseGroups: Record<string, number> = {};
    yearTransactions
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        const key = t.category || "Lainnya";
        expenseGroups[key] = (expenseGroups[key] || 0) + t.amount;
      });

    return {
      outOfRetention,
      monthly,
      totals,
      bestMonth,
      worstMonth,
      canalList,
      canalTotals: sumAggregates(canalList),
      topSold,
      topWaste,
      expenseList: Object.entries(expenseGroups).sort((a, b) => b[1] - a[1]),
      avgIncome: totals.income / 12,
      avgNet: totals.net / 12,
      avgSold: totals.sold / 12,
      margin: totals.income > 0 ? (totals.net / totals.income) * 100 : 0,
      wasteRatioYear: wasteRatio(totals),
      maxMonthlyIncome: monthly.reduce((max, m) => (m.income > max ? m.income : max), 0)
    };
  }, [period, products, productionLogs, transactions, stockTransfers, channels, locations]);

  // --- Insight otomatis dari data tahunan ---
  const insight = useMemo(() => {
    if (stats.totals.income <= 0) {
      return "Belum ada data penjualan pada periode ini, sehingga rekomendasi belum dapat dihasilkan.";
    }

    const parts: string[] = [];
    parts.push(
      `Sepanjang ${selectedYear}, Daifukumoy membukukan pemasukan ${formatRp(stats.totals.income)} dari ${stats.totals.sold.toLocaleString("id-ID")} pcs produk terjual, dengan laba bersih ${formatRp(stats.totals.net)} (margin ${formatPercent(stats.margin)}).`
    );

    if (stats.bestMonth) {
      parts.push(
        `Kinerja terbaik terjadi pada ${stats.bestMonth.label} dengan laba bersih ${formatRp(stats.bestMonth.net)}.`
      );
    }

    if (stats.worstMonth && stats.worstMonth.net < 0) {
      parts.push(
        `Perhatian: ${stats.worstMonth.label} mencatat laba bersih negatif (${formatRp(stats.worstMonth.net)}), perlu evaluasi beban operasional pada bulan tersebut.`
      );
    }

    if (stats.canalList.length > 0) {
      const top = stats.canalList[0];
      const share = stats.totals.income > 0 ? (top.gross / stats.totals.income) * 100 : 0;
      parts.push(`Kanal ${top.name} menjadi kontributor terbesar dengan ${formatRp(top.gross)} (${formatPercent(share)} dari pemasukan).`);
    }

    if (stats.topWaste.length > 0 && stats.topWaste[0].waste > 0) {
      const waste = stats.topWaste[0];
      parts.push(
        `Kerugian barang basi terbesar berasal dari ${waste.name} sebanyak ${waste.waste.toLocaleString("id-ID")} pcs (${formatRp(waste.wasteCost)}); rasio barang basi setahun ${formatPercent(stats.wasteRatioYear)}.`
      );
    }

    if (stats.expenseList.length > 0) {
      parts.push(`Pos biaya operasional terbesar adalah ${stats.expenseList[0][0]} sebesar ${formatRp(stats.expenseList[0][1])}.`);
    }

    return parts.join(" ");
  }, [stats, selectedYear]);

  return (
    <div className="space-y-6">

      {/* --- Filter Bar --- */}
      <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col">
            <label htmlFor="yearly-year" className="text-[10px] font-bold text-gray-400 uppercase ml-1 mb-1">Tahun Laporan</label>
            <select
              id="yearly-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value))}
              className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary/20"
            >
              {years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5">
            <CalendarRange size={16} className="text-primary" />
            <span className="text-xs font-bold text-slate-600">1 Januari {selectedYear} – 31 Desember {selectedYear}</span>
          </div>
        </div>
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
          {stats.monthly.filter((m) => m.income > 0 || m.sold > 0 || m.expense > 0).length} dari 12 bulan berisi data
        </p>
      </div>

      {stats.outOfRetention && (
        <div className="bg-amber-50 border border-amber-100 text-amber-700 rounded-2xl px-5 py-3 flex items-start gap-3 print:hidden">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <p className="text-xs font-medium">
            Data tahun {selectedYear} sudah di luar masa retensi sistem (hanya menyimpan data sejak{" "}
            {format(startOfYear(subMonths(new Date(), 12)), "d MMMM yyyy", { locale: localeId })}). Laporan ditampilkan kosong.
          </p>
        </div>
      )}

      {/* --- REPORT CONTAINER --- */}
      <div className="bg-white shadow-xl rounded-3xl overflow-hidden print:shadow-none print:rounded-none report-container">

        {/* Header Laporan */}
        <div className="p-8 pb-4 border-b border-primary/20 bg-slate-50/30 print:p-0 print:pb-2 print:border-b print:bg-transparent">
          <div className="flex items-center justify-between w-full relative z-10 print:gap-3">
            <img src="/logo.png" alt="Daifukumoy Logo" className="h-16 w-auto object-contain print:h-[40px]" />
            <div className="text-center flex-1">
              <h1 className="text-2xl font-bold text-gray-800 tracking-tight print:text-[14pt] uppercase">LAPORAN TAHUNAN DAIFUKUMOY</h1>
              <p className="text-[#FF65C5] font-bold uppercase tracking-widest text-xs print:text-[9pt] print:tracking-normal">
                Periode: 1 Januari {selectedYear} – 31 Desember {selectedYear}
              </p>
            </div>
            <img src="/logo.png" alt="Daifukumoy Logo" className="h-16 w-auto object-contain print:h-[40px]" />
          </div>
        </div>

        <div className="p-8 pt-6 space-y-8 print:p-0 print:space-y-4 print:pt-4">
          {/* Section I: Ringkasan Eksekutif Tahunan */}
          <section className="print:space-y-2">
            <div className="flex items-center gap-2 mb-4 print:mb-1">
              <div className="w-1.5 h-4 bg-primary rounded-full"></div>
              <h3 className={sectionTitleClass}>I. Ringkasan Eksekutif Tahunan</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 print:grid-cols-4 print:gap-2">
              <div className="bg-white border border-slate-100 p-5 rounded-2xl print:p-2 print:border-slate-200">
                <p className="text-[10px] font-bold text-emerald-500 uppercase mb-1 print:text-[7pt]">Total Pemasukan</p>
                <p className="text-xl font-bold text-gray-800 print:text-[11pt]">{formatRp(stats.totals.income)}</p>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">Rata-rata {formatRp(stats.avgIncome)}/bulan</p>
              </div>

              <div className="bg-white border border-slate-100 p-5 rounded-2xl print:p-2 print:border-slate-200">
                <p className="text-[10px] font-bold text-red-500 uppercase mb-1 print:text-[7pt]">Total Pengeluaran</p>
                <p className="text-xl font-bold text-gray-800 print:text-[11pt]">
                  {formatRp(stats.totals.cogs + stats.totals.wasteCost + stats.totals.expense)}
                </p>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">
                  HPP {formatRp(stats.totals.cogs)} · Ops {formatRp(stats.totals.expense)}
                </p>
              </div>

              <div className="bg-white border border-slate-100 p-5 rounded-2xl print:p-2 print:border-slate-200">
                <p className="text-[10px] font-bold text-blue-500 uppercase mb-1 print:text-[7pt]">Zakat (2.5%)</p>
                <p className="text-xl font-bold text-gray-800 print:text-[11pt]">{formatRp(stats.totals.zakat)}</p>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">Akumulasi 12 bulan</p>
              </div>

              <div className="bg-primary/5 border border-primary/20 p-5 rounded-2xl print:p-2 print:bg-transparent print:border-primary">
                <p className="text-[10px] font-bold text-[#FF65C5] uppercase mb-1 print:text-[7pt]">Laba Bersih</p>
                <p className="text-xl font-bold text-[#FF65C5] print:text-[11pt]">{formatRp(stats.totals.net)}</p>
                <p className="text-[10px] font-semibold text-slate-400 mt-1">Margin {formatPercent(stats.margin)}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 print:grid-cols-4 print:gap-2 print:mt-2">
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl print:p-2">
                <p className="text-[10px] font-bold text-slate-400 uppercase print:text-[7pt]">Volume Terjual</p>
                <p className="text-base font-bold text-gray-800 print:text-[10pt]">{stats.totals.sold.toLocaleString("id-ID")} pcs</p>
                <p className="text-[10px] font-semibold text-slate-400">±{Math.round(stats.avgSold)} pcs/bulan</p>
              </div>
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl print:p-2">
                <p className="text-[10px] font-bold text-slate-400 uppercase print:text-[7pt]">Rata-rata Laba Bersih</p>
                <p className="text-base font-bold text-gray-800 print:text-[10pt]">{formatRp(stats.avgNet)}</p>
                <p className="text-[10px] font-semibold text-slate-400">per bulan</p>
              </div>
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl print:p-2">
                <p className="text-[10px] font-bold text-slate-400 uppercase print:text-[7pt] flex items-center gap-1">
                  <Award size={11} className="text-amber-500" /> Bulan Terbaik
                </p>
                <p className="text-base font-bold text-gray-800 print:text-[10pt]">
                  {stats.bestMonth ? stats.bestMonth.label : "-"}
                </p>
                <p className="text-[10px] font-semibold text-slate-400">
                  {stats.bestMonth ? formatRp(stats.bestMonth.net) : "Belum ada data"}
                </p>
              </div>
              <div className="bg-red-50/60 border border-red-100 p-4 rounded-2xl print:p-2">
                <p className="text-[10px] font-bold text-red-500 uppercase print:text-[7pt]">Rasio Barang Basi</p>
                <p className="text-base font-bold text-gray-800 print:text-[10pt]">{formatPercent(stats.wasteRatioYear)}</p>
                <p className="text-[10px] font-semibold text-slate-400">
                  {stats.totals.waste.toLocaleString("id-ID")} pcs · {formatRp(stats.totals.wasteCost)}
                </p>
              </div>
            </div>
          </section>

          {/* Section II: Tren Kinerja Bulanan */}
          <section className="print:space-y-2">
            <div className="flex items-center gap-2 mb-4 print:mb-1">
              <div className="w-1.5 h-4 bg-primary rounded-full"></div>
              <h3 className={sectionTitleClass}>II. Tren Kinerja Bulanan ({selectedYear})</h3>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-slate-100 print:rounded-none">
              <table className="w-full text-left border-collapse text-sm print:text-[8pt] min-w-[900px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-500">
                    <th className={thClass}>Bulan</th>
                    <th className={`${thClass} text-center`}>Volume</th>
                    <th className={`${thClass} text-right`}>Pemasukan</th>
                    <th className={`${thClass} text-right`}>HPP</th>
                    <th className={`${thClass} text-right`}>Waste</th>
                    <th className={`${thClass} text-right`}>Operasional</th>
                    <th className={`${thClass} text-right`}>Zakat</th>
                    <th className={`${thClass} text-right`}>Laba Bersih</th>
                    <th className={`${thClass} text-right`}>Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.monthly.map((m) => {
                    const barPercent = stats.maxMonthlyIncome > 0 ? (m.income / stats.maxMonthlyIncome) * 100 : 0;
                    const isBest = stats.bestMonth ? stats.bestMonth.index === m.index && m.income > 0 : false;
                    return (
                      <tr key={m.label} className={`border-b border-slate-50 ${isBest ? "bg-primary/5" : ""}`}>
                        <td className="p-3 font-bold text-slate-700 whitespace-nowrap print:p-1.5">
                          {m.label} {isBest && <span className="text-[9px] text-primary font-black uppercase">terbaik</span>}
                        </td>
                        <td className="p-3 text-center font-bold text-slate-600 print:p-1.5">{m.sold.toLocaleString("id-ID")}</td>
                        <td className="p-3 text-right font-bold text-slate-700 print:p-1.5">
                          {formatRp(m.income)}
                          <div className="h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden print:hidden">
                            <div className="h-full bg-primary/60 rounded-full" style={{ width: `${barPercent}%` }} />
                          </div>
                        </td>
                        <td className="p-3 text-right text-slate-600 print:p-1.5">{formatRp(m.cogs)}</td>
                        <td className="p-3 text-right text-red-500 print:p-1.5">{formatRp(m.wasteCost)}</td>
                        <td className="p-3 text-right text-slate-600 print:p-1.5">{formatRp(m.expense)}</td>
                        <td className="p-3 text-right text-blue-500 print:p-1.5">{formatRp(m.zakat)}</td>
                        <td className={`p-3 text-right font-bold print:p-1.5 ${m.net < 0 ? "text-red-500" : "text-primary"}`}>
                          {formatRp(m.net)}
                        </td>
                        <td className="p-3 text-right text-slate-600 print:p-1.5">{formatPercent(m.margin)}</td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-800 text-white print:bg-slate-100 print:text-slate-900 border-t-2 border-slate-800">
                    <td className="p-3 font-bold uppercase tracking-tight print:p-1.5">TOTAL {selectedYear}</td>
                    <td className="p-3 text-center font-bold print:p-1.5">{stats.totals.sold.toLocaleString("id-ID")}</td>
                    <td className="p-3 text-right font-bold print:p-1.5">{formatRp(stats.totals.income)}</td>
                    <td className="p-3 text-right font-bold print:p-1.5">{formatRp(stats.totals.cogs)}</td>
                    <td className="p-3 text-right font-bold print:p-1.5">{formatRp(stats.totals.wasteCost)}</td>
                    <td className="p-3 text-right font-bold print:p-1.5">{formatRp(stats.totals.expense)}</td>
                    <td className="p-3 text-right font-bold print:p-1.5">{formatRp(stats.totals.zakat)}</td>
                    <td className="p-3 text-right font-bold print:p-1.5">{formatRp(stats.totals.net)}</td>
                    <td className="p-3 text-right font-bold print:p-1.5">{formatPercent(stats.margin)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-[10px] text-slate-400 italic mt-2">
              Pemasukan, HPP, waste, dan zakat dihitung dari akumulasi opname harian per bulan. Bar abu-pink menunjukkan proporsi pemasukan terhadap bulan tertinggi.
            </p>
          </section>

          {/* Section III: Performa Kanal Tahunan */}
          <section className="print:space-y-2">
            <div className="flex items-center gap-2 mb-4 print:mb-1">
              <div className="w-1.5 h-4 bg-primary rounded-full"></div>
              <h3 className={sectionTitleClass}>III. Performa Kanal Tahunan</h3>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-slate-100 print:rounded-none">
              <table className="w-full text-left border-collapse text-sm print:text-[8pt] min-w-[880px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-500">
                    <th className={thClass}>Nama Kanal</th>
                    <th className={`${thClass} text-center`}>Dimutasi</th>
                    <th className={`${thClass} text-center`}>Terjual</th>
                    <th className={`${thClass} text-center`}>Sisa Layak</th>
                    <th className={`${thClass} text-center`}>Sisa Basi</th>
                    <th className={`${thClass} text-right`}>Pendapatan Kotor</th>
                    <th className={`${thClass} text-left`}>Kontribusi</th>
                    <th className={`${thClass} text-right`}>Pendapatan Bersih</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.canalList.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400 text-xs italic">
                        Belum ada aktivitas kanal pada tahun ini.
                      </td>
                    </tr>
                  ) : (
                    stats.canalList.map((row) => {
                      const share = stats.totals.income > 0 ? (row.gross / stats.totals.income) * 100 : 0;
                      return (
                        <tr key={row.id} className="border-b border-slate-50">
                          <td className="p-3 font-bold text-slate-700 print:p-1.5">{row.name}</td>
                          <td className="p-3 text-center font-bold text-blue-600 print:p-1.5">{row.transferred.toLocaleString("id-ID")}</td>
                          <td className="p-3 text-center font-bold text-slate-700 print:p-1.5">{row.sold.toLocaleString("id-ID")}</td>
                          <td className="p-3 text-center font-bold text-amber-600 print:p-1.5">{row.reusable.toLocaleString("id-ID")}</td>
                          <td className="p-3 text-center font-bold text-red-500 print:p-1.5">{row.waste.toLocaleString("id-ID")}</td>
                          <td className="p-3 text-right font-bold text-slate-700 print:p-1.5">{formatRp(row.gross)}</td>
                          <td className="p-3 print:p-1.5 min-w-[120px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden print:hidden">
                                <div className="h-full bg-primary/70 rounded-full" style={{ width: `${share}%` }} />
                              </div>
                              <span className="text-[10px] font-bold text-slate-500 w-10 text-right">{formatPercent(share)}</span>
                            </div>
                          </td>
                          <td className={`p-3 text-right font-bold print:p-1.5 ${row.net < 0 ? "text-red-500" : "text-primary"}`}>
                            {formatRp(row.net)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                  {stats.canalList.length > 0 && (
                    <tr className="bg-slate-800 text-white print:bg-slate-100 print:text-slate-900 border-t-2 border-slate-800">
                      <td className="p-3 font-bold uppercase tracking-tight print:p-1.5">TOTAL KANAL</td>
                      <td className="p-3 text-center font-bold print:p-1.5">{stats.canalTotals.transferred.toLocaleString("id-ID")}</td>
                      <td className="p-3 text-center font-bold print:p-1.5">{stats.canalTotals.sold.toLocaleString("id-ID")}</td>
                      <td className="p-3 text-center font-bold print:p-1.5">{stats.canalTotals.reusable.toLocaleString("id-ID")}</td>
                      <td className="p-3 text-center font-bold print:p-1.5">{stats.canalTotals.waste.toLocaleString("id-ID")}</td>
                      <td className="p-3 text-right font-bold print:p-1.5">{formatRp(stats.canalTotals.gross)}</td>
                      <td className="p-3 font-bold print:p-1.5">100%</td>
                      <td className="p-3 text-right font-bold print:p-1.5">{formatRp(stats.canalTotals.net)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section IV & V: Produk Terlaris & Paling Basi */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 print:grid-cols-2 print:gap-4">
            <section className="print:space-y-1">
              <div className="flex items-center gap-2 mb-4 print:mb-1">
                <div className="w-1.5 h-4 bg-primary rounded-full"></div>
                <h3 className={sectionTitleClass}>IV. Top 5 Produk Terlaris</h3>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-100 print:rounded-none">
                <table className="w-full text-left border-collapse text-sm print:text-[8pt]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-slate-500">
                      <th className={thClass}>Produk</th>
                      <th className={`${thClass} text-center`}>Terjual</th>
                      <th className={`${thClass} text-right`}>Pemasukan</th>
                      <th className={`${thClass} text-right`}>Laba</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.topSold.length === 0 ? (
                      <tr><td colSpan={4} className="p-6 text-center text-slate-400 text-xs italic">Belum ada penjualan.</td></tr>
                    ) : (
                      stats.topSold.map((row) => (
                        <tr key={row.id} className="border-b border-slate-50">
                          <td className="p-3 font-bold text-slate-700 print:p-1.5">{row.name}</td>
                          <td className="p-3 text-center font-bold text-slate-700 print:p-1.5">{row.sold.toLocaleString("id-ID")} pcs</td>
                          <td className="p-3 text-right text-slate-600 print:p-1.5">{formatRp(row.gross)}</td>
                          <td className={`p-3 text-right font-bold print:p-1.5 ${row.net < 0 ? "text-red-500" : "text-primary"}`}>
                            {formatRp(row.net)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="print:space-y-1">
              <div className="flex items-center gap-2 mb-4 print:mb-1">
                <div className="w-1.5 h-4 bg-primary rounded-full"></div>
                <h3 className={sectionTitleClass}>V. Top 5 Produk Paling Basi</h3>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-100 print:rounded-none">
                <table className="w-full text-left border-collapse text-sm print:text-[8pt]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-slate-500">
                      <th className={thClass}>Produk</th>
                      <th className={`${thClass} text-center`}>Basi</th>
                      <th className={`${thClass} text-center`}>Sisa Layak</th>
                      <th className={`${thClass} text-right`}>Nilai Kerugian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.topWaste.length === 0 ? (
                      <tr><td colSpan={4} className="p-6 text-center text-slate-400 text-xs italic">Belum ada data waste.</td></tr>
                    ) : (
                      stats.topWaste.map((row) => (
                        <tr key={row.id} className="border-b border-slate-50">
                          <td className="p-3 font-bold text-slate-700 print:p-1.5">{row.name}</td>
                          <td className="p-3 text-center font-bold text-red-500 print:p-1.5">{row.waste.toLocaleString("id-ID")} pcs</td>
                          <td className="p-3 text-center font-bold text-amber-600 print:p-1.5">{row.reusable.toLocaleString("id-ID")} pcs</td>
                          <td className="p-3 text-right font-bold text-slate-700 print:p-1.5">{formatRp(row.wasteCost)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Section VI: Struktur Biaya Operasional */}
          <section className="print:space-y-2">
            <div className="flex items-center gap-2 mb-4 print:mb-1">
              <div className="w-1.5 h-4 bg-primary rounded-full"></div>
              <h3 className={sectionTitleClass}>VI. Struktur Biaya Operasional ({selectedYear})</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 print:grid-cols-2 print:gap-4">
              <div className="overflow-x-auto rounded-xl border border-slate-100 print:rounded-none">
                <table className="w-full text-left border-collapse text-sm print:text-[8pt]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-slate-500">
                      <th className={thClass}>Kategori Biaya</th>
                      <th className={`${thClass} text-right`}>Jumlah</th>
                      <th className={`${thClass} text-right`}>Proporsi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.expenseList.length === 0 ? (
                      <tr><td colSpan={3} className="p-6 text-center text-slate-400 text-xs italic">Belum ada biaya operasional tercatat.</td></tr>
                    ) : (
                      stats.expenseList.map(([category, amount]) => (
                        <tr key={category} className="border-b border-slate-50">
                          <td className="p-3 font-bold text-slate-700 print:p-1.5">{category}</td>
                          <td className="p-3 text-right text-slate-600 print:p-1.5">{formatRp(amount)}</td>
                          <td className="p-3 text-right text-slate-500 print:p-1.5">
                            {formatPercent(stats.totals.expense > 0 ? (amount / stats.totals.expense) * 100 : 0)}
                          </td>
                        </tr>
                      ))
                    )}
                    <tr className="bg-slate-800 text-white print:bg-slate-100 print:text-slate-900 border-t-2 border-slate-800">
                      <td className="p-3 font-bold uppercase tracking-tight print:p-1.5">TOTAL OPERASIONAL</td>
                      <td className="p-3 text-right font-bold print:p-1.5">{formatRp(stats.totals.expense)}</td>
                      <td className="p-3 text-right font-bold print:p-1.5">100%</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="space-y-2 text-[11pt] font-quicksand font-normal text-slate-700">
                <div className="flex justify-between py-1.5 border-b border-slate-50">
                  <span>Modal / HPP Barang Terjual</span>
                  <span>{formatRp(stats.totals.cogs)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-50 text-red-500">
                  <span>Kerugian Barang Basi ({stats.totals.waste.toLocaleString("id-ID")} unit)</span>
                  <span>{formatRp(stats.totals.wasteCost)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-50">
                  <span>Sisa Stok Layak (tidak dibebankan)</span>
                  <span>{stats.totals.reusable.toLocaleString("id-ID")} unit</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-50 text-blue-600">
                  <span>Zakat 2.5% (akumulasi 12 bulan)</span>
                  <span>{formatRp(stats.totals.zakat)}</span>
                </div>
                <div className="flex justify-between py-2 mt-2 border-t-2 border-slate-800 font-bold text-slate-800">
                  <span>TOTAL PENGELUARAN + ZAKAT</span>
                  <span>{formatRp(stats.totals.cogs + stats.totals.wasteCost + stats.totals.expense + stats.totals.zakat)}</span>
                </div>
                <p className="text-[10px] text-slate-400 italic pt-1">
                  Pendapatan bersih tahunan = pemasukan − HPP − waste − operasional − zakat = {formatRp(stats.totals.net)}.
                </p>
              </div>
            </div>
          </section>

          {/* Section VII: Insight */}
          <section className="bg-slate-50/50 p-6 rounded-3xl border border-slate-100 print:p-3 print:rounded-lg print:bg-transparent print:border-slate-200">
            <h3 className={`${sectionTitleClass} mb-3 print:mb-1`}>VII. Insight &amp; Rekomendasi</h3>
            <p className="text-xs text-slate-600 leading-relaxed print:text-[9pt]">{insight}</p>
          </section>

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

