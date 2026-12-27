'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');

const {
  logger,
  discordError,
  discordUtils,
  webhook,
  terminal,
  runtimeChecks
} = require('../src/index.js');

describe('logger module', () => {
  it('supports log levels, child loggers, JSON format, and secret redaction', () => {
    const out = { logs: [], warns: [], errors: [] };
    const sink = {
      log: (m) => out.logs.push(m),
      warn: (m) => out.warns.push(m),
      error: (m) => out.errors.push(m)
    };

    const log = logger.createLogger({
      level: 'info',
      format: 'json',
      colors: false,
      output: sink
    });

    log.debug('should be filtered');
    assert.equal(out.logs.length, 0);

    const fakeDiscordToken = ['MTIzNDU2Nzg5MDEyMzQ1Njc4', 'GhIjKl', 'abcdefghijklmnopqrstuvwxyz123456'].join('.');
    const child = log.child('AUTH', { service: 'bot' });
    child.info(`Connected with ${fakeDiscordToken}`, { password: 'super-secret-password' });

    assert.equal(out.logs.length, 1);
    const parsed = JSON.parse(out.logs[0]);
    assert.equal(parsed.context, 'AUTH');
    assert.equal(parsed.meta.service, 'bot');
    assert.equal(parsed.meta.password, '[REDACTED]');
    assert.ok(!parsed.message.includes(fakeDiscordToken));
    assert.ok(parsed.message.includes('[REDACTED]'));
  });

  it('supports file transport rotation, timers, and ring-buffer history', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'max-log-test-'));
    const transport = logger.createFileTransport({
      dir: tmpDir,
      filename: 'test.log',
      maxSizeBytes: 120,
      maxFiles: 2
    });
    const log = logger.createLogger({
      output: { log() {}, warn() {}, error() {} },
      transports: [transport],
      historyLimit: 5
    });

    for (let i = 0; i < 8; i += 1) {
      log.info(`Log entry number ${i} with enough padding to trigger rotation cleanly`);
    }

    assert.equal(log.getHistory().length, 5);
    assert.ok(fs.existsSync(path.join(tmpDir, 'test.log')));
    assert.ok(fs.existsSync(path.join(tmpDir, 'test.log.1')));

    const val = await log.measure('async-op', async () => 42);
    assert.equal(val, 42);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});

describe('discord-errors module', () => {
  it('explains REST, Gateway, and HTTP codes in EN and DE with recursive 50035 parsing', () => {
    const dePerm = discordError.explainError(50013, { locale: 'de' });
    assert.equal(dePerm.known, true);
    assert.ok(dePerm.meaning.includes('Fehlende Berechtigungen'));
    assert.ok(dePerm.suggestion && dePerm.suggestion.length > 10);

    const gw = discordError.explainError(4014, { locale: 'de' });
    assert.equal(gw.category, 'gateway');
    assert.equal(gw.retryable, false);
    assert.ok(gw.meaning.includes('Privilegierter Intent'));

    const http429 = discordError.explainError(429);
    assert.equal(http429.retryable, true);
    assert.equal(discordError.isRetryable(429), true);
    assert.equal(discordError.isRetryable(50013), false);

    const formErr = discordError.explainError({
      code: 50035,
      message: 'Invalid Form Body',
      rawError: {
        errors: {
          embeds: {
            0: {
              fields: {
                1: {
                  value: { _errors: [{ code: 'BASE_TYPE_MAX_LENGTH', message: 'Must be 1024 or fewer.' }] }
                }
              }
            }
          }
        }
      }
    });
    assert.equal(formErr.fieldErrors.length, 1);
    assert.ok(formErr.fieldErrors[0].includes('embeds[0].fields[1].value'));
  });

  it('supports search, custom registration, client attachment, stats, and throttling', () => {
    discordError.resetStats();
    discordError.registerError(999999, { en: 'Custom test error', de: 'Eigener Testfehler', hint: 'Check test' });
    const explained = discordError.explainError(999999, { locale: 'de' });
    assert.equal(explained.meaning, 'Eigener Testfehler');
    assert.equal(explained.suggestion, 'Check test');

    const matches = discordError.searchErrors('webhook');
    assert.ok(matches.length >= 3);

    const client = new EventEmitter();
    client.rest = new EventEmitter();
    const captured = [];
    const detach = discordError.attachClient(client, {
      output: { log() {}, warn() {}, error: (m) => captured.push(m) },
      color: false
    });

    client.emit('error', { code: 50001, message: 'Missing Access' });
    assert.equal(captured.length, 1);
    assert.ok(captured[0].includes('50001'));
    assert.equal(discordError.getStats().totalLogged, 1);

    detach();
    assert.equal(client.listenerCount('error'), 0);
    client.on('error', () => {});
    client.emit('error', { code: 50001, message: 'Ignored after detach' });
    assert.equal(captured.length, 1);
  });
});

