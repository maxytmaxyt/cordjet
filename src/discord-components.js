'use strict';

const { resolveColor, truncate } = require('./discord-utils.js');

/**
 * Discord UI & Components V2 (2025/2026 API v10 Spec) Declarative Builders + Custom ID Router.
 * Eliminates deeply nested ActionRowBuilder / ButtonBuilder / ContainerBuilder boilerplate.
 */

const COMPONENT_TYPES = Object.freeze({
  ACTION_ROW: 1,
  BUTTON: 2,
  STRING_SELECT: 3,
  TEXT_INPUT: 4,
  USER_SELECT: 5,
  ROLE_SELECT: 6,
  MENTIONABLE_SELECT: 7,
  CHANNEL_SELECT: 8,
  SECTION: 9,
  TEXT_DISPLAY: 10,
  THUMBNAIL: 11,
  MEDIA_GALLERY: 12,
  FILE: 13,
  SEPARATOR: 14,
  CONTAINER: 17,
  LABEL: 18
});

const BUTTON_STYLES = Object.freeze({
  primary: 1,
  secondary: 2,
  success: 3,
  danger: 4,
  link: 5,
  premium: 6
});

const TEXT_INPUT_STYLES = Object.freeze({
  short: 1,
  paragraph: 2
});

const MESSAGE_FLAGS = Object.freeze({
  SUPPRESS_EMBEDS: 1 << 2,
  EPHEMERAL: 1 << 6,
  SUPPRESS_NOTIFICATIONS: 1 << 12,
  IS_VOICE_MESSAGE: 1 << 13,
  IS_COMPONENTS_V2: 1 << 15
});

const CV2_LIMITS = Object.freeze({
  MAX_COMPONENTS: 40,
  MAX_TEXT_LENGTH: 4000,
  MAX_CUSTOM_ID: 100
});

function parseEmoji(emoji) {
  if (!emoji) return undefined;
  if (typeof emoji === 'object') return emoji;
  const str = String(emoji).trim();
  const custom = str.match(/^<(a?):([A-Za-z0-9_]+):(\d{17,20})>$/);
  if (custom) {
    return { animated: custom[1] === 'a', name: custom[2], id: custom[3] };
  }
  return { name: str };
}

function resolveButtonStyle(style) {
  if (typeof style === 'number') return style;
  const key = String(style || 'primary').toLowerCase();
  if (BUTTON_STYLES[key] !== undefined) return BUTTON_STYLES[key];
  throw new TypeError(`Unknown button style "${style}". Use primary, secondary, success, danger, link, or premium.`);
}

/**
 * Builds a Discord Button component (type 2).
 */
function button(spec) {
  const opts = spec || {};
  const style = opts.url ? BUTTON_STYLES.link : resolveButtonStyle(opts.style);

  if (style === BUTTON_STYLES.link && !opts.url) {
    throw new Error('Link buttons require a "url" property.');
  }
  if (style !== BUTTON_STYLES.link && style !== BUTTON_STYLES.premium && !opts.id && !opts.custom_id) {
    throw new Error('Interactive buttons require an "id" (or "custom_id") property.');
  }

  const out = {
    type: COMPONENT_TYPES.BUTTON,
    style
  };

  if (opts.label !== undefined) out.label = truncate(String(opts.label), 80);
  if (opts.emoji) out.emoji = parseEmoji(opts.emoji);
  if (opts.disabled) out.disabled = true;

  if (style === BUTTON_STYLES.link) {
    out.url = String(opts.url);
  } else if (style === BUTTON_STYLES.premium) {
    out.sku_id = String(opts.skuId || opts.sku_id);
  } else {
    const customId = String(opts.id || opts.custom_id);
    if (customId.length > CV2_LIMITS.MAX_CUSTOM_ID) {
      throw new RangeError(`Button custom_id exceeds ${CV2_LIMITS.MAX_CUSTOM_ID} chars.`);
    }
    out.custom_id = customId;
  }

  return out;
}

/**
 * Builds an Action Row component (type 1).
 */
function row(...components) {
  const flat = components.flat().filter(Boolean);
  if (flat.length === 0) {
    throw new Error('Action Row must contain at least 1 component.');
  }
  if (flat.length > 5) {
    throw new RangeError(`Action Row supports at most 5 components (got ${flat.length}).`);
  }
  return {
    type: COMPONENT_TYPES.ACTION_ROW,
    components: flat
  };
}

/**
 * Builds a String Select Menu (type 3).
 */
