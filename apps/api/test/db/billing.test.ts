import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { prisma } from "@hotfix/db";
import { env } from "../../src/config/env";
import { encryptJson } from "../../src/lib/crypto";
import {
  applyWebhook,
  billingState,
  hasAccess,
  workspaceHasAccess,
} from "../../src/modules/billing/billing.service";
import type { DodoEvent } from "../../src/modules/billing/dodo";
import { jobAllowed, sweepLapsedWorkspaces } from "../../src/modules/billing/gate";
import { incident, project, resetDb, workspace } from "./harness";

function enableBilling() {
  env.HOSTED = true;
  env.DODO_API_KEY = "dodo_test_x";
  env.DODO_WEBHOOK_SECRET = "whsec_eA==";
  env.DODO_PRODUCT_MONTHLY = "pdt_monthly";
  env.DODO_PRODUCT_YEARLY = "pdt_yearly";
}

const at = (minutes: number) => new Date(Date.UTC(2027, 0, 1, 0, minutes)).toISOString();
const future = new Date(Date.now() + 20 * 24 * 60 * 60_000).toISOString();

function event(type: string, data: Partial<DodoEvent["data"]>, minutes = 0): DodoEvent {
  return { type, timestamp: at(minutes), data: { subscription_id: "sub_1", ...data } };
}

