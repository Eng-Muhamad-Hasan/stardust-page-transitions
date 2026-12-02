/**
 * Shared by the maintenance scripts: find, load and order the preset files.
 * Presets are dependency-free modules (GSAP is injected at runtime), so plain Node can
 * import them.
 */
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SKILL_DIR = resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const ASSETS_DIR = join(SKILL_DIR, 'assets');
export const CORE_DIR = join(ASSETS_DIR, 'core');
export const PRESETS_DIR = join(CORE_DIR, 'presets');

/** The preset used when none is given. Must be a registered preset name. */
export const DEFAULT_PRESET = 'rain';

/** Names a preset or alias may not use (they mean "no transition" in the adapters). */
export const RESERVED_NAMES = ['off', 'none', 'false', 'default'];

/** Preset source files: every *.js in presets/ except index.js and _*.js (templates). */
export const presetFiles = () =>
  readdirSync(PRESETS_DIR)
    .filter((f) => f.endsWith('.js') && f !== 'index.js' && !f.startsWith('_'))
    .sort();

/**
 * Load every preset. Returns [{ file, preset }] in display order: presets based on a demo
 * first (by demo number), then the rest alphabetically.
 */
export async function loadPresets() {
  const out = [];
  for (const file of presetFiles()) {
    // cache-bust so a long-running process sees edits
    const mod = await import(`${pathToFileURL(join(PRESETS_DIR, file)).href}?t=${Date.now()}`);
    out.push({ file, preset: mod.default });
  }
  return out.sort((a, b) => {
    const da = a.preset?.demo ?? Infinity;
    const db = b.preset?.demo ?? Infinity;
    return da !== db ? da - db : String(a.preset?.name).localeCompare(String(b.preset?.name));
  });
}

/** Load the generated registry (what the engine and install script use). */
export async function loadRegistry() {
  return import(`${pathToFileURL(join(PRESETS_DIR, 'index.js')).href}?t=${Date.now()}`);
}
