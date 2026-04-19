export interface Logger {
  getTimestamp(): string;
  info(message: string, context?: string): void;
  success(message: string, context?: string): void;
  warn(message: string, context?: string): void;
  error(message: string, context?: string): void;
  divider(): void;
}

declare const logger: Logger;

export const getTimestamp: Logger['getTimestamp'];
export const info: Logger['info'];
export const success: Logger['success'];
export const warn: Logger['warn'];
export const error: Logger['error'];
export const divider: Logger['divider'];

export default logger;