import {
  CaretDownIcon,
  CheckCircleIcon,
  PlayIcon,
  XCircleIcon,
} from "@phosphor-icons/react/dist/ssr";
import { cn } from "@/lib/utils";
import { STORY } from "../story";
import { Container, SectionHead, Status } from "./ui";

type Run = {
  tone: "red" | "mint";
  status: string;
  target: React.ReactNode;
  lines: React.ReactNode[];
  summary: string;
  diff?: boolean;
  title: string;
  body: string;
  icon: React.ReactNode;
};

const RUNS: Run[] = [
  {
    tone: "red",
    status: "Failing",
    target: (
      <>
        {STORY.prodSha} <span className="text-[var(--l-faint)] max-sm:hidden">· production</span>
      </>
    ),
    lines: [1, 2, 3].map((n) => (
      <>
        <span className="text-[var(--l-faint)]">run {n}/3</span>
        <span className="text-[#ff6b6e]">✗</span>
        <span className="text-[#d4d4d4]">TypeError</span>
        <span className="text-[#a1a1aa] max-sm:basis-full max-sm:pl-[calc(8ch+1.5rem)]">
          at calcTotal ({STORY.file}:18)
        </span>
        {n === 1 && (
          <span className="basis-full pl-[calc(8ch+1.5rem)] text-[#8a8a8a] max-sm:hidden">
            Reduce of empty array with no initial value
          </span>
        )}
      </>
    )),
    summary: "3/3 failed · production error matched",
    title: "Fails on production's commit",
    body: "The regression test runs three times on the commit production ran. It has to fail every time, with the error production saw.",
    icon: <XCircleIcon aria-hidden className="size-5 text-[#d4d4d4]" />,
  },
  {
    tone: "mint",
    status: "Passing",
    target: (
      <>
        hotfix/{STORY.id.toLowerCase()}{" "}
        <span className="text-[var(--l-faint)] max-sm:hidden">· PR #{STORY.pr}</span>
      </>
    ),
    lines: [1, 2, 3].map((n) => (
      <>
        <span className="text-[var(--l-faint)]">run {n}/3</span>
        <span className="text-[#3eeba3]">✓</span>
        <span className="text-[#d4d4d4]">empty cart totals to zero</span>
        <span className="text-[#a1a1aa]">{[4, 3, 3][n - 1]}ms</span>
      </>
    )),
    diff: true,
    summary: "3/3 passed · same regression test",
    title: "Passes with the patch",
    body: "The same test passes 3/3 with the patch. Hotfix opens a PR, then waits for your CI before asking you to merge.",
    icon: <CheckCircleIcon aria-hidden className="size-5 text-[#d4d4d4]" />,
  },
];

/** A test run as the product shows it: the run bar on top, its output fading underneath. */
function RunCard({ run }: { run: Run }) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0c0c0c] shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]">
      <div
        role="img"
        aria-label={`${run.status} test run on ${run.tone === "red" ? STORY.prodSha : `PR #${STORY.pr}`}`}
        className={cn(
          "pointer-events-none relative h-[344px] overflow-hidden select-none",
          run.tone === "red" ? "max-sm:h-[332px]" : "max-sm:h-[352px]",
        )}
      >
        <div className="absolute inset-x-0 top-12 flex justify-center px-6">
          <div className="flex h-12 w-full max-w-[420px] items-center gap-3 rounded-xl border border-white/[0.1] bg-[#151515] pr-1.5 pl-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_16px_40px_-16px_rgb(0_0_0/0.8)]">
            <Status tone={run.tone}>{run.status}</Status>
            <span className="mono flex min-w-0 items-center gap-1.5 truncate text-[13px] text-[#e4e4e4]">
              {run.target}
              <CaretDownIcon aria-hidden className="size-3 shrink-0 text-[var(--l-faint)]" />
            </span>
            <span className="ml-auto flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] px-3 text-[13px] text-[#e4e4e4]">
              <PlayIcon aria-hidden weight="fill" className="size-3" />
              Run
            </span>
          </div>
        </div>
        <ul className="mono absolute inset-x-0 top-[124px] flex flex-col gap-2 px-6 text-[13px] leading-6 max-sm:text-[12px] max-sm:leading-5 sm:px-8">
          {run.diff && (
            <li className="-mx-6 mb-2 flex flex-col py-1 text-[12.5px] leading-[22px] sm:-mx-8">
              {[
                [
                  "−",
                  "return items.reduce((sum, i) => sum + i.price * i.qty);",
                  "bg-[#ff6b6e]/[0.07] text-[#ff8f91]",
                ],
                [
                  "+",
                  "return items.reduce((sum, i) => sum + i.price * i.qty, 0);",
                  "bg-[#3eeba3]/[0.07] text-[#5ff0b4]",
                ],
              ].map(([m, code, tone]) => (
                <span
                  key={m}
                  className={cn(
                    "flex gap-3 overflow-hidden px-6 text-ellipsis whitespace-pre sm:px-8",
                    tone,
                  )}
                >
                  <span className="shrink-0">{m}</span>
                  <span className="overflow-hidden text-ellipsis max-sm:hidden">{code}</span>
                  <span className="sm:hidden">
                    {m === "+" ? "items.reduce(add, 0)" : "items.reduce(add)"}
                  </span>
                </span>
              ))}
            </li>
          )}
          {run.lines.map((l, i) => (
            <li key={i} className="flex flex-wrap gap-x-3 whitespace-nowrap">
              {l}
            </li>
          ))}
        </ul>
        <p
          className={cn(
            "absolute inset-x-0 bottom-5 px-6 text-[13px] sm:px-8",
            run.tone === "red" ? "text-[#ff8f91]" : "text-[#5ff0b4]",
          )}
        >
          {run.summary}
        </p>
      </div>
      <div className="px-6 pt-2 pb-8 sm:px-8">
        {run.icon}
        <p className="mt-4 text-[17px] font-[450] tracking-[-0.01em]">{run.title}</p>
        <p className="mt-2 max-w-[420px] text-[14.5px] leading-[23px] text-pretty text-[var(--l-dim)]">
          {run.body}
        </p>
      </div>
    </div>
  );
}

export function Proof() {
  return (
    <section id="proof" className="l-rule py-24 max-sm:py-20">
      <Container>
        <SectionHead
          className="max-w-[680px]"
          title={
            <>
              No proof,
              <br />
              no automatic PR.
            </>
          }
          body="Checked against your repo, not guessed. If Hotfix can't prove the fix, you get a handoff with what it checked, not a PR."
        />
        <p className="mono mt-10 mb-4 text-[13px] leading-5 text-[#a3a3a3]">
          Same regression test · production commit → patched branch
        </p>
        <div className="grid gap-4 min-[960px]:grid-cols-2">
          {RUNS.map((r) => (
            <div key={r.status}>
              <RunCard run={r} />
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
