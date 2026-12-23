import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { neon } from "@neondatabase/serverless";

const scryptAsync = promisify(crypto.scrypt);

function loadLocalEnvFiles() {
  for (const filename of [".env.local", ".env", ".dev.vars"]) {
    const filePath = path.join(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;

    const content = fs.readFileSync(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIndex = line.indexOf("=");
      if (eqIndex === -1) continue;
      const key = line.slice(0, eqIndex).trim();
      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  }
}

async function hashPassword(password) {
  const N = 16384;
  const r = 8;
  const p = 1;
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await scryptAsync(password, salt, 32, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt}$${Buffer.from(derived).toString("hex")}`;
}

async function main() {
  loadLocalEnvFiles();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error(
      "ERROR: DATABASE_URL is missing. Add it to .env.local (or .dev.vars) or your environment.",
    );
    process.exit(1);
  }

  const sql = neon(databaseUrl);

  const schemaPath = path.join(process.cwd(), "db", "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");

  // Split statements safely on semicolon + newline for neon HTTP execution
  const statements = schemaSql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);

  console.log(`Applying ${statements.length} schema statements to Neon Postgres...`);
  for (const stmt of statements) {
    await sql.query(stmt);
  }

  await sql`
    INSERT INTO shop_settings (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING
  `;

  const adminPassword = process.env.ADMIN_INIT_PASSWORD || "admin1234";
  const cashierPassword = process.env.CASHIER_INIT_PASSWORD || "cashier1234";

  const adminHash = await hashPassword(adminPassword);
  const cashierHash = await hashPassword(cashierPassword);

  await sql`
    INSERT INTO users (username, display_name, role, password_hash)
    VALUES ('admin', 'Shop Admin', 'admin', ${adminHash})
    ON CONFLICT (username) DO NOTHING
  `;

  await sql`
    INSERT INTO users (username, display_name, role, password_hash)
    VALUES ('cashier', 'Counter Cashier', 'cashier', ${cashierHash})
    ON CONFLICT (username) DO NOTHING
  `;

  console.log("Database schema and initial users are ready.");
  console.log("Default logins (if newly created):");
  console.log("  admin   / admin1234   (role: admin)");
  console.log("  cashier / cashier1234 (role: cashier)");
  console.log("Change default passwords before real shop use.");
}

main().catch((err) => {
  console.error("Database setup failed:", err);
  process.exit(1);
});
