export interface DecodedSnowflake {
  id: string;
  timestamp: number;
  date: Date;
  iso: string;
  workerId: number;
  processId: number;
  increment: number;
  ageMs: number;
}

export type PermissionResolvable = bigint | number | string;
export type ColorResolvable = number | string | [number, number, number];
export type TimestampStyle = 't' | 'T' | 'd' | 'D' | 'f' | 'F' | 'R';

export const DISCORD_EPOCH: bigint;
export const DISCORD_LIMITS: Readonly<Record<string, number>>;
export const COLORS: Readonly<Record<string, number>>;
export const PERMISSIONS: Readonly<Record<string, bigint>>;

export function isValidSnowflake(id: string | bigint): boolean;
export function parseSnowflake(id: string | bigint): DecodedSnowflake;
export function createSnowflake(date?: Date | number, options?: { workerId?: number; processId?: number; increment?: number }): string;
export function compareSnowflakes(a: string | bigint, b: string | bigint): -1 | 0 | 1;
export function resolvePermissionBit(perm: PermissionResolvable): bigint;
export function combinePermissions(...perms: Array<PermissionResolvable | PermissionResolvable[]>): bigint;
export function removePermissions(bitfield: PermissionResolvable, ...perms: Array<PermissionResolvable | PermissionResolvable[]>): bigint;
export function hasPermission(bitfield: PermissionResolvable, permission: PermissionResolvable, options?: { checkAdmin?: boolean }): boolean;
export function missingPermissions(bitfield: PermissionResolvable, requiredPerms: PermissionResolvable | PermissionResolvable[], options?: { checkAdmin?: boolean }): PermissionResolvable[];
export function listPermissions(bitfield: PermissionResolvable): string[];
export function timestamp(date?: Date | number, style?: TimestampStyle): string;
export function userMention(id: string): string;
export function channelMention(id: string): string;
export function roleMention(id: string): string;
export function commandMention(name: string, id: string): string;
export function customEmoji(name: string, id: string, animated?: boolean): string;
export function inlineCode(text: string): string;
export function codeBlock(code: string, language?: string): string;
export function spoiler(text: string): string;
export function quote(text: string): string;
export function blockQuote(text: string): string;
export function maskedLink(label: string, url: string, suppressEmbed?: boolean): string;
export function escapeMarkdown(text: string): string;
export function stripMarkdown(text: string): string;
export function resolveColor(color: ColorResolvable): number;
export function truncate(text: string, maxLength?: number, ellipsis?: string): string;
export function splitMessage(text: string, options?: { maxLength?: number; prepend?: string; append?: string; char?: string }): string[];
export function validateEmbed(embed: Record<string, unknown>): { valid: boolean; errors: string[]; totalChars: number };
export function parseInvite(input: string): string | null;
export function parseMessageUrl(url: string): { guildId: string | null; isDM: boolean; channelId: string; messageId: string } | null;
export function inspectBotToken(token: string): { valid: boolean; botUserId: string | null; botCreatedAt?: string; reason: string | null };
export function redactTokens(text: string, options?: { replacement?: string; extraPatterns?: RegExp[] }): string;
export const cdnUrl: {
  avatar(userId: string, hash?: string | null, options?: { size?: number; format?: string }): string;
  guildIcon(guildId: string, hash?: string | null, options?: { size?: number; format?: string }): string | null;
  banner(id: string, hash?: string | null, options?: { size?: number; format?: string }): string | null;
  emoji(emojiId: string, animated?: boolean, options?: { size?: number; format?: string }): string;
};

declare const discordUtils: Record<string, unknown>;
export default discordUtils;
