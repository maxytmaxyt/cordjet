export const UNIT_MS: Record<string, number>;

export function parseDuration(input: string | number): number;
export function formatDuration(ms: number, options?: { style?: 'short' | 'long' | 'compact'; locale?: 'en' | 'de'; maxUnits?: number; includeMs?: boolean }): string;
export function formatRelativeTime(target: Date | number | string, options?: { locale?: 'en' | 'de'; now?: Date | number }): string;
export function formatBytes(bytes: number, options?: { decimals?: number; binary?: boolean }): string;

export class Stopwatch {
  constructor(autoStart?: boolean);
  start(): this;
  stop(): number;
  reset(restart?: boolean): this;
  elapsedNs(): bigint;
  elapsedMs(): number;
  lap(label?: string): { label: string; deltaMs: number; totalMs: number };
  getLaps(): Array<{ label: string; deltaMs: number; totalMs: number }>;
  format(options?: { style?: 'short' | 'long' | 'compact'; locale?: 'en' | 'de' }): string;
}

export function createStopwatch(autoStart?: boolean): Stopwatch;

declare const time: {
  UNIT_MS: typeof UNIT_MS;
  parseDuration: typeof parseDuration;
  formatDuration: typeof formatDuration;
  formatRelativeTime: typeof formatRelativeTime;
  formatBytes: typeof formatBytes;
  Stopwatch: typeof Stopwatch;
  createStopwatch: typeof createStopwatch;
};
export default time;
