export interface ValidationIssue {
  path: string;
  message: string;
}

export class ValidationError extends Error {
  issues: ValidationIssue[];
  constructor(issues: ValidationIssue[]);
}

export type SafeParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: ValidationError; issues: ValidationIssue[] };

export class Schema<T = unknown> {
  optional(): Schema<T | undefined>;
  nullable(): Schema<T | null>;
  default(val: T | (() => T)): Schema<T>;
  refine(predicate: (value: T) => boolean, message?: string): Schema<T>;
  transform<U>(fn: (value: T) => U): Schema<U>;
  safeParse(input: unknown): SafeParseResult<T>;
  parse(input: unknown): T;
}

export interface StringSchema extends Schema<string> {
  trim(): StringSchema;
  lowercase(): StringSchema;
  uppercase(): StringSchema;
  min(n: number, msg?: string): StringSchema;
  max(n: number, msg?: string): StringSchema;
  length(n: number, msg?: string): StringSchema;
  nonempty(msg?: string): StringSchema;
  regex(re: RegExp, msg?: string): StringSchema;
  email(msg?: string): StringSchema;
  uuid(msg?: string): StringSchema;
  snowflake(msg?: string): StringSchema;
  url(msg?: string): StringSchema;
}

export interface NumberSchema extends Schema<number> {
  min(n: number, msg?: string): NumberSchema;
  max(n: number, msg?: string): NumberSchema;
  int(msg?: string): NumberSchema;
  finite(msg?: string): NumberSchema;
  positive(msg?: string): NumberSchema;
  nonnegative(msg?: string): NumberSchema;
}

export interface ArraySchema<T> extends Schema<T[]> {
  min(n: number, msg?: string): ArraySchema<T>;
  max(n: number, msg?: string): ArraySchema<T>;
  nonempty(msg?: string): ArraySchema<T>;
}

export const v: {
  string(): StringSchema;
  number(): NumberSchema;
  boolean(): Schema<boolean>;
  date(): Schema<Date>;
  literal<T extends string | number | boolean>(expected: T): Schema<T>;
  enum<T extends string>(values: readonly T[]): Schema<T>;
  any(): Schema<any>;
  array<T>(itemSchema: Schema<T>): ArraySchema<T>;
  object<S extends Record<string, Schema<any>>>(shape: S, options?: { strict?: boolean; passthrough?: boolean }): Schema<{ [K in keyof S]: S[K] extends Schema<infer U> ? U : unknown }>;
  record<T>(valueSchema: Schema<T>): Schema<Record<string, T>>;
  union<T>(schemas: Array<Schema<T>>): Schema<T>;
};

declare const validator: {
  v: typeof v;
  Schema: typeof Schema;
  ValidationError: typeof ValidationError;
};
export default validator;
