import { prisma } from "@hotfix/db";
import { genericIngestSchema, textIngestSchema } from "@hotfix/shared";
import {
  normalizeGeneric,
  normalizeSentry,
  normalizeText,
  normalizeVercel,
} from "@hotfix/shared/logs";
import { type Request, Router } from "express";
import { hmac, safeEqual } from "../../lib/crypto";
import { HttpError, notFound } from "../../lib/errors";
import { param } from "../../lib/http";
import { rateLimit } from "../../middleware/rate-limit";
import { ingestEvents } from "./ingest.service";

export const ingestRouter = Router({ mergeParams: true });

ingestRouter.use(
  rateLimit({ limit: 1200, windowMs: 60_000, key: (req) => `ingest:${param(req, "key")}` }),
);

async function projectFor(req: Request) {
  const project = await prisma.project.findUnique({ where: { ingestKey: param(req, "key") } });
  if (!project) throw notFound("Ingest key");
  return project;
}

function rawBody(req: Request): Buffer {
  if (req.rawBody) return req.rawBody;
  return Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? ""));
}

/** Lets `hotfix init` (CLI) and the dashboard verify an ingest URL. */
ingestRouter.get("/", async (req, res) => {
  const project = await projectFor(req);
  res.json({
    ok: true,
    project: {
      id: project.id,
      name: project.name,
      repo: `${project.repoOwner}/${project.repoName}`,
    },
  });
});

// ── Vercel log drain ───────────────────────────────────────────────────────
ingestRouter.all("/vercel", async (req, res) => {
  const project = await projectFor(req);
  if (project.vercelVerifyToken) res.setHeader("x-vercel-verify", project.vercelVerifyToken);
  if (req.method !== "POST") return void res.status(200).json({ ok: true });

  if (project.vercelSecret) {
    const signature = String(req.headers["x-vercel-signature"] ?? "");
    if (!signature || !safeEqual(signature, hmac(rawBody(req), project.vercelSecret, "sha1"))) {
      throw new HttpError(401, "invalid_signature", "x-vercel-signature does not match");
    }
  }
  const result = await ingestEvents(project, normalizeVercel(req.body));
  res.json(result);
});

// ── Sentry webhook (internal integration or legacy webhooks plugin) ───────
ingestRouter.post("/sentry", async (req, res) => {
  const project = await projectFor(req);
  if (project.sentrySecret) {
    const signature = String(req.headers["sentry-hook-signature"] ?? "");
    if (!signature || !safeEqual(signature, hmac(rawBody(req), project.sentrySecret))) {
      throw new HttpError(401, "invalid_signature", "sentry-hook-signature does not match");
    }
  }
  const resource = String(req.headers["sentry-hook-resource"] ?? "");
  if (resource === "installation" || resource === "metric_alert")
    return void res.json({ accepted: 0, ignored: 1, incidents: [] });
  res.json(await ingestEvents(project, normalizeSentry(req.body)));
});

// ── Generic JSON events ────────────────────────────────────────────────────
ingestRouter.post("/events", async (req, res) => {
  const project = await projectFor(req);
  const body = genericIngestSchema.parse(req.body);
  const list = Array.isArray(body) ? body : "events" in body ? body.events : [body];
  res.json(
    await ingestEvents(
      project,
      list.map((e) => normalizeGeneric(e)),
    ),
  );
});

// ── Raw text logs: CLI wrapper, `docker logs | hotfix pipe`, etc. ──────────
ingestRouter.post("/text", async (req, res) => {
  const project = await projectFor(req);
  const input = textIngestSchema.parse(
    typeof req.body === "string" ? { text: req.body } : req.body,
  );
  res.json(await ingestEvents(project, normalizeText(input)));
});
