#!/usr/bin/env node
/**
 * Copy the pixel page transition into a project. Never edits the project's own files:
 * it writes only into the component folder and prints the wiring steps.
 *
 *   node <skill>/scripts/install.mjs [--project .] [--framework astro|next|react-router]
 *                                    [--dir src/components/pixel-transition]
 *                                    [--preset rain] [--color "#111"] [--dry-run] [--force]
 *
 * --dry-run  detect and print the plan, write nothing
 * --force    overwrite files that already exist and differ (e.g. updating an older install)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { ASSETS_DIR as ASSETS, CORE_DIR, loadRegistry } from './lib/presets.mjs';

// Preset names come from the generated registry, so new presets need no change here.
const { PRESETS, PRESET_ALIASES, getPreset } = await loadRegistry();
const PRESET_NAMES = Object.keys(PRESETS);

/** Files from earlier versions of this skill, no longer used (safe to delete). */
const LEGACY_FILES = ['core/pixel-overlay.js', 'core/presets.js', 'core/pixel-overlay.css', 'core/presets/tide.js'];

const versionOf = (file) => (existsSync(file) ? readFileSync(file, 'utf8').match(/VERSION = '([^']+)'/)?.[1] ?? null : null);

// ---------- args ----------
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const project = resolve(opt('project') ?? '.');
const dryRun = flag('dry-run');
const force = flag('force');
const preset = opt('preset') ?? 'rain';
const color = opt('color');

const fail = (msg) => {
  console.error(`✖ ${msg}`);
  process.exit(1);
};

// ---------- detect ----------
const pkgPath = join(project, 'package.json');
if (!existsSync(pkgPath)) fail(`No package.json in ${project}. Pass --project <path>.`);
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
const has = (p) => existsSync(join(project, p));
const major = (v) => Number(String(v ?? '').replace(/^[^\d]*/, '').split('.')[0]) || null;

const frameworkOf = (d, exists) => {
  if (d.astro || ['astro.config.mjs', 'astro.config.ts', 'astro.config.js'].some(exists)) return 'astro';
  if (d.next) return exists('app') || exists('src/app') ? 'next' : 'next-pages';
  if (d['react-router'] || d['react-router-dom']) return 'react-router';
  return null;
};

// Workspace apps that use a supported framework (for monorepos).
function workspaceApps() {
  const isWorkspace = pkg.workspaces || ['pnpm-workspace.yaml', 'turbo.json', 'nx.json', 'lerna.json'].some(has);
  if (!isWorkspace) return [];
  const out = [];
  for (const group of ['apps', 'packages', 'sites', 'web']) {
    const base = join(project, group);
    if (!existsSync(base)) continue;
    for (const e of readdirSync(base, { withFileTypes: true })) {
      const p = join(base, e.name, 'package.json');
      if (!e.isDirectory() || !existsSync(p)) continue;
      const d = (() => { try { const j = JSON.parse(readFileSync(p, 'utf8')); return { ...j.dependencies, ...j.devDependencies }; } catch { return {}; } })();
      const fw = frameworkOf(d, (f) => existsSync(join(base, e.name, f)));
      if (fw) out.push(`${group}/${e.name} (${fw})`);
    }
  }
  return out;
}

function detectFramework() {
  const fw = frameworkOf(deps, has);
  if (fw === 'next-pages') fail('Next.js Pages Router (no app/ directory) is not supported, only the App Router. Tell the developer; don\'t improvise.');
  if (fw) return fw;

  const apps = workspaceApps();
  if (apps.length) {
    fail(`ASK: this is a monorepo. Which app should get the transitions? ${apps.join(', ')}. Re-run with --project <that folder>.`);
  }
  if (deps['@remix-run/react']) fail('Remix v2 is not supported. Its successor, React Router v7 framework mode, is: suggest upgrading, or stop.');
  if (deps.vue || deps.nuxt || deps.svelte || deps['@sveltejs/kit'] || deps['solid-js'] || deps['@angular/core']) {
    fail('This is not an Astro or React project. Only Astro, Next.js (App Router) and React Router are supported.');
  }
  if (deps.react) {
    fail(
      'ASK: React without a router. Page transitions need routes (URLs). Offer: (a) add React Router ' +
        '(`npm i react-router`, then wrap the views in routes) and continue with this skill, or (b) if the app ' +
        'switches views with state on purpose, it is not supported yet. Re-run after (a).'
    );
  }
  fail('No supported framework found (Astro, Next.js App Router, React Router). Pass --framework if detection is wrong.');
}

const framework = opt('framework') ?? detectFramework();
if (!['astro', 'next', 'react-router'].includes(framework)) fail(`Unknown --framework "${framework}".`);
if (!getPreset(preset)) {
  fail(`Unknown --preset "${preset}". Use one of: ${PRESET_NAMES.join(', ')} (or ${Object.keys(PRESET_ALIASES).join(', ')}).`);
}

