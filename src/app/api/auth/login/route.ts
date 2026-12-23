import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  type UserRole,
} from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  try {
    const body = (await request.json().catch(() => null)) as
      | { username?: unknown; password?: unknown }
      | null;

    const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required." },
        { status: 400 },
      );
    }

    const env = await getAppEnv();
    const sql = getDb(env.DATABASE_URL);

    const rows = (await sql`
      SELECT id, username, display_name, role, password_hash, is_active
      FROM users
      WHERE lower(username) = ${username}
      LIMIT 1
    `) as Array<{
      id: number;
      username: string;
      display_name: string;
      role: UserRole;
      password_hash: string;
      is_active: boolean;
    }>;

    const user = rows[0];
    if (!user || !user.is_active) {
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }

    const passwordOk = await verifyPassword(password, user.password_hash);
    if (!passwordOk) {
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }

    const { token, maxAge } = await createSessionToken(
      {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        role: user.role,
      },
      env.AUTH_SECRET,
    );

    const response = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        role: user.role,
      },
      serverDurationMs: Date.now() - startedAt,
    });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge,
    });

    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed." },
      { status: 500 },
    );
  }
}
