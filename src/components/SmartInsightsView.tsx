import React from "react";
import { Invoice } from "../types";
import { formatCurrency } from "../utils";
import { 
  TrendingUp, 
  TrendingDown, 
  Compass, 
  FileText, 
  PlusCircle, 
  ShoppingBag, 
  Store,
  Lightbulb,
  Building
} from "lucide-react";

interface SmartInsightsViewProps {
  invoices: Invoice[];
  workspaceCurrency: string;
  workspaceName: string;
  dateFilter: {
    type: string;
    startDate: string;
    endDate: string;
    label: string;
  };
}

export default function SmartInsightsView({
  invoices,
  workspaceCurrency,
  workspaceName,
  dateFilter
}: SmartInsightsViewProps) {

  // Calculate statistics based on current filtered invoices list
  const totalExpenses = invoices.reduce((sum, inv) => sum + (inv.grandTotal || 0), 0);
  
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

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800 tracking-tight flex items-center gap-2">
            <Lightbulb className="w-6 h-6 text-emerald-500" />
            Smart Insights & Analytics
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Analyze advanced metrics and deep spending intelligence for <span className="font-semibold text-slate-700 uppercase">{workspaceName}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 bg-white border border-slate-100 rounded-2xl px-4 py-2 shadow-sm self-start">
          <span className="text-slate-400">Date Range Applied:</span>
          <span className="font-extrabold text-slate-800 bg-blue-50 text-blue-700 px-2 py-0.5 rounded-lg border border-blue-100">{dateFilter.label}</span>
        </div>
      </div>

      {invoices.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center shadow-sm max-w-2xl mx-auto my-12">
          <div className="bg-emerald-50 text-emerald-600 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Lightbulb className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-800">No data available for insights</h3>
          <p className="text-slate-400 text-sm mt-2 max-w-sm mx-auto">
            Try adjusting your active date filters or upload some bills/expenses to see real-time advanced insights and calculations.
          </p>
        </div>
      ) : (
        <div className="space-y-6 animate-in fade-in duration-500">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
            
            {/* Today's Expense */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Today's Expense</span>
                <span className="text-2xl font-extrabold text-slate-800 block">{formatCurrency(todayExpenses, workspaceCurrency)}</span>
                <span className="text-[10px] text-slate-400 font-medium">Real-time daily tracked</span>
              </div>
              <div className="bg-emerald-50 text-emerald-600 p-3.5 rounded-2xl">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            {/* Yesterday's Expense */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Yesterday's Spend</span>
                <span className="text-2xl font-extrabold text-slate-800 block">{formatCurrency(yesterdayExpenses, workspaceCurrency)}</span>
                <span className="text-[10px] text-slate-400 font-medium">Previous day's sum</span>
              </div>
              <div className="bg-slate-50 text-slate-600 p-3.5 rounded-2xl">
                <TrendingDown className="w-5 h-5" />
              </div>
            </div>

            {/* Average Daily Expense */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Daily Average</span>
                <span className="text-2xl font-extrabold text-slate-800 block">{formatCurrency(avgDailyExpense, workspaceCurrency)}</span>
                <span className="text-[10px] text-slate-400 font-medium">Across active spend days</span>
              </div>
              <div className="bg-blue-50 text-blue-600 p-3.5 rounded-2xl">
                <Compass className="w-5 h-5" />
              </div>
            </div>

            {/* Total Transactions */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Transactions</span>
                <span className="text-2xl font-extrabold text-slate-800 block">{totalTransactions} entries</span>
                <span className="text-[10px] text-slate-400 font-medium">Total log count</span>
              </div>
              <div className="bg-purple-50 text-purple-600 p-3.5 rounded-2xl">
                <FileText className="w-5 h-5" />
              </div>
            </div>

            {/* Highest Expense */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Highest Expense</span>
                <span className="text-2xl font-extrabold text-slate-800 block">{formatCurrency(highestExpense, workspaceCurrency)}</span>
                <span className="text-[10px] text-slate-400 font-medium">Peak transaction value</span>
              </div>
              <div className="bg-rose-50 text-rose-600 p-3.5 rounded-2xl">
                <PlusCircle className="w-5 h-5" />
              </div>
            </div>

            {/* Lowest Expense */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Lowest Expense</span>
                <span className="text-2xl font-extrabold text-slate-800 block">{formatCurrency(lowestExpense, workspaceCurrency)}</span>
                <span className="text-[10px] text-slate-400 font-medium">Minimum logged value</span>
              </div>
              <div className="bg-yellow-50 text-yellow-600 p-3.5 rounded-2xl">
                <PlusCircle className="w-5 h-5" />
              </div>
            </div>

            {/* Most Purchased Brand */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Top Brand</span>
                <span className="text-xl font-extrabold text-slate-800 block truncate max-w-[150px]" title={mostPurchasedBrand}>{mostPurchasedBrand}</span>
                <span className="text-[10px] text-slate-400 font-medium">Most frequent brand</span>
              </div>
              <div className="bg-indigo-50 text-indigo-600 p-3.5 rounded-2xl">
                <ShoppingBag className="w-5 h-5" />
              </div>
            </div>

            {/* Most Visited Shop */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition">
              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Top Shop</span>
                <span className="text-xl font-extrabold text-slate-800 block truncate max-w-[150px]" title={mostVisitedShop}>{mostVisitedShop}</span>
                <span className="text-[10px] text-slate-400 font-medium">Most frequent vendor</span>
              </div>
              <div className="bg-cyan-50 text-cyan-600 p-3.5 rounded-2xl">
                <Store className="w-5 h-5" />
              </div>
            </div>

          </div>

          {/* Quick Context Tip */}
          <div className="bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-3xl p-5 text-xs flex gap-3 shadow-sm items-start">
            <span className="text-lg">💡</span>
            <div>
              <h4 className="font-extrabold text-emerald-950 mb-0.5">Automated Intelligence Tip</h4>
              <p className="leading-relaxed">
                These calculations reflect only the active filtered subset of records based on your current currency ({workspaceCurrency}) and date range ({dateFilter.label}). Keep uploading invoices to train models and get more accurate insights.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
