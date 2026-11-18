import { type NotificationChannel, prisma } from "@hotfix/db";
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
import { sendSlack } from "./senders/slack";
import { editTelegram, sendTelegram, type TelegramConfig, telegramApi } from "./senders/telegram";
import { sendWebhook } from "./senders/webhook";

type AnyConfig = Record<string, string>;

const SECRET_KEYS = new Set(["botToken", "webhookUrl", "secret", "url"]);

export function toChannelDTO(c: NotificationChannel): ChannelDTO {
  const config = decryptJson<AnyConfig>(c.configEnc);
  const masked: Record<string, string> = {};
  for (const [k, v] of Object.entries(config)) {
    if (!v) continue;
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
) {
  const config = decryptJson<AnyConfig>(channel.configEnc);
  switch (channel.type) {
    case "telegram":
      return sendTelegram(config as unknown as TelegramConfig, msg);
    case "slack":
      await sendSlack(config.webhookUrl!, msg);
      return null;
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

  // After a merge/dismiss, strip the buttons from earlier Telegram messages so nobody double-taps.
  if (kind === "merged") {
    for (const n of incident.notifications) {
      if (n.channel.type !== "telegram" || !n.externalId) continue;
      const config = decryptJson<TelegramConfig>(n.channel.configEnc);
      await editTelegram(config, n.externalId, {
        ...msg,
        buttons: msg.buttons.filter((b) => !b.callback),
      }).catch((err) => logger.debug("telegram edit failed", { err }));
    }
  }

  let delivered = 0;
  for (const channel of channels) {
    try {
      const externalId = await deliver(channel, msg, extra);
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
