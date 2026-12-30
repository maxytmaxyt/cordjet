export interface GiveawayRecord {
  id: string;
  guildId: string | null;
  channelId: string | null;
  messageId: string | null;
  hostId: string | null;
  prize: string;
  description: string | null;
  winnerCount: number;
  createdAtMs: number;
  endsAtMs: number;
  ended: boolean;
  endedAtMs?: number;
  entries: Record<string, number>;
  winners: string[];
  requirements: Record<string, unknown> | null;
}

export class GiveawayManager {
  constructor(options?: { store?: { get(k: string, d?: any): any; set(k: string, v: any): any }; namespace?: string });
  create(spec: { id?: string; guildId?: string; channelId?: string; messageId?: string; hostId?: string; prize: string; description?: string; winnerCount?: number; duration?: number | string; durationMs?: number; requirements?: Record<string, unknown>; now?: number }): GiveawayRecord;
  get(id: string): GiveawayRecord | null;
  enter(id: string, userId: string, options?: { weight?: number }): { ok: boolean; error?: string; alreadyEntered?: boolean; weight?: number; totalEntries?: number };
  leave(id: string, userId: string): boolean;
  end(id: string, now?: number): GiveawayRecord | null;
  reroll(id: string, options?: { count?: number; excludePrevious?: boolean }): { giveaway: GiveawayRecord; winners: string[] } | null;
  getDue(now?: number): GiveawayRecord[];
  list(filter?: { guildId?: string; activeOnly?: boolean }): GiveawayRecord[];
  delete(id: string): boolean;
}

export function createGiveawayManager(options?: ConstructorParameters<typeof GiveawayManager>[0]): GiveawayManager;
export function pickWeightedWinners(entriesMap: Record<string, number>, count: number, excludeSet?: Set<string>): string[];
export function formatGiveawayEmbed(giveaway: GiveawayRecord, options?: { locale?: 'en' | 'de' }): Record<string, unknown>;

declare const giveaways: {
  GiveawayManager: typeof GiveawayManager;
  createGiveawayManager: typeof createGiveawayManager;
  pickWeightedWinners: typeof pickWeightedWinners;
  formatGiveawayEmbed: typeof formatGiveawayEmbed;
};
export default giveaways;
