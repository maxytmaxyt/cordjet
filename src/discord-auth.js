'use strict';

const crypto = require('crypto');
const { createHttpClient } = require('./http.js');
const { encrypt, decrypt, randomToken } = require('./crypto-utils.js');
const { createCache } = require('./cache.js');
const { hasPermission, combinePermissions, cdnUrl } = require('./discord-utils.js');

/**
 * Zero-Dependency Discord OAuth2 + PKCE (S256) + Encrypted Stateless HttpOnly Sessions
 * + Rate-Limit-Safe Cached Guilds + Guild Admin Authorization Guards.
 */

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DISCORD_OAUTH_AUTHORIZE = 'https://discord.com/oauth2/authorize';

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || '/'}`);
  if (options.maxAge !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  if (options.httpOnly !== false) parts.push('HttpOnly');
  if (options.sameSite !== false) parts.push(`SameSite=${options.sameSite || 'Lax'}`);
  if (options.secure) parts.push('Secure');
  if (options.domain) parts.push(`Domain=${options.domain}`);
  return parts.join('; ');
}

function appendSetCookie(res, cookieStr) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [existing, cookieStr]);
  }
}

/**
 * Generates an OAuth2 PKCE S256 verifier + challenge pair.
 */
function generatePkcePair() {
  const verifier = randomToken(32, 'base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge, method: 'S256' };
}

function sanitizeReturnPath(returnTo) {
  const str = String(returnTo || '/').trim();
  // Prevent open redirects (must start with single / and never // or protocol)
  if (!str.startsWith('/') || str.startsWith('//') || str.includes('\\')) {
    return '/';
  }
  return str;
}

/**
 * Creates a complete Discord OAuth2 + encrypted cookie session manager.
 */
function createDiscordAuth(options = {}) {
  const clientId = String(options.clientId || process.env.DISCORD_CLIENT_ID || '').trim();
  const clientSecret = String(options.clientSecret || process.env.DISCORD_CLIENT_SECRET || '').trim();
  const redirectUri = String(options.redirectUri || process.env.DISCORD_REDIRECT_URI || '').trim();
  const sessionSecret = String(options.sessionSecret || process.env.SESSION_SECRET || '').trim()
    || (clientSecret ? crypto.createHash('sha256').update(`session:${clientSecret}`).digest('hex') : randomToken(32, 'hex'));

  if (!clientId) {
    throw new Error('createDiscordAuth() requires "clientId" (or DISCORD_CLIENT_ID).');
  }

  const config = {
    clientId,
    clientSecret,
    redirectUri,
    sessionSecret,
    scopes: Array.isArray(options.scopes) ? options.scopes : ['identify', 'guilds'],
    pkce: options.pkce !== false,
    cookieName: options.cookieName || 'discord_dash_session',
    stateCookieName: options.stateCookieName || 'discord_oauth_state',
    sessionTtlMs: options.sessionTtlMs ?? 7 * 24 * 60 * 60 * 1000,
    secureCookie: typeof options.secureCookie === 'boolean'
      ? options.secureCookie
      : redirectUri.startsWith('https://'),
    sameSite: options.sameSite || 'Lax',
    guildCacheTtlMs: options.guildCacheTtlMs ?? 60_000,
    managePermissions: options.managePermissions || ['MANAGE_GUILD'],
    botInvitePermissions: options.botInvitePermissions ?? combinePermissions(
      'VIEW_CHANNEL',
      'SEND_MESSAGES',
      'EMBED_LINKS',
      'READ_MESSAGE_HISTORY',
      'MANAGE_ROLES'
    ),
    basePath: (options.basePath || '/auth').replace(/\/+$/, ''),
    afterLoginRedirect: options.afterLoginRedirect || '/',
    afterLogoutRedirect: options.afterLogoutRedirect || '/'
  };

  const http = createHttpClient({
    baseUrl: options.apiBaseUrl || DISCORD_API_BASE,
    retries: 2,
    fetch: options.fetch
  });

  const guildCache = createCache({
    maxSize: 2000,
    defaultTtlMs: config.guildCacheTtlMs
  });

  function resolveRedirectUri(req) {
    if (config.redirectUri) return config.redirectUri;
    if (!req) return `http://localhost:3000${config.basePath}/callback`;
    const proto = req.headers['x-forwarded-proto'] || (req.socket?.encrypted ? 'https' : 'http');
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
    return `${proto}://${host}${config.basePath}/callback`;
  }

  function getAuthorizeUrl(params = {}) {
    const url = new URL(DISCORD_OAUTH_AUTHORIZE);
    url.searchParams.set('client_id', config.clientId);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('redirect_uri', params.redirectUri || config.redirectUri);
    url.searchParams.set('scope', (params.scopes || config.scopes).join(' '));
    if (params.state) url.searchParams.set('state', params.state);
    if (params.prompt) url.searchParams.set('prompt', params.prompt);
    if (params.codeChallenge) {
      url.searchParams.set('code_challenge', params.codeChallenge);
      url.searchParams.set('code_challenge_method', 'S256');
    }
    return url.toString();
  }

  function getBotInviteUrl(params = {}) {
    const url = new URL(DISCORD_OAUTH_AUTHORIZE);
    url.searchParams.set('client_id', config.clientId);
    url.searchParams.set('scope', (params.scopes || ['bot', 'applications.commands']).join(' '));
    const perms = params.permissions !== undefined
      ? (typeof params.permissions === 'bigint' ? params.permissions.toString() : combinePermissions(params.permissions).toString())
      : config.botInvitePermissions.toString();
    url.searchParams.set('permissions', perms);
    if (params.guildId) {
      url.searchParams.set('guild_id', String(params.guildId));
      if (params.disableGuildSelect !== false) {
        url.searchParams.set('disable_guild_select', 'true');
      }
    }
    return url.toString();
  }

  async function exchangeCode(code, opts = {}) {
    const body = new URLSearchParams({
      client_id: config.clientId,
      grant_type: 'authorization_code',
      code: String(code),
      redirect_uri: opts.redirectUri || config.redirectUri
    });
    if (config.clientSecret) body.set('client_secret', config.clientSecret);
    if (opts.codeVerifier) body.set('code_verifier', opts.codeVerifier);

    const res = await http.post('/oauth2/token', body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    return res.data;
  }

  async function refreshAccessToken(refreshToken) {
    const body = new URLSearchParams({
      client_id: config.clientId,
      grant_type: 'refresh_token',
      refresh_token: String(refreshToken)
    });
    if (config.clientSecret) body.set('client_secret', config.clientSecret);

    const res = await http.post('/oauth2/token', body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    return res.data;
  }

  async function revokeToken(token) {
    if (!token) return;
    const body = new URLSearchParams({
      client_id: config.clientId,
      token: String(token)
    });
    if (config.clientSecret) body.set('client_secret', config.clientSecret);

    try {
      await http.post('/oauth2/token/revoke', body.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      });
    } catch {
      // Best-effort revoke
    }
  }

  async function fetchUser(accessToken) {
    const res = await http.get('/users/@me', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const u = res.data;
    return {
      id: u.id,
      username: u.username,
      globalName: u.global_name || u.username,
      discriminator: u.discriminator,
      avatar: u.avatar,
      avatarUrl: cdnUrl.avatar(u.id, u.avatar),
      banner: u.banner || null
    };
  }

  async function fetchUserGuilds(accessToken, userId, opts = {}) {
    const cacheKey = `guilds:${userId || accessToken.slice(0, 12)}`;
    if (opts.forceRefresh) {
      guildCache.delete(cacheKey);
    }
    return guildCache.getOrSet(cacheKey, async () => {
      const res = await http.get('/users/@me/guilds', {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      return Array.isArray(res.data) ? res.data : [];
    }, { ttlMs: config.guildCacheTtlMs });
  }

  function filterManageableGuilds(userGuilds, botClient = null, opts = {}) {
    const required = opts.permissions || config.managePermissions;
    const list = Array.isArray(userGuilds) ? userGuilds : [];

    return list
      .filter((g) => {
        if (g.owner) return true;
        const bits = BigInt(g.permissions || '0');
        return required.every((perm) => hasPermission(bits, perm, { checkAdmin: true }));
      })
      .map((g) => {
        const botGuild = botClient && botClient.guilds && botClient.guilds.cache
          ? botClient.guilds.cache.get(g.id)
          : null;
        return {
          id: g.id,
          name: g.name,
          icon: g.icon || null,
          iconUrl: cdnUrl.guildIcon(g.id, g.icon),
          owner: Boolean(g.owner),
          permissions: String(g.permissions || '0'),
          botInGuild: Boolean(botGuild),
          memberCount: botGuild ? (botGuild.memberCount ?? null) : null,
          inviteUrl: getBotInviteUrl({ guildId: g.id })
        };
      })
      .sort((a, b) => {
        if (a.botInGuild !== b.botInGuild) return a.botInGuild ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }

  // --- Encrypted Stateless Session Cookie Codec ---

  function encodeSession(sessionObj) {
    return encrypt(JSON.stringify(sessionObj), config.sessionSecret);
  }

  function decodeSession(cookieValue) {
    if (!cookieValue) return null;
    try {
      const parsed = JSON.parse(decrypt(cookieValue, config.sessionSecret));
      if (!parsed || typeof parsed !== 'object' || !parsed.user) return null;
      if (parsed.sessionExpiresAt && Date.now() >= parsed.sessionExpiresAt) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function setSessionCookie(res, sessionObj) {
    const token = encodeSession(sessionObj);
    appendSetCookie(res, serializeCookie(config.cookieName, token, {
      maxAge: Math.floor(config.sessionTtlMs / 1000),
      httpOnly: true,
      sameSite: config.sameSite,
      secure: config.secureCookie
    }));
  }

  function clearSessionCookie(res) {
    appendSetCookie(res, serializeCookie(config.cookieName, '', {
      maxAge: 0,
      httpOnly: true,
      sameSite: config.sameSite,
      secure: config.secureCookie
    }));
  }

  async function getSession(req, res = null) {
    const cookies = parseCookies(req.headers && req.headers.cookie);
    const session = decodeSession(cookies[config.cookieName]);
    if (!session) return null;

    // Transparently refresh Discord access token if expiring within 5 minutes
    if (session.refreshToken && session.tokenExpiresAt && Date.now() + 300_000 >= session.tokenExpiresAt) {
      try {
        const refreshed = await refreshAccessToken(session.refreshToken);
        session.accessToken = refreshed.access_token;
        session.refreshToken = refreshed.refresh_token || session.refreshToken;
        session.tokenExpiresAt = Date.now() + (Number(refreshed.expires_in) || 604800) * 1000;
        if (res) setSessionCookie(res, session);
      } catch {
        // Keep existing session until truly expired
        if (Date.now() >= session.tokenExpiresAt) return null;
      }
    }

    return session;
  }

  async function canManageGuild(session, guildId, opts = {}) {
    if (!session || !session.accessToken || !guildId) return false;
    const guilds = await fetchUserGuilds(session.accessToken, session.user?.id, opts);
    const manageable = filterManageableGuilds(guilds, null, opts);
    return manageable.some((g) => g.id === String(guildId));
  }

  function clearGuildCache(userId) {
    if (userId) guildCache.delete(`guilds:${userId}`);
    else guildCache.clear();
  }

  /**
   * Built-in HTTP handler for `/auth/login`, `/auth/callback`, `/auth/me`, and `/auth/logout`.
   * Returns `true` if the route was handled, `false` otherwise.
   */
  async function handleAuthRequest(req, res, urlObj) {
    const pathname = urlObj.pathname;
    const base = config.basePath;

    if (pathname === `${base}/login` && req.method === 'GET') {
      const state = randomToken(20, 'base64url');
      const pkce = config.pkce ? generatePkcePair() : null;
      const returnTo = sanitizeReturnPath(urlObj.searchParams.get('returnTo') || config.afterLoginRedirect);
      const redirect = resolveRedirectUri(req);

      const statePayload = encrypt(JSON.stringify({
        state,
        verifier: pkce ? pkce.verifier : null,
        returnTo,
        redirectUri: redirect,
        exp: Date.now() + 10 * 60 * 1000
      }), config.sessionSecret);

      appendSetCookie(res, serializeCookie(config.stateCookieName, statePayload, {
        maxAge: 600,
        httpOnly: true,
        sameSite: 'Lax',
        secure: config.secureCookie
      }));

      const authUrl = getAuthorizeUrl({
        state,
        redirectUri: redirect,
        codeChallenge: pkce ? pkce.challenge : undefined,
        prompt: urlObj.searchParams.get('prompt') || undefined
      });

      res.writeHead(302, { Location: authUrl });
      res.end();
      return true;
    }

    if (pathname === `${base}/callback` && req.method === 'GET') {
      const error = urlObj.searchParams.get('error');
      if (error) {
        res.writeHead(302, { Location: `${config.afterLoginRedirect}?auth_error=${encodeURIComponent(error)}` });
        res.end();
        return true;
      }

      const code = urlObj.searchParams.get('code');
      const state = urlObj.searchParams.get('state');
      const cookies = parseCookies(req.headers && req.headers.cookie);

      // Clear state cookie immediately
      appendSetCookie(res, serializeCookie(config.stateCookieName, '', {
        maxAge: 0,
        httpOnly: true,
        sameSite: 'Lax',
        secure: config.secureCookie
      }));

      let savedState = null;
      try {
        if (cookies[config.stateCookieName]) {
          savedState = JSON.parse(decrypt(cookies[config.stateCookieName], config.sessionSecret));
        }
      } catch {
        savedState = null;
      }

      if (!code || !state || !savedState || savedState.state !== state || Date.now() > savedState.exp) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid or expired OAuth2 state. Please retry login.' }));
        return true;
      }

      try {
        const tokenData = await exchangeCode(code, {
          redirectUri: savedState.redirectUri,
          codeVerifier: savedState.verifier
        });
        const user = await fetchUser(tokenData.access_token);
        const now = Date.now();

        const session = {
          user,
          accessToken: tokenData.access_token,
          refreshToken: tokenData.refresh_token || null,
          scope: tokenData.scope,
          tokenExpiresAt: now + (Number(tokenData.expires_in) || 604800) * 1000,
          sessionExpiresAt: now + config.sessionTtlMs,
          createdAt: now
        };

        setSessionCookie(res, session);
        res.writeHead(302, { Location: sanitizeReturnPath(savedState.returnTo) });
        res.end();
        return true;
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Discord OAuth2 exchange failed.', details: err.message }));
        return true;
      }
    }

    if (pathname === `${base}/me` && req.method === 'GET') {
      const session = await getSession(req, res);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      if (!session) {
        res.end(JSON.stringify({ authenticated: false, user: null, loginUrl: `${base}/login` }));
      } else {
        res.end(JSON.stringify({ authenticated: true, user: session.user, logoutUrl: `${base}/logout` }));
      }
      return true;
    }

    if (pathname === `${base}/logout` && (req.method === 'POST' || req.method === 'GET')) {
      const session = await getSession(req);
      if (session) {
        clearGuildCache(session.user?.id);
        await revokeToken(session.accessToken);
      }
      clearSessionCookie(res);
      if (req.method === 'GET') {
        res.writeHead(302, { Location: config.afterLogoutRedirect });
        res.end();
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      }
      return true;
    }

    return false;
  }

  return {
    config,
    generatePkcePair,
    getAuthorizeUrl,
    getBotInviteUrl,
    exchangeCode,
    refreshAccessToken,
    revokeToken,
    fetchUser,
    fetchUserGuilds,
    filterManageableGuilds,
    encodeSession,
    decodeSession,
    setSessionCookie,
    clearSessionCookie,
    getSession,
    canManageGuild,
    clearGuildCache,
    handleAuthRequest
  };
}

module.exports = {
  parseCookies,
  serializeCookie,
  generatePkcePair,
  sanitizeReturnPath,
  createDiscordAuth
};
