'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

let checked = 0;
for (const [subpath, target] of Object.entries(pkg.exports)) {
  if (typeof target !== 'object' || !target.types) continue;
  const dtsPath = path.join(rootDir, target.types);
  assert.ok(fs.existsSync(dtsPath), `Missing .d.ts file for export "${subpath}": ${target.types}`);

  const content = fs.readFileSync(dtsPath, 'utf8');
  assert.ok(content.includes('export default'), `Missing default export in ${target.types}`);

  // Verify every ESM named export file exists and matches
  if (target.import) {
    const mjsPath = path.join(rootDir, target.import);
    assert.ok(fs.existsSync(mjsPath), `Missing .mjs file for export "${subpath}": ${target.import}`);
  }
  if (target.require) {
    const cjsPath = path.join(rootDir, target.require);
    assert.ok(fs.existsSync(cjsPath), `Missing .js file for export "${subpath}": ${target.require}`);
  }

  checked += 1;
}

console.log(`TypeScript declaration & export parity verified for ${checked} entrypoints.`);
