'use strict';

/**
 * Zero-Dependency SVG Card, Chart & Live Badge Generator:
 * - Discord Rank Cards, Welcome Banners, Server Stats Cards, Sparkline Charts & Status Badges
 * - 100% pure JS/SVG — runs cleanly on ANY Pterodactyl container without native `canvas` / C++ / Cairo!
 */

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeHex(color, fallback = '#5865F2') {
  const s = String(color || '').trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s)) return s;
  if (/^([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s)) return `#${s}`;
  return fallback;
}

function initialsFromName(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Renders a crisp glassmorphic Discord XP Rank Card as SVG.
 */
function renderRankCard(options = {}) {
  const username = esc(options.username || 'User');
  const subtitle = esc(options.subtitle || '');
  const level = Number(options.level ?? 1);
  const rank = options.rank !== undefined && options.rank !== null ? `#${options.rank}` : '';
  const currentXp = Math.max(0, Number(options.currentXp ?? 0));
  const requiredXp = Math.max(1, Number(options.requiredXp ?? 100));
  const ratio = Math.max(0, Math.min(1, currentXp / requiredXp));
  const accent = normalizeHex(options.accentColor, '#5865F2');
  const bg = normalizeHex(options.bgColor, '#141722');
  const statusColor = { online: '#57F287', idle: '#FEE75C', dnd: '#ED4245', offline: '#747F8D' }[options.status || 'online'] || '#57F287';

  const barWidth = 530;
  const fillWidth = Math.max(12, Math.round(barWidth * ratio));
  const initials = esc(initialsFromName(options.username));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="220" viewBox="0 0 760 220" role="img" aria-label="Rank Card for ${username}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="#1E2235"/>
    </linearGradient>
    <linearGradient id="barGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="#9B84FF"/>
    </linearGradient>
  </defs>
  <rect width="760" height="220" rx="22" fill="url(#bgGrad)"/>
  <rect x="1.5" y="1.5" width="757" height="217" rx="21" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>
  <circle cx="105" cy="110" r="56" fill="#23283B" stroke="${accent}" stroke-width="4"/>
  <text x="105" y="122" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="34" font-weight="700">${initials}</text>
  <circle cx="145" cy="148" r="13" fill="${bg}"/>
  <circle cx="145" cy="148" r="9" fill="${statusColor}"/>
  <text x="190" y="78" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="30" font-weight="700">${username}</text>
  ${subtitle ? `<text x="190" y="104" fill="#9AA3BA" font-family="system-ui,sans-serif" font-size="15">${subtitle}</text>` : ''}
  <text x="720" y="68" text-anchor="end" fill="#9AA3BA" font-family="system-ui,sans-serif" font-size="16" font-weight="600">${rank ? `RANK <tspan fill="#FFFFFF" font-size="24">${esc(rank)}</tspan>   ` : ''}LEVEL <tspan fill="${accent}" font-size="28" font-weight="800">${level}</tspan></text>
  <text x="720" y="138" text-anchor="end" fill="#B5BAC1" font-family="system-ui,sans-serif" font-size="15">${currentXp.toLocaleString('en-US')} / ${requiredXp.toLocaleString('en-US')} XP (${Math.round(ratio * 100)}%)</text>
  <rect x="190" y="150" width="${barWidth}" height="22" rx="11" fill="#23283B"/>
  <rect x="190" y="150" width="${fillWidth}" height="22" rx="11" fill="url(#barGrad)"/>
</svg>`;
}

/**
 * Renders a sleek Discord Welcome Banner as SVG.
 */
function renderWelcomeCard(options = {}) {
  const username = esc(options.username || 'New Member');
  const serverName = esc(options.serverName || 'Discord Server');
  const memberCount = options.memberCount ? `Member #${options.memberCount}` : '';
  const subtitle = esc(options.subtitle || (memberCount ? `Welcome to ${options.serverName || 'the server'} · ${memberCount}` : `Welcome to ${options.serverName || 'the server'}!`));
  const accent = normalizeHex(options.accentColor, '#5865F2');
  const initials = esc(initialsFromName(options.username));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="240" viewBox="0 0 800 240" role="img" aria-label="Welcome ${username}">
  <defs>
    <linearGradient id="wBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#111420"/>
      <stop offset="100%" stop-color="#1D2238"/>
    </linearGradient>
  </defs>
  <rect width="800" height="240" rx="22" fill="url(#wBg)"/>
  <rect x="0" y="0" width="800" height="8" rx="4" fill="${accent}"/>
  <circle cx="400" cy="78" r="44" fill="#23283B" stroke="${accent}" stroke-width="4"/>
  <text x="400" y="90" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="28" font-weight="700">${initials}</text>
  <text x="400" y="158" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="30" font-weight="800">${username}</text>
  <text x="400" y="190" text-anchor="middle" fill="#9AA3BA" font-family="system-ui,sans-serif" font-size="16">${subtitle}</text>
  <text x="400" y="218" text-anchor="middle" fill="${accent}" font-family="system-ui,sans-serif" font-size="13" font-weight="600">${serverName}</text>
</svg>`;
}

/**
 * Renders a multi-metric Server Stats Overview Card as SVG.
 */
function renderStatsCard(options = {}) {
  const title = esc(options.title || 'Server Stats');
  const accent = normalizeHex(options.accentColor, '#5865F2');
  const stats = Array.isArray(options.stats) ? options.stats.slice(0, 4) : [];
  const width = 760;
  const colW = stats.length > 0 ? Math.floor((width - 60) / stats.length) : 180;

  const cards = stats.map((s, idx) => {
    const x = 30 + idx * colW;
    return `<g transform="translate(${x}, 72)">
      <rect width="${colW - 14}" height="108" rx="14" fill="#1C2030" stroke="#2A2F42"/>
      <text x="16" y="34" fill="#9AA3BA" font-family="system-ui,sans-serif" font-size="13" font-weight="600">${esc(s.label)}</text>
      <text x="16" y="72" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="26" font-weight="800">${esc(s.value)}</text>
      ${s.delta ? `<text x="16" y="96" fill="#57F287" font-family="system-ui,sans-serif" font-size="12" font-weight="600">${esc(s.delta)}</text>` : ''}
    </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="210" viewBox="0 0 ${width} 210" role="img" aria-label="${title}">
  <rect width="${width}" height="210" rx="20" fill="#121520" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>
  <text x="30" y="44" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="22" font-weight="700">${title}</text>
  ${cards}
</svg>`;
}

/**
 * Renders a smooth Sparkline Line Chart SVG for live dashboard metrics (ping, commands/min, RAM).
 */
function renderSparkline(values, options = {}) {
  const nums = (Array.isArray(values) ? values : []).map(Number).filter(Number.isFinite);
  const width = options.width || 320;
  const height = options.height || 80;
  const pad = 8;
  const color = normalizeHex(options.color, '#5865F2');

  if (nums.length < 2) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><line x1="${pad}" y1="${height / 2}" x2="${width - pad}" y2="${height / 2}" stroke="${color}" stroke-width="2"/></svg>`;
  }

  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const stepX = (width - pad * 2) / (nums.length - 1);

  const points = nums.map((v, i) => {
    const x = Number((pad + i * stepX).toFixed(1));
    const y = Number((height - pad - ((v - min) / span) * (height - pad * 2)).toFixed(1));
    return `${x},${y}`;
  });

  const areaPoints = `${pad},${height - pad} ${points.join(' ')} ${width - pad},${height - pad}`;
  const lastPoint = points[points.length - 1].split(',');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(options.label || 'Sparkline')}">
  <defs>
    <linearGradient id="spFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="${color}" stop-opacity="0.0"/>
    </linearGradient>
  </defs>
  ${options.fill !== false ? `<polygon points="${areaPoints}" fill="url(#spFill)"/>` : ''}
  <polyline fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${points.join(' ')}"/>
  <circle cx="${lastPoint[0]}" cy="${lastPoint[1]}" r="3.5" fill="${color}"/>
