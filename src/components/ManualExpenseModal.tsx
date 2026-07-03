import React, { useState, useEffect } from "react";
import { UserProfile, Invoice } from "../types";
import { X, Plus, Trash2, Tag, Calendar, Clock, DollarSign, PenTool } from "lucide-react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { SUPPORTED_CURRENCIES, formatCurrency } from "../utils";

interface ManualExpenseModalProps {
  userProfile: UserProfile | null;
  workspaceCurrency: string;
  isOpen: boolean;
  onClose: () => void;
  onSaveSuccess: () => void;
}

interface ProductItem {
  name: string;
  brand: string;
  quantity: number;
  unitPrice: number;
}

export default function ManualExpenseModal({
  userProfile,
  workspaceCurrency,
  isOpen,
  onClose,
  onSaveSuccess,
}: ManualExpenseModalProps) {
  const [title, setTitle] = useState("");
  const [shopName, setShopName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [category, setCategory] = useState<any>("Others");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [currency, setCurrency] = useState(workspaceCurrency);
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const [products, setProducts] = useState<ProductItem[]>([
    { name: "", brand: "", quantity: 1, unitPrice: 0 },
  ]);

  // Sync default currency
  useEffect(() => {
    if (isOpen) {
      setCurrency(workspaceCurrency);
      setError("");
      setTitle("");
      setShopName("");
      setNotes("");
      setCategory("Others");
      setPaymentMethod("Cash");
      const today = new Date().toISOString().split("T")[0];
      setDate(today);
      const now = new Date();
      setTime(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
      setProducts([{ name: "", brand: "", quantity: 1, unitPrice: 0 }]);
    }
  }, [isOpen, workspaceCurrency]);

  if (!isOpen) return null;

  const handleAddProductRow = () => {
    setProducts([...products, { name: "", brand: "", quantity: 1, unitPrice: 0 }]);
  };

  const handleRemoveProductRow = (index: number) => {
    if (products.length <= 1) return;
    setProducts(products.filter((_, i) => i !== index));
  };

  const handleProductChange = (index: number, field: keyof ProductItem, value: any) => {
    const updated = [...products];
    if (field === "quantity") {
      updated[index].quantity = Number(value) || 0;
    } else if (field === "unitPrice") {
      updated[index].unitPrice = Number(value) || 0;
    } else {
      updated[index][field] = value as never;
    }
    setProducts(updated);
  };

  const calculateSubtotal = () => {
    return products.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;

    if (!shopName.trim() && !title.trim()) {
      setError("Please provide a shop name or expense title.");
      return;
    }

    const invalidProduct = products.some((p) => !p.name.trim());
    if (invalidProduct) {
      setError("Please ensure all products have a name.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const invoiceId = "inv-" + Math.random().toString(36).substring(2, 11);
      const subtotal = calculateSubtotal();

      // Format main product name summary
      let mainProdName = products[0].name.trim();
      if (products.length > 1) {
        mainProdName += ` & ${products.length - 1} more item(s)`;
      }

      const manualExpense: Invoice = {
        id: invoiceId,
        workspaceId: userProfile.workspaceId,
        shopName: (shopName.trim() || title.trim()),
        invoiceNumber: "MANUAL-" + Date.now().toString().slice(-6),
        customerName: userProfile.name,
        date: date || new Date().toISOString().split("T")[0],
        time: time || "12:00",
        gstNumber: "",
        paymentMethod,
        productName: mainProdName,
        brand: products[0].brand.trim() || "Generic",
        quantity: products.reduce((sum, p) => sum + p.quantity, 0),
        unitPrice: products[0].unitPrice,
        total: subtotal,
        tax: 0,
        grandTotal: subtotal,
        category,
        uploadedBy: userProfile.email,
        uploadedById: userProfile.id,
        createdAt: new Date(),
        expenseType: "manual",
        notes: notes.trim(),
        products: products.map((p) => ({
          name: p.name.trim(),
          brand: p.brand.trim(),
          quantity: p.quantity,
          unitPrice: p.unitPrice,
          total: p.quantity * p.unitPrice,
        })),
      };

      await setDoc(doc(db, "invoices", invoiceId), manualExpense);

      // Create notification
      const notifyId = "notif-" + Math.random().toString(36).substring(2, 11);
      await setDoc(doc(db, "notifications", notifyId), {
        id: notifyId,
        workspaceId: userProfile.workspaceId,
        message: `${userProfile.name} manually entered a new expense: "${shopName.trim() || title.trim()}" worth ${formatCurrency(subtotal, currency)}.`,
        type: "upload",
        createdAt: new Date(),
        userEmail: userProfile.email,
        userName: userProfile.name,
      });

      onSaveSuccess();
      onClose();
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to save expense.");
    } finally {
      setIsSaving(false);
    }
  };

  const calculatedSubtotal = calculateSubtotal();

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-sans">
      <div className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-100">
        <div className="p-5 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
          <span className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <PenTool className="w-5 h-5 text-blue-600" />
            Add Expense Manually
          </span>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl border border-red-100 font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Expense Title / Description</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Office Stationery"
                className="w-full text-xs p-2.5 border rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Shop / Vendor Name</label>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="Walmart, Amazon..."
                className="w-full text-xs p-2.5 border rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full text-xs p-2.5 border rounded-xl bg-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Time</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="w-full text-xs p-2.5 border rounded-xl bg-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full text-xs p-2.5 border rounded-xl bg-white"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full text-xs p-2.5 border rounded-xl bg-white"
              >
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
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full text-xs p-2.5 border rounded-xl bg-white"
              >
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
            <div className="flex justify-between items-center mb-3">
              <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">Item Breakdown / Products</span>
              <button
                type="button"
                onClick={handleAddProductRow}
                className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 rounded-lg transition"
              >
                <Plus className="w-3 h-3" /> Add Item
              </button>
            </div>

            <div className="space-y-3">
              {products.map((p, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row gap-2.5 p-3 bg-slate-50 rounded-2xl border border-slate-100 relative group">
                  <div className="flex-grow grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[9px] text-slate-400 mb-0.5 font-medium">Item Name*</label>
                      <input
                        type="text"
                        required
                        value={p.name}
                        onChange={(e) => handleProductChange(idx, "name", e.target.value)}
                        placeholder="Item name"
                        className="w-full text-xs p-2 border rounded-xl bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] text-slate-400 mb-0.5 font-medium">Brand</label>
                      <input
                        type="text"
                        value={p.brand}
                        onChange={(e) => handleProductChange(idx, "brand", e.target.value)}
                        placeholder="Brand/Company"
                        className="w-full text-xs p-2 border rounded-xl bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] text-slate-400 mb-0.5 font-medium">Qty</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={p.quantity}
                        onChange={(e) => handleProductChange(idx, "quantity", e.target.value)}
                        className="w-full text-xs p-2 border rounded-xl bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] text-slate-400 mb-0.5 font-medium">Unit Price</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={p.unitPrice}
                        onChange={(e) => handleProductChange(idx, "unitPrice", e.target.value)}
                        className="w-full text-xs p-2 border rounded-xl bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-end justify-between sm:justify-end gap-3 mt-2 sm:mt-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-200">
                    <div className="text-right flex flex-col justify-center pr-2">
                      <span className="text-[9px] text-slate-400 font-medium">Subtotal</span>
                      <span className="text-xs font-bold text-slate-700">
                        {formatCurrency(p.quantity * p.unitPrice, currency)}
                      </span>
                    </div>

                    {products.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveProductRow(idx)}
                        className="p-2 text-slate-400 hover:text-red-500 rounded-xl hover:bg-red-50 transition self-end"
                        title="Delete item row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Notes / Remarks</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add any extra detail, link, or receipt comment..."
              className="w-full text-xs p-2.5 border rounded-xl h-16 resize-none"
            />
          </div>

          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex justify-between items-center">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase">Grand Total Amount</span>
              <div className="text-lg font-extrabold text-slate-800">
                {formatCurrency(calculatedSubtotal, currency)}
              </div>
            </div>
            <div className="text-xs text-slate-400 italic">
              Sum of {products.length} line item(s)
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex gap-3 justify-end">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="py-2.5 px-4 border rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md shadow-blue-100 transition disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? "Saving..." : "Save Expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
