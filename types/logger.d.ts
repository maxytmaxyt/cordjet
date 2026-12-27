export type LogLevel = 'trace' | 'debug' | 'info' | 'success' | 'warn' | 'error' | 'fatal' | 'silent';
export type LogFormat = 'pretty' | 'json' | 'compact';

export interface LogEntry {
  timestamp: string;
  time: string;
  level: Exclude<LogLevel, 'silent'>;
  context: string;
  message: string;
  meta?: unknown;
}

export type LogTransport = (entry: LogEntry, formatted: string) => void;

export interface FileTransportOptions {
  dir?: string;
  filename?: string;
  maxSizeBytes?: number;
  maxFiles?: number;
  format?: 'json' | 'text';
}

export interface LoggerOptions {
  level?: LogLevel;
  format?: LogFormat;
  context?: string;
  meta?: Record<string, unknown>;
  redact?: boolean;
  colors?: boolean;
  transports?: LogTransport[];
  output?: Pick<Console, 'log' | 'warn' | 'error'>;
  historyLimit?: number;
}

export interface SpinnerHandle {
  update(nextText: string): void;
  succeed(finalText?: string): void;
  fail(finalText?: string): void;
  warn(finalText?: string): void;
  stop(): void;
}

export interface ProgressBarHandle {
  update(val: number, note?: string): string;
  tick(delta?: number, note?: string): string;
  complete(note?: string): string;
}

export interface Logger {
  readonly LOG_LEVELS: Record<LogLevel, number>;
  getTimestamp(date?: Date): string;
  trace(message: unknown, context?: string | Record<string, unknown>, meta?: unknown): LogEntry;
  debug(message: unknown, context?: string | Record<string, unknown>, meta?: unknown): LogEntry;
  info(message: unknown, context?: string | Record<string, unknown>, meta?: unknown): LogEntry;
  success(message: unknown, context?: string | Record<string, unknown>, meta?: unknown): LogEntry;
  warn(message: unknown, context?: string | Record<string, unknown>, meta?: unknown): LogEntry;
  error(message: unknown, context?: string | Record<string, unknown>, meta?: unknown): LogEntry;
  fatal(message: unknown, context?: string | Record<string, unknown>, meta?: unknown): LogEntry;
  divider(width?: number, char?: string): void;
  box(title: string, lines: string | string[], options?: Record<string, unknown>): string;
  table(rows: unknown[], options?: Record<string, unknown>): string;
  banner(title: string, subtitle?: string): string;
  time(label: string): void;
  timeEnd(label: string, context?: string): number | null;
  measure<T>(label: string, fn: () => T | Promise<T>, context?: string): Promise<T>;
  spinner(text: string, options?: { frames?: string[]; intervalMs?: number; context?: string; stream?: NodeJS.WriteStream }): SpinnerHandle;
  progressBar(total: number, options?: { width?: number; label?: string; stream?: NodeJS.WriteStream }): ProgressBarHandle;
  setLevel(level: LogLevel): void;
  getLevel(): LogLevel;
  setFormat(format: LogFormat): void;
  addTransport(transport: LogTransport): () => void;
  child(context?: string, meta?: Record<string, unknown>): Logger;
  getHistory(limit?: number): LogEntry[];
  clearHistory(): void;
  createLogger(options?: LoggerOptions): Logger;
  createFileTransport(options?: FileTransportOptions): LogTransport;
}

declare const logger: Logger;
export const LOG_LEVELS: Logger['LOG_LEVELS'];
export const getTimestamp: Logger['getTimestamp'];
export const trace: Logger['trace'];
export const debug: Logger['debug'];
export const info: Logger['info'];
export const success: Logger['success'];
export const warn: Logger['warn'];
export const error: Logger['error'];
export const fatal: Logger['fatal'];
export const divider: Logger['divider'];
export const box: Logger['box'];
export const table: Logger['table'];
export const banner: Logger['banner'];
export const time: Logger['time'];
export const timeEnd: Logger['timeEnd'];
export const measure: Logger['measure'];
export const spinner: Logger['spinner'];
export const progressBar: Logger['progressBar'];
export const setLevel: Logger['setLevel'];
export const getLevel: Logger['getLevel'];
export const setFormat: Logger['setFormat'];
export const addTransport: Logger['addTransport'];
export const child: Logger['child'];
export const getHistory: Logger['getHistory'];
export const clearHistory: Logger['clearHistory'];
export const createLogger: Logger['createLogger'];
export const createFileTransport: Logger['createFileTransport'];
export default logger;
