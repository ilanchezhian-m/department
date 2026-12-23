import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { getIstDateString } from "@/lib/date";

export async function GET(request: NextRequest) {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const rawDate = (request.nextUrl.searchParams.get("date") || "").trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getIstDateString();

    const sql = getDb(env.DATABASE_URL);
    const rows = (await sql`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN total_paise ELSE 0 END), 0)::bigint AS completed_total_paise,
        COALESCE(SUM(CASE WHEN status = 'COMPLETED' AND payment_mode = 'CASH' THEN total_paise ELSE 0 END), 0)::bigint AS cash_total_paise,
        COALESCE(SUM(CASE WHEN status = 'COMPLETED' AND payment_mode = 'UPI' THEN total_paise ELSE 0 END), 0)::bigint AS upi_total_paise,
        COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_count,
        COUNT(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled_count,
        COALESCE(SUM(CASE WHEN status = 'CANCELLED' THEN total_paise ELSE 0 END), 0)::bigint AS cancelled_total_paise
      FROM bills
      WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = ${date}::date
    `) as Array<Record<string, unknown>>;

    const r = rows[0];
    return NextResponse.json({
      summary: {
        date,
        completedTotalPaise: Number(r.completed_total_paise ?? 0),
        cashTotalPaise: Number(r.cash_total_paise ?? 0),
        upiTotalPaise: Number(r.upi_total_paise ?? 0),
        completedCount: Number(r.completed_count ?? 0),
        cancelledCount: Number(r.cancelled_count ?? 0),
        cancelledTotalPaise: Number(r.cancelled_total_paise ?? 0),
      },
    });
  } catch (err) {
    console.error("Daily report error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load daily report." },
      { status: 500 },
    );
  }
}