const usesSrc = has('src');
const dir = resolve(project, opt('dir') ?? (framework === 'astro' || usesSrc ? 'src/components/pixel-transition' : 'components/pixel-transition'));
const typescript = has('tsconfig.json');

// ---------- scan the project's source (read-only) ----------
const SOURCE_EXT = /\.(jsx?|tsx?|mjs|astro|css|scss|vue)$/;
const sourceFiles = (() => {
  const out = [];
  const walk = (d, depth) => {
    if (depth < 0 || out.length > 1500 || !existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.') || ['dist', 'build', 'out', 'public'].includes(e.name)) continue;
      const p = join(d, e.name);
      if (p === dir) continue; // our own component folder
      if (e.isDirectory()) walk(p, depth - 1);
      else if (SOURCE_EXT.test(e.name)) out.push(p);
    }
  };
  for (const root of ['src', 'app', 'components', 'styles', 'pages']) walk(join(project, root), 6);
  for (const f of ['next.config.js', 'next.config.mjs', 'next.config.ts', 'astro.config.mjs', 'astro.config.ts']) if (has(f)) out.push(join(project, f));
  return out;
})();
const relPath = (p) => relative(project, p).replaceAll('\\', '/');

// Page transitions that already exist (two at once look broken: ask before removing).
const existingTransitions = [];
for (const dep of ['next-view-transitions', '@barba/core', 'swup', 'react-transition-group', 'astro-vtbot']) {
  if (deps[dep]) existingTransitions.push(`dependency ${dep}`);
}
const TRANSITION_CODE = [
  [/<AnimatePresence\b/, 'Framer Motion AnimatePresence'],
  [/startViewTransition\s*\(/, 'View Transitions API'],
  [/astro:before-preparation/, 'script on Astro navigation events (astro:before-preparation)'],
  [/transition:animate=["'{](?!none)/, 'Astro transition:animate'],
  [/viewTransition\s*:\s*true/, 'Next.js experimental viewTransition'],
];
for (const f of sourceFiles) {
  if (/\.(css|scss)$/.test(f)) continue;
  const text = readFileSync(f, 'utf8');
  for (const [re, label] of TRANSITION_CODE) if (re.test(text)) existingTransitions.push(`${label} in ${relPath(f)}`);
}

// Brand colour candidates from CSS custom properties (dark/ink/brand first).
const COLOR_VALUE = /(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\))/;
const colorCandidates = [];
for (const f of sourceFiles.filter((p) => /\.(css|scss|astro)$/.test(p))) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(/--([\w-]+)\s*:\s*([^;}\n]+)/g)) {
    const [, name, raw] = m;
    const value = raw.match(COLOR_VALUE)?.[1];
    if (!value || !/(ink|dark|black|brand|primary|accent|fg|foreground|text|night|charcoal)/i.test(name)) continue;
    if (colorCandidates.some((c) => c.name === name)) continue;
    const rank = /(ink|dark|black|night|charcoal)/i.test(name) ? 0 : /(brand|primary)/i.test(name) ? 1 : 2;
    colorCandidates.push({ name, value: value.trim(), file: relPath(f), rank });
  }
}
// Relative luminance 0–1 (hex / rgb only; others count as mid-grey), and translucency.
const luminance = (v) => {
  let r, g, b;
  const hex = v.match(/^#([0-9a-f]{3,8})$/i)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex.slice(0, 3)].map((c) => c + c).join('') : hex.slice(0, 6);
    [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  } else {
    const m = v.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    if (!m) return 0.5;
    [r, g, b] = m.slice(1, 4).map(Number);
  }
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
const translucent = (v) => /rgba?\([^)]*[,/]\s*0?\.\d+\s*\)|#[0-9a-f]{8}$|#[0-9a-f]{4}$/i.test(v);
colorCandidates.sort(
  (a, b) => translucent(a.value) - translucent(b.value) || a.rank - b.rank || luminance(a.value) - luminance(b.value)
);

const rrDomMajor = major(deps['react-router-dom']);
const rrMajor = major(deps['react-router']);
const rrImport = framework === 'react-router' && rrDomMajor && rrDomMajor < 7 && !(rrMajor >= 7) ? 'react-router-dom' : 'react-router';

const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : has('bun.lockb') || has('bun.lock') ? 'bun' : 'npm';
const addCmd = (p) => (pm === 'npm' ? `npm install ${p}` : `${pm} add ${p}`);

// ---------- files ----------
// The whole core (engine, helpers, css, generated names, every preset; not templates),
// then the framework's adapter at the folder root.
const listCore = (d = CORE_DIR, base = 'core') =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('_')) return [];
    const rel = `${base}/${e.name}`;
    return e.isDirectory() ? listCore(join(d, e.name), rel) : [[rel, rel]];
  });

