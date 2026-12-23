import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";

export async function POST(request: NextRequest) {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const body = (await request.json().catch(() => null)) as
      | { targetUsername?: unknown; newPassword?: unknown }
      | null;

    const targetUsername =
      typeof body?.targetUsername === "string" ? body.targetUsername.trim().toLowerCase() : "";
    const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

    if (targetUsername !== "admin" && targetUsername !== "cashier") {
      return NextResponse.json(
        { error: "Target user must be 'admin' or 'cashier'." },
        { status: 400 },
      );
    }

    if (newPassword.length < 6 || newPassword.length > 100) {
      return NextResponse.json(
        { error: "New password must be 6 to 100 characters." },
        { status: 400 },
      );
    }

    const passwordHash = await hashPassword(newPassword);
    const sql = getDb(env.DATABASE_URL);
    await sql`
      UPDATE users
      SET password_hash = ${passwordHash}
      WHERE lower(username) = ${targetUsername}
    `;

    return NextResponse.json({
      ok: true,
      message: `Password updated for ${targetUsername}.`,
    });
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update password." },
      { status: 500 },
    );
  }
}
