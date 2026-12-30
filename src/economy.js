'use strict';

const { parseDuration } = require('./time.js');

/**
 * Zero-dependency Discord Bot Economy, Shop/Inventory & XP/Leveling Engine.
 * Works out-of-the-box in memory or persisted via cordjet's atomic `JsonStore`.
 */

function createMemoryAdapter() {
  const data = new Map();
  return {
    get(key, def) {
      return data.has(key) ? structuredClone(data.get(key)) : def;
    },
    set(key, value) {
      data.set(key, structuredClone(value));
    }
  };
}

function createEconomy(options = {}) {
  const adapter = options.store || createMemoryAdapter();
  const prefix = options.namespace || 'economy';
  const currency = options.currency || 'Coins';
  const symbol = options.symbol || '🪙';
  const startingBalance = Math.max(0, Number(options.startingBalance ?? 0));
  const maxBalance = options.maxBalance ?? Number.MAX_SAFE_INTEGER;
  const dailyAmount = options.dailyAmount ?? 250;
  const dailyCooldownMs = parseDuration(options.dailyCooldownMs ?? '24h');
  const streakBonusPerDay = options.streakBonusPerDay ?? 25;
  const maxStreakBonus = options.maxStreakBonus ?? 500;

  const guildKey = (guildId) => `${prefix}.${guildId}`;

  function loadGuild(guildId) {
    return adapter.get(guildKey(guildId), {}) || {};
  }

  function saveGuild(guildId, guildData) {
    adapter.set(guildKey(guildId), guildData);
  }

  function ensureUser(guildData, userId) {
    const id = String(userId);
    if (!guildData[id]) {
      guildData[id] = {
        wallet: startingBalance,
        bank: 0,
        dailyLastAt: 0,
        dailyStreak: 0,
        inventory: {}
      };
    }
    return guildData[id];
  }

  function toBalanceView(u) {
    return {
      wallet: u.wallet,
      bank: u.bank,
      total: u.wallet + u.bank,
      currency,
      symbol,
      dailyStreak: u.dailyStreak || 0
    };
  }

  function getBalance(guildId, userId) {
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    return toBalanceView(u);
  }

  function add(guildId, userId, amount, target = 'wallet') {
    const delta = Math.floor(Number(amount));
    if (!Number.isFinite(delta) || delta < 0) {
      throw new RangeError('Amount to add must be a non-negative integer.');
    }
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    const bucket = target === 'bank' ? 'bank' : 'wallet';
    u[bucket] = Math.min(maxBalance, u[bucket] + delta);
    saveGuild(guildId, guild);
    return toBalanceView(u);
  }

  function subtract(guildId, userId, amount, target = 'wallet') {
    const delta = Math.floor(Number(amount));
    if (!Number.isFinite(delta) || delta < 0) {
      throw new RangeError('Amount to subtract must be a non-negative integer.');
    }
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    const bucket = target === 'bank' ? 'bank' : 'wallet';
    if (u[bucket] < delta) {
      return { ok: false, error: 'Insufficient funds', balance: toBalanceView(u) };
    }
    u[bucket] -= delta;
    saveGuild(guildId, guild);
    return { ok: true, balance: toBalanceView(u) };
  }

  function deposit(guildId, userId, amountOrAll) {
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    const amt = amountOrAll === 'all' ? u.wallet : Math.floor(Number(amountOrAll));
    if (!Number.isFinite(amt) || amt <= 0 || amt > u.wallet) {
      return { ok: false, error: 'Invalid deposit amount', balance: toBalanceView(u) };
    }
    u.wallet -= amt;
    u.bank = Math.min(maxBalance, u.bank + amt);
    saveGuild(guildId, guild);
    return { ok: true, moved: amt, balance: toBalanceView(u) };
  }

  function withdraw(guildId, userId, amountOrAll) {
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    const amt = amountOrAll === 'all' ? u.bank : Math.floor(Number(amountOrAll));
    if (!Number.isFinite(amt) || amt <= 0 || amt > u.bank) {
      return { ok: false, error: 'Invalid withdraw amount', balance: toBalanceView(u) };
    }
    u.bank -= amt;
    u.wallet = Math.min(maxBalance, u.wallet + amt);
    saveGuild(guildId, guild);
    return { ok: true, moved: amt, balance: toBalanceView(u) };
  }

  function transfer(guildId, fromId, toId, amount, opts = {}) {
    if (String(fromId) === String(toId)) {
      return { ok: false, error: 'Cannot transfer to yourself' };
    }
    const amt = Math.floor(Number(amount));
    if (!Number.isFinite(amt) || amt <= 0) {
      return { ok: false, error: 'Transfer amount must be positive' };
    }
    const taxRate = Math.max(0, Math.min(0.9, Number(opts.taxRate || 0)));
    const tax = Math.floor(amt * taxRate);
    const netAmount = amt - tax;

    const guild = loadGuild(guildId);
    const sender = ensureUser(guild, fromId);
    const receiver = ensureUser(guild, toId);
    if (sender.wallet < amt) {
      return { ok: false, error: 'Insufficient wallet balance', balance: toBalanceView(sender) };
    }

    sender.wallet -= amt;
    receiver.wallet = Math.min(maxBalance, receiver.wallet + netAmount);
    saveGuild(guildId, guild);

    return {
      ok: true,
      sent: amt,
      tax,
      received: netAmount,
      senderBalance: toBalanceView(sender),
      receiverBalance: toBalanceView(receiver)
    };
  }

  function claimDaily(guildId, userId, now = Date.now()) {
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    const elapsed = now - (u.dailyLastAt || 0);

    if (u.dailyLastAt && elapsed < dailyCooldownMs) {
      return {
        ok: false,
        remainingMs: dailyCooldownMs - elapsed,
        streak: u.dailyStreak || 0,
        balance: toBalanceView(u)
      };
    }

    // Maintain streak if claimed within 2x cooldown window
    if (u.dailyLastAt && elapsed <= dailyCooldownMs * 2) {
      u.dailyStreak = (u.dailyStreak || 0) + 1;
    } else {
      u.dailyStreak = 1;
    }

    const bonus = Math.min(maxStreakBonus, Math.max(0, u.dailyStreak - 1) * streakBonusPerDay);
    const reward = dailyAmount + bonus;
    u.wallet = Math.min(maxBalance, u.wallet + reward);
    u.dailyLastAt = now;
    saveGuild(guildId, guild);

    return {
      ok: true,
      reward,
      baseReward: dailyAmount,
      streakBonus: bonus,
      streak: u.dailyStreak,
      balance: toBalanceView(u)
    };
  }

  function addItem(guildId, userId, itemId, quantity = 1) {
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(qty) || qty <= 0) throw new RangeError('Quantity must be > 0.');
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    u.inventory = u.inventory || {};
    u.inventory[itemId] = (u.inventory[itemId] || 0) + qty;
    saveGuild(guildId, guild);
    return { ...u.inventory };
  }

  function removeItem(guildId, userId, itemId, quantity = 1) {
    const qty = Math.floor(Number(quantity));
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    const current = (u.inventory && u.inventory[itemId]) || 0;
    if (current < qty) return { ok: false, error: 'Insufficient item quantity' };
    if (current === qty) delete u.inventory[itemId];
    else u.inventory[itemId] = current - qty;
    saveGuild(guildId, guild);
    return { ok: true, inventory: { ...u.inventory } };
  }

  function buyItem(guildId, userId, itemSpec, quantity = 1) {
    const qty = Math.floor(Number(quantity));
    const totalCost = Math.floor(Number(itemSpec.price)) * qty;
    if (!itemSpec || !itemSpec.id || !Number.isFinite(totalCost) || totalCost < 0 || qty <= 0) {
      throw new TypeError('buyItem requires { id, price } and positive quantity.');
    }
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    if (u.wallet < totalCost) {
      return { ok: false, error: 'Insufficient funds', required: totalCost, balance: toBalanceView(u) };
    }
    u.wallet -= totalCost;
    u.inventory = u.inventory || {};
    u.inventory[itemSpec.id] = (u.inventory[itemSpec.id] || 0) + qty;
    saveGuild(guildId, guild);
    return { ok: true, itemId: itemSpec.id, quantity: qty, spent: totalCost, balance: toBalanceView(u), inventory: { ...u.inventory } };
  }

  function getInventory(guildId, userId) {
    const guild = loadGuild(guildId);
    const u = ensureUser(guild, userId);
    return { ...(u.inventory || {}) };
  }

  function getLeaderboard(guildId, opts = {}) {
    const by = opts.by || 'total';
    const limit = opts.limit ?? 10;
    const offset = opts.offset ?? 0;
    const guild = loadGuild(guildId);

    const rows = Object.entries(guild)
      .map(([userId, u]) => ({
        userId,
        wallet: u.wallet || 0,
        bank: u.bank || 0,
        total: (u.wallet || 0) + (u.bank || 0)
      }))
      .sort((a, b) => b[by] - a[by]);

    return rows.slice(offset, offset + limit).map((row, idx) => ({
      rank: offset + idx + 1,
      ...row
    }));
  }

  function getRank(guildId, userId, by = 'total') {
    const guild = loadGuild(guildId);
    const sorted = Object.entries(guild)
      .map(([id, u]) => ({ id, score: by === 'wallet' ? (u.wallet || 0) : by === 'bank' ? (u.bank || 0) : ((u.wallet || 0) + (u.bank || 0)) }))
      .sort((a, b) => b.score - a.score);
    const idx = sorted.findIndex((x) => x.id === String(userId));
    return idx === -1 ? null : idx + 1;
  }

  return {
    getBalance,
    add,
    subtract,
    deposit,
    withdraw,
    transfer,
    claimDaily,
    addItem,
    removeItem,
    buyItem,
    getInventory,
    getLeaderboard,
    getRank
  };
}

