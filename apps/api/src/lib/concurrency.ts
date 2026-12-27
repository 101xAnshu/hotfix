/**
 * Runs `run` for every item, starting in order with at most `limit` at a time. Like a plain loop,
 * an error stops further items from starting. It is thrown once the running ones have finished,
 * so nothing is left working in the background.
 */
export async function forEachLimited<T>(
  items: readonly T[],
  limit: number,
  run: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let next = 0;
  let failed: { error: unknown } | undefined;
  async function lane() {
    while (!failed && next < items.length) {
      const index = next++;
      try {
        await run(items[index]!, index);
      } catch (error) {
        failed ??= { error };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  if (failed) throw failed.error;
}
