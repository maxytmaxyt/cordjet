'use strict';

const ansi = require('./ansi.js');
const { redactSecrets } = require('./crypto-utils.js');
const { formatBox } = require('./cli.js');

/**
 * Comprehensive Discord API Error Interpreter:
 * - 170+ official Discord JSON REST error codes (0..500000+)
 * - Discord Gateway Close Event codes (4000..4014)
 * - HTTP Status codes (400..504)
 * - Recursive 50035 Invalid Form Body tree flattener
 * - Bilingual explanations & actionable fix hints (en / de)
 * - Error stats, ring-buffer history, deduplication/throttling, discord.js client attachment
 */

const DISCORD_ERROR_MAP = {
  // General & Unknown Entities (0, 10xxx)
  0: 'General error (Unknown error occurred).',
  10001: 'Unknown Account: The account you are trying to access does not exist.',
  10002: 'Unknown Application: The application ID is invalid.',
  10003: 'Unknown Channel: The channel ID could not be found or was deleted.',
  10004: 'Unknown Guild: The server (guild) ID is invalid or the bot is not in it.',
  10005: 'Unknown Integration: The integration ID is incorrect.',
  10006: 'Unknown Invite: The invite code is expired or invalid.',
  10007: 'Unknown Member: The user is not a member of this server.',
  10008: 'Unknown Message: The message ID is invalid or has been deleted.',
  10009: 'Unknown Permission Overwrite: The overwrite ID is invalid.',
  10010: 'Unknown Provider: The provider for this integration was not found.',
  10011: 'Unknown Role: The role ID is invalid or was deleted.',
  10012: 'Unknown Token: The token used is invalid.',
  10013: 'Unknown User: The user ID does not exist.',
  10014: 'Unknown Emoji: The emoji ID is invalid or was deleted.',
  10015: 'Unknown Webhook: The webhook ID is invalid or was deleted.',
  10016: 'Unknown Webhook Service: The service associated with the webhook is unknown.',
  10020: 'Unknown Session: The session has expired or is invalid.',
  10026: 'Unknown Ban: The ban for this user does not exist.',
  10027: 'Unknown SKU: The SKU (Store Keeping Unit) ID is invalid.',
  10028: 'Unknown Store Listing: The store listing was not found.',
  10029: 'Unknown Entitlement: The user does not have this entitlement.',
  10030: 'Unknown Build: The build ID is invalid.',
  10031: 'Unknown Lobby: The lobby ID is invalid.',
  10032: 'Unknown Branch: The branch ID is invalid.',
  10033: 'Unknown Store Directory Layout: The store layout is missing.',
  10036: 'Unknown Redistributable: The redistributable package was not found.',
  10038: 'Unknown Gift Code: The gift code is invalid.',
  10042: 'Unknown Gift Code: The gift code is invalid or already redeemed.',
  10049: 'Unknown Stream: The stream ID is invalid.',
  10050: 'Unknown Premium Guild Subscription Slot: Invalid Nitro boost slot.',
  10057: 'Unknown Guild Template: The server template code is invalid.',
  10059: 'Unknown Discovery Category: The discovery category ID is invalid.',
  10060: 'Unknown Sticker: The sticker ID is invalid.',
  10061: 'Unknown Sticker Pack: The sticker pack ID is invalid.',
  10062: 'Unknown Interaction: The interaction expired (>3s without ack) or was already acknowledged.',
  10063: 'Unknown Application Command: The slash command ID does not exist.',
  10065: 'Unknown Voice State: The voice state does not exist.',
  10066: 'Unknown Application Command Permissions: Permissions for this command were not found.',
  10067: 'Unknown Stage Instance: The stage channel instance is missing.',
  10068: 'Unknown Guild Member Verification Form: The verification form is missing.',
  10069: 'Unknown Guild Welcome Screen: The welcome screen is not configured.',
  10070: 'Unknown Guild Scheduled Event: The scheduled event ID is invalid.',
  10071: 'Unknown Guild Scheduled Event User: The user is not registered for this event.',
  10087: 'Unknown Tag: The forum tag ID does not exist.',
  10097: 'Unknown Sound: The soundboard sound ID does not exist.',

  // Account Type & Access Restrictions (20xxx)
  20001: 'Bots cannot use this endpoint (User-only feature).',
  20002: 'Only bots can use this endpoint.',
  20009: 'Explicit content cannot be sent to this recipient.',
  20012: 'You are not authorized to perform this action on this application.',
  20014: 'This action cannot be performed due to slowmode.',
  20016: 'Only the owner of this account can perform this action.',
  20018: 'Announcement edit limit reached for this channel.',
  20022: "Underage user: The user's age does not allow this action.",
  20024: 'Under minimum age to access this NSFW channel.',
  20028: 'The channel you are writing in has reached its maximum message write rate.',
  20029: 'The server has reached its maximum write rate.',
  20031: 'Stage topic, server name, server description, or channel names contain disallowed words.',
  20035: 'Guild premium subscription level is too low for this feature.',

  // Maximum Limits (30xxx)
  30001: 'Maximum number of guilds reached (100).',
  30002: 'Maximum number of friends reached.',
  30003: 'Maximum number of pins reached for the channel (50).',
  30004: 'Maximum number of recipients reached (10).',
  30005: 'Maximum number of guild roles reached (250).',
  30007: 'Maximum number of webhooks reached (15 per channel).',
  30008: 'Maximum number of emojis reached.',
  30010: 'Maximum number of reactions reached (20 per message).',
  30011: 'Maximum number of group DMs reached (10).',
  30013: 'Maximum number of guild channels reached (500).',
  30015: 'Maximum number of attachments in a message reached (10).',
  30016: 'Maximum number of invites reached (1000).',
  30018: 'Maximum number of animated emojis reached.',
  30019: 'Maximum number of server members reached.',
  30030: 'Maximum number of server categories reached (5).',
  30031: 'Guild already has a template.',
  30032: 'Maximum number of application commands reached.',
  30033: 'Maximum number of thread participants reached (1000).',
  30034: 'Maximum number of daily application command creates reached (200).',
  30035: 'Maximum number of bans for non-guild members exceeded.',
  30037: 'Maximum number of bans fetches reached.',
  30038: 'Maximum number of uncompleted guild scheduled events reached (100).',
  30039: 'Maximum number of stickers reached.',
  30040: 'Maximum number of prune requests reached. Try again later.',
  30042: 'Maximum number of guild widget settings updates reached.',
  30046: 'Maximum number of edits to messages older than 1 hour reached.',
  30047: 'Maximum number of pinned threads in a forum channel reached.',
  30048: 'Maximum number of tags in a forum channel reached.',
  30052: 'Bitrate is too high for channel of this type.',
  30056: 'Maximum number of premium emojis reached (25).',
  30058: 'Maximum number of webhooks per guild reached (1000).',
  30060: 'Maximum number of channel permission overwrites reached (1000).',
  30061: 'The channels for this guild are too large.',

  // Unauthorized, Payload & State Errors (40xxx)
  40001: 'Unauthorized: Your bot token is invalid or has been reset.',
  40002: 'Verify your account: Discord requires a verified account for this action.',
  40003: 'Opening direct messages too fast.',
  40004: 'Send messages has been temporarily disabled.',
  40005: 'Request entity too large: The file or payload you sent exceeds the limit.',
  40006: 'This feature has been temporarily disabled server-side.',
  40007: 'The user is banned from this guild.',
  40012: 'Connection has been revoked.',
  40032: 'Target user is not connected to voice.',
  40033: 'This message has already been crossposted.',
  40041: 'An application command with that name already exists.',
  40043: 'Application interaction failed to send.',
  40058: 'Cannot send a message in a forum channel directly (create a thread instead).',
  40060: 'Interaction has already been acknowledged (reply/defer called twice).',
  40061: 'Tag names must be unique.',
  40062: 'Service resource is being rate limited.',
  40066: 'There are no tags available that can be set by non-moderators.',
  40067: 'A tag is required to create a forum post in this channel.',
  40074: 'An entitlement has already been granted for this resource.',
  40333: 'Cloudflare is blocking your request (temporary network/WAF block).',

  // Common API & Permission Errors (50xxx)
  50001: 'Missing Access: The bot is not in the server or cannot view the channel.',
  50002: 'Invalid Account Type.',
  50003: 'Cannot execute action on a DM channel.',
  50004: 'Guild widget is disabled.',
  50005: 'Cannot edit a message authored by another user.',
  50006: 'Cannot send an empty message (provide content, embeds, components, or files).',
  50007: 'Cannot send messages to this user (DMs are closed or bot is blocked).',
  50008: 'Cannot send messages in a non-text channel.',
  50009: 'Channel verification level is too high for you to gain access.',
  50010: 'OAuth2 application does not have a bot.',
  50011: 'OAuth2 application limit reached.',
  50012: 'Invalid OAuth2 state.',
  50013: 'Missing Permissions: The bot lacks required permissions or its role is too low in the hierarchy.',
  50014: 'Invalid authentication token provided.',
  50015: 'Note was too long.',
  50016: 'Provided too few or too many messages to delete (must be between 2 and 100).',
  50017: 'Invalid MFA level.',
  50019: 'A message can only be pinned to the channel it was sent in.',
  50020: 'Invite code was either invalid or taken.',
  50021: 'Cannot execute action on a system message.',
  50024: 'Cannot execute action on this channel type.',
  50025: 'Invalid OAuth2 access token provided.',
  50026: 'Missing required OAuth2 scope.',
  50027: 'Invalid webhook token provided.',
  50028: 'Invalid role.',
  50033: 'Invalid recipient(s).',
  50034: 'A message provided was too old to bulk delete (must be younger than 14 days).',
  50035: 'Invalid Form Body: One or more fields in your embed, message, or command payload are invalid.',
  50036: 'An invite was accepted to a guild the application bot is not in.',
  50039: 'Invalid Activity Action.',
  50041: 'Invalid API version provided.',
  50045: 'File uploaded exceeds the maximum size.',
  50046: 'Invalid file uploaded.',
  50054: 'Cannot self-redeem this gift.',
  50055: 'Invalid Guild.',
  50067: 'Invalid SKU.',
  50068: 'Invalid request origin.',
  50070: 'Payment source required to redeem gift.',
  50073: 'Cannot modify a system webhook.',
  50074: 'Cannot delete a channel required for Community guilds.',
  50080: 'Cannot edit stickers within a message.',
  50081: 'Invalid sticker sent.',
  50083: 'Tried to perform an operation on an archived thread.',
  50084: 'Invalid thread notification settings.',
  50085: 'before value is earlier than the thread creation date.',
  50086: 'Community server channels must be text channels.',
  50091: 'The entity type of the event differs from the entity you are trying to start.',
  50095: 'This server is not available in your location.',
  50097: 'This server needs monetization enabled to perform this action (or thread is locked).',
  50101: 'This server needs more boosts to perform this action (or max active threads reached).',
  50109: 'The request body contains invalid JSON.',
  50131: 'Owner cannot be pending member.',
  50132: 'Ownership cannot be transferred to a bot user (or invalid password).',
  50138: 'Failed to resize asset below the maximum size: 262144.',
  50144: 'Cannot mix subscription and non-subscription roles for an emoji.',
  50145: 'Cannot convert between premium emoji and normal emoji.',
  50146: 'Uploaded file not found.',
  50159: 'Voice messages do not support additional content.',
  50160: 'Voice messages must have a single audio attachment.',
  50161: 'Voice messages must have supporting metadata.',
  50162: 'Voice messages cannot be edited.',
  50163: 'Cannot delete guild subscription integration.',
  50173: 'You cannot send voice messages in this channel.',
  50178: 'The user account must first be verified.',
  50600: 'Webhooks posted to forum channels must have a thread_name or thread_id.',

  // MFA, Reactions, Rate Limits, Threads, AutoMod, Polls
  60003: 'Two factor authentication (2FA) is required for this operation.',
  80004: 'No users with DiscordTag exist.',
  90001: 'Reaction was blocked (user blocked the bot or lacks permissions).',
  90002: 'User cannot use burst reactions.',
  110001: 'Application not yet available. Try again later.',
  130000: 'API resource is currently overloaded / rate limited. Try again a little later.',
  150006: 'The Stage is already open.',
  160002: 'Cannot reply without permission to read message history.',
  160004: 'A thread has already been created for this message.',
  160005: 'Thread is locked.',
  160006: 'Maximum number of active threads reached.',
  160007: 'Maximum number of active announcement threads reached.',
  170001: 'Invalid JSON for uploaded Lottie file.',
  170002: 'Uploaded Lotties cannot contain rasterized images.',
  170003: 'Sticker maximum framerate exceeded.',
  170004: 'Sticker frame count exceeds maximum of 1000 frames.',
  170005: 'Lottie animation maximum dimensions exceeded.',
  170006: 'Sticker frame rate is either too small or too large.',
  170007: 'Sticker animation duration exceeds maximum of 5 seconds.',
  180000: 'Cannot update a finished scheduled event.',
  180002: 'Failed to create stage needed for stage event.',
  200000: 'Message was blocked by automatic moderation (AutoMod).',
  200001: 'Title was blocked by automatic moderation (AutoMod).',
  220001: 'Webhooks posted to forum channels must have a thread_name or thread_id.',
  220002: 'Webhooks posted to forum channels cannot have both a thread_name and thread_id.',
  220003: 'Webhooks can only create threads in forum channels.',
  220004: 'Webhook services cannot be used in forum channels.',
  240000: 'Message blocked by harmful links filter.',
  350000: 'Cannot enable onboarding, requirements are not met.',
  350001: 'Cannot update onboarding while below requirements.',
  500000: 'Failed to ban users.',
  520000: 'Poll voting blocked.',
  520001: 'Poll expired.',
  520002: 'Invalid channel type for poll creation.',
  520003: 'Cannot edit a poll message.',
  520004: 'Cannot use an emoji included with the poll.',
  520006: 'Cannot expire a non-poll message.'
};