function stringSelect(spec) {
  const opts = spec || {};
  const customId = String(opts.id || opts.custom_id || '');
  if (!customId) throw new Error('stringSelect requires an "id".');
  const options = (opts.options || []).map((item) => {
    if (typeof item === 'string') {
      return { label: truncate(item, 100), value: truncate(item, 100) };
    }
    return {
      label: truncate(String(item.label), 100),
      value: truncate(String(item.value ?? item.label), 100),
      ...(item.description ? { description: truncate(String(item.description), 100) } : {}),
      ...(item.emoji ? { emoji: parseEmoji(item.emoji) } : {}),
      ...(item.default ? { default: true } : {})
    };
  });

  if (options.length === 0 || options.length > 25) {
    throw new RangeError(`stringSelect requires between 1 and 25 options (got ${options.length}).`);
  }

  return {
    type: COMPONENT_TYPES.STRING_SELECT,
    custom_id: customId,
    options,
    ...(opts.placeholder ? { placeholder: truncate(String(opts.placeholder), 150) } : {}),
    ...(opts.minValues !== undefined ? { min_values: opts.minValues } : {}),
    ...(opts.maxValues !== undefined ? { max_values: opts.maxValues } : {}),
    ...(opts.disabled ? { disabled: true } : {}),
    ...(opts.required !== undefined ? { required: Boolean(opts.required) } : {})
  };
}

function makeEntitySelect(type, spec) {
  const opts = spec || {};
  const customId = String(opts.id || opts.custom_id || '');
  if (!customId) throw new Error('Select menu requires an "id".');
  return {
    type,
    custom_id: customId,
    ...(opts.placeholder ? { placeholder: truncate(String(opts.placeholder), 150) } : {}),
    ...(opts.minValues !== undefined ? { min_values: opts.minValues } : {}),
    ...(opts.maxValues !== undefined ? { max_values: opts.maxValues } : {}),
    ...(opts.channelTypes ? { channel_types: opts.channelTypes } : {}),
    ...(opts.disabled ? { disabled: true } : {}),
    ...(opts.required !== undefined ? { required: Boolean(opts.required) } : {})
  };
}

const userSelect = (spec) => makeEntitySelect(COMPONENT_TYPES.USER_SELECT, spec);
const roleSelect = (spec) => makeEntitySelect(COMPONENT_TYPES.ROLE_SELECT, spec);
const mentionableSelect = (spec) => makeEntitySelect(COMPONENT_TYPES.MENTIONABLE_SELECT, spec);
const channelSelect = (spec) => makeEntitySelect(COMPONENT_TYPES.CHANNEL_SELECT, spec);

// --- Discord Components V2 (2025/2026) ---

/**
 * Components V2 Text Display (type 10).
 */
function text(content) {
  return {
    type: COMPONENT_TYPES.TEXT_DISPLAY,
    content: String(content ?? '')
  };
}

/**
 * Components V2 Thumbnail (type 11) for Section accessories.
 */
function thumbnail(url, options = {}) {
  return {
    type: COMPONENT_TYPES.THUMBNAIL,
    media: { url: String(url) },
    ...(options.description ? { description: truncate(String(options.description), 1024) } : {}),
    ...(options.spoiler ? { spoiler: true } : {})
  };
}

/**
 * Components V2 Section (type 9): displays 1-3 Text Displays alongside a Thumbnail or Button accessory.
 */
function section(texts, accessory) {
  const rawList = Array.isArray(texts) ? texts : [texts];
  const components = rawList.map((t) => (typeof t === 'string' ? text(t) : t));
  if (components.length === 0 || components.length > 3) {
    throw new RangeError('Section must contain between 1 and 3 Text Display components.');
  }
  if (!accessory || typeof accessory !== 'object') {
    throw new Error('Section requires an accessory (thumbnail(...) or button(...)).');
  }
  return {
    type: COMPONENT_TYPES.SECTION,
    components,
    accessory
  };
}

/**
 * Components V2 Separator (type 14).
 */
function separator(options = {}) {
  const spacing = options.spacing === 'large' || options.spacing === 2 ? 2 : 1;
  return {
    type: COMPONENT_TYPES.SEPARATOR,
    divider: options.divider !== false,
    spacing
  };
}

/**
 * Components V2 Media Gallery (type 12).
 */
function gallery(items) {
  const list = (Array.isArray(items) ? items : [items]).map((item) => {
    if (typeof item === 'string') {
      return { media: { url: item } };
    }
    return {
      media: { url: String(item.url || (item.media && item.media.url)) },
      ...(item.description ? { description: truncate(String(item.description), 1024) } : {}),
      ...(item.spoiler ? { spoiler: true } : {})
    };
  });
  if (list.length === 0 || list.length > 10) {
    throw new RangeError(`Media Gallery requires between 1 and 10 items (got ${list.length}).`);
  }
  return {
    type: COMPONENT_TYPES.MEDIA_GALLERY,
    items: list
  };
}

/**
 * Components V2 File display (type 13).
 */
