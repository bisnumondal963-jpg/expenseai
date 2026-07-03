import React, { useState, useEffect } from "react";
import { UserProfile, Invoice } from "../types";
import { X, Zap, DollarSign, Calendar, Tag, MessageSquare } from "lucide-react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { formatCurrency, SUPPORTED_CURRENCIES } from "../utils";

interface QuickExpenseModalProps {
  userProfile: UserProfile | null;
  workspaceCurrency: string;
  isOpen: boolean;
  onClose: () => void;
  onSaveSuccess: () => void;
}

export default function QuickExpenseModal({
  userProfile,
  workspaceCurrency,
  isOpen,
  onClose,
  onSaveSuccess,
}: QuickExpenseModalProps) {
  const [amount, setAmount] = useState<number | "">("");
  const [category, setCategory] = useState<any>("Others");
  const [date, setDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setAmount("");
      setCategory("Others");
      const today = new Date().toISOString().split("T")[0];
      setDate(today);
      setPaymentMethod("Cash");
      setNotes("");
      setError("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;

    if (!amount || Number(amount) <= 0) {
      setError("Please provide a valid amount greater than 0.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const invoiceId = "inv-" + Math.random().toString(36).substring(2, 11);
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      const quickExpense: Invoice = {
        id: invoiceId,
        workspaceId: userProfile.workspaceId,
        shopName: "Quick Spend",
        invoiceNumber: "QUICK-" + Date.now().toString().slice(-6),
        customerName: userProfile.name,
        date: date || new Date().toISOString().split("T")[0],
        time: timeStr,
        gstNumber: "",
        paymentMethod,
        productName: notes.trim() || `Quick ${category} Spend`,
        brand: "Generic",
        quantity: 1,
        unitPrice: Number(amount),
        total: Number(amount),
        tax: 0,
        grandTotal: Number(amount),
        category,
        uploadedBy: userProfile.email,
        uploadedById: userProfile.id,
        createdAt: new Date(),
        expenseType: "quick",
        notes: notes.trim(),
      };

      await setDoc(doc(db, "invoices", invoiceId), quickExpense);

      // Create notification
      const notifyId = "notif-" + Math.random().toString(36).substring(2, 11);
      await setDoc(doc(db, "notifications", notifyId), {
        id: notifyId,
        workspaceId: userProfile.workspaceId,
        message: `${userProfile.name} logged a quick expense: ${category} worth ${formatCurrency(Number(amount), workspaceCurrency)}.`,
        type: "upload",
        createdAt: new Date(),
        userEmail: userProfile.email,
        userName: userProfile.name,
      });

      onSaveSuccess();
      onClose();
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to save quick expense.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-sans">
      <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-100">
        <div className="p-5 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
          <span className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Zap className="w-5 h-5 text-purple-600 animate-pulse" />
            Quick Spend Logger
          </span>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl border border-red-100 font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">
              Amount ({workspaceCurrency})
            </label>
            <div className="relative">
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value !== "" ? Number(e.target.value) : "")}
                placeholder="0.00"
                className="w-full font-bold text-lg p-3 pl-10 border rounded-2xl focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <div className="absolute left-3 top-3.5 text-slate-400 font-bold">
                {SUPPORTED_CURRENCIES.find((c) => c.code === workspaceCurrency)?.symbol || "₹"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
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
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Payment</label>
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
              </select>
            </div>
          </div>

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
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Optional Note / Shop</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Taxi fare, coffee with team"
              className="w-full text-xs p-2.5 border rounded-xl"
            />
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
              className="py-2.5 px-5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-md shadow-purple-100 transition disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? "Saving..." : "Quick Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
