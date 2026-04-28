import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { sql } from "../db/client";

const promotionSchema = z.object({
  name: z.string().min(2).max(255),
  description: z.string().optional(),
  type: z.enum(["percent", "fixed", "bxgy"]),
  value: z.number().positive(),
  minOrderAmount: z.number().min(0).optional(),
  minQuantity: z.number().min(0).optional(),
  buyQuantity: z.number().positive().optional(),
  getQuantity: z.number().positive().optional(),
  scope: z.enum(["all", "category", "product", "loyalty"]).default("all"),
  appliesToCategoryId: z.string().uuid().optional(),
  productIds: z.array(z.string().uuid()).optional(),
  couponCode: z.string().max(50).optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  maxUses: z.number().int().positive().optional(),
});

export const promotionRoutes: FastifyPluginAsync = async (app) => {
  // Lista promotii
  app.get("/", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as { active?: string; includeExpired?: string };

    const now = new Date().toISOString();

    const promos = await sql`
      SELECT p.*,
        pc.name as category_name,
        COALESCE(
          json_agg(
            jsonb_build_object('productId', pp.product_id, 'productName', pr.name)
          ) FILTER (WHERE pp.product_id IS NOT NULL),
          '[]'
        ) as products
      FROM promotions p
      LEFT JOIN product_categories pc ON pc.id = p.applies_to_category_id
      LEFT JOIN promotion_products pp ON pp.promotion_id = p.id
      LEFT JOIN products pr ON pr.id = pp.product_id
      WHERE p.tenant_id = ${tenantId}
        ${q.active === "true" ? sql`AND p.is_active = true AND p.starts_at <= ${now}
          AND (p.ends_at IS NULL OR p.ends_at >= ${now})` : sql``}
        ${q.includeExpired !== "true" ? sql`AND (p.ends_at IS NULL OR p.ends_at >= NOW() - INTERVAL '1 day')` : sql``}
      GROUP BY p.id, pc.name
      ORDER BY p.starts_at DESC
    `;

    return promos;
  });

  // Creare promotie
  app.post("/", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const body = promotionSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide", details: body.error.errors });

    const { tenantId } = req.user;
    const {
      name, description, type, value, minOrderAmount, minQuantity,
      buyQuantity, getQuantity, scope, appliesToCategoryId,
      productIds, couponCode, startsAt, endsAt, maxUses,
    } = body.data;

    if (couponCode) {
      const [existing] = await sql`
        SELECT id FROM promotions WHERE tenant_id = ${tenantId} AND coupon_code = ${couponCode} AND is_active = true
      `;
      if (existing) return reply.code(409).send({ error: "Codul de cupon exista deja" });
    }

    const promo = await sql.begin(async (tx) => {
      const [newPromo] = await tx`
        INSERT INTO promotions (
          tenant_id, name, description, type, value,
          min_order_amount, min_quantity, buy_quantity, get_quantity,
          scope, applies_to_category_id, coupon_code,
          starts_at, ends_at, max_uses
        ) VALUES (
          ${tenantId}, ${name}, ${description ?? null}, ${type}, ${value},
          ${minOrderAmount ?? null}, ${minQuantity ?? null},
          ${buyQuantity ?? null}, ${getQuantity ?? null},
          ${scope}, ${appliesToCategoryId ?? null}, ${couponCode ?? null},
          ${startsAt ?? new Date().toISOString()}, ${endsAt ?? null}, ${maxUses ?? null}
        ) RETURNING *
      `;

      if (productIds && productIds.length > 0) {
        for (const pid of productIds) {
          await tx`
            INSERT INTO promotion_products (promotion_id, product_id) VALUES (${newPromo.id}, ${pid})
            ON CONFLICT DO NOTHING
          `;
        }
      }

      return newPromo;
    });

    return reply.code(201).send(promo);
  });

  // Update promotie
  app.patch("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const { id } = req.params as { id: string };
    const { tenantId } = req.user;
    const body = promotionSchema.partial().safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide" });

    const { name, description, value, minOrderAmount, endsAt, maxUses, isActive } = req.body as any;

    const [promo] = await sql`
      UPDATE promotions SET
        name = COALESCE(${name ?? null}, name),
        description = COALESCE(${description ?? null}, description),
        value = COALESCE(${value ?? null}, value),
        min_order_amount = COALESCE(${minOrderAmount ?? null}, min_order_amount),
        ends_at = COALESCE(${endsAt ?? null}, ends_at),
        max_uses = COALESCE(${maxUses ?? null}, max_uses),
        is_active = COALESCE(${isActive ?? null}, is_active),
        updated_at = NOW()
      WHERE id = ${id} AND tenant_id = ${tenantId}
      RETURNING *
    `;

    if (!promo) return reply.code(404).send({ error: "Promotie negasita" });
    return promo;
  });

  // Dezactiveaza promotie
  app.delete("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }

    const { id } = req.params as { id: string };
    const { tenantId } = req.user;

    await sql`UPDATE promotions SET is_active = false WHERE id = ${id} AND tenant_id = ${tenantId}`;
    return reply.code(204).send();
  });

  // Verifica promotii aplicabile pentru cos (folosit de POS)
  app.post("/check", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { tenantId } = req.user;
    const { items, couponCode, customerId } = req.body as {
      items: Array<{ productId: string; categoryId?: string; quantity: number; total: number }>;
      couponCode?: string;
      customerId?: string;
    };

    if (!items || items.length === 0) return [];

    const now = new Date().toISOString();
    const orderTotal = items.reduce((s, i) => s + i.total, 0);

    let promos = await sql`
      SELECT p.*, pc.name as category_name
      FROM promotions p
      LEFT JOIN product_categories pc ON pc.id = p.applies_to_category_id
      WHERE p.tenant_id = ${tenantId}
        AND p.is_active = true
        AND p.starts_at <= ${now}
        AND (p.ends_at IS NULL OR p.ends_at >= ${now})
        AND (p.max_uses IS NULL OR p.uses_count < p.max_uses)
        AND (p.min_order_amount IS NULL OR p.min_order_amount <= ${orderTotal})
        ${couponCode ? sql`AND (p.coupon_code IS NULL OR p.coupon_code = ${couponCode})` : sql`AND p.coupon_code IS NULL`}
      ORDER BY p.value DESC
    `;

    const applicablePromos = [];

    for (const promo of promos) {
      if (promo.scope === "all") {
        applicablePromos.push(calculateDiscount(promo, items));
      } else if (promo.scope === "category" && promo.appliesToCategoryId) {
        const categoryItems = items.filter((i) => i.categoryId === promo.appliesToCategoryId);
        if (categoryItems.length > 0) {
          applicablePromos.push(calculateDiscount(promo, categoryItems));
        }
      } else if (promo.scope === "product") {
        const [promoProducts] = await sql`
          SELECT array_agg(product_id) as ids FROM promotion_products WHERE promotion_id = ${promo.id}
        `;
        const productIds = promoProducts?.ids ?? [];
        const promoItems = items.filter((i) => productIds.includes(i.productId));
        if (promoItems.length > 0) {
          applicablePromos.push(calculateDiscount(promo, promoItems));
        }
      }
    }

    return applicablePromos;
  });
};

function calculateDiscount(promo: any, items: any[]) {
  const itemsTotal = items.reduce((s: number, i: any) => s + i.total, 0);
  let discountAmount = 0;

  if (promo.type === "percent") {
    discountAmount = parseFloat((itemsTotal * promo.value / 100).toFixed(2));
  } else if (promo.type === "fixed") {
    discountAmount = Math.min(promo.value, itemsTotal);
  } else if (promo.type === "bxgy") {
    // Buy X get Y free: calculat simplu per item
    const totalQty = items.reduce((s: number, i: any) => s + i.quantity, 0);
    const freeGroups = Math.floor(totalQty / (promo.buyQuantity + promo.getQuantity));
    const avgPrice = itemsTotal / totalQty;
    discountAmount = parseFloat((freeGroups * promo.getQuantity * avgPrice).toFixed(2));
  }

  return {
    promotionId: promo.id,
    promotionName: promo.name,
    type: promo.type,
    discountAmount,
    description: promo.description,
    scope: promo.scope,
  };
}
