import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { validateProductFields } from "@/lib/products/validation";

export async function GET(request: NextRequest) {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin", "cashier"]);
    if ("error" in auth) return auth.error;

    const includeInactive =
      auth.user.role === "admin" && request.nextUrl.searchParams.get("includeInactive") === "1";

    const sql = getDb(env.DATABASE_URL);
    const rows = includeInactive
      ? await sql`
          SELECT id, name, barcode, unit, price_paise, is_active, is_demo, created_at, updated_at
          FROM products
          ORDER BY is_active DESC, lower(name) ASC
        `
      : await sql`
          SELECT id, name, barcode, unit, price_paise, is_active, is_demo, created_at, updated_at
          FROM products
          WHERE is_active = true
          ORDER BY lower(name) ASC
        `;

    return NextResponse.json({
      products: rows.map((r) => ({
        id: r.id,
        name: r.name,
        barcode: r.barcode,
        unit: r.unit,
        pricePaise: r.price_paise,
        isActive: r.is_active,
        isDemo: r.is_demo,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  } catch (err) {
    console.error("List products error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load products." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const validated = validateProductFields({
      name: body.name,
      barcode: body.barcode,
      unit: body.unit,
      priceRupees: body.priceRupees,
      pricePaise: body.pricePaise,
    });

    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const { name, barcode, unit, pricePaise } = validated.data;
    const sql = getDb(env.DATABASE_URL);

    try {
      const inserted = (await sql`
        INSERT INTO products (name, barcode, unit, price_paise, is_active, is_demo)
        VALUES (${name}, ${barcode}, ${unit}, ${pricePaise}, true, false)
        RETURNING id, name, barcode, unit, price_paise, is_active, is_demo, created_at, updated_at
      `) as Array<Record<string, unknown>>;

      const r = inserted[0];
      return NextResponse.json(
        {
          product: {
            id: r.id,
            name: r.name,
            barcode: r.barcode,
            unit: r.unit,
            pricePaise: r.price_paise,
            isActive: r.is_active,
            isDemo: r.is_demo,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          },
        },
        { status: 201 },
      );
    } catch (dbErr) {
      const msg = dbErr instanceof Error ? dbErr.message : "";
      if (msg.includes("products_barcode_unique") || msg.includes("duplicate key")) {
        return NextResponse.json(
          { error: `Barcode "${barcode}" is already assigned to another product.` },
          { status: 409 },
        );
      }
      throw dbErr;
    }
  } catch (err) {
    console.error("Create product error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create product." },
      { status: 500 },
    );
  }
}
