import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { saveBillInDb, ValidationError } from "@/lib/billing/saveBillServer";

export async function GET(request: NextRequest) {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin", "cashier"]);
    if ("error" in auth) return auth.error;

    const params = request.nextUrl.searchParams;
    const rawQuery = (params.get("q") || "").trim().replace(/^#/, "");
    const date = (params.get("date") || "").trim();
    const from = (params.get("from") || "").trim();
    const to = (params.get("to") || "").trim();
    const paymentMode = (params.get("paymentMode") || "ALL").trim().toUpperCase();
    const status = (params.get("status") || "ALL").trim().toUpperCase();
    const rawLimit = Number(params.get("limit") || 100);
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 300) : 100;

    const conditions: string[] = [];
    const values: Array<string | number> = [];

    if (rawQuery) {
      if (/^\d+$/.test(rawQuery)) {
        values.push(Number(rawQuery));
        const numIdx = values.length;
        values.push(`%${rawQuery}%`);
        const likeIdx = values.length;
        conditions.push(
          `(b.bill_number = $${numIdx} OR EXISTS (SELECT 1 FROM bill_items bi2 WHERE bi2.bill_id = b.id AND bi2.product_name ILIKE $${likeIdx}))`,
        );
      } else {
        values.push(`%${rawQuery}%`);
        const likeIdx = values.length;
        conditions.push(
          `EXISTS (SELECT 1 FROM bill_items bi2 WHERE bi2.bill_id = b.id AND bi2.product_name ILIKE $${likeIdx})`,
        );
      }
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      values.push(date);
      conditions.push(`(b.created_at AT TIME ZONE 'Asia/Kolkata')::date = $${values.length}::date`);
    } else {
      if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
        values.push(from);
        conditions.push(
          `(b.created_at AT TIME ZONE 'Asia/Kolkata')::date >= $${values.length}::date`,
        );
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        values.push(to);
        conditions.push(
          `(b.created_at AT TIME ZONE 'Asia/Kolkata')::date <= $${values.length}::date`,
        );
      }
    }

    if (paymentMode === "CASH" || paymentMode === "UPI") {
      values.push(paymentMode);
      conditions.push(`b.payment_mode = $${values.length}`);
    }

    if (status === "COMPLETED" || status === "CANCELLED") {
      values.push(status);
      conditions.push(`b.status = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    values.push(limit);
    const limitParam = `$${values.length}`;

    const sql = getDb(env.DATABASE_URL);
    const query = `
      SELECT
        b.id,
        b.bill_number,
        b.client_bill_id,
        b.payment_mode,
        b.total_paise,
        b.status,
        b.cancel_reason,
        b.cancelled_at,
        b.created_at,
        u.display_name AS cashier_name,
        cu.display_name AS cancelled_by_name,
        COALESCE(
          json_agg(
            json_build_object(
              'productId', bi.product_id,
              'productName', bi.product_name,
              'unit', bi.unit,
              'unitPricePaise', bi.unit_price_paise,
              'quantity', bi.quantity::text,
              'lineTotalPaise', bi.line_total_paise
            )
            ORDER BY bi.id ASC
          ) FILTER (WHERE bi.id IS NOT NULL),
          '[]'::json
        ) AS items
      FROM bills b
      JOIN users u ON u.id = b.created_by
      LEFT JOIN users cu ON cu.id = b.cancelled_by
      LEFT JOIN bill_items bi ON bi.bill_id = b.id
      ${whereClause}
      GROUP BY b.id, u.display_name, cu.display_name
      ORDER BY b.bill_number DESC
      LIMIT ${limitParam}
    `;

    const rows = (await sql.query(query, values)) as Array<Record<string, unknown>>;

    return NextResponse.json({
      bills: rows.map((r) => ({
        id: r.id,
        billNumber: r.bill_number,
        clientBillId: r.client_bill_id,
        paymentMode: r.payment_mode,
        totalPaise: r.total_paise,
        status: r.status,
        cancelReason: r.cancel_reason,
        cancelledAt: r.cancelled_at,
        createdAt: r.created_at,
        cashierName: r.cashier_name,
        cancelledByName: r.cancelled_by_name,
        items: r.items,
      })),
    });
  } catch (err) {
    console.error("List bills error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load bills." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin", "cashier"]);
    if ("error" in auth) {
      return auth.error;
    }

    const body = await request.json().catch(() => null);
    const result = await saveBillInDb({
      databaseUrl: env.DATABASE_URL,
      userId: auth.user.id,
      payload: body,
    });

    return NextResponse.json(
      {
        ...result,
        serverDurationMs: Date.now() - startedAt,
      },
      { status: result.wasDuplicate ? 200 : 201 },
    );
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Save bill error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save bill." },
      { status: 500 },
    );
  }
}
