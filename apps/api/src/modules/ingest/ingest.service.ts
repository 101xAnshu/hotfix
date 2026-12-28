import { type Incident, Prisma, type Project, prisma } from "@hotfix/db";
import {
  formatShortId,
  type IngestResultDTO,
  MAX_EVENTS_PER_INCIDENT,
  truncate,
} from "@hotfix/shared";
import {
  fingerprint,
  formatCulprit,
  messageKey,
  type NormalizedEvent,
  normalizeRoute,
  topFrame,
} from "@hotfix/shared/logs";
import { appUrl } from "../../config/env";
import { captureNewIncident } from "../../lib/analytics";
import { logger } from "../../lib/logger";
import { ignoreRegex, MAX_REGEX_PATTERNS } from "../../lib/safe-regex";
import { logActivity } from "../activity/activity.service";
import {
  captureRecurrence,
  countsAsRecurrence,
  markFixRecurred,
  pendingMergedFix,
  releaseSeenAt,
  withinGrace,
} from "../fixes/verify";
import { enqueue } from "../jobs/queue";
import { claimNewIncident } from "../quotas/quotas";
import { createTurns } from "./turns";

function matchesIgnore(message: string, patterns: string[]): boolean {
  let regexes = 0;
  return patterns.some((p) => {
    if (p.length > 2 && p.startsWith("/") && p.endsWith("/")) {
      // Saved before the limit or with syntax RE2 lacks: skipped rather than run.
      if (++regexes > MAX_REGEX_PATTERNS) return false;
      return ignoreRegex(p.slice(1, -1))?.(message) ?? false;
    }
    return message.toLowerCase().includes(p.toLowerCase());
  });
}

export function shouldIgnore(
  project: Pick<Project, "environments" | "ignorePatterns">,
  event: NormalizedEvent,
): boolean {
  if (event.level !== "error" && event.level !== "fatal") return true;
  if (
    project.environments.length > 0 &&
    event.environment &&
    !project.environments.includes(event.environment)
  ) {
    return true;
  }
  return matchesIgnore(`${event.errorType ?? ""}: ${event.message}`, project.ignorePatterns);
}

export function incidentTitle(event: Pick<NormalizedEvent, "errorType" | "message">): string {
  const first = messageKey(event.message);
  return truncate(event.errorType ? `${event.errorType}: ${first}` : first, 140);
}

/** Events looked at together; also bounds how long their incidents stay locked. */
const EVENTS_PER_BATCH = 100;
/**
 * Batches stored at the same time in this process, for one workspace and for all. The worker
 * shares the event loop and the connection pool (10), and an alert takes about 20 queries, each
 * waiting behind whatever ingest has started. More batches store a little more, but then alerts
 * fall behind in an error storm; fewer leave the process idle when the database is a few
 * milliseconds away. The extra place lets others through while one workspace is stuck on a lock.
 */
const takeTurn = createTurns({ perKey: 4, total: 5 });
/** An incident's stored events are trimmed to the newest ones every this many occurrences. */
const PRUNE_EVERY = 25;
/** The dashboard lists this many latest signals, sorted by receivedAt alone. */
const LATEST_SIGNALS = 6;

type Outcome = {
  incident: Incident;
  isNew: boolean;
  regressed: boolean;
  /** Set when the error came back after a Hotfix fix went live. */
  recurred?: { fixId: string; since: Date };
  /** True when this event marked that fix as not holding. */
  fixRecurred?: boolean;
  /** A merged fix is waiting to be judged, so the next event has to be checked against it too. */
  awaitingFix?: boolean;
};

/**
 * Adds a batch's events with a single parameter. Prisma's createMany takes several milliseconds to
 * prepare 50 of them, mostly on the event loop that the worker shares. A value Postgres can't take
 * fails the batch, which is then stored one event at a time.
 */
