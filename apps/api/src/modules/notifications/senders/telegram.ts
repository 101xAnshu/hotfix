import { isPublicAppUrl } from "../../../config/env";
import type { NotificationMessage } from "../message";

export interface TelegramConfig {
  botToken: string;
  chatId: string;
  allowedUserIds?: string[];
}

/**
 * Who may press action buttons. Private chat: only the person the bot talks to.
 * Group chat: only listed user IDs, so being in the group is not enough to merge to production.
 */
export function canActInTelegram(config: TelegramConfig, chatId: string, userId: string): boolean {
  if (!chatId.startsWith("-")) return chatId === userId;
  return (config.allowedUserIds ?? []).includes(userId);
}

export class TelegramError extends Error {}

export async function telegramApi<T = unknown>(
  botToken: string,
  method: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    result?: T;
    description?: string;
  };
  if (!json.ok)
    throw new TelegramError(json.description ?? `Telegram ${method} failed (${res.status})`);
  return json.result as T;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Light markdown → Telegram HTML: `code`, **bold**. */
function md(s: string): string {
  return esc(s)
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
}

const isTelegramSafeUrl = (url: string) =>
  /^https?:\/\//.test(url) && !/\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(url);

export function renderTelegram(msg: NotificationMessage): { text: string; reply_markup?: unknown } {
  const lines = [
    `${msg.emoji} <b>${esc(msg.heading)}</b>`,
    `<b>${esc(msg.title)}</b>`,
    `<i>${esc(msg.subtitle)}</i>`,
  ];
  for (const s of msg.sections) lines.push("", `<b>${esc(s.label)}</b>`, md(s.text));
  if (msg.diff)
    lines.push(
      "",
      "<b>Change</b>",
      `<pre><code class="language-diff">${esc(msg.diff.slice(0, 1800))}</code></pre>`,
    );
  if (msg.footer) lines.push("", `<code>${esc(msg.footer)}</code>`);
  // Telegram rejects non-public URLs in buttons, so fall back to a text link for localhost.
  if (!isPublicAppUrl) lines.push("", `${esc(msg.incidentUrl)}`);

  return {
    text: lines.join("\n").slice(0, 4000),
    reply_markup: telegramKeyboard(msg.buttons),
  };
}

export function telegramKeyboard(buttons: NotificationMessage["buttons"]) {
  const actionRow = buttons
    .filter((b) => b.callback)
    .map((b) => ({ text: b.label, callback_data: b.callback }));
  const linkRow = buttons
    .filter((b) => !b.callback && b.url && isTelegramSafeUrl(b.url))
    .map((b) => ({ text: b.label, url: b.url }));
  const keyboard = [actionRow, linkRow].filter((r) => r.length > 0);

  return keyboard.length ? { inline_keyboard: keyboard } : undefined;
}

export async function sendTelegram(
  config: TelegramConfig,
  msg: NotificationMessage,
): Promise<string> {
  const rendered = renderTelegram(msg);
  const result = await telegramApi<{ message_id: number; chat: { id: number } }>(
    config.botToken,
    "sendMessage",
    {
      chat_id: config.chatId,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...rendered,
    },
  );
  return `${result.chat.id}:${result.message_id}`;
}

export async function editTelegram(
  config: TelegramConfig,
  externalId: string,
  msg: NotificationMessage,
) {
  const [chatId, messageId] = externalId.split(":");
  const rendered = renderTelegram(msg);
  await telegramApi(config.botToken, "editMessageText", {
    chat_id: chatId,
    message_id: Number(messageId),
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    text: rendered.text,
    reply_markup: rendered.reply_markup ?? { inline_keyboard: [] },
  }).catch((err: Error) => {
    if (!/message is not modified/.test(err.message)) throw err;
  });
}
