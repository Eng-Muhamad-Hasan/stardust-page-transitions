# AGENTS.md: working on stardust-page-transitions

This folder is a Claude skill that installs pixel-grid page transitions into Astro, Next.js
(App Router) and React Router projects. You are here to **change the skill**, not to use it.
How Claude uses it in a project is `SKILL.md`; how the code is built is
`references/architecture.md` (read it first). This file holds what the code doesn't tell
you: the commands, the rules, and the decisions and bugs behind them.

## Commands

```bash
node scripts/sync.mjs                    # after ANY preset change: validate + regenerate
node scripts/sync.mjs --check            # same, but fail instead of writing (CI / before publishing)
node scripts/new-preset.mjs <name> --label "Display Name" [--from <preset>]
node scripts/preview.mjs [--port 4400]   # gallery; open /?preset=<name> and /?selftest
node scripts/install.mjs --project <app> --dry-run   # what an install would do, writes nothing
```

No dependencies to install: everything is plain Node (ESM). The gallery loads GSAP from
jsDelivr, so it needs network access.

## Rules

- **A preset's facts live only in its file** (`assets/core/presets/<name>.js`). Never edit
  files marked GENERATED: `assets/core/presets/index.js`, `assets/core/preset-names.d.ts`,
  `references/presets.md`, and the `description:` line and preset table in `SKILL.md`.
  Edit the preset or the template in `scripts/sync.mjs`, then run it.
- **Presets never import GSAP.** They get `gsap` in their context and import only
  `../helpers.js`. That is what lets `sync.mjs` load and check them in plain Node.
- **Every change ends with** `sync.mjs --check` passing and `/?selftest` passing at desktop
  and phone width. Engine or adapter changes also need a real app per framework touched
  (see Testing).
- **Version:** `VERSION` in `assets/core/engine.js` describes the *installed* files. Bump it
  when they change: minor for a new preset or option, major when the engine API or installed
  layout changes. Don't bump it for skill-only changes (SKILL.md, scripts, docs). Add every
  change to `CHANGELOG.md`.
- **Keep each preset's `credit`.** The six grid presets are based on the Codrops "Pixel
  Transition" demos (MIT), after an animation by Niccolò Miranda; Curvy on Codrops Sketch 021
  (codrops-sketches, MIT 2022); Inner on the Codrops tutorial "Building Asynchronous Page
  Transitions in Vanilla JavaScript" (MIT per its README, no license file shipped). A preset
  ported from someone's MIT code also needs their notice added to `LICENSE`, verbatim (or a
  credit stating why there is none).
- **Presets don't import GSAP plugins.** Use `bezierEase(path)` from helpers.js for a
  CustomEase curve; it's a plain function ease, so no plugin registration in projects.
- **Naming:** a preset is named for what you *see* (Pixel Rain, Shutter), not how it's coded.
  The key is what developers type in props: lowercase, one word, equal to the file name.
  `off`, `none`, `false` and `default` are reserved.

## Decisions (and why)

- **Skill name vs code names.** The skill is "Stardust" (`stardust-page-transitions`), but
  the names inside installed projects stay "pixel": `PixelTransition`,
  `PixelTransitionProvider`, `TransitionLink`, `data-pixel-transition`,
  `--pixel-transition-color`, folder `pixel-transition/`. Renaming them would break every
  existing install. Decided by the owner; don't rename them.
- **Presets were renamed from the demo numbers** to rain, bloom, sweep, iris, scanline,
  shutter. Each keeps aliases (`demo1`–`demo6` and the first names `rows`, `burst`,
  `diagonal`, `flash`, `wipe`) so old installs and "use demo 3" still work. Never drop an
  alias.
- **Two kinds of preset: grid and shape.** A preset has a `grid` (the engine builds cells) or
  a `mount` (it builds its own layer, e.g. one SVG path via `mountPath()`); cover/reveal get
  `cells` or `layer`. The engine's only shape-specific code is `build()` and `fillNow()` (play
  the preset's own cover to its end for back/forward and reduced motion), so adapters never
  changed. Curvy is the reference. A shape preset's paths must all share one structure (same
  commands, same number count): GSAP morphs `d` number by number, and `sync.mjs` rejects a
  mismatch. Its cover must end covering 100% of the viewBox and its reveal 0% (sync.mjs
  samples the flattened path; the gallery self-test re-checks with `getBBox()`).
