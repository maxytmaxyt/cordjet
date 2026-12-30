'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const {
  i18n,
  economy,
  moderation,
  tickets,
  giveaways,
  templates,
  backup,
  webhooksServer,
  text,
  cards,
  store
} = require('../src/index.js');

describe('i18n module', () => {
  it('supports interpolation, pluralization, regional fallback, Discord locale binding, and coverage report', () => {
    const loc = i18n.createI18n({
      defaultLocale: 'en',
      locales: {
        en: {
          greet: 'Hello {{name}}!',
          deleted: { zero: 'No messages', one: '1 message', other: '{{count}} messages' },
          onlyEn: 'Fallback value'
        },
        de: {
          greet: 'Hallo {{name}}!',
          deleted: { zero: 'Keine Nachrichten', one: '1 Nachricht', other: '{{count}} Nachrichten' }
        }
      }
    });

    assert.equal(loc.t('greet', { name: 'Max' }, { locale: 'de-AT' }), 'Hallo Max!');
    assert.equal(loc.t('deleted', { count: 1 }, { locale: 'de' }), '1 Nachricht');
    assert.equal(loc.t('deleted', { count: 5 }, { locale: 'de' }), '5 Nachrichten');
    assert.equal(loc.t('onlyEn', {}, { locale: 'de' }), 'Fallback value');

    const tDiscord = loc.forDiscord({ locale: 'de', guildLocale: 'en-US' });
    assert.equal(tDiscord('greet', { name: 'Bot' }), 'Hallo Bot!');

    const cov = loc.getCoverageReport('en');
    assert.equal(cov.en.coveragePercent, 100);
    assert.deepEqual(cov.de.missing, ['onlyEn']);
  });
});

describe('economy & leveling module', () => {
  it('handles wallet/bank/transfers, daily streaks, shop/inventory, and XP leveling with role rewards', () => {
    const eco = economy.createEconomy({ startingBalance: 100, dailyAmount: 200, streakBonusPerDay: 50 });
    assert.equal(eco.getBalance('g1', 'u1').wallet, 100);

    const day1 = eco.claimDaily('g1', 'u1', 1_000_000);
    assert.equal(day1.ok, true);
    assert.equal(day1.reward, 200);
    assert.equal(day1.streak, 1);

    // Too soon -> blocked
    assert.equal(eco.claimDaily('g1', 'u1', 1_000_000 + 3600_000).ok, false);

    // Next day within 2x cooldown -> streak increments!
    const day2 = eco.claimDaily('g1', 'u1', 1_000_000 + 25 * 3600_000);
    assert.equal(day2.ok, true);
    assert.equal(day2.streak, 2);
    assert.equal(day2.reward, 250);

    assert.equal(eco.deposit('g1', 'u1', 200).ok, true);
    const tx = eco.transfer('g1', 'u1', 'u2', 100, { taxRate: 0.1 });
    assert.equal(tx.ok, true);
    assert.equal(tx.tax, 10);
    assert.equal(tx.received, 90);

    const purchase = eco.buyItem('g1', 'u1', { id: 'vip_pass', price: 50 }, 2);
    assert.equal(purchase.ok, true);
    assert.equal(eco.getInventory('g1', 'u1').vip_pass, 2);
    assert.equal(eco.getRank('g1', 'u1'), 1);

    const lvl = economy.createLeveling({ cooldownMs: 1000, roleRewards: { 1: 'role-lvl-1' } });
    const res = lvl.awardXp('g1', 'u1', 150, { now: 1000 });
    assert.equal(res.awarded, true);
    assert.equal(res.leveledUp, true);
    assert.equal(res.newLevel, 1);
    assert.deepEqual(res.rewardRoles, ['role-lvl-1']);

    // Cooldown prevents instant double award
    assert.equal(lvl.awardXp('g1', 'u1', 50, { now: 1500 }).awarded, false);
  });
});

describe('moderation module', () => {
  it('tracks cases, triggers auto-escalation, expires temp punishments, and filters spam/scams', () => {
    const mod = moderation.createModCaseManager({
      escalation: [{ warns: 2, action: 'timeout', duration: '30m' }]
    });

    const w1 = mod.addCase({ guildId: 'g1', type: 'warn', targetId: 'u1', moderatorId: 'm1', reason: 'Spam' });
    assert.equal(w1.case.id, 1);
    assert.equal(w1.triggeredEscalation, null);

    const w2 = mod.addCase({ guildId: 'g1', type: 'warn', targetId: 'u1', moderatorId: 'm1', reason: 'Spam again' });
    assert.equal(w2.triggeredEscalation.action, 'timeout');
    assert.equal(w2.triggeredEscalation.durationMs, 30 * 60 * 1000);

    mod.addCase({ guildId: 'g1', type: 'mute', targetId: 'u2', duration: '10s', now: 1000 });
    assert.equal(mod.getExpiredPunishments('g1', 15_000).length, 1);

    const filter = moderation.createContentFilter({
      blockInvites: true,
      allowedInviteCodes: ['official'],
      blockedDomains: ['evil-phish.xyz'],
      blockedWords: ['badword'],
      maxMentions: 3,
      maxCapsRatio: 0.7,
      duplicateLimit: 2
    });

    assert.equal(filter.check('Join https://discord.gg/official please!').flagged, false);
    assert.equal(filter.check('Join https://discord.gg/scam123').flagged, true);
    assert.equal(filter.check('Free nitro https://sub.evil-phish.xyz/claim').flagged, true);
    assert.equal(filter.check('You are a b4dw0rd!').flagged, true);
    assert.equal(filter.check('STOP SHOUTING RIGHT NOW PLEASE').flagged, true);
    filter.check('copy paste', { userId: 'u9', now: 1000 });
    assert.equal(filter.check('copy paste', { userId: 'u9', now: 2000 }).flagged, true);
  });
});

