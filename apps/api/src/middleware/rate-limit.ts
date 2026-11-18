import type { Request, RequestHandler } from "express";
import { tooManyRequests } from "../lib/errors";

interface Bucket {
  tokens: number;
  updatedAt: number;
}

/**
 * In-memory token bucket. Good enough for a single self-hosted instance;
 * swap for Redis if you run several API instances.
 */
export function rateLimit(opts: {
  /** Requests allowed per window. */
  limit: number;
  windowMs: number;
  key?: (req: Request) => string;
}): RequestHandler {
  const buckets = new Map<string, Bucket>();
  const refillPerMs = opts.limit / opts.windowMs;

  setInterval(() => {
    const cutoff = Date.now() - opts.windowMs * 2;
    for (const [k, b] of buckets) if (b.updatedAt < cutoff) buckets.delete(k);
  }, opts.windowMs).unref?.();

  return (req, res, next) => {
    const key = opts.key?.(req) ?? req.ip ?? "anon";
    const now = Date.now();
    const bucket = buckets.get(key) ?? { tokens: opts.limit, updatedAt: now };
    bucket.tokens = Math.min(opts.limit, bucket.tokens + (now - bucket.updatedAt) * refillPerMs);
    bucket.updatedAt = now;
    if (bucket.tokens < 1) {
      res.setHeader("Retry-After", Math.ceil((1 - bucket.tokens) / refillPerMs / 1000));
      return next(tooManyRequests());
    }
    bucket.tokens -= 1;
    buckets.set(key, bucket);
    next();
  };
}