async function insertEvents(tx: Prisma.TransactionClient, events: Prisma.EventCreateManyInput[]) {
  // Half of a surrogate pair is stored as U+FFFD when sent as text, but isn't valid in JSON.
  const text = (value?: string | null) => value?.replace(/\p{Surrogate}/gu, "\ufffd");
  const rows = events.map((e) => ({
    ...e,
    message: text(e.message),
    errorType: text(e.errorType),
    stack: text(e.stack),
    environment: text(e.environment),
    release: text(e.release),
    service: text(e.service),
    url: text(e.url),
  }));
  const input = JSON.stringify(rows);
  // Prisma leaves out nested keys with this name; JSON would keep them.
  if (input.includes('"__proto__":')) {
    await tx.event.createMany({ data: events });
    return;
  }
  await tx.$executeRaw`
    INSERT INTO "Event" (id, "incidentId", "projectId", level, source, message, "errorType", stack,
                         frames, environment, release, service, url, metadata, "occurredAt",
                         "receivedAt")
    SELECT gen_random_uuid()::text, e."incidentId", e."projectId", e.level, e.source, e.message,
           e."errorType", e.stack, e.frames, e.environment, e.release, e.service, e.url, e.metadata,
           e."occurredAt", e."receivedAt"
      FROM json_to_recordset(${input}::json) AS e(
             "incidentId" text, "projectId" text, level "EventLevel", source "EventSource",
             message text, "errorType" text, stack text, frames jsonb, environment text,
             release text, service text, url text, metadata jsonb, "occurredAt" timestamp(3),
             "receivedAt" timestamp(3))`;
}

type ReceivedEvent = NormalizedEvent & { receivedAt: Date };

function eventData(
  project: Project,
  incidentId: string,
  event: ReceivedEvent,
): Prisma.EventCreateManyInput {
  return {
    incidentId,
    projectId: project.id,
    level: event.level,
    source: event.source,
    message: truncate(event.message, 20_000),
    errorType: event.errorType,
    stack: event.stack ? truncate(event.stack, 100_000) : null,
    frames: event.frames.slice(0, 100) as unknown as Prisma.InputJsonValue,
    environment: event.environment,
    release: event.release,
    service: event.service,
    url: event.url,
    metadata: {
      ...event.metadata,
      ...(event.route ? { route: event.route } : {}),
      ...(event.method ? { method: event.method } : {}),
      ...(event.status ? { status: event.status } : {}),
    } as Prisma.InputJsonValue,
    occurredAt: event.occurredAt,
    receivedAt: event.receivedAt,
  };
}

async function saveEvent(
  tx: Prisma.TransactionClient,
  project: Project,
  event: ReceivedEvent,
  outcome: Outcome,
) {
  const { incident, isNew, regressed, recurred } = outcome;
  await tx.event.create({ data: eventData(project, incident.id, event) });

  if (isNew) {
    await logActivity(
      incident.id,
      "incident.created",
      incident.fingerprint.startsWith("sample:")
        ? "Sample error sent from Connect. The pipeline usually ends with a diagnosis and no pull request."
        : `First seen via ${event.source}`,
      { db: tx },
    );
    if (project.autoAnalyze)
      await enqueue("analyze_incident", { incidentId: incident.id }, { db: tx });
    else await enqueue("notify", { incidentId: incident.id, kind: "new" }, { db: tx });
  } else if (regressed) {
    const judgedRecurred =
      recurred && (await markFixRecurred(recurred.fixId, incident.id, recurred.since, tx));
    outcome.fixRecurred = judgedRecurred || false;
    if (!judgedRecurred) {
      await logActivity(incident.id, "incident.regressed", "Seen again after being resolved", {
        db: tx,
      });
      if (!project.autoAnalyze)
        await enqueue("notify", { incidentId: incident.id, kind: "regressed" }, { db: tx });
    }
    if (project.autoAnalyze)
      await enqueue("analyze_incident", { incidentId: incident.id }, { db: tx });
  }
  return outcome;
}

