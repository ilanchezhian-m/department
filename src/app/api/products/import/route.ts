import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { buildCsv, parseCsv } from "@/lib/csv";
import { validateProductFields } from "@/lib/products/validation";

const SAMPLE_ROWS = [
  ["Toor Dal (Loose)", "", "kg", "165.00"],
  ["Sugar (Loose)", "", "kg", "46.00"],
  ["Parle-G Biscuit", "890100000109", "pcs", "10.00"],
  ["Toned Milk 500ml", "890100000110", "pack", "28.00"],
];

export async function GET() {
  const env = await getAppEnv();
  const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
  if ("error" in auth) return auth.error;

  const csv = buildCsv(["name", "barcode", "unit", "price"], SAMPLE_ROWS);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="sample-products.csv"',
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const body = (await request.json().catch(() => null)) as { csvText?: unknown } | null;
    const csvText = typeof body?.csvText === "string" ? body.csvText : "";
    if (!csvText.trim()) {
      return NextResponse.json({ error: "CSV file is empty." }, { status: 400 });
    }

    const rows = parseCsv(csvText);
    if (rows.length < 2) {
      return NextResponse.json(
        { error: "CSV must include a header row and at least one product row." },
        { status: 400 },
      );
    }

    const headers = rows[0].map((h) => h.toLowerCase());
    const nameIdx = headers.indexOf("name");
    const barcodeIdx = headers.indexOf("barcode");
    const unitIdx = headers.indexOf("unit");
    const priceIdx = headers.indexOf("price");

    if (nameIdx === -1 || unitIdx === -1 || priceIdx === -1) {
      return NextResponse.json(
        {
          error:
            "Missing required CSV headers. Required columns: name, unit, price (optional: barcode).",
        },
        { status: 400 },
      );
    }

    const sql = getDb(env.DATABASE_URL);
    const existingBarcodesRows = (await sql`
      SELECT barcode FROM products WHERE barcode IS NOT NULL AND barcode <> ''
    `) as Array<{ barcode: string }>;
    const existingBarcodes = new Set(existingBarcodesRows.map((r) => r.barcode));
    const seenCsvBarcodes = new Map<string, number>();

    const errors: Array<{ row: number; message: string }> = [];
    const validItems: Array<{
      name: string;
      barcode: string | null;
      unit: string;
      price_paise: number;
    }> = [];

    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      const rowNum = i + 1;
      const result = validateProductFields({
        name: cols[nameIdx] ?? "",
        barcode: barcodeIdx >= 0 ? (cols[barcodeIdx] ?? "") : "",
        unit: cols[unitIdx] ?? "",
        priceRupees: cols[priceIdx] ?? "",
      });

      if (!result.ok) {
        errors.push({ row: rowNum, message: result.error });
        continue;
      }

      const { name, barcode, unit, pricePaise } = result.data;
      if (barcode) {
        if (existingBarcodes.has(barcode)) {
          errors.push({
            row: rowNum,
            message: `Barcode "${barcode}" already exists in your product catalog.`,
          });
          continue;
        }
        const firstSeenRow = seenCsvBarcodes.get(barcode);
        if (firstSeenRow !== undefined) {
          errors.push({
            row: rowNum,
            message: `Duplicate barcode "${barcode}" in CSV (also on row ${firstSeenRow}).`,
          });
          continue;
        }
        seenCsvBarcodes.set(barcode, rowNum);
      }

      validItems.push({
        name,
        barcode,
        unit,
        price_paise: pricePaise,
      });
    }

    if (errors.length > 0) {
      return NextResponse.json(
        {
          error: `Found ${errors.length} error(s) in CSV. Fix the highlighted rows and re-upload.`,
          errors,
        },
        { status: 400 },
      );
    }

    const payload = JSON.stringify(validItems);
    const inserted = (await sql`
      INSERT INTO products (name, barcode, unit, price_paise, is_active, is_demo)
      SELECT x.name, NULLIF(x.barcode, ''), x.unit, x.price_paise, true, false
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        name TEXT,
        barcode TEXT,
        unit TEXT,
        price_paise INTEGER
      )
      RETURNING id
    `) as Array<{ id: number }>;

    return NextResponse.json(
      {
        ok: true,
        importedCount: inserted.length,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("CSV import error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import CSV." },
      { status: 500 },
    );
  }
}
