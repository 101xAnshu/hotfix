import type { Router } from "express";

/**
 * Every feature lives in its own module folder (routes + service + mappers).
 * Modules register their routers here so `app.ts` stays tiny.
 */
export function registerModules(v1: Router) {
  void v1;
}
