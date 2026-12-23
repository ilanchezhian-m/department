"use client";

import { useCallback, useEffect, useState } from "react";
import type { AuthUser, ProductItem, ShopSettings } from "@/types/shop";
import { AdminProductsScreen } from "./AdminProductsScreen";
import { AdminReportsScreen } from "./AdminReportsScreen";
import { AdminSettingsScreen } from "./AdminSettingsScreen";
import { BillingScreen } from "./BillingScreen";
import { BillsHistoryScreen } from "./BillsHistoryScreen";

type AppTab = "billing" | "bills" | "products" | "reports" | "settings";

const DEFAULT_SETTINGS: ShopSettings = {
  shopName: "My Departmental Shop",
  address: "",
  phone: "",
  receiptFooter: "Thank you! Visit again.",
  receiptWidthMm: 80,
  lastBackupAt: null,
  needsBackupToday: true,
};

export function ShopApp() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [setupSecret, setSetupSecret] = useState("");
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupMsg, setSetupMsg] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>("billing");
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SETTINGS);
  const [dataError, setDataError] = useState<string | null>(null);

  const refreshProducts = useCallback(async (role?: string) => {
    const isAdmin = (role ?? user?.role) === "admin";
    const res = await fetch(`/api/products${isAdmin ? "?includeInactive=1" : ""}`);
    if (!res.ok) throw new Error("Failed to load products");
    const data = (await res.json()) as { products: ProductItem[] };
    setProducts(data.products ?? []);
  }, [user?.role]);

  const refreshSettings = useCallback(async () => {
    const res = await fetch("/api/settings");
    if (!res.ok) throw new Error("Failed to load shop settings");
    const data = (await res.json()) as { settings: ShopSettings };
    setSettings(data.settings ?? DEFAULT_SETTINGS);
  }, []);

  const loadWorkspaceData = useCallback(
    async (loggedInUser: AuthUser) => {
      setDataError(null);
      try {
        await Promise.all([
          refreshProducts(loggedInUser.role),
          refreshSettings(),
        ]);
      } catch {
        setDataError("Could not load shop catalog or settings. Check your internet connection.");
      }
    },
    [refreshProducts, refreshSettings],
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/auth/me").then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { user?: AuthUser };
        return data.user ?? null;
      }),
      fetch("/api/health").then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          needsSetup?: boolean;
        };
        return data;
      }),
    ])
      .then(async ([u, health]) => {
        if (!active) return;
        setNeedsSetup(Boolean(health.needsSetup));
        setUser(u);
        if (u) {
          await loadWorkspaceData(u);
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });

    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  async function handleInitialSetup(e: React.FormEvent) {
    e.preventDefault();
    setSetupError(null);
    setSetupMsg(null);
    setSetupBusy(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupSecret }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setSetupError(data.error || "Database initialization failed.");
        return;
      }
      setNeedsSetup(false);
      setSetupSecret("");
      setSetupMsg(data.message || "Database ready! Sign in with admin / admin1234 or cashier / cashier1234.");
    } catch {
      setSetupError("Network error while initializing database.");
    } finally {
      setSetupBusy(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setLoginError(data.error || "Invalid username or password.");
        return;
      }
      setUser(data.user);
      setPassword("");
      setActiveTab("billing");
      await loadWorkspaceData(data.user);
    } catch {
      setLoginError("Network error while signing in.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    setProducts([]);
    setActiveTab("billing");
  }

  async function handleQuickBackup(kind: "products" | "bills") {
    const url = kind === "products" ? "/api/backups/products" : "/api/backups/bills";
    const res = await fetch(url);
    if (!res.ok) return;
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

    await refreshSettings();
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600 text-sm">
        Loading Shop Billing...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-slate-900">Shop Billing</h1>
            <p className="text-sm text-slate-600">Sign in as Admin or Cashier</p>
          </div>

          {setupMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {setupMsg}
            </div>
          )}

          {needsSetup && (
            <form
              onSubmit={handleInitialSetup}
              className="rounded-xl border border-amber-300 bg-amber-50 p-5 shadow-sm space-y-3"
            >
              <h2 className="text-sm font-semibold text-amber-950">
                First-Time Database Setup Required
              </h2>
              <p className="text-xs text-amber-900">
                Enter your <code className="font-mono">AUTH_SECRET</code> to create tables,
                accounts, and 20 demo grocery items.
              </p>
              {setupError && (
                <div className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
                  {setupError}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="password"
                  required
                  value={setupSecret}
                  onChange={(e) => setSetupSecret(e.target.value)}
                  placeholder="AUTH_SECRET"
                  className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={setupBusy}
                  className="rounded-lg bg-amber-700 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {setupBusy ? "Setup..." : "Initialize"}
                </button>
              </div>
            </form>
          )}

          <form
            onSubmit={handleLogin}
            className="rounded-xl bg-white p-6 shadow-sm border border-slate-200 space-y-4"
          >
            {loginError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {loginError}
              </div>
            )}

            <div>
              <label htmlFor="login-username" className="block text-sm font-medium text-slate-700">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin or cashier"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {loginBusy ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AppTab; label: string; adminOnly?: boolean }> = [
    { id: "billing", label: "Billing" },
    { id: "bills", label: "Bills & Reprint" },
    { id: "products", label: "Products", adminOnly: true },
    { id: "reports", label: "Reports & Backups", adminOnly: true },
    { id: "settings", label: "Settings", adminOnly: true },
  ];

  const visibleTabs = tabs.filter((t) => !t.adminOnly || user.role === "admin");

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 print:bg-white">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 print:hidden">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <div>
              <div className="text-base font-bold text-slate-900 leading-tight">
                {settings.shopName}
              </div>
              <div className="text-xs text-slate-500">
                {user.displayName} ({user.role.toUpperCase()})
              </div>
            </div>

            <nav className="flex flex-wrap gap-1.5 ml-2">
              {visibleTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? "bg-blue-600 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-6 space-y-5 print:p-0 print:max-w-none">
        {/* Daily Backup Reminder Banner for Admin */}
        {user.role === "admin" && settings.needsBackupToday && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="text-sm text-amber-950">
              <strong>Daily Backup Reminder:</strong> No CSV backup has been downloaded today.
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleQuickBackup("products")}
                className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                Backup Products CSV
              </button>
              <button
                type="button"
                onClick={() => void handleQuickBackup("bills")}
                className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Backup Bills CSV
              </button>
            </div>
          </div>
        )}

        {dataError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center justify-between print:hidden">
            <span>{dataError}</span>
            <button
              type="button"
              onClick={() => void loadWorkspaceData(user)}
              className="rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white"
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === "billing" && (
          <BillingScreen
            user={user}
            products={products}
            settings={settings}
          />
        )}

        {activeTab === "bills" && (
          <BillsHistoryScreen
            user={user}
            settings={settings}
          />
        )}

        {activeTab === "products" && user.role === "admin" && (
          <AdminProductsScreen
            products={products}
            onRefreshProducts={() => refreshProducts("admin")}
          />
        )}

        {activeTab === "reports" && user.role === "admin" && (
          <AdminReportsScreen
            settings={settings}
            onRefreshSettings={refreshSettings}
          />
        )}

        {activeTab === "settings" && user.role === "admin" && (
          <AdminSettingsScreen
            settings={settings}
            onRefreshSettings={refreshSettings}
          />
        )}
      </main>
    </div>
  );
}
