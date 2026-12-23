"use client";

import type { BillLineInput, PaymentMode, SaveBillPayload, SaveBillResult } from "./types";

const PENDING_BILL_STORAGE_KEY = "shop_pending_bill_v1";

export interface PendingBillDraft {
  clientBillId: string;
  paymentMode: PaymentMode;
  items: BillLineInput[];
  updatedAt: string;
}

export function createClientBillId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback UUIDv4 generator if randomUUID is unavailable
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function loadPendingBillDraft(): PendingBillDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_BILL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingBillDraft;
    if (!parsed || typeof parsed.clientBillId !== "string" || !Array.isArray(parsed.items)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePendingBillDraft(draft: PendingBillDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PENDING_BILL_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPendingBillDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_BILL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export class BillSaveError extends Error {
  status?: number;
  retryable: boolean;

  constructor(message: string, options?: { status?: number; retryable?: boolean }) {
    super(message);
    this.name = "BillSaveError";
    this.status = options?.status;
    this.retryable = options?.retryable ?? true;
  }
}

/**
 * Isolated bill-saving entrypoint.
 * Persists the draft (including clientBillId) in localStorage before sending,
 * clears it only on server confirmation, and reuses the same clientBillId on retry.
 */
export async function saveBill(payload: SaveBillPayload): Promise<SaveBillResult> {
  savePendingBillDraft({
    clientBillId: payload.clientBillId,
    paymentMode: payload.paymentMode,
    items: payload.items,
    updatedAt: new Date().toISOString(),
  });

  let response: Response;
  try {
    response = await fetch("/api/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new BillSaveError(
      "Network error while saving bill. Your bill is safely kept — please check internet and click Retry.",
      { retryable: true },
    );
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const message =
      typeof data.error === "string"
        ? data.error
        : `Server error (${response.status}) while saving bill.`;
    const retryable = response.status >= 500 || response.status === 429 || response.status === 408;
    throw new BillSaveError(message, { status: response.status, retryable });
  }

  clearPendingBillDraft();
  return data as unknown as SaveBillResult;
}