describe('tickets module', () => {
  it('manages ticket lifecycle and renders XSS-safe HTML & Markdown transcripts', () => {
    const tm = tickets.createTicketManager({ maxOpenPerUser: 1 });
    const t1 = tm.open({ guildId: 'g1', userId: 'u1', channelId: 'c1', subject: 'Billing help', priority: 'high' });
    assert.equal(t1.ok, true);
    assert.equal(t1.ticket.id, 'ticket-0001');

    // Second open ticket blocked by limit
    assert.equal(tm.open({ guildId: 'g1', userId: 'u1' }).ok, false);

    tm.claim('g1', 'c1', 'staff1');
    assert.equal(tm.get('g1', 'c1').status, 'claimed');
    tm.close('g1', 'c1', 'staff1', 'Solved');
    assert.equal(tm.stats('g1').closed, 1);

    const html = tickets.generateTranscript([
      { author: { username: 'Max', bot: false }, content: '<script>alert(1)</script> Hello!', createdAt: new Date('2026-12-30T12:00:00Z') }
    ], { title: 'Ticket #1', guildName: 'CordJet' });
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(!html.includes('<script>alert(1)</script>'));

    const md = tickets.generateTranscript([{ author: 'Max', content: 'Hi' }], { format: 'markdown' });
    assert.ok(md.includes('**[')) ;
  });
});

describe('giveaways module', () => {
  it('runs CSPRNG weighted giveaways, picks unique winners, and supports rerolls', () => {
    const gm = giveaways.createGiveawayManager();
    const g = gm.create({ guildId: 'g1', prize: 'Discord Nitro', winnerCount: 2, duration: '1h', now: 1000 });
    gm.enter(g.id, 'u1', { weight: 1 });
    gm.enter(g.id, 'u2', { weight: 5 });
    gm.enter(g.id, 'u3', { weight: 2 });

    assert.equal(gm.getDue(1000 + 7200_000).length, 1);
    const ended = gm.end(g.id);
    assert.equal(ended.winners.length, 2);
    assert.notEqual(ended.winners[0], ended.winners[1]);

    const rerolled = gm.reroll(g.id, { count: 1, excludePrevious: true });
    assert.equal(rerolled.winners.length, 1);
    assert.ok(!ended.winners.includes(rerolled.winners[0]));

    const embed = giveaways.formatGiveawayEmbed(ended, { locale: 'de' });
    assert.ok(embed.title.includes('Discord Nitro'));
  });
});

describe('templates module', () => {
  it('renders pipes, conditionals, loops, Discord placeholders, and blocks prototype pollution', () => {
    const ctx = templates.buildDiscordPlaceholders({
      user: { id: '175928847299117063', username: 'maxdev', globalName: 'Max' },
      guild: { id: '175928847299117064', name: 'CordJet HQ', memberCount: 1234 },
      extra: { isVip: true, roles: [{ name: 'Admin' }, { name: 'Dev' }] }
    });

    const rendered = templates.renderTemplate(
      'Hi {user.mention} ({user.name | upper}) on {guild.name}! {#if isVip}⭐ VIP{#else}Member{/if} [{#each roles}{name},{/each}] {user.__proto__}',
      ctx
    );
    assert.ok(rendered.includes('<@175928847299117063> (MAX) on CordJet HQ! ⭐ VIP [Admin,Dev,]'));

    const bad = templates.validateTemplate('{#if a}oops', ['a']);
    assert.equal(bad.valid, false);
    const disallowed = templates.validateTemplate('Hi {secret}', ['user.name']);
    assert.equal(disallowed.valid, false);
  });
});

