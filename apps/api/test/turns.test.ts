import { expect, test } from "bun:test";
import { createTurns } from "../src/modules/ingest/turns";

/** Tasks named "a1", "b2" and so on, keyed by letter, that run until told to finish. */
function tasks(limits: { perKey: number; total: number }) {
  const takeTurn = createTurns(limits);
  const started: string[] = [];
  const open = new Map<string, { resolve(value: string): void; reject(error: Error): void }>();
  const run = (name: string) =>
    takeTurn(name[0]!, () => {
      started.push(name);
      return new Promise<string>((resolve, reject) => open.set(name, { resolve, reject }));
    });
  const finish = async (name: string) => {
    open.get(name)!.resolve(`${name} done`);
    await settled();
  };
  return { run, started, open, finish };
}

const settled = () => Bun.sleep(0);

test("one key runs up to its limit, the rest in the order they came", async () => {
  const { run, started, finish } = tasks({ perKey: 2, total: 3 });
  const all = ["a1", "a2", "a3", "a4"].map(run);
  await settled();
  expect(started).toEqual(["a1", "a2"]);
  await finish("a2");
  expect(await all[1]!).toBe("a2 done");
  // One that arrives now goes behind those already waiting.
  all.push(run("a5"));
  await settled();
  expect(started).toEqual(["a1", "a2", "a3"]);
  await finish("a1");
  await finish("a3");
  expect(started).toEqual(["a1", "a2", "a3", "a4", "a5"]);
  await finish("a4");
  await finish("a5");
  await Promise.all(all);
});

test("a key at its limit is passed by others, up to the limit for all", async () => {
  const { run, started, finish } = tasks({ perKey: 2, total: 3 });
  const all = ["a1", "a2", "a3", "b1", "b2", "c1"].map(run);
  await settled();
  expect(started).toEqual(["a1", "a2", "b1"]);
  // Still two of a: the place goes to the first waiting that may start.
  await finish("b1");
  expect(started).toEqual(["a1", "a2", "b1", "b2"]);
  // a may start again and has waited longest.
  await finish("a1");
  expect(started).toEqual(["a1", "a2", "b1", "b2", "a3"]);
  await finish("a2");
  expect(started).toEqual(["a1", "a2", "b1", "b2", "a3", "c1"]);
  for (const name of ["b2", "a3", "c1"]) await finish(name);
  await Promise.all(all);
});

test("a failed task reports its error and frees its place", async () => {
  const { run, started, open, finish } = tasks({ perKey: 1, total: 1 });
  const first = run("a1");
  const second = run("a2");
  open.get("a1")!.reject(new Error("no"));
  await expect(first).rejects.toThrow("no");
  await settled();
  expect(started).toEqual(["a1", "a2"]);
  await finish("a2");
  await second;
  const third = run("b1");
  await settled();
  expect(started).toEqual(["a1", "a2", "b1"]);
  await finish("b1");
  await third;
});
