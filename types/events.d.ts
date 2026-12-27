export interface EventContext<P = unknown> {
  event: string;
  payload: P;
  timestamp: string;
  cancelled: boolean;
  cancel(): void;
}

export type EventHandler<P = unknown> = (payload: P, ctx: EventContext<P>) => void | Promise<void>;
export type EventMiddleware<P = unknown> = (ctx: EventContext<P>, next: () => Promise<void>) => void | Promise<void>;

export class EventBus {
  constructor(options?: { historyLimit?: number; onError?: (err: Error, event: string, payload: unknown) => void });
  use(middleware: EventMiddleware): () => void;
  on<P = unknown>(pattern: string, handler: EventHandler<P>, options?: { once?: boolean; priority?: number }): () => void;
  once<P = unknown>(pattern: string, handler: EventHandler<P>, options?: { priority?: number }): () => void;
  off(pattern?: string, handler?: EventHandler): void;
  emit<P = unknown>(eventName: string, payload?: P, options?: { sequential?: boolean }): Promise<{ event: string; handled: number; errors: Error[]; cancelled: boolean }>;
  waitFor<P = unknown>(pattern: string, options?: { timeoutMs?: number; filter?: (payload: P, ctx: EventContext<P>) => boolean }): Promise<P>;
  getHistory(limit?: number): Array<{ event: string; payload: unknown; timestamp: string }>;
  clearHistory(): void;
  listenerCount(pattern?: string): number;
  clear(): void;
}

export function createEventBus(options?: { historyLimit?: number; onError?: (err: Error, event: string, payload: unknown) => void }): EventBus;

declare const events: {
  EventBus: typeof EventBus;
  createEventBus: typeof createEventBus;
};
export default events;