const files = listCore();
if (framework === 'astro') files.push(['adapters/astro/PixelTransition.astro', 'PixelTransition.astro']);
else {
  const adapter = framework === 'next' ? 'next' : 'react-router';
  files.push(['adapters/react/PixelTransitionRoot.jsx', 'PixelTransitionRoot.jsx']);
  files.push([`adapters/react/${adapter}/PixelTransition.jsx`, 'PixelTransition.jsx']);
  if (typescript) files.push([`adapters/react/${adapter}/PixelTransition.d.ts`, 'PixelTransition.d.ts']);
}

const installedVersion = versionOf(join(dir, 'core', 'engine.js'));
const availableVersion = versionOf(join(CORE_DIR, 'engine.js'));
const legacy = LEGACY_FILES.filter((f) => existsSync(join(dir, f)));

const transform = (content, to) =>
  rrImport === 'react-router-dom' && /PixelTransition\.(jsx|d\.ts)$/.test(to)
    ? content.replaceAll("from 'react-router'", "from 'react-router-dom'")
    : content;

const results = [];
for (const [from, to] of files) {
  const src = transform(readFileSync(join(ASSETS, from), 'utf8'), to);
  const dest = join(dir, to);
  let status = 'new';
  if (existsSync(dest)) {
    status = readFileSync(dest, 'utf8') === src ? 'unchanged' : force ? 'updated' : 'differs (kept; --force to overwrite)';
  }
  if (!dryRun && (status === 'new' || status === 'updated')) {
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, src);
  }
  results.push([relative(project, dest).replaceAll('\\', '/'), status]);
}

// ---------- where to wire it ----------
const findFiles = (rel, test, depth = 3) => {
  const out = [];
  const walk = (d, n) => {
    if (n < 0 || !existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const p = join(d, e.name);
      if (p === dir) continue; // our own component folder
      if (e.isDirectory()) walk(p, n - 1);
      else if (test(p)) out.push(p);
    }
  };
  walk(join(project, rel), depth);
  return out;
};
const read = (p) => readFileSync(p, 'utf8');
const rel = (p) => relative(project, p).replaceAll('\\', '/');
// Use the project's "@/*" path alias when it has one (Next.js default), else a relative path.
const alias = (() => {
  for (const f of ['tsconfig.json', 'jsconfig.json']) {
    if (!has(f)) continue;
    const m = read(join(project, f)).match(/"@\/\*"\s*:\s*\[\s*"\.\/([^"*]*)\*"/);
    if (m) return resolve(project, m[1]);
  }
  return null;
})();
const importFrom = (fromFile) => {
  const target = join(dir, framework === 'astro' ? 'PixelTransition.astro' : 'PixelTransition');
  if (alias && framework !== 'astro' && target.startsWith(alias)) {
    return `@/${relative(alias, target).replaceAll('\\', '/')}`;
  }
  let r =relative(dirname(fromFile), join(dir, framework === 'astro' ? 'PixelTransition.astro' : 'PixelTransition')).replaceAll('\\', '/');
  return r.startsWith('.') ? r : `./${r}`;
};

const colorAttr = color ? ` color="${color}"` : '';
const notes = [];
let wiring;

