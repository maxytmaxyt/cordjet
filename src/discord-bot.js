'use strict';

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const logger = require('./logger.js');
const discordError = require('./discord-errors.js');
const { combinePermissions, hasPermission, missingPermissions } = require('./discord-utils.js');
const { CooldownManager } = require('./cooldown.js');
const { createHttpClient } = require('./http.js');
const { hash } = require('./crypto-utils.js');
const { createWebhookClient } = require('./webhook.js');
const { createLifecycle } = require('./lifecycle.js');
const { ComponentRouter } = require('./discord-components.js');
const {
  smartReply,
  replySuccess,
  replyError,
  replyWarn,
  replyInfo,
  confirm,
  paginate,
  paginateItems,
  promptModal,
  selectPrompt
} = require('./discord-interactions.js');

/**
 * Rapid Declarative Discord Bot Framework (Zero Runtime Dependencies, compatible with discord.js v14.29+):
 * - defineCommand(): Declarative slash commands + subcommands + options + cooldowns + permissions in ~10 lines
 * - defineEvent(): Clean event definition
 * - deployCommands(): Zero-dependency Discord API v10 REST command deployer with SHA-256 diff caching
 * - loadCommandsFromDir() / loadEventsFromDir(): Recursive CJS+ESM auto-loader
 * - createBot(): Complete bot bootstrap wiring commands, events, component router, guards, error boundary & lifecycle
 */

const OPTION_TYPES = Object.freeze({
  subcommand: 1,
  subcommand_group: 2,
  string: 3,
  str: 3,
  integer: 4,
  int: 4,
  boolean: 5,
  bool: 5,
  user: 6,
  member: 6,
  channel: 7,
  role: 8,
  mentionable: 9,
  number: 10,
  float: 10,
  attachment: 11
});

const COMMAND_TYPES = Object.freeze({
  chat: 1,
  slash: 1,
  user: 2,
  message: 3
});

function compileOption(name, spec) {
  const opts = typeof spec === 'string' ? { type: spec, description: name } : { ...(spec || {}) };
  const typeKey = String(opts.type || 'string').toLowerCase();
  const typeNum = typeof opts.type === 'number' ? opts.type : OPTION_TYPES[typeKey];

  if (!typeNum) {
    throw new TypeError(`Unknown Discord command option type "${opts.type}" on option "${name}".`);
  }

  const compiled = {
    type: typeNum,
    name: String(name).toLowerCase(),
    description: String(opts.description || `Option ${name}`).slice(0, 100)
  };

  if (opts.required) compiled.required = true;
  if (opts.autocomplete) compiled.autocomplete = true;
  if (opts.min !== undefined) compiled.min_value = opts.min;
  if (opts.max !== undefined) compiled.max_value = opts.max;
  if (opts.minLength !== undefined) compiled.min_length = opts.minLength;
  if (opts.maxLength !== undefined) compiled.max_length = opts.maxLength;
  if (Array.isArray(opts.channelTypes)) compiled.channel_types = opts.channelTypes;

  if (Array.isArray(opts.choices) && opts.choices.length > 0) {
    compiled.choices = opts.choices.map((choice) => (
      typeof choice === 'object'
        ? { name: String(choice.name), value: choice.value }
        : { name: String(choice), value: choice }
    ));
  }

  return compiled;
}

function compileOptionsMap(optionsMap) {
  if (!optionsMap) return [];
  if (Array.isArray(optionsMap)) return optionsMap;
  return Object.entries(optionsMap).map(([name, spec]) => compileOption(name, spec));
}

/**
 * Declares a Discord Slash or Context-Menu Command concisely without nested SlashCommandBuilder chains.
 */
