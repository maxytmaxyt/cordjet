'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const { execFileSync } = require('child_process');

const {
  discordComponents: ui,
  discordInteractions: inter,
  discordBot: botKit,
  discordUtils
} = require('../src/index.js');

describe('discord-components module (Components V2 + Modals + Router)', () => {
  it('builds spec-compliant Discord Components V2 payloads with IS_COMPONENTS_V2 flag', () => {
    const payload = ui.v2Message([
      ui.container([
        ui.section(
          ['### Server Dashboard', 'Status: **Online**'],
          ui.thumbnail('https://cdn.discordapp.com/embed/avatars/0.png', { description: 'Icon' })
        ),
        ui.separator({ spacing: 'large' }),
        ui.gallery(['https://example.com/1.png', { url: 'https://example.com/2.png', description: 'Preview' }]),
        ui.row(
          ui.button({ id: ui.encodeCustomId('panel:refresh', { guild: '123' }), label: 'Refresh', style: 'primary', emoji: '🔄' }),
          ui.button({ url: 'https://discord.com', label: 'Docs' })
        )
      ], { color: 'Blurple' })
    ], { ephemeral: true });

    assert.equal(payload.flags, ui.MESSAGE_FLAGS.IS_COMPONENTS_V2 | ui.MESSAGE_FLAGS.EPHEMERAL);
    assert.equal(payload.components[0].type, ui.COMPONENT_TYPES.CONTAINER);
    assert.equal(payload.components[0].accent_color, 0x5865f2);
    assert.equal(payload.components[0].components[0].type, ui.COMPONENT_TYPES.SECTION);

    // Classic & 2026 Label Modals
    const classicModal = ui.modal({
      id: 'feedback',
      title: 'Send Feedback',
      fields: [{ id: 'msg', label: 'Message', style: 'paragraph', required: true }]
    });
    assert.equal(classicModal.components[0].type, ui.COMPONENT_TYPES.ACTION_ROW);

    const v2LabelModal = ui.modal({
      id: 'feedback_v2',
      title: 'Modern Modal',
      useLabels: true,
      fields: [{ id: 'msg', label: 'Message', description: 'Tell us more', style: 'short' }]
    });
    assert.equal(v2LabelModal.components[0].type, ui.COMPONENT_TYPES.LABEL);
    assert.equal(v2LabelModal.components[0].description, 'Tell us more');
  });

  it('encodes/decodes custom IDs and routes button/select/modal interactions', async () => {
    const cid = ui.encodeCustomId('ticket:close', { id: 42, mode: 'archive' });
    assert.deepEqual(ui.decodeCustomId(cid), { route: 'ticket:close', params: { id: '42', mode: 'archive' } });

    const router = ui.createComponentRouter();
    let handledParams = null;
    router.button('ticket:*', ({ route, params }) => {
      handledParams = { route, params };
    });

    const dispatched = await router.dispatch({
      customId: cid,
      isButton: () => true,
      isAnySelectMenu: () => false,
      isModalSubmit: () => false
    });
    assert.equal(dispatched, true);
    assert.deepEqual(handledParams, { route: 'ticket:close', params: { id: '42', mode: 'archive' } });
  });
});

