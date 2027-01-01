"use client";

import React, { useState, useMemo } from "react";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { Package, Plus, History, TrendingUp, TrendingDown, Camera, QrCode, X, Trash2, Edit } from "lucide-react";
import { format } from "date-fns";
import { showSuccess, confirmAction, showError } from "../utils/alert";
import QrScannerModal from "../components/QrScannerModal";

export default function GlobalStockPage() {
  const { products, stocks, globalStockLogs, addGlobalStockLog, updateStock } = useData();
  const { currentUser } = useAuth();

  const [activeTab, setActiveTab] = useState<"stok" | "log">("stok");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({ productId: "", quantity: 1, description: "Hasil Produksi Dapur" });
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [batchDescription, setBatchDescription] = useState("Hasil Produksi Dapur (Scan QR)");
  const [batchDraftProductId, setBatchDraftProductId] = useState("");
  const [batchDraftQty, setBatchDraftQty] = useState<number>(1);
  const [batchItems, setBatchItems] = useState<{ productId: string; quantity: number }[]>([]);
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const [editingStockProduct, setEditingStockProduct] = useState<{ id: string; name: string; barcode?: string } | null>(null);
  const [editStockQty, setEditStockQty] = useState<string>("0");
  const [isUpdatingStock, setIsUpdatingStock] = useState(false);

  const activeCategories = useMemo(() => {
    return Array.from(
      new Set(
        products
          .filter(p => p.isActive)
          .map(p => p.category)
          .filter(Boolean)
      )
    ) as string[];
  }, [products]);

  const filteredProductsByCategory = useMemo(() => {
    if (!selectedCategory) return [];
    return products.filter(p => p.isActive && p.category === selectedCategory);
  }, [products, selectedCategory]);

  if (currentUser?.role !== "admin") {
    return <div className="p-6 text-center text-gray-500">Akses khusus Admin.</div>;
  }

  // Calculate current global stock per product using 'stocks' directly
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const globalStocks = useMemo(() => {
    const stocksMap: Record<string, number> = {};
    products.forEach(p => stocksMap[p.id] = 0);
    stocks.forEach(s => stocksMap[s.productId] = s.quantityActual);
    return stocksMap;
  }, [stocks, products]);

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.productId || addForm.quantity <= 0) return;

    const product = products.find(p => p.id === addForm.productId);
    const confirmed = await confirmAction(
      "Tambah Stok Produksi?",
      `Tambahkan ${addForm.quantity} pcs ${product?.name} ke Gudang Pusat?`
    );

    if (confirmed) {
      try {
        await addGlobalStockLog({
          date: format(new Date(), "yyyy-MM-dd"),
          productId: addForm.productId,
          type: "in",
          quantity: addForm.quantity,
          description: addForm.description
        });
        showSuccess("Stok Ditambahkan!", "Stok Gudang Pusat berhasil diperbarui.");
        setIsAddModalOpen(false);
        setAddForm({ productId: "", quantity: 1, description: "Hasil Produksi Dapur" });
        setSelectedCategory("");
      } catch (err: any) {
        showError("Gagal Menambah Stok", err.message);
      }
    }
  };

  const handleScanBarcode = (code: string) => {
    const normalized = code.trim().toUpperCase();
    const matched = products.find(
      p => (p.barcode || "").trim().toUpperCase() === normalized
    );
    if (!matched) {
      showError("Kode Tidak Ditemukan", `Produk dengan kode "${normalized}" tidak ditemukan.`);
      return;
    }
    setBatchDraftProductId(matched.id);
    setBatchDraftQty(1);
    setIsScannerOpen(false);
    setIsBatchModalOpen(true);
  };

  const handleAddBatchItem = () => {
    if (!batchDraftProductId || batchDraftQty <= 0) return;
    setBatchItems(prev => {
      const existing = prev.find(i => i.productId === batchDraftProductId);
      if (existing) {
        return prev.map(i =>
          i.productId === batchDraftProductId
            ? { ...i, quantity: i.quantity + batchDraftQty }
            : i
        );
      }
      return [...prev, { productId: batchDraftProductId, quantity: batchDraftQty }];
    });
    setBatchDraftProductId("");
    setBatchDraftQty(1);
  };

  const handleSaveBatch = async () => {
    if (batchItems.length === 0) return;
    setIsSavingBatch(true);
    try {
      const dateStr = format(new Date(), "yyyy-MM-dd");
      for (const item of batchItems) {
        await addGlobalStockLog({
          date: dateStr,
          productId: item.productId,
          type: "in",
          quantity: item.quantity,
          description: batchDescription || "Hasil Produksi Dapur (Scan QR)"
        });
      }
      showSuccess("Batch Tersimpan!", `${batchItems.length} produk berhasil ditambahkan ke Gudang Pusat.`);
      setBatchItems([]);
      setIsBatchModalOpen(false);
    } catch (err: any) {
      showError("Gagal Menyimpan Batch", err.message);
    } finally {
      setIsSavingBatch(false);
    }
  };

  const openEditStock = (product: { id: string; name: string; barcode?: string }, currentQty: number) => {
    setEditingStockProduct(product);
    setEditStockQty(currentQty.toString());
  };

  const handleSaveEditStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStockProduct) return;
    const parsedQty = editStockQty === "" ? 0 : Math.max(0, parseInt(editStockQty, 10) || 0);
    setIsUpdatingStock(true);
    try {
      await updateStock(editingStockProduct.id, parsedQty);
      showSuccess("Stok Diperbarui!", `Stok ${editingStockProduct.name} sekarang ${parsedQty} pcs.`);
      setEditingStockProduct(null);
    } catch (err: any) {
      showError("Gagal Memperbarui Stok", err?.message || "Terjadi kesalahan saat menyimpan perubahan stok.");
    } finally {
      setIsUpdatingStock(false);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-gray-800 tracking-tight uppercase flex items-center gap-2">
            <Package className="text-primary" size={32} /> Stok Global (Gudang)
          </h2>
          <p className="text-gray-500 font-medium mt-1">Stok Siap Jual per Hari Ini: <span className="font-bold text-gray-800">{todayStr}</span></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setIsBatchModalOpen(true);
              setIsScannerOpen(true);
            }}
            className="bg-gray-800 hover:bg-gray-900 text-white px-5 py-3 rounded-xl font-bold shadow-sm flex items-center gap-2 transition-transform active:scale-95 text-sm"
          >
            <Camera size={18} /> Scan QR (Batch)
          </button>
          <button 
            onClick={() => {
              setIsAddModalOpen(true);
              setSelectedCategory("");
            }}
            className="bg-primary hover:bg-primary/90 text-white px-6 py-3 rounded-xl font-bold shadow-md shadow-primary/20 flex items-center gap-2 transition-transform active:scale-95 text-sm"
          >
            <Plus size={20} /> Tambah Produksi Dapur
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        <button 
          onClick={() => setActiveTab("stok")}
          className={`px-6 py-3 font-bold text-sm border-b-2 transition-colors ${activeTab === "stok" ? "border-primary text-primary" : "border-transparent text-gray-400 hover:text-gray-600"}`}
        >
          Sisa Stok Saat Ini
        </button>
        <button 
          onClick={() => setActiveTab("log")}
          className={`px-6 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 ${activeTab === "log" ? "border-primary text-primary" : "border-transparent text-gray-400 hover:text-gray-600"}`}
        >
          <History size={16} /> Riwayat Aktivitas
        </button>
      </div>

      {activeTab === "stok" && (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/50 border-b border-gray-100 text-gray-500 font-montserrat text-sm">
                  <th className="p-4 font-semibold">Produk</th>
                  <th className="p-4 font-semibold">Kategori</th>
                  <th className="p-4 font-semibold text-right">Stok Gudang (Pcs)</th>
                  <th className="p-4 font-semibold text-center w-24">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {products.map(product => {
                  const stock = globalStocks[product.id] || 0;
                  return (
                    <tr key={product.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                            {product.imageUrl ? <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" /> : <Package size={20} className="text-gray-400" />}
                          </div>
                          <div>
                            <p className="font-bold text-gray-800">{product.name}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              {product.barcode && (
                                <span className="text-[10px] font-mono font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded">{product.barcode}</span>
                              )}
                              <p className="text-xs text-gray-400 truncate max-w-[200px]">{product.description}</p>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">{product.category || "Umum"}</span>
                      </td>
                      <td className="p-4 text-right">
                        <span className={`text-lg font-black ${stock > 20 ? 'text-green-600' : stock > 0 ? 'text-yellow-500' : 'text-red-500'}`}>
                          {stock}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <button
                          type="button"
                          onClick={() => openEditStock(product, stock)}
                          title="Edit Stok Saat Ini"
                          className="p-2 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <Edit size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "log" && (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/50 border-b border-gray-100 text-gray-500 font-montserrat text-sm">
                  <th className="p-4 font-semibold">Tanggal</th>
                  <th className="p-4 font-semibold">Produk</th>
                  <th className="p-4 font-semibold text-center">Tipe</th>
                  <th className="p-4 font-semibold text-right">Jumlah</th>
                  <th className="p-4 font-semibold">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {globalStockLogs.map(log => {
                  const product = products.find(p => p.id === log.productId);
                  const isIn = log.type === "in";
                  const isPending = log.date > todayStr;
                  return (
                    <tr key={log.id} className="hover:bg-gray-50/50 transition-colors text-sm">
                      <td className="p-4 text-gray-500 font-medium flex items-center gap-2">
                        {log.date}
                        {isPending && <span className="text-[10px] bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full font-bold">BESOK / PENDING</span>}
                      </td>
                      <td className="p-4 font-bold text-gray-800">{product?.name}</td>
                      <td className="p-4 text-center">
                        <div className={`inline-flex items-center justify-center p-1.5 rounded-lg ${isIn ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                          {isIn ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                        </div>
                      </td>
                      <td className={`p-4 text-right font-black ${isIn ? 'text-green-600' : 'text-red-600'}`}>
                        {isIn ? '+' : '-'}{log.quantity}
                      </td>
                      <td className="p-4 text-gray-600">{log.description}</td>
                    </tr>
                  );
                })}
                {globalStockLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-gray-400">Belum ada riwayat aktivitas gudang.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <Plus size={20} className="text-primary"/> Tambah Stok Produksi
              </h3>
            </div>
            <form onSubmit={handleAddStock} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Kategori</label>
                <select 
                  value={selectedCategory}
                  onChange={e => {
                    setSelectedCategory(e.target.value);
                    setAddForm({...addForm, productId: ""});
                  }}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium capitalize"
                >
                  <option value="">-- Pilih Kategori --</option>
                  {activeCategories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Produk</label>
                <select 
                  required
                  disabled={!selectedCategory}
                  value={addForm.productId}
                  onChange={e => setAddForm({...addForm, productId: e.target.value})}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">
                    {selectedCategory ? "-- Pilih Produk --" : "-- Pilih Kategori Terlebih Dahulu --"}
                  </option>
                  {filteredProductsByCategory.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Jumlah (Pcs)</label>
                <input 
                  type="number" 
                  min="1"
                  required
                  value={addForm.quantity === 0 ? '' : addForm.quantity}
                  onChange={e => setAddForm({...addForm, quantity: e.target.value === '' ? 0 : parseInt(e.target.value) || 0})}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium font-inter"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Keterangan</label>
                <input 
                  type="text" 
                  required
                  value={addForm.description}
                  onChange={e => setAddForm({...addForm, description: e.target.value})}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-sm font-medium"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => { setIsAddModalOpen(false); setSelectedCategory(""); }} className="flex-1 py-3 text-gray-500 font-bold hover:bg-gray-100 rounded-xl transition-colors">Batal</button>
                <button type="submit" className="flex-1 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 shadow-md shadow-primary/20 transition-transform active:scale-95">Simpan Stok</button>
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
                <QrCode size={20} className="text-primary" /> Tambah Produksi Batch (Scan QR)
              </h3>
              <button type="button" onClick={() => setIsBatchModalOpen(false)} className="text-gray-400 hover:text-red-500 p-1 rounded-lg">
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="flex gap-2">
                <select
                  value={batchDraftProductId}
                  onChange={e => setBatchDraftProductId(e.target.value)}
                  className="flex-1 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/50"
                >
                  <option value="">-- Pilih / Scan Produk --</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.barcode ? `[${p.barcode}] ` : ""}{p.name}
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
                  min="1"
                  value={batchDraftQty === 0 ? "" : batchDraftQty}
                  onChange={e => setBatchDraftQty(e.target.value === "" ? 0 : parseInt(e.target.value, 10) || 0)}
                  placeholder="Qty (pcs)"
                  className="w-28 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-center outline-none focus:ring-2 focus:ring-primary/50"
                />
                <button
                  type="button"
                  onClick={handleAddBatchItem}
                  disabled={!batchDraftProductId || batchDraftQty <= 0}
                  className="flex-1 py-2.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-sm font-bold disabled:opacity-40 transition-colors"
                >
                  + Tambah ke Daftar
                </button>
              </div>

              <input
                type="text"
                value={batchDescription}
                onChange={e => setBatchDescription(e.target.value)}
                placeholder="Keterangan batch..."
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
              />

              <div className="border border-gray-100 rounded-2xl overflow-hidden">
                <div className="bg-gray-50 px-4 py-2 text-[11px] font-bold text-gray-500 uppercase flex justify-between">
                  <span>Daftar Produk Masuk</span>
                  <span>{batchItems.length} Produk</span>
                </div>
                <div className="divide-y divide-gray-50 max-h-48 overflow-y-auto">
                  {batchItems.length > 0 ? batchItems.map(item => {
                    const p = products.find(prod => prod.id === item.productId);
                    return (
                      <div key={item.productId} className="px-4 py-2.5 flex items-center justify-between text-sm">
                        <div>
                          <p className="font-bold text-gray-800">{p?.name}</p>
                          <p className="text-[11px] font-mono text-gray-400">{p?.barcode}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-black text-green-600">+{item.quantity} pcs</span>
                          <button
                            type="button"
                            onClick={() => setBatchItems(prev => prev.filter(i => i.productId !== item.productId))}
                            className="text-gray-400 hover:text-red-500"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  }) : (
                    <div className="p-6 text-center text-xs text-gray-400 italic">
                      Belum ada produk. Scan QR atau pilih produk lalu tambah ke daftar.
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
                className="flex-1 py-3 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl shadow-md disabled:opacity-50"
              >
                {isSavingBatch ? "Menyimpan..." : `Simpan Semua (${batchItems.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Current Stock Modal */}
      {editingStockProduct && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <Edit size={20} className="text-blue-500" /> Edit Stok Saat Ini
              </h3>
              <button type="button" onClick={() => setEditingStockProduct(null)} className="text-gray-400 hover:text-red-500 p-1 rounded-lg">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveEditStock} className="p-6 space-y-4">
              <div className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                <p className="text-sm font-bold text-gray-800">{editingStockProduct.name}</p>
                {editingStockProduct.barcode && (
                  <p className="text-[11px] font-mono font-bold text-primary mt-0.5">{editingStockProduct.barcode}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Stok Gudang Saat Ini (Pcs)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editStockQty}
                  onChange={e => setEditStockQty(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 outline-none text-base font-bold font-inter text-gray-800"
                  autoFocus
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStockProduct(null)}
                  className="flex-1 py-3 text-gray-500 font-bold hover:bg-gray-100 rounded-xl transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingStock}
                  className="flex-1 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 shadow-md shadow-primary/20 transition-transform active:scale-95 disabled:opacity-60"
                >
                  {isUpdatingStock ? "Menyimpan..." : "Simpan Stok"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Camera Scanner Modal */}
      <QrScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={handleScanBarcode}
        title="Scan QR Produk Jadi"
        hint="Arahkan kamera ke stiker QR Produk (PRD-xxx)"
      />
    </div>
  );
}
