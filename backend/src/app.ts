import express, { type NextFunction, type Request, type Response } from "express";
import { loadAuth } from "./auth";
import type { Config } from "./context";
import type { Collections } from "./db";
import { errorHandler, HttpError } from "./http";
import { adminRoutes } from "./routes/admin";
import { authRoutes } from "./routes/auth";
import { catalogRoutes } from "./routes/catalog";
import { meRoutes } from "./routes/me";
import { orderRoutes } from "./routes/orders";

export function createApp(c: Collections, config: Config & { corsOrigins?: string[] }) {
  const ctx = { c, config };
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", "loopback");
  // The raw bytes are kept because the payment webhook's signature is computed over them.
  app.use(express.json({ limit: "200kb", verify: (req, _res, buf) => { (req as Request & { rawBody?: Buffer }).rawBody = buf; } }));

  // CORS only for listed origins (the Vite dev proxy makes it unnecessary locally).
  const origins = new Set(config.corsOrigins ?? []);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && origins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE");
      if (req.method === "OPTIONS") return res.status(204).end();
    }
    next();
  });

  app.get("/api/health", (_req, res) => { res.json({ ok: true }); });

  const api = express.Router();
  api.use(loadAuth(c, config.jwtSecret));
  api.use("/auth", authRoutes(ctx));
  api.use(catalogRoutes(ctx));
  api.use(meRoutes(ctx));
  api.use(orderRoutes(ctx));
  api.use(adminRoutes(ctx));
  api.use((_req, _res, next) => next(new HttpError(404, "No such API route")));
  app.use("/api", api);

  app.use(errorHandler);
  return app;
}
