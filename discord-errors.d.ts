export type DiscordErrorCode = number | string;

export interface DiscordApiErrorLike {
  code?: DiscordErrorCode;
  message?: string;
  [key: string]: unknown;
}

export const errorMap: Record<number, string>;

export function init(): void;
export function logFriendlyError(code: DiscordErrorCode, originalError?: DiscordApiErrorLike | string): void;

declare const discordError: {
  init: typeof init;
  errorMap: typeof errorMap;
  logFriendlyError: typeof logFriendlyError;
};

export default discordError;