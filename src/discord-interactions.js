'use strict';

const { randomId } = require('./crypto-utils.js');
const { COLORS, resolveColor, truncate } = require('./discord-utils.js');
const { button, row, stringSelect, modal, MESSAGE_FLAGS } = require('./discord-components.js');

/**
 * 1-Line Interactive Discord Helpers:
 * - smartReply (never crashes with 40060 Interaction Already Acknowledged, modern flags)
 * - replySuccess / replyError / replyWarn / replyInfo
 * - confirm() -> Promise<boolean>
 * - paginate() & paginateItems() -> 1-line button pagination with auto-disable
 * - promptModal() -> shows modal, awaits submit, returns clean { values } map
 * - selectPrompt() -> 1-line dropdown picker
 */

function normalizeReplyOptions(input) {
  const payload = typeof input === 'string' ? { content: input } : { ...(input || {}) };
  if (payload.ephemeral) {
    payload.flags = (payload.flags || 0) | MESSAGE_FLAGS.EPHEMERAL;
    delete payload.ephemeral;
  }
  return payload;
}

/**
 * Safely replies to any Discord interaction regardless of whether it was already deferred or replied to.
 */
async function smartReply(interaction, input, options = {}) {
  const payload = normalizeReplyOptions(
    typeof input === 'string' ? { content: input, ...options } : { ...input, ...options }
  );

  if (interaction.deferred && !interaction.replied) {
    // editReply does not accept Ephemeral flag; remove if only ephemeral was set
    const editPayload = { ...payload };
    if (editPayload.flags === MESSAGE_FLAGS.EPHEMERAL) delete editPayload.flags;
    return interaction.editReply(editPayload);
  }

  if (interaction.replied) {
    return interaction.followUp(payload);
  }

  return interaction.reply(payload);
}

function createStatusEmbed(kind, message, options = {}) {
  const styles = {
    success: { icon: '✅', color: COLORS.Success, defaultTitle: options.locale === 'de' ? 'Erfolgreich' : 'Success' },
    error: { icon: '❌', color: COLORS.Error, defaultTitle: options.locale === 'de' ? 'Fehler' : 'Error' },
    warn: { icon: '⚠️', color: COLORS.Warning, defaultTitle: options.locale === 'de' ? 'Warnung' : 'Warning' },
    info: { icon: 'ℹ️', color: COLORS.Info, defaultTitle: 'Info' }
  };
  const s = styles[kind] || styles.info;
  return {
    title: options.title ? `${s.icon} ${options.title}` : `${s.icon} ${s.defaultTitle}`,
    description: truncate(String(message), 4096),
    color: options.color !== undefined ? resolveColor(options.color) : s.color,
    ...(options.footer ? { footer: { text: String(options.footer) } } : {}),
    ...(options.timestamp ? { timestamp: new Date().toISOString() } : {})
  };
}

const replySuccess = (interaction, message, options = {}) =>
  smartReply(interaction, { embeds: [createStatusEmbed('success', message, options)], ephemeral: options.ephemeral });

const replyError = (interaction, message, options = {}) =>
  smartReply(interaction, { embeds: [createStatusEmbed('error', message, options)], ephemeral: options.ephemeral ?? true });

const replyWarn = (interaction, message, options = {}) =>
  smartReply(interaction, { embeds: [createStatusEmbed('warn', message, options)], ephemeral: options.ephemeral });

const replyInfo = (interaction, message, options = {}) =>
  smartReply(interaction, { embeds: [createStatusEmbed('info', message, options)], ephemeral: options.ephemeral });

function disableAllRows(components = []) {
  return components.map((comp) => {
    if (comp && Array.isArray(comp.components)) {
      return {
        ...comp,
        components: comp.components.map((child) => ({ ...child, disabled: true }))
      };
    }
    return comp;
  });
}

function getUserId(interaction) {
  return interaction?.user?.id || interaction?.member?.user?.id || interaction?.author?.id || null;
}

/**
 * 1-line Yes/No confirmation button dialog returning `Promise<boolean>`.
 */
