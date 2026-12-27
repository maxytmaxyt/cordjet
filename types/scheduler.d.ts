export interface ParsedCron {
  expression: string;
  expanded: string;
  minutes: Set<number>;
  hours: Set<number>;
  daysOfMonth: Set<number>;
  months: Set<number>;
  daysOfWeek: Set<number>;
  domWildcard: boolean;
  dowWildcard: boolean;
}

export interface ScheduledJobInfo {
  name: string;
  type: 'interval' | 'once' | 'cron';
  schedule: string;
  paused: boolean;
  running: boolean;
  runCount: number;
  errorCount: number;
  skippedRuns: number;
  lastRunAt: Date | null;
  lastDurationMs: number | null;
  nextRunAt: Date | null;
}

export interface JobOptions {
  preventOverlap?: boolean;
  runImmediately?: boolean;
  unref?: boolean;
  onError?: (err: Error, jobName: string) => void;
}

export const CRON_PRESETS: Record<string, string>;
export function parseCron(expression: string): ParsedCron;
export function matchesCron(parsed: ParsedCron, date: Date): boolean;
export function getNextRun(expression: string | ParsedCron, fromDate?: Date | number): Date;
export function getNextRuns(expression: string, count?: number, fromDate?: Date | number): Date[];

export class Scheduler {
  constructor(options?: { onError?: (err: Error, jobName: string) => void });
  every(name: string, interval: number | string, handler: (ctx: { name: string; runCount: number }) => void | Promise<void>, options?: JobOptions): ScheduledJobInfo;
  in(name: string, delay: number | string, handler: (ctx: { name: string; runCount: number }) => void | Promise<void>, options?: JobOptions): ScheduledJobInfo;
  cron(name: string, expression: string, handler: (ctx: { name: string; runCount: number }) => void | Promise<void>, options?: JobOptions): ScheduledJobInfo;
  runNow(name: string): Promise<void>;
  pause(name: string): void;
  resume(name: string): void;
  remove(name: string): boolean;
  list(): ScheduledJobInfo[];
  stopAll(): void;
}

export function createScheduler(options?: { onError?: (err: Error, jobName: string) => void }): Scheduler;

declare const scheduler: {
  CRON_PRESETS: typeof CRON_PRESETS;
  parseCron: typeof parseCron;
  matchesCron: typeof matchesCron;
  getNextRun: typeof getNextRun;
  getNextRuns: typeof getNextRuns;
  Scheduler: typeof Scheduler;
  createScheduler: typeof createScheduler;
};
export default scheduler;
