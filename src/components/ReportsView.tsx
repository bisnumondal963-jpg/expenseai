import React, { useState } from "react";
import { Invoice } from "../types";
import { formatCurrency, exportToCSV } from "../utils";
import { 
  FileSpreadsheet, 
  Download, 
  FileText, 
  BarChart4, 
  Calendar, 
  Building2, 
  Tag, 
  Package,
  Printer
} from "lucide-react";

interface ReportsViewProps {
  invoices: Invoice[];
  workspaceCurrency: string;
}

type ReportType = "monthly" | "weekly" | "brand" | "shop" | "product";

export default function ReportsView({ invoices, workspaceCurrency }: ReportsViewProps) {
  const [reportType, setReportType] = useState<ReportType>("monthly");

  // Helper: get week string of a date (e.g., Year-WXX)
  const getWeekString = (dateStr: string) => {
    if (!dateStr) return "Unknown Week";
    const date = new Date(dateStr);
    const firstDayOfYear = new Date(date.getFullYear(), 0, 1);
    const pastDaysOfYear = (date.getTime() - firstDayOfYear.getTime()) / 86400000;
    const weekNum = Math.ceil((pastDaysOfYear + firstDayOfYear.getDay() + 1) / 7);
    return `${date.getFullYear()}-W${String(weekNum).padStart(2, "0")}`;
  };

  // Generate Report Data based on Selection
  const generateReportData = () => {
    const dataMap: { [key: string]: { count: number; total: number; tax: number; primaryItems: Set<string> } } = {};

    invoices.forEach((inv) => {
      let key = "";
      
      switch (reportType) {
        case "monthly":
          if (inv.date) {
            const parts = inv.date.split("-");
            if (parts.length >= 2) {
              const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, 1);
              key = d.toLocaleString("default", { month: "long", year: "numeric" });
            } else {
              key = "Unknown Month";
            }
          } else {
            key = "Unknown Month";
          }
          break;
        case "weekly":
          key = getWeekString(inv.date);
          break;
        case "brand":
          key = inv.brand?.trim() || "Others/Generic";
          break;
        case "shop":
          key = inv.shopName?.trim() || "Others/Generic";
          break;
        case "product":
          key = inv.productName?.trim() || "Others/Generic";
          break;
      }

      if (!dataMap[key]) {
        dataMap[key] = {
          count: 0,
          total: 0,
          tax: 0,
          primaryItems: new Set()
        };
      }

      dataMap[key].count += 1;
      dataMap[key].total += inv.grandTotal || 0;
      dataMap[key].tax += inv.tax || 0;
      if (inv.productName) {
        dataMap[key].primaryItems.add(inv.productName);
      }
    });

    // Convert map to array and sort
    return Object.entries(dataMap)
      .map(([name, stats]) => ({
        name,
        count: stats.count,
        total: Math.round(stats.total * 100) / 100,
        tax: Math.round(stats.tax * 100) / 100,
        itemsCount: stats.primaryItems.size
      }))
      .sort((a, b) => b.total - a.total); // Sort by highest expense first
  };

  const reportRows = generateReportData();
  const totalCount = reportRows.reduce((sum, r) => sum + r.count, 0);
  const totalExpenses = reportRows.reduce((sum, r) => sum + r.total, 0);
  const totalTax = reportRows.reduce((sum, r) => sum + r.tax, 0);

  // EXPORT CSV
  const handleExportCSV = () => {
    const filename = `ExpenseAI_${reportType}_report_${new Date().toISOString().slice(0, 10)}.csv`;
    const headers = [
      reportType.toUpperCase() + " Group",
      "Invoices Logged",
      `Total Taxes Paid (${workspaceCurrency})`,
      `Total Spendings (${workspaceCurrency})`
    ];
    const rows = reportRows.map((r) => [
      r.name,
      r.count,
      r.tax,
      r.total
    ]);

    exportToCSV(filename, headers, rows);
  };

  // EXPORT EXCEL (Formatted XML or direct download via CSV which Excel opens automatically)
  const handleExportExcel = () => {
    // Generate a tab-separated value content, which Excel reads with correct columns, or reuse CSV structure
    const filename = `ExpenseAI_${reportType}_report_${new Date().toISOString().slice(0, 10)}.csv`;
    const headers = ["Group", "Invoice Count", `Tax Amount (${workspaceCurrency})`, `Grand Total (${workspaceCurrency})`];
    const rows = reportRows.map((r) => [r.name, r.count, r.tax, r.total]);
    exportToCSV(filename, headers, rows);
  };

  // EXPORT PDF via clean Browser Print template
  const handlePrintPDF = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("Please allow popups to generate print-friendly reports!");
      return;
    }

    const title = `${reportType.charAt(0).toUpperCase() + reportType.slice(1)}-wise Expense Report`;
    const rowsHTML = reportRows
      .map(
        (r) => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; font-weight: bold; color: #333;">${r.name}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; text-align: center;">${r.count}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; text-align: right;">${formatCurrency(r.tax, workspaceCurrency)}</td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; text-align: right; font-weight: bold; color: #10b981;">${formatCurrency(r.total, workspaceCurrency)}</td>
      </tr>`
      )
      .join("");

    const htmlContent = `
      <html>
        <head>
          <title>${title}</title>
          <style>
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #333; }
            .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 3px solid #10b981; padding-bottom: 15px; }
            .logo { font-size: 24px; font-weight: bold; color: #333; }
            .logo span { color: #10b981; }
            .title { font-size: 20px; font-weight: bold; margin: 0; color: #555; }
            .meta { font-size: 11px; color: #888; text-align: right; }
            .summary-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-bottom: 40px; }
            .card { background: #f9f9f9; padding: 15px; border-radius: 12px; border: 1px solid #eee; }
            .card-label { font-size: 10px; text-transform: uppercase; color: #888; font-weight: bold; }
            .card-value { font-size: 20px; font-weight: bold; margin-top: 5px; color: #333; }
            .table-container { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th { background-color: #f4f4f4; padding: 12px 10px; font-size: 11px; text-transform: uppercase; color: #666; text-align: left; }
            .footer { margin-top: 50px; text-align: center; font-size: 11px; color: #aaa; border-top: 1px solid #eee; padding-top: 15px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="logo">Expense <span>AI</span></div>
              <div class="title">${title}</div>
            </div>
            <div class="meta">
              Generated: ${new Date().toLocaleString()}<br>
              Workspace Data Audit Report
            </div>
          </div>

          <div class="summary-cards">
            <div class="card">
              <div class="card-label">Total Invoices</div>
              <div class="card-value">${totalCount}</div>
            </div>
            <div class="card">
              <div class="card-label">Total Tax Paid</div>
              <div class="card-value">${formatCurrency(totalTax, workspaceCurrency)}</div>
            </div>
            <div class="card">
              <div class="card-label">Total Expenses</div>
              <div class="card-value" style="color: #10b981;">${formatCurrency(totalExpenses, workspaceCurrency)}</div>
            </div>
          </div>

          <table class="table-container">
            <thead>
              <tr>
                <th style="width: 40%;">Group Category</th>
                <th style="text-align: center;">Bills Logged</th>
                <th style="text-align: right;">Total Tax (${workspaceCurrency})</th>
                <th style="text-align: right;">Total Spendings (${workspaceCurrency})</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHTML}
            </tbody>
            <tfoot>
              <tr style="background-color: #fbfbfb;">
                <td style="padding: 15px 10px; font-weight: bold;">Grand Total</td>
                <td style="padding: 15px 10px; font-weight: bold; text-align: center;">${totalCount}</td>
                <td style="padding: 15px 10px; font-weight: bold; text-align: right;">${formatCurrency(totalTax, workspaceCurrency)}</td>
                <td style="padding: 15px 10px; font-weight: bold; text-align: right; color: #10b981; font-size: 16px;">${formatCurrency(totalExpenses, workspaceCurrency)}</td>
              </tr>
            </tfoot>
          </table>

          <div class="footer">
            This document is generated automatically by Expense AI. All calculations are logged and compliant with workspace criteria.
          </div>

          <script>
            window.onload = function() {
              window.print();
            }
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  return (
    <div className="space-y-6 font-sans">
      
      {/* Title Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Audit & Reports</h1>
        <p className="text-sm text-slate-500 mt-1">
          Generate segmented spending summaries and export high-resolution audit lists to Excel, CSV, or PDF.
        </p>
      </div>

      {/* Grid selector & Statistics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Selection side-panel (Left) */}
        <div className="lg:col-span-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
          <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Select Report Group</span>
          
          <div className="flex flex-col gap-2">
            {[
              { id: "monthly", label: "Monthly Report", icon: Calendar, desc: "Log totals segmented by month" },
              { id: "weekly", label: "Weekly Report", icon: BarChart4, desc: "Expense metrics grouped by calendar week" },
              { id: "brand", label: "Brand-wise Report", icon: Tag, desc: "Spendings by company/manufacturer" },
              { id: "shop", label: "Shop-wise Report", icon: Building2, desc: "Total invoices per shopping mall or store" },
              { id: "product", label: "Product-wise Report", icon: Package, desc: "Segmented product item logs" },
            ].map((btn) => {
              const IconComp = btn.icon;
              return (
                <button
                  key={btn.id}
                  onClick={() => setReportType(btn.id as ReportType)}
                  className={`p-4 rounded-2xl border text-left transition flex items-start gap-3.5 cursor-pointer ${
                    reportType === btn.id
                      ? "bg-emerald-50 border-emerald-500 text-emerald-800 shadow-sm"
                      : "bg-white border-slate-200/80 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <div className={`p-2.5 rounded-xl ${reportType === btn.id ? "bg-emerald-600 text-white" : "bg-slate-50 text-slate-400"}`}>
                    <IconComp className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold block">{btn.label}</span>
                    <span className="text-[10px] text-slate-400 block font-normal leading-relaxed">{btn.desc}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Preview Panel & Exports (Right) */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Bills Analyzed</span>
              <div className="text-xl font-bold text-slate-800 mt-1">{totalCount}</div>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Taxes Paid</span>
              <div className="text-xl font-bold text-slate-800 mt-1">{formatCurrency(totalTax, workspaceCurrency)}</div>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-emerald-100 bg-emerald-50/20 shadow-sm">
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wide">Total Spendings</span>
              <div className="text-xl font-extrabold text-emerald-700 mt-1">{formatCurrency(totalExpenses, workspaceCurrency)}</div>
            </div>
          </div>

          {/* Table Preview and Export buttons */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
            
            {/* Export Header */}
            <div className="p-5 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between items-center gap-4">
              <div>
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">Report Preview</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Segmented and aggregated from existing database entries</span>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  id="btn-report-export-csv"
                  onClick={handleExportCSV}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold px-3 py-2 rounded-xl text-xs transition cursor-pointer"
                  title="Export to CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  id="btn-report-export-excel"
                  onClick={handleExportExcel}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold px-3 py-2 rounded-xl text-xs transition cursor-pointer"
                  title="Export to Excel"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Excel</span>
                </button>
                <button
                  id="btn-report-export-pdf"
                  onClick={handlePrintPDF}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs shadow-md shadow-emerald-50 transition cursor-pointer"
                  title="Print to PDF"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print PDF</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              {reportRows.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-sm">
                  No invoices available in database to generate reports.
                </div>
              ) : (
                <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                  <thead className="bg-slate-100/55">
                    <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-6">Group Category / Segment</th>
                      <th className="py-3.5 px-4 text-center">Bills Logged</th>
                      <th className="py-3.5 px-4 text-right">Tax Paid</th>
                      <th className="py-3.5 px-6 text-right">Total Spendings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-600">
                    {reportRows.map((row) => (
                      <tr key={row.name} className="hover:bg-slate-50/50 transition">
                        <td className="py-3.5 px-6 font-bold text-slate-800">{row.name}</td>
                        <td className="py-3.5 px-4 text-center font-semibold text-slate-500">{row.count}</td>
                        <td className="py-3.5 px-4 text-right text-slate-400">{formatCurrency(row.tax, workspaceCurrency)}</td>
                        <td className="py-3.5 px-6 text-right font-extrabold text-slate-800">{formatCurrency(row.total, workspaceCurrency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

          </div>

        </div>

      </div>

    </div>
  );
}
