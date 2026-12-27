import { Socket } from "node:net";
import { prisma } from "@hotfix/db";
import { Client } from "pg";
import { logger } from "../../lib/logger";
import { JOB_CHANNEL } from "./queue";

/** How often to look for jobs while notifications aren't arriving. */
export const POLL_MS = 1000;
/** How often to prove notifications still arrive. Each proof also looks for jobs. */
const CHECK_MS = 10_000;
const PROBE_TIMEOUT_MS = 3000;
const CONNECT_TIMEOUT_MS = 5000;
const CLOSE_TIMEOUT_MS = 1000;
const MIN_RETRY_MS = 100;
const MAX_RETRY_MS = 60_000;
/** Timer slack, so a due job is never looked for just before the database calls it due. */
const DUE_SLACK_MS = 5;

/**
 * Tells idle worker slots when to look for a job. Postgres notifies on commit (see enqueue), over
 * one extra connection per process. A notification only means "look now": the claim decides who
 * gets what, so a lost or repeated one is harmless. Until notifications are proven to arrive, and
 * whenever they stop (a lost connection, a transaction pooler), each slot polls every second.
 */
export function createWakeup(connectionString = process.env.DATABASE_URL, checkMs = CHECK_MS) {
  const idle: (() => void)[] = [];
  /** A wake that found no idle slot, kept for the next slot that is about to go idle. */
  let pending = false;
  let closed = false;
  let listening = false;
  let due: { at: number; timer: ReturnType<typeof setTimeout> } | undefined;

  /** Wakes one slot. A slot that gets a job wakes the next, so a burst fills every slot. */
  function wake() {
    const resume = idle.shift();
    if (resume) resume();
    else pending = true;
  }

  function wakeIn(ms: number) {
    // Already due but not claimable: another worker holds the row, so don't spin on it.
    const wait = ms > 0 ? Math.min(Math.ceil(ms) + DUE_SLACK_MS, MAX_RETRY_MS) : POLL_MS;
    const at = performance.now() + wait;
    if (closed || (due && due.at <= at)) return;
    clearTimeout(due?.timer);
    const timer = setTimeout(() => {
      due = undefined;
      wake();
    }, wait);
    due = { at, timer };
  }

  /**
   * Resolves on the next wake, or at once if one came since the slot last looked. While not
   * listening, also after POLL_MS.
   */
  function wait(): Promise<void> {
    if (closed || pending) {
      pending = false;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const resume = () => {
        clearTimeout(timer);
        resolve();
      };
      idle.push(resume);
      if (listening) return;
      timer = setTimeout(() => {
        idle.splice(idle.indexOf(resume), 1);
        resolve();
      }, POLL_MS);
    });
  }

  function wakeAll() {
    for (const resume of idle.splice(0)) resume();
  }

  function setListening(on: boolean) {
    if (on === listening) return;
    listening = on;
    // Slots that went idle while listening have no timer of their own.
    if (!on) wakeAll();
  }

  let settle = (_answered: boolean) => {};
  /** True once settle(true) is called, false after `ms` or on close. */
  function answered(ms: number): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => settle(false), ms);
      settle = (value) => {
        clearTimeout(timer);
        resolve(value);
      };
    });
  }

  // Its own channel, so that checking one process doesn't wake the others.
  const probeChannel = `${JOB_CHANNEL}_${crypto.randomUUID()}`;
  let token = "";
  let sending = false;
  /** Sent on Prisma's connection: through a transaction pooler it won't reach the listener. */
  function probe(): Promise<boolean> {
    // The last one is still stuck in Prisma's pool: don't queue more behind it.
    if (sending) return Promise.resolve(false);
    const sent = crypto.randomUUID();
    token = sent;
    sending = true;
    const result = answered(PROBE_TIMEOUT_MS);
    prisma.$executeRaw`SELECT pg_notify(${probeChannel}, ${sent})`
      .catch(() => {
        if (token === sent) settle(false);
      })
      .finally(() => {
        sending = false;
      });
    return result;
  }

  let hangUp = async () => {};
  /**
   * Opens the listening connection with the driver and URL Prisma uses, so TLS and credentials
   * work the same. Any failure, now or later, only means polling.
   */
  async function connect() {
    const connection = { alive: true };
    const lost = () => {
      if (!connection.alive) return;
      connection.alive = false;
      settle(false);
    };
    const socket = new Socket();
    try {
      const client = new Client({
        connectionString,
        stream: () => socket,
        keepAlive: true,
        connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
        query_timeout: CONNECT_TIMEOUT_MS,
      });
      client.on("error", lost);
      client.on("end", lost);
      client.on("notification", ({ channel, payload }) => {
        if (channel === JOB_CHANNEL) wake();
        else if (payload === token) settle(true);
      });
      hangUp = async () => {
        // A dead connection never confirms the goodbye.
        const force = setTimeout(() => socket.destroy(), CLOSE_TIMEOUT_MS);
        await client.end().catch(() => {});
        clearTimeout(force);
        socket.destroy();
      };
      // Hanging up while the driver connects leaves its connect() pending forever.
      const ended = new Promise<never>((_, reject) => client.once("end", reject));
      const subscribed = client
        .connect()
        .then(() => client.query(`LISTEN "${probeChannel}"`))
        .then(() => client.query(`LISTEN ${JOB_CHANNEL}`));
      await Promise.race([subscribed, ended]);
    } catch {
      lost();
    }
    return connection;
  }

  async function listen() {
    let retry = MIN_RETRY_MS;
    let warned = false;
    while (!closed) {
      const connection = await connect();
      while (connection.alive && !closed && (await probe())) {
        if (!listening) logger.info("worker wakes on job notifications");
        setListening(true);
        // Jobs committed before this connection listened sent nothing here.
        wake();
        retry = MIN_RETRY_MS;
        warned = false;
        if (connection.alive) await answered(checkMs);
      }
      setListening(false);
      await hangUp();
      if (closed) return;
      if (!warned)
        logger.warn(
          "job notifications aren't arriving, so the worker polls every second (expected behind a transaction pooler)",
        );
      warned = true;
      await answered(retry);
      retry = Math.min(retry * 2, MAX_RETRY_MS);
    }
  }

  const stopped = listen();

  return {
    wake,
    wakeIn,
    wait,
    listening: () => listening,
    /** Frees idle slots at once; resolves when the listening connection is closed. */
    async close() {
      closed = true;
      clearTimeout(due?.timer);
      settle(false);
      wakeAll();
      await hangUp();
      await stopped;
    },
  };
}
