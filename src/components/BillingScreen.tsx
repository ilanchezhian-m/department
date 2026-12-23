"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BillSaveError,
  clearPendingBillDraft,
  createClientBillId,
  loadPendingBillDraft,
  saveBill,
  savePendingBillDraft,
} from "@/lib/billing/saveBill";
import { computeLineTotalPaise, type BillLineInput, type PaymentMode } from "@/lib/billing/types";
import { formatInr } from "@/lib/money";
import type { AuthUser, BillRecord, ProductItem, ShopSettings } from "@/types/shop";
import { ThermalReceiptModal } from "./ThermalReceiptModal";

const AUTO_PRINT_KEY = "shop_auto_print_v1";

interface BillingScreenProps {
  user: AuthUser;
  products: ProductItem[];
  settings: ShopSettings;
  onBillSaved?: () => void;
}

export function BillingScreen({ user, products, settings, onBillSaved }: BillingScreenProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [qtyInput, setQtyInput] = useState("1");
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);

  const [clientBillId, setClientBillId] = useState<string>(() => createClientBillId());
  const [items, setItems] = useState<BillLineInput[]>([]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [autoPrint, setAutoPrint] = useState(true);

  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [receiptModal, setReceiptModal] = useState<{
    bill: BillRecord;
    autoPrint: boolean;
  } | null>(null);
  const [lastSavedMsg, setLastSavedMsg] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const qtyInputRef = useRef<HTMLInputElement>(null);
  const hydratedRef = useRef(false);

  // Hydrate pending draft & autoPrint preference from localStorage on mount
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const draft = loadPendingBillDraft();
      if (draft && draft.items.length > 0) {
        setClientBillId(draft.clientBillId);
        setItems(draft.items);
        setPaymentMode(draft.paymentMode);
      }
      try {
        const savedPref = window.localStorage.getItem(AUTO_PRINT_KEY);
        if (savedPref === "false") setAutoPrint(false);
      } catch {
        // Ignore storage error
      }
      hydratedRef.current = true;
      searchInputRef.current?.focus();
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep draft synced to localStorage whenever items or paymentMode change
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (items.length === 0) {
      clearPendingBillDraft();
      return;
    }
    savePendingBillDraft({
      clientBillId,
      paymentMode,
      items,
      updatedAt: new Date().toISOString(),
    });
  }, [clientBillId, paymentMode, items]);

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const matches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeProducts.slice(0, 12);
    const exactBarcode = activeProducts.filter((p) => p.barcode?.toLowerCase() === q);
    if (exactBarcode.length > 0) return exactBarcode;
    return activeProducts
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)),
      )
      .slice(0, 12);
  }, [activeProducts, searchQuery]);

  const runningTotalPaise = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + computeLineTotalPaise(item.quantity, item.unitPricePaise),
        0,
      ),
    [items],
  );

  const addProductToBill = useCallback(
    (product: ProductItem, rawQty: string) => {
      const parsedQty = Number(rawQty);
      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
        setSaveError("Quantity must be greater than zero (e.g. 1 or 0.250).");
        qtyInputRef.current?.focus();
        qtyInputRef.current?.select();
        return;
      }

      const qtyMilli = Math.round(parsedQty * 1000);
      if (qtyMilli <= 0) {
        setSaveError("Quantity is too small (minimum 0.001).");
        return;
      }
      const normalizedQty = qtyMilli / 1000;

      setSaveError(null);
      setLastSavedMsg(null);

      setItems((prev) => {
        const existingIdx = prev.findIndex(
          (line) =>
            line.productId === product.id &&
            line.unitPricePaise === product.pricePaise &&
            line.productName === product.name,
        );
        if (existingIdx >= 0) {
          const updated = [...prev];
          const nextQtyMilli = Math.round((updated[existingIdx].quantity + normalizedQty) * 1000);
          updated[existingIdx] = {
            ...updated[existingIdx],
            quantity: nextQtyMilli / 1000,
          };
          return updated;
        }
        return [
          ...prev,
          {
            productId: product.id,
            productName: product.name,
            unit: product.unit,
            unitPricePaise: product.pricePaise,
            quantity: normalizedQty,
          },
        ];
      });

      setSearchQuery("");
      setSelectedProduct(null);
      setHighlightIdx(0);
      setQtyInput("1");
      searchInputRef.current?.focus();
    },
    [],
  );

  const handleSaveBill = useCallback(async () => {
    if (items.length === 0 || saveBusy) return;
    setSaveError(null);
    setSaveBusy(true);

    try {
      const result = await saveBill({
        clientBillId,
        paymentMode,
        items,
      });

      const savedRecord: BillRecord = {
        ...result.bill,
        cashierName: user.displayName,
        items:
          result.bill.items && result.bill.items.length > 0
            ? result.bill.items
            : items.map((it) => ({
                productId: it.productId,
                productName: it.productName,
                unit: it.unit,
                unitPricePaise: it.unitPricePaise,
                quantity: it.quantity.toFixed(3),
                lineTotalPaise: computeLineTotalPaise(it.quantity, it.unitPricePaise),
              })),
      };

      setItems([]);
      setClientBillId(createClientBillId());
      setLastSavedMsg(
        `Saved Bill #${savedRecord.billNumber} (${formatInr(savedRecord.totalPaise)} · ${savedRecord.paymentMode})`,
      );
      setReceiptModal({ bill: savedRecord, autoPrint });
      onBillSaved?.();
    } catch (err) {
      if (err instanceof BillSaveError) {
        setSaveError(err.message);
      } else {
        setSaveError(
          "Could not save bill. Your bill stays safely on screen and in localStorage — click Retry.",
        );
      }
    } finally {
      setSaveBusy(false);
    }
  }, [autoPrint, clientBillId, items, onBillSaved, paymentMode, saveBusy, user.displayName]);

  // Global keyboard shortcuts for fast counter billing
  useEffect(() => {
    function handleGlobalKeyDown(e: KeyboardEvent) {
      if (receiptModal) return;

      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === "F8") {
        e.preventDefault();
        setPaymentMode("CASH");
      } else if (e.key === "F9") {
        e.preventDefault();
        setPaymentMode("UPI");
      } else if (e.key === "F10" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) {
        e.preventDefault();
        void handleSaveBill();
      }
    }
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [handleSaveBill, receiptModal]);

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (matches.length > 0) {
        const nextIdx = (highlightIdx + 1) % matches.length;
        setHighlightIdx(nextIdx);
        setSelectedProduct(matches[nextIdx]);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (matches.length > 0) {
        const prevIdx = (highlightIdx - 1 + matches.length) % matches.length;
        setHighlightIdx(prevIdx);
        setSelectedProduct(matches[prevIdx]);
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const exactBarcode = activeProducts.find((p) => p.barcode?.toLowerCase() === q);
        if (exactBarcode) {
          addProductToBill(exactBarcode, qtyInput || "1");
          return;
        }
      }
      const chosen = selectedProduct ?? matches[highlightIdx] ?? matches[0];
      if (chosen) {
        setSelectedProduct(chosen);
        qtyInputRef.current?.focus();
        qtyInputRef.current?.select();
      }
    }
  }

  function handleQtyKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      const chosen = selectedProduct ?? matches[highlightIdx] ?? matches[0];
      if (chosen) {
        addProductToBill(chosen, qtyInput);
      }
    }
  }

  function updateItemQuantity(index: number, rawVal: string) {
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const qtyMilli = Math.round(parsed * 1000);
    if (qtyMilli <= 0) return;
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], quantity: qtyMilli / 1000 };
      return next;
    });
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
    searchInputRef.current?.focus();
  }

  function clearDraftBill() {
    setItems([]);
    setSaveError(null);
    setClientBillId(createClientBillId());
    clearPendingBillDraft();
    searchInputRef.current?.focus();
  }

  function toggleAutoPrint(checked: boolean) {
    setAutoPrint(checked);
    try {
      window.localStorage.setItem(AUTO_PRINT_KEY, checked ? "true" : "false");
    } catch {
      // Ignore
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 print:hidden">
        {/* Left: Item Search & Quick Pick */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Add Item</h2>
              <span className="text-xs text-slate-500">
                <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono">
                  F2
                </kbd>{" "}
                Search
              </span>
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="sr-only" htmlFor="bill-search">
                  Search by name or barcode
                </label>
                <input
                  id="bill-search"
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setHighlightIdx(0);
                    setSelectedProduct(null);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Scan barcode or type item name..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="w-28">
                <label className="sr-only" htmlFor="bill-qty">
                  Quantity
                </label>
                <input
                  id="bill-qty"
                  ref={qtyInputRef}
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  onKeyDown={handleQtyKeyDown}
                  placeholder="Qty"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono focus:border-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  const chosen = selectedProduct ?? matches[highlightIdx] ?? matches[0];
                  if (chosen) addProductToBill(chosen, qtyInput);
                }}
                className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Add
              </button>
            </div>

            {selectedProduct && (
              <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-900 flex justify-between">
                <span>
                  Selected: <strong>{selectedProduct.name}</strong> ({selectedProduct.unit})
                </span>
                <span className="font-mono font-semibold">
                  {formatInr(selectedProduct.pricePaise)} / {selectedProduct.unit}
                </span>
              </div>
            )}

            <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto rounded-lg border border-slate-200">
              {matches.length === 0 ? (
                <div className="p-4 text-sm text-slate-500 text-center">
                  No matching active products.
                </div>
              ) : (
                matches.map((product, idx) => {
                  const isHighlighted =
                    selectedProduct?.id === product.id ||
                    (!selectedProduct && idx === highlightIdx);
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => {
                        setSelectedProduct(product);
                        setHighlightIdx(idx);
                        qtyInputRef.current?.focus();
                        qtyInputRef.current?.select();
                      }}
                      onDoubleClick={() => addProductToBill(product, qtyInput || "1")}
                      className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors ${
                        isHighlighted ? "bg-blue-50" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {product.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          Unit: {product.unit}
                          {product.barcode ? ` · ${product.barcode}` : ""}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-sm font-mono font-semibold text-slate-900">
                          {formatInr(product.pricePaise)}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
            <p className="text-xs text-slate-500">
              Tip: Type name → <kbd className="font-mono">Enter</kbd> → enter weight (e.g.{" "}
              <code className="font-mono">0.250</code>) → <kbd className="font-mono">Enter</kbd>.
              Barcode + <kbd className="font-mono">Enter</kbd> adds immediately.
            </p>
          </div>
        </div>

        {/* Right: Current Bill & Checkout */}
        <div className="lg:col-span-7 space-y-4">
          {lastSavedMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between">
              <span className="font-medium">{lastSavedMsg}</span>
              <button
                type="button"
                onClick={() => setLastSavedMsg(null)}
                className="text-xs text-emerald-700 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {saveError && (
            <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900 space-y-2">
              <div className="font-semibold">Failed to save bill</div>
              <p>{saveError}</p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={saveBusy}
                  onClick={() => void handleSaveBill()}
                  className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {saveBusy ? "Retrying..." : "Retry Save (Same Bill ID)"}
                </button>
                <span className="text-xs font-mono text-red-700">
                  ID: {clientBillId.slice(0, 8)}...
                </span>
              </div>
            </div>
          )}

          <div className="rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Current Bill</h2>
                <p className="text-xs text-slate-500">
                  Draft auto-saved locally · {items.length} line(s)
                </p>
              </div>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={clearDraftBill}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Clear Bill
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Item</th>
                    <th className="px-3 py-2.5 w-28">Qty</th>
                    <th className="px-3 py-2.5 text-right">Rate</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="px-3 py-2.5 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-10 text-center text-slate-500">
                        Bill is empty. Search or scan an item on the left to begin.
                      </td>
                    </tr>
                  ) : (
                    items.map((item, idx) => {
                      const lineTotal = computeLineTotalPaise(item.quantity, item.unitPricePaise);
                      return (
                        <tr key={`${item.productId ?? "x"}-${item.productName}-${idx}`}>
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900">{item.productName}</div>
                            <div className="text-xs text-slate-500">per {item.unit}</div>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              defaultValue={item.quantity}
                              key={`${idx}-${item.quantity}`}
                              onBlur={(e) => updateItemQuantity(idx, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  updateItemQuantity(idx, (e.target as HTMLInputElement).value);
                                  searchInputRef.current?.focus();
                                }
                              }}
                              className="w-24 rounded border border-slate-300 px-2 py-1 text-sm font-mono focus:border-blue-600 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-700">
                            {formatInr(item.unitPricePaise)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                            {formatInr(lineTotal)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeItem(idx)}
                              aria-label={`Remove ${item.productName}`}
                              className="rounded px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Running Total & Payment Controls */}
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Running Total
                  </div>
                  <div className="text-3xl font-bold font-mono text-slate-900">
                    {formatInr(runningTotalPaise)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMode("CASH")}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold border ${
                      paymentMode === "CASH"
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Cash (F8)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode("UPI")}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold border ${
                      paymentMode === "UPI"
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    UPI (F9)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoPrint}
                    onChange={(e) => toggleAutoPrint(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Auto-print receipt after saving
                </label>

                <button
                  type="button"
                  disabled={items.length === 0 || saveBusy}
                  onClick={() => void handleSaveBill()}
                  className="rounded-lg bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saveBusy ? "Saving Bill..." : "Save & Print Bill (F10)"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {receiptModal && (
        <ThermalReceiptModal
          bill={receiptModal.bill}
          settings={settings}
          autoPrint={receiptModal.autoPrint}
          onClose={() => {
            setReceiptModal(null);
            searchInputRef.current?.focus();
          }}
        />
      )}
    </>
  );
}
