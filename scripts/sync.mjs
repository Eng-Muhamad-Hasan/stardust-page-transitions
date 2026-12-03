#!/usr/bin/env node
/**
 * The one command to run after adding or editing a preset.
 *
 *   node scripts/sync.mjs           validate every preset, then regenerate derived files
 *   node scripts/sync.mjs --check   validate and fail if a derived file is out of date (CI)
 *
 * Source of truth: assets/core/presets/<name>.js (one preset per file).
 * Generated (never edit by hand):
 *   assets/core/presets/index.js       registry: PRESETS, aliases, default, getPreset()
 *   assets/core/preset-names.d.ts      TypeScript union of names + aliases (all adapters use it)
 *   references/presets.md              per-preset reference
 *   SKILL.md                           frontmatter description + the preset table
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyAnimation, clipCoverage, collectPaths, createFakeOverlay, createStubGsap, look, mountedPaths, num, pathCoverage, pathSignature,
} from './lib/simulate.mjs';
import { CORE_DIR, DEFAULT_PRESET, PRESETS_DIR, RESERVED_NAMES, SKILL_DIR, loadPresets } from './lib/presets.mjs';

const CHECK = process.argv.includes('--check');
const OVERSCALE_MIN = 1.03;
const COVER_BUDGET_S = 1.2; // longest a cover should take before the route can change

const errors = [];
const warnings = [];
const err = (name, msg) => errors.push(`${name}: ${msg}`);
const warn = (name, msg) => warnings.push(`${name}: ${msg}`);

/* ------------------------------------------------------------------ */
/* 1. Validate the shape                                               */
/* ------------------------------------------------------------------ */
const entries = await loadPresets();
const taken = new Map(); // name/alias → owner

const isGrid = (g) =>
  g && Number.isInteger(g.rows) && Number.isInteger(g.columns) && g.rows > 0 && g.columns > 0 && g.rows * g.columns <= 400;

for (const { file, preset: p } of entries) {
  const id = file;
  if (!p || typeof p !== 'object') { err(id, 'must `export default definePreset({...})`'); continue; }
  if (!/^[a-z][a-z0-9-]*$/.test(p.name ?? '')) err(id, '`name` must be lowercase letters, digits or "-"');
  if (`${p.name}.js` !== file) err(id, `file must be named ${p.name}.js (name: "${p.name}")`);
  for (const key of ['label', 'description', 'mood', 'color']) {
    if (typeof p[key] !== 'string' || !p[key].trim()) err(id, `\`${key}\` is required (string)`);
  }
  if (typeof p.description === 'string' && (p.description.length > 120 || !p.description.endsWith('.'))) {
    err(id, '`description` is one sentence ending with "." (≤ 120 chars)');
  }
  if (p.mount !== undefined) {
    // SHAPE preset: builds its own layer instead of a grid
    if (typeof p.mount !== 'function') err(id, '`mount` must be a function ({ el }) => layer');
    if (p.grid !== undefined || p.portraitGrid !== undefined) err(id, 'a preset has either `grid` (cells) or `mount` (its own layer), not both');
    if (p.snapshot !== undefined && typeof p.snapshot !== 'boolean') err(id, '`snapshot` must be true or false');
  } else {
    if (p.snapshot) err(id, '`snapshot: true` needs a `mount` with a `slot` for the copy of the page');
    if (!isGrid(p.grid)) err(id, '`grid` must be { rows, columns }, positive integers, ≤ 400 cells (or define `mount`)');
    if (p.portraitGrid !== undefined && !isGrid(p.portraitGrid)) err(id, '`portraitGrid` must be like `grid`');
  }
  for (const fn of ['cover', 'reveal']) if (typeof p[fn] !== 'function') err(id, `\`${fn}\` is required (function)`);
  for (const fn of ['pageOut', 'pageIn']) if (p[fn] !== undefined && typeof p[fn] !== 'function') err(id, `\`${fn}\` must be a function`);
  if (!!p.pageOut !== !!p.pageIn) warn(id, 'define both pageOut and pageIn, or neither');
  if (p.aliases !== undefined && !Array.isArray(p.aliases)) err(id, '`aliases` must be an array');
  if (p.details !== undefined && !Array.isArray(p.details)) err(id, '`details` must be an array of strings');

  for (const n of [p.name, ...(p.aliases ?? [])]) {
    if (RESERVED_NAMES.includes(n)) err(id, `"${n}" is reserved`);
    else if (taken.has(n)) err(id, `"${n}" is already used by ${taken.get(n)}`);
    else taken.set(n, p.name);
  }
}
if (!entries.some((e) => e.preset?.name === DEFAULT_PRESET)) errors.push(`DEFAULT_PRESET "${DEFAULT_PRESET}" is not a preset`);

