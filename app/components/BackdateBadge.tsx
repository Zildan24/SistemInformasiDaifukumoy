"use client";

import React from "react";
import { Clock, Archive } from "lucide-react";

interface BackdateBadgeProps {
  isBackdated?: boolean;
  backdateReason?: string | null;
  createdAt?: string | null;
  affectsCurrentStock?: boolean;
}

export default function BackdateBadge({
  isBackdated,
  backdateReason,
  createdAt,
  affectsCurrentStock,
}: BackdateBadgeProps) {
  const formattedCreatedAt = createdAt
    ? new Date(createdAt).toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const tooltipText = [
    backdateReason ? `Alasan: ${backdateReason}` : null,
    formattedCreatedAt ? `Diinput: ${formattedCreatedAt}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  if (!isBackdated && affectsCurrentStock !== false) return null;

  return (
    <div className="flex flex-wrap items-center gap-1 mt-1">
      {isBackdated && (
        <span
          title={tooltipText || "Data diinput dengan tanggal lampau"}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide bg-amber-50 text-amber-700 border border-amber-200 cursor-help"
        >
          <Clock size={10} /> Backdate
        </span>
      )}
      {affectsCurrentStock === false && (
        <span
          title="Tanggal transaksi ≤ Stock Opname terakhir. Disimpan sebagai arsip historis dan tidak mengubah Stock Global."
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide bg-slate-100 text-slate-600 border border-slate-200 cursor-help"
        >
          <Archive size={10} /> Arsip / Tidak ubah stok
        </span>
      )}
    </div>
  );
}
