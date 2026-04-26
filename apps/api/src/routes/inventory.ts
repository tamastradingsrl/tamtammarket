import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { sql } from "../db/client";

const adjustmentSchema = z.object({
  productId: z.string().uuid(),
  storeId: z.string().uuid(),
  quantity: z.number(),
  note: z.string().optional(),
});

const receptionItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive(),
  purchasePrice: z.number().positive(),
  sellingPrice: z.number().positive().optional(),
});

const receptionSchema = z.object({
  storeId: z.string().uuid(),
  supplierId: z.string().uuid().optional(),
  documentNumber: z.string().min(1),
  documentDate: z.string(),
  items: z.array(receptionItemSchema).min(1),
});

export const inventoryRoutes: FastifyPluginAsync = async (app) => {
  // Stoc curent per magazin
  app.get("/stock", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as { storeId?: string; lowStock?: string; search?: string };

    const rows = await sql`
      SELECT p.id, p.name, p.barcode, p.sku, p.unit, p.min_stock,
             p.price, p.purchase_price,
             pc.name as category_name,
             COALESCE(s.quantity, 0) as quantity,
             s.store_id,
             CASE WHEN COALESCE(s.quantity, 0) <= p.min_stock THEN true ELSE false END as is_low_stock
      FROM products p
      LEFT JOIN stock s ON s.product_id = p.id ${q.storeId ? sql`AND s.store_id = ${q.storeId}` : sql``}
      LEFT JOIN product_categories pc ON pc.id = p.category_id
      WHERE p.tenant_id = ${tenantId} AND p.is_active = true
        ${q.search ? sql`AND (p.name ILIKE ${"%" + q.search + "%"} OR p.barcode = ${q.search})` : sql``}
        ${q.lowStock === "true" ? sql`AND COALESCE(s.quantity, 0) <= p.min_stock` : sql``}
      ORDER BY p.name
    `;

    return rows;
  });

  // Ajustare manuala stoc (inventar)
  app.post("/stock/adjust", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const body = adjustmentSchema.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: "Date invalide" });
    }

    const { productId, storeId, quantity, note } = body.data;
    const { sub: userId, tenantId } = req.user;

    const [product] = await sql`SELECT id FROM products WHERE id = ${productId} AND tenant_id = ${tenantId}`;
    if (!product) {
      return reply.code(404).send({ error: "Produs negasit" });
    }

    const [currentStock] = await sql`SELECT quantity FROM stock WHERE product_id = ${productId} AND store_id = ${storeId}`;
    const current = currentStock?.quantity ?? 0;
    const diff = quantity - current;

    await sql`
      INSERT INTO stock_movements (product_id, store_id, user_id, type, quantity, note)
      VALUES (${productId}, ${storeId}, ${userId}, 'adjustment', ${diff}, ${note ?? null})
    `;

    const [updated] = await sql`SELECT * FROM stock WHERE product_id = ${productId} AND store_id = ${storeId}`;
    return updated;
  });

  // Receptie marfa (NIR)
  app.post("/receptions", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const body = receptionSchema.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: "Date invalide", details: body.error.errors });
    }

    const { storeId, supplierId, documentNumber, documentDate, items } = body.data;
    const { tenantId, sub: userId } = req.user;

    const movements = await sql.begin(async (tx) => {
      const results = [];
      for (const item of items) {
        const [product] = await tx`
          SELECT id, name FROM products WHERE id = ${item.productId} AND tenant_id = ${tenantId}
        `;
        if (!product) continue;

        const [movement] = await tx`
          INSERT INTO stock_movements (product_id, store_id, user_id, type, quantity, note)
          VALUES (
            ${item.productId}, ${storeId}, ${userId}, 'reception', ${item.quantity},
            ${`NIR ${documentNumber} - ${supplierId ?? "furnizor necunoscut"}`}
          )
          RETURNING *
        `;

        if (item.sellingPrice) {
          await tx`UPDATE products SET price = ${item.sellingPrice}, purchase_price = ${item.purchasePrice} WHERE id = ${item.productId}`;
        } else {
          await tx`UPDATE products SET purchase_price = ${item.purchasePrice} WHERE id = ${item.productId}`;
        }

        results.push({ ...movement, productName: product.name });
      }
      return results;
    });

    return reply.code(201).send({ documentNumber, movements });
  });

  // Miscari stoc per produs
  app.get("/stock/:productId/movements", { onRequest: [app.authenticate] }, async (req) => {
    const { productId } = req.params as { productId: string };
    const q = req.query as { storeId?: string; limit?: string };
    const limit = Math.min(parseInt(q.limit ?? "50", 10), 200);

    return sql`
      SELECT sm.*, u.first_name, u.last_name
      FROM stock_movements sm
      LEFT JOIN users u ON u.id = sm.user_id
      WHERE sm.product_id = ${productId}
        ${q.storeId ? sql`AND sm.store_id = ${q.storeId}` : sql``}
      ORDER BY sm.created_at DESC
      LIMIT ${limit}
    `;
  });

  // Furnizori
  app.get("/suppliers", { onRequest: [app.authenticate] }, async (req) => {
    return sql`SELECT * FROM suppliers WHERE tenant_id = ${req.user.tenantId} AND is_active = true ORDER BY name`;
  });

  app.post("/suppliers", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const body = req.body as { name: string; cui?: string; address?: string; phone?: string; email?: string };
    const [supplier] = await sql`
      INSERT INTO suppliers (tenant_id, name, cui, address, phone, email)
      VALUES (${req.user.tenantId}, ${body.name}, ${body.cui ?? null}, ${body.address ?? null}, ${body.phone ?? null}, ${body.email ?? null})
      RETURNING *
    `;
    return reply.code(201).send(supplier);
  });
};
