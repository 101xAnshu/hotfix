import { prisma } from "@hotfix/db";
import { type FileEdit, formatShortId, slugify, truncate } from "@hotfix/shared";
import { applyEdits, diffStats, PatchError, protectedPathReason } from "@hotfix/shared/patch";
import { appUrl } from "../../config/env";
import { badRequest, notFound } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { logActivity } from "../activity/activity.service";
import { GithubClient } from "../github/github.client";
import { enqueue } from "../jobs/queue";
import { getSecrets } from "../settings/settings.service";

async function githubFor(workspaceId: string): Promise<GithubClient> {
  const { githubToken } = await getSecrets(workspaceId);
  if (!githubToken) throw badRequest("Connect GitHub in Settings to open pull requests");
  return new GithubClient(githubToken);
}

async function loadFix(fixId: string) {
  const fix = await prisma.fix.findUnique({
    where: { id: fixId },
    include: { incident: { include: { project: true } }, analysis: true },
  });
  if (!fix) throw notFound("Fix");
  return fix;
}

export function branchName(seq: number, title: string): string {
  return `hotfix/${formatShortId(seq).toLowerCase()}-${slugify(title).slice(0, 40)}`.replace(
    /-+$/,
    "",
  );
}

export function pullRequestBody(input: {
  shortId: string;
  incidentId: string;
  summary: string | null;
  rootCause: string | null;
  explanation: string | null;
  confidence: number | null;
  occurrences: number;
  model: string | null;
  stats: { additions: number; deletions: number; files: number };
}): string {
  const confidence = input.confidence !== null ? `${Math.round(input.confidence * 100)}%` : "n/a";
  return [
    `## 🩹 Hotfix ${input.shortId}`,
    input.summary ?? "",
    "### Root cause",
    input.rootCause ?? "_Not available_",
    "### The fix",
    input.explanation ?? "",
    "---",
    `| Confidence | Occurrences | Change |`,
    `| --- | --- | --- |`,
    `| ${confidence} | ${input.occurrences} | +${input.stats.additions} −${input.stats.deletions} in ${input.stats.files} file(s) |`,
    "",
    `[Open incident in Hotfix](${appUrl}/incidents/${input.incidentId})`,
    "",
    `<sub>Opened automatically by [Hotfix](https://github.com/101xAnshu/hotfix), the open-source self-healing prod agent${
      input.model ? ` · diagnosed with \`${input.model}\`` : ""
    }. Review before merging.</sub>`,
  ].join("\n\n");
}

/** Create a branch + commit + PR for a ready fix. Re-applies the edits on the latest base branch. */
export async function openPullRequest(fixId: string): Promise<void> {
  const fix = await loadFix(fixId);
  const { incident } = fix;
  const { project } = incident;
  if (fix.status !== "ready" && fix.status !== "failed") return;

  const gh = await githubFor(incident.workspaceId);
  const owner = project.repoOwner;
  const repo = project.repoName;
  const shortId = formatShortId(incident.seq);
  await prisma.incident.update({ where: { id: incident.id }, data: { stage: "fixing" } });

  const baseSha = await gh.getBranchSha(owner, repo, project.defaultBranch);
  const edits = fix.edits as unknown as FileEdit[];
  // Defense in depth: never commit to protected paths, whatever is stored in the database.
  const blocked = edits.find((e) => e.path.includes("..") || protectedPathReason(e.path));
  if (blocked) {
    const message = `Refusing to commit to ${blocked.path}: it is a protected path.`;
    await prisma.fix.update({ where: { id: fix.id }, data: { status: "failed", error: message } });
    await prisma.incident.update({ where: { id: incident.id }, data: { stage: "failed" } });
    await logActivity(incident.id, "pr.failed", message);
    return;
  }
  const files: Record<string, string | null> = {};
  for (const path of new Set(edits.map((e) => e.path)))
    files[path] = await gh.getFile(owner, repo, path, baseSha);

  let patched: ReturnType<typeof applyEdits>;
  try {
    patched = applyEdits(files, edits);
  } catch (err) {
    if (!(err instanceof PatchError)) throw err;
    const message = `The code changed since the analysis, so the patch no longer applies (${err.message}). Re-run the analysis.`;
    await prisma.fix.update({ where: { id: fix.id }, data: { status: "failed", error: message } });
    await prisma.incident.update({ where: { id: incident.id }, data: { stage: "failed" } });
    await logActivity(incident.id, "pr.failed", message);
    await enqueue("notify", { incidentId: incident.id, kind: "failed" });
    return;
  }

  const title = fix.analysis?.title ?? incident.title;
  const branch = branchName(incident.seq, title);
  const headSha = await gh.commitFiles({
    owner,
    repo,
    baseSha,
    branch,
    message:
      `fix: ${truncate(title, 60)}\n\nHotfix ${shortId}: ${fix.analysis?.summary ?? incident.message}`.slice(
        0,
        2000,
      ),
    files: patched.map((p) => ({ path: p.path, content: p.after })),
  });

  const pr = await gh.openPullRequest({
    owner,
    repo,
    head: branch,
    base: project.defaultBranch,
    title: `fix: ${truncate(title, 68)}`,
    draft: project.draftPr,
    body: pullRequestBody({
      shortId,
      incidentId: incident.id,
      summary: fix.analysis?.summary ?? null,
      rootCause: fix.analysis?.rootCause ?? null,
      explanation: fix.explanation,
      confidence: fix.analysis?.confidence ?? null,
      occurrences: incident.occurrences,
      model: fix.analysis?.model ?? null,
      stats: diffStats(fix.diff ?? ""),
    }),
  });

  await prisma.fix.update({
    where: { id: fix.id },
    data: { status: "pr_open", branch, headSha, prNumber: pr.number, prUrl: pr.url, error: null },
  });
  await prisma.incident.update({ where: { id: incident.id }, data: { stage: "pr_open" } });
  await logActivity(incident.id, "pr.opened", `Opened PR #${pr.number}`, {
    metadata: { url: pr.url },
  });
  await enqueue("notify", { incidentId: incident.id, kind: "pr_opened" });
}

