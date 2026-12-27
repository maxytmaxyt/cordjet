import type { IncomingMessage, ServerResponse } from 'http';
import type { PermissionResolvable } from './discord-utils';

export interface DiscordUserProfile {
  id: string;
  username: string;
  globalName: string;
  discriminator?: string;
  avatar: string | null;
  avatarUrl: string;
  banner: string | null;
}

export interface ManageableGuild {
  id: string;
  name: string;
  icon: string | null;
  iconUrl: string | null;
  owner: boolean;
  permissions: string;
  botInGuild: boolean;
  memberCount: number | null;
  inviteUrl: string;
}

export interface DiscordAuthSession {
  user: DiscordUserProfile;
  accessToken: string;
  refreshToken: string | null;
  scope?: string;
  tokenExpiresAt: number;
  sessionExpiresAt: number;
  createdAt: number;
}

export interface DiscordAuthOptions {
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  sessionSecret?: string;
  scopes?: string[];
  pkce?: boolean;
  cookieName?: string;
  stateCookieName?: string;
  sessionTtlMs?: number;
  secureCookie?: boolean;
  sameSite?: 'Lax' | 'Strict' | 'None';
  guildCacheTtlMs?: number;
  managePermissions?: PermissionResolvable[];
  botInvitePermissions?: bigint | PermissionResolvable[];
  basePath?: string;
  afterLoginRedirect?: string;
  afterLogoutRedirect?: string;
  apiBaseUrl?: string;
  fetch?: typeof fetch;
}

export interface DiscordAuthController {
  config: Record<string, unknown>;
  generatePkcePair(): { verifier: string; challenge: string; method: 'S256' };
  getAuthorizeUrl(params?: { state?: string; redirectUri?: string; scopes?: string[]; codeChallenge?: string; prompt?: 'consent' | 'none' }): string;
  getBotInviteUrl(params?: { guildId?: string; permissions?: bigint | PermissionResolvable[]; scopes?: string[]; disableGuildSelect?: boolean }): string;
  exchangeCode(code: string, opts?: { redirectUri?: string; codeVerifier?: string }): Promise<Record<string, any>>;
  refreshAccessToken(refreshToken: string): Promise<Record<string, any>>;
  revokeToken(token: string): Promise<void>;
  fetchUser(accessToken: string): Promise<DiscordUserProfile>;
  fetchUserGuilds(accessToken: string, userId?: string, opts?: { forceRefresh?: boolean }): Promise<any[]>;
  filterManageableGuilds(userGuilds: any[], botClient?: any, opts?: { permissions?: PermissionResolvable[] }): ManageableGuild[];
  encodeSession(sessionObj: DiscordAuthSession): string;
  decodeSession(cookieValue: string): DiscordAuthSession | null;
  setSessionCookie(res: ServerResponse, sessionObj: DiscordAuthSession): void;
  clearSessionCookie(res: ServerResponse): void;
  getSession(req: IncomingMessage, res?: ServerResponse | null): Promise<DiscordAuthSession | null>;
  canManageGuild(session: DiscordAuthSession | null, guildId: string, opts?: { forceRefresh?: boolean; permissions?: PermissionResolvable[] }): Promise<boolean>;
  clearGuildCache(userId?: string): void;
  handleAuthRequest(req: IncomingMessage, res: ServerResponse, urlObj: URL): Promise<boolean>;
}

export function parseCookies(cookieHeader?: string): Record<string, string>;
export function serializeCookie(name: string, value: string, options?: { path?: string; maxAge?: number; httpOnly?: boolean; sameSite?: string | false; secure?: boolean; domain?: string }): string;
export function generatePkcePair(): { verifier: string; challenge: string; method: 'S256' };
export function sanitizeReturnPath(returnTo?: string): string;
export function createDiscordAuth(options?: DiscordAuthOptions): DiscordAuthController;

declare const discordAuth: {
  parseCookies: typeof parseCookies;
  serializeCookie: typeof serializeCookie;
  generatePkcePair: typeof generatePkcePair;
  sanitizeReturnPath: typeof sanitizeReturnPath;
  createDiscordAuth: typeof createDiscordAuth;
};
export default discordAuth;
