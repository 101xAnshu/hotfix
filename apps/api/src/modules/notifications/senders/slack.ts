import type { NotificationMessage } from "../message";

/** Slack incoming webhook with Block Kit. Buttons are links (signed action URLs). */
export function renderSlack(msg: NotificationMessage) {
  const blocks: unknown[] = [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `${msg.emoji} *${msg.heading}*\n*<${msg.incidentUrl}|${msg.title}>*`,
      },
    },
    { type: "context", elements: [{ type: "mrkdwn", text: msg.subtitle }] },
  ];
  for (const s of msg.sections) {
    blocks.push({
      type: "section",
      text: { type: "mrkdwn", text: `*${s.label}*\n${s.text.slice(0, 2900)}` },
    });
  }
  if (msg.diff)
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Change*\n\`\`\`${msg.diff.replace(/```/g, "ʼʼʼ").slice(0, 2800)}\`\`\``,
      },
    });
  if (msg.footer)
    blocks.push({ type: "context", elements: [{ type: "mrkdwn", text: `\`${msg.footer}\`` }] });
  const buttons = msg.buttons
    .filter((b) => b.url)
    .slice(0, 5)
    .map((b) => ({
      type: "button",
      text: { type: "plain_text", text: b.label, emoji: true },
      url: b.url,
      ...(b.style ? { style: b.style } : {}),
    }));
  if (buttons.length) blocks.push({ type: "actions", elements: buttons });
  return { text: `${msg.emoji} ${msg.heading}: ${msg.title}`, blocks };
}

export async function sendSlack(webhookUrl: string, msg: NotificationMessage): Promise<void> {
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(renderSlack(msg)),
  });
  if (!res.ok)
    throw new Error(`Slack responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
