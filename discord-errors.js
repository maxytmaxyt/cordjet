const DISCORD_ERROR_MAP = {
  // General Errors
  0: "General error (Unknown error occurred).",
  10001: "Unknown Account: The account you are trying to access does not exist.",
  10002: "Unknown Application: The application ID is invalid.",
  10003: "Unknown Channel: The channel ID could not be found.",
  10004: "Unknown Guild: The server (guild) ID is invalid or the bot is not in it.",
  10005: "Unknown Integration: The integration ID is incorrect.",
  10006: "Unknown Invite: The invite code is expired or invalid.",
  10007: "Unknown Member: The user is not a member of this server.",
  10008: "Unknown Message: The message ID is invalid or has been deleted.",
  10009: "Unknown Permission Overwrite: The overwrite ID is invalid.",
  10010: "Unknown Provider: The provider for this integration was not found.",
  10011: "Unknown Role: The role ID is invalid.",
  10012: "Unknown Token: The token used is invalid.",
  10013: "Unknown User: The user ID does not exist.",
  10014: "Unknown Emoji: The emoji ID is invalid.",
  10015: "Unknown Webhook: The webhook ID is invalid.",
  10016: "Unknown Webhook Service: The service associated with the webhook is unknown.",
  10020: "Unknown Session: The session has expired or is invalid.",
  10026: "Unknown Ban: The ban for this user does not exist.",
  10027: "Unknown SKU: The SKU (Store Keeping Unit) ID is invalid.",
  10028: "Unknown Store Listing: The store listing was not found.",
  10029: "Unknown Entitlement: The user does not have this entitlement.",
  10030: "Unknown Build: The build ID is invalid.",
  10031: "Unknown Lobby: The lobby ID is invalid.",
  10032: "Unknown Branch: The branch ID is invalid.",
  10033: "Unknown Store Directory Layout: The store layout is missing.",
  10036: "Unknown Redistributable: The redistributable package was not found.",
  10042: "Unknown Gift Code: The gift code is invalid or already redeemed.",
  10049: "Unknown Stream: The stream ID is invalid.",
  10050: "Unknown Premium Guild Subscription Slot: Invalid Nitro boost slot.",
  10057: "Unknown Guild Template: The server template code is invalid.",
  10059: "Unknown Discovery Category: The discovery category ID is invalid.",
  10060: "Unknown Sticker: The sticker ID is invalid.",
  10062: "Unknown Interaction: The interaction has expired or was already acknowledged.",
  10063: "Unknown Application Command: The slash command ID does not exist.",
  10066: "Unknown Application Command Permissions: Permissions for this command were not found.",
  10067: "Unknown Stage Instance: The stage channel instance is missing.",
  10068: "Unknown Guild Member Verification Form: The verification form is missing.",
  10069: "Unknown Guild Welcome Screen: The welcome screen is not configured.",
  10070: "Unknown Guild Scheduled Event: The scheduled event ID is invalid.",
  10071: "Unknown Guild Scheduled Event User: The user is not registered for this event.",

  // Permission & Access Errors
  20001: "Bots cannot use this endpoint (User-only feature).",
  20002: "Only bots can use this endpoint.",
  20009: "Explicit content cannot be sent to this recipient.",
  20012: "You are not authorized to perform this action on this application.",
  20014: "This action cannot be performed due to slowmode.",
  20016: "Only the owner of this account can perform this action.",
  20018: "Announcement edit limit reached for this channel.",
  20022: "Underage user: The user's age does not allow this action.",
  20028: "The channel you are writing in has reached its maximum message rate.",
  20029: "The server has reached its maximum number of members.",

  // Unauthorized & Forbidden
  40001: "Unauthorized: Your bot token is invalid or has been reset.",
  40002: "Verify your account: Discord requires a verified account for this.",
  40005: "Request entity too large: The file or embed you sent is too big.",
  40006: "This feature has been temporarily disabled.",
  40007: "The user is banned from this server.",
  40032: "Target user is not connected to voice.",
  40033: "The message has already been pinned.",

  // Common API Errors
  50001: "Missing Access: The bot is not in the server or cannot see the channel.",
  50002: "Invalid Account Type.",
  50003: "Cannot execute action on a DM channel.",
  50004: "Guild widget disabled.",
  50005: "Cannot edit a message authored by another user.",
  50006: "Cannot send an empty message.",
  50007: "Cannot send messages to this user (DMs are closed).",
  50008: "Cannot send messages in a voice channel.",
  50009: "Channel verification level is too high for you to join.",
  50010: "OAuth2 application does not have a bot.",
  50011: "OAuth2 application limit reached.",
  50012: "Invalid OAuth2 state.",
  50013: "Missing Permissions: The bot lacks 'Send Messages', 'Manage Roles', or other required permissions.",
  50014: "Invalid authentication token provided.",
  50015: "Note is too long.",
  50016: "Provided too few or too many messages to delete.",
  50019: "A message can only be pinned to the channel it was sent in.",
  50020: "Invite code invalid or taken.",
  50021: "Cannot execute action on a system message.",
  50024: "Cannot execute action on this channel type.",
  50025: "Invalid OAuth2 access token provided.",
  50027: "Invalid Webhook Token.",
  50033: "Invalid recipient(s).",
  50034: "A message can only be bulk deleted if it is younger than 2 weeks.",
  50035: "Invalid Form Body: Check your embed or message structure (data types are wrong).",
  50036: "An invite was accepted to a guild the bot's user is not in.",
  50041: "Invalid API version provided.",
  50045: "File uploaded exceeds the maximum size limit.",
  50046: "Invalid file uploaded.",
  50074: "Cannot delete a channel required for community servers.",
  50080: "Cannot edit stickers within a message.",
  50081: "Invalid sticker sent.",
  50097: "Thread is locked.",
  50101: "Maximum number of active threads reached.",
  50109: "Request entity too large.",
  50110: "Feature temporarily disabled.",
  50132: "Invalid password.",
  50600: "Webhooks posted to forum channels must have a thread_name or thread_id.",

  // Rate Limiting
  130000: "Resource is being rate limited. Slow down your requests.",
};

/**
 * Formats the error output for the console.
 * @param {number|string} code - The Discord error code.
 * @param {object} originalError - The original error object.
 */
function logFriendlyError(code, originalError) {
  const explanation = DISCORD_ERROR_MAP[code] || "Unknown Discord API Error. Please check the official docs.";
  
  console.error('\x1b[1m\x1b[31m%s\x1b[0m', '---------- DISCORD ERROR INTERPRETER ----------');
  console.error(`\x1b[33mError Code:\x1b[0m ${code}`);
  console.error(`\x1b[32mMeaning:\x1b[0m ${explanation}`);
  console.error(`\x1b[34mOriginal Message:\x1b[0m ${originalError.message || originalError}`);
  console.error('\x1b[1m\x1b[31m%s\x1b[0m', '-----------------------------------------------');
}

/**
 * Attaches global listeners to the process to catch unhandled rejections automatically.
 */
function init() {
  process.on('unhandledRejection', (reason) => {
    // Check if it looks like a Discord API error (usually has a .code property)
    if (reason && typeof reason === 'object' && 'code' in reason) {
      logFriendlyError(reason.code, reason);
    } else {
      // Not a mapped Discord error, log normally
      console.error('[Discord-Error-Interpreter] Caught a non-Discord error:', reason);
    }
  });

  console.log('\x1b[36m%s\x1b[0m', '[Discord-Error-Interpreter] Auto-Translator is active.');
}

module.exports = {
  init,
  errorMap: DISCORD_ERROR_MAP,
  logFriendlyError
};