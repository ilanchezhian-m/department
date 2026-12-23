"use client";

import { useCallback, useEffect, useState } from "react";
import { formatIstDateTime } from "@/lib/date";
import { formatInr } from "@/lib/money";
import type { AuthUser, BillRecord, ShopSettings } from "@/types/shop";
import { ThermalReceiptModal } from "./ThermalReceiptModal";

interface BillsHistoryScreenProps {
  user: AuthUser;
  settings: ShopSettings;
  onBillsChanged?: () => void;
}

export function BillsHistoryScreen({
  user,
  settings,
  onBillsChanged,
}: BillsHistoryScreenProps) {
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [bills, setBills] = useState<BillRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [receiptBill, setReceiptBill] = useState<BillRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BillRecord | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const loadBills = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set("q", query.trim());
      if (dateFilter) qs.set("date", dateFilter);
      if (paymentFilter !== "ALL") qs.set("paymentMode", paymentFilter);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);

      const res = await fetch(`/api/bills?${qs.toString()}`);
      const data = (await res.json().catch(() => ({}))) as {
        bills?: BillRecord[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Failed to load bills.");
        return;
      }
      setBills(data.bills ?? []);
    } catch {
      setError("Network error while loading bills.");
    } finally {
      setLoading(false);
    }
  }, [query, dateFilter, paymentFilter, statusFilter]);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (query.trim()) qs.set("q", query.trim());
    if (dateFilter) qs.set("date", dateFilter);
    if (paymentFilter !== "ALL") qs.set("paymentMode", paymentFilter);
    if (statusFilter !== "ALL") qs.set("status", statusFilter);

    fetch(`/api/bills?${qs.toString()}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          bills?: BillRecord[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Failed to load bills.");
          return;
        }
        setError(null);
        setBills(data.bills ?? []);
      })
      .catch(() => {
        if (active) setError("Network error while loading bills.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, dateFilter, paymentFilter, statusFilter]);

  async function handleConfirmCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelError(null);
    setCancelBusy(true);
    try {
      const res = await fetch(`/api/bills/${cancelTarget.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setCancelError(data.error || "Failed to cancel bill.");
        return;
      }
      setCancelTarget(null);
      setCancelReason("");
      await loadBills();
      onBillsChanged?.();
    } catch {
      setCancelError("Network error while cancelling bill.");
    } finally {
      setCancelBusy(false);
    }
  }

  return (
    <>
      <div className="rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Bills &amp; Reprint</h2>
            <p className="text-xs text-slate-500">
              Search bills by number or item name to reprint receipts.
              {user.role === "admin" ? " Only Admin can cancel a bill with a reason." : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadBills()}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search bill # or item..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">All Payment Modes</option>
            <option value="CASH">Cash Only</option>
            <option value="UPI">UPI Only</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="COMPLETED">Completed Only</option>
            <option value="CANCELLED">Cancelled Only</option>
          </select>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5">Bill #</th>
                <th className="px-3 py-2.5">Date (IST)</th>
                <th className="px-3 py-2.5">Items</th>
                <th className="px-3 py-2.5">Payment</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                    Loading bills...
                  </td>
                </tr>
              ) : bills.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                    No bills match your filters.
                  </td>
                </tr>
              ) : (
                bills.map((bill) => (
                  <tr key={bill.id} className={bill.status === "CANCELLED" ? "bg-red-50/40" : ""}>
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                      #{bill.billNumber}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      <div>{formatIstDateTime(bill.createdAt)}</div>
                      {bill.cashierName && (
                        <div className="text-xs text-slate-500">By {bill.cashierName}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {bill.items.slice(0, 2).map((i) => i.productName).join(", ")}
                      {bill.items.length > 2 ? ` +${bill.items.length - 2} more` : ""}
                    </td>
                    <td className="px-3 py-2.5 font-medium">{bill.paymentMode}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold">
                      {formatInr(bill.totalPaise)}
                    </td>
                    <td className="px-3 py-2.5">
                      {bill.status === "CANCELLED" ? (
                        <div>
                          <span className="inline-block rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
                            CANCELLED
                          </span>
                          {bill.cancelReason && (
                            <div className="mt-0.5 text-xs text-red-700">{bill.cancelReason}</div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          COMPLETED
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setReceiptBill(bill)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Reprint
                      </button>
                      {user.role === "admin" && bill.status === "COMPLETED" && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(bill);
                            setCancelReason("");
                            setCancelError(null);
                          }}
                          className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {receiptBill && (
        <ThermalReceiptModal
          bill={receiptBill}
          settings={settings}
          onClose={() => setReceiptBill(null)}
        />
      )}

      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <form
            onSubmit={handleConfirmCancel}
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Cancel Bill #{cancelTarget.billNumber}
            </h3>
            <p className="text-sm text-slate-600">
              Bills are never deleted. Cancelling marks Bill #{cancelTarget.billNumber} (
              {formatInr(cancelTarget.totalPaise)}) as CANCELLED and excludes it from sales totals.
            </p>
            {cancelError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {cancelError}
              </div>
            )}
            <div>
              <label htmlFor="cancel-reason" className="block text-sm font-medium text-slate-700">
                Reason for cancellation (required)
              </label>
              <input
                id="cancel-reason"
                type="text"
                required
                minLength={2}
                maxLength={250}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Wrong item entered, customer returned"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-600 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Keep Bill
              </button>
              <button
                type="submit"
                disabled={cancelBusy}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {cancelBusy ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
