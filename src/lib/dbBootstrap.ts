import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { seedDemoProducts } from "@/lib/demoProductsServer";

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'cashier')),
    password_hash TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS shop_settings (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    shop_name TEXT NOT NULL DEFAULT 'My Departmental Shop',
    address TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    receipt_footer TEXT NOT NULL DEFAULT 'Thank you! Visit again.',
    receipt_width_mm INTEGER NOT NULL DEFAULT 80 CHECK (receipt_width_mm IN (58, 80)),
    next_bill_number INTEGER NOT NULL DEFAULT 1 CHECK (next_bill_number >= 1),
    last_backup_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    barcode TEXT,
    unit TEXT NOT NULL DEFAULT 'pcs',
    price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_demo BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS products_barcode_unique
    ON products (barcode)
    WHERE barcode IS NOT NULL AND barcode <> ''`,
  `CREATE INDEX IF NOT EXISTS products_active_name_idx
    ON products (is_active, lower(name))`,
  `CREATE TABLE IF NOT EXISTS bills (
    id SERIAL PRIMARY KEY,
    bill_number INTEGER NOT NULL UNIQUE,
    client_bill_id UUID NOT NULL UNIQUE,
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('CASH', 'UPI')),
    total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
    status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'CANCELLED')),
    cancel_reason TEXT,
    cancelled_by INTEGER REFERENCES users(id),
    cancelled_at TIMESTAMPTZ,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS bills_created_at_idx
    ON bills (created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS bill_items (
    id SERIAL PRIMARY KEY,
    bill_id INTEGER NOT NULL REFERENCES bills(id),
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    unit TEXT NOT NULL,
    unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0),
    quantity NUMERIC(10, 3) NOT NULL CHECK (quantity > 0),
    line_total_paise INTEGER NOT NULL CHECK (line_total_paise >= 0)
  )`,
  `CREATE INDEX IF NOT EXISTS bill_items_bill_id_idx
    ON bill_items (bill_id)`,
];

export async function checkNeedsSetup(databaseUrl: string): Promise<boolean> {
  const sql = getDb(databaseUrl);
  const regRows = (await sql`SELECT to_regclass('public.users')::text AS tbl`) as Array<{
    tbl: string | null;
  }>;
  if (!regRows[0]?.tbl) {
    return true;
  }
  const countRows = (await sql`SELECT count(*)::int AS cnt FROM users`) as Array<{ cnt: number }>;
  return (countRows[0]?.cnt ?? 0) === 0;
}

export async function runInitialDatabaseSetup(databaseUrl: string): Promise<void> {
  const sql = getDb(databaseUrl);

  for (const stmt of SCHEMA_STATEMENTS) {
    await sql.query(stmt);
  }

  await sql`
    INSERT INTO shop_settings (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING
  `;

  const adminHash = await hashPassword("admin1234");
  const cashierHash = await hashPassword("cashier1234");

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

  const prodCount = (await sql`SELECT count(*)::int AS cnt FROM products`) as Array<{ cnt: number }>;
  if ((prodCount[0]?.cnt ?? 0) === 0) {
    await seedDemoProducts(databaseUrl);
  }
}