const GATEWAY_CLOSE_CODES = {
  4000: { title: 'Unknown Error', retryable: true, en: 'Something went wrong on Discord Gateway. Try reconnecting.', de: 'Unbekannter Gateway-Fehler. Erneut verbinden.' },
  4001: { title: 'Unknown Opcode', retryable: true, en: 'You sent an invalid Gateway opcode or payload.', de: 'Ungültiger Gateway-Opcode oder Payload gesendet.' },
  4002: { title: 'Decode Error', retryable: true, en: 'Invalid payload sent to Discord Gateway.', de: 'Fehlerhafte Payload an das Gateway gesendet.' },
  4003: { title: 'Not Authenticated', retryable: true, en: 'Payload sent prior to identifying.', de: 'Payload vor dem Identify-Handshake gesendet.' },
  4004: { title: 'Authentication Failed', retryable: false, en: 'The bot token sent with Identify is invalid. Reset & update DISCORD_TOKEN.', de: 'Bot-Token ist ungültig! Token im Discord Developer Portal prüfen/neu generieren.' },
  4005: { title: 'Already Authenticated', retryable: true, en: 'Sent more than one identify payload.', de: 'Mehr als ein Identify-Payload gesendet.' },
  4007: { title: 'Invalid seq', retryable: true, en: 'The sequence sent when resuming was invalid. Start a new session.', de: 'Ungültige Sequenznummer beim Resume. Neue Session starten.' },
  4008: { title: 'Rate Limited', retryable: true, en: 'Sending Gateway payloads too quickly. Slow down presence/voice updates.', de: 'Zu viele Gateway-Payloads gesendet (Rate Limit).' },
  4009: { title: 'Session Timed Out', retryable: true, en: 'Your session timed out. Reconnect and start a new one.', de: 'Gateway-Session abgelaufen. Neu verbinden.' },
  4010: { title: 'Invalid Shard', retryable: false, en: 'Sent an invalid shard configuration when identifying.', de: 'Ungültige Shard-Konfiguration beim Identify.' },
  4011: { title: 'Sharding Required', retryable: false, en: 'Your bot is in 2500+ guilds and MUST enable sharding.', de: 'Bot ist auf 2500+ Servern — Sharding muss aktiviert werden!' },
  4012: { title: 'Invalid API Version', retryable: false, en: 'Sent an invalid Gateway API version. Update discord.js.', de: 'Ungültige Gateway-API-Version. Bitte discord.js aktualisieren.' },
  4013: { title: 'Invalid Intents', retryable: false, en: 'Sent an invalid Gateway intent bitfield.', de: 'Ungültiges Gateway-Intent-Bitfeld angegeben.' },
  4014: { title: 'Disallowed Intents', retryable: false, en: 'Requested a Privileged Intent (Presence, Guild Members, or Message Content) that is NOT enabled in the Discord Developer Portal.', de: 'Privilegierter Intent (Presence, Server Members oder Message Content) ist im Discord Developer Portal nicht aktiviert!' }
};

