import type { FixDTO, ReproductionRun } from "@hotfix/shared";
import { CheckCircleIcon, WarningCircleIcon, XCircleIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

function runText(run: ReproductionRun | null, expect: "fail" | "pass"): string {
  if (!run) return "Not run";
  if (run.status === "error") return `Didn't finish: ${run.error ?? "unknown error"}`;
  const n = run.runs.length;
  const failed = run.runs.filter((r) => r.exitCode !== 0).length;
  const matched = run.runs.filter((r) => r.matched).length;
  return expect === "fail"
    ? `Failed ${failed}/${n} runs, ${matched}/${n} with the production error`
    : `Passed ${n - failed}/${n} runs`;
}

function Row({
  label,
  run,
  expect,
}: {
  label: string;
  run: ReproductionRun | null;
  expect: "fail" | "pass";
}) {
  const good = run
    ? expect === "fail"
      ? run.runs.length > 0 && run.runs.every((r) => r.matched)
      : run.status === "passed"
    : false;
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-1.5 text-sm">
        {good ? (
          <CheckCircleIcon className="size-4 shrink-0 text-mint" weight="fill" />
        ) : run?.status === "error" || !run ? (
          <WarningCircleIcon className="size-4 shrink-0 text-warning" weight="fill" />
        ) : (
          <XCircleIcon className="size-4 shrink-0 text-destructive" weight="fill" />
        )}
        <span className="text-muted-foreground">{label}</span>
        <span className="ml-auto text-right">{runText(run, expect)}</span>
      </summary>
      {run?.output && (
        <pre className="mt-1 mb-2 max-h-64 overflow-auto rounded-md bg-black/30 p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {run.output}
        </pre>
      )}
    </details>
  );
}

/** The regression test against production's revision, then with the patch. */
export function ReproductionPanel({ fix }: { fix: FixDTO }) {
  const r = fix.reproduction;
  if (!r && !fix.testPath) return null;
  const verified = r?.status === "reproduced";
  return (
    <div className="rounded-lg bg-white/[0.03] px-3 py-2.5">
      <p
        className={cn(
          "text-sm font-medium",
          !r ? "text-muted-foreground" : verified ? "text-mint" : "text-warning",
        )}
      >
        {!r
          ? "Reproducing the failure in a sandbox…"
          : verified
            ? "Failure reproduced and fixed"
            : "Incident fix unverified"}
      </p>
      {r && <p className="mt-0.5 text-[13px] text-muted-foreground">{r.summary}</p>}
      {r?.before && (
        <div className="mt-2 divide-y divide-white/[0.06]">
          <Row
            label={`Before the fix${r.revision ? ` (${r.revision.slice(0, 7)})` : ""}`}
            run={r.before}
            expect="fail"
          />
          <Row label="With the fix" run={r.after} expect="pass" />
        </div>
      )}
      {r?.revisionSource === "default_branch" && (
        <p className="mt-1.5 text-[12px] text-faint">
          The events carry no release SHA, so the test ran on the default branch head.
        </p>
      )}
      {fix.testPath && fix.testContent && (
        <details className="mt-2">
          <summary className="cursor-pointer text-[12.5px] text-muted-foreground">
            Regression test <span className="font-mono">{fix.testPath}</span>
          </summary>
          <pre className="mt-1 max-h-80 overflow-auto rounded-md bg-black/30 p-2 font-mono text-[11px] leading-relaxed text-muted-foreground">
            {fix.testContent}
          </pre>
        </details>
      )}
    </div>
  );
}
