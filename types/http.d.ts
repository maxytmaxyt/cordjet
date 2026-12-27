export class HttpError extends Error {
  status: number;
  statusText: string;
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
  durationMs: number;
}

export interface HttpResponse<T = unknown> {
  ok: boolean;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: T;
  url: string;
  durationMs: number;
}

export interface HttpRequestOptions {
  baseUrl?: string;
  headers?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: unknown;
  timeoutMs?: number;
  retries?: number;
  responseType?: 'auto' | 'json' | 'text' | 'buffer';
  signal?: AbortSignal;
}

export interface HttpClientOptions {
  baseUrl?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  retryStatuses?: number[];
  fetch?: typeof fetch;
  onRequest?: (ctx: { method: string; url: string; headers: Record<string, string>; body: unknown; attempt: number }) => void | Promise<void>;
  onResponse?: (res: HttpResponse, reqCtx: { method: string; url: string }) => void | Promise<void>;
}

export interface HttpClient {
  request<T = unknown>(method: string, pathOrUrl: string, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
  get<T = unknown>(pathOrUrl: string, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
  post<T = unknown>(pathOrUrl: string, body?: unknown, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
  put<T = unknown>(pathOrUrl: string, body?: unknown, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
  patch<T = unknown>(pathOrUrl: string, body?: unknown, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
  delete<T = unknown>(pathOrUrl: string, options?: HttpRequestOptions): Promise<HttpResponse<T>>;
}

export function createHttpClient(defaults?: HttpClientOptions): HttpClient;
export function parseRetryAfterMs(headerValue: string | null | undefined): number | null;
export function buildUrl(baseUrl: string, pathOrUrl: string, query?: Record<string, unknown>): string;

declare const http: {
  HttpError: typeof HttpError;
  createHttpClient: typeof createHttpClient;
  parseRetryAfterMs: typeof parseRetryAfterMs;
  buildUrl: typeof buildUrl;
};
export default http;