const HTTP_STATUS_MAP = {
  400: { title: 'Bad Request', retryable: false, en: 'The request was improperly formatted or missing required fields.', de: 'Die Anfrage war fehlerhaft formatiert oder unvollständig.' },
  401: { title: 'Unauthorized', retryable: false, en: 'Missing or invalid Authorization header / bot token.', de: 'Fehlender oder ungültiger Bot-Token / Authorization-Header.' },
  403: { title: 'Forbidden', retryable: false, en: 'Valid token, but the bot lacks permission for this resource.', de: 'Token gültig, aber fehlende Berechtigungen für diese Aktion.' },
  404: { title: 'Not Found', retryable: false, en: 'The requested endpoint or resource does not exist.', de: 'Endpunkt oder Ressource wurde nicht gefunden.' },
  405: { title: 'Method Not Allowed', retryable: false, en: 'HTTP method not supported on this endpoint.', de: 'HTTP-Methode wird auf diesem Endpunkt nicht unterstützt.' },
  429: { title: 'Too Many Requests', retryable: true, en: 'Hit a Discord rate limit. Respect the Retry-After header.', de: 'Discord Rate-Limit erreicht! Retry-After Header beachten.' },
  500: { title: 'Internal Server Error', retryable: true, en: 'Discord server error. Retry with backoff.', de: 'Interner Discord-Serverfehler. Später erneut versuchen.' },
  502: { title: 'Gateway Unavailable', retryable: true, en: 'No gateway available to process your request. Retry shortly.', de: 'Discord Gateway kurzzeitig nicht erreichbar. Erneut versuchen.' },
  503: { title: 'Service Unavailable', retryable: true, en: 'Discord API temporarily overloaded or under maintenance.', de: 'Discord API vorübergehend überlastet oder in Wartung.' },
  504: { title: 'Gateway Timeout', retryable: true, en: 'Upstream timeout on Discord servers. Safe to retry.', de: 'Zeitüberschreitung bei den Discord-Servern. Erneut versuchen.' }
};

