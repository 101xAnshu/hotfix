"use client";

import type { ChannelType, CreateChannelInput } from "@hotfix/shared";
import {
  DiscordLogoIcon,
  PaperPlaneTiltIcon,
  PlusIcon,
  SlackLogoIcon,
  TelegramLogoIcon,
  TrashIcon,
  WebhooksLogoIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/lib/api-client";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  useChannels,
  useCreateChannel,
  useDeleteChannel,
  useTestChannel,
  useUpdateChannel,
} from "../hooks/use-settings";
import { SettingsCard } from "./settings-card";

const META: Record<ChannelType, { label: string; icon: React.ElementType; blurb: string }> = {
  telegram: {
    label: "Telegram",
    icon: TelegramLogoIcon,
    blurb: "One-tap Merge / Dismiss buttons. Works on localhost.",
  },
  slack: { label: "Slack", icon: SlackLogoIcon, blurb: "Incoming webhook with action links." },
  discord: { label: "Discord", icon: DiscordLogoIcon, blurb: "Webhook embed with action links." },
  webhook: { label: "Webhook", icon: WebhooksLogoIcon, blurb: "Signed JSON POST to any URL." },
};

function AddChannelDialog() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<ChannelType>("telegram");
  const [name, setName] = useState("");
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const create = useCreateChannel();
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setCfg((c) => ({ ...c, [k]: e.target.value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const input = {
      type,
      name: name || META[type].label,
      config:
        type === "telegram"
          ? { botToken: cfg.botToken ?? "", chatId: cfg.chatId ?? "" }
          : type === "webhook"
            ? { url: cfg.url ?? "", secret: cfg.secret || undefined }
            : { webhookUrl: cfg.webhookUrl ?? "" },
    } as CreateChannelInput;
    create.mutate(input, {
      onSuccess: () => {
        setOpen(false);
        setCfg({});
        setName("");
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <PlusIcon /> Add channel
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Add a notification channel</DialogTitle>
            <DialogDescription>
              Where Hotfix should ping you about new incidents and fixes.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-6">
            <div className="grid grid-cols-4 gap-1.5">
              {(Object.keys(META) as ChannelType[]).map((t) => {
                const Icon = META[t].icon;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setType(t)}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-lg bg-white/[0.03] shadow-[0_0_0_1px_rgb(255_255_255/0.05)] py-3 text-xs transition-colors hover:bg-muted",
                      type === t &&
                        "bg-mint/10 text-mint outline outline-1 -outline-offset-1 outline-mint",
                    )}
                  >
                    <Icon className="size-5" />
                    {META[t].label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-faint">{META[type].blurb}</p>
            {create.isError && (
              <Alert variant="destructive">
                <AlertDescription>{errorMessage(create.error)}</AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor="ch-name">Name</FieldLabel>
              <Input
                id="ch-name"
                placeholder={`${META[type].label} — on-call`}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            {type === "telegram" && (
              <>
                <Field>
                  <FieldLabel htmlFor="ch-bot">Bot token</FieldLabel>
                  <Input
                    id="ch-bot"
                    className="font-mono"
                    placeholder="123456:ABC-DEF…"
                    value={cfg.botToken ?? ""}
                    onChange={set("botToken")}
                  />
                  <FieldDescription>
                    Message{" "}
                    <a
                      href="https://t.me/BotFather"
                      target="_blank"
                      rel="noreferrer"
                      className="text-mint"
                    >
                      @BotFather
                    </a>
                    , send <code className="font-mono">/newbot</code>, and paste the token.
                  </FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="ch-chat">Chat ID</FieldLabel>
                  <Input
                    id="ch-chat"
                    className="font-mono"
                    placeholder="123456789 or -100…"
                    value={cfg.chatId ?? ""}
                    onChange={set("chatId")}
                  />
                  <FieldDescription>
                    Send <code className="font-mono">/start</code> to your bot, then get your ID
                    from{" "}
                    <a
                      href="https://t.me/userinfobot"
                      target="_blank"
                      rel="noreferrer"
                      className="text-mint"
                    >
                      @userinfobot
                    </a>
                    . For a group, add the bot and use the group ID.
                  </FieldDescription>
                </Field>
              </>
            )}
            {(type === "slack" || type === "discord") && (
              <Field>
                <FieldLabel htmlFor="ch-hook">Webhook URL</FieldLabel>
                <Input
                  id="ch-hook"
                  className="font-mono"
                  placeholder={
                    type === "slack"
                      ? "https://hooks.slack.com/services/…"
                      : "https://discord.com/api/webhooks/…"
                  }
                  value={cfg.webhookUrl ?? ""}
                  onChange={set("webhookUrl")}
                />
                <FieldDescription>
                  {type === "slack"
                    ? "Slack → Apps → Incoming Webhooks → Add to a channel."
                    : "Discord → Channel settings → Integrations → Webhooks → New."}
                </FieldDescription>
              </Field>
            )}
            {type === "webhook" && (
              <>
                <Field>
                  <FieldLabel htmlFor="ch-url">URL</FieldLabel>
                  <Input
                    id="ch-url"
                    className="font-mono"
                    placeholder="https://example.com/hotfix"
                    value={cfg.url ?? ""}
                    onChange={set("url")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="ch-secret">Signing secret (optional)</FieldLabel>
                  <Input
                    id="ch-secret"
                    className="font-mono"
                    value={cfg.secret ?? ""}
                    onChange={set("secret")}
                  />
                  <FieldDescription>
                    Requests include <code className="font-mono">X-Hotfix-Signature: sha256=…</code>{" "}
                    (HMAC of the body).
                  </FieldDescription>
                </Field>
              </>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Spinner />} Add channel
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ChannelsSettings() {
  const channels = useChannels();
  const update = useUpdateChannel();
  const del = useDeleteChannel();
  const test = useTestChannel();

  return (
    <SettingsCard
      title="Notifications"
      description="Every new incident, diagnosis and PR is posted here. Telegram buttons let you merge without opening a laptop."
      actions={<AddChannelDialog />}
    >
      {channels.isLoading ? (
        <Spinner />
      ) : !channels.data?.length ? (
        <Empty className="border border-dashed border-border py-10">
          <EmptyHeader>
            <EmptyTitle>No channels yet</EmptyTitle>
            <EmptyDescription>
              Add Telegram for the full “merge from your phone” experience.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="surface-card overflow-hidden">
          {channels.data.map((c) => {
            const Icon = META[c.type].icon;
            return (
              <div
                key={c.id}
                className="flex flex-col gap-3 border-b border-border p-4 last:border-b-0 sm:flex-row sm:items-center"
              >
                <Icon className="size-5 shrink-0 text-mint" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm">{c.name}</div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-faint">
                    {Object.entries(c.config)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · ")}
                  </div>
                  <div
                    className={cn(
                      "mt-1 font-mono text-[11px]",
                      c.lastError ? "text-destructive" : "text-faint",
                    )}
                  >
                    {c.lastError
                      ? `Last error: ${c.lastError}`
                      : `Last delivery ${timeAgo(c.lastDeliveredAt)}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={c.enabled}
                    onCheckedChange={(enabled) => update.mutate({ id: c.id, enabled })}
                    aria-label="Enabled"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => test.mutate(c.id)}
                    disabled={test.isPending && test.variables === c.id}
                  >
                    {test.isPending && test.variables === c.id ? (
                      <Spinner />
                    ) : (
                      <PaperPlaneTiltIcon />
                    )}{" "}
                    Test
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => del.mutate(c.id)}
                    aria-label="Delete channel"
                  >
                    <TrashIcon />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SettingsCard>
  );
}
