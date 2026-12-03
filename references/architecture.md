# Architecture and maintenance

For whoever extends this skill: adding a transition, adding a framework, or changing the
engine. (Using the skill in a project is in `SKILL.md`. Commands, rules, past decisions and
fixed bugs are in `AGENTS.md`.)

## Layers

```
 preset files          engine                 adapters                 the developer's app
 (what it looks like)  (when things happen)   (where it plugs in)
 ───────────────────   ───────────────────    ───────────────────      ───────────────────
 core/presets/*.js ──► core/engine.js    ◄──  adapters/astro           <PixelTransition />
   pure data + tween     state machine,         ClientRouter events
   builders, no GSAP     grid, reduced          adapters/react/          <PixelTransitionProvider>
   import                motion, page target      PixelTransitionRoot      <TransitionLink>
 core/helpers.js         cleanup                  next/, react-router/
   shared math
```

Each layer knows only the one to its right:

- **Presets** describe a look: metadata, a grid, and four tween builders. They receive `gsap`,
  the cells or the page, the grid and the direction in a context object. They never touch
  routers, state, or the DOM outside what they're given.
- **The engine** (`createPixelTransition`) owns timing and state: `idle → covering → covered
  → revealing → idle`, cancelling, reversing a reveal, reduced motion, building the grid,
  clearing the page's inline styles afterwards, getting the new page's images painted before
  a reveal. It knows nothing about routers.
- **Adapters** translate a framework's navigation lifecycle into `cover()` / `reveal()`:
  Astro's `astro:before-preparation` / `astro:page-load`; React's link click → cover →
  `navigate()` → pathname commit → reveal. They know nothing about how a preset looks.

## File map

```
SKILL.md                         how Claude uses the skill (table + description generated)
CHANGELOG.md                     what changed per VERSION
AGENTS.md                        for agents/maintainers: commands, rules, decisions, fixed bugs, testing traps
CLAUDE.md                        `@AGENTS.md` (Claude Code loads it when this folder is opened)
README.md                        GitHub front page: what it is, install, use, support, credits
LICENSE                          MIT, plus the Codrops MIT notice the presets are based on
package.json                     "type": "module" so the scripts run on Node 18+; not installed into projects
assets/
  core/                          copied into projects as <component folder>/core/
    engine.js                    state machine; exports VERSION
    helpers.js                   OVERSCALE, vh/vw, viewportOrigin, gridStagger, rowStagger, byDir, bezierEase, mountPath, definePreset
    snapshot.js                  live copy of the screen for snapshot presets (browser-only; engine uses it)
    overlay.css                  the fixed overlay + cells
    preset-names.d.ts            GENERATED: PixelPreset type, used by every adapter
    presets/
      <name>.js                  one transition per file (source of truth); curvy.js = shape, inner.js = snapshot example
      _template.js               starting point for new-preset.mjs (never installed)
      index.js                   GENERATED registry: PRESETS, DEFAULT_PRESET, PRESET_ALIASES, getPreset
  adapters/
    astro/PixelTransition.astro
    react/PixelTransitionRoot.jsx          router-agnostic React core
    react/next/PixelTransition.{jsx,d.ts}
    react/react-router/PixelTransition.{jsx,d.ts}
  preview/index.html             gallery + ?selftest (uses the real engine)
scripts/
  sync.mjs                       validate presets, regenerate derived files (--check for CI)
  new-preset.mjs                 scaffold a preset
  install.mjs                    copy into a project (reads names from the registry)
  preview.mjs                    serve the gallery
  lib/presets.mjs                paths, DEFAULT_PRESET, loading presets
  lib/simulate.mjs               stub GSAP used by the contract checks
references/
  presets.md                     GENERATED per-preset reference
  astro.md, nextjs.md, react-router.md, customizing.md, architecture.md (this file)
```

Rule: **a preset's facts live only in its file.** Everything that lists presets (registry,
types, docs, SKILL.md, the gallery, the install script) is generated from or reads the
preset files. Never edit a GENERATED file by hand; `sync.mjs --check` fails if one drifts.

## Adding a transition

```bash
node scripts/new-preset.mjs ripple --label "Ripple"          # from the template
node scripts/new-preset.mjs echo --label "Echo" --from iris  # or start from an existing one
```

