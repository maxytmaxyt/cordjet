'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const logger = require('./logger.js');
const { formatBox, formatKeyValue } = require('./cli.js');
const { RateLimiter } = require('./cooldown.js');
const { SystemMonitor, HealthRegistry, MetricsRegistry } = require('./health.js');
const { createLifecycle } = require('./lifecycle.js');
const { cdnUrl } = require('./discord-utils.js');

/**
 * All-in-One Zero-Dependency Vite + Discord Bot + Pterodactyl Web Dashboard Server:
 * - Runs Bot + Vite SPA (dist/) + REST API + Discord OAuth2 + Live SSE + Health/Metrics
 *   in ONE process on ONE single port (`SERVER_PORT` on Pterodactyl!)
 * - Built-in mini router (no Express needed), Gzip static serving, SPA fallback, Dev Vite proxy
 * - Built-in Guild Settings API with MANAGE_GUILD authorization & Dashboard Audit Log
 * - Built-in Server-Sent Events (SSE) live push stream (no Socket.io needed!)
 * - Security headers, CSRF Origin verification, IP rate limiting & path-traversal protection
 */

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8'
});

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.xml']);

/**
 * Detects Pterodactyl Panel, Docker, cloud hosts, or local dev environment automatically.
 */
function detectHostingEnv(envSource = process.env) {
  const isPterodactyl = Boolean(
    envSource.SERVER_PORT ||
    envSource.P_SERVER_UUID ||
    envSource.P_SERVER_LOCATION ||
    envSource.PTERODACTYL_SERVER_UUID
  );
  const isContainer = isPterodactyl || fs.existsSync('/.dockerenv');

  const rawPort = envSource.SERVER_PORT || envSource.PORT || envSource.DASHBOARD_PORT || '3000';
  const port = Number.parseInt(rawPort, 10);
  const resolvedPort = Number.isFinite(port) && port >= 0 && port <= 65535 ? port : 3000;

  const host = envSource.DASHBOARD_HOST || envSource.HOST || (isContainer ? '0.0.0.0' : '127.0.0.1');
  const publicIp = envSource.SERVER_IP && envSource.SERVER_IP !== '0.0.0.0' ? envSource.SERVER_IP : null;
  const publicUrl = envSource.DASHBOARD_URL || envSource.PUBLIC_URL || (
    publicIp ? `http://${publicIp}:${resolvedPort}` : `http://${host === '0.0.0.0' ? 'localhost' : host}:${resolvedPort}`
  );
  const memoryLimitMB = envSource.SERVER_MEMORY ? Number.parseInt(envSource.SERVER_MEMORY, 10) : null;

  return {
    provider: isPterodactyl ? 'pterodactyl' : (isContainer ? 'container' : 'local'),
    isPterodactyl,
    isContainer,
    host,
    port: resolvedPort,
    publicUrl: publicUrl.replace(/\/+$/, ''),
    serverUuid: envSource.P_SERVER_UUID || null,
    location: envSource.P_SERVER_LOCATION || null,
    memoryLimitMB: Number.isFinite(memoryLimitMB) ? memoryLimitMB : null
  };
}

function compileRoutePattern(pattern) {
  const keys = [];
  const escaped = String(pattern)
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:([A-Za-z0-9_]+)/g, (_, key) => {
      keys.push(key);
      return '([^/]+)';
    });
  const regex = new RegExp(`^${escaped}$`);
  return {
    match(pathname) {
      const m = regex.exec(pathname);
      if (!m) return null;
      const params = {};
      keys.forEach((k, idx) => { params[k] = decodeURIComponent(m[idx + 1]); });
      return params;
    }
  };
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(Object.assign(new Error(`Request body exceeded ${maxBytes} bytes`), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON request body'), { status: 400 }));
      }
    });

    req.on('error', reject);
  });
}

