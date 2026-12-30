'use strict';

const crypto = require('crypto');
const { parseDuration } = require('./time.js');
const { randomId } = require('./crypto-utils.js');
const { COLORS, timestamp } = require('./discord-utils.js');

/**
 * Cryptographically Fair (CSPRNG `crypto.randomInt`) Giveaway & Weighted Raffle Manager.
 */

function createMemoryAdapter() {
  const map = new Map();
  return {
    get(k, d) { return map.has(k) ? structuredClone(map.get(k)) : d; },
    set(k, v) { map.set(k, structuredClone(v)); }
  };
}

/**
 * Picks up to `count` unique winners fairly using CSPRNG `crypto.randomInt` (supports per-user ticket weights).
 */
function pickWeightedWinners(entriesMap, count, excludeSet = new Set()) {
  const pool = Object.entries(entriesMap || {})
    .filter(([uid, weight]) => !excludeSet.has(uid) && Number(weight) > 0)
    .map(([uid, weight]) => ({ uid, weight: Math.max(1, Math.floor(Number(weight))) }));

  const winners = [];
  const targetCount = Math.min(Math.max(0, Math.floor(count)), pool.length);

  for (let i = 0; i < targetCount; i += 1) {
    const totalWeight = pool.reduce((sum, item) => sum + item.weight, 0);
    let ticket = crypto.randomInt(0, totalWeight);
    let chosenIdx = 0;
    for (let j = 0; j < pool.length; j += 1) {
      ticket -= pool[j].weight;
      if (ticket < 0) {
        chosenIdx = j;
        break;
      }
    }
    winners.push(pool[chosenIdx].uid);
    pool.splice(chosenIdx, 1);
  }

  return winners;
}

class GiveawayManager {
  constructor(options = {}) {
    this._adapter = options.store || createMemoryAdapter();
    this._key = options.namespace || 'giveaways';
  }

  _loadAll() {
    return this._adapter.get(this._key, {}) || {};
  }

  _saveAll(all) {
    this._adapter.set(this._key, all);
  }

  create(spec) {
    if (!spec || !spec.prize) {
      throw new TypeError('GiveawayManager.create() requires at least { prize }.');
    }
    const now = spec.now ?? Date.now();
    const durationMs = parseDuration(spec.duration ?? spec.durationMs ?? '24h');
    const id = spec.id || randomId(12);
    const all = this._loadAll();

    const giveaway = {
      id,
      guildId: spec.guildId ? String(spec.guildId) : null,
      channelId: spec.channelId ? String(spec.channelId) : null,
      messageId: spec.messageId ? String(spec.messageId) : null,
      hostId: spec.hostId ? String(spec.hostId) : null,
      prize: String(spec.prize),
      description: spec.description ? String(spec.description) : null,
      winnerCount: Math.max(1, Math.floor(Number(spec.winnerCount ?? 1))),
      createdAtMs: now,
      endsAtMs: now + durationMs,
      ended: false,
      entries: {},
      winners: [],
      requirements: spec.requirements || null
    };

    all[id] = giveaway;
    this._saveAll(all);
    return giveaway;
  }

  get(id) {
    return this._loadAll()[String(id)] || null;
  }

  enter(id, userId, options = {}) {
    const all = this._loadAll();
    const g = all[String(id)];
    if (!g) return { ok: false, error: 'Giveaway not found' };
    if (g.ended) return { ok: false, error: 'Giveaway has already ended' };
    const uid = String(userId);
    const weight = Math.max(1, Math.floor(Number(options.weight ?? 1)));
    const alreadyEntered = Boolean(g.entries[uid]);
    g.entries[uid] = weight;
    this._saveAll(all);
    return { ok: true, alreadyEntered, weight, totalEntries: Object.keys(g.entries).length };
  }

  leave(id, userId) {
    const all = this._loadAll();
    const g = all[String(id)];
    if (!g || g.ended) return false;
    const existed = Boolean(g.entries[String(userId)]);
    delete g.entries[String(userId)];
    this._saveAll(all);
    return existed;
  }

  end(id, now = Date.now()) {
    const all = this._loadAll();
    const g = all[String(id)];
    if (!g) return null;
    if (g.ended) return g;

    g.ended = true;
    g.endedAtMs = now;
    g.winners = pickWeightedWinners(g.entries, g.winnerCount);
    this._saveAll(all);
    return g;
  }

  reroll(id, options = {}) {
    const all = this._loadAll();
    const g = all[String(id)];
    if (!g) return null;
    const count = Math.max(1, Math.floor(Number(options.count ?? g.winnerCount)));
    const exclude = options.excludePrevious !== false ? new Set(g.winners || []) : new Set();
    const nextWinners = pickWeightedWinners(g.entries, count, exclude);
    g.winners = nextWinners;
    this._saveAll(all);
    return { giveaway: g, winners: nextWinners };
  }

  getDue(now = Date.now()) {
    return Object.values(this._loadAll()).filter((g) => !g.ended && g.endsAtMs <= now);
  }

  list(filter = {}) {
    return Object.values(this._loadAll()).filter((g) => {
      if (filter.guildId && g.guildId !== String(filter.guildId)) return false;
      if (filter.activeOnly && g.ended) return false;
      return true;
    });
  }

  delete(id) {
    const all = this._loadAll();
    if (!all[String(id)]) return false;
    delete all[String(id)];
    this._saveAll(all);
    return true;
  }
}

function formatGiveawayEmbed(giveaway, options = {}) {
  const de = options.locale === 'de';
  const entryCount = Object.keys(giveaway.entries || {}).length;
  const endsLabel = timestamp(giveaway.endsAtMs, 'R');
  const winnersText = giveaway.winners && giveaway.winners.length > 0
    ? giveaway.winners.map((id) => `<@${id}>`).join(', ')
    : (de ? 'Keine Teilnehmer' : 'No valid entries');

  return {
    title: `🎉 ${giveaway.prize}`,
    description: giveaway.ended
      ? (de ? `**Gewinner:** ${winnersText}\n**Teilnehmer:** ${entryCount}` : `**Winner(s):** ${winnersText}\n**Entries:** ${entryCount}`)
      : `${giveaway.description ? `${giveaway.description}\n\n` : ''}${de ? `Endet ${endsLabel} · **${giveaway.winnerCount}** Gewinner · **${entryCount}** Teilnehmer` : `Ends ${endsLabel} · **${giveaway.winnerCount}** winner(s) · **${entryCount}** entries`}`,
    color: giveaway.ended ? COLORS.Green : COLORS.Blurple,
    footer: { text: `Giveaway ID: ${giveaway.id}` },
    timestamp: new Date(giveaway.endsAtMs).toISOString()
  };
}

module.exports = {
  GiveawayManager,
  createGiveawayManager: (opts) => new GiveawayManager(opts),
  pickWeightedWinners,
  formatGiveawayEmbed
};
