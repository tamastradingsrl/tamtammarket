import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { sql } from "../db/client";

const customerSchema = z.object({
  firstName: z.string().max(100).optional(),
  lastName: z.string().max(100).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().email().max(255).optional(),
  birthDate: z.string().optional(),
  notes: z.string().optional(),
});

const loyaltyAdjustSchema = z.object({
  points: z.number().int(),
  note: z.string().optional(),
});

export const customerRoutes: FastifyPluginAsync = async (app) => {
  // Lista clienti
  app.get("/", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as { search?: string; page?: string; limit?: string; sortBy?: string };

    const page = Math.max(1, parseInt(q.page ?? "1", 10));
    const limit = Math.min(parseInt(q.limit ?? "50", 10), 200);
    const offset = (page - 1) * limit;
    const search = q.search?.trim();

    const customers = await sql`
      SELECT
        c.*,
        COALESCE(
          (SELECT created_at FROM receipts r
           WHERE r.customer_id = c.id AND r.type = 'sale' AND r.status = 'completed'
           ORDER BY r.created_at DESC LIMIT 1),
          NULL
        ) as last_purchase_at
      FROM customers c
      WHERE c.tenant_id = ${tenantId} AND c.is_active = true
        ${search ? sql`AND (
          c.first_name ILIKE ${"%" + search + "%"}
          OR c.last_name ILIKE ${"%" + search + "%"}
          OR c.phone ILIKE ${"%" + search + "%"}
          OR c.email ILIKE ${"%" + search + "%"}
        )` : sql``}
      ORDER BY c.total_spent DESC, c.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const [{ count }] = await sql`
      SELECT COUNT(*)::int as count FROM customers
      WHERE tenant_id = ${tenantId} AND is_active = true
        ${search ? sql`AND (
          first_name ILIKE ${"%" + search + "%"}
          OR last_name ILIKE ${"%" + search + "%"}
          OR phone ILIKE ${"%" + search + "%"}
          OR email ILIKE ${"%" + search + "%"}
        )` : sql``}
    `;

    return { data: customers, pagination: { page, limit, total: count, pages: Math.ceil(count / limit) } };
  });

  // Creare client
  app.post("/", { onRequest: [app.authenticate] }, async (req, reply) => {
    const body = customerSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide", details: body.error.errors });

    const { tenantId } = req.user;
    const { firstName, lastName, phone, email, birthDate, notes } = body.data;

    if (phone) {
      const [existing] = await sql`
        SELECT id FROM customers WHERE tenant_id = ${tenantId} AND phone = ${phone} AND is_active = true
      `;
      if (existing) return reply.code(409).send({ error: "Exista deja un client cu acest numar de telefon" });
    }

    const [customer] = await sql`
      INSERT INTO customers (tenant_id, first_name, last_name, phone, email, birth_date, notes)
      VALUES (${tenantId}, ${firstName ?? null}, ${lastName ?? null}, ${phone ?? null},
              ${email ?? null}, ${birthDate ?? null}, ${notes ?? null})
      RETURNING *
    `;

    return reply.code(201).send(customer);
  });

  // Client by ID cu statistici
  app.get("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;

    const [customer] = await sql`
      SELECT c.*,
        COALESCE(
          json_agg(
            jsonb_build_object(
              'id', r.id,
              'receiptNumber', r.receipt_number,
              'total', r.total,
              'type', r.type,
              'createdAt', r.created_at,
              'itemCount', (SELECT COUNT(*) FROM receipt_items ri WHERE ri.receipt_id = r.id)
            ) ORDER BY r.created_at DESC
          ) FILTER (WHERE r.id IS NOT NULL),
          '[]'
        ) as recent_receipts
      FROM customers c
      LEFT JOIN receipts r ON r.customer_id = c.id AND r.status = 'completed'
        AND r.created_at >= NOW() - INTERVAL '90 days'
      WHERE c.id = ${id} AND c.tenant_id = ${tenantId}
      GROUP BY c.id
    `;

    if (!customer) return reply.code(404).send({ error: "Client negasit" });

    return customer;
  });

  // Update client
  app.patch("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;
    const body = customerSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide", details: body.error.errors });

    const { firstName, lastName, phone, email, birthDate, notes } = body.data;

    const [customer] = await sql`
      UPDATE customers SET
        first_name = COALESCE(${firstName ?? null}, first_name),
        last_name = COALESCE(${lastName ?? null}, last_name),
        phone = COALESCE(${phone ?? null}, phone),
        email = COALESCE(${email ?? null}, email),
        birth_date = COALESCE(${birthDate ?? null}, birth_date),
        notes = COALESCE(${notes ?? null}, notes),
        updated_at = NOW()
      WHERE id = ${id} AND tenant_id = ${tenantId}
      RETURNING *
    `;

    if (!customer) return reply.code(404).send({ error: "Client negasit" });
    return customer;
  });

  // Istoric cumparaturi client
  app.get("/:id/receipts", { onRequest: [app.authenticate] }, async (req) => {
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;
    const q = req.query as { page?: string; limit?: string };
    const page = Math.max(1, parseInt(q.page ?? "1", 10));
    const limit = Math.min(parseInt(q.limit ?? "20", 10), 100);
    const offset = (page - 1) * limit;

    const receipts = await sql`
      SELECT r.*,
        u.first_name as cashier_first_name, u.last_name as cashier_last_name,
        s.name as store_name,
        (SELECT COUNT(*) FROM receipt_items ri WHERE ri.receipt_id = r.id)::int as item_count
      FROM receipts r
      JOIN users u ON u.id = r.user_id
      JOIN stores s ON s.id = r.store_id
      WHERE r.customer_id = ${id} AND r.tenant_id = ${tenantId} AND r.status = 'completed'
      ORDER BY r.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const [{ count }] = await sql`
      SELECT COUNT(*)::int as count FROM receipts
      WHERE customer_id = ${id} AND tenant_id = ${tenantId} AND status = 'completed'
    `;

    return { data: receipts, pagination: { page, limit, total: count, pages: Math.ceil(count / limit) } };
  });

  // Ajustare manuala puncte fidelitate (admin/manager)
  app.post("/:id/loyalty/adjust", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const { id } = req.params as { id: string };
    const { tenantId } = req.user;
    const body = loyaltyAdjustSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide" });

    const { points, note } = body.data;

    const [customer] = await sql`SELECT id, loyalty_points FROM customers WHERE id = ${id} AND tenant_id = ${tenantId}`;
    if (!customer) return reply.code(404).send({ error: "Client negasit" });

    if (customer.loyaltyPoints + points < 0) {
      return reply.code(400).send({ error: "Puncte insuficiente" });
    }

    await sql.begin(async (tx) => {
      await tx`
        UPDATE customers SET loyalty_points = loyalty_points + ${points}, updated_at = NOW()
        WHERE id = ${id}
      `;
      await tx`
        INSERT INTO loyalty_transactions (customer_id, tenant_id, type, points, note)
        VALUES (${id}, ${tenantId}, 'adjust', ${points}, ${note ?? null})
      `;
    });

    const [updated] = await sql`SELECT id, loyalty_points FROM customers WHERE id = ${id}`;
    return updated;
  });

  // Cautare rapida client (pentru POS)
  app.get("/search/quick", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as { q: string };
    if (!q.q || q.q.length < 3) return [];

    return sql`
      SELECT id, first_name, last_name, phone, email, loyalty_points, total_spent
      FROM customers
      WHERE tenant_id = ${tenantId} AND is_active = true
        AND (
          phone ILIKE ${"%" + q.q + "%"}
          OR first_name ILIKE ${"%" + q.q + "%"}
          OR last_name ILIKE ${"%" + q.q + "%"}
          OR email ILIKE ${"%" + q.q + "%"}
        )
      ORDER BY total_spent DESC
      LIMIT 10
    `;
  });
};
