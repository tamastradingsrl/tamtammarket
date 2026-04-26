import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { sql } from "../db/client";

const saleItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive(),
  discountPercent: z.number().min(0).max(100).default(0),
});

const paymentSchema = z.object({
  method: z.enum(["cash", "card", "voucher"]),
  amount: z.number().positive(),
  changeGiven: z.number().min(0).default(0),
  reference: z.string().optional(),
});

const createSaleSchema = z.object({
  storeId: z.string().uuid(),
  terminalId: z.string().uuid(),
  shiftId: z.string().uuid().optional(),
  items: z.array(saleItemSchema).min(1),
  payments: z.array(paymentSchema).min(1),
  type: z.enum(["sale", "return"]).default("sale"),
  originalReceiptId: z.string().uuid().optional(),
});

export const salesRoutes: FastifyPluginAsync = async (app) => {
  // Creare bon fiscal
  app.post("/receipts", { onRequest: [app.authenticate] }, async (req, reply) => {
    const body = createSaleSchema.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: "Date invalide", details: body.error.errors });
    }

    const { tenantId, sub: userId } = req.user;
    const { storeId, terminalId, shiftId, items, payments, type, originalReceiptId } = body.data;

    // Verifica magazin si terminal
    const [terminal] = await sql`
      SELECT id FROM terminals WHERE id = ${terminalId} AND store_id = ${storeId} AND tenant_id = ${tenantId}
    `;
    if (!terminal) {
      return reply.code(400).send({ error: "Terminal sau magazin invalid" });
    }

    // Calcule per articol
    const enrichedItems: any[] = [];
    let subtotal = 0;
    let discountTotal = 0;
    let vatTotal = 0;
    let total = 0;

    for (const item of items) {
      const [product] = await sql`
        SELECT p.*, vr.rate as vat_rate_value
        FROM products p
        JOIN vat_rates vr ON vr.id = p.vat_rate_id
        WHERE p.id = ${item.productId} AND p.tenant_id = ${tenantId} AND p.is_active = true
      `;
      if (!product) {
        return reply.code(400).send({ error: `Produs negasit: ${item.productId}` });
      }

      // Verifica stoc (doar pentru vanzari, nu retururi)
      if (type === "sale") {
        const [stock] = await sql`
          SELECT quantity FROM stock WHERE product_id = ${item.productId} AND store_id = ${storeId}
        `;
        if (!stock || stock.quantity < item.quantity) {
          return reply.code(400).send({ error: `Stoc insuficient pentru: ${product.name}` });
        }
      }

      const unitPrice = parseFloat(product.price);
      const discountAmount = parseFloat(((unitPrice * item.quantity * item.discountPercent) / 100).toFixed(2));
      const itemSubtotal = parseFloat((unitPrice * item.quantity).toFixed(2));
      const itemTotal = parseFloat((itemSubtotal - discountAmount).toFixed(2));
      const vatRate = parseFloat(product.vatRateValue);
      const vatAmount = parseFloat((itemTotal - itemTotal / (1 + vatRate / 100)).toFixed(2));

      enrichedItems.push({
        productId: product.id,
        productName: product.name,
        productBarcode: product.barcode,
        unit: product.unit,
        quantity: item.quantity,
        unitPrice,
        unitPriceWithoutVat: parseFloat(product.priceWithoutVat),
        vatRate,
        discountPercent: item.discountPercent,
        discountAmount,
        subtotal: itemSubtotal,
        vatAmount,
        total: itemTotal,
      });

      subtotal += itemSubtotal;
      discountTotal += discountAmount;
      vatTotal += vatAmount;
      total += itemTotal;
    }

    subtotal = parseFloat(subtotal.toFixed(2));
    discountTotal = parseFloat(discountTotal.toFixed(2));
    vatTotal = parseFloat(vatTotal.toFixed(2));
    total = parseFloat(total.toFixed(2));

    const paymentsTotal = payments.reduce((s, p) => s + p.amount, 0);
    if (Math.abs(paymentsTotal - total) > 0.01) {
      return reply.code(400).send({
        error: `Suma platilor (${paymentsTotal.toFixed(2)} RON) nu corespunde totalului (${total.toFixed(2)} RON)`,
      });
    }

    // Genereaza numar bon
    const [lastReceipt] = await sql`
      SELECT receipt_number FROM receipts
      WHERE store_id = ${storeId}
      ORDER BY created_at DESC LIMIT 1
    `;
    const lastNum = lastReceipt
      ? parseInt(lastReceipt.receiptNumber.split("-").pop() ?? "0", 10)
      : 0;
    const receiptNumber = `BON-${new Date().getFullYear()}-${String(lastNum + 1).padStart(6, "0")}`;

    // Tranzactie atomica
    const receipt = await sql.begin(async (tx) => {
      const [newReceipt] = await tx`
        INSERT INTO receipts (
          tenant_id, store_id, terminal_id, shift_id, user_id,
          receipt_number, type, original_receipt_id,
          subtotal, discount_total, vat_total, total, status, printed_at
        ) VALUES (
          ${tenantId}, ${storeId}, ${terminalId}, ${shiftId ?? null}, ${userId},
          ${receiptNumber}, ${type}, ${originalReceiptId ?? null},
          ${subtotal}, ${discountTotal}, ${vatTotal}, ${total}, 'completed', NOW()
        )
        RETURNING *
      `;

      for (const item of enrichedItems) {
        await tx`
          INSERT INTO receipt_items (
            receipt_id, product_id, product_name, product_barcode, unit,
            quantity, unit_price, unit_price_without_vat, vat_rate,
            discount_percent, discount_amount, subtotal, vat_amount, total
          ) VALUES (
            ${newReceipt.id}, ${item.productId}, ${item.productName}, ${item.productBarcode ?? null},
            ${item.unit}, ${item.quantity}, ${item.unitPrice}, ${item.unitPriceWithoutVat},
            ${item.vatRate}, ${item.discountPercent}, ${item.discountAmount},
            ${item.subtotal}, ${item.vatAmount}, ${item.total}
          )
        `;
      }

      for (const payment of payments) {
        await tx`
          INSERT INTO payments (receipt_id, method, amount, change_given, reference)
          VALUES (${newReceipt.id}, ${payment.method}, ${payment.amount},
                  ${payment.changeGiven}, ${payment.reference ?? null})
        `;
      }

      // Miscari de stoc
      const movementType = type === "sale" ? "sale" : "return";
      const qtySign = type === "sale" ? -1 : 1;
      for (const item of enrichedItems) {
        await tx`
          INSERT INTO stock_movements (product_id, store_id, user_id, type, quantity, reference_id)
          VALUES (
            ${item.productId}, ${storeId}, ${userId},
            ${movementType}, ${item.quantity * qtySign}, ${newReceipt.id}
          )
        `;
      }

      return newReceipt;
    });

    // Returneaza bonul complet
    const fullReceipt = await sql`
      SELECT r.*,
        json_agg(ri.*) as items,
        json_agg(p.*) as payments
      FROM receipts r
      JOIN receipt_items ri ON ri.receipt_id = r.id
      JOIN payments p ON p.receipt_id = r.id
      WHERE r.id = ${receipt.id}
      GROUP BY r.id
    `;

    return reply.code(201).send(fullReceipt[0]);
  });

  // Istoric bonuri
  app.get("/receipts", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as {
      storeId?: string;
      shiftId?: string;
      from?: string;
      to?: string;
      page?: string;
      limit?: string;
    };

    const page = parseInt(q.page ?? "1", 10);
    const limit = Math.min(parseInt(q.limit ?? "50", 10), 200);
    const offset = (page - 1) * limit;

    const receipts = await sql`
      SELECT r.*, u.first_name, u.last_name,
             COUNT(ri.id)::int as item_count
      FROM receipts r
      JOIN users u ON u.id = r.user_id
      JOIN receipt_items ri ON ri.receipt_id = r.id
      WHERE r.tenant_id = ${tenantId}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
        ${q.shiftId ? sql`AND r.shift_id = ${q.shiftId}` : sql``}
        ${q.from ? sql`AND r.created_at >= ${q.from}` : sql``}
        ${q.to ? sql`AND r.created_at <= ${q.to}` : sql``}
      GROUP BY r.id, u.first_name, u.last_name
      ORDER BY r.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const [{ count }] = await sql`
      SELECT COUNT(*)::int as count FROM receipts r
      WHERE r.tenant_id = ${tenantId}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
    `;

    return { data: receipts, pagination: { page, limit, total: count, pages: Math.ceil(count / limit) } };
  });

  // Bon by ID
  app.get("/receipts/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;

    const [receipt] = await sql`
      SELECT r.*,
        json_agg(DISTINCT jsonb_build_object(
          'id', ri.id, 'productName', ri.product_name, 'quantity', ri.quantity,
          'unitPrice', ri.unit_price, 'vatRate', ri.vat_rate, 'total', ri.total,
          'discountAmount', ri.discount_amount
        )) as items,
        json_agg(DISTINCT jsonb_build_object(
          'method', p.method, 'amount', p.amount, 'changeGiven', p.change_given
        )) as payments
      FROM receipts r
      JOIN receipt_items ri ON ri.receipt_id = r.id
      JOIN payments p ON p.receipt_id = r.id
      WHERE r.id = ${id} AND r.tenant_id = ${tenantId}
      GROUP BY r.id
    `;

    if (!receipt) {
      return reply.code(404).send({ error: "Bon negasit" });
    }

    return receipt;
  });

  // Gestionare ture (shifts)
  app.post("/shifts/open", { onRequest: [app.authenticate] }, async (req, reply) => {
    const body = req.body as { terminalId: string; storeId: string; openingCash: number };
    const { sub: userId, tenantId } = req.user;

    const [existingOpen] = await sql`
      SELECT id FROM shifts WHERE terminal_id = ${body.terminalId} AND status = 'open'
    `;
    if (existingOpen) {
      return reply.code(400).send({ error: "Exista deja o tura deschisa pe acest terminal" });
    }

    const [shift] = await sql`
      INSERT INTO shifts (terminal_id, user_id, store_id, opening_cash)
      VALUES (${body.terminalId}, ${userId}, ${body.storeId}, ${body.openingCash ?? 0})
      RETURNING *
    `;

    return reply.code(201).send(shift);
  });

  app.post("/shifts/:id/close", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = req.body as { closingCash: number };

    const summary = await sql`
      SELECT
        COUNT(r.id)::int as total_receipts,
        COALESCE(SUM(CASE WHEN r.type = 'sale' THEN r.total ELSE 0 END), 0) as total_sales,
        COALESCE(SUM(CASE WHEN r.type = 'return' THEN r.total ELSE 0 END), 0) as total_returns,
        COALESCE(SUM(CASE WHEN p.method = 'cash' THEN p.amount ELSE 0 END), 0) as cash_sales,
        COALESCE(SUM(CASE WHEN p.method = 'card' THEN p.amount ELSE 0 END), 0) as card_sales,
        COALESCE(SUM(CASE WHEN p.method = 'voucher' THEN p.amount ELSE 0 END), 0) as voucher_sales
      FROM receipts r
      LEFT JOIN payments p ON p.receipt_id = r.id
      WHERE r.shift_id = ${id} AND r.status = 'completed'
    `;

    const [shift] = await sql`
      UPDATE shifts SET status = 'closed', ended_at = NOW(), closing_cash = ${body.closingCash ?? 0}
      WHERE id = ${id} AND status = 'open'
      RETURNING *
    `;

    if (!shift) {
      return reply.code(404).send({ error: "Tura negasita sau deja inchisa" });
    }

    return { shift, summary: summary[0] };
  });

  app.get("/shifts/current", { onRequest: [app.authenticate] }, async (req) => {
    const q = req.query as { terminalId: string };
    const [shift] = await sql`
      SELECT s.*, u.first_name, u.last_name
      FROM shifts s JOIN users u ON u.id = s.user_id
      WHERE s.terminal_id = ${q.terminalId} AND s.status = 'open'
    `;
    return shift ?? null;
  });
};
