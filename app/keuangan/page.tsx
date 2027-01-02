"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useData, Transaction } from "../context/DataContext";
import { PlusCircle, MinusCircle, Wallet, History, Download, Filter, ChevronLeft, ChevronRight, Lock, Pencil, Trash2, X } from "lucide-react";
import { startOfMonth, isSameDay, eachDayOfInterval, startOfDay, endOfDay, format as formatDate } from "date-fns";
import Slider from 'rc-slider';
import 'rc-slider/assets/index.css';
import { showSuccess, showError, confirmAction } from "../utils/alert";
import BackdateFields, { getTodayDateStr } from "../components/BackdateFields";
import BackdateBadge from "../components/BackdateBadge";

const DEFAULT_EXPENSE_CATEGORIES = [
  "Operasional",
  "Gaji / Honor",
  "Bahan Baku",
  "Sewa Tempat",
  "Pengeluaran Pribadi",
];
const CUSTOM_CATEGORIES_STORAGE_KEY = "daifukumoy_custom_expense_categories";
const CUSTOM_CATEGORY_OPTION = "__custom__";
const UMUM_PUSAT_VALUE = "__umum__";
const UMUM_PUSAT_LABEL = "Umum / Pusat";

const getDisplayLocation = (location?: string) => {
  const trimmed = (location || "").trim();
  return trimmed ? trimmed : UMUM_PUSAT_LABEL;
};

