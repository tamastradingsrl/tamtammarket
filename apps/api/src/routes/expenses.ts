import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { sql } from "../db/client";

const expenseSchema = z.object({
  storeId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  description: z.string().min(2).max(500),
  amount: z.number().positive(),
  vatAmount: z.number().min(0).default(0),
  paymentMethod: z.enum(["cash", "card", "transfer", "other"]).default("cash"),
  receiptNumber: z.string().max(100).optional(),
  expenseDate: z.string().optional(),
  notes: z.string().optional(),
});

const categorySchema = z.object({
  name: z.string().min(2).max(100),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#6366f1"),
});

export const expenseRoutes: FastifyPluginAsync = async (app) => {
  // ── CATEGORII CHELTUIELI ────────────────────────────────────

  app.get("/categories", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    return sql`
      SELECT ec.*,
        COUNT(e.id)::int as expense_count,
        COALESCE(SUM(e.amount), 0)::numeric(12,2) as total_amount
      FROM expense_categories ec
      LEFT JOIN expenses e ON e.category_id = ec.id
        AND e.expense_date >= NOW() - INTERVAL '30 days'
      WHERE ec.tenant_id = ${tenantId} AND ec.is_active = true
      GROUP BY ec.id
      ORDER BY ec.name
    `;
  });

  app.post("/categories", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const body = categorySchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide" });

    const { tenantId } = req.user;
    const [cat] = await sql`
      INSERT INTO expense_categories (tenant_id, name, color)
      VALUES (${tenantId}, ${body.data.name}, ${body.data.color})
      RETURNING *
    `;
    return reply.code(201).send(cat);
  });

  // ── CHELTUIELI ──────────────────────────────────────────────

  app.get("/", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as {
      storeId?: string; categoryId?: string;
      from?: string; to?: string;
      page?: string; limit?: string;
      paymentMethod?: string;
    };
    const page = Math.max(1, parseInt(q.page ?? "1", 10));
    const limit = Math.min(parseInt(q.limit ?? "50", 10), 200);
    const offset = (page - 1) * limit;

    const expenses = await sql`
      SELECT e.*,
        ec.name as category_name, ec.color as category_color,
        s.name as store_name,
        u.first_name as created_by_first, u.last_name as created_by_last
      FROM expenses e
      LEFT JOIN expense_categories ec ON ec.id = e.category_id
      LEFT JOIN stores s ON s.id = e.store_id
      JOIN users u ON u.id = e.user_id
      WHERE e.tenant_id = ${tenantId}
        ${q.storeId ? sql`AND e.store_id = ${q.storeId}` : sql``}
        ${q.categoryId ? sql`AND e.category_id = ${q.categoryId}` : sql``}
        ${q.paymentMethod ? sql`AND e.payment_method = ${q.paymentMethod}` : sql``}
        ${q.from ? sql`AND e.expense_date >= ${q.from}` : sql``}
        ${q.to ? sql`AND e.expense_date <= ${q.to}` : sql``}
      ORDER BY e.expense_date DESC, e.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const [totals] = await sql`
      SELECT
        COUNT(*)::int as count,
        COALESCE(SUM(amount), 0)::numeric(12,2) as total_amount,
        COALESCE(SUM(vat_amount), 0)::numeric(12,2) as total_vat
      FROM expenses
      WHERE tenant_id = ${tenantId}
        ${q.storeId ? sql`AND store_id = ${q.storeId}` : sql``}
        ${q.categoryId ? sql`AND category_id = ${q.categoryId}` : sql``}
        ${q.from ? sql`AND expense_date >= ${q.from}` : sql``}
        ${q.to ? sql`AND expense_date <= ${q.to}` : sql``}
    `;

    return {
      data: expenses,
      totals,
      pagination: {
        page, limit,
        total: totals.count,
        pages: Math.ceil(totals.count / limit),
      },
    };
  });

  // Sumar pe categorii
  app.get("/summary", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as { from?: string; to?: string; storeId?: string };

    const byCategory = await sql`
      SELECT
        ec.id as category_id,
        ec.name as category_name,
        ec.color as category_color,
        COUNT(e.id)::int as count,
        COALESCE(SUM(e.amount), 0)::numeric(12,2) as total_amount,
        COALESCE(SUM(e.vat_amount), 0)::numeric(12,2) as total_vat
      FROM expense_categories ec
      LEFT JOIN expenses e ON e.category_id = ec.id
        AND e.tenant_id = ${tenantId}
        ${q.storeId ? sql`AND e.store_id = ${q.storeId}` : sql``}
        ${q.from ? sql`AND e.expense_date >= ${q.from}` : sql``}
        ${q.to ? sql`AND e.expense_date <= ${q.to}` : sql``}
      WHERE ec.tenant_id = ${tenantId} AND ec.is_active = true
      GROUP BY ec.id, ec.name, ec.color
      ORDER BY total_amount DESC
    `;

    const byMonth = await sql`
      SELECT
        DATE_TRUNC('month', e.expense_date) as month,
        COALESCE(SUM(e.amount), 0)::numeric(12,2) as total_amount,
        COUNT(e.id)::int as count
      FROM expenses e
      WHERE e.tenant_id = ${tenantId}
        ${q.storeId ? sql`AND e.store_id = ${q.storeId}` : sql``}
        ${q.from ? sql`AND e.expense_date >= ${q.from}` : sql``}
        ${q.to ? sql`AND e.expense_date <= ${q.to}` : sql``}
      GROUP BY month
      ORDER BY month DESC
      LIMIT 12
    `;

    const [totals] = await sql`
      SELECT
        COALESCE(SUM(amount), 0)::numeric(12,2) as total_amount,
        COALESCE(SUM(vat_amount), 0)::numeric(12,2) as total_vat,
        COUNT(*)::int as count
      FROM expenses
      WHERE tenant_id = ${tenantId}
        ${q.storeId ? sql`AND store_id = ${q.storeId}` : sql``}
        ${q.from ? sql`AND expense_date >= ${q.from}` : sql``}
        ${q.to ? sql`AND expense_date <= ${q.to}` : sql``}
    `;

    return { byCategory, byMonth, totals };
  });

  app.post("/", { onRequest: [app.authenticate] }, async (req, reply) => {
    const body = expenseSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide", details: body.error.errors });

    const { tenantId, sub: userId } = req.user;
    const {
      storeId, categoryId, description, amount, vatAmount,
      paymentMethod, receiptNumber, expenseDate, notes,
    } = body.data;

    const [expense] = await sql`
      INSERT INTO expenses (
        tenant_id, store_id, category_id, user_id,
        description, amount, vat_amount, payment_method,
        receipt_number, expense_date, notes
      ) VALUES (
        ${tenantId}, ${storeId ?? null}, ${categoryId ?? null}, ${userId},
        ${description}, ${amount}, ${vatAmount}, ${paymentMethod},
        ${receiptNumber ?? null}, ${expenseDate ?? new Date().toISOString().split("T")[0]}, ${notes ?? null}
      ) RETURNING *
    `;

    return reply.code(201).send(expense);
  });

  app.patch("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;
    const body = expenseSchema.partial().safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide" });

    const { description, amount, vatAmount, categoryId, notes, expenseDate } = body.data;

    const [expense] = await sql`
      UPDATE expenses SET
        description = COALESCE(${description ?? null}, description),
        amount = COALESCE(${amount ?? null}, amount),
        vat_amount = COALESCE(${vatAmount ?? null}, vat_amount),
        category_id = COALESCE(${categoryId ?? null}, category_id),
        notes = COALESCE(${notes ?? null}, notes),
        expense_date = COALESCE(${expenseDate ?? null}, expense_date),
        updated_at = NOW()
      WHERE id = ${id} AND tenant_id = ${tenantId}
      RETURNING *
    `;

    if (!expense) return reply.code(404).send({ error: "Cheltuiala negasita" });
    return expense;
  });

  app.delete("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;

    const [deleted] = await sql`
      DELETE FROM expenses WHERE id = ${id} AND tenant_id = ${tenantId} RETURNING id
    `;
    if (!deleted) return reply.code(404).send({ error: "Cheltuiala negasita" });
    return reply.code(204).send();
  });
};
