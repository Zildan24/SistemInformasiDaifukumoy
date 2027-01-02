"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { useData } from "../context/DataContext";
import { Search, Save, PackageSearch, AlertTriangle, RefreshCcw, Trash2, Eye, X, Lock, Pencil, Check } from "lucide-react";
import { format } from "date-fns";
import { confirmAction, showSuccess, showError } from "../utils/alert";
import BackdateFields, { getTodayDateStr } from "../components/BackdateFields";
import BackdateBadge from "../components/BackdateBadge";

export default function OwnerInventory() {
  const { products, productionLogs, saveOpnamesBatch, updateOpnameItem, deleteOpnameSession, channels, locations, stockTransfers, globalStockLogs } = useData();
  const todayStr = getTodayDateStr();

  const [transactionDate, setTransactionDate] = useState<string>(todayStr);
  const [backdateReason, setBackdateReason] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [voidingKey, setVoidingKey] = useState<string | null>(null);
  const [detailSessionKey, setDetailSessionKey] = useState<string | null>(null);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editRowForm, setEditRowForm] = useState<{ sold: string; realWaste: string; reusableWaste: string }>({
    sold: "0",
    realWaste: "0",
    reusableWaste: "0",
  });
  const [isSavingRowEdit, setIsSavingRowEdit] = useState(false);
  const isSubmittingRef = useRef(false);
  const isBackdated = Boolean(transactionDate) && transactionDate < todayStr;

  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [selectedLocationId, setSelectedLocationId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showGlobalStock, setShowGlobalStock] = useState(false);
  
  const [inputData, setInputData] = useState<Record<string, { sold: string, realWaste: string, reusableWaste: string }>>({});

  const selectedChannel = channels.find(c => c.id === selectedChannelId);
  const selectedLocation = locations.find(l => l.id === selectedLocationId);
  const activeLocations = locations.filter(l => l.channelId === selectedChannelId && l.status === "active");

  const canalName = selectedChannel?.name || "";
  const subLocationName = (selectedChannel?.hasSubLocation ? selectedLocation?.name : "") || "";
  const locationNameToMatch = subLocationName || canalName;

  // Calculate live assigned stock from transfers today
  const assignedStocks = useMemo(() => {
    const stocks: Record<string, number> = {};
    if (!locationNameToMatch) return stocks;

    stockTransfers.forEach(transfer => {
      if (transfer.date === transactionDate && transfer.destination === locationNameToMatch) {
        stocks[transfer.productId] = (stocks[transfer.productId] || 0) + transfer.quantity;
      }
    });
    return stocks;
  }, [stockTransfers, transactionDate, locationNameToMatch]);

  // Calculate global stocks for "Cek Gudang"
  const globalStocks = useMemo(() => {
    const stocks: Record<string, number> = {};
    products.forEach(p => stocks[p.id] = 0);
    globalStockLogs.forEach(log => {
      if (stocks[log.productId] !== undefined) {
        if (log.type === "in") stocks[log.productId] += log.quantity;
        else if (log.type === "out") stocks[log.productId] -= log.quantity;
      }
    });
    return stocks;
  }, [globalStockLogs, products]);

  // Initialize input data from existing logs if opname was already done partially
  useEffect(() => {
    if (!selectedChannelId) return;

    const initialData: Record<string, { sold: string, realWaste: string, reusableWaste: string }> = {};
    products.forEach(p => {
      const log = productionLogs.find(l => 
        l.productId === p.id && 
        l.date === transactionDate && 
        l.canal === canalName && 
        (selectedChannel?.hasSubLocation ? l.subLocation === subLocationName : true)
      );
      initialData[p.id] = {
        sold: log?.soldQuantity.toString() || "",
        realWaste: log?.realWaste?.toString() || "",
        reusableWaste: log?.reusableWaste?.toString() || ""
      };
    });
    setInputData(initialData);
  }, [products, productionLogs, transactionDate, selectedChannelId, selectedLocationId, selectedChannel, canalName, subLocationName]);

  const handleInputChange = (productId: string, field: "sold" | "realWaste" | "reusableWaste", value: string) => {
    setInputData(prev => ({
      ...prev,
      [productId]: {
        ...prev[productId],
        [field]: value
      }
    }));
  };

  const handleBulkSave = async () => {
    if (isSubmittingRef.current || isSubmitting || isAlreadyOpnamed) return;

    if (!selectedChannelId || (selectedChannel?.hasSubLocation && !selectedLocationId)) {
      alert("Pilih kanal dan lokasi terlebih dahulu!");
      return;
    }

    if (isBackdated && !backdateReason.trim()) {
      showError("Alasan Wajib Diisi", "Silakan isi alasan backdate sebelum menyimpan Stock Opname tanggal lampau.");
      return;
    }

    // Validation
    let hasError = false;
    Object.keys(inputData).forEach(productId => {
      const data = inputData[productId];
      const assigned = assignedStocks[productId] || 0;
      if (assigned > 0 || data.sold !== "") {
        const sold = parseInt(data.sold) || 0;
        const sisa = assigned - sold;
        const real = parseInt(data.realWaste) || 0;
        const reusable = parseInt(data.reusableWaste) || 0;

        if (sisa > 0 && (real + reusable !== sisa)) {
          showError("Data Tidak Valid!", `Sisa stok produk ${products.find(p=>p.id===productId)?.name} adalah ${sisa}, namun pembagian Real Waste & Reusable Waste tidak sama dengan sisa.`);
          hasError = true;
        }
        if (sold > assigned) {
          showError("Data Tidak Valid!", `Produk terjual (${sold}) melebihi stok yang ada (${assigned}).`);
          hasError = true;
        }
      }
    });

    if (hasError) return;

    const isConfirmed = await confirmAction(
      "Simpan Opname Akhir Hari?",
      `Data akan dikunci. Real Waste akan dicatat sebagai kerugian, dan Reusable Waste akan diretur ke Gudang Pusat.`
    );

    if (isConfirmed) {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      try {
        const batchData = [];

        for (const productId of Object.keys(inputData)) {
          const data = inputData[productId];
          const assigned = assignedStocks[productId] || 0;
          
          if (assigned > 0 || data.sold !== "") {
            const sold = parseInt(data.sold) || 0;
            const real = parseInt(data.realWaste) || 0;
            const reusable = parseInt(data.reusableWaste) || 0;
            
            const logId = productionLogs.find(l => 
              l.productId === productId && 
              l.date === transactionDate && 
              l.canal === canalName && 
              l.subLocation === subLocationName
            )?.id;

            batchData.push({
               logId,
               date: transactionDate,
               isBackdated,
               backdateReason: isBackdated ? backdateReason.trim() : undefined,
               productId,
               canal: canalName,
               subLocation: subLocationName,
               sold,
               realWaste: real,
               reusableWaste: reusable,
               assigned
            });
          }
        }
        
        await saveOpnamesBatch(batchData);
        setBackdateReason("");
        setSelectedChannelId(null);
        setSelectedLocationId("");
        showSuccess("Tutup Buku Berhasil!", `Telah menyimpan opname (${transactionDate}) untuk ${batchData.length} produk beserta pendataan otomatis omzet.`);
      } catch (err: any) {
        showError("Gagal Tutup Buku", err.message);
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  const handleVoidOpname = async (session: {
    key: string;
    batchId?: string;
    date: string;
    canal: string;
    subLocation: string;
    itemCount: number;
  }) => {
    const label = session.subLocation || session.canal;
    const confirmed = await confirmAction(
      "Void Sesi Stock Opname?",
      `Seluruh ${session.itemCount} produk dalam sesi opname ${label} (${session.date}) beserta transaksi "Pemasukan otomatis dari Opname" terkait di Riwayat Transaksi akan dihapus.`
    );
    if (!confirmed) return;

    setVoidingKey(session.key);
    try {
      await deleteOpnameSession(session.date, session.canal, session.subLocation, session.batchId);
      if (detailSessionKey === session.key) setDetailSessionKey(null);
      showSuccess("Sesi Opname Dibatalkan!", `Seluruh ${session.itemCount} produk dan pemasukan otomatis terkait untuk ${label} (${session.date}) telah dihapus.`);
    } catch (err: any) {
      showError("Gagal Menghapus Sesi Opname", err.message);
    } finally {
      setVoidingKey(null);
    }
  };

  const startEditRow = (item: { id: string; soldQuantity: number; realWaste?: number; reusableWaste?: number }) => {
    setEditingLogId(item.id);
    setEditRowForm({
      sold: String(item.soldQuantity ?? 0),
      realWaste: String(item.realWaste ?? 0),
      reusableWaste: String(item.reusableWaste ?? 0),
    });
  };

  const cancelEditRow = () => {
    setEditingLogId(null);
  };

  const handleSaveEditRow = async (item: { id: string; morningProduction: number }) => {
    const sold = parseInt(editRowForm.sold, 10) || 0;
    const realWaste = parseInt(editRowForm.realWaste, 10) || 0;
    const reusableWaste = parseInt(editRowForm.reusableWaste, 10) || 0;
    const total = sold + realWaste + reusableWaste;

    if (total !== item.morningProduction) {
      showError(
        "Jumlah Tidak Sesuai!",
        `Total (Terjual ${sold} + Basi/Loss ${realWaste} + Retur ${reusableWaste} = ${total}) harus sama dengan Stok Live (${item.morningProduction} pcs).`
      );
      return;
    }

    setIsSavingRowEdit(true);
    try {
      await updateOpnameItem({
        logId: item.id,
        sold,
        realWaste,
        reusableWaste,
      });
      setEditingLogId(null);
      showSuccess("Baris Opname Diperbarui!", "Angka opname dan pemasukan otomatis di Keuangan telah disinkronkan.");
    } catch (err: any) {
      showError("Gagal Menyimpan Perubahan", err?.message || "Terjadi kesalahan saat memperbarui baris opname.");
    } finally {
      setIsSavingRowEdit(false);
    }
  };

  // Group productionLogs per Sesi/Batch Opname (berdasarkan batchId atau tanggal + kanal + lokasi)
  const opnameSessions = useMemo(() => {
    const map: Record<string, {
      key: string;
      batchId?: string;
      date: string;
      canal: string;
      subLocation: string;
      createdAt?: string;
      isBackdated: boolean;
      backdateReason?: string;
      totalSold: number;
      totalRealWaste: number;
      totalReusableWaste: number;
      totalWaste: number;
      items: typeof productionLogs;
    }> = {};

    productionLogs.forEach(log => {
      // Murni berdasarkan batch_id bila tersedia; fallback ke tanggal + kanal + lokasi hanya untuk data lama tanpa batch_id
      const key = log.batchId
        ? `batch:${log.batchId}`
        : `legacy:${log.date}::${log.canal || ""}::${log.subLocation || ""}`;
      if (!map[key]) {
        map[key] = {
          key,
          batchId: log.batchId,
          date: log.date,
          canal: log.canal || "",
          subLocation: log.subLocation || "",
          createdAt: log.createdAt,
          isBackdated: Boolean(log.isBackdated),
          backdateReason: log.backdateReason,
          totalSold: 0,
          totalRealWaste: 0,
          totalReusableWaste: 0,
          totalWaste: 0,
          items: [],
        };
      }
      const s = map[key];
      s.items.push(log);
      s.totalSold += log.soldQuantity || 0;
      s.totalRealWaste += log.realWaste || 0;
      s.totalReusableWaste += log.reusableWaste || 0;
      s.totalWaste += (log.realWaste || 0) + (log.reusableWaste || 0);
      if (log.isBackdated) s.isBackdated = true;
      if (!s.backdateReason && log.backdateReason) s.backdateReason = log.backdateReason;
      if (log.createdAt && (!s.createdAt || log.createdAt > s.createdAt)) s.createdAt = log.createdAt;
    });

    return Object.values(map)
      .sort((a, b) => {
        const d = (b.date || "").localeCompare(a.date || "");
        if (d !== 0) return d;
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      })
      .slice(0, 15);
  }, [productionLogs]);

  const activeDetailSession = useMemo(
    () => opnameSessions.find(s => s.key === detailSessionKey) || null,
    [opnameSessions, detailSessionKey]
  );

  // Auto-Lock check: apakah sudah ada sesi opname untuk tanggal + lokasi/kanal yang dipilih?
  const isAlreadyOpnamed = useMemo(() => {
    if (!selectedChannelId) return false;
    if (selectedChannel?.hasSubLocation && !selectedLocationId) return false;
    return productionLogs.some(
      l =>
        l.date === transactionDate &&
        l.canal === canalName &&
        (selectedChannel?.hasSubLocation ? l.subLocation === subLocationName : true)
    );
  }, [productionLogs, transactionDate, selectedChannelId, selectedLocationId, selectedChannel, canalName, subLocationName]);

  const filteredProducts = useMemo(() => {
    let result = products;
    if (searchQuery) {
      result = result.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));
    }
    // Only show products that have assigned stock OR have input data already
    return result.filter(p => (assignedStocks[p.id] || 0) > 0 || (inputData[p.id]?.sold && parseInt(inputData[p.id].sold) > 0));
  }, [products, searchQuery, assignedStocks, inputData]);

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12 font-quicksand">
      
      <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 overflow-hidden mx-2 sm:mx-0 mt-2">
        
        {/* Header & Canal Selection */}
        <div className="p-6 border-b border-gray-100 bg-gray-50/50 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h3 className="text-xl font-bold text-gray-800">Opname (Tutup Buku): {transactionDate}</h3>
            <div className="flex flex-wrap gap-2 bg-white p-1 rounded-2xl border border-gray-200 shadow-sm">
              {channels.filter(c => c.status === "active").map(canal => (
                <button
                  key={canal.id}
                  onClick={() => {
                    setSelectedChannelId(canal.id);
                    setSelectedLocationId("");
                  }}
                  className={`px-6 py-2 rounded-xl text-sm font-bold transition-all ${selectedChannelId === canal.id ? "bg-primary text-white shadow-md shadow-primary/30" : "text-gray-500 hover:bg-gray-50"}`}
                >
                  {canal.name}
                </button>
              ))}
            </div>
          </div>

          {/* Conditional Sub-location */}
          {selectedChannel?.hasSubLocation && (
            <div className="flex items-center gap-4 animate-in slide-in-from-top-2 duration-300">
              <label className="text-sm font-bold text-gray-600">Pilih Lokasi {selectedChannel.name}:</label>
              <select 
                value={selectedLocationId}
                onChange={(e) => setSelectedLocationId(e.target.value)}
                className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-700 outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="">-- Pilih Lokasi --</option>
                {activeLocations.map(loc => (
                  <option key={loc.id} value={loc.id}>{loc.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Backdate Date Picker */}
          <div className="max-w-md">
            <BackdateFields
              label="Tanggal Hitung Fisik (Stock Opname)"
              transactionDate={transactionDate}
              onTransactionDateChange={setTransactionDate}
              backdateReason={backdateReason}
              onBackdateReasonChange={setBackdateReason}
            />
          </div>
        </div>

        {/* Input Table */}
        {(!selectedChannelId || (selectedChannel?.hasSubLocation && !selectedLocationId)) ? (
          <div className="p-16 text-center flex flex-col items-center justify-center space-y-6">
            <div className="relative">
              <img 
                src="/happy1.png" 
                alt="Mochi Mascot" 
                className="w-32 h-32 object-contain animate-float"
              />
            </div>
            <div>
              <h4 className="text-xl font-bold text-gray-800 tracking-tight">Pilih Lokasi Opname</h4>
              <p className="text-gray-500 text-sm max-w-xs mx-auto mt-2">Tentukan lokasi stand/kanal untuk melakukan rekonsiliasi akhir hari.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="p-4 border-b border-gray-50 flex flex-col md:flex-row justify-between gap-4">
              <button 
                onClick={() => setShowGlobalStock(true)}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 font-bold rounded-xl border border-blue-100 hover:bg-blue-100 transition-colors text-sm"
              >
                <PackageSearch size={18} /> Cek Stok Gudang
              </button>
              
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input 
                  type="text" placeholder="Cari varian produk..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary/50 outline-none"
                />
              </div>
            </div>

            {isAlreadyOpnamed && (
              <div className="mx-4 mt-4 flex items-start gap-3 p-4 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700 text-sm animate-in fade-in duration-200">
                <Lock size={18} className="text-slate-500 shrink-0 mt-0.5" />
                <p className="font-medium leading-relaxed">
                  Opname untuk <b>{locationNameToMatch}</b> pada tanggal <b>{transactionDate}</b> sudah selesai disimpan. Jika ingin menginput ulang, silakan klik tombol <b>Void Sesi</b> di Riwayat Stock Opname.
                </p>
              </div>
            )}

            <div className="overflow-x-auto min-h-[300px]">
              {filteredProducts.length === 0 ? (
                <div className="p-10 text-center text-gray-500 font-medium">
                  Belum ada produk yang ditransfer ke lokasi ini hari ini.
                </div>
              ) : (
                <table className="w-full text-sm text-left text-gray-500">
                  <thead className="text-[10px] text-gray-400 uppercase bg-gray-50/50 border-b border-gray-100 font-black tracking-widest">
                    <tr>
                      <th scope="col" className="px-4 py-5">Nama Produk</th>
                      <th scope="col" className="px-4 py-5 text-center bg-blue-50/50">Stok Live</th>
                      <th scope="col" className="px-4 py-5 text-center">Terjual</th>
                      <th scope="col" className="px-4 py-5 text-center">Sisa</th>
                      <th scope="col" className="px-4 py-5 text-center w-64">Pembagian Sisa (Waste)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProducts.map(product => {
                      const assigned = assignedStocks[product.id] || 0;
                      const sold = parseInt(inputData[product.id]?.sold || "0");
                      const sisa = assigned - sold;
                      
                      return (
                        <tr key={product.id} className="bg-white border-b border-gray-50 hover:bg-primary/5 transition-colors group font-quicksand">
                          <td className="px-4 py-5 font-bold text-gray-700 text-sm">{product.name}</td>
                          <td className="px-4 py-3 text-center bg-blue-50/30">
                            <span className="text-base font-black text-blue-600">{assigned}</span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <input 
                              type="number" min="0" max={assigned} value={inputData[product.id]?.sold || ""} 
                              onChange={e => handleInputChange(product.id, "sold", e.target.value)}
                              disabled={isAlreadyOpnamed}
                              readOnly={isAlreadyOpnamed}
                              className={`w-20 px-2 py-2 border rounded-xl text-center font-bold outline-none transition-all text-base ${isAlreadyOpnamed ? "bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed" : "border-gray-200 focus:ring-2 focus:ring-primary/50"}`}
                              placeholder="0"
                            />
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span className={`text-base font-black ${sisa > 0 ? "text-orange-500" : sisa < 0 ? "text-red-500" : "text-gray-400"}`}>
                              {sisa}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {sisa > 0 ? (
                              <div className="flex flex-col gap-2 p-2 bg-orange-50/50 rounded-xl border border-orange-100">
                                <div className="flex items-center justify-between gap-2">
                                  <label className="text-xs font-bold text-red-500 flex items-center gap-1"><AlertTriangle size={12}/> Basi/Loss</label>
                                  <input 
                                    type="number" min="0" value={inputData[product.id]?.realWaste || ""} 
                                    onChange={e => handleInputChange(product.id, "realWaste", e.target.value)}
                                    disabled={isAlreadyOpnamed}
                                    readOnly={isAlreadyOpnamed}
                                    className={`w-16 px-2 py-1 border rounded-lg text-center font-bold outline-none text-sm ${isAlreadyOpnamed ? "bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed" : "border-red-200 text-red-600 focus:ring-2 focus:ring-red-500"}`}
                                    placeholder="0"
                                  />
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <label className="text-xs font-bold text-green-600 flex items-center gap-1"><RefreshCcw size={12}/> Retur</label>
                                  <input 
                                    type="number" min="0" value={inputData[product.id]?.reusableWaste || ""} 
                                    onChange={e => handleInputChange(product.id, "reusableWaste", e.target.value)}
                                    disabled={isAlreadyOpnamed}
                                    readOnly={isAlreadyOpnamed}
                                    className={`w-16 px-2 py-1 border rounded-lg text-center font-bold outline-none text-sm ${isAlreadyOpnamed ? "bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed" : "border-green-200 text-green-600 focus:ring-2 focus:ring-green-500"}`}
                                    placeholder="0"
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="text-center text-xs text-gray-400 font-medium italic">Tidak ada sisa</div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {selectedChannel?.name.toLowerCase() !== "reseller" && (
              <div className="p-8 bg-gray-50/80 border-t border-gray-100 flex justify-end">
                <button 
                  type="button"
                  onClick={handleBulkSave}
                  disabled={isAlreadyOpnamed || isSubmitting || (isBackdated && !backdateReason.trim())}
                  className={`px-10 py-4 rounded-2xl font-black text-lg flex items-center justify-center gap-3 transition-all w-full sm:w-auto ${
                    isAlreadyOpnamed
                      ? "bg-gray-300 text-gray-600 cursor-not-allowed shadow-none"
                      : "bg-primary hover:bg-primary/90 text-white transform hover:scale-[1.02] shadow-xl shadow-primary/30 disabled:opacity-50 disabled:cursor-not-allowed"
                  }`}
                >
                  {isAlreadyOpnamed ? (
                    <>
                      <Lock size={22} /> Sudah Diopname (Terkunci)
                    </>
                  ) : (
                    <>
                      <Save size={24} className={isSubmitting ? "animate-pulse" : ""} />
                      {isSubmitting ? "Menyimpan..." : "Simpan Opname Akhir Hari"}
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Riwayat Stock Opname Terbaru (Grouped per Sesi/Batch) */}
      <div className="mt-6 bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden mx-2 sm:mx-0">
        <div className="p-5 border-b border-gray-100 bg-gray-50/50">
          <h4 className="font-bold text-gray-800 text-base">Riwayat Stock Opname Terbaru</h4>
          <p className="text-xs text-gray-500">Dikelompokkan per sesi/batch opname agar mudah mengecek rincian &amp; melakukan Void Sesi dalam 1 klik.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm min-w-[640px]">
            <thead>
              <tr className="bg-gray-50/50 border-b border-gray-100 text-gray-500 text-xs uppercase tracking-wider">
                <th className="p-4 font-semibold">Tanggal</th>
                <th className="p-4 font-semibold">Lokasi / Kanal</th>
                <th className="p-4 font-semibold text-center">Jumlah Produk</th>
                <th className="p-4 font-semibold text-right">Total Terjual</th>
                <th className="p-4 font-semibold text-right">Total Waste</th>
                <th className="p-4 font-semibold text-center w-48">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {opnameSessions.map(session => {
                const isVoiding = voidingKey === session.key;
                return (
                  <tr key={session.key} className="hover:bg-gray-50/50 transition-colors">
                    <td className="p-4 font-medium text-gray-700">
                      <div>{session.date}</div>
                      <BackdateBadge
                        isBackdated={session.isBackdated}
                        backdateReason={session.backdateReason}
                        createdAt={session.createdAt}
                      />
                    </td>
                    <td className="p-4">
                      <p className="font-bold text-gray-800">{session.subLocation || session.canal || "-"}</p>
                      {session.batchId && (
                        <p className="text-[10px] font-mono text-gray-400 mt-0.5">Batch: {session.batchId.slice(0, 8)}</p>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-600 border border-blue-100">
                        {session.items.length} Produk
                      </span>
                    </td>
                    <td className="p-4 text-right font-bold text-emerald-600">{session.totalSold} pcs</td>
                    <td className="p-4 text-right font-bold text-rose-500">{session.totalWaste} pcs</td>
                    <td className="p-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailSessionKey(session.key)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors"
                        >
                          <Eye size={13} /> Detail
                        </button>
                        <button
                          type="button"
                          disabled={isVoiding || (!session.canal && !session.batchId)}
                          onClick={() =>
                            handleVoidOpname({
                              key: session.key,
                              batchId: session.batchId,
                              date: session.date,
                              canal: session.canal,
                              subLocation: session.subLocation,
                              itemCount: session.items.length,
                            })
                          }
                          title="Void seluruh produk dalam sesi ini & pemasukan otomatis terkait"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-red-50 hover:bg-red-100 text-red-600 border border-red-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Trash2 size={13} /> {isVoiding ? "..." : "Void Sesi"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {opnameSessions.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-400">Belum ada riwayat stock opname.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Detail Sesi Opname */}
      {activeDetailSession && (
        <div
          className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => {
            setDetailSessionKey(null);
            setEditingLogId(null);
          }}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-800 text-lg">
                  Detail Sesi Opname: {activeDetailSession.subLocation || activeDetailSession.canal}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Tanggal: <b>{activeDetailSession.date}</b>
                  {activeDetailSession.batchId && (
                    <span className="ml-2 font-mono text-gray-400">• Batch {activeDetailSession.batchId.slice(0, 8)}</span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailSessionKey(null);
                  setEditingLogId(null);
                }}
                className="text-gray-400 hover:text-red-500 p-1 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse text-sm min-w-[640px]">
                <thead className="sticky top-0 bg-gray-50 text-gray-500 text-xs uppercase tracking-wider border-b border-gray-100">
                  <tr>
                    <th className="p-4 font-semibold">Produk</th>
                    <th className="p-4 font-semibold text-center">Stok Live</th>
                    <th className="p-4 font-semibold text-center">Terjual</th>
                    <th className="p-4 font-semibold text-center">Basi/Loss</th>
                    <th className="p-4 font-semibold text-center">Retur</th>
                    <th className="p-4 font-semibold text-center w-36">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {activeDetailSession.items.map(item => {
                    const product = products.find(p => p.id === item.productId);
                    const isDup = activeDetailSession.items.filter(i => i.productId === item.productId).length > 1;
                    const isEditing = editingLogId === item.id;
                    const editSold = parseInt(editRowForm.sold, 10) || 0;
                    const editReal = parseInt(editRowForm.realWaste, 10) || 0;
                    const editRetur = parseInt(editRowForm.reusableWaste, 10) || 0;
                    const editTotal = editSold + editReal + editRetur;
                    const isMismatch = isEditing && editTotal !== item.morningProduction;

                    return (
                      <React.Fragment key={item.id}>
                        <tr className={`hover:bg-gray-50/50 ${isEditing ? "bg-blue-50/40" : isDup ? "bg-amber-50/40" : ""}`}>
                          <td className="p-4 font-bold text-gray-800">
                            {product?.name || `Produk #${item.productId}`}
                            {isDup && (
                              <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-100 text-amber-700 border border-amber-200">
                                Duplikat Lama
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-center font-semibold text-blue-600">{item.morningProduction} pcs</td>
                          <td className="p-4 text-center font-bold text-emerald-600">
                            {isEditing ? (
                              <input
                                type="number"
                                min="0"
                                max={item.morningProduction}
                                value={editRowForm.sold}
                                onChange={e => setEditRowForm(prev => ({ ...prev, sold: e.target.value }))}
                                className="w-16 px-2 py-1 border border-emerald-300 bg-white rounded-lg text-center font-bold text-emerald-700 outline-none focus:ring-2 focus:ring-emerald-200 text-sm"
                              />
                            ) : (
                              `${item.soldQuantity} pcs`
                            )}
                          </td>
                          <td className="p-4 text-center font-semibold text-red-500">
                            {isEditing ? (
                              <input
                                type="number"
                                min="0"
                                max={item.morningProduction}
                                value={editRowForm.realWaste}
                                onChange={e => setEditRowForm(prev => ({ ...prev, realWaste: e.target.value }))}
                                className="w-16 px-2 py-1 border border-red-300 bg-white rounded-lg text-center font-bold text-red-600 outline-none focus:ring-2 focus:ring-red-200 text-sm"
                              />
                            ) : (
                              `${item.realWaste || 0} pcs`
                            )}
                          </td>
                          <td className="p-4 text-center font-semibold text-amber-600">
                            {isEditing ? (
                              <input
                                type="number"
                                min="0"
                                max={item.morningProduction}
                                value={editRowForm.reusableWaste}
                                onChange={e => setEditRowForm(prev => ({ ...prev, reusableWaste: e.target.value }))}
                                className="w-16 px-2 py-1 border border-amber-300 bg-white rounded-lg text-center font-bold text-amber-700 outline-none focus:ring-2 focus:ring-amber-200 text-sm"
                              />
                            ) : (
                              `${item.reusableWaste || 0} pcs`
                            )}
                          </td>
                          <td className="p-4 text-center">
                            {isEditing ? (
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isSavingRowEdit || isMismatch}
                                  onClick={() => handleSaveEditRow(item)}
                                  title="Simpan perubahan baris"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500 hover:bg-emerald-600 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  <Check size={13} /> {isSavingRowEdit ? "..." : "Simpan"}
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingRowEdit}
                                  onClick={cancelEditRow}
                                  title="Batal"
                                  className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={Boolean(editingLogId) || isSavingRowEdit}
                                onClick={() => startEditRow(item)}
                                title="Edit baris produk ini"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-100 transition-colors disabled:opacity-40"
                              >
                                <Pencil size={13} /> Edit
                              </button>
                            )}
                          </td>
                        </tr>
                        {isMismatch && (
                          <tr className="bg-red-50/70">
                            <td colSpan={6} className="px-4 py-2 text-[11px] font-semibold text-red-600">
                              Validasi: Total ({editSold} + {editReal} + {editRetur} = {editTotal} pcs) harus sama persis dengan Stok Live ({item.morningProduction} pcs).
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-3">
              <div className="text-xs text-gray-600">
                Total: <b>{activeDetailSession.items.length} produk</b> • Terjual: <b className="text-emerald-600">{activeDetailSession.totalSold} pcs</b> • Waste: <b className="text-rose-500">{activeDetailSession.totalWaste} pcs</b>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDetailSessionKey(null)}
                  className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-100"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={voidingKey === activeDetailSession.key}
                  onClick={() =>
                    handleVoidOpname({
                      key: activeDetailSession.key,
                      batchId: activeDetailSession.batchId,
                      date: activeDetailSession.date,
                      canal: activeDetailSession.canal,
                      subLocation: activeDetailSession.subLocation,
                      itemCount: activeDetailSession.items.length,
                    })
                  }
                  className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Trash2 size={14} /> Void Sesi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Stock Modal */}
      {showGlobalStock && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center">
              <h3 className="font-bold text-gray-800 flex items-center gap-2">
                <PackageSearch size={18} className="text-blue-600"/> Live Stok Gudang
              </h3>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto">
              <div className="space-y-3">
                {products.filter(p => p.isActive).map(p => (
                  <div key={p.id} className="flex justify-between items-center p-3 bg-gray-50 rounded-xl border border-gray-100">
                    <span className="font-bold text-gray-700 text-sm">{p.name}</span>
                    <span className="font-black text-blue-600">{globalStocks[p.id] || 0} pcs</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-4 border-t border-gray-100">
              <button onClick={() => setShowGlobalStock(false)} className="w-full py-3 bg-gray-100 text-gray-600 font-bold hover:bg-gray-200 rounded-xl transition-colors">Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
