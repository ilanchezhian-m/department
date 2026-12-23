import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { getIstDateString } from "@/lib/date";

function formatSettingsRow(row: Record<string, unknown>) {
  const lastBackupAt = row.last_backup_at ? String(row.last_backup_at) : null;
  const todayIst = getIstDateString();
  const lastBackupIst = lastBackupAt ? getIstDateString(new Date(lastBackupAt)) : null;

  return {
    shopName: String(row.shop_name),
    address: String(row.address ?? ""),
    phone: String(row.phone ?? ""),
    receiptFooter: String(row.receipt_footer ?? ""),
    receiptWidthMm: Number(row.receipt_width_mm) === 58 ? 58 : 80,
    lastBackupAt,
    needsBackupToday: lastBackupIst !== todayIst,
  };
}

export async function GET() {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin", "cashier"]);
    if ("error" in auth) return auth.error;

    const sql = getDb(env.DATABASE_URL);
    await sql`INSERT INTO shop_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`;

    const rows = (await sql`
      SELECT shop_name, address, phone, receipt_footer, receipt_width_mm, last_backup_at
      FROM shop_settings
      WHERE id = 1
      LIMIT 1
    `) as Array<Record<string, unknown>>;

    return NextResponse.json({ settings: formatSettingsRow(rows[0]) });
  } catch (err) {
    console.error("Get settings error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load settings." },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const shopName = typeof body.shopName === "string" ? body.shopName.trim() : "";
    const address = typeof body.address === "string" ? body.address.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const receiptFooter = typeof body.receiptFooter === "string" ? body.receiptFooter.trim() : "";
    const receiptWidthMm = Number(body.receiptWidthMm);

    if (!shopName || shopName.length > 100) {
      return NextResponse.json(
        { error: "Shop name is required (max 100 characters)." },
        { status: 400 },
      );
    }
    if (receiptWidthMm !== 58 && receiptWidthMm !== 80) {
      return NextResponse.json(
        { error: "Receipt width must be 58 or 80 mm." },
        { status: 400 },
      );
    }

    const sql = getDb(env.DATABASE_URL);
    const updated = (await sql`
      UPDATE shop_settings
      SET
        shop_name = ${shopName},
        address = ${address},
        phone = ${phone},
        receipt_footer = ${receiptFooter},
        receipt_width_mm = ${receiptWidthMm},
        updated_at = now()
      WHERE id = 1
      RETURNING shop_name, address, phone, receipt_footer, receipt_width_mm, last_backup_at
    `) as Array<Record<string, unknown>>;

    return NextResponse.json({ settings: formatSettingsRow(updated[0]) });
  } catch (err) {
    console.error("Update settings error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings." },
      { status: 500 },
    );
  }
}
