'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const {
  discordAuth,
  dashboard,
  store,
  discordUtils
} = require('../src/index.js');

describe('discord-auth module (OAuth2 + PKCE S256 + Encrypted Sessions + Guild Filtering)', () => {
  it('generates PKCE S256 pairs, authorize/invite URLs, and filters manageable guilds', () => {
    const pkce = discordAuth.generatePkcePair();
    assert.equal(pkce.method, 'S256');
    assert.ok(pkce.verifier.length >= 32);
    assert.ok(pkce.challenge.length >= 32);
    assert.notEqual(pkce.verifier, pkce.challenge);

    const auth = discordAuth.createDiscordAuth({
      clientId: '175928847299117063',
      clientSecret: 'test_client_secret_123456',
      redirectUri: 'https://bot.example.com/auth/callback',
      sessionSecret: 'super_strong_session_secret_key'
    });

    const authUrl = auth.getAuthorizeUrl({ state: 'csrf123', codeChallenge: pkce.challenge });
    assert.ok(authUrl.includes('code_challenge_method=S256'));
    assert.ok(authUrl.includes('state=csrf123'));

    const inviteUrl = auth.getBotInviteUrl({ guildId: '175928847299117064' });
    assert.ok(inviteUrl.includes('guild_id=175928847299117064'));
    assert.ok(inviteUrl.includes('disable_guild_select=true'));

    const mockBotClient = {
      guilds: {
        cache: new Map([['175928847299117064', { id: '175928847299117064', memberCount: 420 }]])
      }
    };

    const userGuilds = [
      { id: '175928847299117065', name: 'Normal Member Server', owner: false, permissions: '0' },
      { id: '175928847299117066', name: 'Admin Server No Bot', owner: false, permissions: discordUtils.PERMISSIONS.MANAGE_GUILD.toString() },
      { id: '175928847299117064', name: 'Managed Server With Bot', owner: true, permissions: '0' }
    ];

    const manageable = auth.filterManageableGuilds(userGuilds, mockBotClient);
    assert.equal(manageable.length, 2);
    // Bot-active guild sorted first!
    assert.equal(manageable[0].id, '175928847299117064');
    assert.equal(manageable[0].botInGuild, true);
    assert.equal(manageable[0].memberCount, 420);
    assert.equal(manageable[1].id, '175928847299117066');
    assert.equal(manageable[1].botInGuild, false);

    // Open redirect guard
    assert.equal(discordAuth.sanitizeReturnPath('/guilds/123'), '/guilds/123');
    assert.equal(discordAuth.sanitizeReturnPath('//evil.com'), '/');
    assert.equal(discordAuth.sanitizeReturnPath('https://evil.com'), '/');

    // Encrypted session cookie roundtrip
    const encoded = auth.encodeSession({
      user: { id: 'u1', username: 'max' },
      accessToken: 'secret-token',
      sessionExpiresAt: Date.now() + 60_000
    });
    assert.ok(!encoded.includes('secret-token'));
    const decoded = auth.decodeSession(encoded);
    assert.equal(decoded.user.username, 'max');
    assert.equal(decoded.accessToken, 'secret-token');
  });
});

