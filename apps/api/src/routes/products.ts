import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { sql } from "../db/client";

const productSchema = z.object({
  name: z.string().min(1),
  barcode: z.string().optional(),
  sku: z.string().optional(),
  categoryId: z.string().uuid().optional(),
  vatRateId: z.string().uuid(),
  unit: z.enum(["buc", "kg", "g", "l", "ml", "m", "mp", "mc"]).default("buc"),
  price: z.number().positive(),
  purchasePrice: z.number().positive().optional(),
  minStock: z.number().min(0).default(0),
  isWeighed: z.boolean().default(false),
});

export const productRoutes: FastifyPluginAsync = async (app) => {
  // Toate produsele (cu filtrare si cautare)
  app.get("/", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { tenantId } = req.user;
    const query = req.query as {
      search?: string;
      categoryId?: string;
      barcode?: string;
      page?: string;
      limit?: string;
      storeId?: string;
      lowStock?: string;
    };

    const page = parseInt(query.page ?? "1", 10);
    const limit = Math.min(parseInt(query.limit ?? "50", 10), 200);
    const offset = (page - 1) * limit;

    let conditions = sql`p.tenant_id = ${tenantId} AND p.is_active = true`;

    if (query.search) {
      conditions = sql`${conditions} AND (
        p.name ILIKE ${"%" + query.search + "%"} OR
        p.barcode = ${query.search} OR
        p.sku ILIKE ${"%" + query.search + "%"}
      )`;
    }

    if (query.categoryId) {
      conditions = sql`${conditions} AND p.category_id = ${query.categoryId}`;
    }

    if (query.barcode) {
      conditions = sql`${conditions} AND p.barcode = ${query.barcode}`;
    }

    const stockJoin = query.storeId
      ? sql`LEFT JOIN stock s ON s.product_id = p.id AND s.store_id = ${query.storeId}`
      : sql``;

    const lowStockCondition =
      query.lowStock === "true" && query.storeId
        ? sql`AND COALESCE(s.quantity, 0) <= p.min_stock`
        : sql``;

    const products = await sql`
      SELECT
        p.*,
        vr.name as vat_rate_name, vr.rate as vat_rate_value,
        pc.name as category_name, pc.color as category_color,
        ${query.storeId ? sql`COALESCE(s.quantity, 0) as stock_quantity` : sql`NULL as stock_quantity`}
      FROM products p
      LEFT JOIN vat_rates vr ON vr.id = p.vat_rate_id
      LEFT JOIN product_categories pc ON pc.id = p.category_id
      ${stockJoin}
      WHERE ${conditions} ${lowStockCondition}
      ORDER BY p.name
      LIMIT ${limit} OFFSET ${offset}
    `;

    const [{ count }] = await sql`
      SELECT COUNT(*)::int as count FROM products p
      WHERE ${conditions}
    `;

    return {
      data: products,
      pagination: { page, limit, total: count, pages: Math.ceil(count / limit) },
    };
  });

  // Cauta dupa cod de bare (endpoint special pentru scanner POS)
  app.get("/barcode/:barcode", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { barcode } = req.params as { barcode: string };
    const { tenantId } = req.user;
    const query = req.query as { storeId?: string };

    const [product] = await sql`
      SELECT p.*, vr.rate as vat_rate_value, vr.name as vat_rate_name,
             pc.name as category_name,
             ${query.storeId ? sql`COALESCE(s.quantity, 0) as stock_quantity` : sql`NULL as stock_quantity`}
      FROM products p
      LEFT JOIN vat_rates vr ON vr.id = p.vat_rate_id
      LEFT JOIN product_categories pc ON pc.id = p.category_id
      ${query.storeId ? sql`LEFT JOIN stock s ON s.product_id = p.id AND s.store_id = ${query.storeId}` : sql``}
      WHERE p.barcode = ${barcode} AND p.tenant_id = ${tenantId} AND p.is_active = true
    `;

    if (!product) {
      return reply.code(404).send({ error: "Produs negasit pentru codul de bare" });
    }

    return product;
  });

  // Produs by ID
  app.get("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;

    const [product] = await sql`
      SELECT p.*, vr.rate as vat_rate_value, vr.name as vat_rate_name,
             pc.name as category_name, pc.color as category_color
      FROM products p
      LEFT JOIN vat_rates vr ON vr.id = p.vat_rate_id
      LEFT JOIN product_categories pc ON pc.id = p.category_id
      WHERE p.id = ${id} AND p.tenant_id = ${tenantId}
    `;

    if (!product) {
      return reply.code(404).send({ error: "Produs negasit" });
    }

    return product;
  });

  // Creare produs
  app.post("/", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const body = productSchema.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: "Date invalide", details: body.error.errors });
    }

    const { tenantId } = req.user;
    const d = body.data;

    const vatRate = await sql`SELECT rate FROM vat_rates WHERE id = ${d.vatRateId} AND tenant_id = ${tenantId}`;
    if (!vatRate.length) {
      return reply.code(400).send({ error: "Cota TVA invalida" });
    }

    const rate = vatRate[0].rate;
    const priceWithoutVat = parseFloat((d.price / (1 + rate / 100)).toFixed(4));

    const [product] = await sql`
      INSERT INTO products (
        tenant_id, category_id, vat_rate_id, name, barcode, sku,
        unit, price, price_without_vat, purchase_price, min_stock, is_weighed
      ) VALUES (
        ${tenantId}, ${d.categoryId ?? null}, ${d.vatRateId}, ${d.name},
        ${d.barcode ?? null}, ${d.sku ?? null}, ${d.unit}, ${d.price},
        ${priceWithoutVat}, ${d.purchasePrice ?? null}, ${d.minStock}, ${d.isWeighed}
      )
      RETURNING *
    `;

    return reply.code(201).send(product);
  });

  // Actualizare produs
  app.patch("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const { id } = req.params as { id: string };
    const { tenantId } = req.user;

    const existing = await sql`SELECT id FROM products WHERE id = ${id} AND tenant_id = ${tenantId}`;
    if (!existing.length) {
      return reply.code(404).send({ error: "Produs negasit" });
    }

    const body = productSchema.partial().safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: "Date invalide", details: body.error.errors });
    }

    const d = body.data;
    const updates: Record<string, any> = { ...d };

    if (d.price !== undefined && d.vatRateId) {
      const [vr] = await sql`SELECT rate FROM vat_rates WHERE id = ${d.vatRateId}`;
      if (vr) {
        updates.priceWithoutVat = parseFloat((d.price / (1 + vr.rate / 100)).toFixed(4));
      }
    }

    const [updated] = await sql`
      UPDATE products SET ${sql(updates)} WHERE id = ${id} AND tenant_id = ${tenantId}
      RETURNING *
    `;

    return updated;
  });

  // Dezactivare produs (soft delete)
  app.delete("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (req.user.role !== "admin") {
      return reply.code(403).send({ error: "Numai adminul poate sterge produse" });
    }

    const { id } = req.params as { id: string };
    await sql`
      UPDATE products SET is_active = false WHERE id = ${id} AND tenant_id = ${req.user.tenantId}
    `;

    return { success: true };
  });

  // Categorii produse
  app.get("/categories/list", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const categories = await sql`
      SELECT * FROM product_categories WHERE tenant_id = ${tenantId} ORDER BY display_order, name
    `;
    return categories;
  });

  app.post("/categories", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const body = req.body as { name: string; parentId?: string; color?: string; icon?: string; displayOrder?: number };
    const [cat] = await sql`
      INSERT INTO product_categories (tenant_id, name, parent_id, color, icon, display_order)
      VALUES (${req.user.tenantId}, ${body.name}, ${body.parentId ?? null}, ${body.color ?? null}, ${body.icon ?? null}, ${body.displayOrder ?? 0})
      RETURNING *
    `;
    return reply.code(201).send(cat);
  });

  // Rate TVA
  app.get("/vat-rates/list", { onRequest: [app.authenticate] }, async (req) => {
    return sql`SELECT * FROM vat_rates WHERE tenant_id = ${req.user.tenantId} ORDER BY rate DESC`;
  });
};
