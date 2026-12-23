import { NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { buildCsv } from "@/lib/csv";
import { getIstDateString } from "@/lib/date";
import { paiseToRupeesString } from "@/lib/money";

export async function GET() {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const sql = getDb(env.DATABASE_URL);
    const rows = (await sql`
      SELECT id, name, barcode, unit, price_paise, is_active, is_demo, created_at
      FROM products
      ORDER BY id ASC
    `) as Array<{
      id: number;
      name: string;
      barcode: string | null;
      unit: string;
      price_paise: number;
      is_active: boolean;
      is_demo: boolean;
      created_at: string;
    }>;

    await sql`
      UPDATE shop_settings
      SET last_backup_at = now(), updated_at = now()
      WHERE id = 1
    `;

    const csv = buildCsv(
      ["id", "name", "barcode", "unit", "price_rupees", "price_paise", "is_active", "is_demo", "created_at"],
      rows.map((r) => [
        r.id,
        r.name,
        r.barcode ?? "",
        r.unit,
        paiseToRupeesString(r.price_paise),
        r.price_paise,
        r.is_active ? "true" : "false",
        r.is_demo ? "true" : "false",
        r.created_at,
      ]),
    );

    const filename = `products-${getIstDateString()}.csv`;
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Backup products error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to export products CSV." },
      { status: 500 },
    );
  }
}
