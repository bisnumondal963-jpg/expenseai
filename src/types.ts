export type UserRole = "admin" | "editor" | "viewer";

export interface Workspace {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
  members: { [userId: string]: UserRole };
  memberEmails?: { [userId: string]: string }; // For displaying user emails in the settings
  memberNames?: { [userId: string]: string }; // For displaying actual user names
  createdAt: any;
  currency?: string; // e.g. "INR", "USD", etc.
}

export interface UserProfile {
  id: string; // Same as uid
  email: string;
  name: string;
  workspaceId: string;
  role: UserRole;
  createdAt: any;
}

export interface Invoice {
  id: string;
  workspaceId: string;
  shopName: string;
  invoiceNumber: string;
  customerName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  gstNumber: string;
  paymentMethod: string;
  productName: string;
  brand: string;
  quantity: number;
  unitPrice: number;
  total: number;
  tax: number;
  grandTotal: number;
  category: "Grocery" | "Electronics" | "Medicine" | "Fashion" | "Stationery" | "Restaurant" | "Household" | "Others";
  uploadedBy: string; // email or name
  uploadedById: string;
  createdAt: any;
  imageUrl?: string;
  confidence?: { [field: string]: boolean };
  expenseType?: "ai" | "manual" | "quick"; // type of expense entry
  notes?: string; // optional notes/comments
  products?: { name: string; brand: string; quantity: number; unitPrice: number; total: number }[]; // for manual entries
  currency?: string; // e.g., "USD", "INR", "EUR", etc.
}

export interface WorkspaceNotification {
  id: string;
  workspaceId: string;
  message: string;
  type: "upload" | "edit" | "delete";
  createdAt: any;
  userEmail: string;
  userName: string;
}