// --- XP & Leveling Engine ---

function defaultXpForLevel(level) {
  const lvl = Math.max(0, Math.floor(Number(level) || 0));
  return Math.floor(5 * (lvl ** 2) + 50 * lvl + 100);
}

function createLeveling(options = {}) {
  const adapter = options.store || createMemoryAdapter();
  const prefix = options.namespace || 'levels';
  const xpForLevel = typeof options.xpForLevel === 'function' ? options.xpForLevel : defaultXpForLevel;
  const cooldownMs = parseDuration(options.cooldownMs ?? '60s');
  const minXp = options.minXp ?? 15;
  const maxXp = options.maxXp ?? 25;
  const roleRewards = options.roleRewards || {}; // { [level]: roleId | roleId[] }

  const guildKey = (guildId) => `${prefix}.${guildId}`;

  function computeLevelStats(totalXp) {
    let level = 0;
    let remaining = Math.max(0, Math.floor(Number(totalXp) || 0));
    while (true) {
      const needed = Math.floor(Number(xpForLevel(level)));
      if (!Number.isFinite(needed) || needed <= 0 || remaining < needed) break;
      remaining -= needed;
      level += 1;
    }
    const requiredXp = Math.max(1, Math.floor(Number(xpForLevel(level)) || 1));
    const percent = Number(((remaining / requiredXp) * 100).toFixed(1));
    const filled = Math.min(12, Math.max(0, Math.round((percent / 100) * 12)));
    const progressBar = '█'.repeat(filled) + '░'.repeat(12 - filled);
    return { level, totalXp: Math.max(0, Math.floor(Number(totalXp) || 0)), currentXp: remaining, requiredXp, percent, progressBar };
  }

  function getProfile(guildId, userId) {
    const guild = adapter.get(guildKey(guildId), {}) || {};
    const entry = guild[String(userId)] || { xp: 0, messages: 0, lastAwardAt: 0 };
    return {
      userId: String(userId),
      messages: entry.messages || 0,
      ...computeLevelStats(entry.xp)
    };
  }

  function awardXp(guildId, userId, amount, opts = {}) {
    const now = opts.now ?? Date.now();
    const guild = adapter.get(guildKey(guildId), {}) || {};
    const id = String(userId);
    const entry = guild[id] || { xp: 0, messages: 0, lastAwardAt: 0 };

    if (!opts.ignoreCooldown && entry.lastAwardAt && now - entry.lastAwardAt < cooldownMs) {
      return {
        awarded: false,
        cooldownRemainingMs: cooldownMs - (now - entry.lastAwardAt),
        leveledUp: false,
        ...computeLevelStats(entry.xp)
      };
    }

    const before = computeLevelStats(entry.xp);
    const gained = typeof amount === 'number'
      ? Math.max(0, Math.floor(amount))
      : Math.floor(minXp + Math.random() * (maxXp - minXp + 1));

    entry.xp += gained;
    entry.messages = (entry.messages || 0) + 1;
    entry.lastAwardAt = now;
    guild[id] = entry;
    adapter.set(guildKey(guildId), guild);

    const after = computeLevelStats(entry.xp);
    const leveledUp = after.level > before.level;
    const rewardRoles = [];
    if (leveledUp) {
      for (let lvl = before.level + 1; lvl <= after.level; lvl += 1) {
        const reward = roleRewards[lvl];
        if (reward) {
          if (Array.isArray(reward)) rewardRoles.push(...reward);
          else rewardRoles.push(reward);
        }
      }
    }

    return {
      awarded: true,
      gained,
      leveledUp,
      oldLevel: before.level,
      newLevel: after.level,
      rewardRoles,
      ...after
    };
  }

  function setXp(guildId, userId, totalXp) {
    const guild = adapter.get(guildKey(guildId), {}) || {};
    const id = String(userId);
    const entry = guild[id] || { xp: 0, messages: 0, lastAwardAt: 0 };
    entry.xp = Math.max(0, Math.floor(Number(totalXp) || 0));
    guild[id] = entry;
    adapter.set(guildKey(guildId), guild);
    return computeLevelStats(entry.xp);
  }

  function getLeaderboard(guildId, opts = {}) {
    const limit = opts.limit ?? 10;
    const offset = opts.offset ?? 0;
    const guild = adapter.get(guildKey(guildId), {}) || {};
    return Object.entries(guild)
      .map(([userId, entry]) => ({ userId, messages: entry.messages || 0, ...computeLevelStats(entry.xp) }))
      .sort((a, b) => b.totalXp - a.totalXp)
      .slice(offset, offset + limit)
      .map((row, idx) => ({ rank: offset + idx + 1, ...row }));
  }

  function getRank(guildId, userId) {
    const guild = adapter.get(guildKey(guildId), {}) || {};
    const sorted = Object.entries(guild).sort(([, a], [, b]) => (b.xp || 0) - (a.xp || 0));
    const idx = sorted.findIndex(([id]) => id === String(userId));
    return idx === -1 ? null : idx + 1;
  }

  return {
    xpForLevel,
    computeLevelStats,
    getProfile,
    awardXp,
    setXp,
    getLeaderboard,
    getRank
  };
}

module.exports = {
  createEconomy,
  createLeveling,
  defaultXpForLevel
};