function file(url, options = {}) {
  return {
    type: COMPONENT_TYPES.FILE,
    file: { url: String(url) },
    ...(options.spoiler ? { spoiler: true } : {})
  };
}

/**
 * Components V2 Container (type 17) — styled card with left accent bar replacing legacy embeds.
 */
function container(components, options = {}) {
  const children = (Array.isArray(components) ? components : [components])
    .filter(Boolean)
    .map((c) => (typeof c === 'string' ? text(c) : c));

  if (children.length === 0) {
    throw new Error('Container must include at least 1 component.');
  }

  return {
    type: COMPONENT_TYPES.CONTAINER,
    ...(options.color !== undefined ? { accent_color: resolveColor(options.color) } : {}),
    ...(options.spoiler ? { spoiler: true } : {}),
    components: children
  };
}

/**
 * Counts total components & text characters recursively to prevent Discord 50035 errors on V2 payloads.
 */
function validateV2Components(components) {
  let componentCount = 0;
  let textChars = 0;
  const errors = [];

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    componentCount += 1;
    if (node.type === COMPONENT_TYPES.TEXT_DISPLAY && typeof node.content === 'string') {
      textChars += node.content.length;
    }
    if (Array.isArray(node.components)) {
      for (const child of node.components) walk(child);
    }
    if (node.accessory) walk(node.accessory);
  }

  for (const root of Array.isArray(components) ? components : []) {
    walk(root);
  }

  if (componentCount > CV2_LIMITS.MAX_COMPONENTS) {
    errors.push(`Too many components: ${componentCount} (max ${CV2_LIMITS.MAX_COMPONENTS}).`);
  }
  if (textChars > CV2_LIMITS.MAX_TEXT_LENGTH) {
    errors.push(`Combined text length ${textChars} exceeds ${CV2_LIMITS.MAX_TEXT_LENGTH} chars.`);
  }

  return { valid: errors.length === 0, componentCount, textChars, errors };
}

/**
 * Creates a ready-to-send Discord Components V2 message payload with `IS_COMPONENTS_V2` flag set automatically.
 */
function v2Message(components, options = {}) {
  const list = (Array.isArray(components) ? components : [components])
    .filter(Boolean)
    .map((c) => (typeof c === 'string' ? text(c) : c));

  const check = validateV2Components(list);
  if (!check.valid && options.validate !== false) {
    throw new Error(`Invalid Components V2 payload: ${check.errors.join('; ')}`);
  }

  let flags = MESSAGE_FLAGS.IS_COMPONENTS_V2 | (options.flags || 0);
  if (options.ephemeral) flags |= MESSAGE_FLAGS.EPHEMERAL;
  if (options.silent) flags |= MESSAGE_FLAGS.SUPPRESS_NOTIFICATIONS;

  return {
    flags,
    components: list,
    ...(options.allowedMentions ? { allowed_mentions: options.allowedMentions } : {})
  };
}

// --- Modal Builder (Classic + 2026 Label Components) ---

/**
 * 2026 Discord Modal Label wrapper (type 18).
 */
function label(spec) {
  const opts = spec || {};
  return {
    type: COMPONENT_TYPES.LABEL,
    label: truncate(String(opts.label || ''), 45),
    ...(opts.description ? { description: truncate(String(opts.description), 100) } : {}),
    component: opts.component
  };
}

/**
 * Builds a complete Discord Modal JSON payload from a concise field list.
 * Supports classic ActionRow TextInputs (default for maximum compatibility) OR 2026 Label wrappers (`useLabels: true`).
 */
function modal(spec) {
  const opts = spec || {};
  const customId = String(opts.id || opts.custom_id || '');
  if (!customId) throw new Error('modal() requires an "id".');
  if (!opts.title) throw new Error('modal() requires a "title".');

  const fields = Array.isArray(opts.fields) ? opts.fields : [];
  if (fields.length === 0 || fields.length > 5) {
    throw new RangeError(`Discord modals support 1 to 5 fields (got ${fields.length}).`);
  }

  const useLabels = opts.useLabels === true;

  const components = fields.map((field) => {
    const style = typeof field.style === 'number'
      ? field.style
      : (TEXT_INPUT_STYLES[String(field.style || 'short').toLowerCase()] || TEXT_INPUT_STYLES.short);

    const inputComp = field.component || {
      type: COMPONENT_TYPES.TEXT_INPUT,
      custom_id: String(field.id || field.custom_id),
      style,
      ...(!useLabels ? { label: truncate(String(field.label || field.id), 45) } : {}),
      ...(field.placeholder ? { placeholder: truncate(String(field.placeholder), 100) } : {}),
      ...(field.value !== undefined ? { value: String(field.value) } : {}),
      ...(field.minLength !== undefined ? { min_length: field.minLength } : {}),
      ...(field.maxLength !== undefined ? { max_length: field.maxLength } : {}),
      required: field.required !== false
    };

    if (useLabels) {
      return label({
        label: field.label || field.id,
        description: field.description,
        component: inputComp
      });
    }

    return row(inputComp);
  });

  return {
    custom_id: customId,
    title: truncate(String(opts.title), 45),
    components
  };
}

