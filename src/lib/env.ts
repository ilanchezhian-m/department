export interface AppEnv {
  DATABASE_URL: string;
  AUTH_SECRET: string;
}

// CLOUDFLARE SWITCH (when migrating to Cloudflare Workers + OpenNext):
// Restore `import { getCloudflareContext } from "@opennextjs/cloudflare";`
// and read `(await getCloudflareContext({ async: true })).env` before falling back to `process.env`.
export async function getAppEnv(): Promise<AppEnv> {
  const databaseUrl = process.env.DATABASE_URL || "";
  const authSecret = process.env.AUTH_SECRET || "";

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured.");
  }
  if (!authSecret || authSecret.length < 16) {
    throw new Error("AUTH_SECRET is not configured (must be at least 16 characters).");
  }

  return {
    DATABASE_URL: databaseUrl,
    AUTH_SECRET: authSecret,
  };
}
