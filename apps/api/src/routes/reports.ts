import type { FastifyPluginAsync } from "fastify";
import { sql } from "../db/client";

export const reportRoutes: FastifyPluginAsync = async (app) => {
  // Dashboard - sumar zilnic
  app.get("/dashboard", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as { storeId?: string; date?: string };
    const date = q.date ?? new Date().toISOString().split("T")[0];

    const [todaySales] = await sql`
      SELECT
        COUNT(r.id)::int as receipt_count,
        COALESCE(SUM(r.total), 0)::numeric(10,2) as total_sales,
        COALESCE(SUM(r.vat_total), 0)::numeric(10,2) as total_vat,
        COALESCE(SUM(CASE WHEN p.method = 'cash' THEN p.amount ELSE 0 END), 0)::numeric(10,2) as cash_total,
        COALESCE(SUM(CASE WHEN p.method = 'card' THEN p.amount ELSE 0 END), 0)::numeric(10,2) as card_total
      FROM receipts r
      LEFT JOIN payments p ON p.receipt_id = r.id
      WHERE r.tenant_id = ${tenantId}
        AND r.type = 'sale' AND r.status = 'completed'
        AND DATE(r.created_at) = ${date}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
    `;

    const [yesterdaySales] = await sql`
      SELECT COALESCE(SUM(r.total), 0)::numeric(10,2) as total
      FROM receipts r
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND DATE(r.created_at) = ${date}::date - 1
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
    `;

    const topProducts = await sql`
      SELECT ri.product_name, ri.product_id,
             SUM(ri.quantity)::numeric(10,3) as total_qty,
             SUM(ri.total)::numeric(10,2) as total_revenue
      FROM receipt_items ri
      JOIN receipts r ON r.id = ri.receipt_id
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND DATE(r.created_at) = ${date}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY ri.product_id, ri.product_name
      ORDER BY total_revenue DESC
      LIMIT 10
    `;

    const lowStockProducts = await sql`
      SELECT p.name, p.barcode, p.min_stock, COALESCE(s.quantity, 0) as quantity
      FROM products p
      LEFT JOIN stock s ON s.product_id = p.id ${q.storeId ? sql`AND s.store_id = ${q.storeId}` : sql``}
      WHERE p.tenant_id = ${tenantId} AND p.is_active = true
        AND COALESCE(s.quantity, 0) <= p.min_stock
      ORDER BY COALESCE(s.quantity, 0) ASC
      LIMIT 10
    `;

    const salesByHour = await sql`
      SELECT EXTRACT(HOUR FROM r.created_at)::int as hour,
             COUNT(r.id)::int as receipts,
             COALESCE(SUM(r.total), 0)::numeric(10,2) as revenue
      FROM receipts r
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND DATE(r.created_at) = ${date}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY hour
      ORDER BY hour
    `;

    return {
      today: todaySales,
      yesterdayTotal: yesterdaySales.total,
      topProducts,
      lowStockProducts,
      salesByHour,
    };
  });

  // Raport vanzari pe perioada
  app.get("/sales", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as { storeId?: string; from: string; to: string; groupBy?: string };

    if (!q.from || !q.to) {
      return { error: "Parametrii 'from' si 'to' sunt obligatorii" };
    }

    const groupBy = q.groupBy ?? "day";
    const dateTrunc = groupBy === "month" ? "month" : groupBy === "week" ? "week" : "day";

    const sales = await sql`
      SELECT
        DATE_TRUNC(${dateTrunc}, r.created_at) as period,
        COUNT(CASE WHEN r.type = 'sale' THEN 1 END)::int as sale_count,
        COUNT(CASE WHEN r.type = 'return' THEN 1 END)::int as return_count,
        COALESCE(SUM(CASE WHEN r.type = 'sale' THEN r.total ELSE 0 END), 0)::numeric(10,2) as sales_total,
        COALESCE(SUM(CASE WHEN r.type = 'return' THEN r.total ELSE 0 END), 0)::numeric(10,2) as returns_total,
        COALESCE(SUM(r.vat_total), 0)::numeric(10,2) as vat_total,
        COALESCE(SUM(CASE WHEN p.method = 'cash' THEN p.amount ELSE 0 END), 0)::numeric(10,2) as cash,
        COALESCE(SUM(CASE WHEN p.method = 'card' THEN p.amount ELSE 0 END), 0)::numeric(10,2) as card
      FROM receipts r
      LEFT JOIN payments p ON p.receipt_id = r.id
      WHERE r.tenant_id = ${tenantId} AND r.status = 'completed'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY period
      ORDER BY period
    `;

    const vatBreakdown = await sql`
      SELECT ri.vat_rate,
             COALESCE(SUM(ri.subtotal - ri.discount_amount - ri.vat_amount), 0)::numeric(10,2) as base,
             COALESCE(SUM(ri.vat_amount), 0)::numeric(10,2) as vat_amount
      FROM receipt_items ri
      JOIN receipts r ON r.id = ri.receipt_id
      WHERE r.tenant_id = ${tenantId} AND r.status = 'completed' AND r.type = 'sale'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY ri.vat_rate
      ORDER BY ri.vat_rate DESC
    `;

    return { sales, vatBreakdown };
  });

  // Raport top produse
  app.get("/top-products", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as { storeId?: string; from: string; to: string; limit?: string };
    const limit = Math.min(parseInt(q.limit ?? "20", 10), 100);

    return sql`
      SELECT ri.product_id, ri.product_name,
             SUM(ri.quantity)::numeric(10,3) as total_qty,
             SUM(ri.total)::numeric(10,2) as total_revenue,
             SUM(ri.vat_amount)::numeric(10,2) as total_vat,
             COUNT(DISTINCT r.id)::int as receipt_count
      FROM receipt_items ri
      JOIN receipts r ON r.id = ri.receipt_id
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY ri.product_id, ri.product_name
      ORDER BY total_revenue DESC
      LIMIT ${limit}
    `;
  });

  // Raport TVA (pentru declaratii ANAF)
  app.get("/vat-report", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const { tenantId } = req.user;
    const q = req.query as { storeId?: string; from: string; to: string };

    const [tenant] = await sql`SELECT name, cui FROM tenants WHERE id = ${tenantId}`;

    const vatData = await sql`
      SELECT ri.vat_rate,
             COALESCE(SUM(ri.total - ri.vat_amount), 0)::numeric(10,2) as baza_impozabila,
             COALESCE(SUM(ri.vat_amount), 0)::numeric(10,2) as tva_colectata
      FROM receipt_items ri
      JOIN receipts r ON r.id = ri.receipt_id
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY ri.vat_rate
      ORDER BY ri.vat_rate DESC
    `;

    const totalVat = vatData.reduce((sum: number, row: any) => sum + parseFloat(row.tvaColectata), 0);
    const totalBase = vatData.reduce((sum: number, row: any) => sum + parseFloat(row.bazaImpozabila), 0);

    return {
      tenant: { name: tenant.name, cui: tenant.cui },
      period: { from: q.from, to: q.to },
      breakdown: vatData,
      totals: {
        bazaImpozabila: parseFloat(totalBase.toFixed(2)),
        tvaColectata: parseFloat(totalVat.toFixed(2)),
        totalCuTva: parseFloat((totalBase + totalVat).toFixed(2)),
      },
    };
  });
};
