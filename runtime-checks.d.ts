export type RuntimeCheckStatus = 'pass' | 'warn' | 'fail';

export interface RuntimeCheck {
  name: string;
  status: RuntimeCheckStatus;
  message: string;
  details?: string;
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
  checks: RuntimeCheck[];
}

export interface RuntimeCheckOptions {
  rootDir?: string;
  strict?: boolean;
  print?: boolean;
  throwOnFailure?: boolean;
  output?: Pick<Console, 'log' | 'error'>;
  api?: {
    logger?: {
      info?: unknown;
      success?: unknown;
    };
    discordError?: {
      init?: unknown;
      logFriendlyError?: unknown;
    };
    terminal?: {
      initTerminal?: unknown;
    };
  };
}

export class RuntimeCheckError extends Error {
  report: RuntimeCheckReport;
  constructor(report: RuntimeCheckReport);
}

export function runRuntimeChecks(options?: RuntimeCheckOptions): RuntimeCheckReport;
export function formatRuntimeReport(report: RuntimeCheckReport): string;
export function printRuntimeReport(report: RuntimeCheckReport, output?: Pick<Console, 'log' | 'error'>): void;

declare const runtimeChecks: {
  RuntimeCheckError: typeof RuntimeCheckError;
  runRuntimeChecks: typeof runRuntimeChecks;
  formatRuntimeReport: typeof formatRuntimeReport;
  printRuntimeReport: typeof printRuntimeReport;
};

export default runtimeChecks;