const FIX_HINTS = {
  10003: { en: 'Verify the channel still exists and was not deleted before fetching/sending.', de: 'Prüfe, ob der Kanal noch existiert und nicht gelöscht wurde.' },
  10004: { en: 'Make sure the bot is still in the guild and the guild ID is correct.', de: 'Stelle sicher, dass der Bot noch auf dem Server ist und die Guild-ID stimmt.' },
  10008: { en: 'The message was likely deleted already. Guard message edits/deletes with try/catch.', de: 'Die Nachricht wurde vermutlich bereits gelöscht. Fange diesen Fehler sauber ab.' },
  10062: { en: 'Discord interactions expire after 3 seconds! Call interaction.deferReply() immediately before slow operations.', de: 'Interactions laufen nach 3 Sekunden ab! Rufe vor langsamen Aktionen sofort interaction.deferReply() auf.' },
  40001: { en: 'Check DISCORD_TOKEN in your .env file and regenerate it in the Discord Developer Portal if compromised.', de: 'Prüfe DISCORD_TOKEN in deiner .env-Datei oder generiere ihn im Developer Portal neu.' },
  40005: { en: 'Reduce file size (standard server upload limit is 10–25 MB) or compress attachments.', de: 'Verkleinere die Datei/Anhänge unter das Discord-Upload-Limit.' },
  40060: { en: 'You called reply()/deferReply() more than once on the same interaction. Check interaction.replied || interaction.deferred.', de: 'reply()/deferReply() wurde doppelt aufgerufen. Prüfe vorher interaction.replied || interaction.deferred.' },
  50001: { en: 'Grant the bot VIEW_CHANNEL permission on this channel or verify it is invited to the server.', de: 'Gib dem Bot das Recht VIEW_CHANNEL (Kanal anzeigen) oder prüfe die Server-Einladung.' },
  50006: { en: 'Ensure your message has non-empty content, at least one embed, component, or attachment.', de: 'Stelle sicher, dass die Nachricht Text, Embeds, Komponenten oder Dateien enthält.' },
  50007: { en: 'The user disabled server DMs or blocked the bot. Catch code 50007 gracefully and fall back to a channel reply.', de: 'Der Nutzer hat DMs deaktiviert oder den Bot blockiert. Fange Code 50007 ab und antworte stattdessen im Kanal.' },
  50013: { en: 'Check BOTH server role permissions, channel-specific overwrites, AND ensure the bot role is higher than the target role!', de: 'Prüfe Server-Rollenrechte, Kanal-Überschreibungen UND dass die Bot-Rolle über der Zielrolle steht!' },
  50034: { en: 'bulkDelete() only works on messages < 14 days old. Pass filterOld: true or delete older messages individually.', de: 'bulkDelete() funktioniert nur für Nachrichten jünger als 14 Tage (filterOld: true nutzen).' },
  50035: { en: 'Inspect the parsed fieldErrors below (use discordUtils.validateEmbed() before sending!).', de: 'Prüfe die aufgelisteten Feld-Fehler unten (Tipp: discordUtils.validateEmbed() vor dem Senden nutzen).' },
  130000: { en: 'Discord is overloaded. Retry automatically using asyncUtils.retry() with exponential backoff.', de: 'Discord ist überlastet. Mit asyncUtils.retry() und Exponential Backoff erneut versuchen.' },
  4014: { en: 'Go to Discord Developer Portal -> Bot -> Privileged Gateway Intents and enable the intents your code requests.', de: 'Gehe ins Discord Developer Portal -> Bot -> Privileged Gateway Intents und aktiviere die benötigten Intents.' }
};