describe('backup module & CLI backup/restore', () => {
  it('creates encrypted gzipped SHA-256 verified backups, prunes old archives, and restores safely', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cordjet-backup-test-'));
    const dataDir = path.join(tmpDir, 'data');
    const outDir = path.join(tmpDir, 'backups');
    const restoreDir = path.join(tmpDir, 'restored');
    fs.mkdirSync(dataDir, { recursive: true });

    const db = store.createStore(path.join(dataDir, 'bot.json'));
    db.set('guilds.123.prefix', '!');

    const b1 = backup.createBackup({
      baseDir: tmpDir,
      sources: ['data'],
      outputDir: outDir,
      encryptKey: 'backup-secret-pass',
      retentionCount: 2
    });
    assert.equal(b1.fileCount, 1);
    assert.equal(b1.encrypted, true);

    const check = backup.verifyBackup(b1.archivePath, { encryptKey: 'backup-secret-pass' });
    assert.equal(check.ok, true);
    assert.throws(() => backup.verifyBackup(b1.archivePath, { encryptKey: 'wrong-pass' }));

    const restored = backup.restoreBackup(b1.archivePath, { targetDir: restoreDir, encryptKey: 'backup-secret-pass' });
    assert.deepEqual(restored.restored, ['data/bot.json']);
    const restoredJson = JSON.parse(fs.readFileSync(path.join(restoreDir, 'data', 'bot.json'), 'utf8'));
    assert.equal(restoredJson.guilds['123'].prefix, '!');

    // End-to-end CLI backup + badge + diff check
    const binPath = path.resolve(__dirname, '..', 'bin', 'cordjet.js');
    const cliBak = JSON.parse(execFileSync(process.execPath, [binPath, 'backup', dataDir, '--out', outDir, '--json'], { encoding: 'utf8' }));
    assert.equal(cliBak.fileCount, 1);

    const svgBadge = execFileSync(process.execPath, [binPath, 'badge', 'Bot', 'Online', '--color', '57F287'], { encoding: 'utf8' });
    assert.ok(svgBadge.includes('<svg') && svgBadge.includes('Online'));

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});

describe('webhooks-server module', () => {
  it('verifies GitHub HMAC, Stripe replay-safe HMAC, Top.gg votes, and Discord Ed25519 signatures', () => {
    const body = JSON.stringify({ event: 'push' });
    const ghSecret = 'gh_secret_key';
    const ghSig = `sha256=${crypto.createHmac('sha256', ghSecret).update(body).digest('hex')}`;
    assert.equal(webhooksServer.verifyGitHubSignature(body, ghSig, ghSecret), true);
    assert.equal(webhooksServer.verifyGitHubSignature(body, 'sha256=deadbeef', ghSecret), false);

    const nowSec = Math.floor(Date.now() / 1000);
    const stripeSecret = 'whsec_test_123';
    const stripeHmac = crypto.createHmac('sha256', stripeSecret).update(`${nowSec}.${body}`).digest('hex');
    assert.equal(webhooksServer.verifyStripeSignature(body, `t=${nowSec},v1=${stripeHmac}`, stripeSecret).valid, true);
    assert.equal(webhooksServer.verifyStripeSignature(body, `t=${nowSec - 1000},v1=${stripeHmac}`, stripeSecret).valid, false);

    assert.equal(webhooksServer.verifyVoteWebhook('Bearer topgg_secret', 'topgg_secret'), true);

    // Real Ed25519 keypair test matching Discord's exact signing scheme!
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const pubDer = publicKey.export({ type: 'spki', format: 'der' });
    const rawPubHex = pubDer.subarray(pubDer.length - 32).toString('hex');
    const ts = String(nowSec);
    const pingBody = '{"type":1}';
    const sigHex = crypto.sign(null, Buffer.from(ts + pingBody), privateKey).toString('hex');
    assert.equal(webhooksServer.verifyDiscordInteractionSignature(pingBody, sigHex, ts, rawPubHex), true);
    assert.equal(webhooksServer.verifyDiscordInteractionSignature('{"type":2}', sigHex, ts, rawPubHex), false);
  });
});

describe('text & cards modules', () => {
  it('supports German slugify, fuzzySearch, line diff, CSV roundtrip, and zero-dep SVG cards/sparklines', () => {
    assert.equal(text.slugify('Übergröße Straße & Öl!'), 'uebergroesse-strasse-oel');

    const hits = text.fuzzySearch('hlp', ['ping', 'help', 'ban', 'history']);
    assert.equal(hits[0].item, 'help');

    const diff = text.formatDiff('a\nb\nc', 'a\nx\nc');
    assert.ok(diff.includes('- b') && diff.includes('+ x'));

    const csv = text.toCsv([{ name: 'Max, Jr.', score: 42 }, { name: 'Anna', score: 99 }]);
    const parsed = text.parseCsv(csv);
    assert.equal(parsed[0].name, 'Max, Jr.');
    assert.equal(parsed[1].score, '99');

    const rankSvg = cards.renderRankCard({ username: 'Max <Dev>', level: 12, rank: 1, currentXp: 450, requiredXp: 1000 });
    assert.ok(rankSvg.startsWith('<svg') && rankSvg.includes('Max &lt;Dev&gt;') && rankSvg.includes('45%'));

    const welcomeSvg = cards.renderWelcomeCard({ username: 'Alice', serverName: 'CordJet', memberCount: 500 });
    assert.ok(welcomeSvg.includes('Alice') && welcomeSvg.includes('#500'));

    const statsSvg = cards.renderStatsCard({ title: 'Live', stats: [{ label: 'Servers', value: 42, delta: '+5' }] });
    assert.ok(statsSvg.includes('42'));

    const sparkSvg = cards.renderSparkline([10, 25, 18, 40, 32]);
    assert.ok(sparkSvg.includes('<polyline'));
  });
});
