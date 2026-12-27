export interface EnvField<T = unknown> {
  readonly _isEnvField: true;
  readonly type: string;
  optional(): EnvField<T | undefined>;
  default(value: T | (() => T)): EnvField<T>;
  secret(flag?: boolean): EnvField<T>;
  describe(description: string): EnvField<T>;
  example(value: string): EnvField<T>;
}

export class EnvValidationError extends Error {
  errors: Array<{ key: string; message: string }>;
  constructor(errors: Array<{ key: string; message: string }>);
}

export type InferEnvSchema<S extends Record<string, EnvField<any>>> = {
  readonly [K in keyof S]: S[K] extends EnvField<infer T> ? T : unknown;
};

export function parseEnv(content: string, existingEnv?: Record<string, string | undefined>): Record<string, string>;
export function loadEnvFile(filePath?: string, options?: { cwd?: string; target?: Record<string, string | undefined>; override?: boolean; required?: boolean }): { loaded: boolean; path: string; values: Record<string, string>; applied?: Record<string, string> };
export function validateEnv<S extends Record<string, EnvField<any>>>(schema: S, source?: Record<string, string | undefined>): InferEnvSchema<S>;
export function generateEnvExample(schema: Record<string, EnvField<any>>): string;

export function string(opts?: { trim?: boolean; minLength?: number; maxLength?: number; regex?: RegExp }): EnvField<string>;
export function number(opts?: { min?: number; max?: number }): EnvField<number>;
export function int(opts?: { min?: number; max?: number }): EnvField<number>;
export function port(): EnvField<number>;
export function bool(): EnvField<boolean>;
export function url(opts?: { protocols?: string[] }): EnvField<string>;
export function json<T = unknown>(): EnvField<T>;
export function list(separator?: string): EnvField<string[]>;
export function snowflake(): EnvField<string>;
export function discordToken(): EnvField<string>;
declare function _enum<T extends string>(values: readonly T[]): EnvField<T>;
export { _enum as enum };

declare const env: {
  EnvValidationError: typeof EnvValidationError;
  parseEnv: typeof parseEnv;
  loadEnvFile: typeof loadEnvFile;
  validateEnv: typeof validateEnv;
  generateEnvExample: typeof generateEnvExample;
  string: typeof string;
  number: typeof number;
  int: typeof int;
  port: typeof port;
  bool: typeof bool;
  url: typeof url;
  json: typeof json;
  enum: typeof _enum;
  list: typeof list;
  snowflake: typeof snowflake;
  discordToken: typeof discordToken;
};
export default env;