function defineCommand(spec) {
  if (!spec || !spec.name) {
    throw new TypeError('defineCommand() requires a "name".');
  }
  const kindKey = String(spec.type || 'chat').toLowerCase();
  const typeNum = typeof spec.type === 'number' ? spec.type : (COMMAND_TYPES[kindKey] || 1);
  const name = typeNum === 1 ? String(spec.name).toLowerCase() : String(spec.name);

  if (typeNum === 1 && !/^[\p{Ll}\p{Lm}\p{Lo}\p{N}_-]{1,32}$/u.test(name)) {
    throw new Error(`Invalid slash command name "${name}" (must be lowercase, 1-32 chars, no spaces).`);
  }

  const command = {
    _isDefinedCommand: true,
    name,
    type: typeNum,
    description: typeNum === 1 ? String(spec.description || `Command /${name}`).slice(0, 100) : undefined,
    options: spec.options || null,
    subcommands: spec.subcommands || null,
    permissions: Array.isArray(spec.permissions) ? spec.permissions : (spec.permissions ? [spec.permissions] : []),
    botPermissions: Array.isArray(spec.botPermissions) ? spec.botPermissions : (spec.botPermissions ? [spec.botPermissions] : []),
    cooldown: spec.cooldown ?? null,
    guildOnly: spec.guildOnly === true,
    ownerOnly: spec.ownerOnly === true,
    nsfw: spec.nsfw === true,
    defer: spec.defer ?? false,
    contexts: spec.contexts,
    integrationTypes: spec.integrationTypes,
    autocomplete: typeof spec.autocomplete === 'function' ? spec.autocomplete : null,
    run: typeof spec.run === 'function' ? spec.run : null,

    toJSON() {
      const json = {
        name: this.name,
        type: this.type
      };

      if (this.type === 1) {
        json.description = this.description;
        if (this.subcommands && typeof this.subcommands === 'object') {
          json.options = Object.entries(this.subcommands).map(([subName, subSpec]) => ({
            type: OPTION_TYPES.subcommand,
            name: String(subName).toLowerCase(),
            description: String(subSpec.description || `Subcommand ${subName}`).slice(0, 100),
            options: compileOptionsMap(subSpec.options)
          }));
        } else {
          const compiledOpts = compileOptionsMap(this.options);
          if (compiledOpts.length > 0) json.options = compiledOpts;
        }
      }

      if (this.permissions.length > 0) {
        json.default_member_permissions = combinePermissions(this.permissions).toString();
      }
      if (this.guildOnly) {
        json.dm_permission = false;
      }
      if (this.nsfw) {
        json.nsfw = true;
      }
      if (Array.isArray(this.contexts)) {
        json.contexts = this.contexts;
      }
      if (Array.isArray(this.integrationTypes)) {
        json.integration_types = this.integrationTypes;
      }

      return json;
    }
  };

  return command;
}

/**
 * Declares a Discord client event listener cleanly.
 */
function defineEvent(spec) {
  if (!spec || !spec.name || typeof spec.run !== 'function') {
    throw new TypeError('defineEvent() requires { name, run }.');
  }
  return {
    _isDefinedEvent: true,
    name: String(spec.name),
    once: Boolean(spec.once),
    run: spec.run
  };
}

/**
 * Extracts all declared option values from an interaction into a plain `{ [optionName]: value }` object with defaults.
 */
function extractOptions(interaction, optionsMap) {
  const args = {};
  if (!optionsMap || Array.isArray(optionsMap) || !interaction || !interaction.options) {
    return args;
  }

  const opts = interaction.options;
  for (const [name, rawSpec] of Object.entries(optionsMap)) {
    const spec = typeof rawSpec === 'string' ? { type: rawSpec } : (rawSpec || {});
    const typeKey = String(spec.type || 'string').toLowerCase();
    const key = String(name).toLowerCase();
    let val;

    if (typeKey === 'string' || typeKey === 'str') val = opts.getString?.(key);
    else if (typeKey === 'int' || typeKey === 'integer') val = opts.getInteger?.(key);
    else if (typeKey === 'number' || typeKey === 'float') val = opts.getNumber?.(key);
    else if (typeKey === 'bool' || typeKey === 'boolean') val = opts.getBoolean?.(key);
    else if (typeKey === 'user') val = opts.getUser?.(key);
    else if (typeKey === 'member') val = opts.getMember?.(key) ?? opts.getUser?.(key);
    else if (typeKey === 'channel') val = opts.getChannel?.(key);
    else if (typeKey === 'role') val = opts.getRole?.(key);
    else if (typeKey === 'mentionable') val = opts.getMentionable?.(key);
    else if (typeKey === 'attachment') val = opts.getAttachment?.(key);
    else val = opts.get?.(key)?.value;

    if (val === null || val === undefined) {
      args[name] = typeof spec.default === 'function' ? spec.default() : spec.default;
    } else {
      args[name] = val;
    }
  }

  return args;
}

