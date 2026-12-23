"use client";

import { useMemo, useState } from "react";
import { ALLOWED_UNITS } from "@/lib/demoProducts";
import { formatInr, paiseToRupeesString } from "@/lib/money";
import type { ProductItem } from "@/types/shop";

interface AdminProductsScreenProps {
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
}

export function AdminProductsScreen({
  products,
  onRefreshProducts,
}: AdminProductsScreenProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  // Add item state
  const [newName, setNewName] = useState("");
  const [newBarcode, setNewBarcode] = useState("");
  const [newUnit, setNewUnit] = useState<string>("pcs");
  const [newPrice, setNewPrice] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  // Edit item state
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editBarcode, setEditBarcode] = useState("");
  const [editUnit, setEditUnit] = useState("pcs");
  const [editPrice, setEditPrice] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // CSV import state
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvMessage, setCsvMessage] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [csvRowErrors, setCsvRowErrors] = useState<Array<{ row: number; message: string }>>([]);

  // Demo data state
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoMsg, setDemoMsg] = useState<string | null>(null);

  const demoCount = useMemo(() => products.filter((p) => p.isDemo).length, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === "ACTIVE" && !p.isActive) return false;
      if (statusFilter === "INACTIVE" && p.isActive) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, search, statusFilter]);

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setAddSuccess(null);
    setAddBusy(true);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          barcode: newBarcode,
          unit: newUnit,
          priceRupees: newPrice,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setAddError(data.error || "Failed to add product.");
        return;
      }
      setNewName("");
      setNewBarcode("");
      setNewPrice("");
      setAddSuccess("Product added.");
      await onRefreshProducts();
    } catch {
      setAddError("Network error while adding product.");
    } finally {
      setAddBusy(false);
    }
  }

  function startEditing(product: ProductItem) {
    setEditing(product);
    setEditName(product.name);
    setEditBarcode(product.barcode ?? "");
    setEditUnit(product.unit);
    setEditPrice(paiseToRupeesString(product.pricePaise));
    setEditError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEditBusy(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/products/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          barcode: editBarcode,
          unit: editUnit,
          priceRupees: editPrice,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setEditError(data.error || "Failed to save changes.");
        return;
      }
      setEditing(null);
      await onRefreshProducts();
    } catch {
      setEditError("Network error while updating product.");
    } finally {
      setEditBusy(false);
    }
  }

  async function handleToggleActive(product: ProductItem) {
    await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !product.isActive }),
    });
    await onRefreshProducts();
  }

  async function handleCsvFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvBusy(true);
    setCsvError(null);
    setCsvMessage(null);
    setCsvRowErrors([]);

    try {
      const csvText = await file.text();
      const res = await fetch("/api/products/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        importedCount?: number;
        error?: string;
        errors?: Array<{ row: number; message: string }>;
      };
      if (!res.ok) {
        setCsvError(data.error || "CSV import failed.");
        setCsvRowErrors(data.errors ?? []);
        return;
      }
      setCsvMessage(`Imported ${data.importedCount ?? 0} product(s) successfully.`);
      await onRefreshProducts();
    } catch {
      setCsvError("Failed to upload CSV file.");
    } finally {
      setCsvBusy(false);
      e.target.value = "";
    }
  }

  async function handleLoadDemo() {
    setDemoBusy(true);
    setDemoMsg(null);
    try {
      const res = await fetch("/api/products/demo", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        insertedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setDemoMsg(data.error || "Failed to load demo items.");
        return;
      }
      setDemoMsg(`Loaded ${data.insertedCount ?? 0} demo grocery items.`);
      await onRefreshProducts();
    } finally {
      setDemoBusy(false);
    }
  }

  async function handleRemoveDemo() {
    if (!window.confirm("Remove all demo grocery items? Real items and past bills are kept.")) {
      return;
    }
    setDemoBusy(true);
    setDemoMsg(null);
    try {
      const res = await fetch("/api/products/demo", { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as {
        removedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setDemoMsg(data.error || "Failed to remove demo items.");
        return;
      }
      setDemoMsg(`Removed ${data.removedCount ?? 0} demo item(s).`);
      await onRefreshProducts();
    } finally {
      setDemoBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Grid: Manual Add + CSV Import + Demo Data */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleAddProduct}
          className="lg:col-span-6 rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-3"
        >
          <h2 className="text-base font-semibold text-slate-900">Add Product Manually</h2>
          {addError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {addError}
            </div>
          )}
          {addSuccess && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {addSuccess}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Item Name *
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Toor Dal (Loose)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Barcode (optional)
              </label>
              <input
                type="text"
                value={newBarcode}
                onChange={(e) => setNewBarcode(e.target.value)}
                placeholder="Scan or leave blank"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Unit *</label>
                <select
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {ALLOWED_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Price (₹) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  placeholder="45.00"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
          <button
            type="submit"
            disabled={addBusy}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {addBusy ? "Adding..." : "Add Product"}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-5">
          {/* CSV Import */}
          <div className="rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">Import Products from CSV</h2>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch("/api/products/import");
                  if (!res.ok) return;
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "sample-products.csv";
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                }}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Download Sample CSV
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Columns: <code className="font-mono">name,barcode,unit,price</code> (price in rupees,
              e.g. <code className="font-mono">46.00</code>). Allowed units:{" "}
              <code className="font-mono">{ALLOWED_UNITS.join(", ")}</code>.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={csvBusy}
              onChange={handleCsvFileChange}
              className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
            />
            {csvMessage && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                {csvMessage}
              </div>
            )}
            {csvError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 space-y-1">
                <div className="font-semibold">{csvError}</div>
                {csvRowErrors.length > 0 && (
                  <ul className="list-disc pl-5 text-xs space-y-0.5 max-h-32 overflow-y-auto">
                    {csvRowErrors.map((err, i) => (
                      <li key={i}>
                        Row {err.row}: {err.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Demo Data */}
          <div className="rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Demo Grocery Items</h2>
                <p className="text-xs text-slate-600">
                  Currently loaded demo items: <strong>{demoCount}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={demoBusy}
                  onClick={handleLoadDemo}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Load 20 Demo Items
                </button>
                {demoCount > 0 && (
                  <button
                    type="button"
                    disabled={demoBusy}
                    onClick={handleRemoveDemo}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    Remove Demo Items ({demoCount})
                  </button>
                )}
              </div>
            </div>
            {demoMsg && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                {demoMsg}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Product Catalog Table */}
      <div className="rounded-xl bg-white p-5 shadow-sm border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">
            Product Catalog ({filteredProducts.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter name or barcode..."
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            />
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
              }
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All Items</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Deactivated Only</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5">Name</th>
                <th className="px-3 py-2.5">Barcode</th>
                <th className="px-3 py-2.5">Unit</th>
                <th className="px-3 py-2.5 text-right">Price</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                    No products found.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => (
                  <tr key={p.id} className={!p.isActive ? "bg-slate-50 text-slate-500" : ""}>
                    <td className="px-3 py-2.5 font-medium">
                      {p.name}
                      {p.isDemo && (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800">
                          Demo
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">{p.barcode || "—"}</td>
                    <td className="px-3 py-2.5">{p.unit}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold">
                      {formatInr(p.pricePaise)}
                    </td>
                    <td className="px-3 py-2.5">
                      {p.isActive ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEditing(p)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(p)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {p.isActive ? "Deactivate" : "Reactivate"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">Edit Product</h3>
            {editError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {editError}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Name *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Barcode (optional)
                </label>
                <input
                  type="text"
                  value={editBarcode}
                  onChange={(e) => setEditBarcode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unit *</label>
                  <select
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {ALLOWED_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {editBusy ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
