"use client";

import { useState } from "react";
import type { ShopSettings } from "@/types/shop";

interface AdminSettingsScreenProps {
  settings: ShopSettings;
  onRefreshSettings: () => Promise<void>;
}

export function AdminSettingsScreen({
  settings,
  onRefreshSettings,
}: AdminSettingsScreenProps) {
  const [shopName, setShopName] = useState(settings.shopName);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [receiptWidthMm, setReceiptWidthMm] = useState<58 | 80>(settings.receiptWidthMm);

  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [targetUsername, setTargetUsername] = useState<"admin" | "cashier">("cashier");
  const [newPassword, setNewPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaveBusy(true);
    setSaveMsg(null);
    setSaveError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopName,
          address,
          phone,
          receiptFooter,
          receiptWidthMm,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSaveError(data.error || "Failed to update settings.");
        return;
      }
      setSaveMsg("Shop and thermal printer settings saved.");
      await onRefreshSettings();
    } catch {
      setSaveError("Network error while saving settings.");
    } finally {
      setSaveBusy(false);
    }
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwBusy(true);
    setPwMsg(null);
    setPwError(null);
    try {
      const res = await fetch("/api/admin/users/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUsername, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setPwError(data.error || "Failed to update password.");
        return;
      }
      setNewPassword("");
      setPwMsg(data.message || "Password updated.");
    } catch {
      setPwError("Network error while updating password.");
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSaveSettings}
        className="lg:col-span-7 rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-4"
      >
        <h2 className="text-lg font-semibold text-slate-900">Shop &amp; Thermal Receipt Settings</h2>
        {saveError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {saveError}
          </div>
        )}
        {saveMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {saveMsg}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Shop Name *</label>
          <input
            type="text"
            required
            maxLength={100}
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Address</label>
          <textarea
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, Area, City"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="e.g. 98765 43210"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Receipt Footer</label>
          <input
            type="text"
            value={receiptFooter}
            onChange={(e) => setReceiptFooter(e.target.value)}
            placeholder="Thank you! Visit again."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-700 mb-2">
            Thermal Paper Width
          </span>
          <div className="flex gap-3">
            {([58, 80] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setReceiptWidthMm(w)}
                className={`rounded-lg border px-4 py-2 text-sm font-semibold ${
                  receiptWidthMm === w
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {w} mm
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saveBusy}
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {saveBusy ? "Saving..." : "Save Settings"}
        </button>
      </form>

      <form
        onSubmit={handleUpdatePassword}
        className="lg:col-span-5 rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-4 h-fit"
      >
        <h2 className="text-lg font-semibold text-slate-900">Change Login Passwords</h2>
        <p className="text-xs text-slate-600">
          Replace the default passwords (<code className="font-mono">admin1234</code> /{" "}
          <code className="font-mono">cashier1234</code>) before real shop use.
        </p>

        {pwError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {pwError}
          </div>
        )}
        {pwMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {pwMsg}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Account</label>
          <select
            value={targetUsername}
            onChange={(e) => setTargetUsername(e.target.value as "admin" | "cashier")}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          >
            <option value="cashier">cashier (Billing &amp; Reprint)</option>
            <option value="admin">admin (Full Access)</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            New Password (min 6 characters)
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={pwBusy}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {pwBusy ? "Updating..." : "Update Password"}
        </button>
      </form>
    </div>
  );
}
