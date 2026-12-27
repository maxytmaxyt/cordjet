export type RuntimeCheckStatus = 'pass' | 'warn' | 'fail' | 'skip';

export interface RuntimeCheck {
  name: string;
  status: RuntimeCheckStatus;
  message: string;
  details?: string;
  durationMs?: number;
}

export interface RuntimeCheckSummary {
  total: number;
  pass: number;
  warn: number;
  fail: number;
  skip: number;
}

export interface RuntimeCheckReport {
  ok: boolean;
  strict: boolean;
  startedAt: string;
  durationMs: number;
  package: {
    name: string;
    version: string;
  };
  summary: RuntimeCheckSummary;
  checks: RuntimeCheck[];
}

export interface CustomRuntimeCheck {
  name: string;
  run: (ctx: { rootDir: string; packageMetadata: Record<string, unknown> }) =>
    | boolean
    | { ok?: boolean; status?: RuntimeCheckStatus; message?: string; details?: string }
    | Promise<boolean | { ok?: boolean; status?: RuntimeCheckStatus; message?: string; details?: string }>;
}

export interface RuntimeCheckOptions {
  rootDir?: string;
  strict?: boolean;
  print?: boolean;
  throwOnFailure?: boolean;
  format?: 'text' | 'json' | 'markdown';
  color?: boolean;
  output?: Pick<Console, 'log' | 'error'>;
  requiredEnv?: string[];
  env?: Record<string, string | undefined>;
  writablePaths?: string[];
  minFreeMemoryMB?: number;
  checkPorts?: Array<number | { port: number; host?: string }>;
  checkHosts?: string[];
  customChecks?: CustomRuntimeCheck[];
  api?: {
    logger?: { info?: unknown; success?: unknown };
    discordError?: { init?: unknown; logFriendlyError?: unknown };
    terminal?: { initTerminal?: unknown };
  };
}

export class RuntimeCheckError extends Error {
  report: RuntimeCheckReport;
  constructor(report: RuntimeCheckReport);
}

export function runRuntimeChecks(options?: RuntimeCheckOptions): RuntimeCheckReport;
export function runRuntimeChecksAsync(options?: RuntimeCheckOptions): Promise<RuntimeCheckReport>;
export function formatRuntimeReport(report: RuntimeCheckReport, options?: { format?: 'text' | 'json' | 'markdown'; color?: boolean }): string;
export function printRuntimeReport(report: RuntimeCheckReport, output?: Pick<Console, 'log' | 'error'>, options?: { format?: 'text' | 'json' | 'markdown'; color?: boolean }): void;
export function compareVersions(actual: string, expected: string): -1 | 0 | 1;
export function checkPortAvailable(port: number, host?: string): Promise<{ available: boolean; error?: string }>;

declare const runtimeChecks: {
  RuntimeCheckError: typeof RuntimeCheckError;
  runRuntimeChecks: typeof runRuntimeChecks;
  runRuntimeChecksAsync: typeof runRuntimeChecksAsync;
  formatRuntimeReport: typeof formatRuntimeReport;
  printRuntimeReport: typeof printRuntimeReport;
  compareVersions: typeof compareVersions;
  checkPortAvailable: typeof checkPortAvailable;
};
export default runtimeChecks;
