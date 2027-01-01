"use client";

import React, { useState, useMemo } from "react";
import { useData, RawMaterial } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { Box, Plus, History, ArrowDownToLine, ArrowUpFromLine, AlertCircle, Edit, Trash2, QrCode, Camera, X } from "lucide-react";
import { format } from "date-fns";
import { showSuccess, confirmAction, showError } from "../utils/alert";
import QrLabelModal from "../components/QrLabelModal";
import QrScannerModal from "../components/QrScannerModal";

export default function RawMaterialsPage() {
  const { rawMaterials, rawMaterialLogs, addRawMaterial, updateRawMaterial, deleteRawMaterial, addRawMaterialLog } = useData();
  const { currentUser } = useAuth();

  const [activeTab, setActiveTab] = useState<"stok" | "log">("stok");
  
  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isMutasiModalOpen, setIsMutasiModalOpen] = useState(false);
  const [qrMaterial, setQrMaterial] = useState<RawMaterial | null>(null);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [batchType, setBatchType] = useState<"in" | "out">("in");
  const [batchDescription, setBatchDescription] = useState("");
  const [batchDraftMaterialId, setBatchDraftMaterialId] = useState("");
  const [batchDraftQty, setBatchDraftQty] = useState<number>(1);
  const [batchItems, setBatchItems] = useState<{ rawMaterialId: string; quantity: number }[]>([]);
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  
  // Forms
  const [materialForm, setMaterialForm] = useState({ id: "", name: "", unit: "kg", minStock: 10, currentStock: 0, barcode: "" });
  const [mutasiForm, setMutasiForm] = useState({ rawMaterialId: "", type: "in" as "in" | "out", quantity: 1, description: "" });

  if (currentUser?.role !== "admin") {
    return <div className="p-6 text-center text-gray-500">Akses khusus Admin.</div>;
  }

  // Calculate current stock per raw material
  const currentStocks = useMemo(() => {
    const stocks: Record<string, number> = {};
    rawMaterials.forEach(rm => stocks[rm.id] = rm.currentStock);
    return stocks;
  }, [rawMaterials]);

  // Handlers for Raw Material CRUD
  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!materialForm.name || materialForm.minStock < 0) return;

    try {
      if (isEditModalOpen) {
        await updateRawMaterial(materialForm.id, {
          name: materialForm.name,
          unit: materialForm.unit,
          minStock: materialForm.minStock,
          currentStock: Math.max(0, Number(materialForm.currentStock) || 0),
          barcode: materialForm.barcode.trim() ? materialForm.barcode.trim().toUpperCase() : undefined
        });
        showSuccess("Tersimpan!", "Bahan baku berhasil diperbarui.");
        setIsEditModalOpen(false);
      } else {
        await addRawMaterial({
          name: materialForm.name,
          unit: materialForm.unit,
          minStock: materialForm.minStock,
          currentStock: Math.max(0, Number(materialForm.currentStock) || 0),
          barcode: materialForm.barcode.trim() ? materialForm.barcode.trim().toUpperCase() : undefined
        });
        showSuccess("Ditambahkan!", "Bahan baku baru berhasil ditambahkan.");
        setIsAddModalOpen(false);
      }
      setMaterialForm({ id: "", name: "", unit: "kg", minStock: 10, currentStock: 0, barcode: "" });
    } catch (err: any) {
      showError("Gagal Menyimpan", err.message);
    }
  };

  const handleDeleteMaterial = async (id: string, name: string) => {
    const isConfirmed = await confirmAction("Hapus Bahan Baku?", `Apakah Anda yakin ingin menghapus ${name}?`);
    if (isConfirmed) {
      try {
        await deleteRawMaterial(id);
        showSuccess("Terhapus", "Bahan baku telah dihapus.");
      } catch (err: any) {
        showError("Gagal Menghapus", err.message);
      }
    }
  };

  const openEdit = (rm: any) => {
    setMaterialForm({
      id: rm.id,
      name: rm.name,
      unit: rm.unit,
      minStock: rm.minStock,
      currentStock: Number(rm.currentStock) || 0,
      barcode: rm.barcode || ""
    });
    setIsEditModalOpen(true);
  };

  const handleScanBarcode = (code: string) => {
    const normalized = code.trim().toUpperCase();
    const matched = rawMaterials.find(
      rm => (rm.barcode || "").trim().toUpperCase() === normalized
    );
    if (!matched) {
      showError("Kode Tidak Ditemukan", `Bahan baku dengan kode "${normalized}" tidak ditemukan.`);
      return;
    }
    setBatchDraftMaterialId(matched.id);
    setBatchDraftQty(1);
    setIsScannerOpen(false);
    setIsBatchModalOpen(true);
  };

  const handleAddBatchItem = () => {
    if (!batchDraftMaterialId || batchDraftQty <= 0) return;
    setBatchItems(prev => {
      const existing = prev.find(i => i.rawMaterialId === batchDraftMaterialId);
      if (existing) {
        return prev.map(i =>
          i.rawMaterialId === batchDraftMaterialId
            ? { ...i, quantity: Number((i.quantity + batchDraftQty).toFixed(2)) }
            : i
        );
      }
      return [...prev, { rawMaterialId: batchDraftMaterialId, quantity: batchDraftQty }];
    });
    setBatchDraftMaterialId("");
    setBatchDraftQty(1);
  };

  const handleSaveBatch = async () => {
    if (batchItems.length === 0) return;
    if (batchType === "out") {
      for (const item of batchItems) {
        const stock = currentStocks[item.rawMaterialId] || 0;
        if (item.quantity > stock) {
          const rm = rawMaterials.find(r => r.id === item.rawMaterialId);
          showError("Stok Tidak Cukup!", `${rm?.name} hanya tersedia ${stock} ${rm?.unit}.`);
          return;
        }
      }
    }

    setIsSavingBatch(true);
    try {
      const today = format(new Date(), "yyyy-MM-dd");
      for (const item of batchItems) {
        await addRawMaterialLog({
          date: today,
          rawMaterialId: item.rawMaterialId,
          type: batchType,
          quantity: item.quantity,
          description: batchDescription || (batchType === "in" ? "Batch Scan Barang Masuk" : "Batch Scan Pemakaian")
        });
      }
      showSuccess("Batch Tersimpan!", `${batchItems.length} item bahan baku berhasil diproses.`);
      setBatchItems([]);
      setBatchDescription("");
      setIsBatchModalOpen(false);
    } catch (err: any) {
      showError("Gagal Menyimpan Batch", err.message);
    } finally {
      setIsSavingBatch(false);
    }
  };

  // Handler for Mutasi
  const handleMutasi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mutasiForm.rawMaterialId || mutasiForm.quantity <= 0) return;

    const stock = currentStocks[mutasiForm.rawMaterialId] || 0;
    if (mutasiForm.type === "out" && mutasiForm.quantity > stock) {
      showError("Stok Tidak Cukup!", `Hanya tersedia ${stock} ${rawMaterials.find(rm => rm.id === mutasiForm.rawMaterialId)?.unit} di gudang.`);
      return;
    }

    try {
      await addRawMaterialLog({
        date: format(new Date(), "yyyy-MM-dd"),
        rawMaterialId: mutasiForm.rawMaterialId,
        type: mutasiForm.type,
        quantity: mutasiForm.quantity,
        description: mutasiForm.description || (mutasiForm.type === "in" ? "Pembelian/Stok Masuk" : "Pemakaian Produksi")
      });
      
      showSuccess("Berhasil!", `Stok bahan baku berhasil di${mutasiForm.type === "in" ? "tambah" : "kurangi"}.`);
      setIsMutasiModalOpen(false);
      setMutasiForm({ rawMaterialId: "", type: "in", quantity: 1, description: "" });
    } catch (err: any) {
      showError("Gagal Menyimpan Mutasi", err.message);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-gray-800 tracking-tight uppercase flex items-center gap-2">
            <Box className="text-primary" size={32} /> Bahan Baku
          </h2>
          <p className="text-gray-500 font-medium mt-1">Kelola stok inventaris bahan baku dapur.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setIsBatchModalOpen(true);
              setIsScannerOpen(true);
            }}
            className="bg-gray-800 hover:bg-gray-900 text-white px-4 py-3 rounded-xl font-bold shadow-sm flex items-center gap-2 transition-transform active:scale-95 text-sm"
          >
            <Camera size={18} /> Scan QR (Batch)
          </button>
          <button 
            onClick={() => { setMutasiForm({...mutasiForm, type: "out"}); setIsMutasiModalOpen(true); }}
            className="bg-white hover:bg-red-50 text-red-600 border border-red-200 px-4 py-3 rounded-xl font-bold shadow-sm flex items-center gap-2 transition-transform active:scale-95 text-sm"
          >
            <ArrowUpFromLine size={18} /> Lapor Pemakaian
          </button>
          <button 
            onClick={() => { setMutasiForm({...mutasiForm, type: "in"}); setIsMutasiModalOpen(true); }}
            className="bg-primary hover:bg-primary/90 text-white px-4 py-3 rounded-xl font-bold shadow-md shadow-primary/20 flex items-center gap-2 transition-transform active:scale-95 text-sm"
          >
            <ArrowDownToLine size={18} /> Barang Masuk
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        <button 
          onClick={() => setActiveTab("stok")}
          className={`px-6 py-3 font-bold text-sm border-b-2 transition-colors ${activeTab === "stok" ? "border-primary text-primary" : "border-transparent text-gray-400 hover:text-gray-600"}`}
        >
          Sisa Stok
        </button>
        <button 
          onClick={() => setActiveTab("log")}
          className={`px-6 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 ${activeTab === "log" ? "border-primary text-primary" : "border-transparent text-gray-400 hover:text-gray-600"}`}
        >
          <History size={16} /> Riwayat Mutasi
        </button>
      </div>

      {activeTab === "stok" && (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50/50 flex justify-end">
            <button 
              onClick={() => { setMaterialForm({ id: "", name: "", unit: "kg", minStock: 10, currentStock: 0, barcode: "" }); setIsAddModalOpen(true); }}
              className="bg-gray-800 hover:bg-gray-900 text-white px-4 py-2 rounded-lg font-bold flex items-center gap-2 text-sm shadow-sm"
            >
              <Plus size={16} /> Tambah Item Baru
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[500px]">
              <thead>
                <tr className="bg-gray-50/50 border-b border-gray-100 text-gray-500 font-montserrat text-sm">
                  <th className="p-4 font-semibold">Nama Bahan Baku</th>
                  <th className="p-4 font-semibold text-center">Batas Aman</th>
                  <th className="p-4 font-semibold text-right">Sisa Stok</th>
                  <th className="p-4 font-semibold text-center w-24">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rawMaterials.map(rm => {
                  const stock = currentStocks[rm.id] || 0;
                  const isLow = stock <= rm.minStock;
                  return (
                    <tr key={rm.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="p-4">
                        <p className="font-bold text-gray-800">{rm.name}</p>
                        {rm.barcode && (
                          <p className="text-[11px] font-mono font-bold text-gray-400 mt-0.5">{rm.barcode}</p>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        <span className="text-gray-500 font-medium text-sm">{rm.minStock} {rm.unit}</span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isLow && <AlertCircle size={16} className="text-red-500 animate-pulse" />}
                          <span className={`text-lg font-black ${isLow ? 'text-red-500' : 'text-green-600'}`}>
                            {stock} <span className="text-sm font-bold text-gray-400">{rm.unit}</span>
                          </span>
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!rm.barcode) {
                                showError("Barcode Belum Ada", "Jalankan SQL migration backfill terlebih dahulu untuk mengisi kode BBK-xxx.");
                                return;
                              }
                              setQrMaterial(rm);
                            }}
                            title="Lihat QR Code"
                            className="p-2 text-primary hover:bg-primary/10 rounded-lg transition-colors"
                          >
                            <QrCode size={16} />
                          </button>
                          <button onClick={() => openEdit(rm)} className="p-2 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"><Edit size={16}/></button>
                          <button onClick={() => handleDeleteMaterial(rm.id, rm.name)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={16}/></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {rawMaterials.length === 0 && (
                  <tr><td colSpan={4} className="p-8 text-center text-gray-400">Belum ada data bahan baku.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "log" && (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[500px]">
              <thead>
                <tr className="bg-gray-50/50 border-b border-gray-100 text-gray-500 font-montserrat text-sm">
                  <th className="p-4 font-semibold">Tanggal</th>
                  <th className="p-4 font-semibold">Bahan Baku</th>
                  <th className="p-4 font-semibold text-center">Tipe</th>
                  <th className="p-4 font-semibold text-right">Jumlah</th>
                  <th className="p-4 font-semibold">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rawMaterialLogs.map(log => {
                  const rm = rawMaterials.find(r => r.id === log.rawMaterialId);
                  const isIn = log.type === "in";
                  return (
                    <tr key={log.id} className="hover:bg-gray-50/50 transition-colors text-sm">
                      <td className="p-4 text-gray-500 font-medium">{log.date}</td>
                      <td className="p-4 font-bold text-gray-800">{rm?.name}</td>
                      <td className="p-4 text-center">
                        <div className={`inline-flex items-center justify-center p-1.5 rounded-lg ${isIn ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                          {isIn ? <ArrowDownToLine size={16} /> : <ArrowUpFromLine size={16} />}
                        </div>
                      </td>
                      <td className={`p-4 text-right font-black ${isIn ? 'text-green-600' : 'text-red-600'}`}>
                        {isIn ? '+' : '-'}{log.quantity} <span className="text-xs font-bold text-gray-400">{rm?.unit}</span>
                      </td>
                      <td className="p-4 text-gray-600">{log.description}</td>
                    </tr>
                  );
                })}
                {rawMaterialLogs.length === 0 && (
                  <tr><td colSpan={5} className="p-8 text-center text-gray-400">Belum ada riwayat mutasi bahan baku.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Item Modal */}
      {(isAddModalOpen || isEditModalOpen) && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <Box size={20} className="text-gray-500"/> {isEditModalOpen ? "Edit Bahan Baku" : "Tambah Bahan Baku"}
              </h3>
            </div>
            <form onSubmit={handleSaveMaterial} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Nama Bahan</label>
                <input 
                  type="text" required value={materialForm.name} onChange={e => setMaterialForm({...materialForm, name: e.target.value})}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Kode Barcode / QR <span className="text-xs font-normal text-gray-400">(Opsional)</span>
                </label>
                <input
                  type="text"
                  value={materialForm.barcode}
                  onChange={e => setMaterialForm({ ...materialForm, barcode: e.target.value })}
                  placeholder="Kosongkan untuk otomatis (BBK-xxx)"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-mono font-bold uppercase"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Satuan</label>
                  <select 
                    value={materialForm.unit} onChange={e => setMaterialForm({...materialForm, unit: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium"
                  >
                    <option value="kg">Kilogram (Kg)</option>
                    <option value="gr">Gram (gr)</option>
                    <option value="liter">Liter (L)</option>
                    <option value="ml">Mililiter (ml)</option>
                    <option value="pcs">Pcs</option>
                    <option value="pack">Pack</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Batas Minimum</label>
                  <input 
                    type="number" min="0" required value={materialForm.minStock === 0 ? '' : materialForm.minStock} onChange={e => setMaterialForm({...materialForm, minStock: e.target.value === '' ? 0 : parseInt(e.target.value) || 0})}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium font-inter"
                  />
                </div>
              </div>
              {isEditModalOpen && (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Jumlah / Stok Saat Ini</label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={materialForm.currentStock}
                      onChange={e =>
                        setMaterialForm({
                          ...materialForm,
                          currentStock: e.target.value === "" ? 0 : parseFloat(e.target.value) || 0
                        })
                      }
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-bold font-inter pr-16"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400 uppercase">
                      {materialForm.unit}
                    </span>
                  </div>
                </div>
              )}
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => { setIsAddModalOpen(false); setIsEditModalOpen(false); }} className="flex-1 py-3 text-gray-500 font-bold hover:bg-gray-100 rounded-xl transition-colors">Batal</button>
                <button type="submit" className="flex-1 py-3 bg-gray-800 text-white font-bold rounded-xl hover:bg-gray-900 shadow-md transition-transform active:scale-95">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mutasi Modal */}
      {isMutasiModalOpen && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className={`px-6 py-4 border-b border-gray-100 bg-gray-50/50 border-t-4 ${mutasiForm.type === 'in' ? 'border-t-green-500' : 'border-t-red-500'}`}>
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                {mutasiForm.type === 'in' ? <ArrowDownToLine size={20} className="text-green-500"/> : <ArrowUpFromLine size={20} className="text-red-500"/>} 
                {mutasiForm.type === 'in' ? "Input Barang Masuk" : "Lapor Pemakaian"}
              </h3>
            </div>
            <form onSubmit={handleMutasi} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Bahan Baku</label>
                <select 
                  required value={mutasiForm.rawMaterialId} onChange={e => setMutasiForm({...mutasiForm, rawMaterialId: e.target.value})}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium"
                >
                  <option value="">-- Pilih Bahan --</option>
                  {rawMaterials.map(rm => (
                    <option key={rm.id} value={rm.id}>{rm.name} (Sisa: {currentStocks[rm.id] || 0} {rm.unit})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Jumlah</label>
                <div className="relative">
                  <input 
                    type="number" min="0.01" step="0.01" required value={mutasiForm.quantity === 0 ? '' : mutasiForm.quantity} onChange={e => setMutasiForm({...mutasiForm, quantity: e.target.value === '' ? 0 : parseFloat(e.target.value) || 0})}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium font-inter pr-16"
                  />
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400">
                    {rawMaterials.find(rm => rm.id === mutasiForm.rawMaterialId)?.unit || "Unit"}
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Keterangan</label>
                <input 
                  type="text" value={mutasiForm.description} onChange={e => setMutasiForm({...mutasiForm, description: e.target.value})}
                  placeholder={mutasiForm.type === 'in' ? "Misal: Beli di supplier A" : "Misal: Dipakai untuk batch pagi"}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setIsMutasiModalOpen(false)} className="flex-1 py-3 text-gray-500 font-bold hover:bg-gray-100 rounded-xl transition-colors">Batal</button>
                <button type="submit" className={`flex-1 py-3 text-white font-bold rounded-xl shadow-md transition-transform active:scale-95 ${mutasiForm.type === 'in' ? 'bg-primary hover:bg-primary/90' : 'bg-red-500 hover:bg-red-600'}`}>
                  Simpan Mutasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch QR Scan Modal */}
      {isBatchModalOpen && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <QrCode size={20} className="text-primary" /> Mutasi Batch (Scan QR)
              </h3>
              <button type="button" onClick={() => setIsBatchModalOpen(false)} className="text-gray-400 hover:text-red-500 p-1 rounded-lg">
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="flex bg-gray-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setBatchType("in")}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${batchType === "in" ? "bg-white text-green-600 shadow-sm" : "text-gray-500"}`}
                >
                  Barang Masuk (+)
                </button>
                <button
                  type="button"
                  onClick={() => setBatchType("out")}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${batchType === "out" ? "bg-white text-red-600 shadow-sm" : "text-gray-500"}`}
                >
                  Pemakaian (-)
                </button>
              </div>

              <div className="flex gap-2">
                <select
                  value={batchDraftMaterialId}
                  onChange={e => setBatchDraftMaterialId(e.target.value)}
                  className="flex-1 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/50"
                >
                  <option value="">-- Pilih / Scan Bahan --</option>
                  {rawMaterials.map(rm => (
                    <option key={rm.id} value={rm.id}>
                      {rm.barcode ? `[${rm.barcode}] ` : ""}{rm.name} ({currentStocks[rm.id] || 0} {rm.unit})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setIsScannerOpen(true)}
                  className="px-3.5 py-2.5 bg-gray-800 hover:bg-gray-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  <Camera size={16} /> Scan
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={batchDraftQty === 0 ? "" : batchDraftQty}
                  onChange={e => setBatchDraftQty(e.target.value === "" ? 0 : parseFloat(e.target.value) || 0)}
                  placeholder="Qty"
                  className="w-28 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-center outline-none focus:ring-2 focus:ring-primary/50"
                />
                <button
                  type="button"
                  onClick={handleAddBatchItem}
                  disabled={!batchDraftMaterialId || batchDraftQty <= 0}
                  className="flex-1 py-2.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-sm font-bold disabled:opacity-40 transition-colors"
                >
                  + Tambah ke Daftar
                </button>
              </div>

              <input
                type="text"
                value={batchDescription}
                onChange={e => setBatchDescription(e.target.value)}
                placeholder="Keterangan batch (opsional)..."
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
              />

              <div className="border border-gray-100 rounded-2xl overflow-hidden">
                <div className="bg-gray-50 px-4 py-2 text-[11px] font-bold text-gray-500 uppercase flex justify-between">
                  <span>Daftar Mutasi</span>
                  <span>{batchItems.length} Item</span>
                </div>
                <div className="divide-y divide-gray-50 max-h-48 overflow-y-auto">
                  {batchItems.length > 0 ? batchItems.map(item => {
                    const rm = rawMaterials.find(r => r.id === item.rawMaterialId);
                    return (
                      <div key={item.rawMaterialId} className="px-4 py-2.5 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-bold text-gray-800">{rm?.name}</p>
                          <p className="text-[11px] font-mono text-gray-400">{rm?.barcode}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`font-black ${batchType === "in" ? "text-green-600" : "text-red-600"}`}>
                            {batchType === "in" ? "+" : "-"}{item.quantity} {rm?.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => setBatchItems(prev => prev.filter(i => i.rawMaterialId !== item.rawMaterialId))}
                            className="text-gray-400 hover:text-red-500"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  }) : (
                    <div className="p-6 text-center text-xs text-gray-400 italic">
                      Belum ada item. Scan QR atau pilih bahan lalu tambah ke daftar.
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-gray-100 flex gap-3">
              <button
                type="button"
                onClick={() => setIsBatchModalOpen(false)}
                className="flex-1 py-3 text-gray-500 font-bold hover:bg-gray-100 rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveBatch}
                disabled={batchItems.length === 0 || isSavingBatch}
                className={`flex-1 py-3 text-white font-bold rounded-xl shadow-md disabled:opacity-50 ${batchType === "in" ? "bg-primary hover:bg-primary/90" : "bg-red-500 hover:bg-red-600"}`}
              >
                {isSavingBatch ? "Menyimpan..." : `Simpan Semua (${batchItems.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Label Modal */}
      <QrLabelModal
        isOpen={!!qrMaterial}
        onClose={() => setQrMaterial(null)}
        code={qrMaterial?.barcode || ""}
        name={qrMaterial?.name || ""}
        subtitle={qrMaterial ? `Bahan Baku • ${qrMaterial.unit}` : "Bahan Baku"}
      />

      {/* QR Camera Scanner Modal */}
      <QrScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={handleScanBarcode}
        title="Scan QR Bahan Baku"
        hint="Arahkan kamera ke stiker QR Bahan Baku (BBK-xxx)"
      />
    </div>
  );
}