/**
 * Zero-dependency Discord API v10 Slash Command REST Deployer with SHA-256 diff caching.
 */
async function deployCommands(options = {}) {
  const token = String(options.token || process.env.DISCORD_TOKEN || '').trim().replace(/^Bot\s+/i, '');
  const clientId = String(options.clientId || process.env.DISCORD_CLIENT_ID || '').trim();
  if (!token) throw new Error('deployCommands() requires "token" (or DISCORD_TOKEN env var).');
  if (!clientId) throw new Error('deployCommands() requires "clientId" (or DISCORD_CLIENT_ID env var).');

  const commands = options.clear
    ? []
    : (Array.isArray(options.commands) ? options.commands : []).map((cmd) =>
        typeof cmd.toJSON === 'function' ? cmd.toJSON() : (cmd.data && typeof cmd.data.toJSON === 'function' ? cmd.data.toJSON() : cmd)
      );

  const targets = Array.isArray(options.guildIds) && options.guildIds.length > 0
    ? options.guildIds.map((gid) => ({ scope: `guild:${gid}`, path: `/applications/${clientId}/guilds/${gid}/commands` }))
    : options.guildId
      ? [{ scope: `guild:${options.guildId}`, path: `/applications/${clientId}/guilds/${options.guildId}/commands` }]
      : [{ scope: 'global', path: `/applications/${clientId}/commands` }];

  const payloadHash = hash(JSON.stringify({ targets: targets.map((t) => t.scope), commands }));

  // Skip unchanged deployments when cacheFile is enabled
  if (options.cacheFile && !options.force) {
    try {
      if (fs.existsSync(options.cacheFile)) {
        const prev = JSON.parse(fs.readFileSync(options.cacheFile, 'utf8'));
        if (prev.hash === payloadHash) {
          return { skipped: true, reason: 'No command changes detected', count: commands.length, hash: payloadHash, deployed: [] };
        }
      }
    } catch {
      // Ignore corrupt cache file and redeploy
    }
  }

  const http = createHttpClient({
    baseUrl: options.apiBaseUrl || 'https://discord.com/api/v10',
    headers: {
      Authorization: `Bot ${token}`,
      'User-Agent': 'max-private-npm-package/2.0.0'
    },
    retries: options.retries ?? 3,
    fetch: options.fetch
  });

  const deployed = [];
  for (const target of targets) {
    const res = await http.put(target.path, commands);
    deployed.push({ scope: target.scope, count: Array.isArray(res.data) ? res.data.length : commands.length, commands: res.data });
  }

  if (options.cacheFile) {
    fs.mkdirSync(path.dirname(path.resolve(options.cacheFile)), { recursive: true });
    fs.writeFileSync(options.cacheFile, JSON.stringify({ hash: payloadHash, updatedAt: new Date().toISOString(), count: commands.length }, null, 2));
  }

  return { skipped: false, count: commands.length, hash: payloadHash, deployed };
}

async function importModuleFile(filePath) {
  if (filePath.endsWith('.mjs')) {
    const mod = await import(pathToFileURL(filePath).href);
    return mod.default || mod;
  }
  // Support reloading CommonJS modules cleanly
  delete require.cache[require.resolve(filePath)];
  const mod = require(filePath);
  return mod && mod.__esModule && mod.default ? mod.default : mod;
}

function collectFilesRecursive(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full));
    } else if (/\.(js|cjs|mjs)$/.test(entry.name) && !entry.name.startsWith('_') && !entry.name.endsWith('.test.js')) {
      results.push(full);
    }
  }
  return results.sort();
}

async function loadCommandsFromDir(dir) {
  const files = collectFilesRecursive(path.resolve(dir));
  const commands = [];
  for (const file of files) {
    const loaded = await importModuleFile(file);
    if (loaded && (loaded._isDefinedCommand || loaded.name || loaded.data)) {
      commands.push({ ...loaded, _filePath: file });
    }
  }
  return commands;
}