describe('discord-utils module', () => {
  it('encodes, decodes, validates, and compares Snowflakes', () => {
    const known = discordUtils.parseSnowflake('175928847299117063');
    assert.equal(known.iso, '2016-04-30T11:18:25.796Z');
    assert.equal(known.workerId, 1);
    assert.equal(known.processId, 0);
    assert.equal(known.increment, 7);

    const created = discordUtils.createSnowflake(new Date('2025-01-01T00:00:00.000Z'), { workerId: 3, increment: 9 });
    assert.equal(discordUtils.isValidSnowflake(created), true);
    const roundtrip = discordUtils.parseSnowflake(created);
    assert.equal(roundtrip.iso, '2025-01-01T00:00:00.000Z');
    assert.equal(roundtrip.workerId, 3);
    assert.equal(roundtrip.increment, 9);
    assert.equal(discordUtils.compareSnowflakes('175928847299117063', created), -1);
  });

  it('calculates Discord permissions bitfields accurately', () => {
    const bits = discordUtils.combinePermissions('VIEW_CHANNEL', 'SEND_MESSAGES', 'EMBED_LINKS');
    assert.equal(discordUtils.hasPermission(bits, 'SEND_MESSAGES'), true);
    assert.equal(discordUtils.hasPermission(bits, 'BAN_MEMBERS'), false);
    assert.deepEqual(discordUtils.missingPermissions(bits, ['SEND_MESSAGES', 'BAN_MEMBERS']), ['BAN_MEMBERS']);

    const reduced = discordUtils.removePermissions(bits, 'EMBED_LINKS');
    assert.equal(discordUtils.hasPermission(reduced, 'EMBED_LINKS'), false);
    assert.ok(discordUtils.listPermissions(reduced).includes('SEND_MESSAGES'));

    // Administrator grants everything by default
    assert.equal(discordUtils.hasPermission(discordUtils.PERMISSIONS.ADMINISTRATOR, 'BAN_MEMBERS'), true);
  });

  it('splits long messages while preserving code blocks and validates embeds', () => {
    const code = '```js\n' + Array.from({ length: 40 }, (_, i) => `console.log("line ${i} padding text");`).join('\n') + '\n```';
    const chunks = discordUtils.splitMessage(code, { maxLength: 250 });
    assert.ok(chunks.length > 2);
    for (const chunk of chunks) {
      assert.ok(chunk.length <= 250, `Chunk exceeded maxLength: ${chunk.length}`);
      const fenceCount = (chunk.match(/```/g) || []).length;
      assert.equal(fenceCount % 2, 0, 'Every chunk must have balanced code fences');
    }

    const bad = discordUtils.validateEmbed({ title: 'x'.repeat(300), fields: [{ name: '', value: 'v' }] });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.length >= 2);

    assert.equal(discordUtils.resolveColor('Blurple'), 0x5865f2);
    assert.equal(discordUtils.resolveColor('#ff00aa'), 0xff00aa);
    assert.equal(discordUtils.parseInvite('https://discord.gg/abc-123'), 'abc-123');
    const msgUrl = discordUtils.parseMessageUrl('https://discord.com/channels/175928847299117063/175928847299117064/175928847299117065');
    assert.equal(msgUrl.guildId, '175928847299117063');
  });
});

describe('webhook module', () => {
  it('builds validated embeds and sends messages with automatic 429 retry', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
      calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });
      if (calls.length === 1) {
        return {
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          headers: new Map([['retry-after', '0.01'], ['content-type', 'application/json']]),
          text: async () => JSON.stringify({ message: 'rate limited' })
        };
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map([['content-type', 'application/json']]),
        text: async () => JSON.stringify({ id: '999999999999999999', content: 'ok' })
      };
    };

    const client = webhook.createWebhookClient(
      'https://discord.com/api/webhooks/175928847299117063/mock_webhook_token_123456',
      { fetch: mockFetch, username: 'TestBot' }
    );

    const embed = new webhook.EmbedBuilder()
      .setTitle('Status')
      .setColor('Green')
      .addField('Ping', '24ms', true);

    const res = await client.sendEmbed(embed);
    assert.equal(res.id, '999999999999999999');
    assert.equal(calls.length, 2);
    assert.equal(calls[1].body.username, 'TestBot');
    assert.equal(calls[1].body.embeds[0].color, 0x57f287);
  });
});

describe('terminal module', () => {
  it('executes built-in & custom commands and blocks dangerous shell commands', async () => {
    const chunks = [];
    const ctrl = terminal.initTerminal({
      attachReadline: false,
      allowShell: true,
      output: { write: (s) => chunks.push(s) }
    });

    let customArg = null;
    ctrl.registerCommand({
      name: 'greet',
      aliases: ['hi'],
      description: 'Greet user',
      handler: (args) => { customArg = args[0]; }
    });

    await ctrl.execute('hi "Max Mustermann"');
    assert.equal(customArg, 'Max Mustermann');

    await ctrl.execute('errors 50013');
    assert.ok(chunks.join('').includes('50013'));

    const blocked = await ctrl.execute('rm -rf /');
    assert.equal(blocked.blocked, true);

    ctrl.stop();
  });
});

describe('runtime-checks module', () => {
  it('runs sync and async runtime checks with custom checks and multiple report formats', async () => {
    const report = runtimeChecks.runRuntimeChecks({
      print: false,
      requiredEnv: ['PATH'],
      customChecks: [{ name: 'Custom sync', run: () => ({ status: 'pass', message: 'All good' }) }]
    });
    assert.equal(report.ok, true);
    assert.ok(report.checks.some((c) => c.name === 'Custom sync' && c.status === 'pass'));

    const md = runtimeChecks.formatRuntimeReport(report, { format: 'markdown' });
    assert.ok(md.includes('BUILD SUCCESSFUL'));

    const asyncReport = await runtimeChecks.runRuntimeChecksAsync({
      print: false,
      checkPorts: [0],
      customChecks: [{ name: 'Async probe', run: async () => true }]
    });
    assert.equal(asyncReport.ok, true);
    assert.ok(asyncReport.checks.some((c) => c.name === 'Async probe'));
  });
});
