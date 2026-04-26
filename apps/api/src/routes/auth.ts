import type { FastifyPluginAsync } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { sql } from "../db/client";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  terminalId: z.string().uuid().optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string(),
});

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post("/login", async (req, reply) => {
    const body = loginSchema.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: "Invalid request", details: body.error.errors });
    }

    const { email, password } = body.data;

    const [user] = await sql`
      SELECT u.*, array_agg(us.store_id) FILTER (WHERE us.store_id IS NOT NULL) as store_ids
      FROM users u
      LEFT JOIN user_stores us ON us.user_id = u.id
      WHERE u.email = ${email} AND u.is_active = true
      GROUP BY u.id
    `;

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return reply.code(401).send({ error: "Email sau parolă incorectă" });
    }

    await sql`UPDATE users SET last_login_at = NOW() WHERE id = ${user.id}`;

    const payload = {
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      storeIds: user.storeIds ?? [],
    };

    const accessToken = app.jwt.sign(payload, { expiresIn: "15m" });
    const refreshToken = app.jwt.sign(
      { sub: user.id, type: "refresh" },
      { expiresIn: "7d" }
    );

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await sql`
      INSERT INTO refresh_tokens (user_id, token, expires_at)
      VALUES (${user.id}, ${refreshToken}, ${expiresAt})
    `;

    return {
      accessToken,
      refreshToken,
      expiresIn: 900,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        tenantId: user.tenantId,
        storeIds: user.storeIds ?? [],
      },
    };
  });

  app.post("/refresh", async (req, reply) => {
    const body = refreshSchema.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: "Invalid request" });
    }

    const { refreshToken } = body.data;

    let decoded: any;
    try {
      decoded = app.jwt.verify(refreshToken);
    } catch {
      return reply.code(401).send({ error: "Invalid refresh token" });
    }

    const [stored] = await sql`
      SELECT rt.*, u.role, u.tenant_id, u.is_active
      FROM refresh_tokens rt
      JOIN users u ON u.id = rt.user_id
      WHERE rt.token = ${refreshToken} AND rt.expires_at > NOW()
    `;

    if (!stored || !stored.isActive) {
      return reply.code(401).send({ error: "Token invalid sau expirat" });
    }

    // Rotatie token
    await sql`DELETE FROM refresh_tokens WHERE token = ${refreshToken}`;

    const [storeIds] = await sql`
      SELECT array_agg(store_id) as ids FROM user_stores WHERE user_id = ${decoded.sub}
    `;

    const payload = {
      sub: decoded.sub,
      tenantId: stored.tenantId,
      role: stored.role,
      storeIds: storeIds?.ids ?? [],
    };

    const newAccessToken = app.jwt.sign(payload, { expiresIn: "15m" });
    const newRefreshToken = app.jwt.sign(
      { sub: decoded.sub, type: "refresh" },
      { expiresIn: "7d" }
    );

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await sql`
      INSERT INTO refresh_tokens (user_id, token, expires_at)
      VALUES (${decoded.sub}, ${newRefreshToken}, ${expiresAt})
    `;

    return { accessToken: newAccessToken, refreshToken: newRefreshToken, expiresIn: 900 };
  });

  app.post("/logout", { onRequest: [app.authenticate] }, async (req, reply) => {
    const body = req.body as any;
    if (body?.refreshToken) {
      await sql`DELETE FROM refresh_tokens WHERE token = ${body.refreshToken}`;
    }
    return { success: true };
  });

  app.get("/me", { onRequest: [app.authenticate] }, async (req) => {
    const [user] = await sql`
      SELECT u.id, u.email, u.first_name, u.last_name, u.role, u.tenant_id,
             array_agg(us.store_id) FILTER (WHERE us.store_id IS NOT NULL) as store_ids
      FROM users u
      LEFT JOIN user_stores us ON us.user_id = u.id
      WHERE u.id = ${req.user.sub}
      GROUP BY u.id
    `;
    return user;
  });

  // Login rapid cu PIN (pentru schimburi la casa)
  app.post("/pin-login", async (req, reply) => {
    const body = req.body as { pin: string; terminalId: string };
    if (!body.pin || !body.terminalId) {
      return reply.code(400).send({ error: "PIN si terminal required" });
    }

    const [terminal] = await sql`
      SELECT tenant_id FROM terminals WHERE id = ${body.terminalId} AND is_active = true
    `;
    if (!terminal) {
      return reply.code(404).send({ error: "Terminal negasit" });
    }

    const [user] = await sql`
      SELECT u.*, array_agg(us.store_id) as store_ids
      FROM users u
      LEFT JOIN user_stores us ON us.user_id = u.id
      WHERE u.pin = ${body.pin} AND u.tenant_id = ${terminal.tenantId} AND u.is_active = true
      GROUP BY u.id
    `;

    if (!user) {
      return reply.code(401).send({ error: "PIN incorect" });
    }

    const accessToken = app.jwt.sign(
      { sub: user.id, tenantId: user.tenantId, role: user.role, storeIds: user.storeIds ?? [] },
      { expiresIn: "8h" }
    );

    return { accessToken, user: { id: user.id, firstName: user.firstName, lastName: user.lastName, role: user.role } };
  });
};
