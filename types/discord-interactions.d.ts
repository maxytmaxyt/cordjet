import type { ColorResolvable } from './discord-utils';
import type { ModalFieldSpec, SelectOptionSpec } from './discord-components';

export interface StatusReplyOptions {
  title?: string;
  color?: ColorResolvable;
  footer?: string;
  timestamp?: boolean;
  ephemeral?: boolean;
  locale?: 'en' | 'de';
}

export interface ConfirmOptions {
  title?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmEmoji?: string;
  cancelEmoji?: string;
  danger?: boolean;
  color?: ColorResolvable;
  ephemeral?: boolean;
  timeoutMs?: number;
  userId?: string;
  locale?: 'en' | 'de';
  disableOnTimeout?: boolean;
  payload?: Record<string, unknown>;
}

export interface PaginateOptions {
  totalPages?: number;
  startPage?: number;
  timeoutMs?: number;
  userId?: string;
  showFirstLast?: boolean;
  showClose?: boolean;
  ephemeral?: boolean;
  locale?: 'en' | 'de';
}

export interface PaginateItemsOptions<T> extends PaginateOptions {
  perPage?: number;
  title?: string;
  color?: ColorResolvable;
  emptyText?: string;
  renderItem?: (item: T, globalIndex: number) => string;
}

export function smartReply(interaction: any, input: string | Record<string, unknown>, options?: Record<string, unknown>): Promise<any>;
export function createStatusEmbed(kind: 'success' | 'error' | 'warn' | 'info', message: string, options?: StatusReplyOptions): Record<string, unknown>;
export function replySuccess(interaction: any, message: string, options?: StatusReplyOptions): Promise<any>;
export function replyError(interaction: any, message: string, options?: StatusReplyOptions): Promise<any>;
export function replyWarn(interaction: any, message: string, options?: StatusReplyOptions): Promise<any>;
export function replyInfo(interaction: any, message: string, options?: StatusReplyOptions): Promise<any>;
export function confirm(interaction: any, messageOrOptions: string | ConfirmOptions, extraOptions?: ConfirmOptions): Promise<boolean>;
export function paginate(interaction: any, pagesOrRenderer: unknown[] | ((pageIndex: number, totalPages: number) => unknown | Promise<unknown>), options?: PaginateOptions): Promise<{ message: any; collector: any; getPage?: () => number; pageIndex?: number }>;
export function paginateItems<T>(interaction: any, items: Iterable<T>, options?: PaginateItemsOptions<T>): Promise<{ message: any; collector: any; getPage?: () => number }>;
export function promptModal(interaction: any, spec: { id?: string; title: string; fields: ModalFieldSpec[]; useLabels?: boolean; timeoutMs?: number; userId?: string }): Promise<{ submitted: boolean; timedOut: boolean; values: Record<string, string>; submission: any | null }>;
export function selectPrompt(interaction: any, spec: { id?: string; content?: string; embeds?: Record<string, unknown>[]; placeholder?: string; options: Array<string | SelectOptionSpec>; minValues?: number; maxValues?: number; ephemeral?: boolean; timeoutMs?: number; userId?: string; disableAfterSelect?: boolean }): Promise<{ selected: boolean; timedOut: boolean; values: string[]; interaction: any | null }>;

declare const discordInteractions: Record<string, unknown>;
export default discordInteractions;