describe.skipIf(!process.env.TEST_DATABASE_URL)("billing", () => {
  beforeEach(async () => {
    await resetDb();
    enableBilling();
  });
  afterEach(() => {
    env.HOSTED = false;
    env.DODO_API_KEY = undefined;
    env.DODO_WEBHOOK_SECRET = undefined;
  });

  test("activation via checkout metadata grants access and records the plan", async () => {
    const w = await workspace();
    expect(await workspaceHasAccess(w.id)).toBe(false);
    const result = await applyWebhook(
      "msg_1",
      event("subscription.active", {
        status: "active",
        product_id: "pdt_yearly",
        next_billing_date: future,
        customer: { customer_id: "cus_1", email: "a@example.com" },
        metadata: { workspace_id: w.id },
      }),
    );
    expect(result).toBe("applied");
    const saved = await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } });
    expect(saved).toMatchObject({
      subscriptionId: "sub_1",
      dodoCustomerId: "cus_1",
      subscriptionStatus: "active",
      subscriptionPlan: "yearly",
      lapsedAt: null,
    });
    expect(await workspaceHasAccess(w.id)).toBe(true);
  });

  test("a redelivered webhook is applied once; an older event changes nothing", async () => {
    const w = await workspace();
    const active = event(
      "subscription.active",
      { status: "active", metadata: { workspace_id: w.id } },
      10,
    );
    expect(await applyWebhook("msg_1", active)).toBe("applied");
    expect(await applyWebhook("msg_1", active)).toBe("duplicate");
    const late = event("subscription.on_hold", { status: "on_hold" }, 5);
    expect(await applyWebhook("msg_2", late)).toBe("ignored");
    const saved = await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } });
    expect(saved.subscriptionStatus).toBe("active");
    expect(await prisma.billingEvent.count()).toBe(2);
  });

  test("matched by owner email when the metadata is missing", async () => {
    const w = await workspace();
    const u = await prisma.user.create({ data: { name: "Ann", email: "ann@example.com" } });
    await prisma.membership.create({ data: { userId: u.id, workspaceId: w.id, role: "owner" } });
    await applyWebhook(
      "msg_1",
      event("subscription.active", { status: "active", customer: { email: "ann@example.com" } }),
    );
    const saved = await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } });
    expect(saved.subscriptionStatus).toBe("active");
  });

  test("cancelling keeps access until the period ends, then the workspace lapses", async () => {
    const w = await workspace();
    await applyWebhook(
      "m1",
      event("subscription.active", { status: "active", metadata: { workspace_id: w.id } }, 1),
    );
    await applyWebhook(
      "m2",
      event("subscription.cancelled", { status: "cancelled", next_billing_date: future }, 2),
    );
    let saved = await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } });
    expect(hasAccess(saved)).toBe(true);
    expect(saved.lapsedAt).toBeNull();

    await applyWebhook(
      "m3",
      event("subscription.expired", { status: "expired", next_billing_date: at(0) }, 3),
    );
    saved = await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } });
    expect(hasAccess(saved)).toBe(false);
    expect(saved.lapsedAt).not.toBeNull();
  });

  test("an old subscription ending doesn't end the current one", async () => {
    const w = await workspace();
    await applyWebhook(
      "m1",
      event(
        "subscription.active",
        { subscription_id: "sub_new", status: "active", metadata: { workspace_id: w.id } },
        1,
      ),
    );
    expect(
      await applyWebhook(
        "m2",
        event(
          "subscription.cancelled",
          { subscription_id: "sub_old", status: "cancelled", metadata: { workspace_id: w.id } },
          2,
        ),
      ),
    ).toBe("ignored");
    const saved = await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } });
    expect(saved.subscriptionId).toBe("sub_new");
    expect(saved.subscriptionStatus).toBe("active");
  });

  test("unknown workspaces and other event types are recorded and ignored", async () => {
    expect(await applyWebhook("m1", event("subscription.active", { status: "active" }))).toBe(
      "ignored",
    );
    expect(
      await applyWebhook("m2", { type: "payment.succeeded", timestamp: at(0), data: {} }),
    ).toBe("ignored");
    expect(await prisma.billingEvent.count()).toBe(2);
  });

  test("self-hosted: billing off, everything allowed", async () => {
    env.HOSTED = false;
    const w = await workspace();
    expect(await workspaceHasAccess(w.id)).toBe(true);
    const u = await prisma.user.create({ data: { name: "B", email: "b@example.com" } });
    await prisma.membership.create({ data: { userId: u.id, workspaceId: w.id, role: "owner" } });
    expect((await billingState(w.id, u.id)).enabled).toBe(false);
  });

  test("background work for an unpaid workspace is skipped", async () => {
    const p = await project();
    const i = await incident(p);
    expect(await jobAllowed({ incidentId: i.id })).toBe(false);
    expect(await jobAllowed({ incidentId: "gone" })).toBe(true);
    await prisma.workspace.update({
      where: { id: p.workspaceId },
      data: { subscriptionStatus: "active" },
    });
    const { forgetAccess } = await import("../../src/modules/billing/billing.service");
    forgetAccess(p.workspaceId);
    expect(await jobAllowed({ incidentId: i.id })).toBe(true);
  });

  test("data is deleted 30 days after lapsing; the workspace stays", async () => {
    const p = await project();
    await incident(p);
    await prisma.workspaceSettings.create({
      data: { workspaceId: p.workspaceId, llmApiKeyEnc: "x", e2bApiKeyEnc: "y" },
    });
    await prisma.notificationChannel.create({
      data: {
        workspaceId: p.workspaceId,
        type: "webhook",
        name: "w",
        configEnc: encryptJson({ url: "https://example.com" }),
        callbackSecret: "s",
      },
    });
    const day = 24 * 60 * 60_000;
    await prisma.workspace.update({
      where: { id: p.workspaceId },
      data: {
        subscriptionStatus: "expired",
        subscribedAt: new Date(Date.now() - 60 * day),
        currentPeriodEnd: new Date(Date.now() - 10 * day),
      },
    });

    await sweepLapsedWorkspaces();
    let w = await prisma.workspace.findUniqueOrThrow({ where: { id: p.workspaceId } });
    // Lapsed when the paid period ended, not when the sweep noticed.
    expect(w.lapsedAt?.getTime()).toBe(w.currentPeriodEnd?.getTime());
    expect(await prisma.project.count()).toBe(1);

    await sweepLapsedWorkspaces(new Date(Date.now() + 21 * day));
    w = await prisma.workspace.findUniqueOrThrow({ where: { id: p.workspaceId } });
    expect(await prisma.project.count()).toBe(0);
    expect(await prisma.incident.count()).toBe(0);
    expect(await prisma.notificationChannel.count()).toBe(0);
    const settings = await prisma.workspaceSettings.findUniqueOrThrow({
      where: { workspaceId: p.workspaceId },
    });
    expect([settings.llmApiKeyEnc, settings.e2bApiKeyEnc]).toEqual([null, null]);
    expect(w.id).toBe(p.workspaceId);
  });

  test("the sweep clears data once, and not after a resubscription", async () => {
    const day = 24 * 60 * 60_000;
    const p = await project();
    await prisma.workspace.update({
      where: { id: p.workspaceId },
      data: {
        subscriptionStatus: "active",
        subscribedAt: new Date(Date.now() - 90 * day),
        lapsedAt: new Date(Date.now() - 40 * day),
      },
    });
    await sweepLapsedWorkspaces();
    expect(await prisma.project.count()).toBe(1);

    await prisma.workspace.update({
      where: { id: p.workspaceId },
      data: { subscriptionStatus: "expired", currentPeriodEnd: null },
    });
    await sweepLapsedWorkspaces();
    expect(await prisma.project.count()).toBe(0);
    const w = await prisma.workspace.findUniqueOrThrow({ where: { id: p.workspaceId } });
    expect(w.dataClearedAt).not.toBeNull();
  });

  test("metadata naming a deleted workspace matches nothing, not the email", async () => {
    const w = await workspace();
    const u = await prisma.user.create({ data: { name: "C", email: "c@example.com" } });
    await prisma.membership.create({ data: { userId: u.id, workspaceId: w.id, role: "owner" } });
    const result = await applyWebhook(
      "m1",
      event("subscription.active", {
        status: "active",
        customer: { email: "c@example.com" },
        metadata: { workspace_id: "deleted-workspace" },
      }),
    );
    expect(result).toBe("ignored");
    expect(
      (await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } })).subscriptionStatus,
    ).toBeNull();
  });

  test("a stranger's checkout with someone's email can't take over their paid workspace", async () => {
    const w = await workspace();
    const u = await prisma.user.create({ data: { name: "D", email: "Dee@Example.com" } });
    await prisma.membership.create({ data: { userId: u.id, workspaceId: w.id, role: "owner" } });
    await applyWebhook(
      "m1",
      event("subscription.active", { status: "active", metadata: { workspace_id: w.id } }, 1),
    );
    const result = await applyWebhook(
      "m2",
      event(
        "subscription.active",
        {
          subscription_id: "sub_stranger",
          status: "active",
          customer: { customer_id: "cus_stranger", email: "dee@example.com" },
        },
        2,
      ),
    );
    expect(result).toBe("ignored");
    const saved = await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } });
    expect(saved.subscriptionId).toBe("sub_1");
  });

  test("email matching ignores case, for activations of unpaid workspaces", async () => {
    const w = await workspace();
    const u = await prisma.user.create({ data: { name: "E", email: "Eve@Example.com" } });
    await prisma.membership.create({ data: { userId: u.id, workspaceId: w.id, role: "owner" } });
    await applyWebhook(
      "m1",
      event("subscription.active", { status: "active", customer: { email: "eve@example.com" } }),
    );
    expect(
      (await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } })).subscriptionStatus,
    ).toBe("active");
  });

  test("a failed first checkout doesn't start the deletion clock", async () => {
    const w = await workspace();
    await applyWebhook(
      "m1",
      event("subscription.failed", { status: "failed", metadata: { workspace_id: w.id } }),
    );
    const saved = await prisma.workspace.findUniqueOrThrow({ where: { id: w.id } });
    expect(saved.subscriptionStatus).toBe("failed");
    expect(saved.lapsedAt).toBeNull();
    expect(saved.subscribedAt).toBeNull();
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)("deleting a paid account", () => {
  const realFetch = globalThis.fetch;
  beforeEach(async () => {
    await resetDb();
    enableBilling();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    env.HOSTED = false;
    env.DODO_API_KEY = undefined;
    env.DODO_WEBHOOK_SECRET = undefined;
  });

  async function paidUser() {
    const w = await workspace();
    await prisma.workspace.update({
      where: { id: w.id },
      data: { subscriptionId: "sub_9", subscriptionStatus: "active" },
    });
    const u = await prisma.user.create({ data: { name: "p", email: "p@example.com" } });
    await prisma.membership.create({ data: { userId: u.id, workspaceId: w.id, role: "owner" } });
    return u;
  }
  const answer = (status: number) => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response("x", { status });
    }) as unknown as typeof fetch;
    return () => calls;
  };

  test("Dodo down: nothing is deleted and the person is told to retry", async () => {
    const { deleteAccount } = await import("../../src/modules/auth/auth.service");
    const u = await paidUser();
    const calls = answer(503);
    await expect(deleteAccount(u.id)).rejects.toThrow(/nothing was deleted/);
    expect(calls()).toBe(3);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.workspace.count()).toBe(1);
  }, 15_000);

  test("Dodo rate limits are retried, a rejected API key stops the deletion", async () => {
    const { deleteAccount } = await import("../../src/modules/auth/auth.service");
    const u = await paidUser();
    let calls = answer(429);
    await expect(deleteAccount(u.id)).rejects.toThrow(/nothing was deleted/);
    expect(calls()).toBe(3);
    calls = answer(401);
    await expect(deleteAccount(u.id)).rejects.toThrow(/nothing was deleted/);
    expect(calls()).toBe(1);
    expect(await prisma.user.count()).toBe(1);
  }, 15_000);

  test("Dodo says the subscription is gone (404): the account is deleted", async () => {
    const { deleteAccount } = await import("../../src/modules/auth/auth.service");
    const u = await paidUser();
    const calls = answer(404);
    await deleteAccount(u.id);
    expect(calls()).toBe(1);
    expect(await prisma.user.count()).toBe(0);
  });
});