async function confirm(interaction, messageOrOptions, extraOptions = {}) {
  const opts = typeof messageOrOptions === 'string'
    ? { description: messageOrOptions, ...extraOptions }
    : { ...(messageOrOptions || {}) };

  const locale = opts.locale === 'de' ? 'de' : 'en';
  const sessionId = randomId(10);
  const yesId = `confirm:${sessionId}:yes`;
  const noId = `confirm:${sessionId}:no`;
  const authorId = opts.userId || getUserId(interaction);
  const timeoutMs = opts.timeoutMs ?? 30000;

  const confirmRow = row(
    button({
      id: yesId,
      label: opts.confirmLabel || (locale === 'de' ? 'Bestätigen' : 'Confirm'),
      style: opts.danger ? 'danger' : 'success',
      emoji: opts.confirmEmoji || '✅'
    }),
    button({
      id: noId,
      label: opts.cancelLabel || (locale === 'de' ? 'Abbrechen' : 'Cancel'),
      style: 'secondary',
      emoji: opts.cancelEmoji || '✖️'
    })
  );

  const payload = opts.payload || {
    embeds: [{
      title: opts.title || (locale === 'de' ? 'Bestätigung erforderlich' : 'Confirmation Required'),
      description: String(opts.description || ''),
      color: resolveColor(opts.danger ? 'Red' : (opts.color || 'Warning'))
    }],
    components: [confirmRow],
    ephemeral: opts.ephemeral ?? true
  };

  let sent = await smartReply(interaction, { ...payload, fetchReply: true });
  if (!sent || typeof sent.awaitMessageComponent !== 'function') {
    if (typeof interaction.fetchReply === 'function') {
      sent = await interaction.fetchReply();
    }
  }

  if (!sent || typeof sent.awaitMessageComponent !== 'function') {
    throw new Error('confirm() requires a Discord message/interaction supporting awaitMessageComponent().');
  }

  try {
    const clicked = await sent.awaitMessageComponent({
      time: timeoutMs,
      filter: (i) => {
        const cid = i.customId || i.custom_id;
        if (cid !== yesId && cid !== noId) return false;
        if (authorId && getUserId(i) !== authorId) return false;
        return true;
      }
    });

    const accepted = (clicked.customId || clicked.custom_id) === yesId;
    if (typeof clicked.update === 'function') {
      await clicked.update({ components: disableAllRows(payload.components) });
    }
    return accepted;
  } catch {
    if (opts.disableOnTimeout !== false && typeof sent.edit === 'function') {
      try {
        await sent.edit({ components: disableAllRows(payload.components) });
      } catch {
        // Message may have been deleted or ephemeral expired
      }
    }
    return false;
  }
}

/**
 * 1-line Interactive Button Paginator for Embeds, strings, Components V2, or dynamic page renderers.
 */
