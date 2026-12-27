import type { ColorResolvable } from './discord-utils';
import type { LogLevel, LogTransport } from './logger';

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbedData {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  timestamp?: string;
  footer?: { text: string; icon_url?: string };
  author?: { name: string; icon_url?: string; url?: string };
  image?: { url: string };
  thumbnail?: { url: string };
  fields?: DiscordEmbedField[];
}

export class EmbedBuilder {
  constructor(initial?: DiscordEmbedData);
  setTitle(title: string): this;
  setDescription(description: string): this;
  setURL(url: string): this;
  setColor(color: ColorResolvable): this;
  setTimestamp(date?: Date | number | string): this;
  setFooter(textOrObj: string | { text: string; iconUrl?: string; icon_url?: string }, iconUrl?: string): this;
  setAuthor(nameOrObj: string | { name: string; iconUrl?: string; icon_url?: string; url?: string }, iconUrl?: string, url?: string): this;
  setImage(url: string): this;
  setThumbnail(url: string): this;
  addField(name: string, value: string, inline?: boolean): this;
  addFields(...fields: Array<DiscordEmbedField | DiscordEmbedField[]>): this;
  validate(): { valid: boolean; errors: string[]; totalChars: number };
  toJSON(): DiscordEmbedData;
}

export interface WebhookClientOptions {
  url: string;
  username?: string;
  avatarUrl?: string;
  redact?: boolean;
  retries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export interface WebhookMessagePayload {
  content?: string;
  username?: string;
  avatarUrl?: string;
  tts?: boolean;
  threadName?: string;
  silent?: boolean;
  flags?: number;
  embeds?: Array<EmbedBuilder | DiscordEmbedData>;
  allowedMentions?: Record<string, unknown>;
}

export interface WebhookClient {
  id: string;
  send(input: string | WebhookMessagePayload, options?: { wait?: boolean; threadId?: string; split?: boolean }): Promise<unknown>;
  sendEmbed(embed: EmbedBuilder | DiscordEmbedData, options?: { wait?: boolean; threadId?: string }): Promise<unknown>;
  editMessage(messageId: string, input: string | WebhookMessagePayload, options?: { threadId?: string }): Promise<unknown>;
  deleteMessage(messageId: string, options?: { threadId?: string }): Promise<boolean>;
}

export function parseWebhookUrl(url: string): { id: string; token: string; url: string };
export function createWebhookClient(urlOrOptions: string | WebhookClientOptions, extraOptions?: Partial<WebhookClientOptions>): WebhookClient;
export function createWebhookTransport(urlOrClient: string | WebhookClient, options?: { minLevel?: LogLevel; batchSize?: number; flushIntervalMs?: number } & Partial<WebhookClientOptions>): LogTransport & { flush: () => Promise<void> };

declare const webhook: {
  EmbedBuilder: typeof EmbedBuilder;
  parseWebhookUrl: typeof parseWebhookUrl;
  createWebhookClient: typeof createWebhookClient;
  createWebhookTransport: typeof createWebhookTransport;
};
export default webhook;
