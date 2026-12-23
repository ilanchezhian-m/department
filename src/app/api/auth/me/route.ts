import { NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getSessionUser } from "@/lib/auth/session";

export async function GET() {
  try {
    const env = await getAppEnv();
    const user = await getSessionUser(env.AUTH_SECRET);
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }
    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Session check error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Session check failed." },
      { status: 500 },
    );
  }
}
