import React, { useState } from "react";
import { Invoice, UserProfile, Workspace } from "../types";
import { formatCurrency } from "../utils";
import { 
  DollarSign, 
  Calendar, 
  FileText, 
  TrendingUp, 
  Tag, 
  ShoppingBag, 
  ArrowUpRight,
  PackageCheck,
  PlusCircle,
  Zap,
  ChevronDown,
  Check,
  AlertCircle,
  TrendingDown,
  Store,
  Compass
} from "lucide-react";
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  PieChart, 
  Pie, 
  Cell 
} from "recharts";
import ManualExpenseModal from "./ManualExpenseModal";
import QuickExpenseModal from "./QuickExpenseModal";

interface DashboardViewProps {
  invoices: Invoice[];
  userProfile: UserProfile | null;
  memberProfiles?: { [uid: string]: UserProfile };
  onNavigateToUpload: () => void;
  onNavigateToInvoices: () => void;
  workspaceCurrency: string;
  defaultWorkspaceCurrency: string;
  onRefresh: () => void;
  dateFilter: {
    type: string;
    startDate: string;
    endDate: string;
    label: string;
  };
  onCurrencyChange: (curr: string) => void;
  onDateFilterChange: (filter: { type: string; startDate: string; endDate: string; label: string }) => void;
  onResetFilters: () => void;
  workspaceName: string;
  workspace?: Workspace | null;
}

const currencySymbols: { [key: string]: string } = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "د.إ",
  BDT: "৳",
  NPR: "Rs",
  PKR: "Rs",
  AUD: "A$",
  CAD: "C$",
};

