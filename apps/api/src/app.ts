import express, { type Express, Router } from "express";
import { trustProxy } from "./config/env";
import { errorHandler, notFoundHandler } from "./lib/errors";
import { registerModules } from "./modules";
import { authRouter } from "./modules/auth/auth.routes";

export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxy);

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "DENY");
    next();
  });

  // Keep the raw body around: webhook signatures (Vercel, Sentry) are computed over it.
  const keepRaw = (req: express.Request, _res: unknown, buf: Buffer) => {
    req.rawBody = buf;
  };
  app.use(express.json({ limit: "5mb", verify: keepRaw }));
  app.use(
    express.text({ type: ["text/plain", "application/x-ndjson"], limit: "5mb", verify: keepRaw }),
  );

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "hotfix-api", time: new Date().toISOString() });
  });

  const v1 = Router();
  v1.use("/auth", authRouter);
  registerModules(v1);
  app.use("/v1", v1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