/* ------------------------------------------------------------------ */
/* 2. Check behaviour against the contract (stub GSAP, no browser)     */
/* ------------------------------------------------------------------ */
const VIEWPORTS = { landscape: [1280, 800], portrait: [390, 844] };
const NEUTRAL = { x: 0, y: 0, xPercent: 0, yPercent: 0, rotation: 0, rotate: 0, scaleX: 1, scaleY: 1, opacity: 1 };
const NORMAL_FILTERS = [undefined, 'none', '', 'brightness(100%) saturate(100%)'];

if (!errors.length) {
  for (const { preset: p } of entries) {
    const shape = typeof p.mount === 'function';
    const pathsUsed = new Map(); // d → where it was seen (shape presets)
    for (const [orientation, [w, h]] of Object.entries(VIEWPORTS)) {
      globalThis.window = { innerWidth: w, innerHeight: h };
      const portrait = h > w;
      const grid = shape ? null : portrait ? p.portraitGrid ?? { rows: p.grid.columns, columns: p.grid.rows } : p.grid;
      for (const dir of ['forward', 'back']) {
        const where = `${orientation}/${dir}`;
        const gsap = createStubGsap();
        const cells = grid ? Array.from({ length: grid.rows * grid.columns }, (_, i) => ({ i })) : [];
        const page = { getBoundingClientRect: () => ({ left: 0, top: -400, width: w, height: h * 4 }) };
        const ctx = { gsap, dir, grid, snapshot: null };
        try {
          let layer = null;
          if (shape) {
            const overlay = createFakeOverlay();
            layer = p.mount({ el: overlay });
            for (const d of mountedPaths(overlay)) pathsUsed.set(d, `mount`);
            if (p.snapshot && !layer?.slot) err(p.name, '`snapshot: true` presets must return a `slot` element from mount (the engine puts the copy of the page there)');
          }
          const cover = p.cover({ ...ctx, cells, layer });
          if (typeof cover?.totalDuration !== 'function') {
            err(p.name, `cover must return a GSAP tween or timeline (${where})`);
            continue;
          }
          const coverState = applyAnimation({}, cover);
          const coverTime = cover.totalDuration();
          if (coverTime > COVER_BUDGET_S) warn(p.name, `cover takes ~${coverTime.toFixed(2)} s (${where}); keep it under ${COVER_BUDGET_S} s`);
          const reveal = p.reveal({ ...ctx, cells, layer });
          const revealState = applyAnimation(structuredClone(coverState), reveal);

          if (shape) {
            // Same contract as the cells, measured on the shape: the cover ends covering the
            // whole screen, the reveal ends covering none of it.
            // Coverage is measured on what the preset animates: an SVG path's `d`, or a
            // `clip-path: inset()` on the layer.
            for (const d of [...collectPaths(cover), ...collectPaths(reveal)]) pathsUsed.set(d, where);
            const measure = (state) =>
              state.attr?.d ? { value: pathCoverage(state.attr.d), what: `"${state.attr.d}"` }
                : clipCoverage(state.clipPath) != null ? { value: clipCoverage(state.clipPath), what: `clip-path ${state.clipPath}` }
                : null;
            const covered = measure(coverState);
            const left = measure(revealState);
            if (!covered) {
              err(p.name, `cover must end with measurable coverage: animate a path's \`attr: { d }\` or the layer's \`clipPath: 'inset(…%)'\` (${where})`);
            } else if (covered.value < 1) {
              err(p.name, `cover ends with the shape covering ${(covered.value * 100).toFixed(1)}% of the screen (${where}); must be 100%: ${covered.what}`);
            }
            if (left && left.value > 0) {
              err(p.name, `reveal ends with the shape still covering ${(left.value * 100).toFixed(1)}% of the screen (${where}); must be 0%: ${left.what}`);
            }
          } else {
            const c = look(coverState);
            if (c.scaleX < OVERSCALE_MIN || c.scaleY < OVERSCALE_MIN) {
              err(p.name, `cover ends at scaleX ${c.scaleX}, scaleY ${c.scaleY} (${where}); both must be ≥ ${OVERSCALE_MIN} (use OVERSCALE) or seams show between cells`);
            }
            if (c.opacity < 1) err(p.name, `cover ends at opacity ${c.opacity} (${where}); must be 1`);
            const r = look(revealState);
            if (!(r.scaleX === 0 || r.scaleY === 0 || r.opacity === 0)) {
              err(p.name, `reveal must end with cells invisible (scale 0 on an axis, or opacity 0), got ${JSON.stringify(r)} (${where})`);
            }
          }

          if (p.pageOut && p.pageIn) {
            const pageState = applyAnimation({}, p.pageOut({ ...ctx, page }));
            // the engine clears transforms and filters before pageIn, but not opacity
            for (const k of Object.keys(pageState)) if (k !== 'opacity') delete pageState[k];
            const end = applyAnimation(pageState, p.pageIn({ ...ctx, page }));
            for (const [k, neutral] of Object.entries(NEUTRAL)) {
              if (k === 'scaleX' || k === 'scaleY') {
                const v = num(end[k], 1);
                if (v !== 1) err(p.name, `pageIn must end at ${k} 1, got ${v} (${where})`);
              } else if (end[k] !== undefined && Number(end[k]) !== neutral) {
                err(p.name, `pageIn must end at ${k} ${neutral}, got ${end[k]} (${where})`);
              }
            }
            if (!NORMAL_FILTERS.includes(end.filter)) err(p.name, `pageIn must end with a normal filter, got "${end.filter}" (${where})`);
          }
        } catch (e) {
          err(p.name, `threw during ${where}: ${e.message}`);
        }
      }
    }
    // GSAP morphs `d` number by number: every shape must share one structure.
    if (shape && pathsUsed.size) {
      const signatures = new Map();
      for (const [d, seen] of pathsUsed) {
        const sig = pathSignature(d);
        if (!signatures.has(sig)) signatures.set(sig, `"${d}" (${seen})`);
      }
      if (signatures.size > 1) {
        err(p.name, `its shapes have different structures, so GSAP can't morph between them (the shape would jump): ${[...signatures.values()].join(' vs ')}. Use the same commands and number count in every \`d\`.`);
      }
    }
  }
  delete globalThis.window;
}

