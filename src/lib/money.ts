/**
 * Parse a rupees input (e.g. "45", "45.5", "45.50") into integer paise without floating-point drift.
 */
export function parseRupeesToPaise(input: string | number): number | null {
  const raw = typeof input === "number" ? input.toString() : input.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    return null;
  }
  const [rupeesPart, paisePart = ""] = raw.split(".");
  const rupees = Number(rupeesPart);
  const paise = Number(paisePart.padEnd(2, "0"));
  const total = rupees * 100 + paise;
  if (!Number.isSafeInteger(total) || total < 0) {
    return null;
  }
  return total;
}

export function paiseToRupeesString(paise: number): string {
  return (paise / 100).toFixed(2);
}

export function formatInr(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}