// --- Compact Custom ID State Codec & ComponentRouter ---

/**
 * Encodes a route name and key/value params into a Discord-safe custom_id (<=100 chars).
 * Example: `encodeCustomId('ticket:close', { id: 42 })` -> `'ticket:close|id=42'`
 */
function encodeCustomId(route, params) {
  const cleanRoute = String(route || '').trim();
  if (!cleanRoute || cleanRoute.includes('|')) {
    throw new Error('Route must be non-empty and cannot contain "|".');
  }
  if (!params || Object.keys(params).length === 0) {
    if (cleanRoute.length > CV2_LIMITS.MAX_CUSTOM_ID) {
      throw new RangeError(`Custom ID exceeds ${CV2_LIMITS.MAX_CUSTOM_ID} chars.`);
    }
    return cleanRoute;
  }

  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) {
      query.set(k, String(v));
    }
  }
  const encoded = `${cleanRoute}|${query.toString()}`;
  if (encoded.length > CV2_LIMITS.MAX_CUSTOM_ID) {
    throw new RangeError(`Encoded custom_id "${encoded}" exceeds Discord's ${CV2_LIMITS.MAX_CUSTOM_ID}-char limit (${encoded.length}).`);
  }
  return encoded;
}

/**
 * Decodes a custom_id created by `encodeCustomId()`.
 */
function decodeCustomId(customId) {
  const str = String(customId || '');
  const sepIdx = str.indexOf('|');
  if (sepIdx === -1) {
    return { route: str, params: {} };
  }
  const route = str.slice(0, sepIdx);
  const query = new URLSearchParams(str.slice(sepIdx + 1));
  const params = {};
  for (const [k, v] of query.entries()) {
    params[k] = v;
  }
  return { route, params };
}

/**
 * Routes Discord button, select menu, and modal interactions cleanly by route name or wildcard prefix.
 */
class ComponentRouter {
  constructor() {
    this._routes = [];
  }

  on(routeOrPattern, handler, options = {}) {
    if (typeof handler !== 'function') {
      throw new TypeError('Component route handler must be a function.');
    }
    const matcher = routeOrPattern instanceof RegExp
      ? (route) => routeOrPattern.test(route)
      : (route) => {
          const pattern = String(routeOrPattern);
          if (pattern.endsWith('*')) {
            return route.startsWith(pattern.slice(0, -1));
          }
          return route === pattern;
        };

    this._routes.push({
      pattern: routeOrPattern,
      matcher,
      handler,
      kind: options.kind || 'any'
    });
    return this;
  }

  button(routeOrPattern, handler) {
    return this.on(routeOrPattern, handler, { kind: 'button' });
  }

  select(routeOrPattern, handler) {
    return this.on(routeOrPattern, handler, { kind: 'select' });
  }

  modal(routeOrPattern, handler) {
    return this.on(routeOrPattern, handler, { kind: 'modal' });
  }

  async dispatch(interaction, extraContext = {}) {
    const customId = interaction && (interaction.customId || interaction.custom_id);
    if (!customId) return false;

    const { route, params } = decodeCustomId(customId);
    const kind = typeof interaction.isButton === 'function' && interaction.isButton()
      ? 'button'
      : (typeof interaction.isAnySelectMenu === 'function' && interaction.isAnySelectMenu())
        ? 'select'
        : (typeof interaction.isModalSubmit === 'function' && interaction.isModalSubmit())
          ? 'modal'
          : 'any';

    for (const entry of this._routes) {
      if (entry.kind !== 'any' && kind !== 'any' && entry.kind !== kind) continue;
      if (entry.matcher(route)) {
        await entry.handler({
          interaction,
          route,
          params,
          customId,
          ...extraContext
        });
        return true;
      }
    }
    return false;
  }
}

module.exports = {
  COMPONENT_TYPES,
  BUTTON_STYLES,
  TEXT_INPUT_STYLES,
  MESSAGE_FLAGS,
  CV2_LIMITS,
  button,
  row,
  stringSelect,
  userSelect,
  roleSelect,
  channelSelect,
  mentionableSelect,
  text,
  thumbnail,
  section,
  separator,
  gallery,
  file,
  container,
  label,
  modal,
  validateV2Components,
  v2Message,
  encodeCustomId,
  decodeCustomId,
  ComponentRouter,
  createComponentRouter: () => new ComponentRouter()
};