async function paginate(interaction, pagesOrRenderer, options = {}) {
  const isDynamic = typeof pagesOrRenderer === 'function';
  const totalPages = isDynamic ? Number(options.totalPages || 0) : (Array.isArray(pagesOrRenderer) ? pagesOrRenderer.length : 0);

  if (totalPages <= 0) {
    throw new Error('paginate() requires at least 1 page.');
  }

  const locale = options.locale === 'de' ? 'de' : 'en';
  const timeoutMs = options.timeoutMs ?? 120000;
  const authorId = options.userId || getUserId(interaction);
  const showFirstLast = options.showFirstLast ?? totalPages > 2;
  const showClose = options.showClose !== false;
  const sessionId = randomId(10);
  let pageIndex = Math.max(0, Math.min(totalPages - 1, options.startPage || 0));

  async function renderPage(idx) {
    const raw = isDynamic ? await pagesOrRenderer(idx, totalPages) : pagesOrRenderer[idx];
    let payload;
    if (typeof raw === 'string') {
      payload = { content: raw };
    } else if (raw && (raw.title || raw.description || raw.fields) && !raw.embeds && !raw.components) {
      payload = { embeds: [raw] };
    } else {
      payload = { ...(raw || {}) };
    }

    const buttons = [];
    if (showFirstLast) {
      buttons.push(button({ id: `pg:${sessionId}:first`, emoji: '⏮️', style: 'secondary', disabled: idx === 0 }));
    }
    buttons.push(button({ id: `pg:${sessionId}:prev`, emoji: '◀️', style: 'primary', disabled: idx === 0 }));
    buttons.push(button({ id: `pg:${sessionId}:ind`, label: `${idx + 1} / ${totalPages}`, style: 'secondary', disabled: true }));
    buttons.push(button({ id: `pg:${sessionId}:next`, emoji: '▶️', style: 'primary', disabled: idx >= totalPages - 1 }));
    if (showFirstLast) {
      buttons.push(button({ id: `pg:${sessionId}:last`, emoji: '⏭️', style: 'secondary', disabled: idx >= totalPages - 1 }));
    } else if (showClose) {
      buttons.push(button({ id: `pg:${sessionId}:stop`, emoji: '🗑️', style: 'danger' }));
    }

    const navRow = row(...buttons);
    const existingRows = Array.isArray(payload.components) ? payload.components : [];
    return {
      ...payload,
      components: [...existingRows, navRow],
      ephemeral: options.ephemeral
    };
  }

  const initialPayload = await renderPage(pageIndex);
  let sent = await smartReply(interaction, { ...initialPayload, fetchReply: true });
  if (!sent || typeof sent.createMessageComponentCollector !== 'function') {
    if (typeof interaction.fetchReply === 'function') {
      sent = await interaction.fetchReply();
    }
  }

  if (totalPages === 1 || !sent || typeof sent.createMessageComponentCollector !== 'function') {
    return { message: sent, collector: null, pageIndex };
  }

  const collector = sent.createMessageComponentCollector({ time: timeoutMs });

  collector.on('collect', async (i) => {
    const cid = String(i.customId || i.custom_id || '');
    if (!cid.startsWith(`pg:${sessionId}:`)) return;

    if (authorId && getUserId(i) !== authorId) {
      await smartReply(i, {
        content: locale === 'de' ? 'Nur der Autor dieses Befehls kann die Seiten steuern.' : 'Only the command author can control these pages.',
        ephemeral: true
      });
      return;
    }

    const action = cid.split(':')[2];
    if (action === 'stop') {
      collector.stop('closed');
      if (typeof i.update === 'function') {
        await i.update({ components: disableAllRows((await renderPage(pageIndex)).components) });
      }
      return;
    }

    if (action === 'first') pageIndex = 0;
    else if (action === 'prev') pageIndex = Math.max(0, pageIndex - 1);
    else if (action === 'next') pageIndex = Math.min(totalPages - 1, pageIndex + 1);
    else if (action === 'last') pageIndex = totalPages - 1;

    const nextPayload = await renderPage(pageIndex);
    if (typeof i.update === 'function') {
      await i.update(nextPayload);
    }
  });

  collector.on('end', async (_collected, reason) => {
    if (reason === 'closed') return;
    if (typeof sent.edit === 'function') {
      try {
        const finalPayload = await renderPage(pageIndex);
        await sent.edit({ components: disableAllRows(finalPayload.components) });
      } catch {
        // Ignore if message deleted or ephemeral token expired
      }
    }
  });

  return { message: sent, collector, getPage: () => pageIndex };
}

/**
 * Auto-chunks any array of items into paginated Embeds in 1 call.
 */
async function paginateItems(interaction, items, options = {}) {
  const list = Array.from(items || []);
  const perPage = Math.max(1, options.perPage || 10);
  const totalPages = Math.max(1, Math.ceil(list.length / perPage));
  const color = resolveColor(options.color || 'Blurple');
  const formatItem = typeof options.renderItem === 'function'
    ? options.renderItem
    : (item, globalIdx) => `**${globalIdx + 1}.** ${String(item)}`;

  return paginate(interaction, (pageIdx, total) => {
    const start = pageIdx * perPage;
    const slice = list.slice(start, start + perPage);
    const body = slice.length > 0
      ? slice.map((item, localIdx) => formatItem(item, start + localIdx)).join('\n')
      : (options.emptyText || '(empty)');

    return {
      embeds: [{
        title: options.title || 'List',
        description: truncate(body, 4096),
        color,
        footer: {
          text: options.locale === 'de'
            ? `Seite ${pageIdx + 1} von ${total} • ${list.length} Einträge`
            : `Page ${pageIdx + 1} of ${total} • ${list.length} items`
        }
      }]
    };
  }, { ...options, totalPages });
}

