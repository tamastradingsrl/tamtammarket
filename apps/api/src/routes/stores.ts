import type { FastifyPluginAsync } from "fastify";
import { sql } from "../db/client";

export const storeRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", { onRequest: [app.authenticate] }, async (req) => {
    return sql`SELECT * FROM stores WHERE tenant_id = ${req.user.tenantId} AND is_active = true ORDER BY name`;
  });

  app.post("/", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (req.user.role !== "admin") {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const body = req.body as { name: string; address?: string; county?: string; phone?: string; fiscalSerial?: string };
    const [store] = await sql`
      INSERT INTO stores (tenant_id, name, address, county, phone, fiscal_serial)
      VALUES (${req.user.tenantId}, ${body.name}, ${body.address ?? null}, ${body.county ?? null}, ${body.phone ?? null}, ${body.fiscalSerial ?? null})
      RETURNING *
    `;
    return reply.code(201).send(store);
  });

  app.patch("/:id", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const { id } = req.params as { id: string };
    const body = req.body as any;
    const allowed = ["name", "address", "county", "phone", "fiscal_serial", "is_active"];
    const updates: Record<string, any> = {};
    for (const key of allowed) {
      if (body[key] !== undefined) updates[key] = body[key];
    }
    const [updated] = await sql`
      UPDATE stores SET ${sql(updates)} WHERE id = ${id} AND tenant_id = ${req.user.tenantId}
      RETURNING *
    `;
    if (!updated) return reply.code(404).send({ error: "Magazin negasit" });
    return updated;
  });

  // Terminale per magazin
  app.get("/:storeId/terminals", { onRequest: [app.authenticate] }, async (req) => {
    const { storeId } = req.params as { storeId: string };
    return sql`SELECT * FROM terminals WHERE store_id = ${storeId} AND tenant_id = ${req.user.tenantId} ORDER BY name`;
  });

  app.post("/:storeId/terminals", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (req.user.role !== "admin") {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    const { storeId } = req.params as { storeId: string };
    const body = req.body as { name: string; printerType?: string; printerConfig?: any };
    const [terminal] = await sql`
      INSERT INTO terminals (store_id, tenant_id, name, printer_type, printer_config)
      VALUES (${storeId}, ${req.user.tenantId}, ${body.name}, ${body.printerType ?? "none"}, ${JSON.stringify(body.printerConfig ?? {})})
      RETURNING *
    `;
    return reply.code(201).send(terminal);
  });
};
