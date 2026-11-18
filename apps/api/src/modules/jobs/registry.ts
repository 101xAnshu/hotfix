import type { JobType } from "@hotfix/shared";
import type { JobPayloads } from "./queue";

export interface JobHandler<T extends JobType> {
  run(payload: JobPayloads[T]): Promise<void>;
  /** Called once when the job has exhausted its retries. */
  onFinalFailure?(payload: JobPayloads[T], error: unknown): Promise<void>;
}

const handlers = new Map<JobType, JobHandler<JobType>>();

export function registerJobHandler<T extends JobType>(type: T, handler: JobHandler<T>) {
  handlers.set(type, handler as unknown as JobHandler<JobType>);
}

export function getJobHandler(type: string): JobHandler<JobType> | undefined {
  return handlers.get(type as JobType);
}