const GERMAN_OVERRIDES = {
  10003: 'Unbekannter Kanal: Die Kanal-ID existiert nicht oder wurde gelöscht.',
  10004: 'Unbekannter Server: Die Guild-ID ist ungültig oder der Bot ist nicht auf dem Server.',
  10007: 'Unbekanntes Mitglied: Der Nutzer ist kein Mitglied dieses Servers.',
  10008: 'Unbekannte Nachricht: Die Nachrichten-ID ist ungültig oder wurde bereits gelöscht.',
  10011: 'Unbekannte Rolle: Die Rollen-ID existiert nicht.',
  10013: 'Unbekannter Nutzer: Die User-ID existiert nicht.',
  10015: 'Unbekannter Webhook: Der Webhook existiert nicht oder wurde gelöscht.',
  10062: 'Unbekannte Interaktion: Die Interaktion ist nach >3s abgelaufen oder wurde bereits beantwortet.',
  40001: 'Nicht autorisiert: Dein Bot-Token ist ungültig oder wurde zurückgesetzt.',
  40005: 'Datei/Payload zu groß: Der Anhang überschreitet das Discord-Limit.',
  40060: 'Interaktion wurde bereits bestätigt (reply/defer doppelt aufgerufen).',
  50001: 'Fehlender Zugriff (Missing Access): Der Bot kann den Kanal nicht sehen oder ist nicht auf dem Server.',
  50006: 'Leere Nachricht kann nicht gesendet werden.',
  50007: 'Kann diesem Nutzer keine DM senden (DMs sind deaktiviert oder Bot blockiert).',
  50013: 'Fehlende Berechtigungen (Missing Permissions): Dem Bot fehlen Rechte oder seine Rolle ist zu niedrig.',
  50034: 'Bulk-Delete nur für Nachrichten unter 14 Tagen möglich.',
  50035: 'Ungültiger Form Body: Mindestens ein Feld in Embed, Nachricht oder Command ist ungültig.',
  130000: 'Discord API ist überlastet / Rate-Limited. Bitte Anfragen verlangsamen.'
};

const RETRYABLE_CODES = new Set([0, 429, 500, 502, 503, 504, 4000, 4007, 4008, 4009, 40062, 40333, 110001, 130000]);

/**
 * Recursively flattens Discord's nested 50035 `rawError.errors` / `errors` object into readable paths.
 * Example output: `["embeds[0].fields[2].value: Must be 1024 or fewer in length (BASE_TYPE_MAX_LENGTH)"]`
 */
function parseFormErrors(errorObj) {
  const root = errorObj && (
    (errorObj.rawError && errorObj.rawError.errors) ||
    errorObj.errors ||
    (errorObj.body && errorObj.body.errors)
  );
  if (!root || typeof root !== 'object') return [];

  const results = [];

  function walk(node, currentPath) {
    if (!node || typeof node !== 'object') return;

    if (Array.isArray(node._errors)) {
      for (const err of node._errors) {
        const prefix = currentPath ? `${currentPath}: ` : '';
        const codeTag = err.code ? ` (${err.code})` : '';
        results.push(`${prefix}${err.message || 'Invalid value'}${codeTag}`);
      }
    }

    for (const [key, value] of Object.entries(node)) {
      if (key === '_errors') continue;
      const nextPath = /^\d+$/.test(key)
        ? `${currentPath}[${key}]`
        : (currentPath ? `${currentPath}.${key}` : key);
      walk(value, nextPath);
    }
  }

  walk(root, '');
  return results;
}

