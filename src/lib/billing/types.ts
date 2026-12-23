export type PaymentMode = "CASH" | "UPI";
export type BillStatus = "COMPLETED" | "CANCELLED";

export interface BillLineInput {
  productId: number | null;
  productName: string;
  unit: string;
  unitPricePaise: number;
  quantity: number;
}

export interface SaveBillPayload {
  clientBillId: string;
  paymentMode: PaymentMode;
  items: BillLineInput[];
}

export interface SavedBillItem {
  productId: number | null;
  productName: string;
  unit: string;
  unitPricePaise: number;
  quantity: string;
  lineTotalPaise: number;
}

export interface SavedBill {
  id: number;
  billNumber: number;
  clientBillId: string;
  paymentMode: PaymentMode;
  totalPaise: number;
  status: BillStatus;
  createdAt: string;
  items?: SavedBillItem[];
}

export interface SaveBillResult {
  bill: SavedBill;
  wasDuplicate: boolean;
  serverDurationMs?: number;
}

export function formatPaiseToInr(paise: number): string {
  const rupees = (paise / 100).toFixed(2);
  return `₹${rupees}`;
}

export function computeLineTotalPaise(quantity: number, unitPricePaise: number): number {
  const qtyMilli = Math.round(quantity * 1000);
  if (!Number.isFinite(qtyMilli) || qtyMilli <= 0) {
    throw new Error("Quantity must be greater than zero.");
  }
  if (!Number.isInteger(unitPricePaise) || unitPricePaise < 0) {
    throw new Error("Unit price must be a non-negative integer in paise.");
  }
  return Math.round((qtyMilli * unitPricePaise) / 1000);
}
