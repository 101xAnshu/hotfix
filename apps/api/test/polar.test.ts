import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { verifyWebhook } from "../src/modules/billing/polar";

const key = Buffer.from("test-signing-key-test-signing-key");
const secret = `whsec_${key.toString("base64")}`;
const body = Buffer.from(JSON.stringify({ type: "subscription.active", data: {} }));
const now = 1_800_000_000_000;
const ts = String(now / 1000);
const sign = (id: string, t: string, b: Buffer, k = key) =>
  `v1,${createHmac("sha256", k).update(`${id}.${t}.`).update(b).digest("base64")}`;

describe("verifyWebhook", () => {
  test("accepts a correct Standard Webhooks signature", () => {
    const headers = { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) };
    expect(verifyWebhook(secret, headers, body, now)).toBe(true);
  });

  test("accepts any matching signature in a rotated list", () => {
    const signature = `v1,AAAA ${sign("msg_1", ts, body)}`;
    expect(verifyWebhook(secret, { id: "msg_1", timestamp: ts, signature }, body, now)).toBe(true);
  });

  test("rejects a changed body, id, wrong key or old timestamp", () => {
    const good = sign("msg_1", ts, body);
    const v = (h: Partial<{ id: string; timestamp: string; signature: string }>, b = body) =>
      verifyWebhook(secret, { id: "msg_1", timestamp: ts, signature: good, ...h }, b, now);
    expect(v({}, Buffer.from(`${body} `))).toBe(false);
    expect(v({ id: "msg_2" })).toBe(false);
    expect(v({ signature: sign("msg_1", ts, body, Buffer.from("other")) })).toBe(false);
    const old = String(now / 1000 - 600);
    expect(v({ timestamp: old, signature: sign("msg_1", old, body) })).toBe(false);
    expect(v({ signature: "" })).toBe(false);
  });
});