/** Null when the event would open a new incident past the hosted daily limit. */
async function upsertIncident(
  project: Project,
  event: ReceivedEvent,
  fp: string,
): Promise<Outcome | null> {
  const existing = await prisma.incident.findUnique({
    where: { projectId_fingerprint: { projectId: project.id, fingerprint: fp } },
  });

  if (existing) {
    let regressed = existing.status === "resolved";
    let recurred: Outcome["recurred"];
    const fix = existing.status === "ignored" ? null : await pendingMergedFix(existing.id);
    if (fix?.mergedAt && !fix.mergeSha) {
      // Fixes merged before release tracking: judged from the merge time. Errors right after a
      // merge are usually from before the deploy finished.
      if (regressed) {
        if (withinGrace(fix.mergedAt, event.occurredAt)) regressed = false;
        else recurred = { fixId: fix.id, since: fix.mergedAt };
      }
    } else if (
      fix?.deployedAt &&
      countsAsRecurrence(fix, event, await releaseSeenAt(project.id, event.release))
    ) {
      // The error came back on a release that contains the fix.
      regressed = true;
      recurred = { fixId: fix.id, since: fix.deployedAt };
    }
    // An open incident whose fix is merged but unconfirmed reopens only on recurrence; errors
    // from old releases still rolling out are just counted.
    const reopenFrom =
      existing.status === "open"
        ? { status: "open" as const, stage: "merged" as const }
        : { status: "resolved" as const };
    const counted = await prisma.$transaction(async (tx) => {
      // Lock the fix before the incident, the order verify.ts uses when it confirms recovery,
      // so a recurrence arriving while that runs waits instead of deadlocking.
      if (regressed && recurred)
        await tx.$queryRaw`SELECT id FROM "Fix" WHERE id = ${recurred.fixId} FOR UPDATE`;
      if (regressed) {
        const { count } = await tx.incident.updateMany({
          where: { id: existing.id, ...reopenFrom },
          data: {
            status: "open",
            resolvedAt: null,
            stage: project.autoAnalyze ? "queued" : "idle",
          },
        });
        regressed = count === 1;
        if (!regressed) recurred = undefined;
      }
      if (event.occurredAt > existing.lastSeenAt) {
        await tx.incident.updateMany({
          where: { id: existing.id, lastSeenAt: { lt: event.occurredAt } },
          data: { lastSeenAt: event.occurredAt },
        });
      }
      const incident = await tx.incident.update({
        where: { id: existing.id },
        data: {
          occurrences: { increment: 1 },
          environment: event.environment ?? undefined,
        },
      });
      return saveEvent(tx, project, event, { incident, isNew: false, regressed, recurred });
    });
    counted.awaitingFix = !!fix && !counted.fixRecurred;
    return counted;
  }

  let created: Outcome | null;
  try {
    created = await prisma.$transaction(async (tx) => {
      // Inside the transaction: if this request loses the race below, the slot is returned.
      if (!(await claimNewIncident(tx, project.workspaceId))) return null;
      const ws = await tx.workspace.update({
        where: { id: project.workspaceId },
        data: { incidentSeq: { increment: 1 } },
        select: { incidentSeq: true },
      });
      const incident = await tx.incident.create({
        data: {
          workspaceId: project.workspaceId,
          projectId: project.id,
          seq: ws.incidentSeq,
          fingerprint: fp,
          title: incidentTitle(event),
          errorType: event.errorType,
          message: truncate(event.message, 4000),
          culprit:
            formatCulprit(topFrame(event.frames)) ??
            (event.route ? `${event.method ? `${event.method} ` : ""}${event.route}` : null),
          route: event.route ?? null,
          severity: event.level === "fatal" ? "high" : "medium",
          environment: event.environment,
          stage: project.autoAnalyze ? "queued" : "idle",
          firstSeenAt: event.occurredAt,
          lastSeenAt: event.occurredAt,
        },
      });
      return saveEvent(tx, project, event, { incident, isNew: true, regressed: false });
    });
  } catch (err) {
    // Two requests raced to create the same incident; fall back to the update path.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return upsertIncident(project, event, fp);
    }
    throw err;
  }
  if (created) {
    if (created.isNew)
      captureNewIncident(project.workspaceId, created.incident, "error", event.source);
    return created;
  }
  // Out of slots. Waiting on the counter's row lock means a request that took the last slot
  // for this same error has committed by now: count this event on its incident.
  const now = await prisma.incident.findUnique({
    where: { projectId_fingerprint: { projectId: project.id, fingerprint: fp } },
    select: { id: true },
  });
  return now ? upsertIncident(project, event, fp) : null;
}

async function pruneEvents(incidentId: string) {
  const stale = await prisma.event.findMany({
    where: { incidentId },
    orderBy: { occurredAt: "desc" },
    skip: MAX_EVENTS_PER_INCIDENT,
    select: { id: true },
  });
  if (stale.length)
    await prisma.event.deleteMany({ where: { id: { in: stale.map((e) => e.id) } } });
}

type Pending = { event: NormalizedEvent; fp: string };
type Counted = Pick<Incident, "id" | "seq">;

/** The fingerprints among these events that already have an incident which isn't resolved. */
async function activeFingerprints(projectId: string, pending: Pending[]): Promise<Set<string>> {
  const rows = await prisma.incident.findMany({
    where: {
      projectId,
      fingerprint: { in: [...new Set(pending.map((p) => p.fp))] },
      status: { not: "resolved" },
    },
    select: { fingerprint: true },
  });
  return new Set(rows.map((r) => r.fingerprint));
}

/**
 * Counts consecutive events of known incidents in one transaction, with the result of handling
 * them one at a time. Only for events that change nothing but the counters: it stops before the
 * first one that would open or reopen an incident or has a merged fix to be judged against.
 * Returns the incidents of the events it stored and when the last of those was received, or null
 * when the transaction failed and nothing was stored; the caller then handles the events one at a
 * time, so the ones before a bad event are kept.
 */