1. Edit `assets/core/presets/<name>.js`. Name it for what people **see** (Pixel Rain,
   Shutter), not how it's coded. One-sentence `description` ending with a full stop, a
   `mood`, a `color`, a `grid` (≤ 400 cells; ~60–160 looks best) or a `mount` (see Shape
   presets), `details` bullets for
   the docs, `credit` if it's based on someone's work.
2. Write the four builders. Each gets `{ gsap, dir, grid, cells, layer }` or `{ gsap, dir, grid, page }`
   and returns a GSAP tween or timeline. Import what you need from `../helpers.js`.
3. Watch it: `node scripts/preview.mjs`, open `/?preset=<name>`, click "Next page" and
   "← Back". Then `/?selftest` (desktop and a phone-sized window).
4. `node scripts/sync.mjs` until it passes; it regenerates the registry, types and docs.
5. Add a line to `CHANGELOG.md`; bump `VERSION` in `engine.js` (minor for a new preset).

### The preset contract (checked by sync.mjs)

| Rule | Why |
|---|---|
| `cover` ends with every cell at **scale ≥ 1.03 on both axes** (`OVERSCALE`) and opacity 1 | Edge-to-edge cells leave antialiased seams at fractional device-pixel ratios. Scanline Flash once animated only `scaleY` and showed a white line down the middle. |
| `reveal` ends with every cell invisible (scale 0 on an axis, or opacity 0) | The overlay is hidden afterwards; visible cells would pop off. |
| `pageIn` ends at the page's natural state (no transform, opacity 1, normal filter), and uses `fromTo` | `pageIn` may run on an element that kept `pageOut`'s styles (Next.js persists `<main>`). |
| Page motion uses `vh()`/`vw()` and `viewportOrigin(page)`, never `yPercent` or the default origin | The page element is often far taller than the screen. |
| `reveal` sets its own `transformOrigin` if it differs from `cover`'s | The cells keep whatever origin the cover left. |
| Cover takes ≲ 1.2 s (warning) | The route can't change until the screen is covered. |
| Name: lowercase, = file name, not `off`/`none`/`false`/`default`; aliases unique | Names are typed in props and attributes. |

`dir` is `'forward'` for normal navigation and `'back'` for browser back/forward; use
`byDir(dir, forwardValue, backValue)` to mirror an effect.

### Shape presets (an SVG instead of a grid)

A preset has either a `grid` (the engine builds cells) or a `mount` (the preset builds its own
layer). Curvy (`presets/curvy.js`) is the reference shape preset:

```js
mount: ({ el }) => mountPath(el, SHAPES.rising.empty),   // one full-screen SVG <path>
cover: ({ gsap, layer, dir }) => gsap.timeline()
  .set(layer.path, { attr: { d: emptyShape } })
  .to(layer.path, { attr: { d: curvedShape }, duration: 0.8, ease: 'power4.in' })
  .to(layer.path, { attr: { d: fullShape }, duration: 0.2, ease: 'power1' }),
```

- `mount({ el })` runs once per preset (the engine rebuilds when the preset changes) and
  returns the layer object; cover/reveal get it as `layer` (`cells` is empty, `grid` null).