function classifyError(numCode) {
  if (numCode >= 4000 && numCode <= 4014) return { category: 'gateway', severity: numCode === 4004 || numCode === 4014 ? 'critical' : 'high' };
  if (numCode >= 400 && numCode <= 599) return { category: 'http', severity: numCode === 429 ? 'medium' : 'high' };
  if (numCode >= 10000 && numCode < 20000) return { category: 'not_found', severity: 'medium' };
  if (numCode >= 20000 && numCode < 30000) return { category: 'restriction', severity: 'medium' };
  if (numCode >= 30000 && numCode < 40000) return { category: 'limit_reached', severity: 'medium' };
  if (numCode >= 40000 && numCode < 50000) return { category: 'auth_or_state', severity: numCode === 40001 ? 'critical' : 'high' };
  if (numCode >= 50000 && numCode < 60000) return { category: 'permission_or_validation', severity: numCode === 50013 || numCode === 50001 ? 'high' : 'medium' };
  if (numCode === 130000) return { category: 'rate_limit', severity: 'medium' };
  if (numCode >= 200000 && numCode < 250000) return { category: 'automod_or_webhook', severity: 'medium' };
  return { category: 'general', severity: 'medium' };
}

function explainGatewayClose(code, options = {}) {
  const num = Number(code);
  const locale = options.locale === 'de' ? 'de' : 'en';
  const entry = GATEWAY_CLOSE_CODES[num];
  if (!entry) {
    return {
      code: num,
      known: false,
      title: 'Unknown Gateway Close Code',
      meaning: locale === 'de' ? `Unbekannter Discord Gateway Close Code: ${code}` : `Unknown Discord Gateway Close Code: ${code}`,
      category: 'gateway',
      severity: 'high',
      retryable: num < 4000,
      suggestion: FIX_HINTS[num]?.[locale] || null,
      docsUrl: 'https://discord.com/developers/docs/topics/opcodes-and-status-codes#gateway-gateway-close-event-codes'
    };
  }

  return {
    code: num,
    known: true,
    title: entry.title,
    meaning: entry[locale] || entry.en,
    category: 'gateway',
    severity: entry.retryable ? 'medium' : 'critical',
    retryable: entry.retryable,
    suggestion: FIX_HINTS[num]?.[locale] || null,
    docsUrl: 'https://discord.com/developers/docs/topics/opcodes-and-status-codes#gateway-gateway-close-event-codes'
  };
}

/**
 * Produces a rich structured diagnostic object for any Discord API error, numeric code, Gateway close code, or HTTP status.
 */
function explainError(errorOrCode, options = {}) {
  const locale = options.locale === 'de' ? 'de' : 'en';
  let code;
  let originalError = options.originalError;

  if (errorOrCode && typeof errorOrCode === 'object') {
    originalError = errorOrCode;
    code = errorOrCode.code ?? errorOrCode.status ?? errorOrCode.httpStatus ?? errorOrCode.rawError?.code;
  } else {
    code = errorOrCode;
  }

  const numCode = Number(code);
  const fieldErrors = parseFormErrors(originalError);
  const httpStatus = originalError && (originalError.status || originalError.httpStatus) || (numCode >= 400 && numCode <= 599 ? numCode : null);

  if (GATEWAY_CLOSE_CODES[numCode]) {
    return { ...explainGatewayClose(numCode, { locale }), fieldErrors, httpStatus };
  }

  let meaning = null;
  let known = false;
  let title = `Discord Error ${code ?? 'Unknown'}`;

  if (Number.isFinite(numCode) && DISCORD_ERROR_MAP[numCode]) {
    known = true;
    meaning = (locale === 'de' && GERMAN_OVERRIDES[numCode]) ? GERMAN_OVERRIDES[numCode] : DISCORD_ERROR_MAP[numCode];
    const colonIdx = meaning.indexOf(':');
    title = colonIdx > 0 && colonIdx < 48 ? meaning.slice(0, colonIdx) : `Discord API ${numCode}`;
  } else if (Number.isFinite(numCode) && HTTP_STATUS_MAP[numCode]) {
    known = true;
    title = `HTTP ${numCode} ${HTTP_STATUS_MAP[numCode].title}`;
    meaning = HTTP_STATUS_MAP[numCode][locale] || HTTP_STATUS_MAP[numCode].en;
  } else {
    meaning = locale === 'de'
      ? 'Unbekannter Discord API Fehler. Bitte prüfe die offizielle Discord-Dokumentation.'
      : 'Unknown Discord API Error. Please check the official Discord documentation.';
  }

  const { category, severity } = classifyError(numCode);
  const suggestion = FIX_HINTS[numCode]?.[locale] || null;
  const retryable = RETRYABLE_CODES.has(numCode) || (httpStatus !== null && RETRYABLE_CODES.has(Number(httpStatus)));
  const rawMessage = originalError
    ? redactSecrets(typeof originalError === 'string' ? originalError : (originalError.message || String(originalError)))
    : null;

  return {
    code: Number.isFinite(numCode) ? numCode : code,
    known,
    title,
    meaning,
    category,
    severity,
    retryable,
    httpStatus,
    suggestion,
    fieldErrors,
    originalMessage: rawMessage,
    docsUrl: 'https://discord.com/developers/docs/topics/opcodes-and-status-codes#json'
  };
}