async function countEvents(
  project: Project,
  run: Pending[],
  received: number,
): Promise<{ incidents: Counted[]; received: number } | null> {
  let finished = false;
  try {
    return await prisma.$transaction(async (tx) => {
      // Locked in id order, so two batches with the same incidents wait instead of deadlocking.
      const locked = await tx.$queryRaw<Pick<Incident, "id" | "seq" | "fingerprint" | "status">[]>`
        SELECT id, seq, fingerprint, status::text AS status FROM "Incident"
         WHERE "projectId" = ${project.id}
           AND fingerprint = ANY(${[...new Set(run.map((p) => p.fp))]})
         ORDER BY id
           FOR NO KEY UPDATE`;
      const open = locked.filter((i) => i.status === "open").map((i) => i.id);
      const fixes = open.length
        ? await tx.fix.findMany({
            where: {
              incidentId: { in: open },
              status: "merged",
              outcome: null,
              mergedAt: { not: null },
            },
            select: { incidentId: true },
          })
        : [];
      const awaiting = new Set(fixes.map((f) => f.incidentId));
      const byFingerprint = new Map(
        locked
          .filter((i) => i.status !== "resolved" && !awaiting.has(i.id))
          .map((i) => [i.fingerprint, i]),
      );
      const stop = run.findIndex((p) => !byFingerprint.has(p.fp));
      const events = (stop === -1 ? run : run.slice(0, stop)).map((p) => ({
        event: p.event,
        incident: byFingerprint.get(p.fp)!,
      }));
      if (events.length === 0) {
        finished = true;
        return { incidents: [], received };
      }

      const changes = new Map<
        string,
        { id: string; count: number; last: Date; environment: string | null }
      >();
      for (const { event, incident } of events) {
        const c = changes.get(incident.id);
        if (!c) {
          changes.set(incident.id, {
            id: incident.id,
            count: 1,
            last: event.occurredAt,
            environment: event.environment,
          });
          continue;
        }
        c.count++;
        if (event.occurredAt > c.last) c.last = event.occurredAt;
        c.environment = event.environment ?? c.environment;
      }
      const updated = await tx.$queryRaw<Pick<Incident, "id" | "occurrences">[]>`
        UPDATE "Incident" i
           SET occurrences = i.occurrences + c.count,
               "lastSeenAt" = GREATEST(i."lastSeenAt", c.last),
               environment = COALESCE(c.environment, i.environment),
               "updatedAt" = ${new Date().toISOString()}::timestamp(3)
          FROM json_to_recordset(${JSON.stringify([...changes.values()])}::json)
            AS c(id text, count int, last timestamp(3), environment text)
         WHERE i.id = c.id
     RETURNING i.id, i.occurrences`;

      // Trimming happens as an incident's count passes a multiple of PRUNE_EVERY, and events after
      // that point stay until the next one: they are inserted once the trim is done.
      const remaining = new Map(updated.map((i) => [i.id, i.occurrences % PRUNE_EVERY]));
      const trimmed = updated
        .filter((i) => i.occurrences % PRUNE_EVERY < changes.get(i.id)!.count)
        .map((i) => i.id);
      const left = new Map([...changes.values()].map((c) => [c.id, c.count]));
      const before: Prisma.EventCreateManyInput[] = [];
      const after: Prisma.EventCreateManyInput[] = [];
      const now = Date.now();
      let last = received;
      for (const [i, { event, incident }] of events.entries()) {
        last = Math.max(last, now - (events.length - 1 - i));
        const n = left.get(incident.id)!;
        left.set(incident.id, n - 1);
        (n > remaining.get(incident.id)! ? before : after).push(
          eventData(project, incident.id, { ...event, receivedAt: new Date(last) }),
        );
      }
      if (before.length) await insertEvents(tx, before);
      if (trimmed.length) await pruneIncidents(tx, trimmed);
      if (after.length) await insertEvents(tx, after);
      finished = true;
      return { incidents: events.map((e) => e.incident), received: last };
    });
  } catch (err) {
    // The commit itself failed: it may have gone through, and storing the events again would
    // count them twice.
    if (finished) throw err;
    logger.debug("could not count events together", { projectId: project.id, err });
    return null;
  }
}

