import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const { id: rawId } = await params;
    const billId = Number(rawId);
    if (!Number.isInteger(billId) || billId <= 0) {
      return NextResponse.json({ error: "Invalid bill id." }, { status: 400 });
    }

    const body = (await request.json().catch(() => null)) as { reason?: unknown } | null;
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 2 || reason.length > 250) {
      return NextResponse.json(
        { error: "Cancellation reason is required (2 to 250 characters)." },
        { status: 400 },
      );
    }

    const sql = getDb(env.DATABASE_URL);
    const existing = (await sql`
      SELECT id, status FROM bills WHERE id = ${billId} LIMIT 1
    `) as Array<{ id: number; status: string }>;

    if (!existing[0]) {
      return NextResponse.json({ error: "Bill not found." }, { status: 404 });
    }
    if (existing[0].status === "CANCELLED") {
      return NextResponse.json({ error: "Bill is already cancelled." }, { status: 409 });
    }

    const updated = (await sql`
      UPDATE bills
      SET
        status = 'CANCELLED',
        cancel_reason = ${reason},
        cancelled_by = ${auth.user.id},
        cancelled_at = now()
      WHERE id = ${billId} AND status = 'COMPLETED'
      RETURNING id, bill_number, status, cancel_reason, cancelled_at
    `) as Array<Record<string, unknown>>;

    if (!updated[0]) {
      return NextResponse.json({ error: "Could not cancel bill." }, { status: 409 });
    }

    return NextResponse.json({
      ok: true,
      bill: {
        id: updated[0].id,
        billNumber: updated[0].bill_number,
        status: updated[0].status,
        cancelReason: updated[0].cancel_reason,
        cancelledAt: updated[0].cancelled_at,
      },
    });
  } catch (err) {
    console.error("Cancel bill error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to cancel bill." },
      { status: 500 },
    );
  }
}
