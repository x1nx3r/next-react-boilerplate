import { registerBuiltInJobs } from "@/lib/platform/jobs/builtins";
import { clearRegisteredJobs } from "@/lib/platform/jobs/registry";

registerBuiltInJobs();

export {
  getRegisteredJobNames,
  getRegisteredJobs,
  registerJob,
  type JobHandler,
} from "@/lib/platform/jobs/registry";
export {
  runDueJobs,
  type JobRunStatus,
  type JobRunSummary,
  type RunDueJobsSummary,
} from "@/lib/platform/jobs/runner";

/** Restores the registry to the built-in jobs (clears test jobs). */
export function resetJobs(): void {
  clearRegisteredJobs();
  registerBuiltInJobs();
}
