"use client";

import { useEffect } from "react";
import { formatIstDateTime } from "@/lib/date";
import { formatInr } from "@/lib/money";
import type { BillRecord, ShopSettings } from "@/types/shop";

interface ThermalReceiptModalProps {
  bill: BillRecord;
  settings: ShopSettings;
  autoPrint?: boolean;
  onClose: () => void;
}

export function ThermalReceiptModal({
  bill,
  settings,
  autoPrint = false,
  onClose,
}: ThermalReceiptModalProps) {
  useEffect(() => {
    if (autoPrint) {
      const timer = setTimeout(() => {
        window.print();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [autoPrint]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const widthClass = settings.receiptWidthMm === 58 ? "w-[54mm] text-[11px]" : "w-[74mm] text-[12px]";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0 print:block">
      <div className="max-h-[92vh] overflow-y-auto rounded-xl bg-white p-5 shadow-xl print:max-h-none print:overflow-visible print:rounded-none print:p-0 print:shadow-none">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-200 pb-3 print:hidden">
          <h3 className="text-base font-semibold text-slate-900">
            Receipt Preview ({settings.receiptWidthMm} mm)
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Close (Esc)
            </button>
          </div>
        </div>

        {/* Printable Thermal Receipt */}
        <div
          id="thermal-receipt"
          className={`${widthClass} mx-auto font-mono text-black leading-snug bg-white p-2 border border-dashed border-slate-300 print:border-none print:p-0 print:mx-0`}
        >
          <div className="text-center space-y-0.5">
            <div className="text-[1.15em] font-bold uppercase tracking-tight">
              {settings.shopName}
            </div>
            {settings.address && <div className="whitespace-pre-line">{settings.address}</div>}
            {settings.phone && <div>Ph: {settings.phone}</div>}
          </div>

          <div className="my-2 border-t border-dashed border-black" />

          <div className="space-y-0.5">
            <div className="flex justify-between">
              <span>Bill No:</span>
              <span className="font-bold">#{bill.billNumber}</span>
            </div>
            <div className="flex justify-between">
              <span>Date:</span>
              <span>{formatIstDateTime(bill.createdAt)}</span>
            </div>
            {bill.cashierName && (
              <div className="flex justify-between">
                <span>Cashier:</span>
                <span>{bill.cashierName}</span>
              </div>
            )}
          </div>

          {bill.status === "CANCELLED" && (
            <div className="my-2 border border-black p-1 text-center font-bold">
              *** CANCELLED BILL ***
              {bill.cancelReason ? <div className="text-[0.9em] font-normal">{bill.cancelReason}</div> : null}
            </div>
          )}

          <div className="my-2 border-t border-dashed border-black" />

          <div className="space-y-1.5">
            <div className="flex justify-between font-bold border-b border-dashed border-black pb-0.5">
              <span>Item</span>
              <span>Amt</span>
            </div>
            {bill.items.map((item, idx) => (
              <div key={`${item.productName}-${idx}`} className="space-y-0.5">
                <div className="font-semibold break-words">{item.productName}</div>
                <div className="flex justify-between text-[0.92em]">
                  <span>
                    {Number(item.quantity).toString()} {item.unit} × {formatInr(item.unitPricePaise)}
                  </span>
                  <span className="font-semibold">{formatInr(item.lineTotalPaise)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="my-2 border-t border-dashed border-black" />

          <div className="flex justify-between text-[1.15em] font-bold">
            <span>TOTAL</span>
            <span>{formatInr(bill.totalPaise)}</span>
          </div>
          <div className="flex justify-between mt-0.5">
            <span>Paid by:</span>
            <span className="font-semibold">{bill.paymentMode}</span>
          </div>

          {settings.receiptFooter && (
            <>
              <div className="my-2 border-t border-dashed border-black" />
              <div className="text-center whitespace-pre-line">{settings.receiptFooter}</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
