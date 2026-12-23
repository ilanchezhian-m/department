import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { checkNeedsSetup, runInitialDatabaseSetup } from "@/lib/dbBootstrap";

function secretsEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function POST(request: NextRequest) {
  try {
    const env = await getAppEnv();
    const body = (await request.json().catch(() => null)) as { setupSecret?: unknown } | null;
    const setupSecret = typeof body?.setupSecret === "string" ? body.setupSecret.trim() : "";

    if (!setupSecret || !secretsEqual(setupSecret, env.AUTH_SECRET)) {
      return NextResponse.json(
        { error: "Invalid AUTH_SECRET. Enter the exact AUTH_SECRET set in Vercel." },
        { status: 403 },
      );
    }

    const needsSetup = await checkNeedsSetup(env.DATABASE_URL);
    if (!needsSetup) {
      return NextResponse.json(
        { error: "Database is already initialized." },
        { status: 409 },
      );
    }

    await runInitialDatabaseSetup(env.DATABASE_URL);
    return NextResponse.json({
      ok: true,
      message: "Database tables and default users (admin / cashier) created.",
    });
  } catch (err) {
    console.error("Database setup error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Database setup failed." },
      { status: 500 },
    );
  }
}
