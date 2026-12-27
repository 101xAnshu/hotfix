/**
 * A local stand-in for api.github.com. Requests really go over HTTP; only the host is rewritten.
 * `hold` keeps responses back until that many requests are open at once, so a test can prove
 * requests overlap without measuring time.
 */
export function githubServer(respond: (path: string, req: Request) => Response) {
  const paths: string[] = [];
  let open = 0;
  let maxOpen = 0;
  let hold = 1;
  let waiting: (() => void)[] = [];
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      paths.push(path);
      open++;
      maxOpen = Math.max(maxOpen, open);
      if (open >= hold) {
        for (const release of waiting) release();
        waiting = [];
      } else await new Promise<void>((resolve) => waiting.push(resolve));
      // Lets every request the client has already sent arrive before one is answered.
      await Bun.sleep(5);
      open--;
      return respond(path, req);
    },
  });
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) =>
    realFetch(
      typeof input === "string"
        ? input.replace("https://api.github.com", `http://127.0.0.1:${server.port}`)
        : input,
      init,
    )) as typeof fetch;
  return {
    paths,
    get maxOpen() {
      return maxOpen;
    },
    holdUntil(n: number) {
      hold = n;
      if (open < hold) return;
      for (const release of waiting) release();
      waiting = [];
    },
    stop() {
      globalThis.fetch = realFetch;
      server.stop(true);
    },
  };
}