/* ------------------------------------------------------------------ */
/* 3. Generate derived files                                            */
/* ------------------------------------------------------------------ */
const presets = entries.map((e) => e.preset);
const BANNER = 'GENERATED by scripts/sync.mjs from assets/core/presets/*.js. Do not edit; edit a preset and run `node scripts/sync.mjs`.';
const q = (s) => `'${s}'`;
const aliasPairs = presets.flatMap((p) => (p.aliases ?? []).map((a) => [a, p.name]));
const gridText = (g) => `${g.rows}×${g.columns}`;
// What fills the screen: "8×14" for a grid preset, "SVG path" (layerLabel) for a shape preset.
const layerText = (p) => (p.mount ? p.layerLabel ?? 'custom layer' : gridText(p.grid));

function registryJs() {
  const ids = presets.map((p) => ({ p, id: p.name.replace(/-([a-z0-9])/g, (_, ch) => ch.toUpperCase()) }));
  return `// ${BANNER}
${ids.map(({ p, id }) => `import ${id} from './${p.name}.js';`).join('\n')}

/** Every preset, keyed by name, in display order. */
export const PRESETS = {
${ids.map(({ p, id }) => `  ${p.name.includes('-') ? q(p.name) : p.name}${p.name === id ? '' : `: ${id}`},`).join('\n')}
};

/** Preset used when none is given. */
export const DEFAULT_PRESET = ${q(DEFAULT_PRESET)};

/** Alias → preset name (Codrops demo numbers, earlier names). */
export const PRESET_ALIASES = {
${aliasPairs.map(([a, n]) => `  ${/^[a-z][a-z0-9]*$/.test(a) ? a : q(a)}: ${q(n)},`).join('\n')}
};

/** Preset object for a name or alias (undefined when unknown). */
export const getPreset = (name) => PRESETS[name] ?? PRESETS[PRESET_ALIASES[name]];
`;
}

function namesDts() {
  const list = presets.map((p) => `${p.name} (${p.label})`).join(' · ');
  return `// ${BANNER}

/** ${list} */
export type PixelPresetName =
${presets.map((p) => `  | ${q(p.name)}`).join('\n')};

/** Other accepted names. */
export type PixelPresetAlias =
${aliasPairs.length ? aliasPairs.map(([a]) => `  | ${q(a)}`).join('\n') : '  never'};

export type PixelPreset = PixelPresetName | PixelPresetAlias;
`;
}

function presetsMd() {
  const themed = presets.filter((p) => p.theme);
  return `# The transitions

<!-- ${BANNER} -->

\`forward\` is normal navigation, \`back\` is browser back/forward (each preset can mirror
itself). Page motion runs on the \`target\` element (default \`main\`) at the same time as the
overlay, in viewport units so long pages behave. Grid presets fill the screen with squares
(on portrait screens the grid swaps rows and columns unless the preset sets \`portraitGrid\`);
shape presets morph one SVG path stretched over the screen.

Every preset follows the same contract, checked by \`node scripts/sync.mjs\`: the cover ends with
the screen fully covered (cells at scale ≥ 1.03 on both axes, or the shape covering 100% of
it), the reveal ends with nothing visible, \`pageIn\` ends with the page in its natural state,
and a shape preset's paths all share one structure so GSAP can morph between them.

| Name | \`preset\` | Also accepts | Layer | Colour | Feels |
|---|---|---|---|---|---|
${presets.map((p) => `| ${p.label} | \`${p.name}\` | ${(p.aliases ?? []).map((a) => `\`${a}\``).join(', ') || '—'} | ${layerText(p)} | \`${p.color}\` | ${p.mood} |`).join('\n')}

