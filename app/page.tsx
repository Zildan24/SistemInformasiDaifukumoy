"use client";

import React, { useState, useMemo } from "react";
import { useData } from "./context/DataContext";
import { useAuth } from "./context/AuthContext";
import Slider from 'rc-slider';
import 'rc-slider/assets/index.css';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Clock,
  ChevronRight,
  Activity,
  Utensils,
  Store,
  CreditCard,
  Wallet,
  Package,
  Filter
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  BarChart,
  Bar,
  LineChart,
  Line
} from "recharts";
import { 
  format, 
  subDays, 
  startOfMonth, 
  isAfter, 
  isSameDay, 
  eachDayOfInterval, 
  startOfDay, 
  endOfDay, 
  eachMonthOfInterval, 
  startOfYear, 
  endOfMonth, 
  isWithinInterval 
} from "date-fns";
import Link from "next/link";

// ============================================================================
// OWNER DASHBOARD COMPONENT
// ============================================================================
function OwnerDashboard() {
  const { transactions, stocks, products, productionLogs } = useData();

  // Slicer States
  const [dateFilter, setDateFilter] = useState<"today" | "7days" | "month" | "all" | "custom">("all");
  const [locationFilter, setLocationFilter] = useState<"all" | "Stand" | "Bazaar" | "Reseller">("all");

  // Date Range for Slider (dinamis: 2026 sampai tahun berjalan)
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

  // Sync Slider when quick filter clicked
  const handleQuickFilter = (type: "today" | "7days" | "month" | "all") => {
    setDateFilter(type);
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

  // Filtering Logic
  const filteredTransactions = useMemo(() => {
    const startDate = allDates[sliderRange[0]];
    const endDate = endOfDay(allDates[sliderRange[1]]);

    let filtered = transactions.filter(t => {
      const d = new Date(t.date);
      return d >= startDate && d <= endDate;
    });

    if (locationFilter !== "all") {
      filtered = filtered.filter(t => t.type === "expense" || t.category === locationFilter);
    }

    return filtered;
  }, [transactions, sliderRange, allDates, locationFilter]);

  const filteredLogs = useMemo(() => {
    const startDate = allDates[sliderRange[0]];
    const endDate = endOfDay(allDates[sliderRange[1]]);

    let filtered = productionLogs.filter(l => {
      const d = new Date(l.date);
      return d >= startDate && d <= endDate;
    });

    if (locationFilter !== "all") {
      filtered = filtered.filter(l => l.canal === locationFilter);
    }
    return filtered;
  }, [productionLogs, sliderRange, allDates, locationFilter]);

  // Calculations
  const operationalCategories = ["Gaji / Honor", "Sewa Tempat", "Listrik", "Transportasi", "Operasional", "Waste/Kerugian"];
  const operationalTxs = filteredTransactions.filter(t => t.type === "expense" && operationalCategories.includes(t.category));
  const totalOperational = operationalTxs.reduce((acc, curr) => acc + curr.amount, 0);

  let totalIncome = 0;
  let totalHppModal = 0;
  let totalRealWasteCost = 0;

  filteredLogs.forEach(log => {
    const product = products.find(p => p.id === log.productId);
    const hpp = log.hppSnapshot ?? (product?.hpp || 0);
    const price = log.priceSnapshot ?? (product?.price || 0);

    const gross = log.soldQuantity * price;
    const hppTotal = log.soldQuantity * hpp;

    totalIncome += gross;
    totalHppModal += hppTotal;
    totalRealWasteCost += (log.realWaste || 0) * hpp;
  });

  // Net Profit = Gross Profit - (real_waste * hpp_snapshot) - Operational
  const netIncome = totalIncome - totalHppModal - totalRealWasteCost - totalOperational;

  // Zakat is calculated based on Current Month's Net Income (Resets on 1st)
  const currentMonthLogs = productionLogs.filter(l => isAfter(new Date(l.date), startOfMonth(new Date())));
  const currentMonthExpense = transactions.filter(t => t.type === "expense" && isAfter(new Date(t.date), startOfMonth(new Date())));

  let monthlyIncome = 0;
  let monthlyHpp = 0;
  let monthlyRealWasteCost = 0;
  currentMonthLogs.forEach(log => {
    const product = products.find(p => p.id === log.productId);
    const hpp = log.hppSnapshot ?? (product?.hpp || 0);
    const price = log.priceSnapshot ?? (product?.price || 0);
    
    monthlyIncome += (log.soldQuantity * price);
    monthlyHpp += (log.soldQuantity * hpp);
    monthlyRealWasteCost += ((log.realWaste || 0) * hpp);
  });

  const monthlyOperational = currentMonthExpense.filter(t => operationalCategories.includes(t.category)).reduce((acc, curr) => acc + curr.amount, 0);
  const monthlyNet = monthlyIncome - monthlyHpp - monthlyRealWasteCost - monthlyOperational;
  const zakat = monthlyNet > 0 ? monthlyNet * 0.025 : 0;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
  };

  // --- Chart Data Preparation ---

  // 1. Area Chart (Margin vs Expense over time)
  const areaChartData = useMemo(() => {
    const today = new Date();
    let data: { name: string, pemasukan: number, pengeluaran: number, dateObj: Date }[] = [];

    const getIncomeAndHpp = (logs: typeof productionLogs) => {
      let income = 0;
      let hppModal = 0;
      let realWasteCost = 0;
      logs.forEach(log => {
        const product = products.find(p => p.id === log.productId);
        const hpp = log.hppSnapshot ?? (product?.hpp || 0);
        const price = log.priceSnapshot ?? (product?.price || 0);
        
        income += (log.soldQuantity * price);
        hppModal += (log.soldQuantity * hpp);
        realWasteCost += ((log.realWaste || 0) * hpp);
      });
      return { income, hppModal, realWasteCost };
    };

    if (dateFilter === "today") {
      data = [{
        name: format(today, "dd MMM"),
        pemasukan: totalIncome,
        pengeluaran: totalOperational + totalHppModal + totalRealWasteCost,
        dateObj: today
      }];
    } else if (dateFilter === "7days" || dateFilter === "month") {
      const start = dateFilter === "7days" ? subDays(today, 6) : startOfMonth(today);
      const end = today;
      const interval = eachDayOfInterval({ start, end });

      data = interval.map(day => {
        const dayLogs = productionLogs.filter(l => isSameDay(new Date(l.date), day));
        const dayExpenses = transactions.filter(t => t.type === "expense" && isSameDay(new Date(t.date), day));

        const { income, hppModal, realWasteCost } = getIncomeAndHpp(dayLogs);
        const operasional = dayExpenses.filter(t => operationalCategories.includes(t.category)).reduce((sum, t) => sum + t.amount, 0);
        return {
          name: format(day, "dd MMM"),
          pemasukan: income,
          pengeluaran: operasional + hppModal + realWasteCost,
          dateObj: day
        };
      });
    } else {
      const start = startOfYear(today);
      const end = endOfMonth(today);
      const months = eachMonthOfInterval({ start, end });

      data = months.map(month => {
        const monthStart = startOfMonth(month);
        const monthEnd = endOfMonth(month);

        const monthLogs = productionLogs.filter(l => {
          const d = new Date(l.date);
          return isWithinInterval(d, { start: monthStart, end: monthEnd });
        });
        const monthExpenses = transactions.filter(t => {
          const d = new Date(t.date);
          return t.type === "expense" && isWithinInterval(d, { start: monthStart, end: monthEnd });
        });

        const { income, hppModal, realWasteCost } = getIncomeAndHpp(monthLogs);
        const operasional = monthExpenses.filter(t => operationalCategories.includes(t.category)).reduce((sum, t) => sum + t.amount, 0);
        return {
          name: format(month, "MMM"),
          pemasukan: income,
          pengeluaran: operasional + hppModal + realWasteCost,
          dateObj: month
        };
      });
    }

    return data;
  }, [transactions, productionLogs, products, dateFilter, totalIncome, totalOperational, totalHppModal, totalRealWasteCost]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const pemasukan = payload[0]?.value || 0;
      const pengeluaran = payload[1]?.value || 0;
      const laba = pemasukan - pengeluaran;
      return (
        <div className="bg-white p-4 rounded-2xl shadow-xl border border-gray-100 font-inter">
          <p className="font-bold text-gray-800 mb-2">{label}</p>
          <div className="space-y-1">
            <p className="text-sm text-green-600 flex justify-between gap-4">
              <span>Pemasukan Kotor:</span> <span>{formatCurrency(pemasukan)}</span>
            </p>
            <p className="text-sm text-pink-500 flex justify-between gap-4">
              <span>Total Biaya (HPP+Opr):</span> <span>{formatCurrency(pengeluaran)}</span>
            </p>
            <div className="pt-2 mt-2 border-t border-gray-100">
              <p className="text-sm font-bold text-gray-800 flex justify-between gap-4">
                <span>Laba Bersih:</span> <span>{formatCurrency(laba)}</span>
              </p>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  // 2. Horizontal Bar Chart (Top 5 Products)
  const topProductsData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredLogs.forEach(l => {
      if (l.productId) {
        counts[l.productId] = (counts[l.productId] || 0) + l.soldQuantity;
      }
    });

    const data = Object.keys(counts).map(pid => {
      const p = products.find(prod => prod.id === pid);
      return {
        name: p ? p.name.replace("Daifuku ", "") : "Unknown",
        terjual: counts[pid]
      };
    }).sort((a, b) => b.terjual - a.terjual).slice(0, 5); // Get Top 5

    return data;
  }, [filteredLogs, products]);

  // 3. Donut Chart (Channel Contribution - Profit per Kanal)
  const channelData = useMemo(() => {
    const channels: Record<string, number> = {};
    filteredLogs.forEach(log => {
      const canal = log.canal || "Lainnya";
      const product = products.find(p => p.id === log.productId);
      const hpp = log.hppSnapshot ?? (product?.hpp || 0);
      const price = log.priceSnapshot ?? (product?.price || 0);
      
      const gross = log.soldQuantity * (price - hpp);
      const margin = gross - ((log.realWaste || 0) * hpp);

      if (margin > 0) {
        channels[canal] = (channels[canal] || 0) + margin;
      }
    });

    return Object.keys(channels).map(canal => ({
      name: canal,
      value: channels[canal]
    }));
  }, [filteredLogs, products]);

  const COLORS = ['#FF65C5', '#FC98CA', '#FBD7EC', '#fcd34d', '#fbbf24'];

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">

      {/* Slicers (Filters) */}
      <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
        <div className="flex flex-col xl:flex-row items-center gap-6 xl:gap-12">
          <div className="flex items-center gap-2 text-gray-700 font-bold shrink-0 font-montserrat">
            <Filter size={20} className="text-primary" /> Filter Dashboard
          </div>

          {/* Date Range Slider (Middle) */}
          <div className="flex-1 w-full px-2">
            <div className="relative h-14 flex flex-col justify-center">
              <div className="flex justify-between text-[10px] font-bold text-gray-400 mb-1 px-1 font-inter">
                <span className="text-primary bg-primary/5 px-2 py-0.5 rounded border border-primary/10">{format(allDates[sliderRange[0]], "dd MMM")}</span>
                <span className="text-primary bg-primary/5 px-2 py-0.5 rounded border border-primary/10">{format(allDates[sliderRange[1]], "dd MMM")}</span>
              </div>
              <Slider
                range
                min={0}
                max={allDates.length - 1}
                value={sliderRange}
                onChange={(val) => {
                  setSliderRange(val as [number, number]);
                  setDateFilter("custom");
                }}
                styles={{
                  track: { backgroundColor: '#FF65C5', height: 6 },
                  rail: { backgroundColor: '#f3f4f6', height: 6 },
                  handle: {
                    width: 18,
                    height: 18,
                    marginTop: -6,
                    backgroundColor: '#ffffff',
                    border: '3px solid #FF65C5',
                    opacity: 1,
                    boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                    cursor: 'pointer'
                  }
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 shrink-0 font-inter">
            <div className="flex bg-gray-50 p-1 rounded-xl border border-gray-200">
              <button onClick={() => handleQuickFilter("today")} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${dateFilter === "today" ? "bg-white text-primary shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>Hari Ini</button>
              <button onClick={() => handleQuickFilter("7days")} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${dateFilter === "7days" ? "bg-white text-primary shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>7 Hari</button>
              <button onClick={() => handleQuickFilter("month")} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${dateFilter === "month" ? "bg-white text-primary shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>Bulan Ini</button>
              <button onClick={() => handleQuickFilter("all")} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${dateFilter === "all" ? "bg-white text-primary shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>Semua</button>
            </div>
            <select
              className="px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value as any)}
            >
              <option value="all">Semua Lokasi</option>
              <option value="Stand">Stand</option>
              <option value="Bazaar">Bazaar</option>
              <option value="Reseller">Reseller</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white p-4.5 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-3.5">
          <div className="p-2.5 bg-green-50 text-green-500 rounded-2xl shrink-0"><TrendingUp size={20} /></div>
          <div className="min-w-0">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider font-montserrat">Pemasukan</p>
            <h3 className="text-lg font-black text-gray-800 whitespace-nowrap tracking-tight font-inter">{formatCurrency(totalIncome)}</h3>
          </div>
        </div>
        <div className="bg-white p-4.5 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-3.5">
          <div className="p-2.5 bg-blue-50 text-blue-500 rounded-2xl shrink-0"><Package size={20} /></div>
          <div className="min-w-0">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider font-montserrat">HPP Modal</p>
            <h3 className="text-lg font-black text-gray-800 whitespace-nowrap tracking-tight font-inter">{formatCurrency(totalHppModal)}</h3>
          </div>
        </div>
        <div className="bg-white p-4.5 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-3.5">
          <div className="p-2.5 bg-red-50 text-red-500 rounded-2xl shrink-0"><TrendingDown size={20} /></div>
          <div className="min-w-0">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider font-montserrat">Pengeluaran</p>
            <h3 className="text-lg font-black text-gray-800 whitespace-nowrap tracking-tight font-inter">{formatCurrency(totalOperational)}</h3>
          </div>
        </div>
        <div className="bg-white p-4.5 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-3.5 border-l-4 border-l-primary">
          <div className="p-2.5 bg-emerald-50 text-emerald-500 rounded-2xl shrink-0"><DollarSign size={20} /></div>
          <div className="min-w-0">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider font-montserrat">Laba Bersih</p>
            <h3 className={`text-lg font-black whitespace-nowrap tracking-tight font-inter ${netIncome >= 0 ? "text-emerald-600" : "text-red-600"}`}>{formatCurrency(netIncome)}</h3>
          </div>
        </div>
        <div className="bg-primary p-4.5 rounded-3xl shadow-lg shadow-primary/30 flex items-center gap-3.5 text-white transform hover:scale-[1.02] transition-transform">
          <div className="p-2.5 bg-white/20 rounded-2xl shrink-0"><Package size={20} /></div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-white/90 uppercase tracking-wider font-montserrat">Zakat (Bulan Ini)</p>
            <h3 className="text-lg font-black whitespace-nowrap tracking-tight font-inter">{formatCurrency(zakat)}</h3>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top 5 Products Bar Chart */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
          <h3 className="text-base font-bold text-gray-800 mb-1 font-montserrat">Top 5 Produk Terlaris</h3>
          <p className="text-xs text-gray-400 mb-4 font-inter">Jumlah unit terjual (Hero Product)</p>
          <div className="h-[250px] w-full">
            {topProductsData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProductsData} layout="vertical" margin={{ top: 0, right: 0, left: 30, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                  <XAxis type="number" hide />
                  <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} fontSize={10} stroke="#4b5563" />
                  <RechartsTooltip cursor={{ fill: 'transparent' }} contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.05)' }} />
                  <Bar dataKey="terjual" fill="#FF65C5" radius={[0, 4, 4, 0]} barSize={20}>
                    {topProductsData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-gray-400 text-xs font-inter">Tidak ada data untuk filter ini.</div>
            )}
          </div>
        </div>

        {/* Channel Contribution Donut Chart */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
          <h3 className="text-base font-bold text-gray-800 mb-1 font-montserrat">Profit per Kanal</h3>
          <p className="text-xs text-gray-400 mb-4 font-inter">Persentase Laba Kotor (Margin) per kanal</p>
          <div className="h-[250px] w-full">
            {channelData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={channelData}
                    cx="50%"
                    cy="45%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {channelData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip formatter={(value: any) => formatCurrency(Number(value) || 0)} contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.05)' }} />
                  <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '11px', fontFamily: 'Inter' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-gray-400 text-xs font-inter">Tidak ada data untuk filter ini.</div>
            )}
          </div>
        </div>
      </div>

      {/* Financial Full-Width Chart */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-base font-bold text-gray-800 mb-1 font-montserrat">Tren Keuangan {dateFilter === "all" ? "Tahunan" : "Berkala"}</h3>
            <p className="text-xs text-gray-400 font-inter">Perbandingan Total Margin vs Pengeluaran</p>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-bold text-gray-500 font-inter">
            <div className="flex items-center gap-1.5 text-green-600">
              <div className="w-2.5 h-2.5 rounded-full bg-green-500"></div> Total Margin
            </div>
            <div className="flex items-center gap-1.5 text-pink-500">
              <div className="w-2.5 h-2.5 rounded-full bg-pink-500"></div> Pengeluaran
            </div>
          </div>
        </div>

        <div className="h-[350px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={areaChartData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="colorPemasukan" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorPengeluaran" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FF65C5" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#FF65C5" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
              <XAxis
                dataKey="name"
                stroke="#9ca3af"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                dy={10}
              />
              <YAxis
                stroke="#9ca3af"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => `Rp${value / 1000000}jt`}
              />
              <RechartsTooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="pemasukan"
                name="Pemasukan"
                stroke="#22c55e"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#colorPemasukan)"
              />
              <Area
                type="monotone"
                dataKey="pengeluaran"
                name="Pengeluaran"
                stroke="#FF65C5"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#colorPengeluaran)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

    </div>
  );
}

// ============================================================================
// ADMIN DASHBOARD COMPONENT
// ============================================================================
function AdminDashboard() {
  const {
    preOrders,
    products,
    stocks,
    transactions,
    productionLogs,
    rawMaterials,
    stockTransfers
  } = useData();

  // ── DATE FILTER STATE ──────────────────────────────────────────────────────
  const allDates = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const startYear = Math.min(2026, currentYear);
    const endYear = Math.max(2026, currentYear);
    return eachDayOfInterval({ start: new Date(startYear, 0, 1), end: new Date(endYear, 11, 31) });
  }, []);

  const initialTodayIdx = useMemo(() => {
    const idx = allDates.findIndex(d => isSameDay(d, new Date()));
    return idx === -1 ? 0 : idx;
  }, [allDates]);

  const [sliderRange, setSliderRange] = useState<[number, number]>([initialTodayIdx, initialTodayIdx]);
  const [dateFilter, setDateFilter] = useState<"today" | "7days" | "month" | "all" | "custom">("today");

  const handleQuickFilter = (type: "today" | "7days" | "month" | "all") => {
    setDateFilter(type);
    const today = startOfDay(new Date());
    let startIdx = 0;
    if (type === "today") { startIdx = initialTodayIdx; }
    else if (type === "7days") { startIdx = Math.max(0, initialTodayIdx - 6); }
    else if (type === "month") {
      const startOfM = startOfMonth(today);
      startIdx = allDates.findIndex(d => isSameDay(d, startOfM));
    }
    if (startIdx === -1) startIdx = 0;
    setSliderRange([startIdx, type === "all" ? allDates.length - 1 : initialTodayIdx]);
  };

  const filterStart = useMemo(() => startOfDay(allDates[sliderRange[0]]), [allDates, sliderRange]);
  const filterEnd   = useMemo(() => endOfDay(allDates[sliderRange[1]]),   [allDates, sliderRange]);

  const filterLabel = useMemo(() => {
    if (dateFilter === "today")  return "Hari Ini";
    if (dateFilter === "7days")  return "7 Hari Terakhir";
    if (dateFilter === "month")  return "Bulan Ini";
    if (dateFilter === "all")    return "Semua Data";
    return `${format(filterStart, "dd MMM")} – ${format(filterEnd, "dd MMM")}`;
  }, [dateFilter, filterStart, filterEnd]);

  // ── FILTERED DATA ──────────────────────────────────────────────────────────
  const filteredPOs = useMemo(() => preOrders.filter(po => {
    const d = new Date(po.pickupDate);
    return d >= filterStart && d <= filterEnd;
  }), [preOrders, filterStart, filterEnd]);

  const filteredLogs = useMemo(() => productionLogs.filter(log => {
    const d = new Date(log.date);
    return d >= filterStart && d <= filterEnd;
  }), [productionLogs, filterStart, filterEnd]);

  const filteredTxs = useMemo(() => transactions.filter(t => {
    const d = new Date(t.date);
    return d >= filterStart && d <= filterEnd;
  }), [transactions, filterStart, filterEnd]);

  // ── SCORECARDS ─────────────────────────────────────────────────────────────
  const omset = useMemo(() => {
    if (filteredLogs.length > 0) {
      return filteredLogs.reduce((sum, log) => {
        const p = products.find(prod => prod.id === log.productId);
        return sum + log.soldQuantity * (log.priceSnapshot ?? (p?.price || 0));
      }, 0);
    }
    return filteredPOs.reduce((sum, po) => {
      const p = products.find(prod => prod.id === po.productId);
      return sum + (p?.price || 0) * po.quantity;
    }, 0);
  }, [filteredLogs, filteredPOs, products]);

  const soldQty = useMemo(() => {
    if (filteredLogs.length > 0) return filteredLogs.reduce((s, l) => s + l.soldQuantity, 0);
    return filteredPOs.reduce((s, po) => s + po.quantity, 0);
  }, [filteredLogs, filteredPOs]);

  const hppTotal = useMemo(() => {
    if (filteredLogs.length > 0) {
      return filteredLogs.reduce((sum, log) => {
        const p = products.find(prod => prod.id === log.productId);
        return sum + log.soldQuantity * (log.hppSnapshot ?? (p?.hpp || 0));
      }, 0);
    }
    return filteredPOs.reduce((sum, po) => {
      const p = products.find(prod => prod.id === po.productId);
      return sum + (p?.hpp || 0) * po.quantity;
    }, 0);
  }, [filteredLogs, filteredPOs, products]);

  const wasteCost    = useMemo(() => filteredLogs.reduce((sum, log) => {
    const p = products.find(prod => prod.id === log.productId);
    return sum + (log.realWaste || 0) * (log.hppSnapshot ?? (p?.hpp || 0));
  }, 0), [filteredLogs, products]);

  const expenseAmount = useMemo(() => filteredTxs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0), [filteredTxs]);
  const netProfit     = useMemo(() => omset - hppTotal - expenseAmount - wasteCost, [omset, hppTotal, expenseAmount, wasteCost]);

  const criticalRawMaterials      = useMemo(() => rawMaterials.filter(rm => rm.currentStock <= rm.minStock), [rawMaterials]);
  const criticalRawMaterialsCount = criticalRawMaterials.length;

  // ── CHART DATA ─────────────────────────────────────────────────────────────
  const formatCompactRp = (val: number) => {
    const abs = Math.abs(val);
    const sign = val < 0 ? "-" : "";
    if (abs >= 1_000_000) return `${sign}Rp${(abs / 1_000_000).toFixed(1)}jt`;
    if (abs >= 1_000) return `${sign}Rp${Math.round(abs / 1_000)}k`;
    return `${sign}Rp${abs}`;
  };

  // 1. Line Chart: Tren Arus Kas & Profitabilitas (Omzet, Total Biaya, Laba Bersih)
  const profitabilityTrendData = useMemo(() => {
    const computeBucket = (
      logsInBucket: typeof filteredLogs,
      txsInBucket: typeof filteredTxs
    ) => {
      const logOmzet = logsInBucket.reduce((sum, log) => {
        const p = products.find(prod => prod.id === log.productId);
        return sum + log.soldQuantity * (log.priceSnapshot ?? (p?.price || 0));
      }, 0);
      const logHpp = logsInBucket.reduce((sum, log) => {
        const p = products.find(prod => prod.id === log.productId);
        return sum + log.soldQuantity * (log.hppSnapshot ?? (p?.hpp || 0));
      }, 0);
      const logWaste = logsInBucket.reduce((sum, log) => {
        const p = products.find(prod => prod.id === log.productId);
        return sum + (log.realWaste || 0) * (log.hppSnapshot ?? (p?.hpp || 0));
      }, 0);
      const txIncome = txsInBucket
        .filter(t => t.type === "income")
        .reduce((s, t) => s + t.amount, 0);
      const txExpense = txsInBucket
        .filter(t => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0);

      const omzetVal = logOmzet > 0 ? logOmzet : txIncome;
      const totalBiaya = txExpense + logHpp + logWaste;
      const labaBersih = omzetVal - totalBiaya;
      return { omzet: omzetVal, biaya: totalBiaya, labaBersih };
    };

    const days = eachDayOfInterval({ start: filterStart, end: filterEnd });
    if (days.length > 60) {
      return eachMonthOfInterval({ start: filterStart, end: filterEnd }).map(month => {
        const ms = startOfMonth(month);
        const me = endOfMonth(month);
        const bucketLogs = filteredLogs.filter(l => isWithinInterval(new Date(l.date), { start: ms, end: me }));
        const bucketTxs = filteredTxs.filter(t => isWithinInterval(new Date(t.date), { start: ms, end: me }));
        return { label: format(month, "MMM"), ...computeBucket(bucketLogs, bucketTxs) };
      });
    }
    return days.map(day => {
      const ds = format(day, "yyyy-MM-dd");
      const bucketLogs = filteredLogs.filter(l => l.date.startsWith(ds));
      const bucketTxs = filteredTxs.filter(t => t.date.startsWith(ds));
      return { label: format(day, "dd MMM"), ...computeBucket(bucketLogs, bucketTxs) };
    });
  }, [filteredLogs, filteredTxs, products, filterStart, filterEnd]);

  // 2. Horizontal Bar Chart: Top 5 Distribusi Stok per Lokasi (khusus kanal/stand/reseller, tanpa Gudang Pusat)
  const stockByLocationData = useMemo(() => {
    const locMap: Record<string, number> = {};

    stockTransfers
      .filter(t => {
        const d = new Date(t.date);
        return d >= filterStart && d <= filterEnd;
      })
      .forEach(t => {
        const dest = (t.destination || "Lainnya").trim();
        if (dest.toLowerCase() === "gudang pusat") return;
        locMap[dest] = (locMap[dest] || 0) + t.quantity;
      });

    return Object.entries(locMap)
      .map(([name, qty]) => ({ name, qty }))
      .filter(item => item.qty > 0)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [stockTransfers, filterStart, filterEnd]);

  const hasStockLocationData = useMemo(
    () => stockByLocationData.some(d => d.qty > 0),
    [stockByLocationData]
  );

  // 3. Horizontal Bar Chart: Performa Penjualan per Stand/Kanal
  const channelSalesData = useMemo(() => {
    const map: Record<string, { qty: number; revenue: number }> = {};

    filteredLogs.forEach(log => {
      const name = (log.subLocation || log.canal || "Lainnya").trim();
      const p = products.find(prod => prod.id === log.productId);
      const price = log.priceSnapshot ?? (p?.price || 0);
      if (!map[name]) map[name] = { qty: 0, revenue: 0 };
      map[name].qty += log.soldQuantity;
      map[name].revenue += log.soldQuantity * price;
    });

    filteredPOs.forEach(po => {
      const name = (po.resellerName ? `PO: ${po.resellerName}` : "Reseller").trim();
      const p = products.find(prod => prod.id === po.productId);
      const price = p?.price || 0;
      if (!map[name]) map[name] = { qty: 0, revenue: 0 };
      map[name].qty += po.quantity;
      map[name].revenue += po.quantity * price;
    });

    return Object.entries(map)
      .map(([name, data]) => ({ name, ...data }))
      .filter(item => item.qty > 0 || item.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [filteredLogs, filteredPOs, products]);

  // 4. Grouped Bar Chart: Top 5 Produk Terlaris vs Waste
  const topProductsVsWasteData = useMemo(() => {
    const map: Record<string, { name: string; sold: number; waste: number }> = {};

    filteredLogs.forEach(log => {
      const p = products.find(prod => prod.id === log.productId);
      const name = p?.name || `Produk #${log.productId}`;
      if (!map[log.productId]) map[log.productId] = { name, sold: 0, waste: 0 };
      map[log.productId].sold += log.soldQuantity || 0;
      map[log.productId].waste += (log.realWaste || 0) + (log.reusableWaste || 0);
    });

    return Object.values(map)
      .filter(item => item.sold > 0 || item.waste > 0)
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 5);
  }, [filteredLogs, products]);

  const LOCATION_COLORS = ["#FF65C5", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#06b6d4", "#f43f5e"];

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(val);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-800 tracking-tight flex items-center gap-2">
            <Activity className="text-primary" size={24} /> Pusat Komando Admin
          </h1>
          <p className="text-xs text-gray-500 mt-0.5 font-inter">Metrik operasional terpusat Daifukumoy Management System.</p>
        </div>
        <div className="flex items-center gap-2 bg-gray-50 px-3.5 py-1.5 rounded-2xl border border-gray-100 shrink-0">
          <Clock size={14} className="text-primary" />
          <span className="text-xs font-bold text-gray-700 font-inter">{format(new Date(), "EEEE, d MMMM yyyy", {})}</span>
        </div>
      </div>

      {/* Date Filter Bar */}
      <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
        <div className="flex flex-col xl:flex-row items-center gap-6 xl:gap-12">
          <div className="flex items-center gap-2 text-gray-700 font-bold shrink-0 font-montserrat">
            <Filter size={20} className="text-primary" />
            <span className="text-sm">Filter Dashboard</span>
            <span className="ml-1 text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">{filterLabel}</span>
          </div>

          {/* Date Range Slider */}
          <div className="flex-1 w-full px-2">
            <div className="relative h-14 flex flex-col justify-center">
              <div className="flex justify-between text-[10px] font-bold text-gray-400 mb-1 px-1 font-inter">
                <span className="text-primary bg-primary/5 px-2 py-0.5 rounded border border-primary/10">{format(allDates[sliderRange[0]], "dd MMM yyyy")}</span>
                <span className="text-primary bg-primary/5 px-2 py-0.5 rounded border border-primary/10">{format(allDates[sliderRange[1]], "dd MMM yyyy")}</span>
              </div>
              <Slider
                range min={0} max={allDates.length - 1} value={sliderRange}
                onChange={(val) => { setSliderRange(val as [number, number]); setDateFilter("custom"); }}
                styles={{
                  track: { backgroundColor: '#FF65C5', height: 6 },
                  rail:  { backgroundColor: '#f3f4f6', height: 6 },
                  handle: { width: 18, height: 18, marginTop: -6, backgroundColor: '#ffffff', border: '3px solid #FF65C5', opacity: 1, boxShadow: '0 2px 4px rgba(0,0,0,0.1)', cursor: 'pointer' }
                }}
              />
            </div>
          </div>

          {/* Quick Filters */}
          <div className="flex bg-gray-50 p-1 rounded-xl border border-gray-200 shrink-0 font-inter">
            <button onClick={() => handleQuickFilter("today")} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${dateFilter === "today" ? "bg-white text-primary shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>Hari Ini</button>
            <button onClick={() => handleQuickFilter("7days")} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${dateFilter === "7days" ? "bg-white text-primary shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>7 Hari</button>
            <button onClick={() => handleQuickFilter("month")} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${dateFilter === "month" ? "bg-white text-primary shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>Bulan Ini</button>
            <button onClick={() => handleQuickFilter("all")}   className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${dateFilter === "all"   ? "bg-white text-primary shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>Semua</button>
          </div>
        </div>
      </div>

      {/* Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 font-inter">
        <div className="bg-white p-4.5 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-3.5">
          <div className="w-10 h-10 bg-green-50 text-green-500 rounded-2xl flex items-center justify-center shrink-0"><DollarSign size={20} /></div>
          <div><p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-montserrat">Omset</p><h3 className="text-lg font-black text-gray-800 mt-0.5 truncate">{formatCurrency(omset)}</h3><p className="text-[9px] text-green-500 font-semibold mt-0.5">{soldQty} pcs moci</p></div>
        </div>
        <div className="bg-white p-4.5 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-3.5">
          <div className="w-10 h-10 bg-blue-50 text-blue-500 rounded-2xl flex items-center justify-center shrink-0"><Package size={20} /></div>
          <div><p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-montserrat">HPP Modal</p><h3 className="text-lg font-black text-gray-800 mt-0.5 truncate">{formatCurrency(hppTotal)}</h3><p className="text-[9px] text-blue-500 font-semibold mt-0.5">Total modal produksi</p></div>
        </div>
        <div className="bg-white p-4.5 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-3.5">
          <div className="w-10 h-10 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center shrink-0"><CreditCard size={20} /></div>
          <div><p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-montserrat">Pengeluaran</p><h3 className="text-lg font-black text-gray-800 mt-0.5 truncate">{formatCurrency(expenseAmount)}</h3><p className="text-[9px] text-red-500 font-semibold mt-0.5">Operasional periode ini</p></div>
        </div>
        <div className="bg-white p-4.5 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-3.5">
          <div className="w-10 h-10 bg-emerald-100/80 text-emerald-700 rounded-2xl flex items-center justify-center shrink-0"><Wallet size={20} /></div>
          <div><p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-montserrat">Laba Bersih</p><h3 className={`text-lg font-black mt-0.5 truncate ${netProfit >= 0 ? "text-emerald-700" : "text-red-600"}`}>{formatCurrency(netProfit)}</h3><p className="text-[9px] text-emerald-600 font-semibold mt-0.5">Omset - HPP - Pengeluaran</p></div>
        </div>
        <div className="bg-white p-4.5 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-3.5">
          <div className="w-10 h-10 bg-amber-50 text-amber-500 rounded-2xl flex items-center justify-center shrink-0"><Utensils size={20} /></div>
          <div><p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-montserrat">Bahan Kritis</p><h3 className="text-xl font-black text-gray-800 mt-0.5">{criticalRawMaterialsCount} Item</h3><p className="text-[9px] text-amber-500 font-semibold mt-0.5">Di bawah batas aman</p></div>
        </div>
      </div>

      {/* Baris 2 (full-width): Line Chart Tren Arus Kas & Profitabilitas */}
      <div className="w-full bg-white p-6 rounded-3xl shadow-sm border border-gray-100 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-gray-800 font-montserrat">Tren Arus Kas &amp; Profitabilitas</h3>
            <p className="text-xs text-gray-400 font-inter">Perbandingan Omzet, Total Biaya/Pengeluaran, dan Laba Bersih ({filterLabel})</p>
          </div>
        </div>
        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={profitabilityTrendData} margin={{ top: 10, right: 20, left: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
              <XAxis dataKey="label" stroke="#9ca3af" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#9ca3af" fontSize={11} tickLine={false} axisLine={false} tickFormatter={formatCompactRp} width={64} />
              <RechartsTooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  return (
                    <div className="bg-white/95 backdrop-blur-sm p-3.5 rounded-2xl shadow-xl border border-gray-100 text-xs font-inter space-y-1.5 min-w-[210px]">
                      <p className="font-bold text-gray-800 border-b border-gray-100 pb-1.5">{label}</p>
                      {payload.map((entry: any) => (
                        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
                          <span className="flex items-center gap-1.5 text-gray-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                            {entry.name}
                          </span>
                          <span className={`font-bold ${entry.dataKey === "labaBersih" && entry.value < 0 ? "text-red-500" : "text-gray-800"}`}>
                            {formatCurrency(Number(entry.value || 0))}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                }}
              />
              <Legend iconType="circle" wrapperStyle={{ fontSize: "11px", fontFamily: "Inter", paddingTop: "8px" }} />
              <Line type="monotone" dataKey="omzet" name="Omzet" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              <Line type="monotone" dataKey="biaya" name="Total Biaya / Pengeluaran" stroke="#f43f5e" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              <Line type="monotone" dataKey="labaBersih" name="Laba Bersih" stroke="#3b82f6" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Baris 3 (3 Kolom Sejajar, Tanpa Scrollbar, Maks 5 Bar, Tinggi Seragam) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Card 1: Top 5 Distribusi Stok per Lokasi */}
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex flex-col h-full space-y-4">
          <div>
            <h3 className="text-base font-bold text-gray-800 font-montserrat">Top 5 Distribusi Stok</h3>
            <p className="text-xs text-gray-400 font-inter">Sebaran stok di kanal/stand/reseller (pcs)</p>
          </div>
          <div className="h-[280px] w-full flex items-center justify-center">
            {hasStockLocationData ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockByLocationData} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                  <XAxis type="number" stroke="#9ca3af" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#4b5563"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    width={96}
                    tickFormatter={(val: string) => (val.length > 14 ? `${val.slice(0, 13)}…` : val)}
                  />
                  <RechartsTooltip
                    cursor={{ fill: "#fdf2f8" }}
                    contentStyle={{ borderRadius: "14px", border: "none", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.08)", fontSize: "12px" }}
                    formatter={(value: any) => [`${value} pcs`, "Jumlah Stok"]}
                  />
                  <Bar dataKey="qty" name="Stok" radius={[0, 8, 8, 0]} barSize={22}>
                    {stockByLocationData.map((entry, idx) => (
                      <Cell key={entry.name} fill={LOCATION_COLORS[idx % LOCATION_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center text-xs text-gray-400 font-inter">
                Belum ada data distribusi stok pada periode ini.
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Top 5 Performa Penjualan per Stand/Kanal */}
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex flex-col h-full space-y-4">
          <div>
            <h3 className="text-base font-bold text-gray-800 font-montserrat">Top 5 Penjualan Kanal</h3>
            <p className="text-xs text-gray-400 font-inter">Nominal (Rp) &amp; total pcs terjual tertinggi</p>
          </div>
          <div className="h-[280px] w-full flex items-center justify-center">
            {channelSalesData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={channelSalesData} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                  <XAxis type="number" stroke="#9ca3af" fontSize={10} tickLine={false} axisLine={false} tickFormatter={formatCompactRp} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#4b5563"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    width={96}
                    tickFormatter={(val: string) => (val.length > 14 ? `${val.slice(0, 13)}…` : val)}
                  />
                  <RechartsTooltip
                    cursor={{ fill: "#fdf2f8" }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const row = payload[0].payload;
                      return (
                        <div className="bg-white p-3 rounded-2xl shadow-xl border border-gray-100 text-xs font-inter space-y-1">
                          <p className="font-bold text-gray-800">{row.name}</p>
                          <p className="text-emerald-600 font-bold">{formatCurrency(row.revenue)}</p>
                          <p className="text-gray-500 font-medium">{row.qty} pcs terjual</p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="revenue" name="Penjualan (Rp)" fill="#FF65C5" radius={[0, 8, 8, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center text-xs text-gray-400 font-inter">
                Belum ada data penjualan kanal pada periode ini.
              </div>
            )}
          </div>
        </div>

        {/* Card 3: Top 5 Produk Terlaris vs Waste */}
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex flex-col h-full space-y-4">
          <div>
            <h3 className="text-base font-bold text-gray-800 font-montserrat">Top 5 Produk vs Waste</h3>
            <p className="text-xs text-gray-400 font-inter">Perbandingan terjual (pcs) vs waste (pcs)</p>
          </div>
          <div className="h-[280px] w-full flex items-center justify-center">
            {topProductsVsWasteData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProductsVsWasteData} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                  <XAxis type="number" stroke="#9ca3af" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#4b5563"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    width={96}
                    tickFormatter={(val: string) => (val.length > 14 ? `${val.slice(0, 13)}…` : val)}
                  />
                  <RechartsTooltip
                    cursor={{ fill: "#f8fafc" }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const row = payload[0].payload;
                      const total = row.sold + row.waste;
                      const wastePct = total > 0 ? ((row.waste / total) * 100).toFixed(1) : "0.0";
                      return (
                        <div className="bg-white p-3 rounded-2xl shadow-xl border border-gray-100 text-xs font-inter space-y-1">
                          <p className="font-bold text-gray-800">{row.name}</p>
                          <p className="text-emerald-600 font-bold">Terjual: {row.sold} pcs</p>
                          <p className="text-rose-500 font-bold">Waste: {row.waste} pcs ({wastePct}%)</p>
                        </div>
                      );
                    }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: "10px", fontFamily: "Inter", paddingTop: "6px" }} />
                  <Bar dataKey="sold" name="Terjual" fill="#10b981" radius={[0, 6, 6, 0]} barSize={10} />
                  <Bar dataKey="waste" name="Waste" fill="#f43f5e" radius={[0, 6, 6, 0]} barSize={10} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center text-xs text-gray-400 font-inter">
                Belum ada data penjualan &amp; waste produk pada periode ini.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN PAGE ROUTER COMPONENT
// ============================================================================
export default function DashboardPage() {
  const { currentUser, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (currentUser?.role === "owner") {
    return <OwnerDashboard />;
  }

  return <AdminDashboard />;
}