/**
 * 1-line Modal prompt: shows a modal, awaits user submission, and returns extracted field values.
 */
async function promptModal(interaction, spec) {
  if (!interaction || typeof interaction.showModal !== 'function' || typeof interaction.awaitModalSubmit !== 'function') {
    throw new Error('promptModal() requires a Discord interaction supporting showModal() and awaitModalSubmit().');
  }

  const modalId = spec.id || `modal:${randomId(10)}`;
  const timeoutMs = spec.timeoutMs ?? 120000;
  const authorId = spec.userId || getUserId(interaction);
  const built = modal({ ...spec, id: modalId });

  await interaction.showModal(built);

  try {
    const submission = await interaction.awaitModalSubmit({
      time: timeoutMs,
      filter: (i) => {
        const cid = i.customId || i.custom_id;
        if (cid !== modalId) return false;
        if (authorId && getUserId(i) !== authorId) return false;
        return true;
      }
    });

    const values = {};
    for (const field of spec.fields || []) {
      const fid = String(field.id || field.custom_id);
      if (submission.fields && typeof submission.fields.getTextInputValue === 'function') {
        try {
          values[fid] = submission.fields.getTextInputValue(fid);
        } catch {
          values[fid] = '';
        }
      } else if (submission.values && fid in submission.values) {
        values[fid] = submission.values[fid];
      }
    }

    return { submitted: true, timedOut: false, values, submission };
  } catch {
    return { submitted: false, timedOut: true, values: {}, submission: null };
  }
}

/**
 * 1-line interactive String Select Menu prompt.
 */
async function selectPrompt(interaction, spec) {
  const selectId = spec.id || `select:${randomId(10)}`;
  const timeoutMs = spec.timeoutMs ?? 60000;
  const authorId = spec.userId || getUserId(interaction);

  const menuRow = row(stringSelect({
    id: selectId,
    placeholder: spec.placeholder,
    options: spec.options,
    minValues: spec.minValues,
    maxValues: spec.maxValues
  }));

  const payload = {
    content: spec.content || undefined,
    embeds: spec.embeds || undefined,
    components: [menuRow],
    ephemeral: spec.ephemeral ?? true
  };

  let sent = await smartReply(interaction, { ...payload, fetchReply: true });
  if (!sent || typeof sent.awaitMessageComponent !== 'function') {
    if (typeof interaction.fetchReply === 'function') {
      sent = await interaction.fetchReply();
    }
  }

  try {
    const picked = await sent.awaitMessageComponent({
      time: timeoutMs,
      filter: (i) => {
        const cid = i.customId || i.custom_id;
        if (cid !== selectId) return false;
        if (authorId && getUserId(i) !== authorId) return false;
        return true;
      }
    });

    if (spec.disableAfterSelect !== false && typeof picked.update === 'function') {
      await picked.update({ components: disableAllRows(payload.components) });
    }

    return {
      selected: true,
      timedOut: false,
      values: Array.isArray(picked.values) ? picked.values : [],
      interaction: picked
    };
  } catch {
    if (typeof sent.edit === 'function') {
      try {
        await sent.edit({ components: disableAllRows(payload.components) });
      } catch {}
    }
    return { selected: false, timedOut: true, values: [], interaction: null };
  }
}

module.exports = {
  smartReply,
  createStatusEmbed,
  replySuccess,
  replyError,
  replyWarn,
  replyInfo,
  confirm,
  paginate,
  paginateItems,
  promptModal,
  selectPrompt
};
