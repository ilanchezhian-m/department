"use client";

import { useEffect, useState } from "react";
import { formatIstDateTime, getIstDateString } from "@/lib/date";
import { formatInr } from "@/lib/money";
import type { DailySummary, ShopSettings } from "@/types/shop";

interface AdminReportsScreenProps {
  settings: ShopSettings;
  onRefreshSettings: () => Promise<void>;
}

export function AdminReportsScreen({
  settings,
  onRefreshSettings,
}: AdminReportsScreenProps) {
  const [date, setDate] = useState<string>(() => getIstDateString());
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/reports/daily?date=${encodeURIComponent(date)}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          summary?: DailySummary;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.summary) {
          setError(data.error || "Failed to load daily report.");
          return;
        }
        setError(null);
        setSummary(data.summary);
      })
      .catch(() => {
        if (active) setError("Network error while loading daily report.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date]);

  async function handleDownloadBackup(kind: "products" | "bills") {
    setBackupNotice(null);
    const url = kind === "products" ? "/api/backups/products" : "/api/backups/bills";
    const res = await fetch(url);
    if (!res.ok) {
      setBackupNotice(`Failed to download ${kind} CSV.`);
      return;
    }
    const blob = await res.blob();
    const disposition = res.headers.get("Content-Disposition") || "";
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match?.[1] || `${kind}-backup.csv`;

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);

    setBackupNotice(`Downloaded ${filename}.`);
    await onRefreshSettings();
  }

  return (
    <div className="space-y-6">
      {/* Daily Sales Summary */}
      <div className="rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Daily Sales Summary</h2>
            <p className="text-xs text-slate-500">
              Cancelled bills are excluded from sales totals.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="report-date" className="text-sm font-medium text-slate-700">
              Date (IST):
            </label>
            <input
              id="report-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading || !summary ? (
          <div className="py-6 text-sm text-slate-500">Loading daily summary...</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-xs font-medium uppercase text-emerald-800">Net Sales</div>
              <div className="mt-1 text-2xl font-bold font-mono text-emerald-950">
                {formatInr(summary.completedTotalPaise)}
              </div>
              <div className="mt-1 text-xs text-emerald-800">
                {summary.completedCount} completed bill(s)
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase text-slate-600">Cash Sales</div>
              <div className="mt-1 text-2xl font-bold font-mono text-slate-900">
                {formatInr(summary.cashTotalPaise)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase text-slate-600">UPI Sales</div>
              <div className="mt-1 text-2xl font-bold font-mono text-slate-900">
                {formatInr(summary.upiTotalPaise)}
              </div>
            </div>

            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <div className="text-xs font-medium uppercase text-red-800">Cancelled Bills</div>
              <div className="mt-1 text-2xl font-bold font-mono text-red-900">
                {summary.cancelledCount}
              </div>
              <div className="mt-1 text-xs text-red-800">
                Value: {formatInr(summary.cancelledTotalPaise)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CSV Backups */}
      <div className="rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">CSV Backups</h2>
            <p className="text-xs text-slate-600">
              Last backup:{" "}
              <strong>
                {settings.lastBackupAt
                  ? formatIstDateTime(settings.lastBackupAt)
                  : "Never taken"}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleDownloadBackup("products")}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Download Products CSV
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadBackup("bills")}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Download Bills CSV
            </button>
          </div>
        </div>

        {backupNotice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {backupNotice}
          </div>
        )}
      </div>
    </div>
  );
}
