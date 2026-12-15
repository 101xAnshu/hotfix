import { logActivity } from "../activity/activity.service";
import { registerJobHandler } from "../jobs/registry";
import { NOTIFY_MAX_ATTEMPTS, notifyIncident } from "./notifications.service";

registerJobHandler("notify", {
  run: ({ incidentId, kind, fixId, reason, headSha }) =>
    notifyIncident(incidentId, kind, fixId, { reason, headSha }),
});

/** One failed destination, retried with the queue's backoff; the others already have it. */
registerJobHandler("notify_channel", {
  run: ({ incidentId, kind, fixId, reason, headSha, channelId }) =>
    notifyIncident(incidentId, kind, fixId, { reason, headSha, only: channelId }),
  async onFinalFailure({ incidentId }, error) {
    await logActivity(
      incidentId,
      "notification.failed",
      `Gave up after ${NOTIFY_MAX_ATTEMPTS} attempts: ${(error as Error)?.message ?? error}`,
    );
  },
});
