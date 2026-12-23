import { getDb } from "@/lib/db";
import {
  computeLineTotalPaise,
  type PaymentMode,
  type SaveBillPayload,
  type SaveBillResult,
} from "./types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

interface NormalizedLine {
  product_id: number | null;
  product_name: string;
  unit: string;
  unit_price_paise: number;
  quantity: string;
  line_total_paise: number;
}

export function validateSaveBillPayload(input: unknown): {
  clientBillId: string;
  paymentMode: PaymentMode;
  lines: NormalizedLine[];
  totalPaise: number;
} {
  if (!input || typeof input !== "object") {
    throw new ValidationError("Invalid request body.");
  }

  const body = input as Partial<SaveBillPayload>;
  if (typeof body.clientBillId !== "string" || !UUID_REGEX.test(body.clientBillId)) {
    throw new ValidationError("Valid clientBillId (UUID) is required.");
  }

  if (body.paymentMode !== "CASH" && body.paymentMode !== "UPI") {
    throw new ValidationError("paymentMode must be CASH or UPI.");
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new ValidationError("Bill must contain at least one item.");
  }

  const lines: NormalizedLine[] = [];
  let totalPaise = 0;

  for (let i = 0; i < body.items.length; i++) {
    const item = body.items[i];
    if (!item || typeof item !== "object") {
      throw new ValidationError(`Item #${i + 1} is invalid.`);
    }

    const productName = typeof item.productName === "string" ? item.productName.trim() : "";
    const unit = typeof item.unit === "string" ? item.unit.trim() : "";
    if (!productName || !unit) {
      throw new ValidationError(`Item #${i + 1} must have a productName and unit.`);
    }

    const unitPricePaise = Number(item.unitPricePaise);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(unitPricePaise) || unitPricePaise < 0) {
      throw new ValidationError(`Item #${i + 1} unitPricePaise must be a non-negative integer.`);
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new ValidationError(`Item #${i + 1} quantity must be greater than zero.`);
    }

    const qtyMilli = Math.round(quantity * 1000);
    if (qtyMilli <= 0) {
      throw new ValidationError(`Item #${i + 1} quantity is too small.`);
    }

    const lineTotalPaise = computeLineTotalPaise(qtyMilli / 1000, unitPricePaise);
    totalPaise += lineTotalPaise;

    const productId =
      item.productId === null || item.productId === undefined
        ? null
        : Number.isInteger(item.productId) && item.productId > 0
          ? item.productId
          : null;

    lines.push({
      product_id: productId,
      product_name: productName,
      unit,
      unit_price_paise: unitPricePaise,
      quantity: (qtyMilli / 1000).toFixed(3),
      line_total_paise: lineTotalPaise,
    });
  }

  return {
    clientBillId: body.clientBillId,
    paymentMode: body.paymentMode,
    lines,
    totalPaise,
  };
}

export async function saveBillInDb(params: {
  databaseUrl: string;
  userId: number;
  payload: unknown;
}): Promise<SaveBillResult> {
  const { clientBillId, paymentMode, lines, totalPaise } = validateSaveBillPayload(params.payload);
  const sql = getDb(params.databaseUrl);
  const itemsJson = JSON.stringify(lines);

  const results = await sql.transaction((txn) => [
    txn`SELECT next_bill_number FROM shop_settings WHERE id = 1 FOR UPDATE`,
    txn`
      WITH existing AS (
        SELECT id, bill_number, client_bill_id, payment_mode, total_paise, status, created_at
        FROM bills
        WHERE client_bill_id = ${clientBillId}::uuid
      ),
      bumped AS (
        UPDATE shop_settings
        SET next_bill_number = next_bill_number + 1, updated_at = now()
        WHERE id = 1 AND NOT EXISTS (SELECT 1 FROM existing)
        RETURNING next_bill_number - 1 AS bill_number
      ),
      inserted_bill AS (
        INSERT INTO bills (bill_number, client_bill_id, payment_mode, total_paise, created_by)
        SELECT b.bill_number, ${clientBillId}::uuid, ${paymentMode}, ${totalPaise}, ${params.userId}
        FROM bumped b
        RETURNING id, bill_number, client_bill_id, payment_mode, total_paise, status, created_at
      ),
      inserted_items AS (
        INSERT INTO bill_items (
          bill_id,
          product_id,
          product_name,
          unit,
          unit_price_paise,
          quantity,
          line_total_paise
        )
        SELECT
          ib.id,
          item.product_id,
          item.product_name,
          item.unit,
          item.unit_price_paise,
          item.quantity,
          item.line_total_paise
        FROM inserted_bill ib
        CROSS JOIN jsonb_to_recordset(${itemsJson}::jsonb) AS item(
          product_id INTEGER,
          product_name TEXT,
          unit TEXT,
          unit_price_paise INTEGER,
          quantity NUMERIC(10, 3),
          line_total_paise INTEGER
        )
        RETURNING id
      )
      SELECT
        COALESCE((SELECT id FROM inserted_bill), (SELECT id FROM existing)) AS id,
        COALESCE((SELECT bill_number FROM inserted_bill), (SELECT bill_number FROM existing)) AS bill_number,
        COALESCE((SELECT client_bill_id FROM inserted_bill), (SELECT client_bill_id FROM existing)) AS client_bill_id,
        COALESCE((SELECT payment_mode FROM inserted_bill), (SELECT payment_mode FROM existing)) AS payment_mode,
        COALESCE((SELECT total_paise FROM inserted_bill), (SELECT total_paise FROM existing)) AS total_paise,
        COALESCE((SELECT status FROM inserted_bill), (SELECT status FROM existing)) AS status,
        COALESCE((SELECT created_at FROM inserted_bill), (SELECT created_at FROM existing)) AS created_at,
        EXISTS (SELECT 1 FROM existing) AS was_duplicate,
        (SELECT count(*)::int FROM inserted_items) AS inserted_item_count
    `,
  ]);

  const row = results[1]?.[0] as
    | {
        id: number;
        bill_number: number;
        client_bill_id: string;
        payment_mode: PaymentMode;
        total_paise: number;
        status: "COMPLETED" | "CANCELLED";
        created_at: string;
        was_duplicate: boolean;
      }
    | undefined;

  if (!row || !row.id) {
    throw new Error("Failed to save bill (shop_settings row id=1 may be missing).");
  }

  const itemRows = (await sql`
    SELECT product_id, product_name, unit, unit_price_paise, quantity::text AS quantity, line_total_paise
    FROM bill_items
    WHERE bill_id = ${row.id}
    ORDER BY id ASC
  `) as Array<{
    product_id: number | null;
    product_name: string;
    unit: string;
    unit_price_paise: number;
    quantity: string;
    line_total_paise: number;
  }>;

  return {
    bill: {
      id: row.id,
      billNumber: row.bill_number,
      clientBillId: row.client_bill_id,
      paymentMode: row.payment_mode,
      totalPaise: row.total_paise,
      status: row.status,
      createdAt: row.created_at,
      items: itemRows.map((it) => ({
        productId: it.product_id,
        productName: it.product_name,
        unit: it.unit,
        unitPricePaise: it.unit_price_paise,
        quantity: it.quantity,
        lineTotalPaise: it.line_total_paise,
      })),
    },
    wasDuplicate: Boolean(row.was_duplicate),
  };
}