function isRetryable(errorOrCode) {
  return explainError(errorOrCode).retryable;
}

function registerError(code, messageOrInfo) {
  const num = Number(code);
  if (!Number.isFinite(num)) {
    throw new TypeError(`Error code must be numeric, got "${code}"`);
  }
  if (typeof messageOrInfo === 'string') {
    DISCORD_ERROR_MAP[num] = messageOrInfo;
  } else if (messageOrInfo && typeof messageOrInfo === 'object') {
    if (messageOrInfo.en || messageOrInfo.meaning) {
      DISCORD_ERROR_MAP[num] = messageOrInfo.en || messageOrInfo.meaning;
    }
    if (messageOrInfo.de) {
      GERMAN_OVERRIDES[num] = messageOrInfo.de;
    }
    if (messageOrInfo.hint || messageOrInfo.suggestion) {
      const hint = messageOrInfo.hint || messageOrInfo.suggestion;
      FIX_HINTS[num] = typeof hint === 'string' ? { en: hint, de: hint } : hint;
    }
  }
}

function searchErrors(query, options = {}) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const limit = options.limit || 20;
  const results = [];

  for (const [code, meaning] of Object.entries(DISCORD_ERROR_MAP)) {
    const deText = GERMAN_OVERRIDES[code] || '';
    if (code.includes(q) || meaning.toLowerCase().includes(q) || deText.toLowerCase().includes(q)) {
      results.push({ code: Number(code), meaning, de: deText || undefined });
      if (results.length >= limit) break;
    }
  }
  return results;
}

// --- Runtime State, Stats, Deduplication & Listener Management ---

const runtimeState = {
  initialized: false,
  rejectionHandler: null,
  exceptionHandler: null,
  recentErrors: [],
  maxHistory: 100,
  countsByCode: new Map(),
  totalLogged: 0,
  lastSeenByKey: new Map(),
  options: {
    locale: 'en',
    throttleMs: 0,
    onError: null,
    output: console
  }
};

function recordDiagnostic(diag) {
  runtimeState.totalLogged += 1;
  const key = String(diag.code ?? 'unknown');
  runtimeState.countsByCode.set(key, (runtimeState.countsByCode.get(key) || 0) + 1);
  runtimeState.recentErrors.push({
    timestamp: new Date().toISOString(),
    ...diag
  });
  if (runtimeState.recentErrors.length > runtimeState.maxHistory) {
    runtimeState.recentErrors.splice(0, runtimeState.recentErrors.length - runtimeState.maxHistory);
  }
}

/**
 * Formats and logs a human-friendly Discord error diagnostic box.
 * Backwards-compatible with `logFriendlyError(code, originalError)`.
 */
function logFriendlyError(code, originalError, options = {}) {
  const merged = { ...runtimeState.options, ...options, originalError };
  const diag = explainError(code, merged);
  const out = merged.output || console;
  const useColor = typeof merged.color === 'boolean' ? merged.color : ansi.supportsColor();

  // Optional storm throttling
  if (merged.throttleMs > 0) {
    const dedupeKey = `${diag.code}:${diag.originalMessage || ''}`;
    const last = runtimeState.lastSeenByKey.get(dedupeKey) || 0;
    const now = Date.now();
    if (now - last < merged.throttleMs) {
      return diag;
    }
    runtimeState.lastSeenByKey.set(dedupeKey, now);
  }

  recordDiagnostic(diag);

  const lines = [
    `${useColor ? ansi.yellow('Error Code:', true) : 'Error Code:'} ${diag.code}${diag.httpStatus ? ` (HTTP ${diag.httpStatus})` : ''}  [${diag.category} | ${diag.severity}${diag.retryable ? ' | retryable' : ''}]`,
    `${useColor ? ansi.green('Meaning:', true) : 'Meaning:'} ${diag.meaning}`
  ];

  if (diag.originalMessage) {
    lines.push(`${useColor ? ansi.blue('Original:', true) : 'Original:'} ${diag.originalMessage}`);
  }

  if (diag.fieldErrors.length > 0) {
    lines.push(`${useColor ? ansi.magenta('Field Errors:', true) : 'Field Errors:'}`);
    for (const fe of diag.fieldErrors) {
      lines.push(`  • ${fe}`);
    }
  }

  if (diag.suggestion) {
    lines.push(`${useColor ? ansi.cyan('Fix Hint:', true) : 'Fix Hint:'} ${diag.suggestion}`);
  }

  const box = formatBox(lines, {
    title: 'DISCORD ERROR INTERPRETER',
    borderColor: 'red',
    color: useColor
  });

  out.error(box);

  if (typeof merged.onError === 'function') {
    try {
      merged.onError(diag, originalError);
    } catch {
      // Isolate user callback errors
    }
  }

  return diag;
}