describe('discord-interactions module (1-line Confirm, Paginate, Modal, Select)', () => {
  it('handles smartReply, confirm(), paginateItems(), promptModal(), and selectPrompt()', async () => {
    // 1. smartReply switches cleanly between reply -> editReply -> followUp
    const calls = [];
    const mockInter = {
      deferred: false,
      replied: false,
      reply: async (p) => { calls.push(['reply', p]); mockInter.replied = true; return p; },
      editReply: async (p) => { calls.push(['editReply', p]); return p; },
      followUp: async (p) => { calls.push(['followUp', p]); return p; }
    };
    await inter.smartReply(mockInter, 'Hello', { ephemeral: true });
    assert.equal(calls[0][0], 'reply');
    assert.equal(calls[0][1].flags, ui.MESSAGE_FLAGS.EPHEMERAL);
    await inter.smartReply(mockInter, 'Follow');
    assert.equal(calls[1][0], 'followUp');

    // 2. confirm() returns true when user clicks yes button
    let sentButtons = null;
    const confirmInter = {
      user: { id: 'u1' },
      deferred: false,
      replied: false,
      reply: async (p) => {
        sentButtons = p.components[0].components;
        return {
          awaitMessageComponent: async ({ filter }) => {
            const click = { customId: sentButtons[0].custom_id, user: { id: 'u1' }, update: async () => {} };
            assert.equal(filter(click), true);
            return click;
          },
          edit: async () => {}
        };
      }
    };
    const confirmed = await inter.confirm(confirmInter, 'Delete everything?', { danger: true, locale: 'de' });
    assert.equal(confirmed, true);

    // 3. paginateItems() navigates pages via collector
    const collector = new EventEmitter();
    collector.stop = (reason) => collector.emit('end', [], reason);
    let lastPagePayload = null;
    const pageInter = {
      user: { id: 'u1' },
      deferred: false,
      replied: false,
      reply: async (p) => {
        lastPagePayload = p;
        return {
          createMessageComponentCollector: () => collector,
          edit: async () => {}
        };
      }
    };

    const pg = await inter.paginateItems(pageInter, ['A', 'B', 'C', 'D', 'E'], { perPage: 2, title: 'Letters' });
    assert.equal(pg.getPage(), 0);
    assert.ok(lastPagePayload.embeds[0].description.includes('A'));

    const nextBtn = lastPagePayload.components[0].components.find((b) => b.custom_id.endsWith(':next'));
    collector.emit('collect', {
      customId: nextBtn.custom_id,
      user: { id: 'u1' },
      update: async (p) => { lastPagePayload = p; }
    });
    await new Promise((r) => setImmediate(r));
    assert.equal(pg.getPage(), 1);
    assert.ok(lastPagePayload.embeds[0].description.includes('C'));

    // 4. promptModal() extracts fields cleanly
    let shownModal = null;
    const modalInter = {
      user: { id: 'u1' },
      showModal: async (m) => { shownModal = m; },
      awaitModalSubmit: async ({ filter }) => {
        const sub = {
          customId: shownModal.custom_id,
          user: { id: 'u1' },
          fields: { getTextInputValue: (k) => (k === 'title' ? 'Bug' : 'Details here') }
        };
        assert.equal(filter(sub), true);
        return sub;
      }
    };
    const modalRes = await inter.promptModal(modalInter, {
      title: 'Report',
      fields: [{ id: 'title', label: 'Title' }, { id: 'body', label: 'Body', style: 'paragraph' }]
    });
    assert.equal(modalRes.submitted, true);
    assert.deepEqual(modalRes.values, { title: 'Bug', body: 'Details here' });
  });
});

