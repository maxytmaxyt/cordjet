export function renderRankCard(options?: {
  username?: string;
  subtitle?: string;
  level?: number;
  rank?: number | string | null;
  currentXp?: number;
  requiredXp?: number;
  accentColor?: string;
  bgColor?: string;
  status?: 'online' | 'idle' | 'dnd' | 'offline';
}): string;

export function renderWelcomeCard(options?: {
  username?: string;
  serverName?: string;
  memberCount?: number;
  subtitle?: string;
  accentColor?: string;
}): string;

export function renderStatsCard(options?: {
  title?: string;
  accentColor?: string;
  stats?: Array<{ label: string; value: string | number; delta?: string }>;
}): string;

export function renderSparkline(values: number[], options?: {
  width?: number;
  height?: number;
  color?: string;
  fill?: boolean;
  label?: string;
}): string;

export function renderBadge(options?: {
  label?: string;
  value?: string;
  color?: string;
  labelColor?: string;
}): string;

declare const cards: {
  renderRankCard: typeof renderRankCard;
  renderWelcomeCard: typeof renderWelcomeCard;
  renderStatsCard: typeof renderStatsCard;
  renderSparkline: typeof renderSparkline;
  renderBadge: typeof renderBadge;
};
export default cards;
