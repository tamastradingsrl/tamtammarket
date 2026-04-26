import type { FastifyPluginAsync } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { sql } from "../db/client";
import { VAT_RATES_RO } from "@tamtam/shared";

const onboardSchema = z.object({
  tenant: z.object({
    name: z.string().min(2),
    cui: z.string().min(6),
    regCom: z.string().optional(),
    address: z.string().optional(),
    county: z.string().optional(),
    email: z.string().email(),
    phone: z.string().optional(),
  }),
  store: z.object({
    name: z.string().min(2),
    address: z.string().optional(),
    county: z.string().optional(),
  }),
  admin: z.object({
    email: z.string().email(),
    password: z.string().min(8),
    firstName: z.string().min(1),
    lastName: z.string().min(1),
  }),
});

export const tenantRoutes: FastifyPluginAsync = async (app) => {
  // Onboarding tenant nou (inregistrare SaaS)
  app.post("/onboard", async (req, reply) => {
    const body = onboardSchema.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: "Date invalide", details: body.error.errors });
    }

    const { tenant: t, store: s, admin: a } = body.data;

    const existing = await sql`SELECT id FROM tenants WHERE cui = ${t.cui}`;
    if (existing.length > 0) {
      return reply.code(409).send({ error: "CUI-ul este deja inregistrat" });
    }

    const emailExists = await sql`SELECT id FROM users WHERE email = ${a.email}`;
    if (emailExists.length > 0) {
      return reply.code(409).send({ error: "Emailul este deja folosit" });
    }

    const result = await sql.begin(async (tx) => {
      const [tenant] = await tx`
        INSERT INTO tenants (name, cui, reg_com, address, county, email, phone)
        VALUES (${t.name}, ${t.cui}, ${t.regCom ?? null}, ${t.address ?? null}, ${t.county ?? null}, ${t.email}, ${t.phone ?? null})
        RETURNING id
      `;

      const [store] = await tx`
        INSERT INTO stores (tenant_id, name, address, county)
        VALUES (${tenant.id}, ${s.name}, ${s.address ?? null}, ${s.county ?? null})
        RETURNING id
      `;

      const [terminal] = await tx`
        INSERT INTO terminals (store_id, tenant_id, name, printer_type)
        VALUES (${store.id}, ${tenant.id}, 'Casa 1', 'none')
        RETURNING id
      `;

      const hash = await bcrypt.hash(a.password, 12);
      const [user] = await tx`
        INSERT INTO users (tenant_id, email, password_hash, first_name, last_name, role)
        VALUES (${tenant.id}, ${a.email}, ${hash}, ${a.firstName}, ${a.lastName}, 'admin')
        RETURNING id
      `;

      await tx`INSERT INTO user_stores (user_id, store_id) VALUES (${user.id}, ${store.id})`;

      // Rate TVA standard Romania
      for (const vat of VAT_RATES_RO) {
        await tx`
          INSERT INTO vat_rates (tenant_id, name, rate, is_default)
          VALUES (${tenant.id}, ${vat.name}, ${vat.rate}, ${vat.rate === 19})
        `;
      }

      return { tenantId: tenant.id, storeId: store.id, terminalId: terminal.id, userId: user.id };
    });

    return reply.code(201).send({
      message: "Cont creat cu succes! Perioada de trial: 30 zile.",
      ...result,
    });
  });

  // Date tenant curent
  app.get("/me", { onRequest: [app.authenticate] }, async (req) => {
    const [tenant] = await sql`SELECT * FROM tenants WHERE id = ${req.user.tenantId}`;
    const stores = await sql`SELECT * FROM stores WHERE tenant_id = ${req.user.tenantId} AND is_active = true ORDER BY name`;
    const terminals = await sql`SELECT * FROM terminals WHERE tenant_id = ${req.user.tenantId} AND is_active = true`;

    return { tenant, stores, terminals };
  });

  // Update date tenant
  app.patch("/me", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (req.user.role !== "admin") {
      return reply.code(403).send({ error: "Numai adminul poate modifica datele firmei" });
    }
    const body = req.body as any;
    const allowed = ["name", "address", "county", "phone"];
    const updates: Record<string, any> = {};
    for (const key of allowed) {
      if (body[key] !== undefined) updates[key] = body[key];
    }
    if (!Object.keys(updates).length) {
      return reply.code(400).send({ error: "Nicio modificare" });
    }
    const [updated] = await sql`UPDATE tenants SET ${sql(updates)} WHERE id = ${req.user.tenantId} RETURNING *`;
    return updated;
  });

  // Utilizatori
  app.get("/users", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (!["admin", "manager"].includes(req.user.role)) {
      return reply.code(403).send({ error: "Permisiune insuficienta" });
    }
    return sql`
      SELECT u.id, u.email, u.first_name, u.last_name, u.role, u.is_active, u.last_login_at,
             array_agg(us.store_id) FILTER (WHERE us.store_id IS NOT NULL) as store_ids
      FROM users u
      LEFT JOIN user_stores us ON us.user_id = u.id
      WHERE u.tenant_id = ${req.user.tenantId}
      GROUP BY u.id ORDER BY u.first_name
    `;
  });

  app.post("/users", { onRequest: [app.authenticate] }, async (req, reply) => {
    if (req.user.role !== "admin") {
      return reply.code(403).send({ error: "Numai adminul poate adauga utilizatori" });
    }
    const body = req.body as {
      email: string; password: string; firstName: string; lastName: string;
      role: string; storeIds: string[]; pin?: string;
    };

    const hash = await bcrypt.hash(body.password, 12);
    const [user] = await sql`
      INSERT INTO users (tenant_id, email, password_hash, first_name, last_name, role, pin)
      VALUES (${req.user.tenantId}, ${body.email}, ${hash}, ${body.firstName}, ${body.lastName}, ${body.role}, ${body.pin ?? null})
      RETURNING id, email, first_name, last_name, role
    `;

    if (body.storeIds?.length) {
      for (const storeId of body.storeIds) {
        await sql`INSERT INTO user_stores (user_id, store_id) VALUES (${user.id}, ${storeId}) ON CONFLICT DO NOTHING`;
      }
    }

    return reply.code(201).send(user);
  });
};
