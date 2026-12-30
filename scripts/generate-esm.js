'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Generates clean static ESM wrappers in `esm/` for every public CJS module in `src/`.
 * Handles JavaScript reserved keywords safely using aliased `export { _kw as kw }`.
 */

const RESERVED = new Set([
  'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
  'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for',
  'function', 'if', 'import', 'in', 'instanceof', 'new', 'null', 'return', 'super',
  'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with',
  'yield', 'let', 'static', 'implements', 'interface', 'package', 'private',
  'protected', 'public', 'await'
]);

const MODULES = [
  'index',
  'logger',
  'discord-errors',
  'terminal',
  'runtime-checks',
  'discord-utils',
  'discord-components',
  'discord-interactions',
  'discord-bot',
  'discord-auth',
  'dashboard',
  'webhook',
  'webhooks-server',
  'cooldown',
  'i18n',
  'economy',
  'moderation',
  'tickets',
  'giveaways',
  'templates',
  'backup',
  'text',
  'cards',
  'env',
  'cache',
  'store',
  'async-utils',
  'scheduler',
  'health',
  'lifecycle',
  'crypto-utils',
  'validator',
  'events',
  'time',
  'http',
  'cli'
];

const rootDir = path.resolve(__dirname, '..');
const esmDir = path.join(rootDir, 'esm');
fs.mkdirSync(esmDir, { recursive: true });

for (const modName of MODULES) {
  const cjsPath = path.join(rootDir, 'src', `${modName}.js`);
  const mod = require(cjsPath);
  const keys = Object.keys(mod).filter((k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default');

  const lines = [
    `import mod from '../src/${modName}.js';`,
    ''
  ];

  const aliased = [];
  for (const key of keys) {
    if (RESERVED.has(key)) {
      const safeVar = `_export_${key}`;
      lines.push(`const ${safeVar} = mod[${JSON.stringify(key)}];`);
      aliased.push(`${safeVar} as ${key}`);
    } else {
      lines.push(`export const ${key} = mod.${key};`);
    }
  }

  if (aliased.length > 0) {
    lines.push(`export { ${aliased.join(', ')} };`);
  }

  lines.push('');
  lines.push('export default mod;');
  lines.push('');

  fs.writeFileSync(path.join(esmDir, `${modName}.mjs`), lines.join('\n'), 'utf8');
}

console.log(`Generated ${MODULES.length} ESM wrappers in esm/.`);
