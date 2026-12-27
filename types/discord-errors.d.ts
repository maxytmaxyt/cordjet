export type DiscordErrorCode = number | string;
export type DiscordErrorLocale = 'en' | 'de';

export interface DiscordApiErrorLike {
  code?: DiscordErrorCode;
  status?: number;
  httpStatus?: number;
  message?: string;
  errors?: Record<string, unknown>;
  rawError?: { code?: DiscordErrorCode; errors?: Record<string, unknown>; [key: string]: unknown };
  [key: string]: unknown;
}

export interface DiscordErrorDiagnostic {
  code: number | string | undefined;
  known: boolean;
  title: string;
  meaning: string;
  category: string;
  severity: 'low' | 'medium' | 'high' | 'critical' | string;
  retryable: boolean;
  httpStatus?: number | null;
  suggestion: string | null;
  fieldErrors?: string[];
  originalMessage?: string | null;
  docsUrl: string;
}

export interface DiscordErrorInitOptions {
  locale?: DiscordErrorLocale;
  throttleMs?: number;
  catchUncaughtExceptions?: boolean;
  silent?: boolean;
  output?: Pick<Console, 'log' | 'warn' | 'error'>;
  onError?: (diagnostic: DiscordErrorDiagnostic, originalError?: unknown) => void;
}

export interface DiscordErrorStats {
  initialized: boolean;
  totalLogged: number;
  byCode: Record<string, number>;
  knownErrorCount: number;
  gatewayCloseCodeCount: number;
}

export const errorMap: Record<number, string>;
export const gatewayCloseCodes: Record<number, { title: string; retryable: boolean; en: string; de: string }>;
export const httpStatusMap: Record<number, { title: string; retryable: boolean; en: string; de: string }>;

export function init(options?: DiscordErrorInitOptions): { dispose: () => void };
export function dispose(): void;
export function attachClient(client: { on: Function; removeListener: Function; rest?: { on: Function; removeListener: Function } }, options?: DiscordErrorInitOptions): () => void;
export function logFriendlyError(code: DiscordErrorCode | DiscordApiErrorLike, originalError?: DiscordApiErrorLike | string, options?: DiscordErrorInitOptions & { color?: boolean }): DiscordErrorDiagnostic;
export function explainError(errorOrCode: DiscordErrorCode | DiscordApiErrorLike, options?: { locale?: DiscordErrorLocale; originalError?: DiscordApiErrorLike | string }): DiscordErrorDiagnostic;
export function explainGatewayClose(code: number | string, options?: { locale?: DiscordErrorLocale }): DiscordErrorDiagnostic;
export function parseFormErrors(errorObj: DiscordApiErrorLike | undefined): string[];
export function isRetryable(errorOrCode: DiscordErrorCode | DiscordApiErrorLike): boolean;
export function registerError(code: number, messageOrInfo: string | { en?: string; de?: string; meaning?: string; hint?: string | { en: string; de: string }; suggestion?: string | { en: string; de: string } }): void;
export function searchErrors(query: string, options?: { limit?: number }): Array<{ code: number; meaning: string; de?: string }>;
export function getStats(): DiscordErrorStats;
export function getRecentErrors(limit?: number): Array<DiscordErrorDiagnostic & { timestamp: string }>;
export function resetStats(): void;

declare const discordError: {
  init: typeof init;
  dispose: typeof dispose;
  attachClient: typeof attachClient;
  errorMap: typeof errorMap;
  gatewayCloseCodes: typeof gatewayCloseCodes;
  httpStatusMap: typeof httpStatusMap;
  logFriendlyError: typeof logFriendlyError;
  explainError: typeof explainError;
  explainGatewayClose: typeof explainGatewayClose;
  parseFormErrors: typeof parseFormErrors;
  isRetryable: typeof isRetryable;
  registerError: typeof registerError;
  searchErrors: typeof searchErrors;
  getStats: typeof getStats;
  getRecentErrors: typeof getRecentErrors;
  resetStats: typeof resetStats;
};

export default discordError;
