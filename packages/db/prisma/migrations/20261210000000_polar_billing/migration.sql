-- Billing moved from Dodo Payments to Polar. Polar customers are matched by the workspace id
-- (their external id), and Dodo-era states mean nothing to Polar, so they are cleared.
ALTER TABLE "Workspace" RENAME COLUMN "dodoCustomerId" TO "billingCustomerId";
ALTER INDEX "Workspace_dodoCustomerId_idx" RENAME TO "Workspace_billingCustomerId_idx";
UPDATE "Workspace" SET "subscriptionId" = NULL, "subscriptionStatus" = NULL,
  "subscriptionPlan" = NULL, "currentPeriodEnd" = NULL, "cancelAtPeriodEnd" = false,
  "subscriptionEventAt" = NULL, "billingCustomerId" = NULL,
  "subscribedAt" = NULL, "lapsedAt" = NULL, "dataClearedAt" = NULL
WHERE "subscriptionId" IS NOT NULL OR "billingCustomerId" IS NOT NULL
  OR "subscriptionStatus" IS NOT NULL OR "subscribedAt" IS NOT NULL;