function getClientIp(req, trustProxy) {
  if (trustProxy && req.headers['x-forwarded-for']) {
    return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function isSameOrigin(req, allowedOrigin) {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser clients / same-origin navigation
  if (allowedOrigin && (allowedOrigin === '*' || origin === allowedOrigin)) return true;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Generates a ready-to-use `vite.config.js` pre-configured to work seamlessly with the dashboard server in dev & Pterodactyl production.
 */
function generateViteConfig(options = {}) {
  const apiPort = options.apiPort || 3000;
  const outDir = options.outDir || 'dist';
  const useReact = options.react === true;
  const useTailwind = options.tailwind === true;

  const imports = ["import { defineConfig } from 'vite';"];
  const plugins = [];
  if (useReact) {
    imports.push("import react from '@vitejs/plugin-react';");
    plugins.push('react()');
  }
  if (useTailwind) {
    imports.push("import tailwindcss from '@tailwindcss/vite';");
    plugins.push('tailwindcss()');
  }

  return `${imports.join('\n')}

export default defineConfig({
  plugins: [${plugins.join(', ')}],
  build: {
    outDir: '${outDir}',
    emptyOutDir: true
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:${apiPort}',
      '/auth': 'http://127.0.0.1:${apiPort}',
      '/health': 'http://127.0.0.1:${apiPort}',
      '/metrics': 'http://127.0.0.1:${apiPort}'
    }
  }
});
`;
}

/**
 * Creates an all-in-one Vite + Discord Bot + OAuth2 + SSE + Health HTTP dashboard server.
 */
function createDashboardServer(options = {}) {
  const hosting = detectHostingEnv();
  const host = options.host ?? hosting.host;
  const port = options.port !== undefined ? options.port : hosting.port;
  const distDir = options.distDir ? path.resolve(options.distDir) : null;
  const viteDevUrl = options.viteDevUrl || process.env.VITE_DEV_URL || null;
  const client = options.client || (options.bot && options.bot.client) || null;
  const bot = options.bot || null;
  const auth = options.auth || null;
  const store = options.store || null;
  const dashLog = options.logger || logger.child('DASHBOARD');
  const trustProxy = options.trustProxy ?? hosting.isContainer;
  const corsOrigin = options.corsOrigin || null;
  const rateLimitCfg = options.apiRateLimit !== false
    ? { limit: options.apiRateLimit?.limit ?? 90, windowMs: options.apiRateLimit?.windowMs ?? 60_000 }
    : null;
  const rateLimiter = rateLimitCfg ? new RateLimiter(rateLimitCfg) : null;
  const monitor = options.monitor || new SystemMonitor({ trackEventLoopLag: false });
  const healthRegistry = options.healthRegistry || new HealthRegistry();
  const metrics = options.metrics || new MetricsRegistry('dashboard');
  const validateSettings = typeof options.validateSettings === 'function' ? options.validateSettings : null;

  const customRoutes = [];
  const sseClients = new Set();
  const auditMemory = [];
  let sseHeartbeatTimer = null;

  function recordAudit(guildId, user, action, changes) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      guildId: String(guildId),
      userId: user?.id || 'system',
      username: user?.globalName || user?.username || 'System',
      action,
      changes
    };

    if (store && typeof store.get === 'function' && typeof store.set === 'function') {
      const key = `audit.${guildId}`;
      const existing = store.get(key, []);
      const next = [entry, ...(Array.isArray(existing) ? existing : [])].slice(0, 100);
      store.set(key, next);
    } else {
      auditMemory.unshift(entry);
      if (auditMemory.length > 200) auditMemory.length = 200;
    }

    return entry;
  }

  function getAuditEntries(guildId, limit = 30) {
    if (store && typeof store.get === 'function') {
      const items = store.get(`audit.${guildId}`, []);
      return Array.isArray(items) ? items.slice(0, limit) : [];
    }
    return auditMemory.filter((e) => e.guildId === String(guildId)).slice(0, limit);
  }

  function buildBotStats() {
    const snap = monitor.getSnapshot();
    const guildsCount = client?.guilds?.cache?.size ?? 0;
    let userCount = 0;
    if (client?.guilds?.cache) {
      for (const g of client.guilds.cache.values()) {
        userCount += Number(g.memberCount || 0);
      }
    }
    return {
      bot: {
        online: Boolean(client && (typeof client.isReady === 'function' ? client.isReady() : Boolean(client.user))),
        id: client?.user?.id || null,
        tag: client?.user?.tag || client?.user?.username || 'Offline',
        avatarUrl: client?.user ? cdnUrl.avatar(client.user.id, client.user.avatar) : null,
        guilds: guildsCount,
        users: userCount,
        pingMs: client?.ws?.ping !== undefined ? Math.max(0, Math.round(client.ws.ping)) : null,
        commands: bot?.commands?.size ?? 0
      },
      hosting: {
        provider: hosting.provider,
        memoryLimitMB: hosting.memoryLimitMB
      },
      system: snap
    };
  }

  function broadcast(eventName, payload) {
    const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of Array.from(sseClients)) {
      try {
        res.write(msg);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  function addRoute(method, pattern, handler, routeOpts = {}) {
    customRoutes.push({
      method: method.toUpperCase(),
      pattern,
      matcher: compileRoutePattern(pattern),
      handler,
      requireAuth: Boolean(routeOpts.requireAuth),
      requireGuildAdmin: Boolean(routeOpts.requireGuildAdmin)
    });
    return api;
  }

  function applySecurityHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (corsOrigin) {
      res.setHeader('Access-Control-Allow-Origin', corsOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
  }

  function sendJson(res, data, status = 200) {
    if (res.writableEnded) return;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
  }

  function serveStaticFile(req, res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const isHashedAsset = filePath.includes(`${path.sep}assets${path.sep}`) && ext !== '.html';
    const cacheControl = isHashedAsset
      ? 'public, max-age=31536000, immutable'
      : (ext === '.html' ? 'no-cache, no-store, must-revalidate' : 'public, max-age=3600');

    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const canGzip = COMPRESSIBLE_EXTS.has(ext) && acceptEncoding.includes('gzip');

    const headers = {
      'Content-Type': mime,
      'Cache-Control': cacheControl,
      ...(canGzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {})
    };

    res.writeHead(200, headers);
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    if (canGzip) {
      stream.pipe(zlib.createGzip()).pipe(res);
    } else {
      stream.pipe(res);
    }
  }

  async function proxyToViteDev(req, res) {
    const targetUrl = new URL(req.url || '/', viteDevUrl);
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: { accept: req.headers.accept || '*/*' }
    });
    const outHeaders = {};
    upstream.headers.forEach((v, k) => {
      if (k.toLowerCase() !== 'content-encoding' && k.toLowerCase() !== 'transfer-encoding') {
        outHeaders[k] = v;
      }
    });
    res.writeHead(upstream.status, outHeaders);
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.end(buf);
  }

  async function handleRequest(req, res) {
    const reqStart = Date.now();
    metrics.inc('http_requests_total', 1, 'Total dashboard HTTP requests');
    applySecurityHeaders(res);

    if (req.method === 'OPTIONS' && corsOrigin) {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    try {
      // 1. Rate limiting for /api and /auth
      if (rateLimiter && (pathname.startsWith('/api') || pathname.startsWith('/auth'))) {
        const ip = getClientIp(req, trustProxy);
        const rl = rateLimiter.consume(ip);
        res.setHeader('X-RateLimit-Limit', String(rl.limit));
        res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
          sendJson(res, { error: 'Too Many Requests', retryAfterMs: rl.retryAfterMs }, 429);
          return;
        }
      }

      // 2. CSRF Origin check on mutating API calls
      if (pathname.startsWith('/api') && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        if (!isSameOrigin(req, corsOrigin)) {
          sendJson(res, { error: 'Cross-origin mutation rejected (CSRF protection).' }, 403);
          return;
        }
      }

      // 3. Health & Metrics endpoints (same single Pterodactyl port!)
      if (pathname === '/live' || pathname === '/healthz') {
        sendJson(res, { status: 'alive', uptimeMs: Math.round(process.uptime() * 1000) });
        return;
      }
      if (pathname === '/health' || pathname === '/ready') {
        const report = await healthRegistry.evaluate();
        sendJson(res, { ...report, ...buildBotStats() }, report.ok ? 200 : 503);
        return;
      }
      if (pathname === '/metrics') {
        if (urlObj.searchParams.get('format') === 'json') {
          sendJson(res, metrics.toJSON());
        } else {
          res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
          res.end(metrics.toPrometheus());
        }
        return;
      }

      // 4. Discord OAuth2 Auth routes (/auth/login, /auth/callback, /auth/me, /auth/logout)
      if (auth && await auth.handleAuthRequest(req, res, urlObj)) {
        return;
      }

      // 5. Built-in Live SSE stream (/api/events)
      if (pathname === '/api/events' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        });
        res.write(`event: stats\ndata: ${JSON.stringify(buildBotStats())}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      // 6. Built-in Public Bot Stats (/api/stats)
      if (pathname === '/api/stats' && req.method === 'GET') {
        sendJson(res, buildBotStats());
        return;
      }

      // 7. Built-in Manageable Guilds API (/api/guilds)
      if (pathname === '/api/guilds' && req.method === 'GET') {
        if (!auth) {
          sendJson(res, { error: 'Discord OAuth2 auth is not configured on this dashboard.' }, 501);
          return;
        }
        const session = await auth.getSession(req, res);
        if (!session) {
          sendJson(res, { error: 'Authentication required.' }, 401);
          return;
        }
        const forceRefresh = urlObj.searchParams.get('refresh') === '1';
        const rawGuilds = await auth.fetchUserGuilds(session.accessToken, session.user.id, { forceRefresh });
        const guilds = auth.filterManageableGuilds(rawGuilds, client);
        sendJson(res, { guilds, count: guilds.length });
        return;
      }

      // 8. Built-in Single Guild Details, Settings & Audit Log (/api/guilds/:guildId[...])
      const guildMatch = pathname.match(/^\/api\/guilds\/(\d{17,20})(?:\/(settings|audit))?$/);
      if (guildMatch) {
        const guildId = guildMatch[1];
        const sub = guildMatch[2] || null;
        let session = null;

        if (auth) {
          session = await auth.getSession(req, res);
          if (!session) {
            sendJson(res, { error: 'Authentication required.' }, 401);
            return;
          }
          const allowed = await auth.canManageGuild(session, guildId);
          if (!allowed) {
            sendJson(res, { error: 'Forbidden: You lack MANAGE_GUILD permission for this server.' }, 403);
            return;
          }
        }

        if (!sub && req.method === 'GET') {
          const botGuild = client?.guilds?.cache?.get(guildId) || null;
          const settings = store ? store.get(`guilds.${guildId}`, {}) : {};
          const channels = botGuild?.channels?.cache
            ? Array.from(botGuild.channels.cache.values()).map((c) => ({ id: c.id, name: c.name, type: c.type }))
            : [];
          const roles = botGuild?.roles?.cache
            ? Array.from(botGuild.roles.cache.values()).map((r) => ({ id: r.id, name: r.name, color: r.color, position: r.position }))
            : [];
          sendJson(res, {
            guild: botGuild
              ? { id: botGuild.id, name: botGuild.name, memberCount: botGuild.memberCount, iconUrl: cdnUrl.guildIcon(botGuild.id, botGuild.icon) }
              : { id: guildId, botInGuild: false },
            channels,
            roles,
            settings
          });
          return;
        }

        if (sub === 'settings' && req.method === 'GET') {
          const settings = store ? store.get(`guilds.${guildId}`, {}) : {};
          sendJson(res, { guildId, settings });
          return;
        }

        if (sub === 'settings' && (req.method === 'PATCH' || req.method === 'POST' || req.method === 'PUT')) {
          const incoming = await readJsonBody(req);
          const validated = validateSettings ? await validateSettings(incoming, guildId) : incoming;
          const previous = store ? store.get(`guilds.${guildId}`, {}) : {};
          const merged = req.method === 'PUT' ? validated : { ...previous, ...validated };

          if (store) {
            store.set(`guilds.${guildId}`, merged);
          }

          const auditEntry = recordAudit(guildId, session?.user, 'settings.update', validated);
          broadcast('settingsUpdated', { guildId, settings: merged, audit: auditEntry });
          sendJson(res, { ok: true, guildId, settings: merged, audit: auditEntry });
          return;
        }

        if (sub === 'audit' && req.method === 'GET') {
          const limit = Math.min(100, Math.max(1, Number.parseInt(urlObj.searchParams.get('limit') || '30', 10) || 30));
          sendJson(res, { guildId, entries: getAuditEntries(guildId, limit) });
          return;
        }
      }

      // 9. User-registered custom API routes
      for (const route of customRoutes) {
        if (route.method !== req.method && route.method !== 'ALL') continue;
        const params = route.matcher.match(pathname);
        if (!params) continue;

        let session = null;
        if (auth && (route.requireAuth || route.requireGuildAdmin)) {
          session = await auth.getSession(req, res);
          if (!session) {
            sendJson(res, { error: 'Authentication required.' }, 401);
            return;
          }
          if (route.requireGuildAdmin && params.guildId) {
            const allowed = await auth.canManageGuild(session, params.guildId);
            if (!allowed) {
              sendJson(res, { error: 'Forbidden: MANAGE_GUILD required.' }, 403);
              return;
            }
          }
        }

        const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readJsonBody(req) : undefined;
        const ctx = {
          req,
          res,
          url: urlObj,
          params,
          query: Object.fromEntries(urlObj.searchParams.entries()),
          body,
          session,
          user: session?.user || null,
          client,
          bot,
          store,
          broadcast,
          recordAudit,
          json: (data, status) => sendJson(res, data, status),
          redirect: (loc, status = 302) => { res.writeHead(status, { Location: loc }); res.end(); }
        };

        await route.handler(ctx);
        return;
      }

      // 10. Unknown /api route returns JSON 404 (never HTML fallback!)
      if (pathname.startsWith('/api/')) {
        sendJson(res, { error: 'API route not found', path: pathname }, 404);
        return;
      }

      // 11. Vite Production Static Files + SPA Fallback (for Pterodactyl / Docker / Production)
      if (distDir && fs.existsSync(distDir) && (req.method === 'GET' || req.method === 'HEAD')) {
        const cleanRel = path.posix.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
        const candidate = path.resolve(distDir, cleanRel || 'index.html');

        // Strict path-traversal guard
        if (candidate.startsWith(distDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          serveStaticFile(req, res, candidate);
          return;
        }

        // SPA fallback for client-side routers (React Router, Vue Router, etc.)
        const indexHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(indexHtml)) {
          serveStaticFile(req, res, indexHtml);
          return;
        }
      }

      // 12. Optional Dev Proxy to Vite Dev Server
      if (viteDevUrl && req.method === 'GET') {
        await proxyToViteDev(req, res);
        return;
      }

      // 13. Clean fallback info JSON when no Vite dist is built yet
      sendJson(res, {
        name: options.title || 'Discord Bot Dashboard API',
        status: 'running',
        hosting: hosting.provider,
        hint: distDir ? `Build your Vite frontend into "${distDir}" to serve the Web UI on this port.` : undefined,
        endpoints: ['/api/stats', '/api/events', '/api/guilds', '/auth/login', '/auth/me', '/health', '/metrics']
      });
    } catch (err) {
      metrics.inc('http_errors_total', 1);
      dashLog.error(`Dashboard error on ${req.method} ${pathname}: ${err.message}`, 'HTTP');
      sendJson(res, { error: err.message || 'Internal Server Error' }, err.status || 500);
    } finally {
      metrics.observe('http_request_duration_ms', Date.now() - reqStart);
    }
  }

  const server = http.createServer(handleRequest);

  const api = {
    server,
    hosting,
    monitor,
    healthRegistry,
    metrics,
    broadcast,
    recordAudit,
    getAuditEntries,
    get: (pattern, handler, opts) => addRoute('GET', pattern, handler, opts),
    post: (pattern, handler, opts) => addRoute('POST', pattern, handler, opts),
    put: (pattern, handler, opts) => addRoute('PUT', pattern, handler, opts),
    patch: (pattern, handler, opts) => addRoute('PATCH', pattern, handler, opts),
    delete: (pattern, handler, opts) => addRoute('DELETE', pattern, handler, opts),

    start() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          const addr = server.address();
          const activePort = addr.port;
          const displayHost = addr.address === '0.0.0.0' || addr.address === '::' ? 'localhost' : addr.address;
          const localUrl = `http://${displayHost}:${activePort}`;

          // Periodic live SSE stats push
          const sseInterval = options.sseStatsIntervalMs ?? 5000;
          if (sseInterval > 0) {
            sseHeartbeatTimer = setInterval(() => {
              if (sseClients.size > 0) {
                broadcast('stats', buildBotStats());
              }
            }, sseInterval);
            if (typeof sseHeartbeatTimer.unref === 'function') sseHeartbeatTimer.unref();
          }

          if (!options.silent) {
            const uiMode = distDir && fs.existsSync(path.join(distDir, 'index.html'))
              ? `Vite Production SPA (${path.relative(process.cwd(), distDir) || distDir})`
              : (viteDevUrl ? `Vite Dev Proxy (${viteDevUrl})` : 'API-Only (no Vite dist built yet)');

            dashLog.info(formatBox(formatKeyValue({
              Environment: hosting.isPterodactyl ? 'Pterodactyl Panel (Single-Port Mode)' : hosting.provider,
              'Listening On': `${addr.address}:${activePort}`,
              'Dashboard URL': hosting.isPterodactyl ? hosting.publicUrl : localUrl,
              'Frontend Mode': uiMode,
              Auth: auth ? 'Discord OAuth2 + PKCE S256 (Active)' : 'Disabled',
              ...(hosting.memoryLimitMB ? { 'RAM Limit': `${hosting.memoryLimitMB} MB` } : {})
            }), { title: options.title || 'DISCORD BOT + VITE DASHBOARD', borderColor: 'cyan' }), 'SERVER');
          }

          resolve({
            host: addr.address,
            port: activePort,
            url: localUrl,
            publicUrl: hosting.isPterodactyl ? hosting.publicUrl : localUrl,
            hosting
          });
        });
      });
    },

    stop() {
      if (sseHeartbeatTimer) {
        clearInterval(sseHeartbeatTimer);
        sseHeartbeatTimer = null;
      }
      for (const res of Array.from(sseClients)) {
        try { res.end(); } catch {}
      }
      sseClients.clear();
      monitor.stop();

      return new Promise((resolve) => {
        if (!server.listening) return resolve();
        server.close(() => resolve());
      });
    }
  };

  return api;
}

