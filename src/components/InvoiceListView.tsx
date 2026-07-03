import React, { useState } from "react";
import { Invoice, UserProfile, Workspace } from "../types";
import { formatCurrency } from "../utils";
import { 
  Search, 
  Calendar, 
  ChevronDown, 
  Edit2, 
  Trash2, 
  Eye, 
  X, 
  Tag, 
  CalendarRange, 
  DollarSign, 
  Check, 
  RefreshCw,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FilterX,
  Sparkles,
  Info
} from "lucide-react";
import { doc, updateDoc, deleteDoc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { motion, AnimatePresence } from "motion/react";

interface InvoiceListViewProps {
  invoices: Invoice[];
  userProfile: UserProfile | null;
  memberProfiles?: { [uid: string]: UserProfile };
  onRefresh: () => void;
  workspaceCurrency: string;
  workspace?: Workspace | null;
}

export default function InvoiceListView({ invoices, userProfile, memberProfiles = {}, onRefresh, workspaceCurrency, workspace }: InvoiceListViewProps) {
  const getDisplayNameForEmail = (email: string) => {
    if (!workspace) return email.split("@")[0];
    const uid = Object.keys(workspace.memberEmails || {}).find(
      (key) => workspace.memberEmails?.[key] === email
    );
    if (uid) {
      if (memberProfiles[uid]?.name) {
        return memberProfiles[uid].name;
      }
      if (workspace.memberNames?.[uid]) {
        return workspace.memberNames[uid];
      }
    }
    return email.split("@")[0];
  };

  const getDisplayNameForInvoice = (inv: Invoice) => {
    if (inv.uploadedById) {
      if (memberProfiles[inv.uploadedById]?.name) {
        return memberProfiles[inv.uploadedById].name;
      }
      if (workspace?.memberNames?.[inv.uploadedById]) {
        return workspace.memberNames[inv.uploadedById];
      }
    }
    return getDisplayNameForEmail(inv.uploadedBy);
  };

  // Top level search bar
  const [quickSearch, setQuickSearch] = useState("");

  // Built-in Column Filtering States
  const [filterDate, setFilterDate] = useState("");
  const [filterShopText, setFilterShopText] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterCustomer, setFilterCustomer] = useState("");
  const [filterProductText, setFilterProductText] = useState("");
  const [filterBrand, setFilterBrand] = useState("");
  const [filterQuantity, setFilterQuantity] = useState("");
  const [filterMinUnitPrice, setFilterMinUnitPrice] = useState("");
  const [filterMaxUnitPrice, setFilterMaxUnitPrice] = useState("");
  const [filterMinTotal, setFilterMinTotal] = useState("");
  const [filterMaxTotal, setFilterMaxTotal] = useState("");
  const [filterMinTax, setFilterMinTax] = useState("");
  const [filterMaxTax, setFilterMaxTax] = useState("");
  const [filterMinGrandTotal, setFilterMinGrandTotal] = useState("");
  const [filterMaxGrandTotal, setFilterMaxGrandTotal] = useState("");
  const [filterUploadedBy, setFilterUploadedBy] = useState("");

  // Sorting State
  const [sortField, setSortField] = useState<string>("date"); // Default sort by date
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc"); // Default descending

  // Pagination state
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Custom Toast Notification State
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Delete Confirmation State
  const [deletingInvoice, setDeletingInvoice] = useState<Invoice | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Edit Modal State
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [editShopName, setEditShopName] = useState("");
  const [editInvoiceNumber, setEditInvoiceNumber] = useState("");
  const [editCustomerName, setEditCustomerName] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editGstNumber, setEditGstNumber] = useState("");
  const [editPaymentMethod, setEditPaymentMethod] = useState("");
  const [editProductName, setEditProductName] = useState("");
  const [editBrand, setEditBrand] = useState("");
  const [editQuantity, setEditQuantity] = useState(1);
  const [editUnitPrice, setEditUnitPrice] = useState(0);
  const [editTotal, setEditTotal] = useState(0);
  const [editTax, setEditTax] = useState(0);
  const [editGrandTotal, setEditGrandTotal] = useState(0);
  const [editCategory, setEditCategory] = useState<any>("Others");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Image Modal State
  const [viewingImage, setViewingImage] = useState<string | null>(null);

  // Trigger Toast Notification Helper
  const showToast = (message: string, type: "success" | "error") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // Extract unique values for column filter dropdowns based on original workspace invoices
  const uniqueBrands = Array.from(new Set(invoices.map((inv) => inv.brand).filter(Boolean).map(b => b!.trim()))).sort();
  const uniqueCustomers = Array.from(new Set(invoices.map((inv) => inv.customerName).filter(Boolean).map(c => c!.trim()))).sort();
  const uniqueUploaders = Array.from(new Set(invoices.map((inv) => inv.uploadedBy).filter(Boolean).map(u => u!.trim()))).sort();

  // Better Search + Combined Column Filtering Logic
  const filteredInvoices = invoices.filter((inv) => {
    // 1. Better Top level search across Shop Name, Customer, Product, Brand, Invoice Number, Category, Notes
    if (quickSearch.trim() !== "") {
      const q = quickSearch.toLowerCase();
      const matchShop = inv.shopName?.toLowerCase().includes(q);
      const matchCustomer = inv.customerName?.toLowerCase().includes(q);
      const matchProduct = inv.productName?.toLowerCase().includes(q);
      const matchBrand = inv.brand?.toLowerCase().includes(q);
      const matchInvNum = inv.invoiceNumber?.toLowerCase().includes(q);
      const matchCategory = inv.category?.toLowerCase().includes(q);
      const matchNotes = inv.notes?.toLowerCase().includes(q);

      if (!matchShop && !matchCustomer && !matchProduct && !matchBrand && !matchInvNum && !matchCategory && !matchNotes) {
        return false;
      }
    }

    // 2. Column-by-Column built-in filters
    if (filterDate && inv.date !== filterDate) return false;
    
    if (filterShopText && !inv.shopName?.toLowerCase().includes(filterShopText.toLowerCase())) return false;
    
    if (filterCategory && inv.category !== filterCategory) return false;
    
    if (filterCustomer && inv.customerName !== filterCustomer) return false;
    
    if (filterProductText && !inv.productName?.toLowerCase().includes(filterProductText.toLowerCase())) return false;
    
    if (filterBrand && inv.brand !== filterBrand) return false;
    
    if (filterQuantity && inv.quantity !== parseInt(filterQuantity)) return false;

    // Unit Price Min/Max
    const uPrice = inv.unitPrice || 0;
    if (filterMinUnitPrice && uPrice < parseFloat(filterMinUnitPrice)) return false;
    if (filterMaxUnitPrice && uPrice > parseFloat(filterMaxUnitPrice)) return false;

    // Total Min/Max
    const totalVal = inv.total || 0;
    if (filterMinTotal && totalVal < parseFloat(filterMinTotal)) return false;
    if (filterMaxTotal && totalVal > parseFloat(filterMaxTotal)) return false;

    // Tax Min/Max
    const taxVal = inv.tax || 0;
    if (filterMinTax && taxVal < parseFloat(filterMinTax)) return false;
    if (filterMaxTax && taxVal > parseFloat(filterMaxTax)) return false;

    // Grand Total Min/Max
    const gTotal = inv.grandTotal || 0;
    if (filterMinGrandTotal && gTotal < parseFloat(filterMinGrandTotal)) return false;
    if (filterMaxGrandTotal && gTotal > parseFloat(filterMaxGrandTotal)) return false;

    // Uploaded By
    if (filterUploadedBy && inv.uploadedBy !== filterUploadedBy) return false;

    return true;
  });

  // Dynamic sorting logic combined with filtering
  const sortedInvoices = [...filteredInvoices].sort((a, b) => {
    let valA = a[sortField as keyof Invoice];
    let valB = b[sortField as keyof Invoice];

    if (valA === undefined || valA === null) valA = "";
    if (valB === undefined || valB === null) valB = "";

    // Date sorting incorporating Time fallback
    if (sortField === "date") {
      const timeA = (a.date || "") + "T" + (a.time || "00:00");
      const timeB = (b.date || "") + "T" + (b.time || "00:00");
      const dateA = new Date(timeA).getTime();
      const dateB = new Date(timeB).getTime();
      return sortDirection === "asc" ? dateA - dateB : dateB - dateA;
    }

    if (typeof valA === "number" && typeof valB === "number") {
      return sortDirection === "asc" ? valA - valB : valB - valA;
    }

    const strA = String(valA).toLowerCase();
    const strB = String(valB).toLowerCase();
    if (strA < strB) return sortDirection === "asc" ? -1 : 1;
    if (strA > strB) return sortDirection === "asc" ? 1 : -1;
    return 0;
  });

  // Pagination slicing
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = sortedInvoices.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(sortedInvoices.length / itemsPerPage);

  // Sorting triggers
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
    setCurrentPage(1);
  };

  const renderSortHeader = (label: string, field: string) => {
    const isActive = sortField === field;
    return (
      <button
        type="button"
        onClick={() => handleSort(field)}
        className="flex items-center gap-1.5 hover:text-slate-700 transition font-bold uppercase text-[10px] text-slate-400 focus:outline-none cursor-pointer group"
      >
        <span>{label}</span>
        {isActive ? (
          sortDirection === "asc" ? (
            <ArrowUp className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <ArrowDown className="w-3.5 h-3.5 text-emerald-600" />
          )
        ) : (
          <ArrowUpDown className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-400 transition" />
        )}
      </button>
    );
  };

  // Resets
  const resetFilters = () => {
    setFilterDate("");
    setFilterShopText("");
    setFilterCategory("");
    setFilterCustomer("");
    setFilterProductText("");
    setFilterBrand("");
    setFilterQuantity("");
    setFilterMinUnitPrice("");
    setFilterMaxUnitPrice("");
    setFilterMinTotal("");
    setFilterMaxTotal("");
    setFilterMinTax("");
    setFilterMaxTax("");
    setFilterMinGrandTotal("");
    setFilterMaxGrandTotal("");
    setFilterUploadedBy("");
    setQuickSearch("");
    setCurrentPage(1);
    showToast("All filters cleared successfully.", "success");
  };

  const resetSorting = () => {
    setSortField("date");
    setSortDirection("desc");
    setCurrentPage(1);
    showToast("Sorting reset to Newest first.", "success");
  };

  // Delete invoice operation
  const confirmDeleteInvoice = async () => {
    if (!deletingInvoice || !userProfile) return;
    if (userProfile.role === "viewer") {
      showToast("Permission denied. Viewers cannot delete invoices.", "error");
      setDeletingInvoice(null);
      return;
    }

    setIsDeleting(true);

    try {
      const invoice = deletingInvoice;
      
      // Delete associated storage image/PDF if available
      if (invoice.imageUrl && (invoice.imageUrl.startsWith("http") || invoice.imageUrl.startsWith("gs://"))) {
        try {
          const { ref, deleteObject } = await import("firebase/storage");
          const { storage } = await import("../lib/firebase");
          const storageRef = ref(storage, invoice.imageUrl);
          await deleteObject(storageRef);
        } catch (err) {
          console.warn("Storage deletion error (skipped):", err);
        }
      }

      // Delete Firestore document
      await deleteDoc(doc(db, "invoices", invoice.id));

      // Log notification
      const notifyId = "notif-" + Math.random().toString(36).substring(2, 11);
      await setDoc(doc(db, "notifications", notifyId), {
        id: notifyId,
        workspaceId: userProfile.workspaceId,
        message: `${userProfile.name} permanently deleted the expense of ${invoice.shopName || "Unknown Shop"} worth ${formatCurrency(invoice.grandTotal || 0, invoice.currency || workspaceCurrency)}.`,
        type: "delete",
        createdAt: new Date(),
        userEmail: userProfile.email,
        userName: userProfile.name
      });

      showToast("Expense deleted successfully.", "success");
      onRefresh(); // Real-time state syncing with layout/charts/reports
    } catch (err) {
      console.error(err);
      showToast("Failed to delete expense. Please try again.", "error");
    } finally {
      setIsDeleting(false);
      setDeletingInvoice(null);
    }
  };

  // Edit form opening
  const openEditModal = (inv: Invoice) => {
    setEditingInvoice(inv);
    setEditShopName(inv.shopName || "");
    setEditInvoiceNumber(inv.invoiceNumber || "");
    setEditCustomerName(inv.customerName || "");
    setEditDate(inv.date || "");
    setEditTime(inv.time || "");
    setEditGstNumber(inv.gstNumber || "");
    setEditPaymentMethod(inv.paymentMethod || "Cash");
    setEditProductName(inv.productName || "");
    setEditBrand(inv.brand || "");
    setEditQuantity(inv.quantity || 1);
    setEditUnitPrice(inv.unitPrice || 0);
    setEditTotal(inv.total || 0);
    setEditTax(inv.tax || 0);
    setEditGrandTotal(inv.grandTotal || 0);
    setEditCategory(inv.category || "Others");
  };

  // Submit edit form
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoice || !userProfile) return;

    setIsSavingEdit(true);

    try {
      const invRef = doc(db, "invoices", editingInvoice.id);
      
      const updatedFields = {
        shopName: editShopName.trim(),
        invoiceNumber: editInvoiceNumber.trim(),
        customerName: editCustomerName.trim(),
        date: editDate.trim(),
        time: editTime.trim(),
        gstNumber: editGstNumber.trim(),
        paymentMethod: editPaymentMethod,
        productName: editProductName.trim(),
        brand: editBrand.trim(),
        quantity: Number(editQuantity) || 1,
        unitPrice: Number(editUnitPrice) || 0,
        total: Number(editQuantity) * Number(editUnitPrice),
        tax: Number(editTax) || 0,
        grandTotal: (Number(editQuantity) * Number(editUnitPrice)) + Number(editTax),
        category: editCategory
      };

      await updateDoc(invRef, updatedFields);

      // Log notification
      const notifyId = "notif-" + Math.random().toString(36).substring(2, 11);
      await setDoc(doc(db, "notifications", notifyId), {
        id: notifyId,
        workspaceId: userProfile.workspaceId,
        message: `${userProfile.name} edited the invoice of ${editShopName.trim()} (now ${formatCurrency(updatedFields.grandTotal, editingInvoice.currency || workspaceCurrency)}).`,
        type: "edit",
        createdAt: new Date(),
        userEmail: userProfile.email,
        userName: userProfile.name
      });

      showToast("Expense updated successfully.", "success");
      setEditingInvoice(null);
      onRefresh();
    } catch (err) {
      console.error(err);
      showToast("Failed to save changes.", "error");
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Styling category badges
  const getCategoryColor = (cat: string) => {
    switch (cat) {
      case "Grocery": return "bg-emerald-50 text-emerald-700 border-emerald-100";
      case "Electronics": return "bg-blue-50 text-blue-700 border-blue-100";
      case "Medicine": return "bg-pink-50 text-pink-700 border-pink-100";
      case "Fashion": return "bg-amber-50 text-amber-700 border-amber-100";
      case "Stationery": return "bg-purple-50 text-purple-700 border-purple-100";
      case "Restaurant": return "bg-red-50 text-red-700 border-red-100";
      case "Household": return "bg-teal-50 text-teal-700 border-teal-100";
      default: return "bg-slate-50 text-slate-700 border-slate-100";
    }
  };

  // Check if any column filters are currently active
  const isAnyFilterActive = !!(
    filterDate || filterShopText || filterCategory || filterCustomer || 
    filterProductText || filterBrand || filterQuantity || filterMinUnitPrice || 
    filterMaxUnitPrice || filterMinTotal || filterMaxTotal || filterMinTax || 
    filterMaxTax || filterMinGrandTotal || filterMaxGrandTotal || filterUploadedBy
  );

  return (
    <div className="space-y-6 font-sans relative">
      
      {/* Toast Notification Container */}
      <div className="fixed top-5 right-5 z-50 space-y-2 pointer-events-none max-w-sm w-full">
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
              className={`p-4 rounded-2xl shadow-xl flex items-center gap-3 border pointer-events-auto ${
                toast.type === "success" 
                  ? "bg-emerald-50 border-emerald-100 text-emerald-950 shadow-emerald-100/40" 
                  : "bg-red-50 border-red-100 text-red-950 shadow-red-100/40"
              }`}
            >
              <div className={`p-1.5 rounded-xl ${toast.type === "success" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                <Check className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold">{toast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Title & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800 tracking-tight">Expense Database</h1>
          <p className="text-sm text-slate-500 mt-1">
            Search, filter, edit, and audit all invoice logs inside your workspace.
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="flex items-center justify-center space-x-1.5 text-slate-500 hover:text-slate-800 text-xs font-semibold bg-white px-4 py-2.5 border border-slate-200 rounded-xl transition cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin-hover" />
          <span>Refresh Database</span>
        </button>
      </div>

      {/* TOP SEARCH & SYSTEM STATUS */}
      <div className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm flex flex-col md:flex-row items-center gap-4">
        
        {/* Improved Search Bar */}
        <div className="relative w-full md:flex-grow">
          <input
            id="input-quick-search"
            type="text"
            value={quickSearch}
            onChange={(e) => {
              setQuickSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search across Shop Name, Customer, Item, Brand, Invoice#, Category, Notes..."
            className="appearance-none block w-full pl-10 pr-4 py-3 border border-slate-200 rounded-2xl placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-xs text-slate-800 transition"
          />
          <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
        </div>

        {/* Global Reset Buttons & Stats Summary Badge */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <div className="bg-slate-50 border border-slate-100 text-[11px] font-bold text-slate-600 px-4 py-3 rounded-2xl shadow-inner">
            Showing <span className="text-emerald-600 font-extrabold">{sortedInvoices.length}</span> of <span className="text-slate-800 font-extrabold">{invoices.length}</span> Expenses
          </div>

          {(quickSearch || isAnyFilterActive) && (
            <button
              onClick={resetFilters}
              className="flex items-center gap-1 py-3 px-4 text-xs font-bold text-red-600 hover:bg-red-50 rounded-2xl border border-transparent transition cursor-pointer"
              title="Clear all text and column filters"
            >
              <FilterX className="w-4 h-4" />
              <span>Clear Filters</span>
            </button>
          )}

          {(sortField !== "date" || sortDirection !== "desc") && (
            <button
              onClick={resetSorting}
              className="flex items-center gap-1 py-3 px-4 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-2xl border border-transparent transition cursor-pointer"
              title="Reset sorting to Newest date"
            >
              <ArrowUpDown className="w-4 h-4" />
              <span>Reset Sorting</span>
            </button>
          )}
        </div>
      </div>

      {/* DATA LOG GRID CARD */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left table-fixed md:table-auto">
            <thead className="bg-slate-50">
              
              {/* PRIMARY HEADER WITH SORT BUTTONS */}
              <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="py-4 px-6 w-[80px]">Image</th>
                <th className="py-4 px-4 min-w-[130px]">{renderSortHeader("Date & Time", "date")}</th>
                <th className="py-4 px-4 min-w-[150px]">{renderSortHeader("Shop Name", "shopName")}</th>
                <th className="py-4 px-4 min-w-[120px]">{renderSortHeader("Category", "category")}</th>
                <th className="py-4 px-4 min-w-[130px]">{renderSortHeader("Customer", "customerName")}</th>
                <th className="py-4 px-4 min-w-[150px]">{renderSortHeader("Main Product", "productName")}</th>
                <th className="py-4 px-4 min-w-[120px]">{renderSortHeader("Brand", "brand")}</th>
                <th className="py-4 px-4 min-w-[140px] font-bold uppercase text-[10px] text-slate-400">
                  <div className="space-y-0.5">
                    <div>{renderSortHeader("Quantity", "quantity")}</div>
                    <div>{renderSortHeader("Unit Price", "unitPrice")}</div>
                  </div>
                </th>
                <th className="py-4 px-4 min-w-[110px]">{renderSortHeader("Total", "total")}</th>
                <th className="py-4 px-4 min-w-[110px]">{renderSortHeader("Tax", "tax")}</th>
                <th className="py-4 px-4 min-w-[125px]">{renderSortHeader("Grand Total", "grandTotal")}</th>
                <th className="py-4 px-4 min-w-[130px]">{renderSortHeader("Uploaded By", "uploadedBy")}</th>
                {userProfile?.role !== "viewer" && <th className="py-4 px-6 text-right w-[100px]">Actions</th>}
              </tr>

              {/* INTEGRATED COLUMN FILTERS ROW */}
              <tr className="bg-slate-50/50 border-b border-slate-100">
                
                {/* Image filter space placeholder */}
                <td className="py-2.5 px-6">
                  <div className="w-10 flex items-center justify-center text-slate-300">
                    <Eye className="w-4 h-4 opacity-40" />
                  </div>
                </td>

                {/* Date filter picker */}
                <td className="py-2.5 px-4">
                  <input
                    type="date"
                    value={filterDate}
                    onChange={(e) => { setFilterDate(e.target.value); setCurrentPage(1); }}
                    className="w-full text-[11px] p-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-700 shadow-sm"
                  />
                </td>

                {/* Shop search filter */}
                <td className="py-2.5 px-4">
                  <input
                    type="text"
                    placeholder="Filter shop..."
                    value={filterShopText}
                    onChange={(e) => { setFilterShopText(e.target.value); setCurrentPage(1); }}
                    className="w-full text-[11px] p-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-700 placeholder-slate-400 shadow-sm"
                  />
                </td>

                {/* Category dropdown filter */}
                <td className="py-2.5 px-4">
                  <select
                    value={filterCategory}
                    onChange={(e) => { setFilterCategory(e.target.value); setCurrentPage(1); }}
                    className="w-full text-[11px] p-2 border border-slate-200 rounded-xl bg-white text-slate-700 shadow-sm focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">All</option>
                    <option value="Grocery">Grocery</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Medicine">Medicine</option>
                    <option value="Fashion">Fashion</option>
                    <option value="Stationery">Stationery</option>
                    <option value="Restaurant">Restaurant</option>
                    <option value="Household">Household</option>
                    <option value="Others">Others</option>
                  </select>
                </td>

                {/* Customer dropdown filter */}
                <td className="py-2.5 px-4">
                  <select
                    value={filterCustomer}
                    onChange={(e) => { setFilterCustomer(e.target.value); setCurrentPage(1); }}
                    className="w-full text-[11px] p-2 border border-slate-200 rounded-xl bg-white text-slate-700 shadow-sm focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">All</option>
                    {uniqueCustomers.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </td>

                {/* Main Product search filter */}
                <td className="py-2.5 px-4">
                  <input
                    type="text"
                    placeholder="Filter product..."
                    value={filterProductText}
                    onChange={(e) => { setFilterProductText(e.target.value); setCurrentPage(1); }}
                    className="w-full text-[11px] p-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-700 placeholder-slate-400 shadow-sm"
                  />
                </td>

                {/* Brand dropdown filter */}
                <td className="py-2.5 px-4">
                  <select
                    value={filterBrand}
                    onChange={(e) => { setFilterBrand(e.target.value); setCurrentPage(1); }}
                    className="w-full text-[11px] p-2 border border-slate-200 rounded-xl bg-white text-slate-700 shadow-sm focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="">All</option>
                    {uniqueBrands.map(b => <option key={b} value={b}>{b}</option>)}
                  </select>
                </td>

                {/* Quantity & Unit Price filters */}
                <td className="py-2.5 px-4">
                  <div className="space-y-1">
                    <input
                      type="number"
                      placeholder="Qty"
                      value={filterQuantity}
                      onChange={(e) => { setFilterQuantity(e.target.value); setCurrentPage(1); }}
                      className="w-full text-[10px] p-1 border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none"
                    />
                    <div className="flex gap-1">
                      <input
                        type="number"
                        placeholder="Min $"
                        value={filterMinUnitPrice}
                        onChange={(e) => { setFilterMinUnitPrice(e.target.value); setCurrentPage(1); }}
                        className="w-1/2 text-[9px] p-1 border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none"
                      />
                      <input
                        type="number"
                        placeholder="Max $"
                        value={filterMaxUnitPrice}
                        onChange={(e) => { setFilterMaxUnitPrice(e.target.value); setCurrentPage(1); }}
                        className="w-1/2 text-[9px] p-1 border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none"
                      />
                    </div>
                  </div>
                </td>

                {/* Total range filter */}
                <td className="py-2.5 px-4">
                  <div className="flex gap-1">
                    <input
                      type="number"
                      placeholder="Min"
                      value={filterMinTotal}
                      onChange={(e) => { setFilterMinTotal(e.target.value); setCurrentPage(1); }}
                      className="w-1/2 text-[10px] p-1.5 border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none"
                    />
                    <input
                      type="number"
                      placeholder="Max"
                      value={filterMaxTotal}
                      onChange={(e) => { setFilterMaxTotal(e.target.value); setCurrentPage(1); }}
                      className="w-1/2 text-[10px] p-1.5 border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none"
                    />
                  </div>
                </td>

                {/* Tax range filter */}
                <td className="py-2.5 px-4">
                  <div className="flex gap-1">
                    <input
                      type="number"
                      placeholder="Min"
                      value={filterMinTax}
                      onChange={(e) => { setFilterMinTax(e.target.value); setCurrentPage(1); }}
                      className="w-1/2 text-[10px] p-1.5 border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none"
                    />
                    <input
                      type="number"
                      placeholder="Max"
                      value={filterMaxTax}
                      onChange={(e) => { setFilterMaxTax(e.target.value); setCurrentPage(1); }}
                      className="w-1/2 text-[10px] p-1.5 border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none"
                    />
                  </div>
                </td>

                {/* Grand total range filter */}
                <td className="py-2.5 px-4">
                  <div className="flex gap-1">
                    <input
                      type="number"
                      placeholder="Min"
                      value={filterMinGrandTotal}
                      onChange={(e) => { setFilterMinGrandTotal(e.target.value); setCurrentPage(1); }}
                      className="w-1/2 text-[10px] p-1.5 border border-emerald-200 rounded-lg bg-emerald-50/20 text-emerald-800 font-semibold focus:outline-none focus:border-emerald-400"
                    />
                    <input
                      type="number"
                      placeholder="Max"
                      value={filterMaxGrandTotal}
                      onChange={(e) => { setFilterMaxGrandTotal(e.target.value); setCurrentPage(1); }}
                      className="w-1/2 text-[10px] p-1.5 border border-emerald-200 rounded-lg bg-emerald-50/20 text-emerald-800 font-semibold focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </td>

                {/* Uploaded By dropdown filter */}
                <td className="py-2.5 px-4">
                  <select
                    value={filterUploadedBy}
                    onChange={(e) => { setFilterUploadedBy(e.target.value); setCurrentPage(1); }}
                    className="w-full text-[11px] p-2 border border-slate-200 rounded-xl bg-white text-slate-700 shadow-sm focus:outline-none"
                  >
                    <option value="">All</option>
                    {uniqueUploaders.map(u => <option key={u} value={u}>{getDisplayNameForEmail(u)}</option>)}
                  </select>
                </td>

                {/* Active Reset helper in Table actions */}
                {userProfile?.role !== "viewer" && (
                  <td className="py-2.5 px-6 text-right">
                    {isAnyFilterActive && (
                      <button
                        onClick={resetFilters}
                        className="text-[10px] text-red-500 hover:text-red-700 font-bold hover:underline cursor-pointer transition whitespace-nowrap"
                        title="Clear columns filters"
                      >
                        Reset Row
                      </button>
                    )}
                  </td>
                )}

              </tr>

            </thead>
            
            <tbody className="divide-y divide-slate-100 text-xs text-slate-600">
              {sortedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={13} className="p-16 text-center text-slate-400 font-medium">
                    <div className="max-w-md mx-auto space-y-3">
                      <div className="bg-slate-50 w-12 h-12 rounded-2xl flex items-center justify-center mx-auto text-slate-300 border border-slate-100">
                        <Info className="w-5 h-5" />
                      </div>
                      <p className="text-slate-500 font-bold text-sm">No expenses match your search/filter parameters</p>
                      <p className="text-xs text-slate-400 max-w-sm mx-auto">
                        We couldn't find any results. Try adjusting or clearing your active column filters to find what you are looking for.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                currentItems.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50 transition">
                    
                    {/* Invoice image thumbnail preview */}
                    <td className="py-3.5 px-6">
                      {inv.imageUrl ? (
                        <button
                          onClick={() => setViewingImage(inv.imageUrl || null)}
                          className="w-10 h-10 rounded-xl overflow-hidden border border-slate-200 hover:border-emerald-500 transition block relative group"
                        >
                          <img src={inv.imageUrl} alt="Receipt thumbnail" className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                            <Eye className="w-3.5 h-3.5 text-white" />
                          </div>
                        </button>
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 font-bold text-[9px] select-none shadow-sm">
                          NO IMG
                        </div>
                      )}
                    </td>

                    {/* Date & Time */}
                    <td className="py-3.5 px-4 font-semibold text-slate-700 whitespace-nowrap">
                      <div>{inv.date || "N/A"}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 font-medium">{inv.time || "N/A"}</div>
                    </td>

                    {/* Shop Name */}
                    <td className="py-3.5 px-4 font-bold text-slate-800 whitespace-nowrap max-w-[150px] truncate">
                      <div title={inv.shopName}>{inv.shopName || "N/A"}</div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        {inv.invoiceNumber && <span className="text-[9px] font-mono text-slate-400 font-bold bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100">#{inv.invoiceNumber}</span>}
                        {inv.expenseType === "manual" ? (
                          <span className="px-1.5 py-0.5 text-[8px] font-extrabold rounded bg-blue-50 text-blue-700 border border-blue-100 uppercase tracking-wider">Manual</span>
                        ) : inv.expenseType === "quick" ? (
                          <span className="px-1.5 py-0.5 text-[8px] font-extrabold rounded bg-purple-50 text-purple-700 border border-purple-100 uppercase tracking-wider">Quick</span>
                        ) : (
                          <span className="px-1.5 py-0.5 text-[8px] font-extrabold rounded bg-emerald-50 text-emerald-700 border border-emerald-100 uppercase tracking-wider flex items-center gap-0.5"><Sparkles className="w-2 h-2" /> AI</span>
                        )}
                      </div>
                    </td>

                    {/* Category tag */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 text-[10px] font-extrabold rounded-full border tracking-wide uppercase ${getCategoryColor(inv.category)}`}>
                        {inv.category || "Others"}
                      </span>
                    </td>

                    {/* Customer */}
                    <td className="py-3.5 px-4 truncate max-w-[130px] font-medium" title={inv.customerName}>{inv.customerName || "N/A"}</td>
                    
                    {/* Product */}
                    <td className="py-3.5 px-4 truncate max-w-[150px] font-semibold text-slate-700" title={inv.productName}>{inv.productName || "N/A"}</td>
                    
                    {/* Brand */}
                    <td className="py-3.5 px-4 truncate max-w-[120px] font-medium" title={inv.brand}>{inv.brand || "N/A"}</td>
                    
                    {/* Qty & Price */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-bold text-slate-700">{inv.quantity || 0} unit(s)</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 font-bold">@{formatCurrency(inv.unitPrice || 0, inv.currency || workspaceCurrency)}</div>
                    </td>

                    {/* Totals */}
                    <td className="py-3.5 px-4 font-semibold text-slate-700">{formatCurrency(inv.total || 0, inv.currency || workspaceCurrency)}</td>
                    <td className="py-3.5 px-4 text-slate-400 font-medium">{formatCurrency(inv.tax || 0, inv.currency || workspaceCurrency)}</td>
                    <td className="py-3.5 px-4 font-extrabold text-emerald-600 whitespace-nowrap">{formatCurrency(inv.grandTotal || 0, inv.currency || workspaceCurrency)}</td>

                    {/* Uploaded By */}
                    <td className="py-3.5 px-4 truncate max-w-[130px] font-medium text-slate-500" title={inv.uploadedBy}>
                      {getDisplayNameForInvoice(inv)}
                    </td>

                    {/* Actions column */}
                    {userProfile?.role !== "viewer" && (
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end space-x-1">
                          <button
                            onClick={() => openEditModal(inv)}
                            className="p-1.5 hover:bg-slate-100 hover:text-blue-600 text-slate-400 rounded-lg transition"
                            title="Edit Invoice"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeletingInvoice(inv)}
                            className="p-1.5 hover:bg-red-50 hover:text-red-600 text-slate-400 rounded-lg transition"
                            title="Delete Invoice"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION PANEL */}
        {sortedInvoices.length > 0 && (
          <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-sans">
            <div className="font-medium">
              Showing <span className="font-extrabold text-slate-700">{indexOfFirstItem + 1}</span> to{" "}
              <span className="font-extrabold text-slate-700">{Math.min(indexOfLastItem, sortedInvoices.length)}</span> of{" "}
              <span className="font-extrabold text-slate-700">{sortedInvoices.length}</span> expenses
            </div>
            
            <div className="flex items-center space-x-3">
              <div className="flex items-center space-x-1">
                <span className="text-[10px] text-slate-400 font-semibold uppercase">Rows per page:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                  className="text-xs p-1 bg-white border border-slate-200 rounded-lg font-bold"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(currentPage - 1)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-bold hover:bg-slate-50 transition disabled:opacity-50 cursor-pointer"
                >
                  Previous
                </button>
                <span className="text-slate-400 font-medium">
                  Page <span className="font-extrabold text-slate-700">{currentPage}</span> of {totalPages}
                </span>
                <button
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(currentPage + 1)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-bold hover:bg-slate-50 transition disabled:opacity-50 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* FULL DOCUMENT MODAL */}
      {viewingImage && (
        <div className="fixed inset-0 bg-slate-900/85 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl relative">
            <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Invoice Document Full View</span>
              <button
                onClick={() => setViewingImage(null)}
                className="text-slate-400 hover:text-slate-600 transition p-1 rounded-full hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[80vh] flex items-center justify-center bg-slate-50">
              <img src={viewingImage} alt="Invoice document high resolution" className="max-w-full max-h-[70vh] object-contain rounded-2xl block border shadow-inner bg-white" />
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM DELETE CONFIRMATION DIALOG MODAL */}
      <AnimatePresence>
        {deletingInvoice && (
          <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-100 p-6 space-y-6"
            >
              <div className="flex items-center gap-4 text-red-600">
                <div className="bg-red-50 p-3 rounded-2xl">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-800">Delete Expense</h3>
                  <p className="text-xs text-slate-400">This operation is permanent.</p>
                </div>
              </div>
              
              <p className="text-sm text-slate-600 leading-relaxed">
                Are you sure you want to permanently delete this expense?
              </p>

              {/* Expense Context Breakdown */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-xs text-slate-500 space-y-1.5 font-medium">
                <div><span className="font-bold text-slate-600">Vendor/Shop:</span> {deletingInvoice.shopName || "N/A"}</div>
                {deletingInvoice.productName && <div><span className="font-bold text-slate-600">Product:</span> {deletingInvoice.productName}</div>}
                <div><span className="font-bold text-slate-600">Logged Date:</span> {deletingInvoice.date || "N/A"}</div>
                <div><span className="font-bold text-slate-600">Grand Total:</span> <span className="font-extrabold text-emerald-600">{formatCurrency(deletingInvoice.grandTotal || 0, deletingInvoice.currency || workspaceCurrency)}</span></div>
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingInvoice(null)}
                  disabled={isDeleting}
                  className="py-2.5 px-4 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 bg-white hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteInvoice}
                  disabled={isDeleting}
                  className="py-2.5 px-5 bg-red-600 hover:bg-red-700 text-white font-extrabold rounded-xl text-xs shadow-md shadow-red-100 transition disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {isDeleting ? "Deleting..." : "Delete"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* EDIT MODAL DIALOG */}
      {editingInvoice && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl border border-slate-100">
            
            <div className="p-5 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-emerald-600" />
                Edit Invoice Logs
              </span>
              <button
                onClick={() => setEditingInvoice(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Shop Name</label>
                  <input type="text" value={editShopName} onChange={(e) => setEditShopName(e.target.value)} required className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Invoice #</label>
                  <input type="text" value={editInvoiceNumber} onChange={(e) => setEditInvoiceNumber(e.target.value)} className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Invoice Date</label>
                  <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} required className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Invoice Time</label>
                  <input type="time" value={editTime} onChange={(e) => setEditTime(e.target.value)} className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Customer Name</label>
                  <input type="text" value={editCustomerName} onChange={(e) => setEditCustomerName(e.target.value)} className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">GST/VAT #</label>
                  <input type="text" value={editGstNumber} onChange={(e) => setEditGstNumber(e.target.value)} className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Category</label>
                  <select value={editCategory} onChange={(e) => setEditCategory(e.target.value)} className="w-full text-xs p-2.5 border rounded-xl bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500">
                    <option value="Grocery">Grocery</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Medicine">Medicine</option>
                    <option value="Fashion">Fashion</option>
                    <option value="Stationery">Stationery</option>
                    <option value="Restaurant">Restaurant</option>
                    <option value="Household">Household</option>
                    <option value="Others">Others</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Payment Method</label>
                  <select value={editPaymentMethod} onChange={(e) => setEditPaymentMethod(e.target.value)} className="w-full text-xs p-2.5 border rounded-xl bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500">
                    <option value="Cash">Cash</option>
                    <option value="Credit Card">Credit Card</option>
                    <option value="Debit Card">Debit Card</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Others">Others</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-3">Item Breakdown</span>
                <div className="grid grid-cols-2 gap-4 mb-3">
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wide mb-1">Main Product</label>
                    <input type="text" value={editProductName} onChange={(e) => setEditProductName(e.target.value)} className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wide mb-1">Brand</label>
                    <input type="text" value={editBrand} onChange={(e) => setEditBrand(e.target.value)} className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 mb-3">
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wide mb-1">Quantity</label>
                    <input type="number" value={editQuantity} onChange={(e) => setEditQuantity(Number(e.target.value))} className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wide mb-1">Unit Price ({editingInvoice.currency || workspaceCurrency})</label>
                    <input type="number" value={editUnitPrice} onChange={(e) => setEditUnitPrice(Number(e.target.value))} className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 uppercase tracking-wide mb-1">Tax ({editingInvoice.currency || workspaceCurrency})</label>
                    <input type="number" value={editTax} onChange={(e) => setEditTax(Number(e.target.value))} className="w-full text-xs p-2.5 border rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                  <div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase">Subtotal</div>
                    <div className="text-xs font-bold text-slate-700">{formatCurrency(editQuantity * editUnitPrice, editingInvoice.currency || workspaceCurrency)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-emerald-600 uppercase">Estimated Grand Total</div>
                    <div className="text-sm font-extrabold text-emerald-700">{formatCurrency(editQuantity * editUnitPrice + editTax, editingInvoice.currency || workspaceCurrency)}</div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => setEditingInvoice(null)}
                  className="py-2 px-4 border rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="py-2 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md shadow-emerald-100 transition disabled:opacity-50 cursor-pointer"
                >
                  {isSavingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
