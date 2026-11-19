<div align="center">

# 🩹 Hotfix

**Prod breaks. A fix PR shows up.**

Hotfix is a self-hosted on-call engineer for your production errors. It finds the root cause in
your code, shows the evidence, opens a pull request with the fix, waits for your CI, and pings
your phone with a **Merge** button.

Bring your own key · Any model · MIT licensed

</div>

---

## What it does

```
 Vercel drain ┐                                       ┌─ errors (with or without a stack trace)
 Sentry hook  ├─▶  group by fingerprint or route  ────┤
 CLI / Docker ┤                                       └─ error-rate spikes and slowdowns per route
 any HTTP     ┘                                                         │
                                                                        ▼
        root cause + checked evidence  ◀──  your code, recent commits, the deploy before it
                       │
                       ▼
        validated patch ─▶ PR on hotfix/* ─▶ your CI ─▶ Telegram / Slack / Discord
                                                         [✅ Merge] [🙈 Dismiss]
```

1. **Catch.** Errors arrive from Vercel log drains, Sentry webhooks, the CLI wrapper, piped Docker logs, or plain JSON over HTTP. Stack traces from Node, Next.js, Bun, Python and Go are parsed natively. A 5xx with nothing logged still counts.
2. **Group.** Events are fingerprinted (error type + normalized message + top in-app frame, or the route when there's no stack trace), so 10,000 copies of one bug make one incident. A resolved incident that shows up again reopens as a regression.
3. **Watch every route.** Hotfix counts every request, not only the errors, and opens an incident when a route's error rate or p95 latency jumps compared with the same hour over the last week. Titles explain themselves: _"5xx on /api/checkout went from 0.4% to 6% after deploy abc1234"_. Sensitivity is Low / Normal / High per project, and any route can be muted.
4. **Diagnose.** Hotfix maps stack frames (or the route) to files in your repo and pulls the failing files, recent commits, the last change to each file and the commits of the deploy that preceded the problem. Your model returns a root cause with **evidence**: quotes from files, commits and events, each checked against the real source. A diagnosis with no verified evidence is capped at 50% confidence and never opens a PR on its own.
5. **Fix.** Proposed edits are applied to your real files and every changed file is parsed before anything is pushed. Only files from the stack trace may change, patches stay small, dependency manifests, CI and build configs are off-limits, and patches that add network calls, process execution or env access are held for review. Environmental problems (missing env vars, outages) get manual steps instead of a code change.
6. **Wait for CI.** The patch goes to a `hotfix/*` branch and a PR is opened. Hotfix waits for your CI before it asks anyone to merge. If CI fails, it reads the failing checks and pushes **one** corrected patch; a second failure goes to a human, with no Merge button. Repos without CI can optionally run their checks in an [E2B](https://e2b.dev) sandbox.
7. **Merge from anywhere.** Telegram and Slack messages have real buttons, Discord gets signed action links, and PagerDuty incidents trigger and resolve automatically. Merging squash-merges the PR and resolves the incident.
8. **Verify.** After the merge Hotfix watches for the error. No recurrence → the fix is marked verified. If it comes back, Hotfix says so and diagnoses it again with the failed fix in mind.

## Features

- **BYOK, any model.** Anthropic (structured outputs), OpenAI, OpenRouter, or anything OpenAI-compatible: Ollama, LM Studio, vLLM. Keys are AES-256-GCM encrypted at rest.
- **Ask about an incident.** Chat with the incident: answers are grounded in its stack trace, evidence, diff and timeline.
- **Hand off to your coding agent.** Copy a ready prompt, or run `npx hotfix fix HF-012 --agent claude` to let Claude Code or Codex take it from your terminal.
- **Local mode.** `npx hotfix run -- npm run dev` wraps your dev server and catches crashes. Add `--fix-with claude` or `--fix-with codex` to hand each crash to the coding agent you already pay for.
- **Dashboard.** Overview stats, a filterable incident list, incident pages with the evidence, "What Hotfix checked", the diff, CI status, stack frames linked to GitHub, route charts for spikes, event samples and an activity timeline. ⌘K search.
- **Noise control.** Per-project environment filters, ignore patterns (substring or `/regex/`), alert sensitivity and muted routes.
- **Self-hosted.** Postgres plus three containers. No telemetry, no SaaS. Your code goes only to the model provider you choose.

## Quick start (Docker)

```bash
git clone https://github.com/101xAnshu/hotfix && cd hotfix
cp .env.example .env
# set the two secrets:
sed -i "s/^ENCRYPTION_KEY=.*/ENCRYPTION_KEY=$(openssl rand -hex 32)/" .env
sed -i "s/^SESSION_SECRET=.*/SESSION_SECRET=$(openssl rand -hex 32)/" .env

docker compose up -d --build
open http://localhost:3000
```

Then:

1. **Create the GitHub App.** The first visit offers **Create GitHub App**: GitHub opens a pre-filled page, you click Create, and Hotfix stores the app's credentials encrypted. It signs people in and opens pull requests, using short-lived tokens limited to the repos you pick. (Already have an app? Set the `GITHUB_APP_*` variables instead.)
2. **Sign in with GitHub.** The first person to sign in owns the instance. Sign-ups stay closed unless you set `ALLOW_SIGNUP=true`.
3. **Install the app** on the repositories you want fixed (Settings → GitHub).
4. **Settings → AI provider.** Paste a key and pick a model (defaults: `claude-opus-5-5` for Anthropic, any model on OpenRouter, or `qwen3-coder` on Ollama).
5. **Projects → New project.** Pick the repo, then open **Connect** for ingest URLs and send a test error.
6. **Settings → Notifications.** Add a Telegram bot, a Slack app, Discord or PagerDuty.

> **Upgrading an existing instance?** Hotfix now reads your CI results, so its GitHub App asks for two read-only permissions: _Checks_ and _Commit statuses_. Accept it under GitHub → Settings → Applications → Installed GitHub Apps → your Hotfix app → **Review request**. Until you do, PRs are marked "Untested" and Merge is still offered.

## Connecting sources

Each project has a secret ingest key. Every URL below is available, ready to copy, in **Project → Connect**.

| Source           | Endpoint                           | Notes                                                                                                    |
| ---------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Vercel log drain | `POST /api/v1/ingest/<key>/vercel` | Optional `x-vercel-verify` token and HMAC-SHA1 signature check                                           |
| Sentry           | `POST /api/v1/ingest/<key>/sentry` | Internal integration webhook; optional `sentry-hook-signature` check                                     |
| JSON events      | `POST /api/v1/ingest/<key>/events` | `{ message, stack?, errorType?, level?, environment?, release?, service?, url?, context? }`, or an array. Add `route`, `method`, `status` and `durationMs` to track error rates and latency; successful requests with `level: "info"` are counted, not stored |
| Raw text logs    | `POST /api/v1/ingest/<key>/text`   | Any log blob; Hotfix extracts the stack traces                                                           |
| CLI              | `npx hotfix run -- <cmd>`          | See below                                                                                                |

### CLI

```bash
npx hotfix init --url https://hotfix.example.com --key hf_xxx   # writes a git-ignored .hotfixrc
npx hotfix run -- npm run dev                                    # report crashes
npx hotfix run --fix-with claude -- npm run dev                  # …and let Claude Code fix them
docker logs -f api 2>&1 | npx hotfix pipe --service api          # any log stream
npx hotfix test                                                  # send a sample error
```

**Deploys.** Send `release` (a git SHA works best) with your events. The first time a new release shows up counts as a deploy, and problems that start within 30 minutes of it are linked to its commits.

> Vercel and Sentry need to reach your instance, so deploy it somewhere public (a small VPS, Railway or Fly) or use a tunnel. The CLI, Docker pipe and Telegram buttons all work on localhost.

## Configuration

| Variable                 | Default                 | Description                                                                       |
| ------------------------ | ----------------------- | --------------------------------------------------------------------------------- |
| `DATABASE_URL`           | –                       | Postgres connection string                                                        |
| `ENCRYPTION_KEY`         | –                       | **Required.** 32+ chars; encrypts BYOK keys, the GitHub App and channel configs  |
| `SESSION_SECRET`         | –                       | **Required.** 32+ chars; signs sessions and action links                          |
| `APP_URL`                | `http://localhost:3000` | Public URL of the web app (links in PRs and notifications, GitHub callbacks)      |
| `ALLOW_SIGNUP`           | `false`                 | Let other GitHub users create workspaces. The first sign-in always works          |
| `GITHUB_APP_*`           | –                       | `_ID`, `_SLUG`, `_PRIVATE_KEY` plus `GITHUB_CLIENT_ID`/`_SECRET` for an existing app |
| `TRUST_PROXY`            | `false`                 | Set when a reverse proxy sets `X-Forwarded-For`; otherwise clients could fake IPs |
| `RUN_WORKER_IN_PROCESS`  | `true`                  | Run the job worker inside the API process (compose runs it separately)            |
| `WORKER_CONCURRENCY`     | `2`                     | Parallel jobs per worker                                                          |
| `FIX_GRACE_MINUTES`      | `10`                    | Errors this soon after a merge are ignored (the deploy may still be rolling out)  |
| `FIX_VERIFY_MINUTES`     | `60`                    | No errors for this long after a merge → the fix is verified                       |
| `API_INTERNAL_URL`       | `http://localhost:4000` | Where the web server proxies `/api/*`. Baked in at build time                     |
| `LOG_LEVEL`              | `info`                  | `debug` · `info` · `warn` · `error`                                               |

## Local development

Requires [Bun](https://bun.sh) 1.4+ and Docker (for Postgres).

```bash
bun install
cp .env.example .env            # then set ENCRYPTION_KEY and SESSION_SECRET
docker compose -f docker-compose.dev.yml up -d    # Postgres on :5434
bun run db:migrate              # apply migrations + generate the Prisma client
SEED_EMAIL=you@example.com bun run db:seed   # optional demo data for your GitHub email
bun run dev                     # web on :3000, api on :4000 (worker runs in-process)
```

| Command                           | What it does                           |
| --------------------------------- | -------------------------------------- |
| `bun run dev`                     | Run all apps in watch mode (Turborepo) |
| `bun run typecheck`               | Type-check every workspace             |
| `bun run test`                    | Run the unit tests (Bun test runner)   |
| `bun run lint` / `bun run format` | Biome                                  |
| `bun run build`                   | Production builds                      |

## Architecture

```
apps/
  web/        Next.js 16 (App Router, Cache Components) · shadcn/ui · TanStack Query · zustand
              src/modules/<feature>/{components,hooks}   ← module-driven UI
  api/        Bun + Express 5 · module-driven REST API + Postgres-backed job worker
              src/modules/<feature>/{*.routes,*.service,*.jobs}.ts
  cli/        `hotfix` CLI, bundled to one Node-compatible file for npx
packages/
  db/         Prisma 7 schema, migrations, pg driver adapter client, demo seed
  shared/     zod schemas, DTO types, log parsing, fingerprinting, path mapping, patching
  tsconfig/   shared TypeScript configs
```

**API modules:** `auth` (Better Auth, GitHub sign-in) · `github` (GitHub App, installation tokens) · `projects` · `ingest` · `incidents` (incl. chat and agent hand-off) · `analysis` (context builder, prompt, evidence checks, syntax check, validate-and-repair loop) · `llm` (Anthropic + OpenAI-compatible providers) · `fixes` (branch/commit/PR, CI watch and repair, merge, post-merge verification) · `metrics` (per-route request counts, spike and slowdown detector) · `deploys` · `sandbox` (optional E2B checks) · `notifications` (Telegram poller, Slack app, Discord, PagerDuty, webhooks) · `actions` (signed one-click links) · `settings` (BYOK) · `stats` · `jobs` (`FOR UPDATE SKIP LOCKED` queue with retries).

**Request flow:** the browser talks only to Next.js. `/api/*` is rewritten to the Express API, so cookies are first-party and there's no CORS setup.

## Security notes

- Sign-in is GitHub only (no passwords). The first user owns the instance; sign-ups are closed by default.
- Hotfix works through a GitHub App installed on the repos you pick. It uses 1-hour installation tokens, can only write to `hotfix/*` branches, and has no permission to touch GitHub Actions workflows. CI access is read-only. Branch protection and required checks on your base branch still apply to merges.
- Patches are applied and parsed by Hotfix before anything is pushed; edits to manifests, lockfiles, CI, Dockerfiles, build configs and `.env*` are rejected, and patches that add network calls, process execution, env access or file writes wait for a human. Nothing from your repo is executed on the Hotfix server.
- Log lines, CI output and commit messages are treated as untrusted data in prompts, and the model's evidence is checked in code, not taken on trust.
- BYOK keys, the GitHub App credentials and channel configs are encrypted with AES-256-GCM. Keep `ENCRYPTION_KEY` safe; losing it makes the stored secrets unreadable.
- Ingest keys are per project and can be rotated. Vercel and Sentry signatures can be enforced per project; Slack button clicks are verified with your signing secret and limited to an allowlist, as are Telegram group taps.
- Action links are HMAC-signed, expire after 7 days, and open a confirmation page (no state change on GET).
- The optional E2B sandbox gets only the repo archive at the PR's commit: no Hotfix secrets or tokens. The network is cut after install and the VM is destroyed afterwards.
- Code is sent only to the model provider you configure, and only the files involved in the incident.

## Roadmap

- [ ] Vercel deployment webhooks (exact deploy times and commits)
- [ ] Per-project model overrides and monthly token budgets
- [ ] Source map support for minified browser stacks
- [ ] GitLab and Bitbucket

## License

[MIT](./LICENSE)