/**
 * 1-call Pterodactyl & Production Launcher: starts BOTH Discord Bot and Vite Web Dashboard
 * in a single process on a single port, with unified graceful shutdown and Pterodactyl Ready log.
 */
async function startBotWithDashboard(options = {}) {
  const { bot, dashboard, token, pterodactylReadyMessage } = options;
  if (!dashboard || typeof dashboard.start !== 'function') {
    throw new TypeError('startBotWithDashboard() requires a dashboard instance created by createDashboardServer().');
  }

  const dashAddr = await dashboard.start();

  if (bot && typeof bot.start === 'function') {
    await bot.start(token);
  }

  const life = createLifecycle({ exitOnComplete: options.exitOnComplete !== false }).installSignalHandlers();
  life.onShutdown('dashboard-server', () => dashboard.stop(), { priority: 20 });
  if (bot && typeof bot.stop === 'function') {
    life.onShutdown('discord-bot', () => {
      bot.stop();
      if (bot.client && typeof bot.client.destroy === 'function') {
        bot.client.destroy();
      }
    }, { priority: 10 });
  }

  if (pterodactylReadyMessage !== false) {
    // Clear ready line compatible with Pterodactyl generic Node.js startup detection
    logger.success(
      typeof pterodactylReadyMessage === 'string'
        ? pterodactylReadyMessage
        : `Server ready! Bot & Dashboard running on port ${dashAddr.port} (${dashAddr.publicUrl})`,
      'READY'
    );
  }

  return {
    address: dashAddr,
    lifecycle: life,
    async stop() {
      life.uninstallSignalHandlers();
      await dashboard.stop();
      if (bot && typeof bot.stop === 'function') bot.stop();
    }
  };
}

module.exports = {
  MIME_TYPES,
  detectHostingEnv,
  generateViteConfig,
  createDashboardServer,
  startBotWithDashboard
};
