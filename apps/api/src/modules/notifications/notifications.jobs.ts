import { registerJobHandler } from "../jobs/registry";
import { notifyIncident } from "./notifications.service";

registerJobHandler("notify", {
  run: ({ incidentId, kind }) => notifyIncident(incidentId, kind),
});
