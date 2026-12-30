export interface ModCase {
  id: number;
  guildId: string;
  type: string;
  targetId: string;
  moderatorId: string;
  reason: string;
  createdAt: string;
  createdAtMs: number;
  durationMs: number | null;
  expiresAtMs: number | null;
  active: boolean;
  revokedAt: string | null;
  revokedBy: string | null;
  revokeReason: string | null;
  meta: Record<string, unknown> | null;
}

export interface EscalationRule {
  warns: number;
  action: string;
  duration?: number | string;
  durationMs?: number;
  reason?: string;
}

export class ModCaseManager {
  constructor(options?: { store?: { get(k: string, d?: any): any; set(k: string, v: any): any }; namespace?: string; escalation?: EscalationRule[] });
  addCase(spec: { guildId: string; type: string; targetId: string; moderatorId?: string; reason?: string; duration?: number | string; durationMs?: number; meta?: Record<string, unknown>; now?: number }): {
    case: ModCase;
    triggeredEscalation: { warnCount: number; action: string; durationMs: number | null; reason: string } | null;
  };
  getCase(guildId: string, caseId: number): ModCase | null;
  editReason(guildId: string, caseId: number, newReason: string): ModCase | null;
  revokeCase(guildId: string, caseId: number, moderatorId?: string, reason?: string): ModCase | null;
  getUserHistory(guildId: string, targetId: string, opts?: { type?: string; activeOnly?: boolean }): ModCase[];
  getExpiredPunishments(guildId: string, now?: number): ModCase[];
  getStats(guildId: string): { totalCases: number; activeCases: number; byType: Record<string, number> };
}

export interface ContentFilterOptions {
  blockInvites?: boolean;
  allowedInviteCodes?: string[];
  blockedDomains?: string[];
  blockedWords?: string[];
  blockedPatterns?: RegExp[];
  maxMentions?: number;
  maxCapsRatio?: number;
  minCapsLength?: number;
  maxZalgoMarks?: number;
  duplicateLimit?: number;
  duplicateWindowMs?: number | string;
}

export class ContentFilter {
  constructor(options?: ContentFilterOptions);
  check(content: string, context?: { userId?: string; now?: number }): { flagged: boolean; score: number; violations: Array<{ rule: string; detail: string; weight: number }> };
}

export function createModCaseManager(options?: ConstructorParameters<typeof ModCaseManager>[0]): ModCaseManager;
export function createContentFilter(options?: ContentFilterOptions): ContentFilter;
export function normalizeForFilter(text: string): string;

declare const moderation: {
  ModCaseManager: typeof ModCaseManager;
  ContentFilter: typeof ContentFilter;
  createModCaseManager: typeof createModCaseManager;
  createContentFilter: typeof createContentFilter;
  normalizeForFilter: typeof normalizeForFilter;
};
export default moderation;
