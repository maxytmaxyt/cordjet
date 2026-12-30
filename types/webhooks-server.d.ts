export function verifyGitHubSignature(rawBody: string | Buffer, signatureHeader: string | undefined, secret: string): boolean;
export function verifyStripeSignature(rawBody: string | Buffer, signatureHeader: string | undefined, secret: string, options?: { toleranceSec?: number; now?: number }): { valid: boolean; timestamp?: number; reason: string | null };
export function verifyVoteWebhook(authHeader: string | undefined, secret: string): boolean;
export function verifyDiscordInteractionSignature(rawBody: string | Buffer, signatureHex: string | undefined, timestamp: string | undefined, publicKeyHex: string): boolean;
export function verifyHmacWebhook(rawBody: string | Buffer, providedSig: string | undefined, secret: string, options?: { algorithm?: string; encoding?: BufferEncoding; prefix?: string }): boolean;
export function createWebhookVerifier(provider: 'github' | 'stripe' | 'topgg' | 'vote' | 'discord' | 'hmac', options?: { secret?: string; publicKey?: string; header?: string; algorithm?: string; prefix?: string; toleranceSec?: number }): (req: { headers?: Record<string, string | undefined> }, rawBody: string | Buffer) => { ok: boolean; [key: string]: unknown };

declare const webhooksServer: {
  verifyGitHubSignature: typeof verifyGitHubSignature;
  verifyStripeSignature: typeof verifyStripeSignature;
  verifyVoteWebhook: typeof verifyVoteWebhook;
  verifyDiscordInteractionSignature: typeof verifyDiscordInteractionSignature;
  verifyHmacWebhook: typeof verifyHmacWebhook;
  createWebhookVerifier: typeof createWebhookVerifier;
};
export default webhooksServer;
