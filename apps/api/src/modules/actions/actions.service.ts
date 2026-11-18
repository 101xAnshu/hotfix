import { prisma } from "@hotfix/db";
import type { ActionLinkDTO } from "@hotfix/shared";
import { appUrl } from "../../config/env";
import { signToken, verifyToken } from "../../lib/crypto";
import { badRequest, HttpError, notFound } from "../../lib/errors";
import { dismissFix, mergeFix, requestOpenPullRequest } from "../fixes/fixes.service";
import {
  incidentSummaryInclude,
  toFixDTO,
  toIncidentSummaryDTO,
} from "../incidents/incidents.mapper";
import { setIncidentStatus } from "../incidents/incidents.service";

export type ActionKind = ActionLinkDTO["action"];
interface ActionPayload {
  a: ActionKind;
  i: string;
  f?: string;
  w: string;
}

const TTL_SECONDS = 7 * 24 * 60 * 60;

/** Signed one-click link (for Slack/Discord/email) that opens a confirm page in the dashboard. */
export function actionUrl(
  action: ActionKind,
  workspaceId: string,
  incidentId: string,
  fixId?: string,
): string {
  const token = signToken<ActionPayload>(
    { a: action, i: incidentId, f: fixId, w: workspaceId },
    TTL_SECONDS,
  );
  return `${appUrl}/a/${token}`;
}

function decode(token: string): ActionPayload & { exp: number } {
  const payload = verifyToken<ActionPayload>(token);
  if (!payload) throw new HttpError(410, "link_expired", "This link is invalid or has expired");
  return payload;
}

export async function describeAction(token: string): Promise<ActionLinkDTO> {
  const p = decode(token);
  const incident = await prisma.incident.findFirst({
    where: { id: p.i, workspaceId: p.w },
    include: incidentSummaryInclude,
  });
  if (!incident) throw notFound("Incident");
  const fix = p.f ? await prisma.fix.findUnique({ where: { id: p.f } }) : null;
  return {
    action: p.a,
    incident: toIncidentSummaryDTO(incident),
    fix: fix ? toFixDTO(fix) : null,
    expiresAt: new Date(p.exp * 1000).toISOString(),
  };
}

export async function executeAction(token: string, actor = "Action link"): Promise<ActionLinkDTO> {
  const p = decode(token);
  switch (p.a) {
    case "merge":
      if (!p.f) throw badRequest("Missing fix");
      await mergeFix(p.f, actor);
      break;
    case "dismiss":
      if (!p.f) throw badRequest("Missing fix");
      await dismissFix(p.f, actor);
      break;
    case "open_pr":
      await requestOpenPullRequest(p.w, p.i, actor);
      break;
    case "resolve":
      await setIncidentStatus(p.w, p.i, "resolved", actor);
      break;
  }
  return describeAction(token);
}