/**
 * Attaches global listeners to catch Discord API unhandled rejections (idempotent).
 * Returns a `dispose()` function to detach cleanly.
 */
function init(options = {}) {
  if (runtimeState.initialized) {
    Object.assign(runtimeState.options, options);
    return { dispose };
  }

  Object.assign(runtimeState.options, {
    locale: options.locale || 'en',
    throttleMs: options.throttleMs || 0,
    onError: options.onError || null,
    output: options.output || console
  });

  runtimeState.rejectionHandler = (reason) => {
    if (reason && typeof reason === 'object' && ('code' in reason || 'httpStatus' in reason || 'rawError' in reason)) {
      const code = reason.code ?? reason.rawError?.code ?? reason.httpStatus ?? reason.status;
      logFriendlyError(code, reason);
    } else {
      const out = runtimeState.options.output || console;
      out.error('[Discord-Error-Interpreter] Caught a non-Discord unhandledRejection:', reason);
    }
  };

  process.on('unhandledRejection', runtimeState.rejectionHandler);

  if (options.catchUncaughtExceptions) {
    runtimeState.exceptionHandler = (err) => {
      if (err && typeof err === 'object' && ('code' in err || 'rawError' in err)) {
        logFriendlyError(err.code ?? err.rawError?.code, err);
      } else {
        const out = runtimeState.options.output || console;
        out.error('[Discord-Error-Interpreter] Uncaught exception:', err);
      }
    };
    process.on('uncaughtException', runtimeState.exceptionHandler);
  }

  runtimeState.initialized = true;

  if (!options.silent) {
    const out = runtimeState.options.output || console;
    const msg = '[Discord-Error-Interpreter] Auto-Translator is active.';
    out.log(ansi.supportsColor() ? ansi.cyan(msg, true) : msg);
  }

  return { dispose };
}

function dispose() {
  if (runtimeState.rejectionHandler) {
    process.removeListener('unhandledRejection', runtimeState.rejectionHandler);
    runtimeState.rejectionHandler = null;
  }
  if (runtimeState.exceptionHandler) {
    process.removeListener('uncaughtException', runtimeState.exceptionHandler);
    runtimeState.exceptionHandler = null;
  }
  runtimeState.initialized = false;
}

/**
 * Attaches directly to a discord.js Client (error, shardError, rest rateLimited) and returns a detach function.
 */
function attachClient(client, options = {}) {
  if (!client || typeof client.on !== 'function') {
    throw new TypeError('Expected an EventEmitter / discord.js Client instance.');
  }

  const onClientError = (err) => {
    const code = err?.code ?? err?.rawError?.code ?? err?.status ?? 0;
    logFriendlyError(code, err, options);
  };
  const onShardError = (err, shardId) => {
    const wrapped = err instanceof Error ? err : new Error(String(err));
    if (shardId !== undefined) wrapped.message = `[Shard ${shardId}] ${wrapped.message}`;
    logFriendlyError(err?.code ?? 4000, wrapped, options);
  };
  const onRateLimited = (info) => {
    const out = options.output || runtimeState.options.output || console;
    const retryAfter = info?.timeToReset ?? info?.retryAfter ?? info?.timeout ?? '?';
    const route = info?.route || info?.url || 'unknown route';
    out.warn(`[Discord RateLimit] Route "${route}" hit rate limit (retry in ${retryAfter}ms, global=${Boolean(info?.global)})`);
  };

  client.on('error', onClientError);
  client.on('shardError', onShardError);
  if (client.rest && typeof client.rest.on === 'function') {
    client.rest.on('rateLimited', onRateLimited);
  }

  return () => {
    client.removeListener('error', onClientError);
    client.removeListener('shardError', onShardError);
    if (client.rest && typeof client.rest.removeListener === 'function') {
      client.rest.removeListener('rateLimited', onRateLimited);
    }
  };
}

function getStats() {
  return {
    initialized: runtimeState.initialized,
    totalLogged: runtimeState.totalLogged,
    byCode: Object.fromEntries(runtimeState.countsByCode.entries()),
    knownErrorCount: Object.keys(DISCORD_ERROR_MAP).length,
    gatewayCloseCodeCount: Object.keys(GATEWAY_CLOSE_CODES).length
  };
}

function getRecentErrors(limit = 20) {
  return runtimeState.recentErrors.slice(-limit);
}

function resetStats() {
  runtimeState.totalLogged = 0;
  runtimeState.countsByCode.clear();
  runtimeState.recentErrors.length = 0;
  runtimeState.lastSeenByKey.clear();
}

module.exports = {
  init,
  dispose,
  attachClient,
  errorMap: DISCORD_ERROR_MAP,
  gatewayCloseCodes: GATEWAY_CLOSE_CODES,
  httpStatusMap: HTTP_STATUS_MAP,
  logFriendlyError,
  explainError,
  explainGatewayClose,
  parseFormErrors,
  isRetryable,
  registerError,
  searchErrors,
  getStats,
  getRecentErrors,
  resetStats
};