${presets
  .map(
    (p) => `## ${p.label} · \`${p.name}\`

${p.description}

- ${p.mount ? `Layer: ${layerText(p)}` : `Grid ${gridText(p.grid)}${p.portraitGrid ? ` (portrait ${gridText(p.portraitGrid)})` : ''}`}, colour \`${p.color}\`.
${(p.details ?? []).map((d) => `- ${d}`).join('\n')}${p.credit ? `\n- Credit: ${p.credit}.` : ''}
`
  )
  .join('\n')}${
  themed.length
    ? `
## Original demo themes

If the developer wants the full original look (usually the site's own palette is better):

| Preset | Page bg | Text | Gradient | Cells |
|---|---|---|---|---|
${themed.map((p) => `| ${p.name} | \`${p.theme.background}\` | \`${p.theme.text}\` | \`${p.theme.gradient}\` | \`${p.color}\` |`).join('\n')}
`
    : ''
}`;
}

function skillMd(current) {
  const names = presets.map((p) => `${p.label} (${p.name})`).join(', ');
  const description =
    `Stardust page transitions: add pixel-grid and SVG-shape page transitions to an Astro, Next.js App Router or React Router project, from a library of named GSAP presets: ${names}. ` +
    'A grid of squares or a curved shape covers the screen while the route changes, then clears to reveal the new page (or the old page sinks back as the new one rises over it), with matching motion on the leaving and arriving page, a mirrored version on browser back, per-link presets and opt-out. ' +
    'Includes a live preview gallery so the developer can watch every effect before choosing, and an install script. ' +
    'Use when the user asks for Stardust or for page transitions, route transitions, transitions between pages, a pixel/mosaic/grid/block/shutter/iris/wave/curve/liquid/SVG transition, or names one of these presets or "demo 1-6", in an Astro or React project.';
  const table = `| Name | \`preset\` | What you see | Feels |
|---|---|---|---|
${presets.map((p) => `| ${p.label} | \`${p.name}\` | ${p.description.replace(/\.$/, '')} | ${p.mood} |`).join('\n')}

Also accepted: ${aliasPairs.map(([a, n]) => `\`${a}\`→\`${n}\``).join(', ') || 'none'}.`;
  // Skill descriptions are capped at 1024 characters; each preset adds its label and name.
  if (description.length > 1024) {
    console.error(`✖ SKILL.md description would be ${description.length} characters (limit 1024). Shorten the template in skillMd() in scripts/sync.mjs (e.g. list preset names only, without labels).`);
    process.exit(1);
  }
  return current
    .replace(/^description: .*$/m, `description: ${description}`)
    .replace(
      /<!-- presets:start -->[\s\S]*?<!-- presets:end -->/,
      `<!-- presets:start (generated by scripts/sync.mjs) -->\n${table}\n<!-- presets:end -->`
    );
}

/* ------------------------------------------------------------------ */
/* 4. Report, write                                                     */
/* ------------------------------------------------------------------ */
for (const w of warnings) console.warn(`⚠ ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`✖ ${e}`);
  console.error(`\n${errors.length} problem(s). Nothing was generated.`);
  process.exit(1);
}

const skillPath = join(SKILL_DIR, 'SKILL.md');
const outputs = [
  [join(PRESETS_DIR, 'index.js'), registryJs()],
  [join(CORE_DIR, 'preset-names.d.ts'), namesDts()],
  [join(SKILL_DIR, 'references', 'presets.md'), presetsMd()],
  [skillPath, skillMd(readFileSync(skillPath, 'utf8'))],
];

let stale = 0;
for (const [path, content] of outputs) {
  let current = null;
  try { current = readFileSync(path, 'utf8'); } catch {}
  const rel = path.slice(SKILL_DIR.length + 1).replaceAll('\\', '/');
  if (current === content) { console.log(`  unchanged  ${rel}`); continue; }
  if (CHECK) { stale++; console.error(`  stale      ${rel}`); continue; }
  writeFileSync(path, content);
  console.log(`  written    ${rel}`);
}

console.log(`\n✔ ${presets.length} presets valid: ${presets.map((p) => p.name).join(', ')}`);
if (stale) {
  console.error(`✖ ${stale} generated file(s) out of date. Run: node scripts/sync.mjs`);
  process.exit(1);
}