async function latestFix(
  workspaceId: string,
  incidentId: string,
  statuses: ("ready" | "pr_open" | "failed")[],
) {
  const incident = await prisma.incident.findFirst({
    where: { id: incidentId, workspaceId },
    select: { id: true },
  });
  if (!incident) throw notFound("Incident");
  const fix = await prisma.fix.findFirst({
    where: { incidentId, status: { in: statuses } },
    orderBy: { createdAt: "desc" },
  });
  return fix;
}

export async function requestOpenPullRequest(
  workspaceId: string,
  incidentId: string,
  actor: string,
) {
  const fix = await latestFix(workspaceId, incidentId, ["ready", "failed"]);
  if (!fix) throw badRequest("There is no patch ready to open as a pull request");
  await githubFor(workspaceId);
  if (fix.status === "failed")
    await prisma.fix.update({ where: { id: fix.id }, data: { status: "ready", error: null } });
  await prisma.incident.update({ where: { id: incidentId }, data: { stage: "fixing" } });
  await logActivity(incidentId, "fix.ready", "Pull request requested", { actor });
  await enqueue("open_pull_request", { fixId: fix.id });
}

/** Merge the PR behind a fix (squash). Used by the dashboard, Telegram buttons and action links. */
export async function mergeFix(fixId: string, actor: string): Promise<void> {
  const fix = await loadFix(fixId);
  const { incident } = fix;
  const { project } = incident;
  if (fix.status === "merged") return;
  if (fix.status !== "pr_open" || !fix.prNumber)
    throw badRequest("This fix doesn't have an open pull request");

  const gh = await githubFor(incident.workspaceId);
  try {
    const pr = await gh.getPullRequest(project.repoOwner, project.repoName, fix.prNumber);
    if (pr.merged) {
      // Merged on GitHub already — just sync state.
    } else if (pr.state === "closed") {
      throw badRequest(`PR #${fix.prNumber} was closed on GitHub`);
    } else {
      if (pr.draft) await gh.markReadyForReview(project.repoOwner, project.repoName, fix.prNumber);
      await gh.mergePullRequest(
        project.repoOwner,
        project.repoName,
        fix.prNumber,
        `fix: ${truncate(fix.analysis?.title ?? incident.title, 60)} (#${fix.prNumber})`,
      );
      if (fix.branch) await gh.deleteBranch(project.repoOwner, project.repoName, fix.branch);
    }
  } catch (err) {
    const status = (err as { status?: number }).status;
    const reason =
      status === 405 || status === 409
        ? "GitHub refused the merge (failing checks, conflicts or branch protection)"
        : (err as Error).message;
    await logActivity(incident.id, "pr.failed", `Merge failed: ${reason}`, { actor });
    logger.warn("merge failed", { fixId, err });
    throw badRequest(`Couldn't merge PR #${fix.prNumber}: ${reason}`);
  }

  await prisma.fix.update({
    where: { id: fix.id },
    data: { status: "merged", mergedAt: new Date() },
  });
  await prisma.incident.update({
    where: { id: incident.id },
    data: { stage: "merged", status: "resolved", resolvedAt: new Date() },
  });
  await logActivity(incident.id, "pr.merged", `Merged PR #${fix.prNumber}`, { actor });
  await enqueue("notify", { incidentId: incident.id, kind: "merged" });
}

export async function mergeFixForIncident(workspaceId: string, incidentId: string, actor: string) {
  const fix = await latestFix(workspaceId, incidentId, ["pr_open"]);
  if (!fix) throw badRequest("There is no open pull request to merge");
  await mergeFix(fix.id, actor);
}

export async function dismissFix(fixId: string, actor: string) {
  const fix = await loadFix(fixId);
  const { incident } = fix;
  if (fix.status === "pr_open" && fix.prNumber) {
    try {
      const gh = await githubFor(incident.workspaceId);
      await gh.closePullRequest(
        incident.project.repoOwner,
        incident.project.repoName,
        fix.prNumber,
      );
      if (fix.branch)
        await gh.deleteBranch(incident.project.repoOwner, incident.project.repoName, fix.branch);
    } catch (err) {
      logger.warn("could not close PR", { fixId, err });
    }
  }
  await prisma.fix.update({
    where: { id: fix.id },
    data: { status: fix.status === "pr_open" ? "closed" : "dismissed" },
  });
  await prisma.incident.update({ where: { id: incident.id }, data: { stage: "diagnosed" } });
  await logActivity(incident.id, "incident.ignored", "Patch dismissed", { actor });
}

export async function dismissFixForIncident(
  workspaceId: string,
  incidentId: string,
  actor: string,
) {
  const fix = await latestFix(workspaceId, incidentId, ["ready", "pr_open", "failed"]);
  if (!fix) throw badRequest("There is no patch to dismiss");
  await dismissFix(fix.id, actor);
}
