"use client";

import React from "react";
import { AlertTriangle, Calendar } from "lucide-react";
import { format } from "date-fns";

export function getTodayDateStr() {
  return format(new Date(), "yyyy-MM-dd");
}

interface BackdateFieldsProps {
  transactionDate: string;
  onTransactionDateChange: (val: string) => void;
  backdateReason: string;
  onBackdateReasonChange: (val: string) => void;
  label?: string;
  compact?: boolean;
}

export default function BackdateFields({
  transactionDate,
  onTransactionDateChange,
  backdateReason,
  onBackdateReasonChange,
  label = "Tanggal Transaksi",
  compact = false,
}: BackdateFieldsProps) {
  const today = getTodayDateStr();
  const isBackdated = Boolean(transactionDate) && transactionDate < today;

  return (
    <div className="space-y-3">
      <div>
        <label className={`block font-semibold text-gray-700 mb-1.5 flex items-center gap-1.5 ${compact ? "text-[11px] uppercase tracking-widest text-slate-400 font-medium ml-1" : "text-sm"}`}>
          <Calendar size={compact ? 13 : 15} className="text-primary" />
          {label}
        </label>
        <input
          type="date"
          max={today}
          value={transactionDate}
          onChange={(e) => {
            const val = e.target.value;
            if (val && val > today) {
              onTransactionDateChange(today);
            } else {
              onTransactionDateChange(val);
            }
          }}
          required
          className={
            compact
              ? "w-full px-5 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-primary/5 focus:border-primary outline-none transition-all font-medium text-slate-700 text-sm"
              : "w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium text-gray-700"
          }
        />
      </div>

      {isBackdated && (
        <div className="space-y-2.5 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs leading-relaxed">
            <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />
            <p className="font-medium">
              Anda sedang melakukan input backdate. Pastikan transaksi ini valid dan belum tercatat di periode sebelumnya.
            </p>
          </div>
          <div>
            <label className={`block font-bold mb-1.5 ${compact ? "text-[11px] uppercase tracking-widest text-amber-700 ml-1" : "text-xs text-amber-700"}`}>
              Alasan Backdate <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={backdateReason}
              onChange={(e) => onBackdateReasonChange(e.target.value)}
              placeholder="Contoh: Nota pembelian baru disetor admin / input susulan setelah hitung fisik..."
              className="w-full px-4 py-2.5 bg-amber-50/40 border border-amber-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-amber-300 focus:border-amber-400 outline-none text-sm text-gray-700"
            />
          </div>
        </div>
      )}
    </div>
  );
}
