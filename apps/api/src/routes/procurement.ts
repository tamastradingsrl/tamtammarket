import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { sql } from "../db/client";

const supplierSchema = z.object({
  name: z.string().min(2).max(255),
  cui: z.string().max(20).optional(),
  address: z.string().optional(),
  phone: z.string().max(20).optional(),
  email: z.string().email().optional(),
  contactPerson: z.string().max(100).optional(),
});

const poItemSchema = z.object({
  productId: z.string().uuid().optional(),
  productName: z.string().min(1),
  productBarcode: z.string().optional(),
  unit: z.string().default("buc"),
  quantityOrdered: z.number().positive(),
  unitPurchasePrice: z.number().positive(),
  vatRate: z.number().min(0).max(100).default(19),
});

const createPOSchema = z.object({
  storeId: z.string().uuid(),
  supplierId: z.string().uuid(),
  expectedAt: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(poItemSchema).min(1),
});

const receiveItemSchema = z.object({
  itemId: z.string().uuid(),
  quantityReceived: z.number().positive(),
  newPurchasePrice: z.number().positive().optional(),
});

const receivePOSchema = z.object({
  items: z.array(receiveItemSchema).min(1),
  notes: z.string().optional(),
});

export const procurementRoutes: FastifyPluginAsync = async (app) => {
  // ── FURNIZORI ──────────────────────────────────────────────

  app.get("/suppliers", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as { search?: string; active?: string };

    return sql`
      SELECT s.*,
        COUNT(po.id)::int as total_orders,
        COALESCE(SUM(po.total), 0)::numeric(12,2) as total_ordered_value
      FROM suppliers s
      LEFT JOIN purchase_orders po ON po.supplier_id = s.id AND po.status != 'cancelled'
      WHERE s.tenant_id = ${tenantId}
        ${q.active !== "false" ? sql`AND s.is_active = true` : sql``}
        ${q.search ? sql`AND s.name ILIKE ${"%" + q.search + "%"}` : sql``}
      GROUP BY s.id
      ORDER BY s.name
    `;
  });

  app.post("/suppliers", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const body = supplierSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide", details: body.error.errors });

    const { tenantId } = req.user;
    const { name, cui, address, phone, email } = body.data;

    const [supplier] = await sql`
      INSERT INTO suppliers (tenant_id, name, cui, address, phone, email)
      VALUES (${tenantId}, ${name}, ${cui ?? null}, ${address ?? null}, ${phone ?? null}, ${email ?? null})
      RETURNING *
    `;
    return reply.code(201).send(supplier);
  });

  app.patch("/suppliers/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;
    const body = supplierSchema.partial().safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide" });

    const { name, cui, address, phone, email } = body.data;
    const [supplier] = await sql`
      UPDATE suppliers SET
        name = COALESCE(${name ?? null}, name),
        cui = COALESCE(${cui ?? null}, cui),
        address = COALESCE(${address ?? null}, address),
        phone = COALESCE(${phone ?? null}, phone),
        email = COALESCE(${email ?? null}, email)
      WHERE id = ${id} AND tenant_id = ${tenantId}
      RETURNING *
    `;
    if (!supplier) return reply.code(404).send({ error: "Furnizor negasit" });
    return supplier;
  });

  // ── COMENZI ACHIZITIE ──────────────────────────────────────

  app.get("/purchase-orders", { onRequest: [app.authenticate] }, async (req) => {
    const { tenantId } = req.user;
    const q = req.query as {
      storeId?: string; supplierId?: string; status?: string;
      from?: string; to?: string; page?: string; limit?: string;
    };
    const page = Math.max(1, parseInt(q.page ?? "1", 10));
    const limit = Math.min(parseInt(q.limit ?? "30", 10), 100);
    const offset = (page - 1) * limit;

    const orders = await sql`
      SELECT po.*,
        s.name as supplier_name, s.phone as supplier_phone,
        st.name as store_name,
        u.first_name as created_by_first, u.last_name as created_by_last,
        COUNT(poi.id)::int as item_count
      FROM purchase_orders po
      JOIN suppliers s ON s.id = po.supplier_id
      JOIN stores st ON st.id = po.store_id
      JOIN users u ON u.id = po.user_id
      LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
      WHERE po.tenant_id = ${tenantId}
        ${q.storeId ? sql`AND po.store_id = ${q.storeId}` : sql``}
        ${q.supplierId ? sql`AND po.supplier_id = ${q.supplierId}` : sql``}
        ${q.status ? sql`AND po.status = ${q.status}` : sql``}
        ${q.from ? sql`AND po.created_at >= ${q.from}` : sql``}
        ${q.to ? sql`AND po.created_at <= ${q.to + "T23:59:59"}` : sql``}
      GROUP BY po.id, s.name, s.phone, st.name, u.first_name, u.last_name
      ORDER BY po.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const [{ count }] = await sql`
      SELECT COUNT(*)::int as count FROM purchase_orders
      WHERE tenant_id = ${tenantId}
        ${q.status ? sql`AND status = ${q.status}` : sql``}
    `;

    return { data: orders, pagination: { page, limit, total: count, pages: Math.ceil(count / limit) } };
  });

  app.post("/purchase-orders", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const body = createPOSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide", details: body.error.errors });

    const { tenantId, sub: userId } = req.user;
    const { storeId, supplierId, expectedAt, notes, items } = body.data;

    // Verifica furnizor
    const [supplier] = await sql`SELECT id FROM suppliers WHERE id = ${supplierId} AND tenant_id = ${tenantId}`;
    if (!supplier) return reply.code(400).send({ error: "Furnizor invalid" });

    // Genereaza numar comanda
    const [lastPO] = await sql`
      SELECT order_number FROM purchase_orders WHERE tenant_id = ${tenantId}
      ORDER BY created_at DESC LIMIT 1
    `;
    const lastNum = lastPO ? parseInt(lastPO.orderNumber.split("-").pop() ?? "0", 10) : 0;
    const orderNumber = `CM-${new Date().getFullYear()}-${String(lastNum + 1).padStart(5, "0")}`;

    // Calcule
    let subtotal = 0;
    let vatTotal = 0;
    const enrichedItems = items.map((item) => {
      const itemSubtotal = parseFloat((item.quantityOrdered * item.unitPurchasePrice).toFixed(2));
      const vatAmount = parseFloat((itemSubtotal * item.vatRate / 100).toFixed(2));
      subtotal += itemSubtotal;
      vatTotal += vatAmount;
      return { ...item, subtotal: itemSubtotal, vatAmount, total: itemSubtotal + vatAmount };
    });

    subtotal = parseFloat(subtotal.toFixed(2));
    vatTotal = parseFloat(vatTotal.toFixed(2));
    const total = parseFloat((subtotal + vatTotal).toFixed(2));

    const po = await sql.begin(async (tx) => {
      const [newPO] = await tx`
        INSERT INTO purchase_orders (
          tenant_id, store_id, supplier_id, user_id, order_number,
          expected_at, notes, subtotal, vat_total, total
        ) VALUES (
          ${tenantId}, ${storeId}, ${supplierId}, ${userId}, ${orderNumber},
          ${expectedAt ?? null}, ${notes ?? null}, ${subtotal}, ${vatTotal}, ${total}
        ) RETURNING *
      `;

      for (const item of enrichedItems) {
        await tx`
          INSERT INTO purchase_order_items (
            purchase_order_id, product_id, product_name, product_barcode, unit,
            quantity_ordered, unit_purchase_price, vat_rate, subtotal, vat_amount, total
          ) VALUES (
            ${newPO.id}, ${item.productId ?? null}, ${item.productName},
            ${item.productBarcode ?? null}, ${item.unit},
            ${item.quantityOrdered}, ${item.unitPurchasePrice}, ${item.vatRate},
            ${item.subtotal}, ${item.vatAmount}, ${item.total}
          )
        `;
      }

      return newPO;
    });

    return reply.code(201).send(po);
  });

  app.get("/purchase-orders/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;

    const [po] = await sql`
      SELECT po.*,
        s.name as supplier_name, s.cui as supplier_cui, s.phone as supplier_phone, s.email as supplier_email,
        st.name as store_name,
        u.first_name as created_by_first, u.last_name as created_by_last,
        json_agg(
          jsonb_build_object(
            'id', poi.id,
            'productId', poi.product_id,
            'productName', poi.product_name,
            'productBarcode', poi.product_barcode,
            'unit', poi.unit,
            'quantityOrdered', poi.quantity_ordered,
            'quantityReceived', poi.quantity_received,
            'unitPurchasePrice', poi.unit_purchase_price,
            'vatRate', poi.vat_rate,
            'subtotal', poi.subtotal,
            'vatAmount', poi.vat_amount,
            'total', poi.total
          ) ORDER BY poi.id
        ) as items
      FROM purchase_orders po
      JOIN suppliers s ON s.id = po.supplier_id
      JOIN stores st ON st.id = po.store_id
      JOIN users u ON u.id = po.user_id
      LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
      WHERE po.id = ${id} AND po.tenant_id = ${tenantId}
      GROUP BY po.id, s.name, s.cui, s.phone, s.email, st.name, u.first_name, u.last_name
    `;

    if (!po) return reply.code(404).send({ error: "Comanda negasita" });
    return po;
  });

  // Schimba status PO (draft -> sent -> received/cancelled)
  app.patch("/purchase-orders/:id/status", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const { id } = req.params as { id: string };
    const { tenantId } = req.user;
    const { status } = req.body as { status: string };

    const validTransitions: Record<string, string[]> = {
      draft: ["sent", "cancelled"],
      sent: ["partial", "received", "cancelled"],
      partial: ["received", "cancelled"],
    };

    const [po] = await sql`SELECT id, status FROM purchase_orders WHERE id = ${id} AND tenant_id = ${tenantId}`;
    if (!po) return reply.code(404).send({ error: "Comanda negasita" });

    if (!validTransitions[po.status]?.includes(status)) {
      return reply.code(400).send({ error: `Tranzitie invalida: ${po.status} -> ${status}` });
    }

    const [updated] = await sql`
      UPDATE purchase_orders SET status = ${status}, updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;
    return updated;
  });

  // Receptioneaza marfa (creeaza miscari de stoc + actualizeaza pret achizitie)
  app.post("/purchase-orders/:id/receive", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const { id } = req.params as { id: string };
    const { tenantId, sub: userId } = req.user;

    const body = receivePOSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Date invalide", details: body.error.errors });

    const [po] = await sql`
      SELECT po.*, st.id as store_id
      FROM purchase_orders po
      JOIN stores st ON st.id = po.store_id
      WHERE po.id = ${id} AND po.tenant_id = ${tenantId} AND po.status IN ('sent','partial','draft')
    `;
    if (!po) return reply.code(404).send({ error: "Comanda negasita sau deja receptionata" });

    const { items, notes } = body.data;

    await sql.begin(async (tx) => {
      for (const recv of items) {
        const [poItem] = await tx`
          SELECT poi.*, po.store_id FROM purchase_order_items poi
          JOIN purchase_orders po ON po.id = poi.purchase_order_id
          WHERE poi.id = ${recv.itemId} AND poi.purchase_order_id = ${id}
        `;
        if (!poItem) continue;

        await tx`
          UPDATE purchase_order_items
          SET quantity_received = quantity_received + ${recv.quantityReceived}
          WHERE id = ${recv.itemId}
        `;

        if (poItem.productId) {
          // Miscare de stoc - receptie
          await tx`
            INSERT INTO stock_movements (product_id, store_id, user_id, type, quantity, reference_id, note)
            VALUES (${poItem.productId}, ${po.storeId}, ${userId}, 'reception',
                    ${recv.quantityReceived}, ${id}, ${notes ?? `Receptie ${po.orderNumber}`})
          `;

          // Actualizeaza pretul de achizitie daca e specificat
          if (recv.newPurchasePrice) {
            await tx`
              UPDATE products SET purchase_price = ${recv.newPurchasePrice}
              WHERE id = ${poItem.productId} AND tenant_id = ${tenantId}
            `;
          }
        }
      }

      // Verifica daca toate articolele au fost receptionate
      const [{ allReceived }] = await tx`
        SELECT BOOL_AND(quantity_received >= quantity_ordered) as all_received
        FROM purchase_order_items WHERE purchase_order_id = ${id}
      `;

      const newStatus = allReceived ? "received" : "partial";
      await tx`
        UPDATE purchase_orders SET
          status = ${newStatus},
          received_at = CASE WHEN ${newStatus} = 'received' THEN NOW() ELSE received_at END,
          updated_at = NOW()
        WHERE id = ${id}
      `;
    });

    const [updated] = await sql`SELECT * FROM purchase_orders WHERE id = ${id}`;
    return updated;
  });
};
