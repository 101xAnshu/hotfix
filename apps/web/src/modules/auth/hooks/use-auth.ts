"use client";

import type { LoginInput, SignupInput, UserDTO } from "@hotfix/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { qk } from "@/lib/query-keys";

export function useMe() {
  return useQuery({
    queryKey: qk.me,
    queryFn: () => api.get<{ user: UserDTO }>("/auth/me").then((r) => r.user),
    staleTime: 5 * 60_000,
  });
}

export function useAuthConfig() {
  return useQuery({
    queryKey: qk.authConfig,
    queryFn: () => api.get<{ signupAllowed: boolean }>("/auth/config"),
  });
}

function safeNext(next: string | null): string {
  return next?.startsWith("/") && !next.startsWith("//") ? next : "/overview";
}

export function useLogin(next: string | null) {
  const router = useRouter();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => api.post<{ user: UserDTO }>("/auth/login", input),
    meta: { silent: true },
    onSuccess: ({ user }) => {
      qc.setQueryData(qk.me, user);
      router.replace(safeNext(next));
      router.refresh();
    },
  });
}

export function useSignup() {
  const router = useRouter();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SignupInput) => api.post<{ user: UserDTO }>("/auth/signup", input),
    meta: { silent: true },
    onSuccess: ({ user }) => {
      qc.setQueryData(qk.me, user);
      router.replace("/onboarding");
      router.refresh();
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>("/auth/logout"),
    onSettled: () => {
      qc.clear();
      window.location.href = "/login";
    },
  });
}
