'use strict';

const crypto = require('crypto');

/**
 * Zero-Dependency Incoming Signed Webhook Verifiers:
 * - GitHub (`X-Hub-Signature-256`)
 * - Stripe (`Stripe-Signature` with replay timestamp tolerance)
 * - Top.gg / Bot-List Vote Auth (timing-safe secret check)
 * - Discord HTTP Interactions (`Ed25519` `X-Signature-Ed25519` + `X-Signature-Timestamp`)
 * - Custom HMAC-SHA256 webhooks
 */

function timingSafeEqualStr(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  if (left.length !== right.length || left.length === 0) return false;
  return crypto.timingSafeEqual(left, right);
}

/**
 * Verifies a GitHub webhook (`X-Hub-Signature-256: sha256=...`).
 */
function verifyGitHubSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const sig = String(signatureHeader).trim();
  if (!sig.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  return timingSafeEqualStr(expected, sig);
}

/**
 * Verifies a Stripe webhook (`Stripe-Signature: t=...,v1=...`) with replay protection (default 300s).
 */
function verifyStripeSignature(rawBody, signatureHeader, secret, options = {}) {
  if (!signatureHeader || !secret) return { valid: false, reason: 'Missing signature or secret' };
  const toleranceSec = options.toleranceSec ?? 300;
  const nowSec = Math.floor((options.now ?? Date.now()) / 1000);

  const pairs = String(signatureHeader).split(',').map((p) => p.trim().split('='));
  let timestamp = null;
  const v1Sigs = [];
  for (const [k, v] of pairs) {
    if (k === 't') timestamp = Number.parseInt(v, 10);
    if (k === 'v1' && v) v1Sigs.push(v);
  }

  if (!Number.isFinite(timestamp) || v1Sigs.length === 0) {
    return { valid: false, reason: 'Malformed Stripe-Signature header' };
  }
  if (toleranceSec > 0 && Math.abs(nowSec - timestamp) > toleranceSec) {
    return { valid: false, reason: 'Timestamp outside tolerance window (possible replay)' };
  }

  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${bodyStr}`).digest('hex');
  const matched = v1Sigs.some((sig) => timingSafeEqualStr(expected, sig));

  return matched
    ? { valid: true, timestamp, reason: null }
    : { valid: false, timestamp, reason: 'Invalid HMAC signature' };
}

/**
 * Verifies a Top.gg / bot-list Authorization header in constant time.
 */
function verifyVoteWebhook(authHeader, secret) {
  if (!authHeader || !secret) return false;
  const provided = String(authHeader).trim().replace(/^Bearer\s+/i, '');
  return timingSafeEqualStr(provided, String(secret).trim());
}

/**
 * Verifies a Discord HTTP Interactions Ed25519 signature using Node's native `crypto.verify` (zero deps!).
 * Pass Discord's 64-char hex Public Key from Developer Portal.
 */
function verifyDiscordInteractionSignature(rawBody, signatureHex, timestamp, publicKeyHex) {
  try {
    if (!signatureHex || !timestamp || !publicKeyHex) return false;
    const pubKeyBytes = Buffer.from(String(publicKeyHex), 'hex');
    const sigBytes = Buffer.from(String(signatureHex), 'hex');
    if (pubKeyBytes.length !== 32 || sigBytes.length !== 64) return false;

    // DER SPKI prefix for Ed25519 public key (RFC 8410)
    const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex');
    const keyObject = crypto.createPublicKey({
      key: Buffer.concat([spkiPrefix, pubKeyBytes]),
      format: 'der',
      type: 'spki'
    });

    const bodyBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
    const message = Buffer.concat([Buffer.from(String(timestamp), 'utf8'), bodyBuf]);
    return crypto.verify(null, message, keyObject, sigBytes);
  } catch {
    return false;
  }
}

/**
 * Generic HMAC signature verifier (supports sha256/sha512, optional prefix like "sha256=").
 */
function verifyHmacWebhook(rawBody, providedSig, secret, options = {}) {
  if (!providedSig || !secret) return false;
  const alg = options.algorithm || 'sha256';
  const encoding = options.encoding || 'hex';
  const prefix = options.prefix || '';
  const expected = `${prefix}${crypto.createHmac(alg, secret).update(rawBody).digest(encoding)}`;
  return timingSafeEqualStr(expected, String(providedSig).trim());
}

/**
 * Helper to create a ready-to-mount raw-body webhook HTTP listener for GitHub, Stripe, Top.gg, or Discord Interactions.
 */
function createWebhookVerifier(provider, options = {}) {
  const kind = String(provider || 'hmac').toLowerCase();

  return function verify(req, rawBody) {
    const headers = req.headers || {};
    if (kind === 'github') {
      const ok = verifyGitHubSignature(rawBody, headers['x-hub-signature-256'], options.secret);
      return { ok, event: headers['x-github-event'] || 'unknown', deliveryId: headers['x-github-delivery'] || null };
    }
    if (kind === 'stripe') {
      const res = verifyStripeSignature(rawBody, headers['stripe-signature'], options.secret, options);
      return { ok: res.valid, reason: res.reason, timestamp: res.timestamp };
    }
    if (kind === 'topgg' || kind === 'vote') {
      const ok = verifyVoteWebhook(headers.authorization, options.secret);
      return { ok };
    }
    if (kind === 'discord') {
      const ok = verifyDiscordInteractionSignature(
        rawBody,
        headers['x-signature-ed25519'],
        headers['x-signature-timestamp'],
        options.publicKey
      );
      return { ok };
    }
    const headerName = (options.header || 'x-webhook-signature').toLowerCase();
    const ok = verifyHmacWebhook(rawBody, headers[headerName], options.secret, options);
    return { ok };
  };
}

module.exports = {
  verifyGitHubSignature,
  verifyStripeSignature,
  verifyVoteWebhook,
  verifyDiscordInteractionSignature,
  verifyHmacWebhook,
  createWebhookVerifier
};
