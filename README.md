<div align="center">

# 🩹 Hotfix

**Prod breaks. A fix PR shows up.**

Hotfix is an open-source, self-hosted AI on-call engineer. It reads your production errors,
finds the root cause in your code, opens a pull request with the fix, and pings your phone
with a **Merge** button.

Bring your own key · Any model · MIT licensed

</div>

---

## What it does

```
 Vercel drain ┐
 Sentry hook  ├─▶  group by fingerprint  ─▶  read code + recent commits  ─▶  root cause
 CLI / Docker ┤                                                                 │
 any HTTP     ┘                                                                 ▼
                         Telegram / Slack / Discord  ◀──  PR on hotfix/*  ◀──  validated patch
                         [✅ Merge] [🙈 Dismiss]
```

1. **Catch.** Errors arrive from Vercel log drains, Sentry webhooks, the CLI wrapper, piped Docker logs, or plain JSON over HTTP. Stack traces from Node, Next.js, Bun, Python and Go are parsed natively.
2. **Group.** Events are fingerprinted (error type + normalized message + top in-app frame), so 10,000 copies of one bug make one incident. A resolved incident that shows up again reopens as a regression.
3. **Diagnose.** Hotfix maps stack frames to files in your repo, pulls the failing files, the manifest, recent commits and the diff of the last change to the failing file. Your model then returns a structured diagnosis: summary, root cause, severity, confidence and a suspect commit.
4. **Fix.** The proposed search/replace edits are **validated against your real files** before anything is pushed. If an edit doesn't apply, the model gets one repair round with the exact error. Environmental problems (missing env vars, outages) get manual steps instead of a code change.
5. **Ship.** The patch goes to a `hotfix/*` branch as one commit, and a PR is opened with the root cause, the explanation and the stats. Hotfix never pushes to your base branch.
6. **Merge from anywhere.** Telegram messages have real buttons (long polling, so it works on localhost). Slack and Discord get signed, expiring action links. Merging squash-merges the PR and resolves the incident.

## Features

- **BYOK, any model.** Anthropic (structured outputs), OpenAI, OpenRouter, or anything OpenAI-compatible: Ollama, LM Studio, vLLM. Keys are AES-256-GCM encrypted at rest.
- **Local mode.** `npx hotfix run -- npm run dev` wraps your dev server and catches crashes. Add `--fix-with claude` or `--fix-with codex` to hand each crash to the coding agent you already pay for.
- **Dashboard.** Overview stats, a filterable incident list, incident pages with the diff, stack frames linked to GitHub, event samples and an activity timeline. ⌘K search.
- **Noise control.** Per-project environment filters, ignore patterns (substring or `/regex/`), and event sampling.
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

1. **Sign up.** The first account becomes the owner. Set `ALLOW_SIGNUP=false` afterwards to lock the instance.
2. **Settings → AI provider.** Paste a key and pick a model (defaults: `claude-opus-5-5` for Anthropic, any model on OpenRouter, or `qwen3-coder` on Ollama).
3. **Settings → GitHub.** Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with _Contents_ and _Pull requests_ read/write on the repos you want fixed.
4. **Projects → New project.** Link the repo, then open **Connect** for ingest URLs and send a test error.
5. **Settings → Notifications.** Add a Telegram bot for one-tap merges.

Want to click around first? Seed a demo workspace: `docker compose exec api hotfix-entrypoint seed`, then log in as `demo@hotfix.dev` / `hotfix-demo`.

## Connecting sources

Each project has a secret ingest key. Every URL below is available, ready to copy, in **Project → Connect**.

| Source           | Endpoint                           | Notes                                                                                                    |
| ---------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Vercel log drain | `POST /api/v1/ingest/<key>/vercel` | Optional `x-vercel-verify` token and HMAC-SHA1 signature check                                           |
| Sentry           | `POST /api/v1/ingest/<key>/sentry` | Internal integration webhook; optional `sentry-hook-signature` check                                     |
| JSON events      | `POST /api/v1/ingest/<key>/events` | `{ message, stack?, errorType?, level?, environment?, release?, service?, url?, context? }`, or an array |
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

> Vercel and Sentry need to reach your instance, so deploy it somewhere public (a small VPS, Railway or Fly) or use a tunnel. The CLI, Docker pipe and Telegram buttons all work on localhost.

## Configuration

| Variable                | Default                 | Description                                                                  |
| ----------------------- | ----------------------- | ---------------------------------------------------------------------------- |
| `DATABASE_URL`          | –                       | Postgres connection string                                                   |
| `ENCRYPTION_KEY`        | –                       | **Required.** 32+ chars; encrypts BYOK keys, tokens and channel configs      |
| `SESSION_SECRET`        | –                       | **Required.** 32+ chars; signs action links                                  |
| `APP_URL`               | `http://localhost:3000` | Public URL of the web app (links in PRs and notifications)                   |
| `ALLOW_SIGNUP`          | `true`                  | Set `false` after creating your account. The first sign-up is always allowed |
| `RUN_WORKER_IN_PROCESS` | `true`                  | Run the job worker inside the API process (compose runs it separately)       |
| `WORKER_CONCURRENCY`    | `2`                     | Parallel jobs per worker                                                     |
| `API_INTERNAL_URL`      | `http://localhost:4000` | Where the web server proxies `/api/*`. Baked in at build time                |
| `LOG_LEVEL`             | `info`                  | `debug` · `info` · `warn` · `error`                                          |

## Local development

Requires [Bun](https://bun.sh) 1.4+ and Docker (for Postgres).

```bash
bun install
cp .env.example .env            # then set ENCRYPTION_KEY and SESSION_SECRET
docker compose -f docker-compose.dev.yml up -d    # Postgres on :5434
bun run db:migrate              # apply migrations + generate the Prisma client
bun run db:seed                 # optional demo data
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

**API modules:** `auth` · `projects` · `ingest` · `incidents` · `analysis` (context builder, prompt, validate-and-repair loop) · `llm` (Anthropic + OpenAI-compatible providers) · `github` · `fixes` (branch/commit/PR/merge) · `notifications` (Telegram poller, Slack, Discord, webhooks) · `actions` (signed one-click links) · `settings` (BYOK) · `stats` · `jobs` (`FOR UPDATE SKIP LOCKED` queue with retries).

**Request flow:** the browser talks only to Next.js. `/api/*` is rewritten to the Express API, so cookies are first-party and there's no CORS setup.

## Security notes

- BYOK keys, GitHub tokens and channel configs are encrypted with AES-256-GCM. Keep `ENCRYPTION_KEY` safe; losing it makes the stored secrets unreadable.
- Sessions are random tokens stored hashed (SHA-256); passwords use argon2id.
- Ingest keys are per project and can be rotated. Vercel and Sentry signatures can be enforced per project.
- Action links are HMAC-signed, expire after 7 days, and open a confirmation page (no state change on GET).
- Hotfix only writes to `hotfix/*` branches. Branch protection and required checks on your base branch still apply to merges.
- Code is sent only to the model provider you configure, and only the files involved in a stack trace.

## Roadmap

- [ ] GitHub App install flow (instead of a personal token)
- [ ] Re-run CI-failure logs through the same pipeline
- [ ] Per-project model overrides and monthly token budgets
- [ ] Source map support for minified browser stacks
- [ ] GitLab and Bitbucket

## License

[MIT](./LICENSE)
