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

  // Raport Profit & Loss (venituri - cost marfa - cheltuieli)
  app.get("/profit", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const { tenantId } = req.user;
    const q = req.query as { storeId?: string; from: string; to: string; groupBy?: string };
    if (!q.from || !q.to) return reply.code(400).send({ error: "from si to sunt obligatorii" });

    const dateTrunc = q.groupBy === "month" ? "month" : q.groupBy === "week" ? "week" : "day";

    // Venituri din vanzari
    const revenueData = await sql`
      SELECT
        DATE_TRUNC(${dateTrunc}, r.created_at) as period,
        COALESCE(SUM(r.total), 0)::numeric(12,2) as revenue,
        COALESCE(SUM(r.vat_total), 0)::numeric(12,2) as vat_collected,
        COALESCE(SUM(r.total - r.vat_total), 0)::numeric(12,2) as revenue_ex_vat,
        COUNT(r.id)::int as receipt_count
      FROM receipts r
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY period ORDER BY period
    `;

    // Cost marfa vanduta (COGS) - bazat pe pretul de achizitie al produselor
    const cogsData = await sql`
      SELECT
        DATE_TRUNC(${dateTrunc}, r.created_at) as period,
        COALESCE(SUM(ri.quantity * COALESCE(p.purchase_price, 0)), 0)::numeric(12,2) as cogs
      FROM receipt_items ri
      JOIN receipts r ON r.id = ri.receipt_id
      LEFT JOIN products p ON p.id = ri.product_id
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY period ORDER BY period
    `;

    // Cheltuieli operationale
    const expenseData = await sql`
      SELECT
        DATE_TRUNC(${dateTrunc}, e.expense_date::timestamptz) as period,
        COALESCE(SUM(e.amount), 0)::numeric(12,2) as expenses,
        COALESCE(SUM(e.amount - e.vat_amount), 0)::numeric(12,2) as expenses_ex_vat
      FROM expenses e
      WHERE e.tenant_id = ${tenantId}
        AND e.expense_date >= ${q.from}::date AND e.expense_date <= ${q.to}::date
        ${q.storeId ? sql`AND e.store_id = ${q.storeId}` : sql``}
      GROUP BY period ORDER BY period
    `;

    // Profitabilitate per produs (top 20)
    const productProfitability = await sql`
      SELECT
        ri.product_id,
        ri.product_name,
        SUM(ri.quantity)::numeric(10,3) as total_qty,
        SUM(ri.total)::numeric(12,2) as revenue,
        SUM(ri.quantity * COALESCE(p.purchase_price, 0))::numeric(12,2) as cogs,
        SUM(ri.total - ri.quantity * COALESCE(p.purchase_price, 0))::numeric(12,2) as gross_profit,
        CASE
          WHEN SUM(ri.total) > 0
          THEN ROUND(SUM(ri.total - ri.quantity * COALESCE(p.purchase_price, 0)) / SUM(ri.total) * 100, 2)
          ELSE 0
        END as margin_pct
      FROM receipt_items ri
      JOIN receipts r ON r.id = ri.receipt_id
      LEFT JOIN products p ON p.id = ri.product_id
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY ri.product_id, ri.product_name
      HAVING SUM(ri.total) > 0
      ORDER BY gross_profit DESC
      LIMIT 20
    `;

    // Totale globale
    const [totals] = await sql`
      SELECT
        COALESCE(SUM(r.total), 0)::numeric(12,2) as total_revenue,
        COALESCE(SUM(r.vat_total), 0)::numeric(12,2) as total_vat,
        COALESCE(SUM(ri.quantity * COALESCE(p.purchase_price, 0)), 0)::numeric(12,2) as total_cogs,
        (SELECT COALESCE(SUM(amount), 0) FROM expenses e
         WHERE e.tenant_id = ${tenantId}
           AND e.expense_date >= ${q.from}::date AND e.expense_date <= ${q.to}::date
           ${q.storeId ? sql`AND e.store_id = ${q.storeId}` : sql``}
        )::numeric(12,2) as total_expenses
      FROM receipts r
      LEFT JOIN receipt_items ri ON ri.receipt_id = r.id
      LEFT JOIN products p ON p.id = ri.product_id
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
    `;

    const grossProfit = parseFloat(totals.totalRevenue) - parseFloat(totals.totalCogs);
    const netProfit = grossProfit - parseFloat(totals.totalExpenses);
    const grossMargin = parseFloat(totals.totalRevenue) > 0
      ? (grossProfit / parseFloat(totals.totalRevenue) * 100)
      : 0;

    return {
      timeline: revenueData.map((r: any) => {
        const cogs = parseFloat(cogsData.find((c: any) =>
          new Date(c.period).getTime() === new Date(r.period).getTime()
        )?.cogs ?? "0");
        const exp = parseFloat(expenseData.find((e: any) =>
          new Date(e.period).getTime() === new Date(r.period).getTime()
        )?.expenses ?? "0");
        const rev = parseFloat(r.revenue);
        return {
          period: r.period,
          revenue: rev,
          cogs,
          expenses: exp,
          grossProfit: parseFloat((rev - cogs).toFixed(2)),
          netProfit: parseFloat((rev - cogs - exp).toFixed(2)),
          receiptCount: r.receiptCount,
        };
      }),
      productProfitability,
      totals: {
        revenue: parseFloat(totals.totalRevenue),
        vat: parseFloat(totals.totalVat),
        cogs: parseFloat(totals.totalCogs),
        expenses: parseFloat(totals.totalExpenses),
        grossProfit: parseFloat(grossProfit.toFixed(2)),
        netProfit: parseFloat(netProfit.toFixed(2)),
        grossMarginPct: parseFloat(grossMargin.toFixed(2)),
      },
    };
  });

  // Raport performanta angajati
  app.get("/employees", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const { tenantId } = req.user;
    const q = req.query as { storeId?: string; from: string; to: string };
    if (!q.from || !q.to) return reply.code(400).send({ error: "from si to sunt obligatorii" });

    const employeeStats = await sql`
      SELECT
        u.id as user_id,
        u.first_name, u.last_name, u.role,
        COUNT(DISTINCT r.id)::int as total_receipts,
        COALESCE(SUM(CASE WHEN r.type = 'sale' THEN r.total ELSE 0 END), 0)::numeric(12,2) as total_sales,
        COALESCE(SUM(CASE WHEN r.type = 'return' THEN r.total ELSE 0 END), 0)::numeric(12,2) as total_returns,
        COALESCE(AVG(CASE WHEN r.type = 'sale' THEN r.total END), 0)::numeric(10,2) as avg_ticket,
        COUNT(DISTINCT s.id)::int as shifts_worked,
        COALESCE(AVG(
          EXTRACT(EPOCH FROM (s.ended_at - s.started_at)) / 3600
        ), 0)::numeric(5,2) as avg_shift_hours,
        COALESCE(SUM(r.discount_total), 0)::numeric(10,2) as total_discounts_given,
        COUNT(DISTINCT r.customer_id) FILTER (WHERE r.customer_id IS NOT NULL)::int as unique_customers
      FROM users u
      LEFT JOIN receipts r ON r.user_id = u.id
        AND r.tenant_id = ${tenantId} AND r.status = 'completed'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      LEFT JOIN shifts s ON s.user_id = u.id
        AND s.status = 'closed'
        AND s.started_at >= ${q.from}
        ${q.storeId ? sql`AND s.store_id = ${q.storeId}` : sql``}
      WHERE u.tenant_id = ${tenantId} AND u.is_active = true
      GROUP BY u.id, u.first_name, u.last_name, u.role
      ORDER BY total_sales DESC
    `;

    // Vanzari pe zile ale saptamanii per angajat (ultimele 30 zile)
    const weekdayDistribution = await sql`
      SELECT
        u.id as user_id,
        TO_CHAR(r.created_at, 'Day') as weekday,
        EXTRACT(DOW FROM r.created_at)::int as dow,
        COUNT(r.id)::int as receipts,
        COALESCE(SUM(r.total), 0)::numeric(12,2) as sales
      FROM receipts r
      JOIN users u ON u.id = r.user_id
      WHERE r.tenant_id = ${tenantId} AND r.type = 'sale' AND r.status = 'completed'
        AND r.created_at >= ${q.from} AND r.created_at <= ${q.to + "T23:59:59"}
        ${q.storeId ? sql`AND r.store_id = ${q.storeId}` : sql``}
      GROUP BY u.id, weekday, dow
      ORDER BY u.id, dow
    `;

    return { employees: employeeStats, weekdayDistribution };
  });

  // Raport clienti (CRM analytics)
  app.get("/customers", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const { tenantId } = req.user;
    const q = req.query as { storeId?: string; from?: string; to?: string };

    const [overview] = await sql`
      SELECT
        COUNT(DISTINCT c.id)::int as total_customers,
        COUNT(DISTINCT CASE WHEN c.created_at >= NOW() - INTERVAL '30 days' THEN c.id END)::int as new_this_month,
        COALESCE(AVG(c.total_spent), 0)::numeric(10,2) as avg_lifetime_value,
        COALESCE(AVG(c.total_receipts), 0)::numeric(5,2) as avg_purchases,
        COALESCE(AVG(c.loyalty_points), 0)::numeric(8,2) as avg_loyalty_points,
        COUNT(DISTINCT CASE WHEN c.loyalty_points > 0 THEN c.id END)::int as customers_with_points
      FROM customers c
      WHERE c.tenant_id = ${tenantId} AND c.is_active = true
    `;

    // Top clienti dupa valoare
    const topCustomers = await sql`
      SELECT
        c.id, c.first_name, c.last_name, c.phone,
        c.total_spent, c.total_receipts, c.loyalty_points,
        MAX(r.created_at) as last_purchase_at
      FROM customers c
      LEFT JOIN receipts r ON r.customer_id = c.id AND r.type = 'sale' AND r.status = 'completed'
      WHERE c.tenant_id = ${tenantId} AND c.is_active = true AND c.total_receipts > 0
      GROUP BY c.id
      ORDER BY c.total_spent DESC
      LIMIT 20
    `;

    // Clienti la risc (nu au cumparat in 60+ zile)
    const atRiskCustomers = await sql`
      SELECT
        c.id, c.first_name, c.last_name, c.phone,
        c.total_spent, c.total_receipts,
        MAX(r.created_at) as last_purchase_at,
        EXTRACT(DAY FROM NOW() - MAX(r.created_at))::int as days_inactive
      FROM customers c
      JOIN receipts r ON r.customer_id = c.id AND r.type = 'sale' AND r.status = 'completed'
      WHERE c.tenant_id = ${tenantId} AND c.is_active = true
      GROUP BY c.id
      HAVING MAX(r.created_at) < NOW() - INTERVAL '60 days'
      ORDER BY c.total_spent DESC
      LIMIT 20
    `;

    // Achizitii noi cu client vs fara client
    const [identifiedSales] = await sql`
      SELECT
        COUNT(CASE WHEN customer_id IS NOT NULL THEN 1 END)::int as identified,
        COUNT(CASE WHEN customer_id IS NULL THEN 1 END)::int as anonymous,
        COALESCE(SUM(CASE WHEN customer_id IS NOT NULL THEN total ELSE 0 END), 0)::numeric(12,2) as identified_revenue,
        COALESCE(SUM(CASE WHEN customer_id IS NULL THEN total ELSE 0 END), 0)::numeric(12,2) as anonymous_revenue
      FROM receipts
      WHERE tenant_id = ${tenantId} AND type = 'sale' AND status = 'completed'
        ${q.from ? sql`AND created_at >= ${q.from}` : sql``}
        ${q.to ? sql`AND created_at <= ${q.to + "T23:59:59"}` : sql``}
    `;

    return { overview, topCustomers, atRiskCustomers, identifiedSales };
  });
};