if (framework === 'astro') {
  const layouts = findFiles('src', (p) => p.endsWith('.astro') && /<html[\s>]/.test(read(p)));
  const withRouter = layouts.filter((p) => /<(ClientRouter|ViewTransitions)\b/.test(read(p)));
  const astroMajor = major(deps.astro);
  wiring = {
    where: layouts.length ? layouts.map(rel) : ['(no file with <html> found under src/; find the shared layout)'],
    snippet: `---\nimport { ClientRouter } from 'astro:transitions';\nimport PixelTransition from '${layouts[0] ? importFrom(layouts[0]) : '../components/pixel-transition/PixelTransition.astro'}';\n---\n<html lang="en" transition:animate="none">\n  <head>\n    …\n    <ClientRouter />\n  </head>\n  <body>\n    <PixelTransition preset="${preset}"${colorAttr} target="main" />\n    …\n  </body>\n</html>`,
  };
  if (!withRouter.length) {
    notes.push(
      'No <ClientRouter /> found. It is required (client-side navigation). Adding it changes how page scripts re-run: inline scripts that run on load should listen to `astro:page-load` instead. Tell the developer.'
    );
  }
  if (astroMajor && astroMajor < 5) notes.push(`Astro ${astroMajor}: use <ViewTransitions /> instead of <ClientRouter />.`);
  if (layouts.length > 1) notes.push('Several layouts found: render <PixelTransition /> with the same props in each one used by navigable pages.');
} else if (framework === 'next') {
  const layout = ['app/layout.tsx', 'app/layout.jsx', 'app/layout.js', 'src/app/layout.tsx', 'src/app/layout.jsx', 'src/app/layout.js'].find(has);
  wiring = {
    where: [layout ?? 'app/layout.*'],
    snippet: `import { PixelTransitionProvider } from '${layout ? importFrom(join(project, layout)) : '@/components/pixel-transition/PixelTransition'}';\n\n// inside <body>:\n<PixelTransitionProvider preset="${preset}"${colorAttr} target="main">\n  {children}\n</PixelTransitionProvider>\n\n// links: import { TransitionLink } from '…/PixelTransition' and use it instead of next/link's Link`,
  };
  if (has('pages')) notes.push('A pages/ directory also exists: pages there are not covered (App Router only).');
} else {
  const candidates = findFiles(usesSrc ? 'src' : '.', (p) => /\.(jsx|tsx|js|ts)$/.test(p) && /<Outlet\b|createBrowserRouter|<BrowserRouter\b|<RouterProvider\b/.test(read(p)), 4)
    .concat(['app/root.tsx', 'app/root.jsx'].filter(has).map((p) => join(project, p)));
  const where = [...new Set(candidates.map(rel))];
  wiring = {
    where: where.length ? where : ['(the root layout route, or inside <BrowserRouter>)'],
    snippet: `import { PixelTransitionProvider, TransitionLink, TransitionNavLink } from '${candidates[0] ? importFrom(candidates[0]) : './components/pixel-transition/PixelTransition'}';\n\n// inside the router (root layout route around <Outlet />, or child of <BrowserRouter>):\n<PixelTransitionProvider preset="${preset}"${colorAttr} target="main">\n  …<Outlet />…\n</PixelTransitionProvider>\n\n// links: TransitionLink instead of Link, TransitionNavLink instead of NavLink`,
  };
  if (rrImport === 'react-router-dom') notes.push(`react-router-dom ${rrDomMajor}: imports were rewritten to 'react-router-dom'.`);
}

const needsGsap = !deps.gsap;
if (legacy.length) {
  notes.push(
    `Files from an older version are still in the folder and no longer used: ${legacy.join(', ')}. ` +
      'Delete them after checking nothing else imports them (the adapters now import core/engine.js and core/overlay.css).'
  );
}
if (installedVersion && availableVersion && installedVersion !== availableVersion && !force) {
  notes.push(`Installed ${installedVersion}, skill has ${availableVersion}: see CHANGELOG.md in the skill, then re-run with --force to update.`);
}

// ---------- report ----------
const line = (s = '') => console.log(s);
line(`${dryRun ? 'Plan (dry run, nothing written)' : 'Stardust page transitions installed'}`);
line(`  framework   ${framework}${framework === 'react-router' ? ` (imports from '${rrImport}')` : ''}`);
line(`  folder      ${relative(project, dir).replaceAll('\\', '/')}`);
line(`  typescript  ${typescript ? (framework === 'astro' ? 'yes' : 'yes (PixelTransition.d.ts added)') : 'no'}`);
line(`  default     preset="${preset}"${color ? `, color="${color}"` : ''}`);
line(`  version     ${availableVersion}${installedVersion ? ` (installed: ${installedVersion}${installedVersion === availableVersion ? ', same' : ''})` : legacy.length ? ' (installed: 1.x)' : ''}`);
line(`  presets     ${PRESET_NAMES.join(', ')}`);
line();
line('Project');
line(`  existing transitions  ${existingTransitions.length ? `${new Set(existingTransitions).size} possible (check what each does; ask before removing)` : 'none found'}`);
for (const t of [...new Set(existingTransitions)].slice(0, 8)) line(`    • ${t}`);
line(`  colour candidates     ${colorCandidates.length ? 'from CSS custom properties, darkest-named first' : 'none found (default: the preset colour)'}`);
for (const c of colorCandidates.slice(0, 4)) line(`    • --${c.name}: ${c.value}  (${c.file})`);
line();
line('Files');
for (const [f, s] of results) line(`  ${s.padEnd(10)} ${f}`);
line();
line('Next steps');
let n = 1;
if (needsGsap) line(`  ${n++}. ${addCmd('gsap')}`);
line(`  ${n++}. Wire it in: ${wiring.where.join(', ')}`);
line(wiring.snippet.split('\n').map((l) => `       ${l}`).join('\n'));
if (framework !== 'astro') line(`  ${n++}. Swap internal links in the shared chrome (header, nav, footer) to TransitionLink.`);
line(`  ${n++}. Run the dev server and click between two pages, then press browser back.`);
if (notes.length) {
  line();
  line('Notes');
  for (const note of notes) line(`  • ${note}`);
}