</svg>`;
}

/**
 * Renders a Shields.io-style live status badge SVG (e.g. for `/api/badge.svg` in dashboards & READMEs).
 */
function renderBadge(options = {}) {
  const label = String(options.label || 'status');
  const value = String(options.value || 'online');
  const color = normalizeHex(options.color, '#57F287');
  const labelBg = normalizeHex(options.labelColor, '#2B2D31');

  const labelW = Math.max(40, label.length * 7 + 16);
  const valueW = Math.max(40, value.length * 7 + 16);
  const totalW = labelW + valueW;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="22" viewBox="0 0 ${totalW} 22" role="img" aria-label="${esc(label)}: ${esc(value)}">
  <clipPath id="r"><rect width="${totalW}" height="22" rx="4" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${labelW}" height="22" fill="${labelBg}"/>
    <rect x="${labelW}" width="${valueW}" height="22" fill="${color}"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,sans-serif" font-size="11" font-weight="600">
    <text x="${labelW / 2}" y="15">${esc(label)}</text>
    <text x="${labelW + valueW / 2}" y="15" fill="#111">${esc(value)}</text>
  </g>
</svg>`;
}

module.exports = {
  renderRankCard,
  renderWelcomeCard,
  renderStatsCard,
  renderSparkline,
  renderBadge
};
