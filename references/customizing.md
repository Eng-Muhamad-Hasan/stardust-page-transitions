# Customising

## Colour

Order of precedence: `color` prop/option → `--pixel-transition-color` set in CSS on any
ancestor (e.g. `:root { --pixel-transition-color: var(--brand-ink); }`) → the preset colour.
The `color` prop sets the variable inline on the overlay, so it wins.

Per-route colours: set `--pixel-transition-color` from the page (e.g. on `<html>` with a
`data-theme`) and don't pass `color`. The value read at cover time is the *leaving* page's.

Inner: the colour fills the margins around the sinking page; the page itself is dimmed by a
black scrim (to 60%), whatever the colour. Tint it with `--pixel-transition-scrim` (e.g. a
deep brand ink) on any ancestor.

## Page target

`target` is a selector (or, in React, a ref / element). It should exist on every page. Use an
inner wrapper when `main` contains `position: fixed` or `sticky` elements, since transforms
on an ancestor change how those behave during the animation. `null` / `""` = pixels only.

## Tweaking a preset in a project

Each transition is one file in the project's `core/presets/<name>.js`; change timings, eases,
grid or colour there. The shape, the helpers (`OVERSCALE`, `vh`, `viewportOrigin`,
`gridStagger`, `byDir`…) and the rules that keep a preset seamless are in
`references/architecture.md` ("The preset contract"). The short version: cover ends at scale
≥ 1.03 on both axes, reveal ends invisible, `pageIn` is a `fromTo` that ends at the page's
natural state, page motion uses viewport units.

A local tweak is overwritten by a later `install.mjs --force`. A change that should ship to
every project belongs in the skill: edit `assets/core/presets/<name>.js` there and run
`node scripts/sync.mjs`.

## A new transition

Add it to the **skill**, not to one project, so the gallery, types, docs and every future
install get it: `node scripts/new-preset.mjs <name> --label "…"` (see
`references/architecture.md`). Then re-run the install script with `--force` in projects that
should have it.

For a one-off effect in a single React project, a preset object can also be passed straight
to the provider's `preset` prop (memoise it; a new object recreates the engine).

## Engine API (`core/engine.js`)

```js
const pt = createPixelTransition(overlayEl, { preset, color, page });
pt.cover({ dir, page, preset })  // Promise<boolean>; `preset` overrides for this transition;
                                 // reuses a running cover; reverses a running reveal
pt.reveal({ dir, page })         // Promise<boolean>; same preset as the cover; waits for it,
                                 // then for the new page's on-screen images (max ~1 s each:
                                 // load, then paint)
pt.coverInstant({ preset })      // covered immediately (used for back/forward)
pt.state                         // 'idle' | 'covering' | 'covered' | 'revealing'
pt.preset                        // preset object of the current/last transition
pt.destroy()
```

`getPreset(name)` resolves names and aliases (from each preset's `aliases`, e.g. `demo1`–`demo6` and the first-draft names
`rows`, `burst`, `diagonal`, `flash`, `wipe`).

Promises resolve `false` when superseded. The overlay gets `data-pt-state` while active, handy
for CSS (e.g. hide a custom cursor while covering).

## Intro reveal on first load

Not on by default (it hides content until JS runs). If wanted: render the overlay covered
(`style="visibility:visible"` and cells at full size via `coverInstant()` as early as possible)
and call `reveal()` once fonts/images are ready. Keep a `<noscript>` style that hides the
overlay.

## Accessibility

- Reduced motion → 200 ms fade, no page motion (automatic).
- The overlay is `aria-hidden` and blocks pointer input only while visible.
- Focus: after navigation, frameworks handle focus as before (Astro and React Router announce
  route changes; Next.js moves focus to the new page). The transition doesn't change that.
