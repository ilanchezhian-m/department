import { NextRequest, NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { validateProductFields } from "@/lib/products/validation";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const env = await getAppEnv();
    const auth = await requireRole(env.AUTH_SECRET, ["admin"]);
    if ("error" in auth) return auth.error;

    const { id: rawId } = await params;
    const productId = Number(rawId);
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const sql = getDb(env.DATABASE_URL);
    const existingRows = (await sql`
      SELECT id, name, barcode, unit, price_paise, is_active, is_demo
      FROM products
      WHERE id = ${productId}
      LIMIT 1
    `) as Array<Record<string, unknown>>;

    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    // Allow toggling isActive independently or editing full product details
    const isActive =
      typeof body.isActive === "boolean" ? body.isActive : Boolean(existing.is_active);

    const hasFieldUpdates =
      body.name !== undefined ||
      body.barcode !== undefined ||
      body.unit !== undefined ||
      body.priceRupees !== undefined ||
      body.pricePaise !== undefined;

    let name = String(existing.name);
    let barcode = (existing.barcode as string | null) ?? null;
    let unit = String(existing.unit);
    let pricePaise = Number(existing.price_paise);

    if (hasFieldUpdates) {
      const validated = validateProductFields({
        name: body.name ?? existing.name,
        barcode: body.barcode !== undefined ? body.barcode : existing.barcode,
        unit: body.unit ?? existing.unit,
        priceRupees: body.priceRupees,
        pricePaise:
          body.priceRupees === undefined
            ? (body.pricePaise ?? existing.price_paise)
            : undefined,
      });

      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      name = validated.data.name;
      barcode = validated.data.barcode;
      unit = validated.data.unit;
      pricePaise = validated.data.pricePaise;
    }

    try {
      const updated = (await sql`
        UPDATE products
        SET
          name = ${name},
          barcode = ${barcode},
          unit = ${unit},
          price_paise = ${pricePaise},
          is_active = ${isActive},
          updated_at = now()
        WHERE id = ${productId}
        RETURNING id, name, barcode, unit, price_paise, is_active, is_demo, created_at, updated_at
      `) as Array<Record<string, unknown>>;

      const r = updated[0];
      return NextResponse.json({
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
      });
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
    console.error("Update product error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update product." },
      { status: 500 },
    );
  }
}
