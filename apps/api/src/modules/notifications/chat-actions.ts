import { prisma } from "@hotfix/db";
import { assertSubscribed } from "../billing/billing.service";
import { dismissFix, mergeFix, requestOpenPullRequest } from "../fixes/fixes.service";
import { setIncidentStatus } from "../incidents/incidents.service";

/** Button ops shared by chat apps: m = merge, d = dismiss, p = open PR, r = resolve. */
export type ChatOp = "m" | "d" | "p" | "r";

export function parseChatAction(data: string): { op: ChatOp; id: string } | null {
  const [op, id] = data.split(":");
  if (!id || !op || !["m", "d", "p", "r"].includes(op)) return null;
  return { op: op as ChatOp, id };
}

/**
 * Run a button press from Telegram / Slack, scoped to the channel's workspace.
 * Returns the short confirmation shown to the person who pressed it.
 */
export async function runChatAction(
  workspaceId: string,
  op: ChatOp,
  id: string,
  actor: string,
): Promise<string> {
  await assertSubscribed(workspaceId);
  if (op === "m" || op === "d") {
    const fix = await prisma.fix.findFirst({ where: { id, incident: { workspaceId } } });
    if (!fix) throw new Error("Fix not found");
    if (op === "m") {
      await mergeFix(fix.id, actor);
      return "✅ Merged";
    }
    await dismissFix(fix.id, actor);
    return "🙈 Dismissed";
  }
  if (op === "p") {
    await requestOpenPullRequest(workspaceId, id, actor);
    return "🚀 Opening a pull request…";
  }
  await setIncidentStatus(workspaceId, id, "resolved", actor);
  return "✔︎ Resolved";
}
