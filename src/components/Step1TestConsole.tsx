"use client";

import { useEffect, useState } from "react";
import {
  BillSaveError,
  createClientBillId,
  loadPendingBillDraft,
  saveBill,
} from "@/lib/billing/saveBill";
import {
  formatPaiseToInr,
  type BillLineInput,
  type PaymentMode,
  type SavedBill,
} from "@/lib/billing/types";

interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: "admin" | "cashier";
}

const TEST_ITEMS: BillLineInput[] = [
  {
    productId: null,
    productName: "Sugar (Step 1 Test)",
    unit: "kg",
    unitPricePaise: 5000, // ₹50.00 / kg
    quantity: 0.25, // 0.250 kg -> ₹12.50
  },
];

export function Step1TestConsole() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [setupSecret, setSetupSecret] = useState("");
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupMessage, setSetupMessage] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginDurationMs, setLoginDurationMs] = useState<number | null>(null);

  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [pendingClientBillId, setPendingClientBillId] = useState<string | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    bill: SavedBill;
    wasDuplicate: boolean;
    serverDurationMs?: number;
  } | null>(null);

  const [healthStatus, setHealthStatus] = useState<string | null>(null);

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
          ok?: boolean;
          needsSetup?: boolean;
          durationMs?: number;
          error?: string;
        };
        return { ok: res.ok, ...data };
      }),
    ])
      .then(([u, health]) => {
        if (!active) return;
        setUser(u);
        if (health.needsSetup) {
          setNeedsSetup(true);
        }
        if (health.ok) {
          setHealthStatus(`DB OK (${health.durationMs ?? 0} ms)`);
        } else if (health.error) {
          setHealthStatus(`DB Error: ${health.error}`);
        }
        const draft = loadPendingBillDraft();
        if (draft) {
          setPendingClientBillId(draft.clientBillId);
          setPaymentMode(draft.paymentMode);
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
  }, []);

  async function handleInitialSetup(e: React.FormEvent) {
    e.preventDefault();
    setSetupError(null);
    setSetupMessage(null);
    setSetupBusy(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupSecret }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setSetupError(data.error || `Setup failed (${res.status})`);
        return;
      }
      setNeedsSetup(false);
      setSetupSecret("");
      setSetupMessage(
        data.message || "Database initialized! Sign in with admin / admin1234 or cashier / cashier1234.",
      );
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
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
        serverDurationMs?: number;
      };
      if (!res.ok || !data.user) {
        setLoginError(data.error || `Login failed (${res.status})`);
        return;
      }
      setUser(data.user);
      setLoginDurationMs(data.serverDurationMs ?? null);
      setPassword("");
    } catch {
      setLoginError("Network error while signing in.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    setLoginDurationMs(null);
  }

  async function handleSaveTestBill(clientBillIdOverride?: string) {
    setSaveError(null);
    setSaveBusy(true);

    const clientBillId = clientBillIdOverride || pendingClientBillId || createClientBillId();
    setPendingClientBillId(clientBillId);

    try {
      const result = await saveBill({
        clientBillId,
        paymentMode,
        items: TEST_ITEMS,
      });
      setLastResult(result);
      setPendingClientBillId(null);
    } catch (err) {
      if (err instanceof BillSaveError) {
        setSaveError(err.message);
      } else {
        setSaveError("Unexpected error while saving test bill.");
      }
    } finally {
      setSaveBusy(false);
    }
  }

  async function handleHealthCheck() {
    setHealthStatus("Checking...");
    try {
      const res = await fetch("/api/health");
      const data = (await res.json()) as {
        ok: boolean;
        dbOk: boolean;
        needsSetup?: boolean;
        durationMs?: number;
        error?: string;
      };
      if (res.ok && data.ok) {
        setNeedsSetup(Boolean(data.needsSetup));
        setHealthStatus(`DB OK (${data.durationMs ?? 0} ms)`);
      } else {
        setHealthStatus(`DB Error: ${data.error || res.status}`);
      }
    } catch {
      setHealthStatus("Network error calling /api/health");
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 p-6">
      <div className="mx-auto max-w-xl space-y-6">
        <header className="rounded-xl bg-white p-5 shadow-sm border border-slate-200 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Shop Billing — Step 1 Login &amp; Bill Save Test
            </h1>
            <p className="text-sm text-slate-600">
              Verifies scrypt login, role session, Neon Postgres, and atomic bill save.
            </p>
          </div>
          <button
            type="button"
            onClick={handleHealthCheck}
            className="shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Check DB
          </button>
        </header>

        {healthStatus && (
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700">
            Health: <span className="font-mono font-medium">{healthStatus}</span>
          </div>
        )}

        {setupMessage && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {setupMessage}
          </div>
        )}

        {needsSetup && (
          <form
            onSubmit={handleInitialSetup}
            className="rounded-xl border border-amber-300 bg-amber-50 p-5 shadow-sm space-y-3"
          >
            <h2 className="text-base font-semibold text-amber-950">
              First-Time Database Setup Required
            </h2>
            <p className="text-sm text-amber-900">
              Neon is connected, but the tables have not been created yet. Paste the{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">
                AUTH_SECRET
              </code>{" "}
              you configured in Vercel to initialize the schema and default accounts once.
            </p>
            {setupError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {setupError}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="password"
                value={setupSecret}
                onChange={(e) => setSetupSecret(e.target.value)}
                placeholder="Paste AUTH_SECRET"
                required
                className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={setupBusy}
                className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
              >
                {setupBusy ? "Initializing..." : "Initialize DB"}
              </button>
            </div>
          </form>
        )}

        {checkingAuth ? (
          <div className="rounded-xl bg-white p-6 shadow-sm border border-slate-200 text-sm text-slate-600">
            Checking session...
          </div>
        ) : !user ? (
          <form
            onSubmit={handleLogin}
            className="rounded-xl bg-white p-6 shadow-sm border border-slate-200 space-y-4"
          >
            <h2 className="text-lg font-semibold">Sign In</h2>

            {loginError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {loginError}
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="username" className="block text-sm font-medium text-slate-700">
                Username
              </label>
              <input
                id="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin or cashier"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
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
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl bg-white p-5 shadow-sm border border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Signed in as</p>
                <p className="text-base font-semibold">
                  {user.displayName}{" "}
                  <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium uppercase text-slate-700 border border-slate-200">
                    {user.role}
                  </span>
                </p>
                {loginDurationMs !== null && (
                  <p className="mt-1 text-xs text-slate-500">
                    Login API wall time: {loginDurationMs} ms
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Sign Out
              </button>
            </div>

            <div className="rounded-xl bg-white p-6 shadow-sm border border-slate-200 space-y-4">
              <h2 className="text-lg font-semibold">Test Bill Save</h2>
              <div className="rounded-lg bg-slate-50 p-3 text-sm border border-slate-200">
                <div className="flex justify-between font-medium">
                  <span>Sugar (Step 1 Test) — 0.250 kg × ₹50.00</span>
                  <span>₹12.50</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-slate-700">Payment:</span>
                {(["CASH", "UPI"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium border ${
                      paymentMode === mode
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              {saveError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 space-y-2">
                  <p>{saveError}</p>
                  {pendingClientBillId && (
                    <button
                      type="button"
                      disabled={saveBusy}
                      onClick={() => handleSaveTestBill(pendingClientBillId)}
                      className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      Retry Pending Bill ({pendingClientBillId.slice(0, 8)}...)
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={saveBusy}
                  onClick={() => handleSaveTestBill()}
                  className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saveBusy ? "Saving..." : "Save 1 Test Bill (₹12.50)"}
                </button>

                {lastResult && (
                  <button
                    type="button"
                    disabled={saveBusy}
                    onClick={() => handleSaveTestBill(lastResult.bill.clientBillId)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Test Duplicate Retry (Same ID)
                  </button>
                )}
              </div>

              {lastResult && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-1">
                  <p className="font-semibold">
                    {lastResult.wasDuplicate
                      ? "Duplicate retry caught safely — returned existing bill!"
                      : "Bill saved successfully!"}
                  </p>
                  <p>
                    Bill Number: <span className="font-mono font-bold">#{lastResult.bill.billNumber}</span>
                  </p>
                  <p>
                    Total: <span className="font-mono">{formatPaiseToInr(lastResult.bill.totalPaise)}</span> (
                    {lastResult.bill.totalPaise} paise) · Mode: {lastResult.bill.paymentMode}
                  </p>
                  <p className="text-xs text-emerald-700 font-mono">
                    clientBillId: {lastResult.bill.clientBillId}
                    {lastResult.serverDurationMs !== undefined
                      ? ` · Server wall time: ${lastResult.serverDurationMs} ms`
                      : ""}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
