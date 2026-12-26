"use client";

import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { CalendarDays, CalendarRange, FileText, Info, Printer } from "lucide-react";
import DailyReport from "./DailyReport";
import MonthlyReport from "./MonthlyReport";
import YearlyReport from "./YearlyReport";

type ReportType = "harian" | "bulanan" | "tahunan";

const reportTabs: { id: ReportType; label: string; hint: string; icon: React.ReactNode }[] = [
  {
    id: "harian",
    label: "Harian",
    hint: "Rekap pemasukan, pengeluaran, dan pendapatan bersih harian. Pilih kanal untuk melihat rincian per produk: jumlah dimutasi, terjual, sisa layak, sisa basi, pendapatan kotor, dan pendapatan bersih.",
    icon: <CalendarDays size={16} />
  },
  {
    id: "bulanan",
    label: "Bulanan",
    hint: "Laporan laba rugi bulanan komprehensif: pendapatan per kanal, struktur biaya, hero products, dan catatan insight periode.",
    icon: <FileText size={16} />
  },
  {
    id: "tahunan",
    label: "Tahunan",
    hint: "Evaluasi strategis setahun: tren kinerja 12 bulan, performa kanal tahunan, produk terlaris & paling basi, struktur biaya operasional, dan rekomendasi otomatis.",
    icon: <CalendarRange size={16} />
  }
];

export default function ReportsPage() {
  const { currentUser } = useAuth();
  const [reportType, setReportType] = useState<ReportType>("bulanan");

  if (currentUser?.role !== "owner" && currentUser?.role !== "admin") {
    return <div className="p-6 text-center text-gray-500 font-quicksand">Akses khusus Owner dan Admin.</div>;
  }

  const activeTab = reportTabs.find((tab) => tab.id === reportType) || reportTabs[1];

  return (
    <div className="space-y-6 pb-20 mt-2 font-quicksand">

      {/* --- Jenis Laporan & Aksi Cetak --- */}
      <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex flex-wrap gap-1.5 bg-slate-50 p-1.5 rounded-2xl border border-slate-100">
          {reportTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportType(tab.id)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all ${
                reportType === tab.id
                  ? "bg-primary text-white shadow-md shadow-primary/25"
                  : "text-slate-500 hover:bg-white hover:text-primary"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="flex items-center gap-2 bg-primary text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all"
        >
          <Printer size={18} />
          Cetak Laporan
        </button>
      </div>

      <div className="bg-primary/5 border border-primary/10 rounded-2xl px-5 py-3 flex items-start gap-3 print:hidden">
        <Info size={16} className="text-primary mt-0.5 shrink-0" />
        <p className="text-xs font-medium text-slate-600 leading-relaxed">{activeTab.hint}</p>
      </div>

      {reportType === "harian" && <DailyReport />}
      {reportType === "bulanan" && <MonthlyReport />}
      {reportType === "tahunan" && <YearlyReport />}

      <style jsx global>{`
        @media print {
          @page {
            size: A4;
            margin: 10mm;
          }
          body {
            background: white !important;
            font-size: 10pt !important;
            color: #1e293b !important;
          }
          /* Hide navigation and UI elements */
          aside, header, .print\\:hidden {
            display: none !important;
          }
          /* Remove UI effects from containers but keep them visible */
          .shadow-xl, .rounded-3xl, .report-container {
            box-shadow: none !important;
            border-radius: 0 !important;
            border: none !important;
          }
          main {
            padding: 0 !important;
            margin: 0 !important;
            display: block !important;
          }
          .report-container {
            padding: 0 !important;
            width: 100% !important;
            display: block !important;
          }
          .animate-float {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}
