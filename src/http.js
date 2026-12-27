'use strict';

/**
 * Zero-dependency HTTP client built on native fetch with timeouts,
 * exponential backoff retries, 429 Retry-After handling, query serialization, and interceptors.
 */

class HttpError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = details.status ?? 0;
    this.statusText = details.statusText || '';
    this.url = details.url || '';
    this.method = details.method || 'GET';
    this.body = details.body;
    this.headers = details.headers || {};
    this.durationMs = details.durationMs ?? 0;
  }
}

function parseRetryAfterMs(headerValue) {
  if (!headerValue) return null;
  const num = Number(headerValue);
  if (Number.isFinite(num) && num >= 0) {
    // Discord sends Retry-After in seconds (can be float); some APIs send ms if huge
    return num > 1000 ? Math.ceil(num) : Math.ceil(num * 1000);
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function buildUrl(baseUrl, pathOrUrl, query) {
  let full;
  if (/^https?:\/\//i.test(pathOrUrl)) {
    full = new URL(pathOrUrl);
  } else if (baseUrl) {
    const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const cleanPath = String(pathOrUrl || '').replace(/^\/+/, '');
    full = new URL(cleanPath, cleanBase);
  } else {
    throw new Error(`Relative URL "${pathOrUrl}" requires a baseUrl.`);
  }

  if (query && typeof query === 'object') {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const item of value) full.searchParams.append(key, String(item));
      } else {
        full.searchParams.set(key, String(value));
      }
    }
  }
  return full.toString();
}

function createHttpClient(defaults = {}) {
  const fetchImpl = defaults.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('Global fetch is unavailable. Node.js 18+ or a custom fetch implementation is required.');
  }

  const config = {
    baseUrl: defaults.baseUrl || '',
    headers: { ...(defaults.headers || {}) },
    timeoutMs: defaults.timeoutMs ?? 15000,
    retries: defaults.retries ?? 2,
    retryDelayMs: defaults.retryDelayMs ?? 300,
    retryStatuses: new Set(defaults.retryStatuses || [408, 429, 500, 502, 503, 504]),
    onRequest: defaults.onRequest || null,
    onResponse: defaults.onResponse || null
  };

  async function request(method, pathOrUrl, options = {}) {
    const url = buildUrl(options.baseUrl ?? config.baseUrl, pathOrUrl, options.query);
    const headers = { ...config.headers, ...(options.headers || {}) };
    const timeoutMs = options.timeoutMs ?? config.timeoutMs;
    const maxRetries = options.retries ?? config.retries;
    const responseType = options.responseType || 'auto';

    let body = options.body;
    if (body !== undefined && body !== null && typeof body === 'object' && !(body instanceof Uint8Array) && !Buffer.isBuffer(body) && typeof FormData === 'function' ? !(body instanceof FormData) : (body !== undefined && body !== null && typeof body === 'object' && !(body instanceof Uint8Array) && !Buffer.isBuffer(body))) {
      body = JSON.stringify(body);
      if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
        headers['Content-Type'] = 'application/json';
      }
    }

    let attempt = 0;
    let lastError = null;

    while (attempt <= maxRetries) {
      const started = Date.now();
      const controller = new AbortController();
      const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(new Error(`HTTP timeout after ${timeoutMs}ms`)), timeoutMs) : null;
      if (timer && typeof timer.unref === 'function') timer.unref();

      const reqCtx = { method: method.toUpperCase(), url, headers, body, attempt };
      if (typeof config.onRequest === 'function') {
        await config.onRequest(reqCtx);
      }

      try {
        const res = await fetchImpl(reqCtx.url, {
          method: reqCtx.method,
          headers: reqCtx.headers,
          body: reqCtx.body,
          signal: options.signal || controller.signal
        });

        if (timer) clearTimeout(timer);
        const durationMs = Date.now() - started;
        const headerObj = {};
        if (res.headers && typeof res.headers.forEach === 'function') {
          res.headers.forEach((v, k) => { headerObj[k.toLowerCase()] = v; });
        }

        let data;
        if (res.status === 204) {
          data = null;
        } else if (responseType === 'text') {
          data = await res.text();
        } else if (responseType === 'buffer') {
          data = Buffer.from(await res.arrayBuffer());
        } else if (responseType === 'json') {
          const text = await res.text();
          data = text ? JSON.parse(text) : null;
        } else {
          const ct = headerObj['content-type'] || '';
          const text = await res.text();
          if (ct.includes('application/json') && text) {
            try { data = JSON.parse(text); } catch { data = text; }
          } else {
            data = text;
          }
        }

        const result = {
          ok: res.ok,
          status: res.status,
          statusText: res.statusText || '',
          headers: headerObj,
          data,
          url: reqCtx.url,
          durationMs
        };

        if (typeof config.onResponse === 'function') {
          await config.onResponse(result, reqCtx);
        }

        if (!res.ok) {
          if (attempt < maxRetries && config.retryStatuses.has(res.status)) {
            const retryAfter = parseRetryAfterMs(headerObj['retry-after'] || headerObj['x-ratelimit-reset-after']);
            const backoff = retryAfter !== null
              ? retryAfter
              : config.retryDelayMs * (2 ** attempt) + Math.floor(Math.random() * 100);
            attempt += 1;
            await delay(backoff);
            continue;
          }

          throw new HttpError(
            `HTTP ${res.status} ${res.statusText || 'Error'} on ${reqCtx.method} ${reqCtx.url}`,
            {
              status: res.status,
              statusText: res.statusText,
              url: reqCtx.url,
              method: reqCtx.method,
              body: data,
              headers: headerObj,
              durationMs
            }
          );
        }

        return result;
      } catch (err) {
        if (timer) clearTimeout(timer);
        if (err instanceof HttpError) {
          throw err;
        }
        lastError = err;
        if (attempt < maxRetries && (!options.signal || !options.signal.aborted)) {
          const backoff = config.retryDelayMs * (2 ** attempt) + Math.floor(Math.random() * 100);
          attempt += 1;
          await delay(backoff);
          continue;
        }
        throw err;
      }
    }

    throw lastError;
  }

  return {
    request,
    get: (url, opts) => request('GET', url, opts),
    post: (url, body, opts = {}) => request('POST', url, { ...opts, body }),
    put: (url, body, opts = {}) => request('PUT', url, { ...opts, body }),
    patch: (url, body, opts = {}) => request('PATCH', url, { ...opts, body }),
    delete: (url, opts) => request('DELETE', url, opts)
  };
}

module.exports = {
  HttpError,
  createHttpClient,
  parseRetryAfterMs,
  buildUrl
};