async function loadEventsFromDir(dir) {
  const files = collectFilesRecursive(path.resolve(dir));
  const events = [];
  for (const file of files) {
    const loaded = await importModuleFile(file);
    if (loaded && loaded.name && typeof loaded.run === 'function') {
      events.push({ ...loaded, _filePath: file });
    }
  }
  return events;
}

/**
 * Creates a full-featured, boilerplate-free Discord Bot Controller around any discord.js Client.
 */
function createBot(options = {}) {
  const client = options.client;
  if (!client || typeof client.on !== 'function') {
    throw new TypeError('createBot() requires a Discord Client instance (`{ client }`).');
  }

  const locale = options.locale === 'de' ? 'de' : 'en';
  const owners = new Set((options.owners || []).map(String));
  const botLog = options.logger || logger.child('BOT');
  const cooldowns = new CooldownManager({
    defaultDurationMs: options.defaultCooldown ?? 0,
    bypassIds: Array.from(owners)
  });
  const router = options.componentRouter || new ComponentRouter();
  const commandMap = new Map();
  const eventList = [];
  const errorWebhook = options.errorWebhook
    ? (typeof options.errorWebhook === 'string' ? createWebhookClient(options.errorWebhook) : options.errorWebhook)
    : null;
  let bot = null;

  function registerCommand(cmd) {
    const normalized = cmd._isDefinedCommand ? cmd : (cmd.data ? {
      name: cmd.data.name,
      toJSON: () => cmd.data.toJSON(),
      run: cmd.execute || cmd.run,
      autocomplete: cmd.autocomplete,
      cooldown: cmd.cooldown,
      permissions: cmd.permissions || [],
      botPermissions: cmd.botPermissions || [],
      guildOnly: Boolean(cmd.guildOnly),
      ownerOnly: Boolean(cmd.ownerOnly),
      defer: cmd.defer ?? false,
      _filePath: cmd._filePath
    } : defineCommand(cmd));

    commandMap.set(normalized.name, normalized);
    return bot;
  }

  function registerEvent(evt) {
    const normalized = evt._isDefinedEvent ? evt : defineEvent(evt);
    eventList.push(normalized);
    const wrapped = async (...args) => {
      try {
        await normalized.run(...args, { client, bot, logger: botLog });
      } catch (err) {
        botLog.error(`Event "${normalized.name}" failed: ${err.message}`, 'EVENT', { err });
        if (err && typeof err === 'object' && 'code' in err) {
          discordError.logFriendlyError(err.code, err, { locale });
        }
      }
    };
    if (normalized.once) client.once(normalized.name, wrapped);
    else client.on(normalized.name, wrapped);
    return bot;
  }

  function createContext(interaction, cmd, subcommandName, args) {
    return {
      interaction,
      client,
      bot,
      command: cmd,
      subcommand: subcommandName,
      args,
      user: interaction.user,
      member: interaction.member,
      guild: interaction.guild,
      channel: interaction.channel,
      logger: botLog,
      store: options.store || null,
      cache: options.cache || null,
      reply: (payload, opts) => smartReply(interaction, payload, opts),
      success: (msg, opts) => replySuccess(interaction, msg, { locale, ...opts }),
      error: (msg, opts) => replyError(interaction, msg, { locale, ...opts }),
      warn: (msg, opts) => replyWarn(interaction, msg, { locale, ...opts }),
      info: (msg, opts) => replyInfo(interaction, msg, { locale, ...opts }),
      defer: (ephemeral = false) => interaction.deferReply(ephemeral ? { flags: 64 } : {}),
      confirm: (msg, opts) => confirm(interaction, msg, { locale, ...opts }),
      paginate: (pages, opts) => paginate(interaction, pages, { locale, ...opts }),
      paginateItems: (items, opts) => paginateItems(interaction, items, { locale, ...opts }),
      promptModal: (spec) => promptModal(interaction, spec),
      selectPrompt: (spec) => selectPrompt(interaction, spec)
    };
  }

  async function handleInteraction(interaction) {
    try {
      // 1. Autocomplete
      if (typeof interaction.isAutocomplete === 'function' && interaction.isAutocomplete()) {
        const cmd = commandMap.get(interaction.commandName);
        if (cmd && typeof cmd.autocomplete === 'function') {
          await cmd.autocomplete({ interaction, client, bot, focused: interaction.options?.getFocused?.(true) });
        }
        return;
      }

      // 2. Buttons, Select Menus, Modals via ComponentRouter
      const isComponent = (typeof interaction.isButton === 'function' && interaction.isButton())
        || (typeof interaction.isAnySelectMenu === 'function' && interaction.isAnySelectMenu())
        || (typeof interaction.isModalSubmit === 'function' && interaction.isModalSubmit());

      if (isComponent) {
        await router.dispatch(interaction, { client, bot, logger: botLog });
        return;
      }

      // 3. Slash & Context Menu Commands
      const isCommand = (typeof interaction.isChatInputCommand === 'function' && interaction.isChatInputCommand())
        || (typeof interaction.isContextMenuCommand === 'function' && interaction.isContextMenuCommand());

      if (!isCommand) return;

      const cmd = commandMap.get(interaction.commandName);
      if (!cmd) return;

      const userId = interaction.user?.id;

      // Guard: Owner Only
      if (cmd.ownerOnly && !owners.has(String(userId))) {
        await replyError(interaction, locale === 'de'
          ? 'Dieser Befehl ist nur für Bot-Eigentümer verfügbar.'
          : 'This command is restricted to bot owners.', { locale, ephemeral: true });
        return;
      }

      // Guard: Guild Only
      if (cmd.guildOnly && !interaction.guildId && !interaction.guild) {
        await replyError(interaction, locale === 'de'
          ? 'Dieser Befehl kann nur auf einem Server verwendet werden.'
          : 'This command can only be used inside a server.', { locale, ephemeral: true });
        return;
      }

      // Guard: User Permissions
      if (cmd.permissions && cmd.permissions.length > 0 && interaction.memberPermissions) {
        const bitfield = interaction.memberPermissions.bitfield ?? interaction.memberPermissions;
        const missing = missingPermissions(bitfield, cmd.permissions);
        if (missing.length > 0) {
          await replyError(interaction, locale === 'de'
            ? `Dir fehlen folgende Berechtigungen: \`${missing.join('`, `')}\``
            : `You are missing required permissions: \`${missing.join('`, `')}\``, { locale, ephemeral: true });
          return;
        }
      }

      // Guard: Bot Permissions
      if (cmd.botPermissions && cmd.botPermissions.length > 0 && interaction.appPermissions) {
        const bitfield = interaction.appPermissions.bitfield ?? interaction.appPermissions;
        const missing = missingPermissions(bitfield, cmd.botPermissions);
        if (missing.length > 0) {
          await replyError(interaction, locale === 'de'
            ? `Mir fehlen folgende Bot-Berechtigungen: \`${missing.join('`, `')}\``
            : `I am missing required permissions: \`${missing.join('`, `')}\``, { locale, ephemeral: true });
          return;
        }
      }

      // Guard: Cooldown
      const cdDuration = cmd.cooldown ?? options.defaultCooldown;
      if (cdDuration) {
        const cdCheck = cooldowns.check(cmd.name, userId, { durationMs: cdDuration, locale });
        if (!cdCheck.allowed) {
          await replyWarn(interaction, locale === 'de'
            ? `Bitte warte noch **${cdCheck.retryAfterFormatted}**, bevor du \`/${cmd.name}\` erneut nutzt.`
            : `Please wait **${cdCheck.retryAfterFormatted}** before using \`/${cmd.name}\` again.`, { locale, ephemeral: true });
          return;
        }
      }

      // Auto-Defer
      if (cmd.defer === 'ephemeral' && typeof interaction.deferReply === 'function') {
        await interaction.deferReply({ flags: 64 });
      } else if (cmd.defer === true && typeof interaction.deferReply === 'function') {
        await interaction.deferReply();
      }

      // Subcommand resolution & option extraction
      let subcommandName = null;
      let runner = cmd.run;
      let optionSchema = cmd.options;

      if (cmd.subcommands && interaction.options && typeof interaction.options.getSubcommand === 'function') {
        subcommandName = interaction.options.getSubcommand(false);
        if (subcommandName && cmd.subcommands[subcommandName]) {
          const sub = cmd.subcommands[subcommandName];
          optionSchema = sub.options;
          if (typeof sub.run === 'function') runner = sub.run;
        }
      }

      const args = extractOptions(interaction, optionSchema);
      const ctx = createContext(interaction, cmd, subcommandName, args);

      if (typeof runner !== 'function') {
        throw new Error(`Command "/${cmd.name}" has no executable run() handler.`);
      }

      await runner(ctx);
    } catch (err) {
      const diag = (err && typeof err === 'object' && ('code' in err || 'rawError' in err))
        ? discordError.logFriendlyError(err.code ?? err.rawError?.code, err, { locale })
        : null;

      botLog.error(`Interaction error: ${err.message}`, 'COMMAND', { err });

      if (typeof options.onCommandError === 'function') {
        await options.onCommandError(err, interaction, diag);
      } else {
        try {
          const msg = locale === 'de'
            ? `Beim Ausführen ist ein Fehler aufgetreten${diag ? `: ${diag.meaning}` : '.'}`
            : `An error occurred while running this command${diag ? `: ${diag.meaning}` : '.'}`;
          await replyError(interaction, msg, { locale, ephemeral: true });
        } catch {
          // Interaction may already be expired
        }
      }

      if (errorWebhook) {
        errorWebhook.send({
          content: `⚠️ **Command Error** (\`${interaction.commandName || interaction.customId || 'unknown'}\`): ${err.message}`
        }, { wait: false }).catch(() => {});
      }
    }
  }

  // Register initial commands & events
  for (const cmd of options.commands || []) registerCommand(cmd);
  for (const evt of options.events || []) registerEvent(evt);

  const detachDiscordErrors = discordError.attachClient(client, { locale });
  client.on('interactionCreate', handleInteraction);

  bot = {
    client,
    commands: commandMap,
    router,
    cooldowns,
    logger: botLog,
    registerCommand,
    registerEvent,
    handleInteraction,

    async loadAll() {
      if (options.commandsDir) {
        const loadedCmds = await loadCommandsFromDir(options.commandsDir);
        for (const c of loadedCmds) registerCommand(c);
      }
      if (options.eventsDir) {
        const loadedEvts = await loadEventsFromDir(options.eventsDir);
        for (const e of loadedEvts) registerEvent(e);
      }
      botLog.info(`Loaded ${commandMap.size} command(s) and ${eventList.length} event(s).`, 'BOT');
      return bot;
    },

    async deploy(deployOpts = {}) {
      return deployCommands({
        commands: Array.from(commandMap.values()),
        ...(options.deployOptions || {}),
        ...deployOpts
      });
    },

    async reloadCommand(name) {
      const existing = commandMap.get(name);
      if (!existing || !existing._filePath) {
        throw new Error(`Command "${name}" cannot be reloaded (no source file path).`);
      }
      const reloaded = await importModuleFile(existing._filePath);
      registerCommand({ ...reloaded, _filePath: existing._filePath });
      return commandMap.get(name);
    },

    async start(token = process.env.DISCORD_TOKEN) {
      await bot.loadAll();

      if (options.autoDeploy) {
        const deployRes = await bot.deploy({ token });
        botLog.success(
          deployRes.skipped
            ? `Slash commands up-to-date (${deployRes.count} commands, skipped REST PUT).`
            : `Deployed ${deployRes.count} slash command(s).`,
          'DEPLOY'
        );
      }

      if (options.lifecycle !== false) {
        const life = createLifecycle({ logger: botLog }).installSignalHandlers();
        life.onShutdown('discord-client', async () => {
          bot.stop();
          if (typeof client.destroy === 'function') client.destroy();
        }, { priority: 10 });
      }

      if (typeof client.login === 'function') {
        await client.login(token);
      }
      return bot;
    },

    stop() {
      client.removeListener('interactionCreate', handleInteraction);
      detachDiscordErrors();
    }
  };

  return bot;
}

module.exports = {
  OPTION_TYPES,
  COMMAND_TYPES,
  defineCommand,
  defineEvent,
  extractOptions,
  deployCommands,
  loadCommandsFromDir,
  loadEventsFromDir,
  createBot
};