- `mountPath(el, d)` (helpers.js) adds the SVG with a 0–100 viewBox stretched over the screen,
  the `pt-layer` class (overscans every edge by 2px, the shape's version of `OVERSCALE`) and
  `pt-shape` on the path (fill follows `--pixel-transition-color`).
- Back/forward and reduced motion need "already covered": the engine plays the preset's own
  `cover` to its end instantly (`progress(1)`), so shape presets need nothing extra.
- Shape contract (sync.mjs, on top of the page rules): every `d` the preset uses has the same
  commands and number count (GSAP morphs `d` number by number; otherwise the shape jumps);
  the cover ends covering 100% of the viewBox, the reveal 0% (measured by flattening the path
  and sampling 1,600 points). The gallery's `?selftest` re-checks this with the real
  `getBBox()` in a browser and confirms the SVG overscans the screen.
- Paths must use absolute `M L H V Q C Z` commands (what the checks can measure). Edit shapes
  at https://yqnn.github.io/svg-path-editor/.
- Cost: morphing `d` repaints the shape each frame (not compositor-only like transforms); one
  path is cheap, but don't stack many.

Before reaching for `mount`, note a grid already covers more than it seems: a `1 × 1` grid is
a full-screen curtain (animate `clipPath` for a circle or a wipe), `1 × N` vertical blinds,
`N × 1` horizontal slats. Canvas or WebGL effects would use `mount` the same way as Curvy.

### Snapshot presets (the old page and the new page together)

Some transitions show both pages at once (Inner: the old page sinks back while the new one
is uncovered). Routers replace the old page the moment the route changes, so a preset with
`snapshot: true` animates a live copy of the screen instead:

1. `cover()` captures the screen (`core/snapshot.js`, before the overlay shows), puts it in
   the preset's `layer.slot`, then runs the preset's cover. Inner's cover is a zero-length
   `set()`, so the screen looks unchanged and navigation starts at once.
2. The route changes under the copy; `reveal()` animates the copy (Inner: clip it away from
   the bottom while it scales, lifts and dims) over the real new page.
3. At the end the engine calls `layer.clear()` to drop the copy.

The copy lives in a shadow root with constructed copies of the page's stylesheets. It is
scrolled like the page, freezes CSS animations, keeps form values, canvas pixels and video
frames, and replaces custom elements with plain boxes. AGENTS.md has why each is needed.
Back/forward and plain links in React are covered instantly after the router renders, so the
adapter calls `engine.prepareInstant()` from capture-phase `navigate`/`popstate` listeners to
copy the old page first. Coverage for these presets is measured on `clip-path: inset()`
(sync.mjs) and, in the gallery self-test, on the real copy.

Limits (documented in the preset's details): the copy is static (videos show their current
frame, iframes an empty box, web components only their light DOM), and selectors that need
`body`/`html` elements themselves (`body.home .x`) don't match inside it; class-based ones do,
because the copy's wrappers carry the `html` and `body` classes.

## Adding a framework

Write `assets/adapters/<framework>/…` that maps its navigation lifecycle to the engine:

1. Before the route changes: `await engine.cover({ dir, preset, page })`, and hold the route
   change until it resolves (Astro: wrap `event.loader`; React: navigate after the await).
2. After the new page is in the DOM, before it paints: `engine.reveal({ dir, page })`.
3. Route changes you didn't start (back/forward): `engine.coverInstant({ preset })` before the
   new page paints, then reveal with `dir: 'back'`.
4. Keep one engine per overlay element; `destroy()` on unmount.
5. Reuse the per-link conventions: `data-pixel-transition="<preset>|off"` (HTML) or a
   `transition` prop (components), and remember the preset per destination so back mirrors it.

Then add detection and wiring hints to `scripts/install.mjs`, a `references/<framework>.md`,
and a row in SKILL.md's workflow.

## Changing the engine

The engine's public API (`cover`, `reveal`, `coverInstant`, `destroy`, `state`, `preset`) is
what adapters depend on; keep it backward compatible, or bump the major `VERSION` and update
every adapter in the same change. Invariants worth keeping:

- `cover()` resolves when the **cells** finish, not when `pageOut` does.
- A second `cover()` while covering returns the same promise; while revealing, it reverses.
- Every animation ends by clearing the inline styles it added to the page.
- The overlay paints a solid backdrop in `data-pt-state="covered"` (CSS), so seams never show
  while a slow page loads.
- `reveal()` from `covered` first runs `paintBeforeReveal`: the new page's on-screen images
  are loaded, decoded and painted under a 0.99-opaque overlay (Chrome doesn't raster what an
  opaque layer hides), with the page on its own layer (`will-change`). Each step is capped at
  `PAINT_MAX_MS`; pages without images on screen skip it. A `cover()` meanwhile cancels it.

## Checks before publishing a change

```bash
node scripts/sync.mjs --check          # presets valid, generated files current
node scripts/preview.mjs               # then open /?selftest at desktop and phone width
```

Then try one real app per framework you touched (the dry run of `install.mjs` on a fresh
`npm create astro`, `create-next-app` or Vite + React Router project), click through,
press back, and run its production build.
