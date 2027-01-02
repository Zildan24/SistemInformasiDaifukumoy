"use client";

import React, { createContext, useContext, useState, ReactNode, useEffect } from "react";
import { addDays, format } from "date-fns";
import { supabase } from "../../supabaseClient";
import { useAuth } from "./AuthContext";

// --- Types ---
export type Product = {
  id: string;
  name: string;
  price: number;
  description: string;
  imageUrl: string;
  category?: string;
  hpp?: number;
  prices?: Record<string, number>;
  isActive?: boolean;
  barcode?: string;
};

export type Pricing = {
  id: string;
  productId: string;
  channelId: string;
  locationId: string;
  price: number;
};

export type Stock = {
  id: string;
  productId: string;
  location: string;
  quantityActual: number;
  lastUpdated: string;
};

export type Transaction = {
  id: string;
  type: "income" | "expense";
  amount: number;
  category: string;
  date: string;
  description: string;
  locationId?: string;
  location?: string;
  createdAt?: string;
  isBackdated?: boolean;
  backdateReason?: string;
  batchId?: string;
};

export type PreOrder = {
  id: string;
  resellerId: string;
  resellerName: string;
  resellerPhone?: string;
  productId: string;
  quantity: number;
  pickupDate: string;
  adminNotes?: string;
  status: "menunggu pembayaran" | "pesanan diterima" | "sedang dibuat" | "siap diambil" | "selesai" | "gagal";
  createdAt: string;
  snapToken?: string | null;
};

export type ProductionLog = { id: string; date: string; productId: string; morningProduction: number; soldQuantity: number; realWaste?: number; reusableWaste?: number; canal?: string; subLocation?: string; hppSnapshot?: number; priceSnapshot?: number; createdAt?: string; isBackdated?: boolean; backdateReason?: string; batchId?: string; };
export type GlobalStockLog = { id: string; date: string; productId: string; type: "in" | "out"; quantity: number; description: string; createdAt?: string; isBackdated?: boolean; backdateReason?: string; affectsCurrentStock?: boolean; };
export type StockTransfer = { id: string; date: string; productId: string; quantity: number; destination: string; createdAt?: string; isBackdated?: boolean; backdateReason?: string; affectsCurrentStock?: boolean; };
export type RawMaterial = { id: string; name: string; unit: string; minStock: number; currentStock: number; barcode?: string; };
export type RawMaterialLog = { id: string; rawMaterialId: string; date: string; type: "in" | "out"; quantity: number; description: string; };
export type Channel = { id: string; name: string; description: string; status: "active" | "inactive"; hasSubLocation: boolean; };
export type Location = { id: string; channelId: string; name: string; address: string; status: "active" | "inactive"; };
export type PromoBanner = { id: string; title: string; subtitle?: string; imageUrl: string; slideOrder: number; isActive: boolean; clickUrl?: string; };
export type ProductionPlan = { id?: string; target_date: string; product_id: string; channel_id: string; location_id?: string | null; avg_past_week_qty: number; target_production_qty: number; is_finalized: boolean; created_at?: string; };

