import { getDb } from "@/lib/db";
import { DEMO_PRODUCTS } from "@/lib/demoProducts";

export async function seedDemoProducts(databaseUrl: string): Promise<number> {
  const sql = getDb(databaseUrl);
  const existingBarcodes = (await sql`
    SELECT barcode FROM products WHERE barcode IS NOT NULL AND barcode <> ''
  `) as Array<{ barcode: string }>;
  const existingNames = (await sql`
    SELECT lower(name) AS lname FROM products WHERE is_demo = true
  `) as Array<{ lname: string }>;

  const barcodeSet = new Set(existingBarcodes.map((r) => r.barcode));
  const demoNameSet = new Set(existingNames.map((r) => r.lname));

  const toInsert = DEMO_PRODUCTS.filter((item) => {
    if (demoNameSet.has(item.name.toLowerCase())) return false;
    if (item.barcode && barcodeSet.has(item.barcode)) return false;
    return true;
  });

  if (toInsert.length === 0) return 0;

  const payload = JSON.stringify(
    toInsert.map((item) => ({
      name: item.name,
      barcode: item.barcode,
      unit: item.unit,
      price_paise: item.pricePaise,
    })),
  );

  const inserted = (await sql`
    INSERT INTO products (name, barcode, unit, price_paise, is_active, is_demo)
    SELECT x.name, NULLIF(x.barcode, ''), x.unit, x.price_paise, true, true
    FROM jsonb_to_recordset(${payload}::jsonb) AS x(
      name TEXT,
      barcode TEXT,
      unit TEXT,
      price_paise INTEGER
    )
    RETURNING id
  `) as Array<{ id: number }>;

  return inserted.length;
}
