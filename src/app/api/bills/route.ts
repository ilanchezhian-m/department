import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { requireRole } from "@/lib/auth/session";
import { saveBillInDb, ValidationError } from "@/lib/billing/saveBillServer";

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
