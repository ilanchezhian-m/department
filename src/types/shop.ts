import type { BillStatus, PaymentMode, SavedBillItem } from "@/lib/billing/types";

export type UserRole = "admin" | "cashier";

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
}

export interface ProductItem {
  id: number;
  name: string;
  barcode: string | null;
  unit: string;
  pricePaise: number;
  isActive: boolean;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShopSettings {
  shopName: string;
  address: string;
  phone: string;
  receiptFooter: string;
  receiptWidthMm: 58 | 80;
  lastBackupAt: string | null;
  needsBackupToday: boolean;
}

export interface BillRecord {
  id: number;
  billNumber: number;
  clientBillId: string;
  paymentMode: PaymentMode;
  totalPaise: number;
  status: BillStatus;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  cashierName?: string;
  cancelledByName?: string | null;
  items: SavedBillItem[];
}

export interface DailySummary {
  date: string;
  completedTotalPaise: number;
  cashTotalPaise: number;
  upiTotalPaise: number;
  completedCount: number;
  cancelledCount: number;
  cancelledTotalPaise: number;
}
