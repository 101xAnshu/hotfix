/**
 * Lets at most `total` tasks run at once, and at most `perKey` with the same key. The rest wait,
 * and each place that frees up goes to the first one waiting that may start, so a key with all its
 * tasks stuck doesn't hold back the others. A waiting task holds no connection, transaction or
 * lock. A place is freed only when its task has settled.
 */
export function createTurns({ perKey, total }: { perKey: number; total: number }) {
  const waiting: { key: string; start: () => void }[] = [];
  const running = new Map<string, number>();
  let all = 0;
  const mayStart = (key: string) => all < total && (running.get(key) ?? 0) < perKey;
  const count = (key: string, change: 1 | -1) => {
    all += change;
    const n = (running.get(key) ?? 0) + change;
    if (n) running.set(key, n);
    else running.delete(key);
  };
  return async function takeTurn<T>(key: string, task: () => Promise<T>): Promise<T> {
    // Whoever is waiting can't start yet, so a task that can isn't jumping ahead of anyone.
    if (mayStart(key)) count(key, 1);
    else await new Promise<void>((start) => waiting.push({ key, start }));
    try {
      return await task();
    } finally {
      count(key, -1);
      // One place was freed, so at most one more can start. It is counted here, before it runs.
      const next = waiting.findIndex((w) => mayStart(w.key));
      if (next !== -1) {
        const [{ key, start }] = waiting.splice(next, 1) as [(typeof waiting)[number]];
        count(key, 1);
        start();
      }
    }
  };
}