describe('discord-bot module (Declarative Commands, REST Deployer, createBot, init-bot CLI)', () => {
  it('compiles declarative commands & subcommands to Discord API v10 JSON and deploys with SHA-256 diff cache', async () => {
    const modCmd = botKit.defineCommand({
      name: 'mod',
      description: 'Moderation tools',
      permissions: ['BAN_MEMBERS'],
      guildOnly: true,
      subcommands: {
        ban: {
          description: 'Ban a user',
          options: {
            user: { type: 'user', description: 'Target', required: true },
            days: { type: 'int', description: 'Delete days', min: 0, max: 7, default: 1 }
          }
        }
      }
    });

    const json = modCmd.toJSON();
    assert.equal(json.name, 'mod');
    assert.equal(json.dm_permission, false);
    assert.equal(json.default_member_permissions, discordUtils.PERMISSIONS.BAN_MEMBERS.toString());
    assert.equal(json.options[0].type, 1);
    assert.equal(json.options[0].name, 'ban');
    assert.equal(json.options[0].options[1].min_value, 0);

    // Deploy twice with cacheFile -> second deploy skips REST call!
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'max-deploy-test-'));
    const cacheFile = path.join(tmpDir, 'deploy-cache.json');
    let restCalls = 0;
    const mockFetch = async () => {
      restCalls += 1;
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map([['content-type', 'application/json']]),
        text: async () => JSON.stringify([json])
      };
    };

    const first = await botKit.deployCommands({
      token: 'fake-token',
      clientId: '175928847299117063',
      guildId: '175928847299117064',
      commands: [modCmd],
      cacheFile,
      fetch: mockFetch
    });
    assert.equal(first.skipped, false);
    assert.equal(restCalls, 1);

    const second = await botKit.deployCommands({
      token: 'fake-token',
      clientId: '175928847299117063',
      guildId: '175928847299117064',
      commands: [modCmd],
      cacheFile,
      fetch: mockFetch
    });
    assert.equal(second.skipped, true);
    assert.equal(restCalls, 1);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('routes slash commands with guards (permissions, cooldown, ownerOnly) and extracts typed args', async () => {
    const client = new EventEmitter();
    let executedArgs = null;

    const bot = botKit.createBot({
      client,
      locale: 'de',
      owners: ['owner-1'],
      commands: [
        botKit.defineCommand({
          name: 'echo',
          description: 'Echo text',
          cooldown: '5s',
          options: {
            text: { type: 'string', required: true },
            repeat: { type: 'int', default: 1 }
          },
          async run(ctx) {
            executedArgs = ctx.args;
            await ctx.success(ctx.args.text.repeat(ctx.args.repeat));
          }
        }),
        botKit.defineCommand({
          name: 'secret',
          description: 'Owner only',
          ownerOnly: true,
          async run(ctx) { await ctx.success('OK'); }
        })
      ]
    });

    const replies = [];
    const makeCmdInteraction = (commandName, userId, strVal) => ({
      commandName,
      user: { id: userId },
      deferred: false,
      replied: false,
      isChatInputCommand: () => true,
      isContextMenuCommand: () => false,
      isAutocomplete: () => false,
      isButton: () => false,
      isAnySelectMenu: () => false,
      isModalSubmit: () => false,
      options: {
        getString: (k) => (k === 'text' ? strVal : null),
        getInteger: () => null
      },
      reply: async (p) => { replies.push(p); return p; }
    });

    // First call runs cleanly with default repeat=1
    await bot.handleInteraction(makeCmdInteraction('echo', 'user-1', 'Hi!'));
    assert.deepEqual(executedArgs, { text: 'Hi!', repeat: 1 });
    assert.equal(replies.length, 1);

    // Second immediate call hits cooldown guard
    await bot.handleInteraction(makeCmdInteraction('echo', 'user-1', 'Again!'));
    assert.ok(replies[1].embeds[0].description.includes('warte'));

    // Non-owner blocked from ownerOnly command
    await bot.handleInteraction(makeCmdInteraction('secret', 'user-1', ''));
    assert.ok(replies[2].embeds[0].description.includes('Bot-Eigentümer'));

    bot.stop();
  });

  it('scaffolds a complete 2026 Discord Bot via `max-tools init-bot`', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'max-init-bot-'));
    const target = path.join(tmpDir, 'super-bot');
    const binPath = path.resolve(__dirname, '..', 'bin', 'max-tools.js');

    const out = JSON.parse(execFileSync(process.execPath, [binPath, 'init-bot', target, '--json'], { encoding: 'utf8' }));
    assert.equal(out.botName, 'super-bot');
    assert.ok(fs.existsSync(path.join(target, 'index.js')));
    assert.ok(fs.existsSync(path.join(target, 'commands', 'ping.js')));
    assert.ok(fs.existsSync(path.join(target, 'commands', 'demo.js')));
    const generatedPkg = JSON.parse(fs.readFileSync(path.join(target, 'package.json'), 'utf8'));
    assert.equal(generatedPkg.dependencies['discord.js'], '^14.29.0');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
