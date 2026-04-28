import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import { sql } from "./db/client";
import type { JwtPayload } from "@tamtam/shared";

export async function buildServer() {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? "info",
      transport:
        process.env.NODE_ENV === "development"
          ? { target: "pino-pretty" }
          : undefined,
    },
  });

  // CORS
  await app.register(cors, {
    origin: process.env.CORS_ORIGIN?.split(",") ?? ["http://localhost:5173"],
    credentials: true,
  });

  // Rate limiting
  await app.register(rateLimit, {
    max: 200,
    timeWindow: "1 minute",
  });

  // JWT
  await app.register(jwt, {
    secret: process.env.JWT_SECRET ?? "tamtam-dev-secret-change-in-prod",
    sign: { expiresIn: process.env.JWT_EXPIRES_IN ?? "15m" },
  });

  // Decorator: verifica autentificare
  app.decorate("authenticate", async function (request: any, reply: any) {
    try {
      await request.jwtVerify();
    } catch {
      reply.code(401).send({ error: "Unauthorized" });
    }
  });

  // Health check
  app.get("/health", async () => {
    const [row] = await sql`SELECT NOW() as time`;
    return { status: "ok", time: row.time, version: "0.1.0" };
  });

  // Routes
  const { authRoutes } = await import("./routes/auth");
  const { tenantRoutes } = await import("./routes/tenants");
  const { storeRoutes } = await import("./routes/stores");
  const { productRoutes } = await import("./routes/products");
  const { inventoryRoutes } = await import("./routes/inventory");
  const { salesRoutes } = await import("./routes/sales");
  const { reportRoutes } = await import("./routes/reports");
  const { customerRoutes } = await import("./routes/customers");
  const { procurementRoutes } = await import("./routes/procurement");
  const { promotionRoutes } = await import("./routes/promotions");
  const { expenseRoutes } = await import("./routes/expenses");

  await app.register(authRoutes, { prefix: "/api/auth" });
  await app.register(tenantRoutes, { prefix: "/api/tenants" });
  await app.register(storeRoutes, { prefix: "/api/stores" });
  await app.register(productRoutes, { prefix: "/api/products" });
  await app.register(inventoryRoutes, { prefix: "/api/inventory" });
  await app.register(salesRoutes, { prefix: "/api/sales" });
  await app.register(reportRoutes, { prefix: "/api/reports" });
  await app.register(customerRoutes, { prefix: "/api/customers" });
  await app.register(procurementRoutes, { prefix: "/api/procurement" });
  await app.register(promotionRoutes, { prefix: "/api/promotions" });
  await app.register(expenseRoutes, { prefix: "/api/expenses" });

  return app;
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: any, reply: any) => Promise<void>;
  }
  interface FastifyRequest {
    user: JwtPayload;
  }
}
