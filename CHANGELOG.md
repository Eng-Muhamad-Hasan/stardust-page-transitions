# Changelog: stardust-page-transitions

The version is `VERSION` in `assets/core/engine.js`; `scripts/install.mjs` reports the
installed and available versions. Minor: new presets or options, nothing breaks. Major:
the engine API or the installed file layout changes.

## 2.1.1

- Renamed the curved SVG wave transition from **Tide** to **Curvy** (`preset="curvy"`). `tide`
  and `curve` keep working as aliases, so 2.1.0 installs and links don't break.
- The preset file is now `core/presets/curvy.js`. When updating a 2.1.0 install with
  `--force`, the install script lists the old `core/presets/tide.js` as safe to delete.

## 2.1.0

New transition **Tide** (`tide`, also `curve`): a curved wave rises from the bottom, covers the
screen and rolls off the top (mirrored on browser back). Ported from Codrops Sketch 021, "SVG
Path Page Transition (Vertical)" (MIT), and reviewed against the official GSAP skills.

- Same shapes, durations and eases as the sketch. Improvements over the original:
  - **Interruptible:** clicking mid-transition reverses the reveal; the sketch dropped clicks
    behind an `isAnimating` lock.
  - **Reduced motion:** a 200 ms fade (the sketch had no reduced-motion handling).
  - **Brand colour** for the shape, and an SVG that overscans the screen edges by 2px.
  - **Page motion** added; the sketch only switched views.
  - **Page swap** handled by the adapters, between cover and reveal, instead of an
    `onComplete` inside a tween.
- Engine: **shape presets**. A preset can define `mount({ el })` to build its own layer (one
  SVG path via the new `mountPath()` helper) instead of a `grid`; cover/reveal receive it as
  `layer`. Back/forward and reduced motion play the preset's own cover to its end. The engine
  exposes `layer`. No adapter changes.
- `overlay.css`: `.pt-layer` (full-screen SVG, 2px overscan) and `.pt-shape` (fill follows
  `--pixel-transition-color`).
- `sync.mjs`: shape-preset contract. Every `d` must share one structure, so GSAP can morph it
  without jumping; the cover must end covering 100% of the screen and the reveal 0%, measured
  on the flattened path. Docs now show a "Layer" column (grid size or "SVG path").
- Gallery `?selftest`: shape presets are measured with the real `getBBox()` and must overscan
  the screen.
- `LICENSE`: added the codrops-sketches MIT notice.
- Update an install: `install.mjs --project <app> --force`. It adds `core/presets/tide.js`
  and updates engine.js, helpers.js, overlay.css and the generated files.

## Ready to publish (installed files unchanged, still 2.0.1)

- `package.json` with `"type": "module"`: the scripts crashed on Node 18 and early Node 20,
  which don't detect ES modules on their own. Node 18+ is now the stated requirement.
- `LICENSE` (MIT) including the Codrops MIT notice the six presets are based on.
- `README.md` for the GitHub front page.

## 2.0.1

Fixes from a review against the official GSAP skills (core, react, frameworks, performance).

- The reveal no longer calls `gsap.killTweensOf(page)`, which also froze the developer's own
  GSAP animations on `<main>`.
- Pages are always cleaned when left behind, including after a reveal played backwards (a
  click mid-reveal) and when the engine is destroyed mid-reveal (preset change, hot reload,
  unmount). Matters with routers that keep old pages mounted (Next.js 16).
- The idle overlay is `display: none`, and the cells get `will-change` only while a transition
  runs, so no GPU layers are held between transitions.
- Update an install: `install.mjs --project <app> --force` (engine.js, overlay.css and, for
  React, PixelTransitionRoot.jsx change; no API change).

## Maintainer docs (installed files unchanged, still 2.0.0)

- Renamed the skill to `stardust-page-transitions` (code names inside projects stay
  `PixelTransition`, `data-pixel-transition`… so existing installs keep working).
- `AGENTS.md`: commands, rules, decisions, fixed bugs and testing traps for whoever changes
  the skill; `CLAUDE.md` imports it.

## Workflow update (installed files unchanged, still 2.0.0)

- Detect, don't ask: the install dry run now reports monorepo apps, React without a router,
  Remix v2 and non-React frameworks as clear `ASK:` / stop messages, lists page transitions
  already in the project, and suggests brand colours from CSS custom properties (darkest first).
- SKILL.md: a preset the developer already named is matched loosely ("the one from the
  middle" → Bloom) and confirmed in one line; otherwise the full list comes with the live
  gallery and one dialog (default transition, optional per-section transitions, colour).

## 2.0.0

Restructured so new transitions can be added without touching anything else.

- One file per preset in `assets/core/presets/`; presets receive `gsap` through their
  context instead of importing it, so they can be validated in plain Node.
- `scripts/sync.mjs` validates every preset against the contract (cover overscale on both
  axes, reveal ends invisible, page ends clean) and generates the registry, the
  `PixelPreset` TypeScript type, `references/presets.md` and the SKILL.md table.
- `scripts/new-preset.mjs` scaffolds a preset from a template or an existing preset.
- Gallery `?selftest` plays every preset forward and back in a real browser.
- Installed layout: `core/engine.js` (was `core/pixel-overlay.js`), `core/overlay.css`
  (was `core/pixel-overlay.css`), `core/presets/*.js` (was `core/presets.js`), plus
  `core/helpers.js` and `core/preset-names.d.ts`. Adapter APIs are unchanged; re-run the
  install script with `--force` and delete the three old files it lists.
- Preset builders take one context object: `cover({ gsap, cells, dir, grid })`.

## 1.2.0

- Scanline Flash: bars overlap sideways (`scaleX 1.03`); removes the white seam down the
  middle on 125 % displays.

## 1.1.0

- Presets renamed for what you see: `rain`, `bloom`, `sweep`, `iris`, `scanline`,
  `shutter` (old names and `demo1`–`demo6` kept as aliases).
- Per-link presets and opt-out (`data-pixel-transition`, `transition` prop),
  `TransitionNavLink`, TypeScript declarations, preview gallery, install script.

## 1.0.0

- Six pixel page transitions for Astro, Next.js App Router and React Router.
