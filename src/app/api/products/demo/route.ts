import { NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { seedDemoProducts } from "@/lib/demoProductsServer";

export async function POST() {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const insertedCount = await seedDemoProducts(env.DATABASE_URL);
    return NextResponse.json({
      ok: true,
      insertedCount,
    });
  } catch (err) {
    console.error("Seed demo products error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load demo items." },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const sql = getDb(env.DATABASE_URL);
    const deleted = (await sql`
      DELETE FROM products
      WHERE is_demo = true
      RETURNING id
    `) as Array<{ id: number }>;

    return NextResponse.json({
      ok: true,
      removedCount: deleted.length,
    });
  } catch (err) {
    console.error("Remove demo products error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to remove demo items." },
      { status: 500 },
    );
  }
}
