import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, errorMessage } from "./api-client";

function redirectToLogin() {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  if (pathname.startsWith("/login") || pathname.startsWith("/signup")) return;
  // `expired` tells the proxy to drop the dead session cookie, or it would bounce us back here.
  window.location.href = `/login?expired=1&next=${encodeURIComponent(pathname + search)}`;
}

/** A 401 that means "your Hotfix session is gone", not "your GitHub token expired". */
function isSessionExpired(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401 && err.code !== "github_reauth";
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (err) => {
        if (isSessionExpired(err)) redirectToLogin();
      },
    }),
    mutationCache: new MutationCache({
      onError: (err, _vars, _ctx, mutation) => {
        if (isSessionExpired(err)) return redirectToLogin();
        // Mutations can opt out of the global toast with `meta: { silent: true }`.
        if (!mutation.meta?.silent) toast.error(errorMessage(err));
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: true,
        retry: (count, err) =>
          !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
      },
    },
  });
}

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: { silent?: boolean };
  }
}
