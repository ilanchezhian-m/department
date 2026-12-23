import { ALLOWED_UNITS } from "@/lib/demoProducts";
import { parseRupeesToPaise } from "@/lib/money";

export interface ValidatedProductInput {
  name: string;
  barcode: string | null;
  unit: string;
  pricePaise: number;
}

export function validateProductFields(input: {
  name?: unknown;
  barcode?: unknown;
  unit?: unknown;
  priceRupees?: unknown;
  pricePaise?: unknown;
}): { ok: true; data: ValidatedProductInput } | { ok: false; error: string } {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) {
    return { ok: false, error: "Product name is required." };
  }
  if (name.length > 120) {
    return { ok: false, error: "Product name must be 120 characters or fewer." };
  }

  const rawBarcode =
    input.barcode === null || input.barcode === undefined
      ? ""
      : typeof input.barcode === "string"
        ? input.barcode.trim()
        : String(input.barcode).trim();
  if (rawBarcode.length > 64) {
    return { ok: false, error: "Barcode must be 64 characters or fewer." };
  }
  const barcode = rawBarcode === "" ? null : rawBarcode;

  const unit = typeof input.unit === "string" ? input.unit.trim().toLowerCase() : "";
  if (!ALLOWED_UNITS.includes(unit as (typeof ALLOWED_UNITS)[number])) {
    return {
      ok: false,
      error: `Unit must be one of: ${ALLOWED_UNITS.join(", ")}.`,
    };
  }

  let pricePaise: number | null = null;
  if (input.pricePaise !== undefined && input.pricePaise !== null) {
    const p = Number(input.pricePaise);
    if (Number.isInteger(p) && p >= 0) {
      pricePaise = p;
    }
  } else if (input.priceRupees !== undefined && input.priceRupees !== null) {
    pricePaise = parseRupeesToPaise(
      typeof input.priceRupees === "number" ? input.priceRupees : String(input.priceRupees),
    );
  }

  if (pricePaise === null) {
    return { ok: false, error: "Price must be a valid non-negative amount (max 2 decimals)." };
  }

  return {
    ok: true,
    data: { name, barcode, unit, pricePaise },
  };
}
