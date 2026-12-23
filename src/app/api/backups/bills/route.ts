import { NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { buildCsv } from "@/lib/csv";
import { formatIstDateTime, getIstDateString } from "@/lib/date";
import { paiseToRupeesString } from "@/lib/money";

export async function GET() {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const sql = getDb(env.DATABASE_URL);
    const rows = (await sql`
      SELECT
        b.bill_number,
        b.created_at,
        b.status,
        b.payment_mode,
        b.total_paise,
        b.cancel_reason,
        u.username AS cashier_username,
        bi.product_name,
        bi.unit,
        bi.unit_price_paise,
        bi.quantity::text AS quantity,
        bi.line_total_paise
      FROM bills b
      JOIN users u ON u.id = b.created_by
      JOIN bill_items bi ON bi.bill_id = b.id
      ORDER BY b.bill_number ASC, bi.id ASC
    `) as Array<{
      bill_number: number;
      created_at: string;
      status: string;
      payment_mode: string;
      total_paise: number;
      cancel_reason: string | null;
      cashier_username: string;
      product_name: string;
      unit: string;
      unit_price_paise: number;
      quantity: string;
      line_total_paise: number;
    }>;

    await sql`
      UPDATE shop_settings
      SET last_backup_at = now(), updated_at = now()
      WHERE id = 1
    `;

    const csv = buildCsv(
      [
        "bill_number",
        "date_ist",
        "status",
        "payment_mode",
        "bill_total_rupees",
        "cancel_reason",
        "cashier",
        "product_name",
        "unit",
        "unit_price_rupees",
        "quantity",
        "line_total_rupees",
      ],
      rows.map((r) => [
        r.bill_number,
        formatIstDateTime(r.created_at),
        r.status,
        r.payment_mode,
        paiseToRupeesString(r.total_paise),
        r.cancel_reason ?? "",
        r.cashier_username,
        r.product_name,
        r.unit,
        paiseToRupeesString(r.unit_price_paise),
        r.quantity,
        paiseToRupeesString(r.line_total_paise),
      ]),
    );

    const filename = `bills-${getIstDateString()}.csv`;
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Backup bills error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to export bills CSV." },
      { status: 500 },
    );
  }
}
