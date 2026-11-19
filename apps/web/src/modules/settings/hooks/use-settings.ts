"use client";

import type {
  ChannelDTO,
  CreateChannelInput,
  GithubSettingsDTO,
  LlmSettingsDTO,
  LlmSettingsInput,
  UpdateChannelInput,
} from "@hotfix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, qs } from "@/lib/api-client";
import { qk } from "@/lib/query-keys";

type Settings = { llm: LlmSettingsDTO; github: GithubSettingsDTO };

export function useSettings() {
  return useQuery({ queryKey: qk.settings, queryFn: () => api.get<Settings>("/settings") });
}

export function useUpdateLlm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LlmSettingsInput) =>
      api.put<{ llm: LlmSettingsDTO }>("/settings/llm", input),
    onSuccess: ({ llm }) => {
      qc.setQueryData<Settings>(qk.settings, (s) => (s ? { ...s, llm } : s));
      toast.success("AI provider saved");
    },
  });
}

export function useClearLlm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete<{ llm: LlmSettingsDTO }>("/settings/llm"),
    onSuccess: ({ llm }) => qc.setQueryData<Settings>(qk.settings, (s) => (s ? { ...s, llm } : s)),
  });
}

export function useTestLlm() {
  return useMutation({
    mutationFn: () =>
      api.post<{ ok: true; model: string; latencyMs: number }>("/settings/llm/test"),
    onSuccess: (r) => toast.success(`${r.model} responded in ${r.latencyMs}ms`),
  });
}

export function useUpdateGithub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) =>
      api.put<{ github: GithubSettingsDTO }>("/settings/github", { token }),
    onSuccess: ({ github }) => {
      qc.setQueryData<Settings>(qk.settings, (s) => (s ? { ...s, github } : s));
      toast.success(`Connected as @${github.login}`);
    },
  });
}

export function useClearGithub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete<{ github: GithubSettingsDTO }>("/settings/github"),
    onSuccess: ({ github }) =>
      qc.setQueryData<Settings>(qk.settings, (s) => (s ? { ...s, github } : s)),
  });
}

export function useRepoCheck() {
  return useMutation({
    mutationFn: (repo: { owner: string; repo: string }) =>
      api.get<{ ok: true; defaultBranch: string; canPush: boolean; private: boolean }>(
        `/settings/github/repo-check${qs(repo)}`,
      ),
    meta: { silent: true },
  });
}

// ── Notification channels ─────────────────────────────────────────────────
export function useChannels() {
  return useQuery({
    queryKey: qk.channels,
    queryFn: () => api.get<{ channels: ChannelDTO[] }>("/channels").then((r) => r.channels),
  });
}

export interface DetectedTelegramChat {
  id: string;
  type: "private" | "group";
  name: string;
  members: { id: string; name: string }[];
}

export function useDetectTelegramChats() {
  return useMutation({
    mutationFn: (botToken: string) =>
      api.post<{ botUsername: string | null; chats: DetectedTelegramChat[] }>(
        "/channels/telegram/detect",
        { botToken },
      ),
    meta: { silent: true },
  });
}

export function useCreateChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateChannelInput) =>
      api.post<{ channel: ChannelDTO }>("/channels", input).then((r) => r.channel),
    meta: { silent: true },
    onSuccess: (channel) => {
      qc.invalidateQueries({ queryKey: qk.channels });
      toast.success(`${channel.name} connected`);
    },
  });
}

export function useUpdateChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateChannelInput & { id: string }) =>
      api.patch(`/channels/${id}`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.channels }),
  });
}

export function useDeleteChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/channels/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.channels });
      toast.success("Channel removed");
    },
  });
}

export function useTestChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ ok: true }>(`/channels/${id}/test`),
    onSuccess: () => toast.success("Test message sent"),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.channels }),
  });
}