export default function DashboardView({ 
  invoices, 
  userProfile, 
  memberProfiles = {},
  onNavigateToUpload, 
  onNavigateToInvoices,
  workspaceCurrency,
  defaultWorkspaceCurrency,
  onRefresh,
  dateFilter,
  onCurrencyChange,
  onDateFilterChange,
  onResetFilters,
  workspaceName,
  workspace
}: DashboardViewProps) {
  const [showManualModal, setShowManualModal] = useState(false);
  const [showQuickModal, setShowQuickModal] = useState(false);
  const [showCurrencyDropdown, setShowCurrencyDropdown] = useState(false);
  const [showDateFilterPopup, setShowDateFilterPopup] = useState(false);

  const [customStartDate, setCustomStartDate] = useState(dateFilter.startDate || "");
  const [customEndDate, setCustomEndDate] = useState(dateFilter.endDate || "");

  const activeSymbol = currencySymbols[workspaceCurrency] || "₹";

  // Calculate statistics on current filtered invoices list
  const totalExpenses = invoices.reduce((sum, inv) => sum + (inv.grandTotal || 0), 0);
  
  // Current month expenses (for the "This Month" card, we'll sum up what's in the current month in filtered invoices)
  const now = new Date();
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`; // YYYY-MM
  const expensesThisMonth = invoices
    .filter((inv) => inv.date && inv.date.startsWith(currentYearMonth))
    .reduce((sum, inv) => sum + (inv.grandTotal || 0), 0);

  const totalInvoicesCount = invoices.length;
  const recentInvoices = [...invoices]
    .sort((a, b) => new Date(b.date + "T" + (b.time || "00:00")).getTime() - new Date(a.date + "T" + (a.time || "00:00")).getTime())
    .slice(0, 5);

  // Smart Dashboard Additional Stats Calculations:
  const todayStr = new Date().toISOString().split("T")[0];
  const yesterdayStr = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split("T")[0];
  })();

  const todayExpenses = invoices
    .filter((inv) => inv.date === todayStr)
    .reduce((sum, inv) => sum + (inv.grandTotal || 0), 0);

  const yesterdayExpenses = invoices
    .filter((inv) => inv.date === yesterdayStr)
    .reduce((sum, inv) => sum + (inv.grandTotal || 0), 0);

  const highestExpense = invoices.length > 0 
    ? Math.max(...invoices.map(inv => inv.grandTotal || 0)) 
    : 0;

  const lowestExpense = invoices.length > 0
    ? Math.min(...invoices.map(inv => inv.grandTotal || 0))
    : 0;

  // Average Daily Expense (total grandTotal divided by number of unique days)
  const uniqueDates = new Set(invoices.map(inv => inv.date).filter(Boolean));
  const avgDailyExpense = uniqueDates.size > 0 ? (totalExpenses / uniqueDates.size) : 0;

  // Most Purchased Brand (frequency)
  const brandCounts: { [brand: string]: number } = {};
  invoices.forEach((inv) => {
    const brand = inv.brand?.trim() || "Generic";
    brandCounts[brand] = (brandCounts[brand] || 0) + 1;
  });
  let mostPurchasedBrand = "N/A";
  let maxBrandCount = 0;
  Object.entries(brandCounts).forEach(([brand, count]) => {
    if (count > maxBrandCount) {
      maxBrandCount = count;
      mostPurchasedBrand = brand;
    }
  });

  // Most Visited Shop (frequency)
  const shopCounts: { [shop: string]: number } = {};
  invoices.forEach((inv) => {
    const shop = inv.shopName?.trim() || "Unknown";
    shopCounts[shop] = (shopCounts[shop] || 0) + 1;
  });
  let mostVisitedShop = "N/A";
  let maxShopCount = 0;
  Object.entries(shopCounts).forEach(([shop, count]) => {
    if (count > maxShopCount) {
      maxShopCount = count;
      mostVisitedShop = shop;
    }
  });

  const totalTransactions = invoices.length;

  // Top purchased brands
  const brandExpenses: { [brand: string]: number } = {};
  invoices.forEach((inv) => {
    const brand = inv.brand?.trim() || "Unknown";
    if (inv.grandTotal) {
      brandExpenses[brand] = (brandExpenses[brand] || 0) + inv.grandTotal;
    }
  });
  const topBrands = Object.entries(brandExpenses)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, amount]) => ({ name, amount }));

  // Top purchased products
  const productExpenses: { [prod: string]: number } = {};
  invoices.forEach((inv) => {
    const prod = inv.productName?.trim() || "Unknown Item";
    if (inv.grandTotal) {
      productExpenses[prod] = (productExpenses[prod] || 0) + inv.grandTotal;
    }
  });
  const topProducts = Object.entries(productExpenses)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, amount]) => ({ name, amount }));

  // Monthly Expense Chart Data (last 6 months)
  const monthlyDataMap: { [month: string]: number } = {};
  
  // Initialize last 6 months
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const label = d.toLocaleString("default", { month: "short", year: "2-digit" });
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthlyDataMap[key] = 0;
  }

  invoices.forEach((inv) => {
    if (inv.date) {
      const parts = inv.date.split("-");
      if (parts.length >= 2) {
        const key = `${parts[0]}-${parts[1]}`;
        if (monthlyDataMap[key] !== undefined) {
          monthlyDataMap[key] += inv.grandTotal || 0;
        }
      }
    }
  });

  const monthlyChartData = Object.entries(monthlyDataMap).map(([key, amount]) => {
    const [yr, mo] = key.split("-");
    const d = new Date(parseInt(yr), parseInt(mo) - 1, 1);
    return {
      month: d.toLocaleString("default", { month: "short" }),
      amount: Math.round(amount * 100) / 100,
    };
  });

  // Category chart data
  const categoriesList = [
    "Grocery",
    "Electronics",
    "Medicine",
    "Fashion",
    "Stationery",
    "Restaurant",
    "Household",
    "Others"
  ];
  
  const categoryExpenses: { [cat: string]: number } = {};
  categoriesList.forEach((c) => {
    categoryExpenses[c] = 0;
  });

  invoices.forEach((inv) => {
    const cat = inv.category || "Others";
    if (categoryExpenses[cat] !== undefined) {
      categoryExpenses[cat] += inv.grandTotal || 0;
    } else {
      categoryExpenses["Others"] = (categoryExpenses["Others"] || 0) + (inv.grandTotal || 0);
    }
  });

  const categoryChartData = Object.entries(categoryExpenses)
    .filter(([_, amount]) => amount > 0)
    .map(([name, value]) => ({
      name,
      value: Math.round(value * 100) / 100,
    }));

  const COLORS = [
    "#10b981", // Grocery (Emerald)
    "#3b82f6", // Electronics (Blue)
    "#ec4899", // Medicine (Pink)
    "#f59e0b", // Fashion (Amber)
    "#8b5cf6", // Stationery (Purple)
    "#ef4444", // Restaurant (Red)
    "#14b8a6", // Household (Teal)
    "#64748b"  // Others (Slate)
  ];

  const getBadgeIconAndLabel = (type?: string) => {
    switch (type) {
      case "manual":
        return { label: "Manual Entry", style: "bg-blue-50 text-blue-700 border-blue-100" };
      case "quick":
        return { label: "Quick Expense", style: "bg-purple-50 text-purple-700 border-purple-100" };
      default:
        return { label: "AI Invoice", style: "bg-emerald-50 text-emerald-700 border-emerald-100" };
    }
  };

  return (
    <div className="space-y-8 font-sans">
      {/* Top Welcome / Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
            Welcome back, <span className="text-emerald-600">{userProfile?.name || "Member"}</span>!
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Here is the financial status of your workspace. Default currency is <span className="font-bold text-slate-700">{defaultWorkspaceCurrency}</span>.
          </p>
        </div>

        {/* THREE PRIMARY ACTIONS - ALWAYS VISIBLE */}
        {userProfile?.role !== "viewer" && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              id="btn-nav-upload"
              onClick={onNavigateToUpload}
              className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-sm shadow-emerald-200/50 transition text-xs cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0" />
              <span>📷 Upload Invoice</span>
            </button>
            <button
              id="btn-manual-expense"
              onClick={() => setShowManualModal(true)}
              className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-sm shadow-blue-200/50 transition text-xs cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>✍️ Add Manually</span>
            </button>
            <button
              id="btn-quick-expense"
              onClick={() => setShowQuickModal(true)}
              className="flex items-center space-x-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-sm shadow-purple-200/50 transition text-xs cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 flex-shrink-0" />
              <span>⚡ Quick Spend</span>
            </button>
          </div>
        )}
      </div>

      {/* ACTIVE FILTER BAR */}
      <div className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 animate-in fade-in duration-300">
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Filters:</span>
          
          <div className="flex items-center gap-1.5 bg-slate-100 text-slate-700 px-3 py-1.5 rounded-xl border border-slate-200">
            <span className="text-slate-400">Workspace:</span>
            <span className="font-extrabold text-slate-800 uppercase">{workspaceName}</span>
          </div>

          <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-xl border border-emerald-100">
            <span className="text-emerald-500">Currency:</span>
            <span className="font-extrabold text-emerald-800">{workspaceCurrency}</span>
          </div>

          <div className="flex items-center gap-1.5 bg-blue-50 text-blue-700 px-3 py-1.5 rounded-xl border border-blue-100">
            <span className="text-blue-500">Date Range:</span>
            <span className="font-extrabold text-blue-800">{dateFilter.label}</span>
          </div>
        </div>

        <button
          onClick={onResetFilters}
          className="bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-950 font-bold py-2 px-4 rounded-xl transition text-xs flex items-center justify-center gap-1 cursor-pointer shadow-sm"
        >
          Reset Filters
        </button>
      </div>

      {workspaceCurrency !== defaultWorkspaceCurrency && (
        <div className="bg-amber-50 text-amber-800 border border-amber-200 rounded-2xl p-3.5 text-xs font-medium leading-normal flex items-start gap-2.5 shadow-sm animate-in fade-in duration-200">
          <span className="text-base">⚠️</span>
          <span>
            <strong>Exchange Notice:</strong> Currency symbol changed only. Amounts are not converted using live exchange rates.
          </span>
        </div>
      )}

      {/* Grid statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Total Expenses Card */}
        <div id="card-stat-total" className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between relative">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Expenses</span>
            <div className="text-2xl font-bold text-slate-800">{formatCurrency(totalExpenses, workspaceCurrency)}</div>
            <span className="text-xs text-slate-400 block pt-1">All time in this workspace</span>
          </div>
          <div 
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-600 p-4 rounded-2xl cursor-pointer transition relative flex items-center gap-1 group"
            onClick={() => setShowCurrencyDropdown(!showCurrencyDropdown)}
            title="Click to change currency filter"
          >
            <span className="text-xs font-bold font-mono bg-emerald-100 group-hover:bg-emerald-200 px-1.5 py-0.5 rounded">{workspaceCurrency}</span>
            <DollarSign className="w-5 h-5" />
            <ChevronDown className="w-3.5 h-3.5 text-emerald-500" />

            {showCurrencyDropdown && (
              <div 
                className="absolute right-0 top-full mt-2 w-64 bg-slate-900 border border-slate-800 text-slate-300 rounded-2xl shadow-xl z-50 p-2 text-xs divide-y divide-slate-800/50"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-2 text-slate-400 font-semibold tracking-wide text-[10px] uppercase">
                  Select Currency
                </div>
                <div className="py-1 max-h-56 overflow-y-auto space-y-0.5">
                  {Object.keys(currencySymbols).map((code) => {
                    const sym = currencySymbols[code];
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCurrencyChange(code);
                          setShowCurrencyDropdown(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition font-bold text-left ${
                          workspaceCurrency === code 
                            ? "bg-emerald-600 text-white" 
                            : "hover:bg-slate-800 text-slate-300"
                        }`}
                      >
                        <span>{code} ({sym})</span>
                        {workspaceCurrency === code && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                    );
                  })}
                </div>
                {workspaceCurrency !== defaultWorkspaceCurrency && (
                  <div className="p-2 text-[9px] text-amber-400/90 leading-normal font-semibold">
                    ⚠️ Currency symbol changed only. Amounts are not converted using live exchange rates.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Month Expenses Card */}
        <div id="card-stat-month" className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between relative">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">This Month</span>
            <div className="text-2xl font-bold text-slate-800">{formatCurrency(expensesThisMonth, workspaceCurrency)}</div>
            <span className="text-xs text-emerald-600 font-semibold block pt-1">
              {now.toLocaleString("default", { month: "long", year: "numeric" })}
            </span>
          </div>
          <div 
            className="bg-blue-50 hover:bg-blue-100 text-blue-600 p-4 rounded-2xl cursor-pointer transition relative flex items-center gap-1"
            onClick={() => setShowDateFilterPopup(!showDateFilterPopup)}
            title="Click to filter by date range"
          >
            <Calendar className="w-5 h-5" />
            <ChevronDown className="w-3.5 h-3.5 text-blue-500" />

            {showDateFilterPopup && (
              <div 
                className="absolute right-0 top-full mt-2 w-80 bg-slate-900 border border-slate-800 text-slate-300 rounded-3xl shadow-2xl z-50 p-4 text-xs space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <span className="font-bold text-slate-200 uppercase tracking-wider text-[10px]">Filter Date Range</span>
                  <button 
                    type="button"
                    onClick={() => setShowDateFilterPopup(false)} 
                    className="text-slate-400 hover:text-white"
                  >
                    Close
                  </button>
                </div>

                <div className="space-y-3 text-left">
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Quick Select</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { type: "today", label: "Today" },
                        { type: "yesterday", label: "Yesterday" },
                        { type: "last7", label: "Last 7 Days" },
                        { type: "last30", label: "Last 30 Days" },
                        { type: "thisMonth", label: "This Month" },
                        { type: "lastMonth", label: "Last Month" },
                        { type: "last3", label: "Last 3 Months" },
                        { type: "last6", label: "Last 6 Months" },
                        { type: "thisYear", label: "This Year" },
                        { type: "lastYear", label: "Last Year" },
                        { type: "all", label: "All Time" }
                      ].map((q) => (
                        <button
                          key={q.type}
                          type="button"
                          onClick={() => {
                            onDateFilterChange({
                              type: q.type,
                              startDate: "",
                              endDate: "",
                              label: q.label
                            });
                            setShowDateFilterPopup(false);
                          }}
                          className={`px-2.5 py-1.5 rounded-xl transition text-left font-bold border border-transparent ${
                            dateFilter.type === q.type
                              ? "bg-blue-600 text-white"
                              : "bg-slate-800 hover:bg-slate-700 hover:text-white text-slate-300"
                          }`}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800">
                    <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-2">Custom Date Range</span>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9px] text-slate-400 mb-1">Start Date</label>
                        <input
                          type="date"
                          value={customStartDate}
                          onChange={(e) => setCustomStartDate(e.target.value)}
                          className="w-full bg-slate-800 text-white rounded-lg p-1.5 border border-slate-700 text-[11px] font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] text-slate-400 mb-1">End Date</label>
                        <input
                          type="date"
                          value={customEndDate}
                          onChange={(e) => setCustomEndDate(e.target.value)}
                          className="w-full bg-slate-800 text-white rounded-lg p-1.5 border border-slate-700 text-[11px] font-medium"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (customStartDate && customEndDate) {
                          onDateFilterChange({
                            type: "custom",
                            startDate: customStartDate,
                            endDate: customEndDate,
                            label: `Custom (${customStartDate} to ${customEndDate})`
                          });
                          setShowDateFilterPopup(false);
                        }
                      }}
                      disabled={!customStartDate || !customEndDate}
                      className="mt-3 w-full py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl transition"
                    >
                      Apply Custom Range
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Uploaded Invoices Card */}
        <div id="card-stat-count" className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Logs Logged</span>
            <div className="text-2xl font-bold text-slate-800">{totalInvoicesCount}</div>
            <span className="text-xs text-slate-400 block pt-1">Total active transactions</span>
          </div>
          <div className="bg-purple-50 text-purple-600 p-4 rounded-2xl">
            <FileText className="w-6 h-6" />
          </div>
        </div>
      </div>



      {invoices.length === 0 ? (
        /* Empty State */
        <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center shadow-sm max-w-2xl mx-auto my-12">
          <div className="bg-emerald-50 text-emerald-600 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <PackageCheck className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-800">Your expense database is empty</h3>
          <p className="text-slate-400 text-sm mt-2 max-w-sm mx-auto">
            Choose an option above to upload invoices, enter details manually, or quickly save cash transactions!
          </p>
        </div>
      ) : (
        /* Charts & Lists */
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Monthly Chart */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  Monthly Expense Trend
                </h3>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyChartData}>
                    <XAxis dataKey="month" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `${activeSymbol}${val}`} />
                    <Tooltip 
                      formatter={(value) => [`${activeSymbol}${value}`, "Amount"]}
                      contentStyle={{ background: "#1e293b", borderRadius: "12px", border: "none", color: "#f8fafc" }}
                      labelStyle={{ fontWeight: "bold", color: "#34d399" }}
                    />
                    <Bar dataKey="amount" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Category Chart */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <Tag className="w-4 h-4 text-emerald-600" />
                Expenses by Category
              </h3>
              {categoryChartData.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-slate-400 text-sm">No category data</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-4 h-64">
                  <div className="h-full w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryChartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={3}
                          dataKey="value"
                        >
                          {categoryChartData.map((entry, index) => {
                            const catIndex = categoriesList.indexOf(entry.name);
                            const color = catIndex !== -1 ? COLORS[catIndex] : COLORS[COLORS.length - 1];
                            return <Cell key={`cell-${index}`} fill={color} />;
                          })}
                        </Pie>
                        <Tooltip 
                          formatter={(value) => [`${activeSymbol}${value}`, "Total"]}
                          contentStyle={{ background: "#1e293b", borderRadius: "12px", border: "none", color: "#f8fafc" }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5 overflow-y-auto max-h-56 pr-2">
                    {categoryChartData.map((entry) => {
                      const catIndex = categoriesList.indexOf(entry.name);
                      const color = catIndex !== -1 ? COLORS[catIndex] : COLORS[COLORS.length - 1];
                      const pct = Math.round((entry.value / totalExpenses) * 100);
                      return (
                        <div key={entry.name} className="flex items-center justify-between text-xs">
                          <div className="flex items-center space-x-2">
                            <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: color }}></span>
                            <span className="text-slate-600 font-medium">{entry.name}</span>
                          </div>
                          <span className="text-slate-400">{formatCurrency(entry.value, workspaceCurrency)} ({pct}%)</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Leaders & Recent Invoices Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Top Brands & Top Products */}
            <div className="space-y-6 lg:col-span-1">
              {/* Top Brands */}
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-emerald-600" />
                  Top Purchased Brands
                </h3>
                {topBrands.length === 0 ? (
                  <p className="text-slate-400 text-xs">No brand data available</p>
                ) : (
                  <div className="space-y-3">
                    {topBrands.map((b, i) => (
                      <div key={b.name} className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-100">
                        <span className="text-xs font-semibold text-slate-700 flex items-center space-x-2">
                          <span className="w-5 h-5 bg-emerald-100 text-emerald-700 flex items-center justify-center rounded-full text-[10px] font-bold">
                            {i + 1}
                          </span>
                          <span className="truncate max-w-[120px]">{b.name}</span>
                        </span>
                        <span className="text-xs font-bold text-slate-800">{formatCurrency(b.amount, workspaceCurrency)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Products */}
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  Top Products
                </h3>
                {topProducts.length === 0 ? (
                  <p className="text-slate-400 text-xs">No product data available</p>
                ) : (
                  <div className="space-y-3">
                    {topProducts.map((p, i) => (
                      <div key={p.name} className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-100">
                        <span className="text-xs font-semibold text-slate-700 flex items-center space-x-2">
                          <span className="w-5 h-5 bg-blue-100 text-blue-700 flex items-center justify-center rounded-full text-[10px] font-bold">
                            {i + 1}
                          </span>
                          <span className="truncate max-w-[120px]">{p.name}</span>
                        </span>
                        <span className="text-xs font-bold text-slate-800">{formatCurrency(p.amount, workspaceCurrency)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Invoices Table */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4 lg:col-span-2 flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  Recent Invoices & Expenses
                </h3>
                <button
                  onClick={onNavigateToInvoices}
                  className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center"
                >
                  View All &rarr;
                </button>
              </div>

              <div className="overflow-x-auto flex-grow">
                <table className="min-w-full divide-y divide-slate-100 text-left">
                  <thead>
                    <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-3">Date</th>
                      <th className="py-3">Type</th>
                      <th className="py-3">Shop / Title</th>
                      <th className="py-3">Main Product / Desc</th>
                      <th className="py-3">Grand Total</th>
                      <th className="py-3">By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs text-slate-600">
                    {recentInvoices.map((inv) => {
                      const typeBadge = getBadgeIconAndLabel(inv.expenseType);
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50 transition">
                          <td className="py-3.5 font-medium">{inv.date || "N/A"}</td>
                          <td className="py-3.5">
                            <span className={`px-2 py-0.5 text-[9px] font-bold rounded-md border ${typeBadge.style}`}>
                              {typeBadge.label}
                            </span>
                          </td>
                          <td className="py-3.5 font-bold text-slate-800 truncate max-w-[100px]">{inv.shopName || "N/A"}</td>
                          <td className="py-3.5 truncate max-w-[120px]">{inv.productName || "N/A"}</td>
                          <td className="py-3.5 font-bold text-emerald-600">
                            {formatCurrency(inv.grandTotal, inv.currency || workspaceCurrency)}
                          </td>
                          <td className="py-3.5 text-slate-400 truncate max-w-[80px]" title={inv.uploadedBy}>
                            {memberProfiles[inv.uploadedById]?.name || workspace?.memberNames?.[inv.uploadedById] || inv.uploadedBy?.split("@")[0]}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Manual Expense Modal */}
      <ManualExpenseModal
        userProfile={userProfile}
        workspaceCurrency={workspaceCurrency}
        isOpen={showManualModal}
        onClose={() => setShowManualModal(false)}
        onSaveSuccess={() => {
          onRefresh();
        }}
      />

      {/* Quick Spend Modal */}
      <QuickExpenseModal
        userProfile={userProfile}
        workspaceCurrency={workspaceCurrency}
        isOpen={showQuickModal}
        onClose={() => setShowQuickModal(false)}
        onSaveSuccess={() => {
          onRefresh();
        }}
      />
    </div>
  );
}
