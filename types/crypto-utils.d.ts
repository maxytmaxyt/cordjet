export const DEFAULT_SECRET_PATTERNS: RegExp[];

export function encrypt(plaintext: string, secret: string | Buffer): string;
export function decrypt(payload: string, secret: string | Buffer): string;
export function hashPassword(password: string, options?: { N?: number; r?: number; p?: number; keyLen?: number }): string;
export function verifyPassword(password: string, storedHash: string): boolean;
export function hash(data: string | Buffer, algorithm?: string, encoding?: BufferEncoding): string;
export function hmac(data: string | Buffer, secret: string | Buffer, algorithm?: string, encoding?: BufferEncoding): string;
export function verifyHmac(data: string | Buffer, secret: string | Buffer, signature: string, algorithm?: string, encoding?: BufferEncoding): boolean;
export function randomToken(bytes?: number, encoding?: BufferEncoding): string;
export function randomId(length?: number, alphabet?: string): string;
export function uuid(): string;
export function maskSecret(value: string, options?: { visibleStart?: number; visibleEnd?: number; maskChar?: string }): string;
export function redactSecrets(text: string, options?: { replacement?: string; extraPatterns?: RegExp[] }): string;
export function signToken(payload: Record<string, unknown>, secret: string | Buffer, options?: { expiresInMs?: number; expiresInSec?: number }): string;
export function verifyToken<T = Record<string, unknown>>(token: string, secret: string | Buffer, options?: { now?: number }): { valid: boolean; payload: T | null; error: string | null };

declare const cryptoUtils: Record<string, unknown>;
export default cryptoUtils;
