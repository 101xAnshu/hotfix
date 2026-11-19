import { type Incident, type NotificationChannel, prisma } from "@hotfix/db";
import {
  type ChannelDTO,
  type CreateChannelInput,
  formatShortId,
  maskSecret,
  type UpdateChannelInput,
} from "@hotfix/shared";
import { decryptJson, encryptJson, randomToken } from "../../lib/crypto";
import { badRequest, notFound } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { logActivity } from "../activity/activity.service";
import type { NotifyKind } from "../jobs/queue";
import { buildMessage, type NotificationMessage } from "./message";
import { sendDiscord } from "./senders/discord";
import {
  type PagerDutyConfig,
  pagerDutyAction,
  renderPagerDuty,
  sendPagerDuty,
} from "./senders/pagerduty";
import {
  type SlackAppConfig,
  sendSlack,
  sendSlackApp,
  slackApi,
  updateSlackApp,
} from "./senders/slack";
import { editTelegram, sendTelegram, type TelegramConfig, telegramApi } from "./senders/telegram";
import { sendWebhook } from "./senders/webhook";

type AnyConfig = Record<string, string | undefined> & { allowedUserIds?: string[] };

const SECRET_KEYS = new Set([
  "botToken",
  "webhookUrl",
  "secret",
  "url",
  "signingSecret",
  "routingKey",
]);

export function toChannelDTO(c: NotificationChannel): ChannelDTO {
  const config = decryptJson<AnyConfig>(c.configEnc);
  const masked: Record<string, string> = {};
  for (const [k, v] of Object.entries(config)) {
    if (!v) continue;
    if (Array.isArray(v)) {
      masked[k] = v.join(", ");
      continue;
    }
    masked[k] = SECRET_KEYS.has(k)
      ? k === "url" || k === "webhookUrl"
        ? maskUrl(v)
        : (maskSecret(v) ?? "")
      : v;
  }
  return {
    id: c.id,
    type: c.type,
    name: c.name,
    enabled: c.enabled,
    config: masked,
    lastDeliveredAt: c.lastDeliveredAt?.toISOString() ?? null,
    lastError: c.lastError,
    createdAt: c.createdAt.toISOString(),
  };
}

function maskUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}/••••${u.pathname.slice(-4)}`;
  } catch {
    return maskSecret(url) ?? "";
  }
}

export async function listChannels(workspaceId: string): Promise<ChannelDTO[]> {
  const channels = await prisma.notificationChannel.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "asc" },
  });
  return channels.map(toChannelDTO);
}

async function getChannel(workspaceId: string, id: string) {
  const channel = await prisma.notificationChannel.findFirst({ where: { id, workspaceId } });
  if (!channel) throw notFound("Channel");
  return channel;
}

export async function createChannel(
  workspaceId: string,
  input: CreateChannelInput,
): Promise<ChannelDTO> {
  if (input.type === "telegram") {
    // Validate the bot token + chat before saving so users get immediate feedback.
    try {
      await telegramApi(input.config.botToken, "getChat", { chat_id: input.config.chatId });
    } catch (err) {
      throw badRequest(
        `Telegram check failed: ${(err as Error).message}. Make sure you sent /start to your bot (or added it to the group) and the chat ID is right.`,
      );
    }
  }
  if (input.type === "slack" && "botToken" in input.config) {
    try {
      await slackApi(input.config.botToken, "conversations.info", {
        channel: input.config.channelId,
      });
    } catch (err) {
      throw badRequest(
        `Slack check failed: ${(err as Error).message}. Invite the app to the channel (/invite @Hotfix) and check the channel ID.`,
      );
    }
  }
  const channel = await prisma.notificationChannel.create({
    data: {
      workspaceId,
      type: input.type,
      name: input.name,
      configEnc: encryptJson(input.config),
      callbackSecret: randomToken(18),
    },
  });
  return toChannelDTO(channel);
}

export async function updateChannel(
  workspaceId: string,
  id: string,
  input: UpdateChannelInput,
): Promise<ChannelDTO> {
  await getChannel(workspaceId, id);
  const channel = await prisma.notificationChannel.update({ where: { id }, data: input });
  return toChannelDTO(channel);
}

export async function deleteChannel(workspaceId: string, id: string) {
  await getChannel(workspaceId, id);
  await prisma.notificationChannel.delete({ where: { id } });
}

/** Deliver one message to one channel. Returns an external message id when the channel supports edits. */
async function deliver(
  channel: NotificationChannel,
  msg: NotificationMessage,
  extra: Record<string, unknown>,
  incident: Incident | null = null,
) {
  const config = decryptJson<AnyConfig>(channel.configEnc);
  switch (channel.type) {
    case "telegram":
      return sendTelegram(config as unknown as TelegramConfig, msg);
    case "slack":
      if (config.botToken) return sendSlackApp(config as unknown as SlackAppConfig, msg);
      await sendSlack(config.webhookUrl!, msg);
      return null;
    case "pagerduty": {
      const body = renderPagerDuty(config as unknown as PagerDutyConfig, msg.kind, msg, incident);
      if (body) await sendPagerDuty(body);
      if (msg.kind === "test" && body)
        // Don't leave a test page open.
        await sendPagerDuty({
          ...body,
          event_action: "resolve",
          payload: undefined,
          links: undefined,
        });
      return null;
    }
    case "discord":
      await sendDiscord(config.webhookUrl!, msg);
      return null;
    case "webhook":
      await sendWebhook({ url: config.url!, secret: config.secret }, msg, extra);
      return null;
  }
}

export async function testChannel(workspaceId: string, id: string) {
  const channel = await getChannel(workspaceId, id);
  const msg = buildMessage({
    kind: "test",
    incident: null as never,
    project: null as never,
    analysis: null,
    fix: null,
  });
  try {
    await deliver(channel, msg, { test: true });
    await prisma.notificationChannel.update({
      where: { id },
      data: { lastDeliveredAt: new Date(), lastError: null },
    });
    return { ok: true };
  } catch (err) {
    const message = (err as Error).message;
    await prisma.notificationChannel.update({ where: { id }, data: { lastError: message } });
    throw badRequest(`Delivery failed: ${message}`);
  }
}

/** Fan a pipeline event out to every enabled channel in the workspace. */
export async function notifyIncident(incidentId: string, kind: NotifyKind): Promise<void> {
  const incident = await prisma.incident.findUnique({
    where: { id: incidentId },
    include: {
      project: true,
      analyses: { orderBy: { createdAt: "desc" }, take: 1 },
      fixes: { orderBy: { createdAt: "desc" }, take: 1 },
      notifications: { where: { externalId: { not: null } }, include: { channel: true } },
    },
  });
  if (!incident) return;
  const channels = await prisma.notificationChannel.findMany({
    where: { workspaceId: incident.workspaceId, enabled: true },
  });
  if (channels.length === 0) return;

  const msg = buildMessage({
    kind,
    incident,
    project: incident.project,
    analysis: incident.analyses[0] ?? null,
    fix: incident.fixes[0] ?? null,
  });
  const extra = {
    incident: {
      id: incident.id,
      shortId: formatShortId(incident.seq),
      status: incident.status,
      stage: incident.stage,
      severity: incident.severity,
      occurrences: incident.occurrences,
      project: incident.project.name,
    },
  };

  // After a merge, strip the buttons from earlier chat messages so nobody double-taps.
  if (kind === "merged") {
    const stripped = { ...msg, buttons: msg.buttons.filter((b) => !b.callback) };
    for (const n of incident.notifications) {
      if (!n.externalId) continue;
      if (n.channel.type === "telegram") {
        const config = decryptJson<TelegramConfig>(n.channel.configEnc);
        await editTelegram(config, n.externalId, stripped).catch((err) =>
          logger.debug("telegram edit failed", { err }),
        );
      } else if (n.channel.type === "slack") {
        const config = decryptJson<SlackAppConfig>(n.channel.configEnc);
        if (config.botToken)
          await updateSlackApp(config, n.externalId, stripped).catch((err) =>
            logger.debug("slack update failed", { err }),
          );
      }
    }
  }

  let delivered = 0;
  for (const channel of channels) {
    // "resolved" exists to close PagerDuty incidents; chat apps already know from "merged".
    if (kind === "resolved" && channel.type !== "pagerduty") continue;
    if (channel.type === "pagerduty" && !pagerDutyAction(kind)) continue;
    try {
      const externalId = await deliver(channel, msg, extra, incident);
      delivered++;
      await prisma.notification.create({
        data: { channelId: channel.id, incidentId, kind, externalId },
      });
      await prisma.notificationChannel.update({
        where: { id: channel.id },
        data: { lastDeliveredAt: new Date(), lastError: null },
      });
    } catch (err) {
      const message = (err as Error).message;
      logger.warn("notification failed", { channel: channel.name, kind, err });
      await prisma.notification.create({
        data: { channelId: channel.id, incidentId, kind, error: message },
      });
      await prisma.notificationChannel.update({
        where: { id: channel.id },
        data: { lastError: message },
      });
      await logActivity(incidentId, "notification.failed", `${channel.name}: ${message}`);
    }
  }
  if (delivered > 0) {
    await logActivity(
      incidentId,
      "notification.sent",
      `Notified ${delivered} channel${delivered === 1 ? "" : "s"} (${kind.replace("_", " ")})`,
    );
  }
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    chat: { id: number; type: string; title?: string; first_name?: string; username?: string };
    from?: { id: number; first_name?: string; username?: string; is_bot?: boolean };
  };
  my_chat_member?: {
    chat: { id: number; type: string; title?: string; first_name?: string; username?: string };
    from: { id: number; first_name?: string; username?: string; is_bot?: boolean };
  };
}

export interface DetectedTelegramChat {
  id: string;
  type: "private" | "group";
  name: string;
  /** People seen in this chat, offered as the approvers for a group. */
  members: { id: string; name: string }[];
}

/** Find chats that recently messaged the bot, so nobody has to look up chat IDs by hand. */
export async function detectTelegramChats(botToken: string) {
  let bot: { username?: string };
  try {
    bot = await telegramApi<{ username?: string }>(botToken, "getMe", {});
  } catch (err) {
    throw badRequest(`Telegram rejected the bot token: ${(err as Error).message}`);
  }
  let updates: TelegramUpdate[] = [];
  try {
    updates = await telegramApi<TelegramUpdate[]>(botToken, "getUpdates", {
      allowed_updates: ["message", "my_chat_member"],
      timeout: 0,
    });
  } catch (err) {
    if (!/conflict/i.test((err as Error).message)) throw badRequest((err as Error).message);
    // This bot is already connected (Hotfix is polling it), so updates aren't visible here.
  }
  const chats = new Map<string, DetectedTelegramChat>();
  for (const u of updates) {
    const m = u.message ?? u.my_chat_member;
    if (!m) continue;
    const id = String(m.chat.id);
    const chat = chats.get(id) ?? {
      id,
      type: m.chat.type === "private" ? ("private" as const) : ("group" as const),
      name:
        m.chat.title ??
        [m.chat.first_name, m.chat.username ? `@${m.chat.username}` : null]
          .filter(Boolean)
          .join(" "),
      members: [],
    };
    if (m.from && !m.from.is_bot && !chat.members.some((x) => x.id === String(m.from!.id)))
      chat.members.push({
        id: String(m.from.id),
        name: m.from.username ? `@${m.from.username}` : (m.from.first_name ?? String(m.from.id)),
      });
    chats.set(id, chat);
  }
  return { botUsername: bot.username ?? null, chats: [...chats.values()].reverse() };
}
