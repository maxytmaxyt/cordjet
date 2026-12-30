export interface TicketRecord {
  id: string;
  number: number;
  guildId: string;
  channelId: string | null;
  userId: string;
  category: string;
  subject: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'claimed' | 'closed';
  claimedBy: string | null;
  participants: string[];
  createdAt: string;
  closedAt: string | null;
  closedBy: string | null;
  closeReason: string | null;
  meta: Record<string, unknown> | null;
}

export class TicketManager {
  constructor(options?: { store?: { get(k: string, d?: any): any; set(k: string, v: any): any }; namespace?: string; maxOpenPerUser?: number });
  open(spec: { guildId: string; userId: string; channelId?: string; category?: string; subject?: string; priority?: 'low' | 'normal' | 'high' | 'urgent'; meta?: Record<string, unknown> }): { ok: boolean; error?: string; ticket?: TicketRecord; openTickets?: TicketRecord[] };
  get(guildId: string, idOrChannelId: string | number): TicketRecord | null;
  claim(guildId: string, idOrChannelId: string, staffId: string): TicketRecord | null;
  unclaim(guildId: string, idOrChannelId: string): TicketRecord | null;
  addParticipant(guildId: string, idOrChannelId: string, userId: string): TicketRecord | null;
  close(guildId: string, idOrChannelId: string, closedBy?: string, reason?: string): TicketRecord | null;
  list(guildId: string, filter?: { status?: string; userId?: string; category?: string; openOnly?: boolean }): TicketRecord[];
  stats(guildId: string): { total: number; open: number; claimed: number; closed: number };
}

export function createTicketManager(options?: ConstructorParameters<typeof TicketManager>[0]): TicketManager;
export function generateTranscript(messages: Array<{ author?: any; content?: string; createdAt?: Date | string | number; timestamp?: string; embeds?: any[]; attachments?: any[] }>, options?: { format?: 'html' | 'markdown' | 'md'; title?: string; guildName?: string; channelName?: string }): string;

declare const tickets: {
  TicketManager: typeof TicketManager;
  createTicketManager: typeof createTicketManager;
  generateTranscript: typeof generateTranscript;
};
export default tickets;
