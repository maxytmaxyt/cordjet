export interface BalanceView {
  wallet: number;
  bank: number;
  total: number;
  currency: string;
  symbol: string;
  dailyStreak: number;
}

export interface EconomyOptions {
  store?: { get(key: string, def?: any): any; set(key: string, value: any): any };
  namespace?: string;
  currency?: string;
  symbol?: string;
  startingBalance?: number;
  maxBalance?: number;
  dailyAmount?: number;
  dailyCooldownMs?: number | string;
  streakBonusPerDay?: number;
  maxStreakBonus?: number;
}

export interface EconomyEngine {
  getBalance(guildId: string, userId: string): BalanceView;
  add(guildId: string, userId: string, amount: number, target?: 'wallet' | 'bank'): BalanceView;
  subtract(guildId: string, userId: string, amount: number, target?: 'wallet' | 'bank'): { ok: boolean; error?: string; balance: BalanceView };
  deposit(guildId: string, userId: string, amountOrAll: number | 'all'): { ok: boolean; error?: string; moved?: number; balance: BalanceView };
  withdraw(guildId: string, userId: string, amountOrAll: number | 'all'): { ok: boolean; error?: string; moved?: number; balance: BalanceView };
  transfer(guildId: string, fromId: string, toId: string, amount: number, opts?: { taxRate?: number }): { ok: boolean; error?: string; sent?: number; tax?: number; received?: number; senderBalance?: BalanceView; receiverBalance?: BalanceView };
  claimDaily(guildId: string, userId: string, now?: number): { ok: boolean; remainingMs?: number; reward?: number; baseReward?: number; streakBonus?: number; streak: number; balance: BalanceView };
  addItem(guildId: string, userId: string, itemId: string, quantity?: number): Record<string, number>;
  removeItem(guildId: string, userId: string, itemId: string, quantity?: number): { ok: boolean; error?: string; inventory?: Record<string, number> };
  buyItem(guildId: string, userId: string, itemSpec: { id: string; price: number }, quantity?: number): { ok: boolean; error?: string; itemId?: string; quantity?: number; spent?: number; required?: number; balance: BalanceView; inventory?: Record<string, number> };
  getInventory(guildId: string, userId: string): Record<string, number>;
  getLeaderboard(guildId: string, opts?: { by?: 'total' | 'wallet' | 'bank'; limit?: number; offset?: number }): Array<{ rank: number; userId: string; wallet: number; bank: number; total: number }>;
  getRank(guildId: string, userId: string, by?: 'total' | 'wallet' | 'bank'): number | null;
}

export interface LevelStats {
  level: number;
  totalXp: number;
  currentXp: number;
  requiredXp: number;
  percent: number;
  progressBar: string;
}

export interface LevelingOptions {
  store?: { get(key: string, def?: any): any; set(key: string, value: any): any };
  namespace?: string;
  xpForLevel?: (level: number) => number;
  cooldownMs?: number | string;
  minXp?: number;
  maxXp?: number;
  roleRewards?: Record<number, string | string[]>;
}

export interface LevelingEngine {
  xpForLevel(level: number): number;
  computeLevelStats(totalXp: number): LevelStats;
  getProfile(guildId: string, userId: string): LevelStats & { userId: string; messages: number };
  awardXp(guildId: string, userId: string, amount?: number, opts?: { now?: number; ignoreCooldown?: boolean }): LevelStats & { awarded: boolean; cooldownRemainingMs?: number; gained?: number; leveledUp: boolean; oldLevel?: number; newLevel?: number; rewardRoles?: string[] };
  setXp(guildId: string, userId: string, totalXp: number): LevelStats;
  getLeaderboard(guildId: string, opts?: { limit?: number; offset?: number }): Array<LevelStats & { rank: number; userId: string; messages: number }>;
  getRank(guildId: string, userId: string): number | null;
}

export function createEconomy(options?: EconomyOptions): EconomyEngine;
export function createLeveling(options?: LevelingOptions): LevelingEngine;
export function defaultXpForLevel(level: number): number;

declare const economy: {
  createEconomy: typeof createEconomy;
  createLeveling: typeof createLeveling;
  defaultXpForLevel: typeof defaultXpForLevel;
};
export default economy;
