import { cookies } from "next/headers";

export type UserRole = "admin" | "cashier";

export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  exp: number;
}

export const SESSION_COOKIE_NAME = "shop_session";
const SESSION_TTL_SECONDS = 60 * 60 * 14; // 14 hours (one shop shift)

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(
  user: Omit<SessionUser, "exp">,
  authSecret: string,
): Promise<{ token: string; maxAge: number }> {
  const payload: SessionUser = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(authSecret);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(signature));

  return {
    token: `${payloadB64}.${sigB64}`,
    maxAge: SESSION_TTL_SECONDS,
  };
}

export async function verifySessionToken(
  token: string,
  authSecret: string,
): Promise<SessionUser | null> {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  try {
    const key = await importHmacKey(authSecret);
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes as BufferSource,
      encoder.encode(payloadB64),
    );
    if (!valid) return null;

    const parsed = JSON.parse(decoder.decode(fromBase64Url(payloadB64))) as SessionUser;
    if (!parsed || typeof parsed.id !== "number" || typeof parsed.exp !== "number") {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (parsed.role !== "admin" && parsed.role !== "cashier") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getSessionUser(authSecret: string): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token, authSecret);
}

export async function requireRole(
  authSecret: string,
  allowedRoles: UserRole[],
): Promise<{ user: SessionUser } | { error: Response }> {
  const user = await getSessionUser(authSecret);
  if (!user) {
    return {
      error: Response.json({ error: "Authentication required." }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(user.role)) {
    return {
      error: Response.json({ error: "Forbidden for your role." }, { status: 403 }),
    };
  }
  return { user };
}
