import { z } from "zod";
import {
  CHANNEL_TYPES,
  EVENT_LEVELS,
  INCIDENT_STATUSES,
  LLM_PROVIDERS,
  SEVERITIES,
} from "../constants";

// ── Auth ──────────────────────────────────────────────────────────────────
export const signupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.email("Enter a valid email").toLowerCase(),
  password: z.string().min(8, "At least 8 characters").max(200),
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.email("Enter a valid email").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ── Projects ──────────────────────────────────────────────────────────────
const repoPart = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9_.-]+$/, "Only letters, numbers, '.', '_' and '-'");

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  repoOwner: repoPart,
  repoName: repoPart,
  defaultBranch: z.string().trim().min(1).max(200).default("main"),
});
export type CreateProjectInput = z.input<typeof createProjectSchema>;

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  repoOwner: repoPart.optional(),
  repoName: repoPart.optional(),
  defaultBranch: z.string().trim().min(1).max(200).optional(),
  autoAnalyze: z.boolean().optional(),
  autoOpenPr: z.boolean().optional(),
  draftPr: z.boolean().optional(),
  environments: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  ignorePatterns: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  pathPrefix: z.string().trim().max(200).optional(),
  vercelVerifyToken: z.string().trim().max(200).nullable().optional(),
  vercelSecret: z.string().trim().max(200).nullable().optional(),
  sentrySecret: z.string().trim().max(200).nullable().optional(),
});
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

// ── Incidents ─────────────────────────────────────────────────────────────
export const incidentListQuerySchema = z.object({
  projectId: z.string().optional(),
  status: z.enum(INCIDENT_STATUSES).optional(),
  severity: z.enum(SEVERITIES).optional(),
  q: z.string().trim().max(200).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type IncidentListQuery = z.input<typeof incidentListQuerySchema>;

export const updateIncidentSchema = z.object({
  status: z.enum(INCIDENT_STATUSES),
});
export type UpdateIncidentInput = z.infer<typeof updateIncidentSchema>;

// ── BYOK / settings ───────────────────────────────────────────────────────
export const llmSettingsSchema = z.object({
  provider: z.enum(LLM_PROVIDERS),
  model: z.string().trim().min(1, "Model is required").max(120),
  /** Leave empty to keep the stored key. */
  apiKey: z.string().trim().max(500).optional(),
  baseUrl: z.url().max(500).optional().or(z.literal("")),
});
export type LlmSettingsInput = z.infer<typeof llmSettingsSchema>;

export const githubSettingsSchema = z.object({
  /** Fine-grained PAT with contents:write + pull_requests:write. Empty keeps the stored token. */
  token: z.string().trim().max(500).optional(),
});
export type GithubSettingsInput = z.infer<typeof githubSettingsSchema>;

// ── Notification channels ─────────────────────────────────────────────────
export const telegramConfigSchema = z.object({
  botToken: z.string().trim().min(10, "Bot token from @BotFather"),
  chatId: z.string().trim().min(1, "Chat ID is required"),
  /**
   * Telegram user IDs allowed to tap Merge / Dismiss / Open PR in a group chat.
   * In a private chat only the chat's owner can tap, so this is ignored there.
   */
  allowedUserIds: z
    .array(z.string().trim().regex(/^\d+$/, "Telegram user IDs are numbers"))
    .max(50)
    .optional(),
});
export const webhookUrlConfigSchema = z.object({
  webhookUrl: z.url("Enter a valid webhook URL"),
});
export const genericWebhookConfigSchema = z.object({
  url: z.url("Enter a valid URL"),
  secret: z.string().trim().max(200).optional(),
});

export const createChannelSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("telegram"),
    name: z.string().trim().min(1).max(60),
    config: telegramConfigSchema,
  }),
  z.object({
    type: z.literal("slack"),
    name: z.string().trim().min(1).max(60),
    config: webhookUrlConfigSchema,
  }),
  z.object({
    type: z.literal("discord"),
    name: z.string().trim().min(1).max(60),
    config: webhookUrlConfigSchema,
  }),
  z.object({
    type: z.literal("webhook"),
    name: z.string().trim().min(1).max(60),
    config: genericWebhookConfigSchema,
  }),
]);
export type CreateChannelInput = z.infer<typeof createChannelSchema>;

export const updateChannelSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  enabled: z.boolean().optional(),
});
export type UpdateChannelInput = z.infer<typeof updateChannelSchema>;

export const channelTypeSchema = z.enum(CHANNEL_TYPES);

// ── Ingest ────────────────────────────────────────────────────────────────
export const genericEventSchema = z.object({
  message: z.string().min(1).max(20_000),
  stack: z.string().max(100_000).optional(),
  errorType: z.string().max(200).optional(),
  level: z.enum(EVENT_LEVELS).optional(),
  environment: z.string().max(60).optional(),
  release: z.string().max(120).optional(),
  service: z.string().max(120).optional(),
  url: z.string().max(2000).optional(),
  timestamp: z.union([z.string(), z.number()]).optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});
export type GenericEventInput = z.infer<typeof genericEventSchema>;

export const genericIngestSchema = z.union([
  genericEventSchema,
  z.array(genericEventSchema).max(500),
  z.object({ events: z.array(genericEventSchema).max(500) }),
]);

/** Raw text logs (e.g. `docker logs`, `vercel logs`) — Hotfix extracts the errors. */
export const textIngestSchema = z.object({
  text: z.string().min(1).max(1_000_000),
  environment: z.string().max(60).optional(),
  service: z.string().max(120).optional(),
  source: z.enum(["cli", "docker", "http"]).optional(),
});
export type TextIngestInput = z.infer<typeof textIngestSchema>;

// ── LLM output contract ───────────────────────────────────────────────────
export const fileEditSchema = z.object({
  path: z.string().describe("Repository-relative path of the file to change"),
  search: z
    .string()
    .describe(
      "Exact, contiguous snippet copied verbatim from the current file (include enough surrounding lines to be unique). Empty string only when creating a new file.",
    ),
  replace: z.string().describe("The replacement text for `search`"),
});
export type FileEdit = z.infer<typeof fileEditSchema>;

export const diagnosisSchema = z.object({
  title: z.string().describe("Short human title for the incident, max ~80 chars"),
  summary: z.string().describe("One or two sentences: what broke, for whom"),
  rootCause: z
    .string()
    .describe("The underlying cause, referencing files/lines/commits. Markdown allowed."),
  severity: z.enum(SEVERITIES),
  confidence: z.number().min(0).max(1).describe("0..1 confidence in the root cause"),
  category: z
    .string()
    .describe(
      "One word category, e.g. null-reference, config, dependency, network, logic, type, data",
    ),
  suspectCommit: z
    .string()
    .nullable()
    .describe("SHA of the commit that most likely introduced the bug, if any"),
  fix: z
    .object({
      explanation: z.string().describe("What the fix does and why it is safe. Markdown allowed."),
      edits: z.array(fileEditSchema).min(1).max(10),
    })
    .nullable()
    .describe("Null when a safe code fix is not possible (e.g. missing env var, upstream outage)."),
  manualSteps: z
    .array(z.string())
    .describe(
      "Steps a human should take if no code fix applies (or in addition to it). Empty if none.",
    ),
});
export type Diagnosis = z.infer<typeof diagnosisSchema>;