- **Snapshot presets (Inner).** A transition that shows the old and new page together can't
  use the real old page: routers replace it. `snapshot: true` makes the engine put a live
  copy of the screen (`core/snapshot.js`) into the preset's `layer.slot` when the transition
  starts, so the cover is instant and the reveal animates the copy over the new page. Design
  choices, each fixing a real problem:
  - **Shadow root:** the copy's ids, radio groups and styles can't clash with the page.
  - **Constructed stylesheets:** Astro removes the old page's `<style>`s on swap, and a
    cloned `<link>` would flash unstyled.
  - **Custom elements replaced by plain boxes:** an Astro island would otherwise hydrate
    twice.
  - **A scroll container at the page's scroll position:** sticky elements stay where they
    were.
  - **Frozen CSS animations:** entrance animations would otherwise restart.
  
  For back/forward and plain links (instant covers), the React adapter calls
  `engine.prepareInstant()` in capture-phase `navigate`/`popstate` listeners, before the
  router renders, and the engine keeps the first capture of a burst. Without a capture, a
  page-coloured sheet stands in.
- **Inner plays one animation both ways** (the owner's choice, as in the demo): its reveal
  ignores `dir`.
- **Inner's dim is a black scrim, not page opacity.** The demo fades the old page to 0.4
  over a black `body`; fading over the transition colour lost the dark look when a project
  set a light `color`. A scrim at 0.6 over the opaque page is the same picture by default
  and stays dark with any colour (owner asked for the demo's "dark opacity"). Tint:
  `--pixel-transition-scrim`.
- **Cover overlap: `OVERSCALE` (1.03) on both axes.** Edge-to-edge cells leave antialiased
  seams at fractional device-pixel ratios (125 % on Windows). Scanline Flash once scaled
  only `scaleY` and showed a white line down the middle. `sync.mjs` now rejects this.
- **Solid backdrop when covered** (`.pt-overlay[data-pt-state='covered']` in `overlay.css`):
  cells are separate GPU layers, so even overlapping ones show faint seams while a slow page
  holds the cover.
- **Page motion is measured from the viewport** (`vh`, `vw`, `viewportOrigin`), never
  `yPercent` or the element's own centre: the target (`main`) can be far taller than the
  screen.
- **`cover()` resolves when the cells finish**, not when `pageOut` does, so navigation isn't
  delayed by a long page tween.
- **The demos' original look** (`theme` on each preset) is documentation only; projects use
  their own palette. The install script suggests a brand colour from CSS custom properties.
- **Supported:** Astro (`<ClientRouter />`), Next.js App Router, React Router v6–v8. Not
  supported, and the install script says so: Next.js Pages Router, Remix v2, plain React
  without a router (views switched with state), Vue/Svelte/Angular. A "view swap" adapter for
  routerless React is the known gap.
- **Developer flow** (SKILL.md): detect, don't ask; show the list *with* the live gallery;
  one dialog for default preset + optional per-section presets + colour; a preset the
  developer already named is matched loosely and confirmed in one line.

## Bugs already fixed (don't reintroduce)

- **React Router 8 renders back/forward before `popstate` fires** (it uses the Navigation
  API). The React adapter therefore covers in a **layout effect on pathname change**
  (`coverInstant()` before paint, then reveal). It doesn't rely on event order; traversals
  are only used to pick `dir: 'back'`.
- **Next.js 16 keeps visited pages mounted but hidden** (React `<Activity>`), so several
  `<main>` elements exist. The engine (1) picks the *visible* match for a selector target
  and (2) clears the styles of the element `pageOut` animated when the reveal starts.
  Without that, a hidden page kept half-finished styles (opacity 0.03, shifted) and showed
  them when you came back.
- **`stop()` kills the cover timeline, including a still-running `pageOut`.** So the engine
  tracks every page element it styles (`styledPages` in `engine.js`) and `cleanPages()`
  clears them: when a reveal starts (all but the new page), when it ends, and in
  `destroy()`. This also covers a reveal played backwards (a click mid-reveal) and an
  engine destroyed mid-reveal; both used to leave half-finished styles.
- **Never `gsap.killTweensOf(page)`.** It kills *every* tween on the element, including the
  developer's own animations on `<main>` (measured: theirs froze at the reveal). The engine's
  page tweens all live in its timeline, which `stop()` kills; pages only need `clearProps`.
- **The overlay is `display: none` when idle** and `will-change` applies only while
  `data-pt-state` is set (`overlay.css`). Up to 400 cells used to stay promoted to GPU layers
  between transitions.
- **Astro's default cross-fade fights the pixels:** wiring requires
  `transition:animate="none"` on `<html>`.
- **Reveals stalled on image-heavy pages** ("the page re-renders during Inner"). Chrome
  doesn't raster what an opaque layer hides, so the new page was painted, and its images
  decoded, only as the reveal uncovered it, and each frame waited (5–9 frames, up to 650 ms
  each). `paintBeforeReveal` (engine.js) waits, while covered, for the on-screen images to
  load and decode. Then the overlay goes 0.99 opaque for three frames so the page underneath
  gets painted. Two frames weren't enough: the main thread runs a frame ahead of raster. The
  page also gets `will-change` for the reveal, because a page promoted by `pageIn`'s
  transform was painted again from scratch. `img.decode()` alone doesn't help (measured).

## Testing

Tested with Astro 5.18.2, Next.js 16.5.0 (Turbopack, React Compiler, `cacheComponents`),
React Router 8.5.3, React 19.3.1, GSAP 3.15.1 (projects) and 3.13.0 (gallery CDN), in the
desktop app's Chromium browser and Chrome 158.

To test a change end to end, create a scratch app per framework, install with
`scripts/install.mjs --project <app> --preset <name>`, add two or three routes and some links
(including `data-pixel-transition="iris"` / `transition="iris"` and `="off"` / `{false}`),
then check:
forward, back (mirrored, same preset), a slow route (cover holds), opt-out both ways, no
inline styles left on any `<main>` (hidden ones too), console clean, production build passes.

Traps:

- **Test in the foreground browser tab.** Background tabs pause `requestAnimationFrame`, so
  GSAP stalls mid-transition and the results look like bugs. Editing a file the browser pane
  shows can open it in a new tab and push the gallery to the background mid-test.
- **`/?selftest` takes ~30 s** (8 presets × 2 directions). Poll `window.__selftest` across
  more than one script call instead of one long wait.
- **The tab running a test must be the front tab in the pane**, not just a visible pane:
  starting another app's dev server opens its tab in front and pauses the gallery's
  animations (the self-test then never finishes). `tabs_select` the gallery tab first.
- **Smoothness with images:** use large photos (several megapixels) with a cache-busting
  query per visit (cached, decoded images hide the problem). Log `requestAnimationFrame`
  deltas while `data-pt-state="revealing"`. A smooth reveal is ~42 frames of ~17 ms for Inner.
  In `next dev`, the framework's own long tasks add noise; repeat a run before concluding.
- **Snapshot fidelity check:** a route with a slow loader holds the cover, so a screenshot
  before the click and one during the hold must look identical.
- **Compare overlay geometry against the overlay's own box, not `innerWidth`/`innerHeight`**:
  those include the page's scrollbar, the fixed overlay doesn't.
- **Browser automation may cut a script off when the URL changes**, even a client-side
  `pushState`. Start the steps with `setTimeout`, store results on `window`, read them in a
  second call.
- **Astro 7 would not start on the original Windows machine** (its native `satteri` binding
  failed to load), so Astro was tested on 5.18. The transition events are the same in 7.
- **Next 16 `cacheComponents`** rejects an artificially slow page (`await setTimeout`) at
  build time; that's the test page, not the adapter. Use `export const instant = false` or
  remove the delay before `next build`.
- **Running two `npm install`s into one folder at once corrupts it**; install sequentially.
- **Strict-mode React** mounts effects twice in dev; the engine is created and destroyed
  once more than you'd expect. That's fine, don't "fix" it.

## Map

`references/architecture.md` has the full file map, the layer diagram, the preset contract,
and how to add a preset or a framework adapter. `CHANGELOG.md` has the history.
