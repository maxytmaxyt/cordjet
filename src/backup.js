'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { hash, encrypt, decrypt } = require('./crypto-utils.js');
const { formatBytes } = require('./time.js');

/**
 * Zero-Dependency Bot Data Backup, Gzip Compression, SHA-256 Integrity Checksums,
 * Optional AES-256-GCM Encryption & Retention Pruning Manager (ideal for Pterodactyl servers!).
 */

function collectSourceFiles(sources, baseDir) {
  const files = [];
  const root = path.resolve(baseDir || process.cwd());

  function walk(targetPath) {
    const abs = path.resolve(root, targetPath);
    if (!fs.existsSync(abs)) return;
    const stat = fs.statSync(abs);

    if (stat.isFile()) {
      const rel = path.relative(root, abs).split(path.sep).join('/');
      if (rel.startsWith('..')) {
        files.push({ abs, rel: path.basename(abs) });
      } else {
        files.push({ abs, rel });
      }
      return;
    }

    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        walk(path.join(abs, entry.name));
      }
    }
  }

  const list = Array.isArray(sources) ? sources : [sources];
  for (const s of list) walk(s);

  return files;
}

function readEnvelope(backupPath, options = {}) {
  const raw = fs.readFileSync(path.resolve(backupPath));
  let jsonText;

  if (options.encryptKey) {
    const inflated = zlib.gunzipSync(raw).toString('utf8');
    jsonText = decrypt(inflated, options.encryptKey);
  } else {
    jsonText = zlib.gunzipSync(raw).toString('utf8');
  }

  const envelope = JSON.parse(jsonText);
  if (!envelope || envelope.format !== 'cordjet-backup-v1' || !Array.isArray(envelope.entries)) {
    throw new Error('Invalid backup archive format.');
  }
  return envelope;
}

/**
 * Creates a gzipped, SHA-256 verified (and optionally AES-256-GCM encrypted) backup archive (`.cjbak`).
 */
function createBackup(options = {}) {
  if (!options.sources || (Array.isArray(options.sources) && options.sources.length === 0)) {
    throw new Error('createBackup() requires at least one source file or directory.');
  }

  const baseDir = path.resolve(options.baseDir || process.cwd());
  const outputDir = path.resolve(options.outputDir || path.join(baseDir, 'backups'));
  const prefix = String(options.prefix || 'backup').replace(/[^a-zA-Z0-9._-]/g, '-');
  fs.mkdirSync(outputDir, { recursive: true });

  const sourceFiles = collectSourceFiles(options.sources, baseDir);
  const entries = sourceFiles.map(({ abs, rel }) => {
    const buf = fs.readFileSync(abs);
    return {
      path: rel,
      size: buf.length,
      sha256: hash(buf, 'sha256'),
      data: buf.toString('base64')
    };
  });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `${prefix}-${stamp}.cjbak`;
  const archivePath = path.join(outputDir, fileName);

  const envelope = {
    format: 'cordjet-backup-v1',
    createdAt: new Date().toISOString(),
    encrypted: Boolean(options.encryptKey),
    fileCount: entries.length,
    totalUncompressedBytes: entries.reduce((sum, e) => sum + e.size, 0),
    entries
  };

  const jsonStr = JSON.stringify(envelope);
  const payload = options.encryptKey ? encrypt(jsonStr, options.encryptKey) : jsonStr;
  const compressed = zlib.gzipSync(Buffer.from(payload, 'utf8'), { level: 9 });

  const tmpPath = `${archivePath}.tmp`;
  fs.writeFileSync(tmpPath, compressed);
  fs.renameSync(tmpPath, archivePath);

  let pruned = [];
  if (typeof options.retentionCount === 'number' && options.retentionCount > 0) {
    pruned = pruneBackups(outputDir, { keepLast: options.retentionCount, prefix });
  }

  return {
    archivePath,
    fileName,
    fileCount: entries.length,
    encrypted: Boolean(options.encryptKey),
    uncompressedBytes: envelope.totalUncompressedBytes,
    compressedBytes: compressed.length,
    compressedFormatted: formatBytes(compressed.length),
    pruned
  };
}

/**
 * Verifies archive readability and every file's SHA-256 integrity checksum.
 */
function verifyBackup(backupPath, options = {}) {
  const envelope = readEnvelope(backupPath, options);
  const corrupted = [];

  for (const entry of envelope.entries) {
    const buf = Buffer.from(entry.data, 'base64');
    const actualHash = hash(buf, 'sha256');
    if (actualHash !== entry.sha256) {
      corrupted.push({ path: entry.path, expected: entry.sha256, actual: actualHash });
    }
  }

  return {
    ok: corrupted.length === 0,
    createdAt: envelope.createdAt,
    fileCount: envelope.entries.length,
    totalUncompressedBytes: envelope.totalUncompressedBytes,
    corrupted,
    files: envelope.entries.map((e) => ({ path: e.path, size: e.size, sha256: e.sha256 }))
  };
}

/**
 * Restores a backup archive into `targetDir` with strict path-traversal & checksum verification.
 */
function restoreBackup(backupPath, options = {}) {
  const targetDir = path.resolve(options.targetDir || process.cwd());
  const overwrite = options.overwrite !== false;
  const envelope = readEnvelope(backupPath, options);

  fs.mkdirSync(targetDir, { recursive: true });
  const restored = [];
  const skipped = [];

  for (const entry of envelope.entries) {
    const buf = Buffer.from(entry.data, 'base64');
    if (hash(buf, 'sha256') !== entry.sha256) {
      throw new Error(`Checksum mismatch for "${entry.path}" in backup archive.`);
    }

    const cleanRel = path.posix.normalize(entry.path).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
    const dest = path.resolve(targetDir, cleanRel);
    if (!dest.startsWith(targetDir)) {
      throw new Error(`Blocked unsafe path traversal in archive: "${entry.path}"`);
    }

    if (!overwrite && fs.existsSync(dest)) {
      skipped.push(cleanRel);
      continue;
    }

    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    restored.push(cleanRel);
  }

  return { targetDir, restored, skipped };
}

function listBackups(outputDir, options = {}) {
  const dir = path.resolve(outputDir);
  if (!fs.existsSync(dir)) return [];
  const prefix = options.prefix || '';

  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.cjbak') && (!prefix || f.startsWith(`${prefix}-`)))
    .map((fileName) => {
      const fullPath = path.join(dir, fileName);
      const stat = fs.statSync(fullPath);
      return {
        fileName,
        path: fullPath,
        sizeBytes: stat.size,
        sizeFormatted: formatBytes(stat.size),
        createdAt: stat.mtime.toISOString(),
        mtimeMs: stat.mtimeMs
      };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function pruneBackups(outputDir, options = {}) {
  const keepLast = Math.max(1, Number(options.keepLast ?? 7));
  const backups = listBackups(outputDir, { prefix: options.prefix });
  const toDelete = backups.slice(keepLast);
  const removed = [];

  for (const item of toDelete) {
    try {
      fs.unlinkSync(item.path);
      removed.push(item.fileName);
    } catch {
      // Ignore concurrent delete
    }
  }
  return removed;
}

module.exports = {
  createBackup,
  verifyBackup,
  restoreBackup,
  listBackups,
  pruneBackups
};
