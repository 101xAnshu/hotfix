import { describe, expect, test } from "bun:test";
import { createChannelSchema } from "../src/schemas";

describe("Slack app channel", () => {
  const slack = (allowedUserIds?: string[]) =>
    createChannelSchema.safeParse({
      type: "slack",
      name: "Slack",
      config: {
        botToken: "xoxb-123",
        signingSecret: "0123456789abcdef",
        channelId: "C0123ABCD",
        allowedUserIds,
      },
    });

  test("needs at least one person who can tap Merge", () => {
    expect(slack([]).error?.issues[0]?.message).toContain("at least one person");
    expect(slack(undefined).error?.issues[0]?.message).toContain("at least one person");
    expect(slack(["U0123ABCD"]).success).toBe(true);
  });

  test("a plain incoming webhook needs no approvers", () => {
    const r = createChannelSchema.safeParse({
      type: "slack",
      name: "Slack",
      config: { webhookUrl: "https://hooks.slack.com/services/T/B/x" },
    });
    expect(r.success).toBe(true);
  });
});
