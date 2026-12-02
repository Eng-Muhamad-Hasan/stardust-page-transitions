#!/usr/bin/env node
/**
 * Start a new transition.
 *
 *   node scripts/new-preset.mjs <name> [--label "Display Name"] [--from <existing preset>]
 *
 * Creates assets/core/presets/<name>.js from the template (or a copy of an existing preset
 * with --from), registers it with sync.mjs, and prints how to see it in the gallery.
 *   <name>   the `preset` value developers will type: lowercase, one word ("ripple")
 *   --label  what people see in the gallery ("Ripple"); describe the look, not the code
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { PRESETS_DIR, RESERVED_NAMES, SKILL_DIR } from './lib/presets.mjs';

const argv = process.argv.slice(2);
const opt = (n) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const name = argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
const fail = (m) => {
  console.error(`✖ ${m}`);
  process.exit(1);
};

if (!name) fail('Usage: node scripts/new-preset.mjs <name> [--label "Display Name"] [--from <preset>]');
if (!/^[a-z][a-z0-9-]*$/.test(name)) fail('Name must be lowercase letters, digits or "-" (it is what developers type).');
if (RESERVED_NAMES.includes(name)) fail(`"${name}" is reserved.`);
const dest = join(PRESETS_DIR, `${name}.js`);
if (existsSync(dest)) fail(`${name}.js already exists.`);

const label = opt('label') ?? name.replace(/(^|-)([a-z])/g, (_, s, c) => (s ? ' ' : '') + c.toUpperCase());
const from = opt('from');
let source;

if (from) {
  const src = join(PRESETS_DIR, `${from}.js`);
  if (!existsSync(src)) fail(`No preset "${from}" to copy.`);
  source = readFileSync(src, 'utf8')
    .replace(/^(\s*name: )'[^']*'/m, `$1'${name}'`)
    .replace(/^(\s*label: )'[^']*'/m, `$1'${label.replaceAll("'", "\\'")}'`)
    .replace(/^(\s*aliases: )\[[^\]]*\]/m, '$1[]')
    .replace(/^\s*demo: .*\n/m, '')
    .replace(/^\s*credit: .*\n/m, '')
    .replace(/^\s*theme: .*\n/m, '');
} else {
  source = readFileSync(join(PRESETS_DIR, '_template.js'), 'utf8')
    .replace(/^\/\/ Template for[\s\S]*?\n\/\/ registered\. Placeholders: __NAME__, __LABEL__\.\n\/\/\n/, '')
    .replaceAll('__NAME__', name)
    .replaceAll('__LABEL__', label.replaceAll("'", "\\'"));
}

writeFileSync(dest, source);
console.log(`Created assets/core/presets/${name}.js${from ? ` (copy of ${from})` : ''}\n`);

const sync = spawnSync(process.execPath, [join(SKILL_DIR, 'scripts', 'sync.mjs')], { stdio: 'inherit' });
if (sync.status !== 0) process.exit(sync.status ?? 1);

console.log(`
Next:
  1. Edit assets/core/presets/${name}.js: description, mood, colour, grid, and the four animations.
  2. Watch it:  node scripts/preview.mjs  →  open /?preset=${name}  (and /?selftest)
  3. Re-run:    node scripts/sync.mjs     (validates the contract, regenerates docs + types)
  4. Add a line to CHANGELOG.md and bump VERSION in assets/core/engine.js.`);