type DataContextType = {
  products: Product[];
  stocks: Stock[];
  transactions: Transaction[];
  preOrders: PreOrder[];
  productionLogs: ProductionLog[];
  channels: Channel[];
  locations: Location[];
  pricings: Pricing[];
  globalStockLogs: GlobalStockLog[];
  stockTransfers: StockTransfer[];
  rawMaterials: RawMaterial[];
  rawMaterialLogs: RawMaterialLog[];
  productionPlans: ProductionPlan[];
  
  // Real Supabase methods
  addTransaction: (transaction: Omit<Transaction, "id">) => Promise<void>;
  updateTransaction: (id: string, updates: Partial<Pick<Transaction, "amount" | "category" | "description" | "locationId" | "location">>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  updateStock: (stockId: string, newQuantity: number) => Promise<void>;
  addPreOrder: (preOrder: Omit<PreOrder, "id" | "status" | "createdAt" | "snapToken"> & { status?: PreOrder["status"], snapToken?: string, createdAt?: string }) => Promise<PreOrder | null>;
  updatePreOrderStatus: (preOrderId: string, status: PreOrder["status"], adminNotes?: string, skipRefresh?: boolean) => Promise<void>;
  addProduct: (product: Omit<Product, "id">) => Promise<void>;
  updateProduct: (id: string, product: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<boolean>;
  
  addChannel: (channel: Omit<Channel, "id">) => Promise<void>;
  updateChannel: (id: string, channel: Partial<Channel>) => Promise<void>;
  deleteChannel: (id: string) => Promise<void>;
  
  addLocation: (location: Omit<Location, "id">) => Promise<void>;
  updateLocation: (id: string, location: Partial<Location>) => Promise<void>;
  deleteLocation: (id: string) => Promise<void>;

  addStockTransfer: (transfer: Omit<StockTransfer, "id">) => Promise<void>;
  
  addRawMaterial: (item: Omit<RawMaterial, "id">) => Promise<void>;
  updateRawMaterial: (id: string, item: Partial<RawMaterial>) => Promise<void>;
  deleteRawMaterial: (id: string) => Promise<void>;
  addRawMaterialLog: (log: Omit<RawMaterialLog, "id">) => Promise<void>;

  promoBanners: PromoBanner[];
  addPromoBanner: (banner: Omit<PromoBanner, "id">) => Promise<void>;
  updatePromoBanner: (id: string, banner: Partial<PromoBanner>) => Promise<void>;
  deletePromoBanner: (id: string) => Promise<void>;


  // User Profile methods
  fetchUserProfile: (userId: string, authProvider?: "google" | "manual") => Promise<any>;
  updateUserProfile: (userId: string, whatsapp: string) => Promise<void>;

  // Local/Mock methods for non-migrated features
  // Local/Mock methods for non-migrated features
  addGlobalStockLog: (log: Omit<GlobalStockLog, "id">) => void;
  saveOpname: (logId: string | undefined, date: string, productId: string, canal: string, subLocation: string, sold: number, realWaste: number, reusableWaste: number, assigned: number) => Promise<void>;
  saveOpnamesBatch: (batchData: any[]) => Promise<void>;
  updateOpnameItem: (params: {
    logId: string;
    sold: number;
    realWaste: number;
    reusableWaste: number;
  }) => Promise<void>;
  deleteOpnameSession: (date: string, canal: string, subLocation: string, batchId?: string) => Promise<void>;
  saveProductionPlans: (plans: Omit<ProductionPlan, "id" | "created_at">[]) => Promise<void>;
  refreshData: () => Promise<void>;
};

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider = ({ children }: { children: ReactNode }) => {
  const { setIsProfileComplete, setCurrentUser, currentUser } = useAuth();
  
  // States mapped to Supabase
  const [products, setProducts] = useState<Product[]>([]);
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [preOrders, setPreOrders] = useState<PreOrder[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [stockTransfers, setStockTransfers] = useState<StockTransfer[]>([]);
  const [promoBanners, setPromoBanners] = useState<PromoBanner[]>([]);
  
  // Local/Mock states for UI that isn't fully migrated yet
  const [productionLogs, setProductionLogs] = useState<ProductionLog[]>([]);
  const [pricings, setPricings] = useState<Pricing[]>([]);
  const [globalStockLogs, setGlobalStockLogs] = useState<GlobalStockLog[]>([]);
  const [rawMaterialLogs, setRawMaterialLogs] = useState<RawMaterialLog[]>([]);
  const [productionPlans, setProductionPlans] = useState<ProductionPlan[]>([]);

  // 1. Ambil Data (Read/Select) dari Supabase
  const refreshData = async () => {
    try {
      // Channels
      const { data: channelData } = await supabase.from('channels').select('*');
      if (channelData) {
        setChannels(channelData.map(c => ({
          id: c.id.toString(),
          name: c.name,
          description: c.description || '',
          status: c.status === 'Aktif' ? 'active' : 'inactive',
          hasSubLocation: c.require_sub_location
        })));
      }

      // Locations
      const { data: locationData } = await supabase.from('locations').select('*');
      if (locationData) {
        setLocations(locationData.map(l => ({
          id: l.id.toString(),
          channelId: l.channel_id.toString(),
          name: l.name,
          address: l.address || '',
          status: l.status === 'Aktif' ? 'active' : 'inactive'
        })));
      }

      // Products & Product Channel Prices
      const { data: productData } = await supabase.from('products').select('*').order('created_at', { ascending: false });
      const { data: priceData } = await supabase.from('product_channel_prices').select('*');
      
      if (productData) {
        setProducts(productData.map(p => {
          const prices: Record<string, number> = {};
          if (priceData) {
            priceData.filter(pr => pr.product_id === p.id).forEach(pr => {
              prices[pr.channel_id.toString()] = Number(pr.specific_price);
            });
          }
          return {
            id: p.id.toString(),
            name: p.name,
            price: Number(p.general_price),
            hpp: Number(p.hpp_modal),
            category: p.category || '',
            description: p.description || '',
            imageUrl: p.image_url || '',
            isActive: p.is_active,
            barcode: p.barcode || '',
            prices
          };
        }));
      }

      // Global Stocks
      const { data: stockData } = await supabase.from('global_stocks').select('*');
      if (stockData) {
        setStocks(stockData.map(s => ({
          id: s.product_id.toString(),
          productId: s.product_id.toString(),
          location: 'gudang',
          quantityActual: s.qty_gudang,
          lastUpdated: s.updated_at
        })));
      }

      // Stock Mutations
      const { data: mutData } = await supabase.from('stock_mutations').select('*, locations(name)').order('created_at', { ascending: false });
      if (mutData) {
        setGlobalStockLogs(mutData.map(m => ({
          id: m.id.toString(),
          date: m.transaction_date || m.created_at.split('T')[0],
          productId: m.product_id.toString(),
          type: m.type === 'Tambah Produksi' ? 'in' : 'out',
          quantity: m.qty,
          description: m.notes || '',
          createdAt: m.created_at,
          isBackdated: Boolean(m.is_backdated),
          backdateReason: m.backdate_reason || undefined,
          affectsCurrentStock: m.affects_current_stock !== false
        })));

        setStockTransfers(mutData.filter(m => m.type.startsWith('Kirim ke Cabang')).map(m => {
          let dest = m.locations?.name;
          if (!dest && m.notes) {
            if (m.notes.includes('Otomatisasi PO')) dest = m.notes.replace('Otomatisasi PO ', 'PO: ');
            else if (m.notes.includes('Transfer stok ke ')) dest = m.notes.replace('Transfer stok ke ', '');
          }
          return {
            id: m.id.toString(),
            date: m.transaction_date || m.created_at.split('T')[0],
            productId: m.product_id.toString(),
            quantity: m.qty,
            destination: dest || 'Cabang/Reseller',
            createdAt: m.created_at,
            isBackdated: Boolean(m.is_backdated),
            backdateReason: m.backdate_reason || undefined,
            affectsCurrentStock: m.affects_current_stock !== false
          };
        }));
      }

      // Transactions (Financial Records)
      const { data: trxData } = await supabase.from('financial_records').select('*, locations(name)').order('recorded_at', { ascending: false });
      if (trxData) {
        setTransactions(trxData.map(t => {
          let locName = t.locations?.name;
          if (!locName && t.notes) {
             if (t.notes.includes('Opname Stand ')) {
               locName = t.notes.split('Opname Stand ')[1];
             } else if (t.notes.includes('PO Reseller - ')) {
               locName = 'Reseller';
             }
          }
          return {
            id: t.id.toString(),
            type: t.type === 'Pemasukan' ? 'income' : 'expense',
            amount: Number(t.amount),
            category: t.category,
            date: t.transaction_date || t.recorded_at,
            description: t.notes || '',
            locationId: t.location_id?.toString(),
            location: locName,
            createdAt: t.created_at || t.recorded_at,
            isBackdated: Boolean(t.is_backdated),
            backdateReason: t.backdate_reason || undefined,
            batchId: t.batch_id || undefined
          };
        }));
      }

      // PreOrders (Join with Users to get Reseller Name)
      const { data: poData, error: poErr } = await supabase.from('pre_orders').select('*, users(name, phone_number)');
      if (poData && !poErr) {
        setPreOrders(poData.map(po => {
          let localStatus: PreOrder["status"] = "pesanan diterima";
          const dbStatus = po.status.toLowerCase();
          if (dbStatus === "menunggu pembayaran") localStatus = "menunggu pembayaran";
          else if (dbStatus === "sedang dibuat") localStatus = "sedang dibuat";
          else if (dbStatus === "siap diambil") localStatus = "siap diambil";
          else if (dbStatus === "selesai") localStatus = "selesai";
          else if (dbStatus === "gagal") localStatus = "gagal";

          return {
            id: po.id.toString(),
            resellerId: po.reseller_id,
            resellerName: po.users?.name || 'Unknown',
            resellerPhone: po.users?.phone_number || '',
            productId: po.product_id?.toString() || '',
            quantity: po.quantity || 0,
            pickupDate: po.pickup_date || '',
            adminNotes: po.admin_notes || '',
            status: localStatus,
            createdAt: po.created_at,
            snapToken: po.snap_token || null
          };
        }));
      } else if (poErr) {
        console.error("Gagal menarik data PO:", poErr);
      }

      // Raw Materials
      const { data: rmData } = await supabase.from('raw_materials').select('*');
      if (rmData) {
        setRawMaterials(rmData.map(rm => ({
          id: rm.id.toString(),
          name: rm.name,
          unit: rm.unit,
          minStock: rm.safety_stock,
          currentStock: rm.current_stock,
          barcode: rm.barcode || ''
        })));
      }

      // Raw Material Logs
      const { data: rmLogData } = await supabase.from('raw_material_mutations').select('*').order('created_at', { ascending: false });
      if (rmLogData) {
        setRawMaterialLogs(rmLogData.map(l => ({
          id: l.id.toString(),
          rawMaterialId: l.material_id.toString(),
          date: l.created_at.split('T')[0],
          type: l.type === 'Barang Masuk' ? 'in' : 'out',
          quantity: l.qty,
          description: l.notes || ''
        })));
      }

      // Stock Opnames (Production Logs)
      const { data: opnames } = await supabase.from('stock_opnames').select('*, channels(name), locations(name)');
      if (opnames) {
        setProductionLogs(opnames.map(op => ({
          id: op.id.toString(),
          date: op.transaction_date || op.date,
          productId: op.product_id.toString(),
          canal: op.channels?.name || '',
          subLocation: op.locations?.name || '',
          morningProduction: op.stock_assigned,
          soldQuantity: op.sold_qty,
          realWaste: op.real_waste,
          reusableWaste: op.reusable_waste,
          hppSnapshot: op.hpp_snapshot,
          priceSnapshot: op.price_snapshot,
          createdAt: op.created_at,
          isBackdated: Boolean(op.is_backdated),
          backdateReason: op.backdate_reason || undefined,
          batchId: op.batch_id || undefined
        })));
      }

      // Promo Banners
      const { data: bannerData } = await supabase.from('promo_banners').select('*').order('slide_order', { ascending: true });
      if (bannerData) {
        setPromoBanners(bannerData.map(b => ({
          id: b.id.toString(),
          title: b.title,
          subtitle: b.subtitle || undefined,
          imageUrl: b.image_url,
          slideOrder: b.slide_order,
          isActive: b.is_active,
          clickUrl: b.click_url || undefined
        })));
      }

      // Production Plans
      const { data: planData, error: planErr } = await supabase.from('production_plans').select('*');
      if (planData && !planErr) {
        setProductionPlans(planData.map(pl => ({
          id: pl.id?.toString(),
          target_date: pl.target_date,
          product_id: pl.product_id?.toString(),
          channel_id: pl.channel_id?.toString(),
          location_id: pl.location_id !== null && pl.location_id !== undefined ? pl.location_id.toString() : null,
          avg_past_week_qty: Number(pl.avg_past_week_qty || 0),
          target_production_qty: Number(pl.target_production_qty || 0),
          is_finalized: Boolean(pl.is_finalized),
          created_at: pl.created_at
        })));
      } else if (planErr) {
        console.error("Gagal menarik data rencana produksi:", planErr);
      }
    } catch (err) {
      console.error("Error refreshing data:", err);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  // --- CRUD Profil Tambahan ---
  const fetchUserProfile = async (userId: string, authProvider: "google" | "manual" = "manual") => {
    const { data, error } = await supabase.from('users').select('*').eq('id', userId).single();
    if (error) {
      console.error("Gagal menarik profil:", error.message);
      return null;
    }
    
    return {
      name: data.name,
      email: data.email, 
      whatsapp: data.phone_number
    };
  };

  const updateUserProfile = async (userId: string, whatsapp: string) => {
    const { data, error } = await supabase
      .from('users')
      .update({ phone_number: whatsapp })
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      alert("Gagal update profil: " + error.message);
      return;
    }

    if (data) {
      setIsProfileComplete(true);
      if (currentUser) {
        setCurrentUser({ ...currentUser, phone_number: whatsapp });
      }
    }
  };

  // --- CRUD Supabase Migrated ---
  
  // Channels
  const addChannel = async (channel: Omit<Channel, "id">) => {
    const { data, error } = await supabase.from('channels').insert([{
      name: channel.name,
      description: channel.description,
      require_sub_location: channel.hasSubLocation,
      status: channel.status === 'active' ? 'Aktif' : 'Nonaktif'
    }]).select().single();
    if (error) alert("Gagal menambah kanal: " + error.message);
    else if (data) {
      setChannels([...channels, {
        id: data.id.toString(),
        name: data.name,
        description: data.description || '',
        status: data.status === 'Aktif' ? 'active' : 'inactive',
        hasSubLocation: data.require_sub_location
      }]);
    }
  };
  
  const updateChannel = async (id: string, channel: Partial<Channel>) => {
     const payload: any = {};
     if (channel.name !== undefined) payload.name = channel.name;
     if (channel.description !== undefined) payload.description = channel.description;
     if (channel.hasSubLocation !== undefined) payload.require_sub_location = channel.hasSubLocation;
     if (channel.status !== undefined) payload.status = channel.status === 'active' ? 'Aktif' : 'Nonaktif';
     const { data, error } = await supabase.from('channels').update(payload).eq('id', id).select().single();
     if (error) alert("Gagal update kanal: " + error.message);
     else if (data) {
        setChannels(channels.map(c => c.id === id ? {
          ...c,
          name: data.name,
          description: data.description || '',
          status: data.status === 'Aktif' ? 'active' : 'inactive',
          hasSubLocation: data.require_sub_location
        } : c));
     }
  };
  
  const deleteChannel = async (id: string) => {
     const { error } = await supabase.from('channels').delete().eq('id', id);
     if (error) alert("Gagal hapus kanal: " + error.message);
     else {
       setChannels(channels.filter(c => c.id !== id));
       setLocations(locations.filter(l => l.channelId !== id));
     }
  };

  // Locations
  const addLocation = async (location: Omit<Location, "id">) => {
    const { data, error } = await supabase.from('locations').insert([{
      channel_id: parseInt(location.channelId),
      name: location.name,
      address: location.address,
      status: location.status === 'active' ? 'Aktif' : 'Nonaktif'
    }]).select().single();
    if (error) alert("Gagal menambah lokasi: " + error.message);
    else if (data) {
       setLocations([...locations, {
          id: data.id.toString(),
          channelId: data.channel_id.toString(),
          name: data.name,
          address: data.address || '',
          status: data.status === 'Aktif' ? 'active' : 'inactive'
       }]);
    }
  };
  
  const updateLocation = async (id: string, location: Partial<Location>) => {
    const payload: any = {};
    if (location.name !== undefined) payload.name = location.name;
    if (location.address !== undefined) payload.address = location.address;
    if (location.channelId !== undefined) payload.channel_id = parseInt(location.channelId);
    if (location.status !== undefined) payload.status = location.status === 'active' ? 'Aktif' : 'Nonaktif';
    const { data, error } = await supabase.from('locations').update(payload).eq('id', id).select().single();
    if (error) alert("Gagal update lokasi: " + error.message);
    else if (data) {
       setLocations(locations.map(l => l.id === id ? {
         ...l,
         name: data.name,
         address: data.address || '',
         channelId: data.channel_id.toString(),
         status: data.status === 'Aktif' ? 'active' : 'inactive'
       } : l));
    }
  };
  
  const deleteLocation = async (id: string) => {
    const { error } = await supabase.from('locations').delete().eq('id', id);
    if (error) alert("Gagal hapus lokasi: " + error.message);
    else {
       setLocations(locations.filter(l => l.id !== id));
    }
  };

  // Financial Records
  const addTransaction = async (t: Omit<Transaction, "id">) => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const transactionDate = t.date ? t.date.slice(0, 10) : todayStr;
    const isBackdated = t.isBackdated ?? transactionDate < todayStr;
    const backdateReason = isBackdated ? (t.backdateReason || "").trim() : "";

    if (transactionDate > todayStr) {
      throw new Error("Tanggal transaksi tidak boleh di masa depan.");
    }
    if (isBackdated && !backdateReason) {
      throw new Error("Alasan backdate wajib diisi untuk transaksi tanggal lampau.");
    }

    const { data, error } = await supabase.from('financial_records').insert([{
      type: t.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
      amount: t.amount,
      category: t.category,
      recorded_at: new Date().toISOString(),
      transaction_date: transactionDate,
      is_backdated: isBackdated,
      backdate_reason: isBackdated ? backdateReason : null,
      notes: t.description,
      location_id: t.locationId ? parseInt(t.locationId) : null,
      created_by: currentUser?.id
    }]).select().single();

    if (error) {
      alert("Gagal menambah transaksi: " + error.message);
      throw new Error(error.message);
    } else if (data) {
      const resolvedLocation =
        t.location ||
        (data.location_id ? locations.find(l => l.id === data.location_id.toString())?.name : undefined);
      setTransactions(prev => [{
        id: data.id.toString(),
        type: data.type === 'Pemasukan' ? 'income' : 'expense',
        amount: Number(data.amount),
        category: data.category,
        date: data.transaction_date || data.recorded_at,
        description: data.notes || '',
        locationId: data.location_id?.toString(),
        location: resolvedLocation,
        createdAt: data.created_at || data.recorded_at,
        isBackdated: Boolean(data.is_backdated ?? isBackdated),
        backdateReason: data.backdate_reason || (isBackdated ? backdateReason : undefined)
      }, ...prev]);
    }
  };

  const updateTransaction = async (
    id: string,
    updates: Partial<Pick<Transaction, "amount" | "category" | "description" | "locationId" | "location">>
  ) => {
    const existing = transactions.find(t => t.id === id);
    if (existing && existing.type === "income") {
      throw new Error("Transaksi pemasukan otomatis dari Opname terkunci dan tidak dapat diubah di halaman Keuangan.");
    }

    const payload: Record<string, any> = {};
    if (updates.amount !== undefined) payload.amount = updates.amount;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.description !== undefined) payload.notes = updates.description;
    if (updates.locationId !== undefined) {
      payload.location_id = updates.locationId ? parseInt(updates.locationId, 10) : null;
    }

    const { data, error } = await supabase
      .from('financial_records')
      .update(payload)
      .eq('id', parseInt(id, 10))
      .select()
      .single();

    if (error) {
      throw new Error("Gagal memperbarui transaksi: " + error.message);
    }

    if (data) {
      const resolvedLocation =
        updates.location !== undefined
          ? updates.location
          : data.location_id
          ? locations.find(l => l.id === data.location_id.toString())?.name
          : undefined;

      setTransactions(prev =>
        prev.map(t =>
          t.id === id
            ? {
                ...t,
                amount: Number(data.amount),
                category: data.category,
                description: data.notes || '',
                locationId: data.location_id?.toString(),
                location: resolvedLocation,
              }
            : t
        )
      );
    }
  };

  const deleteTransaction = async (id: string) => {
    const existing = transactions.find(t => t.id === id);
    if (existing && existing.type === "income") {
      throw new Error("Transaksi pemasukan otomatis dari Opname tidak dapat dihapus di Keuangan. Gunakan tombol Void Sesi di halaman Stock Opname.");
    }

    const { error } = await supabase
      .from('financial_records')
      .delete()
      .eq('id', parseInt(id, 10));

    if (error) {
      throw new Error("Gagal menghapus transaksi: " + error.message);
    }

    setTransactions(prev => prev.filter(t => t.id !== id));
  };

  // Global Stocks
  const updateStock = async (stockId: string, newQuantity: number) => {
    // stockId adalah productId
    const { data, error } = await supabase.from('global_stocks')
      .update({ qty_gudang: newQuantity, updated_at: new Date().toISOString() })
      .eq('product_id', stockId)
      .select().single();

    if (error) alert("Gagal update stok: " + error.message);
    else if (data) {
      setStocks(prev => prev.map(s => s.productId === stockId ? { 
        ...s, 
        quantityActual: data.qty_gudang, 
        lastUpdated: data.updated_at 
      } : s));
    }
  };

  const syncJITProductionPlanning = async () => {
    try {
      const tomorrowStr = format(addDays(new Date(), 1), "yyyy-MM-dd");
      
      const { data: channelData } = await supabase.from('channels').select('id').ilike('name', '%reseller%').single();
      if (!channelData) return;
      const resellerChannelId = channelData.id;

      // Get all products to initialize aggregates
      const { data: productsData } = await supabase.from('products').select('id');
      if (!productsData) return;

      // Query pre-orders for tomorrow
      const { data: pos, error: poErr } = await supabase.from('pre_orders')
        .select('product_id, quantity, status')
        .eq('pickup_date', tomorrowStr);
        
      if (poErr) {
        console.error("Error fetching preorders for JIT production planning:", poErr);
        return;
      }

      const aggregates: Record<number, number> = {};
      productsData.forEach(p => {
        aggregates[parseInt(p.id)] = 0;
      });

      if (pos) {
        pos.forEach(po => {
          const statusLower = po.status.toLowerCase();
          if (statusLower === 'pesanan diterima') {
            const pid = Number(po.product_id);
            aggregates[pid] = (aggregates[pid] || 0) + (po.quantity || 0);
          }
        });
      }

      // Delete existing reseller plans for tomorrow
      await supabase.from('production_plans').delete()
        .eq('target_date', tomorrowStr)
        .eq('channel_id', resellerChannelId)
        .is('location_id', null);

      // Insert new plans
      const plansToInsert = Object.keys(aggregates).map(pidStr => {
        const pid = Number(pidStr);
        return {
          target_date: tomorrowStr,
          product_id: pid,
          channel_id: resellerChannelId,
          location_id: null,
          avg_past_week_qty: 0,
          target_production_qty: aggregates[pid],
          is_finalized: false
        };
      });

      if (plansToInsert.length > 0) {
        await supabase.from('production_plans').insert(plansToInsert);
      }
    } catch (err) {
      console.error("Gagal sync JIT production plans:", err);
    }
  };

  // Pre Orders
  const addPreOrder = async (po: Omit<PreOrder, "id" | "status" | "createdAt" | "snapToken"> & { status?: PreOrder["status"], snapToken?: string, createdAt?: string }): Promise<PreOrder | null> => {
    let dbStatus = 'Pesanan Diterima';
    if (po.status === 'menunggu pembayaran') dbStatus = 'Menunggu Pembayaran';
    else if (po.status === 'sedang dibuat') dbStatus = 'Sedang Dibuat';
    else if (po.status === 'siap diambil') dbStatus = 'Siap Diambil';
    else if (po.status === 'selesai') dbStatus = 'Selesai';
    else if (po.status === 'gagal') dbStatus = 'Gagal';

    const payload: any = {
      reseller_id: po.resellerId,
      product_id: parseInt(po.productId),
      quantity: po.quantity,
      pickup_date: po.pickupDate,
      total_amount: (products.find(p => p.id === po.productId)?.price || 0) * po.quantity,
      status: dbStatus,
      snap_token: po.snapToken || null
    };
    if (po.createdAt) {
      payload.created_at = po.createdAt;
    }

    const { data, error } = await supabase.from('pre_orders').insert([payload]).select('*, users(name)').single();

    if (error) {
      alert("Gagal membuat PO (Pastikan Anda sudah menambah kolom product_id, quantity, & snap_token di Supabase!): " + error.message);
      throw new Error(error.message);
    } else if (data) {
      let localStatus: PreOrder["status"] = "pesanan diterima";
      const retStatus = data.status.toLowerCase();
      if (retStatus === "menunggu pembayaran") localStatus = "menunggu pembayaran";
      else if (retStatus === "sedang dibuat") localStatus = "sedang dibuat";
      else if (retStatus === "siap diambil") localStatus = "siap diambil";
      else if (retStatus === "selesai") localStatus = "selesai";
      else if (retStatus === "gagal") localStatus = "gagal";

      // 1. Automasi 1 & Rule 1: Menembak data ke production_plans & financial_records saat Pesanan Diterima
      if (data.status === 'Pesanan Diterima') {
        try {
          await supabase.from('financial_records').insert([{
            type: 'Pemasukan',
            category: 'Pre-Order Sales (Uang Muka/Kas)',
            amount: data.total_amount || (products.find(p => p.id === po.productId)?.price || 0) * po.quantity,
            recorded_at: data.created_at || new Date().toISOString(),
            notes: `Pemasukan Pre-Order Sales (Uang Muka/Kas) - PO #${data.id}`,
            created_by: currentUser?.id
          }]);
        } catch (finErr) {
          console.error("Gagal mencatat transaksi keuangan di addPreOrder:", finErr);
        }

        await syncJITProductionPlanning();
      }

      const newPo: PreOrder = {
        id: data.id.toString(),
        resellerId: data.reseller_id,
        resellerName: data.users?.name || 'Unknown',
        productId: data.product_id?.toString() || po.productId,
        quantity: data.quantity || po.quantity,
        pickupDate: data.pickup_date || po.pickupDate,
        status: localStatus,
        createdAt: data.created_at || po.createdAt || new Date().toISOString(),
        snapToken: data.snap_token || null
      };

      setPreOrders(prev => [newPo, ...prev]);
      return newPo;
    }
    return null;
  };

  const updatePreOrderStatus = async (poId: string, status: PreOrder["status"], adminNotes?: string, skipRefresh = false) => {
    let po = preOrders.find(p => p.id === poId);
    let wasFetchedFromDb = false;

    if (!po) {
      const { data: dbPo } = await supabase
        .from('pre_orders')
        .select('*, users(name)')
        .eq('id', parseInt(poId))
        .maybeSingle();

      if (dbPo) {
        wasFetchedFromDb = true;
        let localStatus: PreOrder["status"] = "pesanan diterima";
        const retStatus = dbPo.status.toLowerCase();
        if (retStatus === "menunggu pembayaran") localStatus = "menunggu pembayaran";
        else if (retStatus === "sedang dibuat") localStatus = "sedang dibuat";
        else if (retStatus === "siap diambil") localStatus = "siap diambil";
        else if (retStatus === "selesai") localStatus = "selesai";
        else if (retStatus === "gagal") localStatus = "gagal";

        po = {
          id: dbPo.id.toString(),
          resellerId: dbPo.reseller_id,
          resellerName: dbPo.users?.name || 'Unknown',
          productId: dbPo.product_id?.toString() || '',
          quantity: dbPo.quantity || 0,
          pickupDate: dbPo.pickup_date || '',
          status: localStatus,
          createdAt: dbPo.created_at,
          snapToken: dbPo.snap_token || null
        };
      }
    }

    if (!po) return;

    let dbStatus = "Pesanan Diterima";
    if (status === "menunggu pembayaran") dbStatus = "Menunggu Pembayaran";
    else if (status === "sedang dibuat") dbStatus = "Sedang Dibuat";
    else if (status === "siap diambil") dbStatus = "Siap Diambil";
    else if (status === "selesai") dbStatus = "Selesai";
    else if (status === "gagal") dbStatus = "Gagal";

    const payload: any = { status: dbStatus };
    if (adminNotes !== undefined) payload.admin_notes = adminNotes;

    const { data, error } = await supabase.from('pre_orders')
      .update(payload)
      .eq('id', poId)
      .select().single();

    if (error) alert("Gagal ubah status: " + error.message);
    else if (data) {
      let localStatus: PreOrder["status"] = "pesanan diterima";
      const retStatus = data.status.toLowerCase();
      if (retStatus === "menunggu pembayaran") localStatus = "menunggu pembayaran";
      else if (retStatus === "sedang dibuat") localStatus = "sedang dibuat";
      else if (retStatus === "siap diambil") localStatus = "siap diambil";
      else if (retStatus === "selesai") localStatus = "selesai";
      else if (retStatus === "gagal") localStatus = "gagal";

      // Rule 1: Financial integration on payment success ('menunggu pembayaran' -> 'pesanan diterima')
      if (dbStatus === "Pesanan Diterima" && po.status === "menunggu pembayaran") {
        try {
          const product = products.find(p => p.id === po.productId);
          const totalAmt = data.total_amount || (product?.price || 0) * po.quantity;
          
          await supabase.from('financial_records').insert([{
            type: 'Pemasukan',
            category: 'Pre-Order Sales (Uang Muka/Kas)',
            amount: totalAmt,
            recorded_at: data.created_at || po.createdAt || new Date().toISOString(),
            notes: `Pemasukan Pre-Order Sales (Uang Muka/Kas) - PO #${poId}`,
            created_by: currentUser?.id
          }]);
        } catch (finErr) {
          console.error("Gagal mencatat transaksi keuangan di updatePreOrderStatus:", finErr);
        }
      }

      // Rule 2: Run JIT Production planning sync (updates reseller target_production_qty for tomorrow)
      await syncJITProductionPlanning();

      // Rule 3: Automated Stock Mutation on Ready Status ('sedang dibuat' or 'siap diambil' from not ready)
      const isTransitioningToReady = (status === "sedang dibuat" || status === "siap diambil");
      const wasNotAlreadyReady = (po.status !== "sedang dibuat" && po.status !== "siap diambil" && po.status !== "selesai");
      
      if (isTransitioningToReady && wasNotAlreadyReady) {
         try {
           const { data: channelData } = await supabase.from('channels').select('id').ilike('name', '%reseller%').single();
           const resellerChannelId = channelData?.id;
           let destLocId: number | null = null;
           
           if (resellerChannelId) {
             const { data: locData } = await supabase.from('locations').select('id').eq('channel_id', resellerChannelId).limit(1);
             if (locData && locData.length > 0) {
               destLocId = locData[0].id;
             } else {
               const { data: newLoc } = await supabase.from('locations').insert([{
                 channel_id: resellerChannelId,
                 name: 'Reseller Center',
                 address: 'Pusat Reseller',
                 status: 'Aktif'
               }]).select('id').single();
               if (newLoc) destLocId = newLoc.id;
             }
           }

           // Log the mutation (type: 'Kirim ke Cabang')
           await supabase.from('stock_mutations').insert([{
             product_id: parseInt(po.productId),
             type: 'Kirim ke Cabang',
             destination_location_id: destLocId,
             qty: po.quantity,
             notes: `Otomatisasi PO ${po.resellerName} (Status: ${status})`,
             created_by: currentUser?.id
           }]);

           // Deduct the quantity from global_stocks.qty_gudang
           const { data: stockData } = await supabase.from('global_stocks').select('qty_gudang').eq('product_id', po.productId).single();
           const currentQty = stockData?.qty_gudang || 0;
           await updateStock(po.productId, Math.max(0, currentQty - po.quantity));
         } catch (err) {
           console.error("Gagal update global_stocks & mutasi (Rule 3):", err);
         }
      }

      // Rule 4: Semi-Automated Stock Opname Recommendations on 'selesai'
      if (status === "selesai" && po.status !== "selesai") {
         try {
           const { data: channelData } = await supabase.from('channels').select('id').ilike('name', '%reseller%').single();
           const resellerChannelId = channelData?.id;
           let destLocId: number | null = null;
           
           if (resellerChannelId) {
             const { data: locData } = await supabase.from('locations').select('id').eq('channel_id', resellerChannelId).limit(1);
             if (locData && locData.length > 0) {
               destLocId = locData[0].id;
             } else {
               const { data: newLoc } = await supabase.from('locations').insert([{
                 channel_id: resellerChannelId,
                 name: 'Reseller Center',
                 address: 'Pusat Reseller',
                 status: 'Aktif'
               }]).select('id').single();
               if (newLoc) destLocId = newLoc.id;
             }
           }

           if (resellerChannelId && destLocId) {
             const { data: existingOpname } = await supabase.from('stock_opnames')
               .select('*')
               .eq('date', po.pickupDate)
               .eq('product_id', parseInt(po.productId))
               .eq('channel_id', resellerChannelId)
               .eq('location_id', destLocId)
               .maybeSingle();

             const product = products.find(p => p.id === po.productId);

             if (existingOpname) {
               await supabase.from('stock_opnames')
                 .update({
                   stock_assigned: (existingOpname.stock_assigned || 0) + po.quantity,
                   sold_qty: (existingOpname.sold_qty || 0) + po.quantity
                 })
                 .eq('id', existingOpname.id);
             } else {
               await supabase.from('stock_opnames').insert([{
                 date: po.pickupDate,
                 product_id: parseInt(po.productId),
                 channel_id: resellerChannelId,
                 location_id: destLocId,
                 stock_assigned: po.quantity,
                 sold_qty: po.quantity,
                 real_waste: 0,
                 reusable_waste: 0,
                 hpp_snapshot: product?.hpp || 0,
                 price_snapshot: product?.price || 0,
                 created_by: currentUser?.id
               }]);
             }
           }
         } catch (err) {
           console.error("Gagal pre-fill stock_opnames (Rule 4):", err);
         }
      }

      if (wasFetchedFromDb) {
        await refreshData();
      } else {
        setPreOrders(prev => prev.map(p => p.id === poId ? { 
          ...p, 
          status: localStatus,
          adminNotes: data.admin_notes || p.adminNotes
        } : p));
        
        if (!skipRefresh && (status === 'selesai' || status === 'siap diambil' || status === 'sedang dibuat')) {
          refreshData();
        }
      }
    }
  };

  // Helper: Generate sequential barcode (PRD-xxx / BBK-xxx)
  const generateNextBarcode = async (table: 'products' | 'raw_materials', prefix: 'PRD' | 'BBK'): Promise<string> => {
    const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
    let maxNum = 0;

    const { data: existingRows } = await supabase.from(table).select('barcode');
    if (existingRows) {
      existingRows.forEach((row: { barcode?: string | null }) => {
        if (row.barcode) {
          const match = row.barcode.trim().match(regex);
          if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxNum) maxNum = num;
          }
        }
      });
    }

    return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
  };

  // Products
  const addProduct = async (product: Omit<Product, "id">) => {
    const finalBarcode = product.barcode?.trim()
      ? product.barcode.trim().toUpperCase()
      : await generateNextBarcode('products', 'PRD');

    const { data, error } = await supabase.from('products').insert([{
      name: product.name,
      general_price: product.price,
      hpp_modal: product.hpp || 0,
      description: product.description,
      image_url: product.imageUrl,
      category: product.category,
      is_active: product.isActive ?? true,
      barcode: finalBarcode
    }]).select().single();

    if (error) alert("Gagal tambah produk: " + error.message);
    else if (data) {
      const newProd = {
        id: data.id.toString(),
        name: data.name,
        price: Number(data.general_price),
        hpp: Number(data.hpp_modal),
        category: data.category || '',
        description: data.description || '',
        imageUrl: data.image_url || '',
        isActive: data.is_active,
        barcode: data.barcode || finalBarcode,
        prices: product.prices || {}
      };
      
      // Insert channel prices if any
      if (product.prices && Object.keys(product.prices).length > 0) {
        const pricePayload = Object.keys(product.prices).map(channelId => ({
          product_id: data.id,
          channel_id: parseInt(channelId),
          specific_price: product.prices![channelId]
        }));
        await supabase.from('product_channel_prices').insert(pricePayload);
      }
      
      setProducts([...products, newProd]);
      
      const { data: sData } = await supabase.from('global_stocks').insert([{
        product_id: data.id,
        qty_gudang: 0
      }]).select().single();
      
      if (sData) {
        setStocks([...stocks, {
          id: sData.product_id.toString(),
          productId: sData.product_id.toString(),
          location: 'gudang',
          quantityActual: sData.qty_gudang,
          lastUpdated: sData.updated_at
        }]);
      }
    }
  };

  const updateProduct = async (id: string, updatedProduct: Partial<Product>) => {
    const payload: any = {};
    if (updatedProduct.name !== undefined) payload.name = updatedProduct.name;
    if (updatedProduct.price !== undefined) payload.general_price = updatedProduct.price;
    if (updatedProduct.hpp !== undefined) payload.hpp_modal = updatedProduct.hpp;
    if (updatedProduct.description !== undefined) payload.description = updatedProduct.description;
    if (updatedProduct.imageUrl !== undefined) payload.image_url = updatedProduct.imageUrl;
    if (updatedProduct.isActive !== undefined) payload.is_active = updatedProduct.isActive;
    if (updatedProduct.barcode !== undefined) payload.barcode = updatedProduct.barcode.trim() ? updatedProduct.barcode.trim().toUpperCase() : null;

    const { data, error } = await supabase.from('products').update(payload).eq('id', id).select().single();

    if (error) alert("Gagal update produk: " + error.message);
    else if (data) {
      // Upsert prices
      if (updatedProduct.prices) {
        // Delete existing prices for this product to keep it simple
        await supabase.from('product_channel_prices').delete().eq('product_id', parseInt(id));
        
        const pricePayload = Object.keys(updatedProduct.prices).map(channelId => ({
          product_id: parseInt(id),
          channel_id: parseInt(channelId),
          specific_price: updatedProduct.prices![channelId]
        }));
        if (pricePayload.length > 0) {
          await supabase.from('product_channel_prices').insert(pricePayload);
        }
      }

      setProducts(products.map(p => p.id === id ? { 
        ...p, 
        name: data.name, 
        price: Number(data.general_price), 
        hpp: Number(data.hpp_modal),
        description: data.description || '', 
        imageUrl: data.image_url || '', 
        isActive: data.is_active,
        barcode: data.barcode || '',
        prices: updatedProduct.prices || p.prices
      } : p));
    }
  };

  const deleteProduct = async (id: string) => {
    const productId = parseInt(id);

    // Bersihkan semua data yang mereferensikan produk ini terlebih dahulu
    const relatedTables = [
      'production_plans',
      'product_channel_prices',
      'global_stocks',
      'stock_mutations',
      'stock_opnames',
      'pre_orders',
    ];

    for (const table of relatedTables) {
      const { error } = await supabase.from(table).delete().eq('product_id', productId);
      if (error) {
        alert(`Gagal menghapus produk: gagal membersihkan data ${table}: ${error.message}`);
        return false;
      }
    }

    const { error } = await supabase.from('products').delete().eq('id', productId);
    if (error) {
      alert("Gagal menghapus produk: " + error.message);
      return false;
    }

    setProducts(prev => prev.filter(p => p.id !== id));
    setStocks(prev => prev.filter(s => s.productId !== id));
    setProductionPlans(prev => prev.filter(pl => pl.product_id !== id));
    setPreOrders(prev => prev.filter(po => po.productId !== id));
    setProductionLogs(prev => prev.filter(log => log.productId !== id));
    setGlobalStockLogs(prev => prev.filter(log => log.productId !== id));
    setStockTransfers(prev => prev.filter(tr => tr.productId !== id));
    return true;
  };

  // Stock Mutations (with Backdate Audit & Stock Opname Cut-Off)
  const addStockTransfer = async (transfer: Omit<StockTransfer, "id">) => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const transactionDate = transfer.date ? transfer.date.slice(0, 10) : todayStr;
    const isBackdated = transfer.isBackdated ?? transactionDate < todayStr;
    const backdateReason = isBackdated ? (transfer.backdateReason || "").trim() : "";

    if (transactionDate > todayStr) {
      throw new Error("Tanggal transaksi tidak boleh di masa depan.");
    }
    if (isBackdated && !backdateReason) {
      throw new Error("Alasan backdate wajib diisi untuk mutasi tanggal lampau.");
    }

    const locId = locations.find(l => l.name === transfer.destination)?.id;
    const productIdInt = parseInt(transfer.productId);
    const destLocIdInt = locId ? parseInt(locId) : null;

    // 1. Try atomic Supabase RPC first
    let mutData: any = null;
    const { data: rpcData, error: rpcError } = await supabase.rpc('create_stock_mutation_with_cutoff', {
      p_product_id: productIdInt,
      p_type: 'Kirim ke Cabang',
      p_qty: transfer.quantity,
      p_destination_location_id: destLocIdInt,
      p_notes: `Transfer stok ke ${transfer.destination}`,
      p_created_by: currentUser?.id || null,
      p_transaction_date: transactionDate,
      p_backdate_reason: isBackdated ? backdateReason : null,
    });

    if (!rpcError && rpcData) {
      mutData = rpcData;
    } else if (rpcError && !String(rpcError.code).includes('PGRST202') && !rpcError.message?.includes('does not exist')) {
      throw new Error(rpcError.message);
    } else {
      // Fallback if SQL RPC has not been executed yet in Supabase
      const matchingOpnames = productionLogs.filter(
        l =>
          l.productId === transfer.productId &&
          (!locId || l.subLocation === transfer.destination)
      );
      const lastOpnameDate = matchingOpnames.reduce<string | null>(
        (max, l) => (!max || l.date > max ? l.date : max),
        null
      );
      const affectsCurrentStock = !lastOpnameDate || transactionDate > lastOpnameDate;
      const currentStock = stocks.find(s => s.productId === transfer.productId)?.quantityActual || 0;

      if (affectsCurrentStock && transfer.quantity > currentStock) {
        throw new Error(`Stok gudang tidak mencukupi! (Sisa stok: ${currentStock})`);
      }

      const { data: inserted, error: mutError } = await supabase.from('stock_mutations').insert([{
        product_id: productIdInt,
        type: 'Kirim ke Cabang',
        qty: transfer.quantity,
        destination_location_id: destLocIdInt,
        notes: `Transfer stok ke ${transfer.destination}`,
        created_by: currentUser?.id,
        transaction_date: transactionDate,
        is_backdated: isBackdated,
        backdate_reason: isBackdated ? backdateReason : null,
        affects_current_stock: affectsCurrentStock,
      }]).select().single();

      if (mutError) throw new Error(mutError.message);
      mutData = inserted;

      if (affectsCurrentStock) {
        await updateStock(transfer.productId, currentStock - transfer.quantity);
      }
    }

    if (mutData) {
      const resolvedDate = mutData.transaction_date || transactionDate;
      const resolvedAffects = mutData.affects_current_stock !== false;
      const newTransfer: StockTransfer = {
        ...transfer,
        id: mutData.id.toString(),
        date: resolvedDate,
        createdAt: mutData.created_at,
        isBackdated: Boolean(mutData.is_backdated ?? isBackdated),
        backdateReason: mutData.backdate_reason || (isBackdated ? backdateReason : undefined),
        affectsCurrentStock: resolvedAffects,
      };
      setStockTransfers(prev => [newTransfer, ...prev]);

      setGlobalStockLogs(prev => [{
        id: mutData.id.toString(),
        date: resolvedDate,
        productId: transfer.productId,
        type: 'out',
        quantity: transfer.quantity,
        description: `Transfer stok ke ${transfer.destination}`,
        createdAt: mutData.created_at,
        isBackdated: Boolean(mutData.is_backdated ?? isBackdated),
        backdateReason: mutData.backdate_reason || (isBackdated ? backdateReason : undefined),
        affectsCurrentStock: resolvedAffects,
      }, ...prev]);

      if (!rpcError && resolvedAffects) {
        // Refresh local stock state to mirror atomic RPC update
        const { data: freshStock } = await supabase
          .from('global_stocks')
          .select('*')
          .eq('product_id', productIdInt)
          .maybeSingle();
        if (freshStock) {
          setStocks(prev => prev.map(s => s.productId === transfer.productId ? {
            ...s,
            quantityActual: freshStock.qty_gudang,
            lastUpdated: freshStock.updated_at
          } : s));
        }
      }
    }
  };

  // Raw Materials
  const addRawMaterial = async (item: Omit<RawMaterial, "id">) => {
    const finalBarcode = item.barcode?.trim()
      ? item.barcode.trim().toUpperCase()
      : await generateNextBarcode('raw_materials', 'BBK');

    const { data, error } = await supabase.from('raw_materials').insert([{
      name: item.name,
      safety_stock: item.minStock,
      current_stock: item.currentStock,
      unit: item.unit,
      barcode: finalBarcode
    }]).select().single();
    if (error) throw new Error(error.message);
    if (data) {
      setRawMaterials([...rawMaterials, {
        id: data.id.toString(),
        name: data.name,
        unit: data.unit,
        minStock: data.safety_stock,
        currentStock: data.current_stock,
        barcode: data.barcode || finalBarcode
      }]);
    }
  };
  
  const updateRawMaterial = async (id: string, item: Partial<RawMaterial>) => {
    const payload: any = {};
    if (item.name !== undefined) payload.name = item.name;
    if (item.minStock !== undefined) payload.safety_stock = item.minStock;
    if (item.currentStock !== undefined) payload.current_stock = item.currentStock;
    if (item.unit !== undefined) payload.unit = item.unit;
    if (item.barcode !== undefined) payload.barcode = item.barcode.trim() ? item.barcode.trim().toUpperCase() : null;
    
    const { data, error } = await supabase.from('raw_materials').update(payload).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    if (data) {
      setRawMaterials(rawMaterials.map(rm => rm.id === id ? {
        ...rm,
        name: data.name,
        unit: data.unit,
        minStock: data.safety_stock,
        currentStock: data.current_stock,
        barcode: data.barcode || ''
      } : rm));
    }
  };
  
  const deleteRawMaterial = async (id: string) => {
    const { error } = await supabase.from('raw_materials').delete().eq('id', id);
    if (error) throw new Error(error.message);
    setRawMaterials(rawMaterials.filter(rm => rm.id !== id));
  };

  const addRawMaterialLog = async (log: Omit<RawMaterialLog, "id">) => {
    const { data: mutData, error: mutError } = await supabase.from('raw_material_mutations').insert([{
        material_id: parseInt(log.rawMaterialId),
        type: log.type === 'in' ? 'Barang Masuk' : 'Lapor Pemakaian',
        qty: log.quantity,
        notes: log.description,
        created_by: currentUser?.id
    }]).select().single();

    if (mutError) throw new Error(mutError.message);

    if (mutData) {
        setRawMaterialLogs([{ ...log, id: mutData.id.toString(), date: mutData.created_at.split('T')[0] }, ...rawMaterialLogs]);
        
        const rm = rawMaterials.find(r => r.id === log.rawMaterialId);
        if (rm) {
           const newStock = log.type === 'in' ? rm.currentStock + log.quantity : rm.currentStock - log.quantity;
           await updateRawMaterial(log.rawMaterialId, { currentStock: newStock });
        }
    }
  };


  // --- LOCAL METHODS (Fungsi Mocking untuk Modul yang belum migrasi penuh ke Supabase) ---
  const saveOpnamesBatch = async (batchData: any[]) => {
    if (batchData.length === 0) return;

    const date = batchData[0].date;
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const isBackdated = Boolean(batchData[0].isBackdated ?? date < todayStr);
    const backdateReason = isBackdated ? (batchData[0].backdateReason || "").trim() : "";

    if (date > todayStr) {
      throw new Error("Tanggal Stock Opname tidak boleh di masa depan.");
    }
    if (isBackdated && !backdateReason) {
      throw new Error("Alasan backdate wajib diisi untuk Stock Opname tanggal lampau.");
    }

    const canal = batchData[0].canal;
    const subLocation = batchData[0].subLocation;

    const channelObj = channels.find(c => c.name === canal);
    const locationObj = locations.find(l => l.name === subLocation);

    if (!channelObj) return;

    let totalGross = 0;
    const newLogs: ProductionLog[] = [];
    const batchId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `batch-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    // Proses seluruh opname secara berurutan (Pseudo-Transaction)
    for (const item of batchData) {
      const product = products.find(p => p.id === item.productId);
      
      // Ambil harga: Cek apakah ada harga khusus untuk channel ini, jika tidak pakai general_price
      const unitPrice = product?.prices?.[channelObj.id] || product?.price || 0;
      totalGross += item.sold * unitPrice;

      const payload = {
        batch_id: batchId,
        date: item.date,
        transaction_date: item.date,
        is_backdated: isBackdated,
        backdate_reason: isBackdated ? backdateReason : null,
        channel_id: parseInt(channelObj.id),
        location_id: locationObj ? parseInt(locationObj.id) : null,
        product_id: parseInt(item.productId),
        stock_assigned: item.assigned,
        sold_qty: item.sold,
        real_waste: item.realWaste,
        reusable_waste: item.reusableWaste,
        hpp_snapshot: product?.hpp || 0,
        price_snapshot: unitPrice,
        created_by: currentUser?.id
      };

      let newLogId = item.logId;
      let createdAt: string | undefined = undefined;

      if (item.logId && !item.logId.startsWith('log')) {
         const { data } = await supabase.from('stock_opnames').update(payload).eq('id', item.logId).select().single();
         if (data) createdAt = data.created_at;
      } else {
         let query = supabase.from('stock_opnames')
           .select('id').eq('date', item.date).eq('channel_id', parseInt(channelObj.id))
           .eq('product_id', parseInt(item.productId));
         
         if (locationObj) query = query.eq('location_id', parseInt(locationObj.id));
         else query = query.is('location_id', null);

         const { data: existing } = await query.maybeSingle();

         if (existing) {
           const { data } = await supabase.from('stock_opnames').update(payload).eq('id', existing.id).select().single();
           newLogId = existing.id.toString();
           if (data) createdAt = data.created_at;
         } else {
           const { data } = await supabase.from('stock_opnames').insert([payload]).select().single();
           if (data) {
             newLogId = data.id.toString();
             createdAt = data.created_at;
           }
         }
      }

      newLogs.push({
        id: newLogId || `log${Date.now()}_${item.productId}`,
        date: item.date,
        productId: item.productId,
        canal: item.canal,
        subLocation: item.subLocation,
        morningProduction: item.assigned,
        soldQuantity: item.sold,
        realWaste: item.realWaste,
        reusableWaste: item.reusableWaste,
        hppSnapshot: product?.hpp || 0,
        priceSnapshot: unitPrice,
        createdAt: createdAt || new Date().toISOString(),
        isBackdated,
        backdateReason: isBackdated ? backdateReason : undefined,
        batchId
      });
    }

    // Sinkronisasi pemasukan otomatis di financial_records (hapus duplikat lama dulu agar 100% idempotent)
    const opnameNote = `Pemasukan otomatis dari Opname Stand ${subLocation || canal}`;
    let deleteIncomeQuery = supabase
      .from('financial_records')
      .delete()
      .eq('type', 'Pemasukan')
      .eq('category', 'Penjualan')
      .eq('transaction_date', date)
      .eq('notes', opnameNote);

    if (locationObj) deleteIncomeQuery = deleteIncomeQuery.eq('location_id', parseInt(locationObj.id));
    else deleteIncomeQuery = deleteIncomeQuery.is('location_id', null);

    await deleteIncomeQuery;

    if (totalGross > 0) {
      const { error: incomeError } = await supabase.from('financial_records').insert([{
        batch_id: batchId,
        type: 'Pemasukan',
        category: 'Penjualan',
        amount: totalGross,
        location_id: locationObj ? parseInt(locationObj.id) : null,
        notes: opnameNote,
        recorded_at: new Date().toISOString(),
        transaction_date: date,
        is_backdated: isBackdated,
        backdate_reason: isBackdated ? backdateReason : null,
        created_by: currentUser?.id
      }]);
      if (incomeError && incomeError.code !== '23505') {
        throw new Error(`Opname tersimpan, tetapi gagal memperbarui pemasukan otomatis: ${incomeError.message}`);
      }
    }

    // Update Local State
    setProductionLogs(prev => {
      let updated = [...prev];
      for (const newLog of newLogs) {
        const existingIndex = updated.findIndex(l => l.date === newLog.date && l.productId === newLog.productId && l.canal === newLog.canal && l.subLocation === newLog.subLocation);
        if (existingIndex >= 0) {
          updated[existingIndex] = newLog;
        } else {
          updated.push(newLog);
        }
      }
      return updated;
    });
    
    // Auto-refresh untuk menarik ulang semua data transaksi
    await refreshData();
  };

  const updateOpnameItem = async (params: {
    logId: string;
    sold: number;
    realWaste: number;
    reusableWaste: number;
  }) => {
    const oldItem = productionLogs.find(l => l.id === params.logId);
    if (!oldItem) {
      throw new Error("Data baris opname tidak ditemukan.");
    }

    const assigned = oldItem.morningProduction || 0;
    const totalInput = params.sold + params.realWaste + params.reusableWaste;
    if (params.sold < 0 || params.realWaste < 0 || params.reusableWaste < 0) {
      throw new Error("Nilai tidak boleh negatif.");
    }
    if (totalInput !== assigned) {
      throw new Error(
        `Total (Terjual + Basi/Loss + Retur = ${totalInput}) harus sama persis dengan Stok Live (${assigned} pcs).`
      );
    }

    // 1. Update baris stock_opnames terkait
    const { error: updateErr } = await supabase
      .from('stock_opnames')
      .update({
        sold_qty: params.sold,
        real_waste: params.realWaste,
        reusable_waste: params.reusableWaste,
      })
      .eq('id', parseInt(params.logId, 10));

    if (updateErr) {
      throw new Error("Gagal memperbarui data opname: " + updateErr.message);
    }

    // 2. Hitung ulang total pemasukan otomatis untuk sesi opname ini
    const channelObj = channels.find(c => c.name === oldItem.canal);
    const locationObj = oldItem.subLocation
      ? locations.find(l => l.name === oldItem.subLocation)
      : null;

    const sessionItems = productionLogs.filter(l =>
      oldItem.batchId
        ? l.batchId === oldItem.batchId
        : l.date === oldItem.date &&
          l.canal === oldItem.canal &&
          (l.subLocation || "") === (oldItem.subLocation || "")
    );

    const newTotalGross = sessionItems.reduce((sum, item) => {
      const effectiveSold = item.id === params.logId ? params.sold : item.soldQuantity;
      const product = products.find(p => p.id === item.productId);
      const unitPrice =
        item.priceSnapshot ??
        (channelObj ? product?.prices?.[channelObj.id] : undefined) ??
        product?.price ??
        0;
      return sum + effectiveSold * unitPrice;
    }, 0);

    const opnameNote = `Pemasukan otomatis dari Opname Stand ${oldItem.subLocation || oldItem.canal}`;

    // 3. Sinkronisasi nominal pemasukan otomatis di tabel financial_records
    if (oldItem.batchId) {
      const { data: existingIncomes } = await supabase
        .from('financial_records')
        .select('id')
        .eq('batch_id', oldItem.batchId);

      if (newTotalGross > 0) {
        if (existingIncomes && existingIncomes.length > 0) {
          const { error: incErr } = await supabase
            .from('financial_records')
            .update({ amount: newTotalGross })
            .eq('batch_id', oldItem.batchId);
          if (incErr) throw new Error("Opname diperbarui, tetapi gagal sinkronisasi keuangan: " + incErr.message);
        } else {
          const { error: insErr } = await supabase
            .from('financial_records')
            .insert([{
              batch_id: oldItem.batchId,
              type: 'Pemasukan',
              category: 'Penjualan',
              amount: newTotalGross,
              location_id: locationObj ? parseInt(locationObj.id, 10) : null,
              notes: opnameNote,
              recorded_at: new Date().toISOString(),
              transaction_date: oldItem.date,
              is_backdated: Boolean(oldItem.isBackdated),
              backdate_reason: oldItem.backdateReason || null,
              created_by: currentUser?.id,
            }]);
          if (insErr) throw new Error("Opname diperbarui, tetapi gagal membuat pemasukan otomatis: " + insErr.message);
        }
      } else if (existingIncomes && existingIncomes.length > 0) {
        await supabase.from('financial_records').delete().eq('batch_id', oldItem.batchId);
      }
    } else {
      let incomeQuery = supabase
        .from('financial_records')
        .select('id')
        .eq('type', 'Pemasukan')
        .eq('category', 'Penjualan')
        .eq('transaction_date', oldItem.date)
        .eq('notes', opnameNote);
      if (locationObj) incomeQuery = incomeQuery.eq('location_id', parseInt(locationObj.id, 10));
      else incomeQuery = incomeQuery.is('location_id', null);

      const { data: existingIncomes } = await incomeQuery;
      if (newTotalGross > 0) {
        if (existingIncomes && existingIncomes.length > 0) {
          await supabase
            .from('financial_records')
            .update({ amount: newTotalGross })
            .eq('id', existingIncomes[0].id);
        } else {
          await supabase.from('financial_records').insert([{
            type: 'Pemasukan',
            category: 'Penjualan',
            amount: newTotalGross,
            location_id: locationObj ? parseInt(locationObj.id, 10) : null,
            notes: opnameNote,
            recorded_at: new Date().toISOString(),
            transaction_date: oldItem.date,
            is_backdated: Boolean(oldItem.isBackdated),
            backdate_reason: oldItem.backdateReason || null,
            created_by: currentUser?.id,
          }]);
        }
      } else if (existingIncomes && existingIncomes.length > 0) {
        await supabase.from('financial_records').delete().eq('id', existingIncomes[0].id);
      }
    }

    await refreshData();
  };

  const deleteOpnameSession = async (date: string, canal: string, subLocation: string, batchId?: string) => {
    const channelObj = channels.find(c => c.name === canal);
    const locationObj = subLocation ? locations.find(l => l.name === subLocation) : null;

    if (!channelObj && !batchId) {
      throw new Error("Kanal opname tidak ditemukan.");
    }

    // 1. Hapus seluruh baris stock_opnames dalam sesi/batch tersebut
    if (batchId) {
      const { error: opnameErr } = await supabase
        .from('stock_opnames')
        .delete()
        .eq('batch_id', batchId);
      if (opnameErr) {
        throw new Error("Gagal menghapus sesi stock opname: " + opnameErr.message);
      }

      // 2. Hapus transaksi pemasukan otomatis dengan batch_id yang sama
      const { error: incomeByBatchErr } = await supabase
        .from('financial_records')
        .delete()
        .eq('batch_id', batchId);
      if (incomeByBatchErr) {
        throw new Error("Sesi opname terhapus, tetapi gagal menghapus pemasukan otomatis terkait: " + incomeByBatchErr.message);
      }
    } else if (channelObj) {
      let deleteOpnameQuery = supabase
        .from('stock_opnames')
        .delete()
        .eq('date', date)
        .eq('channel_id', parseInt(channelObj.id));

      if (locationObj) deleteOpnameQuery = deleteOpnameQuery.eq('location_id', parseInt(locationObj.id));
      else deleteOpnameQuery = deleteOpnameQuery.is('location_id', null);

      const { error: opnameErr } = await deleteOpnameQuery;
      if (opnameErr) {
        throw new Error("Gagal menghapus stock opname: " + opnameErr.message);
      }

      const opnameNote = `Pemasukan otomatis dari Opname Stand ${subLocation || canal}`;
      let deleteIncomeQuery = supabase
        .from('financial_records')
        .delete()
        .eq('type', 'Pemasukan')
        .eq('category', 'Penjualan')
        .eq('transaction_date', date)
        .eq('notes', opnameNote);

      if (locationObj) deleteIncomeQuery = deleteIncomeQuery.eq('location_id', parseInt(locationObj.id));
      else deleteIncomeQuery = deleteIncomeQuery.is('location_id', null);

      const { error: incomeErr } = await deleteIncomeQuery;
      if (incomeErr) {
        throw new Error("Opname terhapus, tetapi gagal menghapus pemasukan otomatis terkait: " + incomeErr.message);
      }
    }

    await refreshData();
  };

  const saveOpname = async (logId: string | undefined, date: string, productId: string, canal: string, subLocation: string, sold: number, realWaste: number, reusableWaste: number, assigned: number) => {
    await saveOpnamesBatch([{
      logId, date, productId, canal, subLocation, sold, realWaste, reusableWaste, assigned
    }]);
  };  

  // Promo Banners CRUD
  const addPromoBanner = async (banner: Omit<PromoBanner, "id">) => {
    const { data, error } = await supabase.from('promo_banners').insert([{
      title: banner.title,
      subtitle: banner.subtitle,
      image_url: banner.imageUrl,
      slide_order: banner.slideOrder,
      is_active: banner.isActive,
      click_url: banner.clickUrl
    }]).select().single();
    if (error) alert("Gagal menambah banner: " + error.message);
    else if (data) {
      setPromoBanners([...promoBanners, {
        id: data.id.toString(),
        title: data.title,
        subtitle: data.subtitle || undefined,
        imageUrl: data.image_url,
        slideOrder: data.slide_order,
        isActive: data.is_active,
        clickUrl: data.click_url || undefined
      }].sort((a, b) => a.slideOrder - b.slideOrder));
    }
  };

  const updatePromoBanner = async (id: string, banner: Partial<PromoBanner>) => {
    const payload: any = {};
    if (banner.title !== undefined) payload.title = banner.title;
    if (banner.subtitle !== undefined) payload.subtitle = banner.subtitle;
    if (banner.imageUrl !== undefined) payload.image_url = banner.imageUrl;
    if (banner.slideOrder !== undefined) payload.slide_order = banner.slideOrder;
    if (banner.isActive !== undefined) payload.is_active = banner.isActive;
    if (banner.clickUrl !== undefined) payload.click_url = banner.clickUrl;

    const { data, error } = await supabase.from('promo_banners').update(payload).eq('id', parseInt(id)).select().single();
    if (error) alert("Gagal mengupdate banner: " + error.message);
    else if (data) {
      setPromoBanners(promoBanners.map(b => b.id === id ? {
        ...b,
        ...banner,
        subtitle: banner.subtitle || b.subtitle,
        clickUrl: banner.clickUrl || b.clickUrl
      } : b).sort((a, b) => a.slideOrder - b.slideOrder));
    }
  };

  const deletePromoBanner = async (id: string) => {
    const { error } = await supabase.from('promo_banners').delete().eq('id', parseInt(id));
    if (error) alert("Gagal menghapus banner: " + error.message);
    else {
      setPromoBanners(promoBanners.filter(b => b.id !== id));
    }
  };
  
  const addGlobalStockLog = async (log: Omit<GlobalStockLog, "id">) => {
    const { data: mutData, error: mutError } = await supabase.from('stock_mutations').insert([{
        product_id: parseInt(log.productId),
        type: log.type === 'in' ? 'Tambah Produksi' : 'Kirim ke Cabang',
        qty: log.quantity,
        notes: log.description,
        created_by: currentUser?.id
    }]).select().single();

    if (mutError) throw new Error(mutError.message);

    if (mutData) {
        setGlobalStockLogs([{ ...log, id: mutData.id.toString(), date: mutData.created_at.split('T')[0] }, ...globalStockLogs]);
        
        const currentStock = stocks.find(s => s.productId === log.productId)?.quantityActual || 0;
        const newStock = log.type === 'in' ? currentStock + log.quantity : currentStock - log.quantity;
        await updateStock(log.productId, newStock);
    }
  };
  
  const saveProductionPlans = async (plans: Omit<ProductionPlan, "id" | "created_at">[]) => {
    if (plans.length === 0) return;
    
    const date = plans[0].target_date;
    const channel_id = plans[0].channel_id;
    const location_id = plans[0].location_id;
    const channelIdStr = channel_id.toString();
    const locationIdStr = location_id ? location_id.toString() : null;

    let query = supabase.from('production_plans').delete()
      .eq('target_date', date)
      .eq('channel_id', parseInt(channelIdStr));
    
    if (locationIdStr) query = query.eq('location_id', parseInt(locationIdStr));
    else query = query.is('location_id', null);

    const { error: deleteError } = await query;
    if (deleteError) {
      console.error(deleteError);
      throw new Error("Gagal memperbarui rencana produksi lama: " + deleteError.message);
    }

    const payload = plans.map(p => ({
      target_date: p.target_date,
      product_id: parseInt(p.product_id as string),
      channel_id: parseInt(p.channel_id as string),
      location_id: p.location_id ? parseInt(p.location_id as string) : null,
      avg_past_week_qty: p.avg_past_week_qty,
      target_production_qty: p.target_production_qty,
      is_finalized: p.is_finalized
    }));

    const { data: insertedData, error } = await supabase.from('production_plans').insert(payload).select();
    if (error) {
      console.error(error);
      throw new Error("Gagal menyimpan rencana produksi: " + error.message);
    }

    const mappedSaved: ProductionPlan[] = insertedData
      ? insertedData.map(pl => ({
          id: pl.id?.toString(),
          target_date: pl.target_date,
          product_id: pl.product_id?.toString(),
          channel_id: pl.channel_id?.toString(),
          location_id: pl.location_id !== null && pl.location_id !== undefined ? pl.location_id.toString() : null,
          avg_past_week_qty: Number(pl.avg_past_week_qty || 0),
          target_production_qty: Number(pl.target_production_qty || 0),
          is_finalized: Boolean(pl.is_finalized),
          created_at: pl.created_at
        }))
      : plans.map(p => ({
          ...p,
          product_id: p.product_id.toString(),
          channel_id: p.channel_id.toString(),
          location_id: p.location_id ? p.location_id.toString() : null,
        }));

    setProductionPlans(prev => [
      ...prev.filter(pl => !(
        pl.target_date === date &&
        pl.channel_id?.toString() === channelIdStr &&
        (pl.location_id?.toString() || null) === locationIdStr
      )),
      ...mappedSaved
    ]);
  };

  const value = {
      products, stocks, transactions, preOrders, productionLogs, channels, locations, pricings,
      globalStockLogs, stockTransfers, rawMaterials, rawMaterialLogs, productionPlans,
      addTransaction, updateTransaction, deleteTransaction, updateStock, addPreOrder, updatePreOrderStatus,
      addProduct, updateProduct, deleteProduct,
      addChannel, updateChannel, deleteChannel, addLocation, updateLocation, deleteLocation,
      addGlobalStockLog, addStockTransfer, saveOpnamesBatch, updateOpnameItem, deleteOpnameSession, saveProductionPlans, saveOpname,
      addRawMaterial, updateRawMaterial, deleteRawMaterial, addRawMaterialLog,
      fetchUserProfile, updateUserProfile,
      promoBanners, addPromoBanner, updatePromoBanner, deletePromoBanner,
      refreshData
  };

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (context === undefined) {
    throw new Error("useData must be used within a DataProvider");
  }
  return context;
};
