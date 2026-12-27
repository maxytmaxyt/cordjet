import type { EventEmitter } from 'events';

export interface JsonStoreOptions {
  defaults?: Record<string, unknown>;
  pretty?: boolean;
  backup?: boolean;
  autoSave?: boolean;
  encryptKey?: string;
}

export interface StoreNamespace {
  get<T = unknown>(keyPath: string, defaultValue?: T): T;
  has(keyPath: string): boolean;
  set(keyPath: string, value: unknown): JsonStore;
  update<T = unknown>(keyPath: string, updater: (current: T) => T, defaultValue?: T): JsonStore;
  increment(keyPath: string, delta?: number): number;
  push(keyPath: string, ...items: unknown[]): number;
  delete(keyPath: string): boolean;
}

export class JsonStore extends EventEmitter {
  readonly filePath: string;
  readonly backupPath: string;
  constructor(filePath: string, options?: JsonStoreOptions);
  reload(): this;
  save(): this;
  get<T = unknown>(keyPath: string | string[], defaultValue?: T): T;
  has(keyPath: string | string[]): boolean;
  set(keyPath: string | string[], value: unknown): this;
  update<T = unknown>(keyPath: string | string[], updater: (current: T) => T, defaultValue?: T): this;
  increment(keyPath: string | string[], delta?: number): number;
  push(keyPath: string | string[], ...items: unknown[]): number;
  delete(keyPath: string | string[]): boolean;
  clear(): this;
  all(): Record<string, unknown>;
  namespace(prefix: string): StoreNamespace;
}

export function createStore(filePath: string, options?: JsonStoreOptions): JsonStore;

declare const store: {
  JsonStore: typeof JsonStore;
  createStore: typeof createStore;
};
export default store;
