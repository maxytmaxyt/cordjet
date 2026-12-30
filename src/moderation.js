'use strict';

const { parseDuration } = require('./time.js');

/**
 * Moderation Case Ledger (auto-incrementing cases, warn escalation, temp-punishment expiry)
 * + Zero-Dependency AutoMod ContentFilter (invites, blocked domains, caps, mentions, zalgo, spam).
 */

function createMemoryAdapter() {
  const map = new Map();
  return {
    get(k, d) { return map.has(k) ? structuredClone(map.get(k)) : d; },
    set(k, v) { map.set(k, structuredClone(v)); }
  };
}

const INVITE_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]+)/gi;
const URL_REGEX = /https?:\/\/([a-z0-9.-]+\.[a-z]{2,})(?:\/[^\s]*)?/gi;
const MENTION_REGEX = /<@!?&?\d{17,20}>|@(?:everyone|here)/g;
const ZALGO_REGEX = /[\u0300-\u036f\u0483-\u0489\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g;

function normalizeForFilter(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');
}

class ModCaseManager {
  constructor(options = {}) {
    this._adapter = options.store || createMemoryAdapter();
    this._namespace = options.namespace || 'moderation';
    // e.g. [{ warns: 3, action: 'timeout', duration: '1h' }, { warns: 5, action: 'ban' }]
    this._escalation = Array.isArray(options.escalation)
      ? options.escalation.slice().sort((a, b) => a.warns - b.warns)
      : [];
  }

  _key(guildId) {
    return `${this._namespace}.${guildId}`;
  }

  _load(guildId) {
    return this._adapter.get(this._key(guildId), { nextId: 1, cases: [] });
  }

  _save(guildId, data) {
    this._adapter.set(this._key(guildId), data);
  }

  addCase(spec) {
    if (!spec || !spec.guildId || !spec.type || !spec.targetId) {
      throw new TypeError('addCase requires { guildId, type, targetId }.');
    }
    const now = spec.now ?? Date.now();
    const data = this._load(spec.guildId);
    const durationMs = spec.duration !== undefined
      ? parseDuration(spec.duration)
      : (typeof spec.durationMs === 'number' ? spec.durationMs : null);

    const record = {
      id: data.nextId,
      guildId: String(spec.guildId),
      type: String(spec.type).toLowerCase(),
      targetId: String(spec.targetId),
      moderatorId: String(spec.moderatorId || 'system'),
      reason: String(spec.reason || 'No reason provided'),
      createdAt: new Date(now).toISOString(),
      createdAtMs: now,
      durationMs,
      expiresAtMs: durationMs && durationMs > 0 ? now + durationMs : null,
      active: true,
      revokedAt: null,
      revokedBy: null,
      revokeReason: null,
      meta: spec.meta || null
    };

    data.nextId += 1;
    data.cases.push(record);
    this._save(spec.guildId, data);

    let triggeredEscalation = null;
    if (record.type === 'warn' && this._escalation.length > 0) {
      const activeWarns = data.cases.filter((c) => c.targetId === record.targetId && c.type === 'warn' && c.active).length;
      const match = this._escalation.find((rule) => rule.warns === activeWarns);
      if (match) {
        triggeredEscalation = {
          warnCount: activeWarns,
          action: match.action,
          durationMs: match.duration ? parseDuration(match.duration) : (match.durationMs || null),
          reason: match.reason || `Auto-escalation after ${activeWarns} active warning(s)`
        };
      }
    }

    return { case: record, triggeredEscalation };
  }

  getCase(guildId, caseId) {
    const data = this._load(guildId);
    return data.cases.find((c) => c.id === Number(caseId)) || null;
  }

  editReason(guildId, caseId, newReason) {
    const data = this._load(guildId);
    const entry = data.cases.find((c) => c.id === Number(caseId));
    if (!entry) return null;
    entry.reason = String(newReason);
    entry.updatedAt = new Date().toISOString();
    this._save(guildId, data);
    return entry;
  }

  revokeCase(guildId, caseId, moderatorId = 'system', reason = 'Revoked') {
    const data = this._load(guildId);
    const entry = data.cases.find((c) => c.id === Number(caseId));
    if (!entry) return null;
    entry.active = false;
    entry.revokedAt = new Date().toISOString();
    entry.revokedBy = String(moderatorId);
    entry.revokeReason = String(reason);
    this._save(guildId, data);
    return entry;
  }

  getUserHistory(guildId, targetId, opts = {}) {
    const data = this._load(guildId);
    return data.cases.filter((c) => {
      if (c.targetId !== String(targetId)) return false;
      if (opts.type && c.type !== String(opts.type).toLowerCase()) return false;
      if (opts.activeOnly && !c.active) return false;
      return true;
    });
  }

  getExpiredPunishments(guildId, now = Date.now()) {
    const data = this._load(guildId);
    return data.cases.filter((c) => c.active && c.expiresAtMs !== null && c.expiresAtMs <= now);
  }

  getStats(guildId) {
    const data = this._load(guildId);
    const byType = {};
    for (const c of data.cases) {
      byType[c.type] = (byType[c.type] || 0) + 1;
    }
    return {
      totalCases: data.cases.length,
      activeCases: data.cases.filter((c) => c.active).length,
      byType
    };
  }
}

class ContentFilter {
  constructor(options = {}) {
    this._blockInvites = options.blockInvites === true;
    this._allowedInviteCodes = new Set((options.allowedInviteCodes || []).map((c) => c.toLowerCase()));
    this._blockedDomains = new Set((options.blockedDomains || []).map((d) => d.toLowerCase()));
    this._blockedWords = (options.blockedWords || []).map((w) => normalizeForFilter(w)).filter(Boolean);
    this._blockedPatterns = Array.isArray(options.blockedPatterns) ? options.blockedPatterns : [];
    this._maxMentions = options.maxMentions ?? 0;
    this._maxCapsRatio = options.maxCapsRatio ?? 0; // e.g. 0.75
    this._minCapsLength = options.minCapsLength ?? 10;
    this._maxZalgoMarks = options.maxZalgoMarks ?? 0;
    this._duplicateLimit = options.duplicateLimit ?? 0;
    this._duplicateWindowMs = parseDuration(options.duplicateWindowMs ?? '15s');
    this._recentByUser = new Map();
  }

  check(content, context = {}) {
    const text = String(content || '');
    const violations = [];

    if (this._blockInvites) {
      INVITE_REGEX.lastIndex = 0;
      let m;
      while ((m = INVITE_REGEX.exec(text)) !== null) {
        if (!this._allowedInviteCodes.has(m[1].toLowerCase())) {
          violations.push({ rule: 'discord_invite', detail: `Disallowed invite code "${m[1]}"`, weight: 3 });
          break;
        }
      }
    }

    if (this._blockedDomains.size > 0) {
      URL_REGEX.lastIndex = 0;
      let m;
      while ((m = URL_REGEX.exec(text)) !== null) {
        const domain = m[1].toLowerCase();
        for (const blocked of this._blockedDomains) {
          if (domain === blocked || domain.endsWith(`.${blocked}`)) {
            violations.push({ rule: 'blocked_domain', detail: `Blocked domain "${domain}"`, weight: 4 });
            break;
          }
        }
      }
    }

    if (this._blockedWords.length > 0) {
      const normalized = normalizeForFilter(text);
      for (const word of this._blockedWords) {
        const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(normalized)) {
          violations.push({ rule: 'blocked_word', detail: `Matched blocked word`, weight: 2 });
          break;
        }
      }
    }

    for (const pattern of this._blockedPatterns) {
      if (pattern.test(text)) {
        violations.push({ rule: 'blocked_pattern', detail: `Matched custom pattern ${pattern}`, weight: 3 });
        break;
      }
    }

    if (this._maxMentions > 0) {
      const mentions = text.match(MENTION_REGEX) || [];
      if (mentions.length > this._maxMentions) {
        violations.push({ rule: 'mass_mentions', detail: `${mentions.length} mentions (max ${this._maxMentions})`, weight: 3 });
      }
    }

    if (this._maxCapsRatio > 0 && text.length >= this._minCapsLength) {
      const letters = text.match(/[A-Za-zÄÖÜäöüß]/g) || [];
      if (letters.length >= this._minCapsLength) {
        const uppers = letters.filter((ch) => ch === ch.toUpperCase() && ch !== ch.toLowerCase()).length;
        const ratio = uppers / letters.length;
        if (ratio >= this._maxCapsRatio) {
          violations.push({ rule: 'excessive_caps', detail: `${Math.round(ratio * 100)}% uppercase`, weight: 1 });
        }
      }
    }

    if (this._maxZalgoMarks > 0) {
      const marks = (text.match(ZALGO_REGEX) || []).length;
      if (marks > this._maxZalgoMarks) {
        violations.push({ rule: 'zalgo', detail: `${marks} combining diacritics`, weight: 2 });
      }
    }

    if (this._duplicateLimit > 0 && context.userId) {
      const now = context.now ?? Date.now();
      const key = String(context.userId);
      const history = (this._recentByUser.get(key) || []).filter((e) => now - e.ts <= this._duplicateWindowMs);
      const trimmed = text.trim().toLowerCase();
      history.push({ text: trimmed, ts: now });
      this._recentByUser.set(key, history);
      const dupCount = history.filter((e) => e.text === trimmed && trimmed.length > 0).length;
      if (dupCount >= this._duplicateLimit) {
        violations.push({ rule: 'duplicate_spam', detail: `Repeated message ${dupCount} times`, weight: 3 });
      }
    }

    const score = violations.reduce((sum, v) => sum + v.weight, 0);
    return {
      flagged: violations.length > 0,
      score,
      violations
    };
  }
}

module.exports = {
  ModCaseManager,
  ContentFilter,
  createModCaseManager: (opts) => new ModCaseManager(opts),
  createContentFilter: (opts) => new ContentFilter(opts),
  normalizeForFilter
};