export default function KeuanganPage() {
  const { transactions, addTransaction, updateTransaction, deleteTransaction, channels, locations } = useData();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState("");
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [selectedChannelLoc, setSelectedChannelLoc] = useState("");
  const [description, setDescription] = useState("");
  const [transactionDate, setTransactionDate] = useState(getTodayDateStr);
  const [backdateReason, setBackdateReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [type] = useState<"expense">("expense");

  // Edit Pengeluaran Modal States
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editChannelLoc, setEditChannelLoc] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [isUpdatingTx, setIsUpdatingTx] = useState(false);
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);

  const todayStr = getTodayDateStr();
  const isBackdatedInput = Boolean(transactionDate) && transactionDate < todayStr;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_CATEGORIES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setCustomCategories(parsed.filter((c): c is string => typeof c === "string" && c.trim().length > 0));
        }
      }
    } catch {
      // Ignore invalid localStorage payload
    }
  }, []);

  const expenseCategories = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    const addUnique = (raw?: string) => {
      const trimmed = (raw || "").trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    };

    DEFAULT_EXPENSE_CATEGORIES.forEach(addUnique);
    transactions.forEach(t => {
      if (t.type === "expense") addUnique(t.category);
    });
    customCategories.forEach(addUnique);

    return result;
  }, [transactions, customCategories]);

  // --- Filtering States ---
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [channelFilter, setChannelFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [timeFilter, setTimeFilter] = useState<"today" | "7days" | "month" | "all" | "custom">("all");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const filterCategories = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    const addUnique = (raw?: string) => {
      const trimmed = (raw || "").trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    };

    expenseCategories.forEach(addUnique);
    if (typeFilter === "all") {
      transactions.forEach(t => addUnique(t.category));
    }
    return result;
  }, [expenseCategories, transactions, typeFilter]);

  const channelSelectGroups = useMemo(() => {
    const activeChannels = channels.filter(c => c.status !== "inactive");
    return activeChannels.map(ch => {
      const subLocs = ch.hasSubLocation
        ? locations.filter(l => l.channelId === ch.id && l.status !== "inactive")
        : [];
      return { channel: ch, subLocs };
    });
  }, [channels, locations]);

  // Date Range Slider Setup (dinamis: 2026 sampai tahun berjalan)
  const allDates = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const startYear = Math.min(2026, currentYear);
    const endYear = Math.max(2026, currentYear);
    const start = new Date(startYear, 0, 1);
    const end = new Date(endYear, 11, 31);
    return eachDayOfInterval({ start, end });
  }, []);

  const initialTodayIdx = useMemo(() => {
    const idx = allDates.findIndex(d => isSameDay(d, new Date()));
    return idx === -1 ? 0 : idx;
  }, [allDates]);

  const [sliderRange, setSliderRange] = useState<[number, number]>([0, allDates.length - 1]);

  // Handle Quick Filter Sync with Slider
  const handleTimeFilter = (type: "today" | "7days" | "month" | "all") => {
    setTimeFilter(type);
    setCurrentPage(1);
    const today = startOfDay(new Date());
    let startIdx = 0;

    if (type === "today") {
      startIdx = initialTodayIdx;
    } else if (type === "7days") {
      startIdx = Math.max(0, initialTodayIdx - 6);
    } else if (type === "month") {
      const startOfM = startOfMonth(today);
      startIdx = allDates.findIndex(d => isSameDay(d, startOfM));
    } else {
      startIdx = 0;
    }

    if (startIdx === -1) startIdx = 0;
    setSliderRange([startIdx, type === "all" ? allDates.length - 1 : initialTodayIdx]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalCategory = (isCustomCategory ? customCategoryInput : category).trim();
    if (!amount || !finalCategory) return;

    let locationId: string | undefined = undefined;
    let locationName = UMUM_PUSAT_LABEL;

    if (selectedChannelLoc.startsWith("loc:")) {
      const locId = selectedChannelLoc.slice(4);
      const loc = locations.find(l => l.id === locId);
      if (loc) {
        locationId = loc.id;
        locationName = loc.name;
      }
    } else if (selectedChannelLoc.startsWith("ch:")) {
      const chId = selectedChannelLoc.slice(3);
      const ch = channels.find(c => c.id === chId);
      if (ch) {
        const matchedLoc = locations.find(
          l => l.name.toLowerCase() === ch.name.toLowerCase()
        );
        if (matchedLoc) {
          locationId = matchedLoc.id;
          locationName = matchedLoc.name;
        } else {
          locationName = ch.name;
        }
      }
    }

    setIsSubmitting(true);
    try {
      await addTransaction({
        type,
        amount: parseInt(amount, 10),
        category: finalCategory,
        description,
        locationId,
        location: locationName,
        date: transactionDate,
        isBackdated: isBackdatedInput,
        backdateReason: isBackdatedInput ? backdateReason.trim() : undefined,
      });

      const exists = expenseCategories.some(c => c.toLowerCase() === finalCategory.toLowerCase());
      if (!exists) {
        const updated = [...customCategories, finalCategory];
        setCustomCategories(updated);
        try {
          localStorage.setItem(CUSTOM_CATEGORIES_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
      }

      setAmount("");
      setCategory("");
      setCustomCategoryInput("");
      setIsCustomCategory(false);
      setSelectedChannelLoc("");
      setDescription("");
      setTransactionDate(getTodayDateStr());
      setBackdateReason("");
      setCurrentPage(1);
      showSuccess("Pengeluaran Disimpan!", `${finalCategory} sebesar ${formatCurrency(parseInt(amount, 10))} berhasil dicatat.`);
    } catch (err: any) {
      showError("Gagal Menyimpan Pengeluaran", err?.message || "Terjadi kesalahan saat menyimpan ke database.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(val);
  };

  const resolveLocationFromSelect = (selectVal: string): { locationId?: string; locationName: string } => {
    let locationId: string | undefined = undefined;
    let locationName = UMUM_PUSAT_LABEL;

    if (selectVal.startsWith("loc:")) {
      const loc = locations.find(l => l.id === selectVal.slice(4));
      if (loc) {
        locationId = loc.id;
        locationName = loc.name;
      }
    } else if (selectVal.startsWith("ch:")) {
      const ch = channels.find(c => c.id === selectVal.slice(3));
      if (ch) {
        const matchedLoc = locations.find(l => l.name.toLowerCase() === ch.name.toLowerCase());
        if (matchedLoc) {
          locationId = matchedLoc.id;
          locationName = matchedLoc.name;
        } else {
          locationName = ch.name;
        }
      }
    }
    return { locationId, locationName };
  };

  const openEditTxModal = (t: Transaction) => {
    setEditingTx(t);
    setEditAmount(String(t.amount));
    setEditCategory(t.category || "");
    setEditDescription(t.description || "");
    if (t.locationId) {
      setEditChannelLoc(`loc:${t.locationId}`);
    } else if (t.location && t.location !== UMUM_PUSAT_LABEL) {
      const matchedLoc = locations.find(l => l.name.toLowerCase() === t.location!.toLowerCase());
      const matchedCh = channels.find(c => c.name.toLowerCase() === t.location!.toLowerCase());
      if (matchedLoc) setEditChannelLoc(`loc:${matchedLoc.id}`);
      else if (matchedCh) setEditChannelLoc(`ch:${matchedCh.id}`);
      else setEditChannelLoc("");
    } else {
      setEditChannelLoc("");
    }
  };

  const handleSaveEditTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx || !editAmount || !editCategory.trim()) return;
    setIsUpdatingTx(true);
    try {
      const { locationId, locationName } = resolveLocationFromSelect(editChannelLoc);
      await updateTransaction(editingTx.id, {
        amount: parseInt(editAmount, 10),
        category: editCategory.trim(),
        description: editDescription,
        locationId,
        location: locationName,
      });
      showSuccess("Pengeluaran Diperbarui!", `Perubahan pada ${editCategory.trim()} telah disimpan.`);
      setEditingTx(null);
    } catch (err: any) {
      showError("Gagal Memperbarui", err?.message || "Terjadi kesalahan saat menyimpan perubahan.");
    } finally {
      setIsUpdatingTx(false);
    }
  };

  const handleDeleteTx = async (t: Transaction) => {
    const confirmed = await confirmAction(
      "Hapus Pengeluaran?",
      `Hapus pengeluaran "${t.category}" sebesar ${formatCurrency(t.amount)} (${formatDate(new Date(t.date), "dd MMM yyyy")})? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmed) return;

    setDeletingTxId(t.id);
    try {
      await deleteTransaction(t.id);
      showSuccess("Terhapus!", "Transaksi pengeluaran berhasil dihapus.");
    } catch (err: any) {
      showError("Gagal Menghapus", err?.message || "Terjadi kesalahan saat menghapus pengeluaran.");
    } finally {
      setDeletingTxId(null);
    }
  };

  const channelFilterLabel = useMemo(() => {
    if (channelFilter === "all") return "Semua Kanal";
    if (channelFilter === UMUM_PUSAT_VALUE) return UMUM_PUSAT_LABEL;
    if (channelFilter.startsWith("loc:")) {
      const loc = locations.find(l => l.id === channelFilter.slice(4));
      return loc ? loc.name : "Lokasi";
    }
    if (channelFilter.startsWith("ch:")) {
      const ch = channels.find(c => c.id === channelFilter.slice(3));
      return ch ? ch.name : "Kanal";
    }
    return channelFilter;
  }, [channelFilter, channels, locations]);

  const categoryFilterLabel = useMemo(() => {
    if (typeFilter === "income" || categoryFilter === "all") return "Semua Kategori";
    return categoryFilter;
  }, [categoryFilter, typeFilter]);

  // --- Filter Logic ---
  const filteredTransactions = useMemo(() => {
    const startDate = allDates[sliderRange[0]];
    const endDate = endOfDay(allDates[sliderRange[1]]);

    return transactions.filter(t => {
      const d = new Date(t.date);
      const dateMatch = timeFilter === "all" ? true : (d >= startDate && d <= endDate);
      const typeMatch = typeFilter === "all" || t.type === typeFilter;

      let channelMatch = true;
      if (channelFilter === UMUM_PUSAT_VALUE) {
        const displayLoc = getDisplayLocation(t.location).toLowerCase();
        channelMatch = !t.location || displayLoc === UMUM_PUSAT_LABEL.toLowerCase() || displayLoc === "umum/pusat";
      } else if (channelFilter.startsWith("loc:")) {
        const locId = channelFilter.slice(4);
        const loc = locations.find(l => l.id === locId);
        channelMatch =
          t.locationId === locId ||
          (!!loc && (t.location || "").toLowerCase() === loc.name.toLowerCase());
      } else if (channelFilter.startsWith("ch:")) {
        const chId = channelFilter.slice(3);
        const ch = channels.find(c => c.id === chId);
        if (ch) {
          const subLocs = locations.filter(l => l.channelId === ch.id);
          const locText = (t.location || "").toLowerCase();
          channelMatch =
            locText === ch.name.toLowerCase() ||
            locText.includes(ch.name.toLowerCase()) ||
            subLocs.some(sl => t.locationId === sl.id || locText === sl.name.toLowerCase());
        }
      } else if (channelFilter !== "all") {
        channelMatch = (t.location || "").toLowerCase().includes(channelFilter.toLowerCase());
      }

      const categoryMatch =
        typeFilter === "income" ||
        categoryFilter === "all" ||
        (t.category || "").trim().toLowerCase() === categoryFilter.trim().toLowerCase();

      return dateMatch && typeMatch && channelMatch && categoryMatch;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, typeFilter, channelFilter, categoryFilter, timeFilter, sliderRange, allDates, channels, locations]);

  // Summary based on filtered data
  const totalIncome = filteredTransactions.filter(t => t.type === "income").reduce((acc, curr) => acc + curr.amount, 0);
  const totalExpense = filteredTransactions.filter(t => t.type === "expense").reduce((acc, curr) => acc + curr.amount, 0);
  const activeBalance = totalIncome - totalExpense;

  // Pagination Logic
  const totalPages = Math.ceil(filteredTransactions.length / itemsPerPage);
  const paginatedData = filteredTransactions.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleExportCSV = () => {
    const header = ["Tanggal", "Jenis", "Kategori", "Kanal / Lokasi", "Keterangan", "Nominal"];
    const rows = filteredTransactions.map(t => [
      formatDate(new Date(t.date), "yyyy-MM-dd"),
      t.type === "income" ? "Pemasukan" : "Pengeluaran",
      t.category || "",
      getDisplayLocation(t.location),
      (t.description || "").replace(/\r?\n/g, " "),
      t.type === "income" ? t.amount : -t.amount
    ]);
    const escapeCell = (cell: string | number) => `"${String(cell).replace(/"/g, '""')}"`;
    const csv = [header, ...rows].map(row => row.map(escapeCell).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `riwayat-transaksi-${formatDate(new Date(), "yyyy-MM-dd")}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12 leading-relaxed font-quicksand">
      
      {/* 1. Unified Advanced Filter Header (2 Rows) */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-5">
        {/* Baris 1: Filter Waktu */}
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center gap-6">
          <div className="flex items-center gap-2 text-slate-700 font-bold uppercase text-[11px] tracking-widest shrink-0">
            <Filter size={18} className="text-[#FF65C5]"/> Filter Lanjutan
          </div>

          {/* Date Slider */}
          <div className="flex-1 w-full px-2">
            <div className="relative h-12 flex flex-col justify-center">
              <div className="flex justify-between text-[11px] font-medium text-primary mb-1">
                <span className="bg-primary/5 px-2 py-0.5 rounded border border-primary/10 tracking-tight">{formatDate(allDates[sliderRange[0]], "dd MMM yyyy")}</span>
                <span className="bg-primary/5 px-2 py-0.5 rounded border border-primary/10 tracking-tight">{formatDate(allDates[sliderRange[1]], "dd MMM yyyy")}</span>
              </div>
              <Slider
                range min={0} max={allDates.length - 1} value={sliderRange}
                onChange={(val) => { setSliderRange(val as [number, number]); setTimeFilter("custom"); setCurrentPage(1); }}
                styles={{
                  track: { backgroundColor: '#FF65C5', height: 4 },
                  rail: { backgroundColor: '#f1f5f9', height: 4 },
                  handle: { width: 16, height: 16, marginTop: -6, backgroundColor: '#fff', border: '2px solid #FF65C5', opacity: 1, boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }
                }}
              />
            </div>
          </div>

          {/* Quick Time Filter */}
          <div className="flex bg-slate-50 p-1 rounded-2xl border border-slate-100 shrink-0 self-start xl:self-center">
            <button onClick={() => handleTimeFilter("today")} className={`px-4 py-2 rounded-xl text-[10px] font-medium uppercase transition-all ${timeFilter === "today" ? "bg-white text-primary shadow-sm" : "text-slate-600"}`}>Hari Ini</button>
            <button onClick={() => handleTimeFilter("7days")} className={`px-4 py-2 rounded-xl text-[10px] font-medium uppercase transition-all ${timeFilter === "7days" ? "bg-white text-primary shadow-sm" : "text-slate-600"}`}>7 Hari</button>
            <button onClick={() => handleTimeFilter("month")} className={`px-4 py-2 rounded-xl text-[10px] font-medium uppercase transition-all ${timeFilter === "month" ? "bg-white text-primary shadow-sm" : "text-slate-600"}`}>Bulan Ini</button>
            <button onClick={() => handleTimeFilter("all")} className={`px-4 py-2 rounded-xl text-[10px] font-medium uppercase transition-all ${timeFilter === "all" ? "bg-white text-primary shadow-sm" : "text-slate-600"}`}>Semua</button>
          </div>
        </div>

        {/* Divider */}
        <div className="border-t border-slate-100" />

        {/* Baris 2: Filter Jenis, Kanal, & Kategori */}
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          {/* Type Filter Segmented Control */}
          <div className="flex bg-slate-50 p-1 rounded-2xl border border-slate-100 w-fit shrink-0">
            <button onClick={() => { setTypeFilter("all"); setCurrentPage(1); }} className={`px-4 py-2 rounded-xl text-[10px] font-medium uppercase transition-all ${typeFilter === "all" ? "bg-white text-primary shadow-sm" : "text-slate-600"}`}>Semua</button>
            <button onClick={() => { setTypeFilter("income"); setCategoryFilter("all"); setCurrentPage(1); }} className={`px-4 py-2 rounded-xl text-[10px] font-medium uppercase transition-all ${typeFilter === "income" ? "bg-white text-emerald-500 shadow-sm" : "text-slate-600"}`}>Pemasukan</button>
            <button onClick={() => { setTypeFilter("expense"); setCurrentPage(1); }} className={`px-4 py-2 rounded-xl text-[10px] font-medium uppercase transition-all ${typeFilter === "expense" ? "bg-white text-red-500 shadow-sm" : "text-slate-600"}`}>Pengeluaran</button>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            {/* Dropdown Kanal */}
            <select
              value={channelFilter}
              onChange={(e) => { setChannelFilter(e.target.value); setCurrentPage(1); }}
              className="flex-1 sm:max-w-[240px] text-xs font-bold text-slate-700 bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-2xl outline-none focus:bg-white focus:ring-4 focus:ring-primary/5 focus:border-primary transition-all"
            >
              <option value="all">Semua Kanal</option>
              <option value={UMUM_PUSAT_VALUE}>{UMUM_PUSAT_LABEL}</option>
              {channelSelectGroups.map(({ channel, subLocs }) =>
                subLocs.length > 0 ? (
                  <optgroup key={channel.id} label={channel.name}>
                    <option value={`ch:${channel.id}`}>Semua {channel.name}</option>
                    {subLocs.map(loc => (
                      <option key={loc.id} value={`loc:${loc.id}`}>{loc.name}</option>
                    ))}
                  </optgroup>
                ) : (
                  <option key={channel.id} value={`ch:${channel.id}`}>{channel.name}</option>
                )
              )}
            </select>

            {/* Dropdown Kategori */}
            <select
              value={typeFilter === "income" ? "all" : categoryFilter}
              onChange={(e) => { setCategoryFilter(e.target.value); setCurrentPage(1); }}
              disabled={typeFilter === "income"}
              className={`flex-1 sm:max-w-[240px] text-xs font-bold border border-slate-100 px-4 py-2.5 rounded-2xl outline-none transition-all ${
                typeFilter === "income"
                  ? "bg-slate-50 text-slate-400 opacity-60 cursor-not-allowed"
                  : "bg-slate-50 text-slate-700 focus:bg-white focus:ring-4 focus:ring-primary/5 focus:border-primary"
              }`}
            >
              <option value="all">Semua Kategori</option>
              {filterCategories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2. Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Total Pemasukan Card */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="p-4 rounded-2xl bg-emerald-50 text-emerald-500 shrink-0">
            <PlusCircle size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Total Pemasukan</p>
            <p className="text-xl font-bold text-slate-800 mt-0.5 truncate">
              {typeFilter === "expense" ? "-" : formatCurrency(totalIncome)}
            </p>
          </div>
        </div>

        {/* Total Pengeluaran Card */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="p-4 rounded-2xl bg-red-50 text-red-500 shrink-0">
            <MinusCircle size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Total Pengeluaran</p>
            <p className="text-xl font-bold text-slate-800 mt-0.5 truncate">
              {typeFilter === "income" ? "-" : formatCurrency(totalExpense)}
            </p>
            <p className="text-[11px] text-slate-400 font-medium mt-1 truncate">
              Filter: {channelFilterLabel} • {categoryFilterLabel}
            </p>
          </div>
        </div>

        {/* Selisih / Laba Bersih Card */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="p-4 rounded-2xl bg-primary/10 text-primary shrink-0">
            <Wallet size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Selisih / Laba Bersih</p>
            <p className={`text-xl font-bold mt-0.5 truncate ${activeBalance >= 0 ? "text-emerald-600" : "text-red-500"}`}>
              {formatCurrency(activeBalance)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 3. Input Form */}
        <div className="lg:col-span-1 bg-white p-8 rounded-3xl shadow-sm border border-slate-100 h-fit leading-relaxed">
          <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
            Input Pengeluaran Operasional
          </h3>

          <form onSubmit={handleSubmit} className="space-y-5">
            <BackdateFields
              compact
              label="Tanggal Transaksi"
              transactionDate={transactionDate}
              onTransactionDateChange={setTransactionDate}
              backdateReason={backdateReason}
              onBackdateReasonChange={setBackdateReason}
            />
            <div>
              <label className="block text-[11px] font-medium text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Nominal (Rp)</label>
              <input 
                type="number" className="w-full px-5 py-3.5 bg-slate-50 border border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-primary/5 focus:border-primary outline-none transition-all font-medium text-slate-700"
                placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 ml-1">
                <label className="block text-[11px] font-medium text-slate-400 uppercase tracking-widest">Kategori</label>
                {isCustomCategory && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomCategory(false);
                      setCustomCategoryInput("");
                    }}
                    className="text-[11px] font-semibold text-primary hover:underline"
                  >
                    Pilih dari daftar
                  </button>
                )}
              </div>
              <select 
                className="w-full px-5 py-3.5 bg-slate-50 border border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-primary/5 focus:border-primary outline-none transition-all font-medium text-slate-600"
                value={isCustomCategory ? CUSTOM_CATEGORY_OPTION : category}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === CUSTOM_CATEGORY_OPTION) {
                    setIsCustomCategory(true);
                    setCategory("");
                  } else {
                    setIsCustomCategory(false);
                    setCustomCategoryInput("");
                    setCategory(val);
                  }
                }}
                required={!isCustomCategory}
              >
                <option value="">-- Pilih Kategori --</option>
                {expenseCategories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
                <option value={CUSTOM_CATEGORY_OPTION}>+ Input Kategori Manual...</option>
              </select>
              {isCustomCategory && (
                <input
                  type="text"
                  className="w-full mt-2.5 px-5 py-3.5 bg-slate-50 border border-primary/30 rounded-2xl focus:bg-white focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-medium text-slate-700"
                  placeholder="Ketik nama kategori baru (cth: Listrik, Kemasan)"
                  value={customCategoryInput}
                  onChange={(e) => setCustomCategoryInput(e.target.value)}
                  autoFocus
                  required
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                Kanal / Lokasi <span className="normal-case text-slate-300">(Opsional)</span>
              </label>
              <select
                className="w-full px-5 py-3.5 bg-slate-50 border border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-primary/5 focus:border-primary outline-none transition-all font-medium text-slate-600"
                value={selectedChannelLoc}
                onChange={(e) => setSelectedChannelLoc(e.target.value)}
              >
                <option value="">-- {UMUM_PUSAT_LABEL} --</option>
                {channelSelectGroups.map(({ channel, subLocs }) =>
                  subLocs.length > 0 ? (
                    <optgroup key={channel.id} label={channel.name}>
                      {subLocs.map(loc => (
                        <option key={loc.id} value={`loc:${loc.id}`}>{loc.name}</option>
                      ))}
                    </optgroup>
                  ) : (
                    <option key={channel.id} value={`ch:${channel.id}`}>{channel.name}</option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Keterangan</label>
              <textarea 
                className="w-full px-5 py-3.5 bg-slate-50 border border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-primary/5 focus:border-primary outline-none transition-all text-sm font-normal text-slate-600"
                placeholder="Detail transaksi..." rows={3} value={description} onChange={(e) => setDescription(e.target.value)}
              ></textarea>
            </div>
            <button 
              type="submit" 
              disabled={isSubmitting || (isBackdatedInput && !backdateReason.trim())}
              className="w-full py-4 rounded-2xl font-bold text-white uppercase tracking-widest transition-all transform hover:scale-[1.02] shadow-xl bg-red-500 shadow-red-500/20 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? "Menyimpan..." : "Simpan Pengeluaran"}
            </button>
          </form>
        </div>

        {/* 4. Transaction History Table */}
        <div className="lg:col-span-2 bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden flex flex-col leading-relaxed">
          <div className="p-6 border-b border-slate-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 uppercase tracking-tight">
              <History size={20} className="text-[#FF65C5]" />
              Riwayat Transaksi
            </h3>
            
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-medium bg-slate-100 px-3 py-1 rounded-full text-slate-500 uppercase tracking-wide">
                {filteredTransactions.length} Hasil
              </span>
              <button
                type="button"
                onClick={handleExportCSV}
                disabled={filteredTransactions.length === 0}
                className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide bg-slate-50 hover:bg-primary/10 hover:text-primary text-slate-600 border border-slate-200 hover:border-primary/20 px-3 py-1.5 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download size={14} /> Export CSV
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 text-slate-400 text-[11px] font-medium uppercase tracking-widest">
                  <th className="p-5">Tanggal</th>
                  <th className="p-5">Sumber / Lokasi</th>
                  <th className="p-5">Keterangan</th>
                  <th className="p-5 text-right">Nominal</th>
                  <th className="p-5 text-center w-28">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {paginatedData.length > 0 ? paginatedData.map((t) => (
                  <tr key={t.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors group">
                    <td className="p-5 text-sm font-normal text-slate-700">
                      <div>{formatDate(new Date(t.date), "dd MMM yyyy")}</div>
                      <BackdateBadge
                        isBackdated={t.isBackdated}
                        backdateReason={t.backdateReason}
                        createdAt={t.createdAt}
                      />
                    </td>
                    <td className="p-5">
                      <div className="flex flex-col gap-1">
                        <span className={`w-fit px-3 py-0.5 rounded-full text-[9px] font-bold uppercase ${t.type === "income" ? "bg-emerald-50 text-emerald-600 border border-emerald-100" : "bg-red-50 text-red-600 border border-red-100"}`}>
                          {t.category}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium ml-1">@{getDisplayLocation(t.location)}</span>
                      </div>
                    </td>
                    <td className="p-5 text-sm font-normal text-slate-600 group-hover:text-slate-800 transition-colors leading-relaxed">{t.description || "-"}</td>
                    <td className={`p-5 text-right font-medium text-sm ${t.type === "income" ? "text-emerald-500" : "text-red-500"}`}>
                      {t.type === "income" ? "+" : "-"}{formatCurrency(t.amount)}
                    </td>
                    <td className="p-5 text-center">
                      {t.type === "income" ? (
                        <span
                          title="Terkunci (Pemasukan otomatis dari Opname). Untuk membatalkan, gunakan Void Sesi di halaman Stock Opname."
                          className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-slate-100 text-slate-400 cursor-not-allowed"
                        >
                          <Lock size={14} />
                        </span>
                      ) : (
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditTxModal(t)}
                            title="Edit Pengeluaran"
                            className="p-2 rounded-xl text-blue-500 hover:bg-blue-50 transition-colors"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            disabled={deletingTxId === t.id}
                            onClick={() => handleDeleteTx(t)}
                            title="Hapus Pengeluaran"
                            className="p-2 rounded-xl text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={5} className="p-20 text-center text-slate-400 font-normal italic">Tidak ada transaksi ditemukan.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="p-6 bg-slate-50/50 border-t border-slate-50 flex items-center justify-between leading-relaxed">
              <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                Showing <span className="text-slate-700">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="text-slate-700">{Math.min(currentPage * itemsPerPage, filteredTransactions.length)}</span> of <span className="text-slate-700">{filteredTransactions.length}</span> results
              </p>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-2 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-primary disabled:opacity-50 disabled:hover:text-slate-400 transition-all shadow-sm"
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }).map((_, i) => (
                    <button 
                      key={i}
                      onClick={() => setCurrentPage(i + 1)}
                      className={`w-8 h-8 rounded-xl text-[11px] font-bold transition-all ${currentPage === i + 1 ? "bg-primary text-white shadow-md shadow-primary/30" : "bg-white text-slate-400 border border-slate-200 hover:border-primary/30"}`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <button 
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-primary disabled:opacity-50 disabled:hover:text-slate-400 transition-all shadow-sm"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Edit Pengeluaran */}
      {editingTx && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setEditingTx(null)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <Pencil size={18} className="text-blue-500" /> Edit Pengeluaran
              </h3>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="text-slate-400 hover:text-red-500 p-1 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveEditTx} className="p-6 space-y-4">
              <div className="bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-100 text-xs text-slate-500">
                Tanggal Transaksi: <b className="text-slate-700">{formatDate(new Date(editingTx.date), "dd MMM yyyy")}</b>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Nominal (Rp)</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={editAmount}
                  onChange={e => setEditAmount(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-sm font-bold text-slate-700"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Kategori</label>
                <select
                  required
                  value={editCategory}
                  onChange={e => setEditCategory(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-sm font-medium text-slate-700"
                >
                  <option value="">-- Pilih Kategori --</option>
                  {expenseCategories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                  {editCategory && !expenseCategories.some(c => c.toLowerCase() === editCategory.toLowerCase()) && (
                    <option value={editCategory}>{editCategory}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Kanal / Lokasi (Opsional)</label>
                <select
                  value={editChannelLoc}
                  onChange={e => setEditChannelLoc(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-sm font-medium text-slate-700"
                >
                  <option value="">-- {UMUM_PUSAT_LABEL} --</option>
                  {channelSelectGroups.map(({ channel, subLocs }) =>
                    subLocs.length > 0 ? (
                      <optgroup key={channel.id} label={channel.name}>
                        {subLocs.map(loc => (
                          <option key={loc.id} value={`loc:${loc.id}`}>{loc.name}</option>
                        ))}
                      </optgroup>
                    ) : (
                      <option key={channel.id} value={`ch:${channel.id}`}>{channel.name}</option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Keterangan</label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={e => setEditDescription(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-sm text-slate-600"
                  placeholder="Detail transaksi..."
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold text-sm transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingTx}
                  className="flex-1 py-3 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-sm shadow-md shadow-primary/20 transition-all disabled:opacity-50"
                >
                  {isUpdatingTx ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
