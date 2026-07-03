// Helper utilities for Expense AI

export const SUPPORTED_CURRENCIES = [
  { code: "INR", symbol: "₹", name: "INR (₹ - Indian Rupee)" },
  { code: "USD", symbol: "$", name: "USD ($ - US Dollar)" },
  { code: "EUR", symbol: "€", name: "EUR (€ - Euro)" },
  { code: "GBP", symbol: "£", name: "GBP (£ - British Pound)" },
  { code: "AED", symbol: "د.إ", name: "AED (د.إ - UAE Dirham)" },
  { code: "BDT", symbol: "৳", name: "BDT (৳ - Bangladeshi Taka)" },
  { code: "NPR", symbol: "Rs", name: "NPR (Rs - Nepalese Rupee)" },
  { code: "PKR", symbol: "Rs", name: "PKR (Rs - Pakistani Rupee)" },
  { code: "AUD", symbol: "A$", name: "AUD (A$ - Australian Dollar)" },
  { code: "CAD", symbol: "C$", name: "CAD (C$ - Canadian Dollar)" },
];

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

// Currency formatter with dynamic currency code
export function formatCurrency(amount: number, currencyCode = "INR"): string {
  const symbol = currencySymbols[currencyCode] || "₹";
  const formattedVal = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${symbol}${formattedVal}`;
}

// Generate an invite code (alphanumeric 6-character, uppercase)
export function generateInviteCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "EXP-";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Client-side image compression using canvas
export function compressImage(file: File, maxWidth = 1024, quality = 0.7): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        // Calculate new dimensions
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(event.target?.result as string); // fallback to original base64
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve(dataUrl);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

// Read File as base64 (for PDFs)
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
  });
}

// Export to CSV helper
export function exportToCSV(filename: string, headers: string[], rows: any[][]) {
  const csvContent =
    "data:text/csv;charset=utf-8," +
    [headers.join(","), ...rows.map((row) => row.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(","))].join("\n");
  
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Duplicate detector
// Checks if shopName, date, and grandTotal are identical in existing list
export function detectDuplicateInvoice(
  newInvoice: { shopName: string; date: string; grandTotal: number },
  existingInvoices: any[]
): boolean {
  return existingInvoices.some(
    (inv) =>
      inv.shopName?.toLowerCase().trim() === newInvoice.shopName?.toLowerCase().trim() &&
      inv.date === newInvoice.date &&
      Math.abs((inv.grandTotal || 0) - (newInvoice.grandTotal || 0)) < 0.01
  );
}
