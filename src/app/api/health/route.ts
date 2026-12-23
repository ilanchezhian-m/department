import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { checkNeedsSetup } from "@/lib/dbBootstrap";
import { getAppEnv } from "@/lib/env";

export async function GET() {
  const start = Date.now();
  try {
    const env = await getAppEnv();
    const sql = getDb(env.DATABASE_URL);
    await sql`SELECT 1 AS ok`;
    const needsSetup = await checkNeedsSetup(env.DATABASE_URL);
    return NextResponse.json({
      ok: true,
      dbOk: true,
      needsSetup,
      durationMs: Date.now() - start,
    });
  } catch (err) {
    console.error("Health check failed:", err);
    return NextResponse.json(
      {
        ok: false,
        dbOk: false,
        needsSetup: false,
        error: err instanceof Error ? err.message : "Database connection failed",
        durationMs: Date.now() - start,
      },
      { status: 500 },
    );
  }
}