/** Skips events another request is already deleting, so the two can't deadlock. */
async function pruneIncidents(tx: Prisma.TransactionClient, incidentIds: string[]) {
  await tx.$executeRaw`
    DELETE FROM "Event" WHERE id IN (
      SELECT e.id FROM "Event" e
        JOIN (
          SELECT old.id FROM unnest(${incidentIds}::text[]) AS i(id)
           CROSS JOIN LATERAL (
             SELECT id FROM "Event" WHERE "incidentId" = i.id
              ORDER BY "occurredAt" DESC OFFSET ${MAX_EVENTS_PER_INCIDENT}
           ) old
        ) stale ON stale.id = e.id
         FOR UPDATE OF e SKIP LOCKED
    )`;
}

/**
 * Events stored together count back from now a millisecond each, so the newest ones only get
 * different times once that many milliseconds have passed since the last stored event. A fast
 * database gets there sooner: this waits for the rest, before any lock is taken.
 */
async function spaceLatestSignals(received: number, count: number) {
  const needed = Math.min(count, LATEST_SIGNALS);
  // Capped, in case the clock was set back.
  const wait = Math.min(needed, received + needed - Date.now());
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
}

/** Group, store and kick off the pipeline for a batch of normalized events. */
export async function ingestEvents(
  project: Project,
  events: NormalizedEvent[],
  { sample = false }: { sample?: boolean } = {},
): Promise<IngestResultDTO> {
  const result: IngestResultDTO = { accepted: 0, ignored: 0, incidents: [] };
  const seen = new Map<string, IngestResultDTO["incidents"][number]>();
  const accept = (incident: Counted, isNew: boolean) => {
    result.accepted++;
    const prev = seen.get(incident.id);
    seen.set(incident.id, {
      id: incident.id,
      shortId: formatShortId(incident.seq),
      isNew: (prev?.isNew ?? false) || isNew,
      url: `${appUrl}/incidents/${incident.id}`,
    });
  };
  /**
   * The receivedAt of the last event stored. Each event gets a moment between the start of this
   * call and now, never before the previous event's, so lists sorted by it keep the order events
   * were sent in and no event is dated ahead of the clock. Events stored together count back from
   * now by a millisecond each; when more were stored than milliseconds passed, the oldest tie.
   */
  let received = Date.now();

  const storeBatch = async (batch: NormalizedEvent[]) => {
    const pending: Pending[] = [];
    for (const event of batch) {
      if (shouldIgnore(project, event)) {
        result.ignored++;
        continue;
      }
      event.route ??= normalizeRoute(event.url);
      pending.push({ event, fp: sample ? `sample:${fingerprint(event)}` : fingerprint(event) });
    }
    // Order is kept: consecutive events that only add to a known incident are counted together,
    // and everything else (new, reopened, waiting on a fix) goes through upsertIncident alone.
    const active =
      pending.length > 1 ? await activeFingerprints(project.id, pending) : new Set<string>();
    let at = 0;
    while (at < pending.length) {
      let end = at;
      while (end < pending.length && active.has(pending[end]!.fp)) end++;
      if (end - at > 1) {
        await spaceLatestSignals(received, end - at);
        const counted = await countEvents(project, pending.slice(at, end), received);
        if (counted) {
          for (const incident of counted.incidents) accept(incident, false);
          at += counted.incidents.length;
          received = counted.received;
          if (at < end) active.delete(pending[at]!.fp);
          continue;
        }
      }
      for (const { event, fp } of pending.slice(at, Math.max(end, at + 1))) {
        at++;
        const receivedAt = Math.max(received, Date.now());
        const outcome = await upsertIncident(
          project,
          { ...event, receivedAt: new Date(receivedAt) },
          fp,
        );
        if (!outcome) {
          result.ignored++;
          continue;
        }
        received = receivedAt;
        const { incident, isNew, regressed } = outcome;
        if (outcome.fixRecurred && outcome.recurred)
          captureRecurrence(incident.id, outcome.recurred.since);
        if (outcome.awaitingFix) active.delete(fp);
        else active.add(fp);
        accept(incident, isNew);
        if (!isNew && !regressed && incident.occurrences % PRUNE_EVERY === 0)
          await pruneEvents(incident.id);
      }
    }
  };
  // A turn per batch, not per request, so a very large request doesn't hold one until it is done.
  for (let start = 0; start < events.length; start += EVENTS_PER_BATCH)
    await takeTurn(project.workspaceId, () =>
      storeBatch(events.slice(start, start + EVENTS_PER_BATCH)),
    );

  if (result.accepted > 0) {
    await prisma.project.update({ where: { id: project.id }, data: { lastEventAt: new Date() } });
  }
  result.incidents = [...seen.values()];
  if (result.accepted || result.ignored) {
    logger.debug("ingested", {
      project: project.slug,
      accepted: result.accepted,
      ignored: result.ignored,
    });
  }
  return result;
}
