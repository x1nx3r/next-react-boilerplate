export type JobHandler = (now: Date) => Promise<unknown> | unknown;

const jobs = new Map<string, JobHandler>();

export function registerJob(name: string, handler: JobHandler): void {
  if (typeof name !== "string" || name.trim().length === 0) {
    throw new Error("Job name must be a non-empty string.");
  }
  if (typeof handler !== "function") {
    throw new Error("Job handler must be a function.");
  }
  jobs.set(name, handler);
}

export function getRegisteredJobNames(): string[] {
  return [...jobs.keys()];
}

export function getRegisteredJobs(): Array<{
  name: string;
  handler: JobHandler;
}> {
  return [...jobs.entries()].map(([name, handler]) => ({ name, handler }));
}

export function clearRegisteredJobs(): void {
  jobs.clear();
}