describe('dashboard module (Pterodactyl Single-Port, Vite SPA, OAuth2 Flow, Guild Settings, Audit Log & SSE)', () => {
  it('detects Pterodactyl environment variables accurately and generates vite.config.js', () => {
    const ptero = dashboard.detectHostingEnv({
      SERVER_PORT: '25580',
      P_SERVER_UUID: 'abc-123',
      SERVER_MEMORY: '512',
      SERVER_IP: '185.10.20.30'
    });
    assert.equal(ptero.provider, 'pterodactyl');
    assert.equal(ptero.isPterodactyl, true);
    assert.equal(ptero.host, '0.0.0.0');
    assert.equal(ptero.port, 25580);
    assert.equal(ptero.memoryLimitMB, 512);
    assert.equal(ptero.publicUrl, 'http://185.10.20.30:25580');

    const viteCfg = dashboard.generateViteConfig({ apiPort: 3000, react: true, tailwind: true });
    assert.ok(viteCfg.includes('@tailwindcss/vite'));
    assert.ok(viteCfg.includes("'/api'"));
    assert.ok(viteCfg.includes("'/auth'"));
  });

  it('runs complete OAuth2 login -> guild auth guard -> settings save -> audit log -> Vite SPA gzip & fallback on 1 port', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'max-dash-test-'));
    const distDir = path.join(tmpDir, 'dist');
    fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>Vite SPA Ready</body></html>');
    fs.writeFileSync(path.join(distDir, 'assets', 'app-abc123.js'), 'console.log("hello vite");');

    const db = store.createStore(path.join(tmpDir, 'dash.json'));
    const managedGuildId = '175928847299117064';
    const forbiddenGuildId = '175928847299117099';

    // Mock Discord OAuth2 REST endpoints
    const mockFetch = async (url) => {
      if (String(url).endsWith('/oauth2/token')) {
        return {
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'application/json']]),
          text: async () => JSON.stringify({
            access_token: 'mock_access_token_xyz',
            refresh_token: 'mock_refresh_token_xyz',
            expires_in: 604800,
            scope: 'identify guilds'
          })
        };
      }
      if (String(url).endsWith('/users/@me')) {
        return {
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'application/json']]),
          text: async () => JSON.stringify({ id: '175928847299117001', username: 'maxdev', global_name: 'Max' })
        };
      }
      if (String(url).endsWith('/users/@me/guilds')) {
        return {
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'application/json']]),
          text: async () => JSON.stringify([
            { id: managedGuildId, name: 'Max Guild', owner: true, permissions: '8' },
            { id: forbiddenGuildId, name: 'Not Admin Guild', owner: false, permissions: '0' }
          ])
        };
      }
      return { ok: false, status: 404, headers: new Map(), text: async () => 'not found' };
    };

    const auth = discordAuth.createDiscordAuth({
      clientId: '175928847299117063',
      clientSecret: 'secret_client_value',
      sessionSecret: 'super_secret_cookie_key_123',
      secureCookie: false,
      fetch: mockFetch
    });

    const mockClient = {
      isReady: () => true,
      user: { id: '175928847299117063', tag: 'MaxBot#0001', avatar: null },
      ws: { ping: 28 },
      guilds: {
        cache: new Map([[managedGuildId, { id: managedGuildId, name: 'Max Guild', memberCount: 150, icon: null }]])
      }
    };

    const srv = dashboard.createDashboardServer({
      port: 0,
      host: '127.0.0.1',
      distDir,
      client: mockClient,
      auth,
      store: db,
      silent: true,
      sseStatsIntervalMs: 0
    });

    const addr = await srv.start();
    try {
      // 1. Vite SPA static file + SPA fallback + immutable asset header
      const spaRes = await fetch(`${addr.url}/guilds/${managedGuildId}`);
      assert.equal(spaRes.status, 200);
      assert.ok((await spaRes.text()).includes('Vite SPA Ready'));

      const assetRes = await fetch(`${addr.url}/assets/app-abc123.js`);
      assert.equal(assetRes.status, 200);
      assert.ok(assetRes.headers.get('cache-control').includes('immutable'));

      // 2. Public stats & unauthenticated /api/guilds returns 401
      const stats = await (await fetch(`${addr.url}/api/stats`)).json();
      assert.equal(stats.bot.tag, 'MaxBot#0001');
      assert.equal(stats.bot.guilds, 1);

      const unauthGuilds = await fetch(`${addr.url}/api/guilds`);
      assert.equal(unauthGuilds.status, 401);

      // 3. Full OAuth2 login -> callback with PKCE + CSRF state cookie
      const loginRes = await fetch(`${addr.url}/auth/login?returnTo=/panel`, { redirect: 'manual' });
      assert.equal(loginRes.status, 302);
      const authorizeLoc = new URL(loginRes.headers.get('location'));
      const stateParam = authorizeLoc.searchParams.get('state');
      const stateCookie = loginRes.headers.get('set-cookie').split(';')[0];

      const cbRes = await fetch(`${addr.url}/auth/callback?code=fake_code&state=${encodeURIComponent(stateParam)}`, {
        redirect: 'manual',
        headers: { Cookie: stateCookie }
      });
      assert.equal(cbRes.status, 302);
      assert.equal(cbRes.headers.get('location'), '/panel');

      // Extract encrypted session cookie from Set-Cookie
      const setCookies = cbRes.headers.getSetCookie ? cbRes.headers.getSetCookie() : [cbRes.headers.get('set-cookie')];
      const sessionCookie = setCookies.find((c) => c.startsWith('discord_dash_session=')).split(';')[0];

      // 4. Authenticated /auth/me & /api/guilds
      const me = await (await fetch(`${addr.url}/auth/me`, { headers: { Cookie: sessionCookie } })).json();
      assert.equal(me.authenticated, true);
      assert.equal(me.user.username, 'maxdev');

      const guildsRes = await (await fetch(`${addr.url}/api/guilds`, { headers: { Cookie: sessionCookie } })).json();
      assert.equal(guildsRes.count, 1);
      assert.equal(guildsRes.guilds[0].id, managedGuildId);

      // 5. Forbidden guild IDOR check returns 403!
      const forbiddenPatch = await fetch(`${addr.url}/api/guilds/${forbiddenGuildId}/settings`, {
        method: 'PATCH',
        headers: { Cookie: sessionCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix: '?' })
      });
      assert.equal(forbiddenPatch.status, 403);

      // 6. Managed guild settings update persists to atomic JsonStore & records Audit Log!
      const okPatch = await fetch(`${addr.url}/api/guilds/${managedGuildId}/settings`, {
        method: 'PATCH',
        headers: { Cookie: sessionCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix: '!', modLogsEnabled: true })
      });
      assert.equal(okPatch.status, 200);
      assert.equal(db.get(`guilds.${managedGuildId}.prefix`), '!');

      const audit = await (await fetch(`${addr.url}/api/guilds/${managedGuildId}/audit`, {
        headers: { Cookie: sessionCookie }
      })).json();
      assert.equal(audit.entries.length, 1);
      assert.equal(audit.entries[0].username, 'Max');
    } finally {
      await srv.stop();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('scaffolds an All-in-One Pterodactyl Bot + Vite 8 Dashboard via `max-tools init-dashboard`', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'max-init-dash-'));
    const target = path.join(tmpDir, 'ptero-bot');
    const binPath = path.resolve(__dirname, '..', 'bin', 'max-tools.js');

    const out = JSON.parse(execFileSync(process.execPath, [binPath, 'init-dashboard', target, '--json'], { encoding: 'utf8' }));
    assert.equal(out.appName, 'ptero-bot');
    assert.ok(fs.existsSync(path.join(target, 'index.js')));
    assert.ok(fs.existsSync(path.join(target, 'PTERODACTYL.md')));
    assert.ok(fs.existsSync(path.join(target, 'dashboard', 'vite.config.js')));
    assert.ok(fs.existsSync(path.join(target, 'dashboard', 'src', 'main.js')));

    const generatedPkg = JSON.parse(fs.readFileSync(path.join(target, 'package.json'), 'utf8'));
    assert.equal(generatedPkg.dependencies['discord.js'], '^14.29.0');
    assert.equal(generatedPkg.devDependencies.vite, '^8.4.6');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
