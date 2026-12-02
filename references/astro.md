# Astro

Works with Astro's client-side router: `<ClientRouter />` from `astro:transitions` (Astro 5+),
or `<ViewTransitions />` (Astro 3–4, same events). Tested on Astro 5.18; Astro 7 keeps the
same `astro:before-preparation` (with `loader` and `direction`) and `astro:page-load` events.

## Files

```
src/components/pixel-transition/
  PixelTransition.astro
  core/engine.js                    state machine (+ VERSION)
  core/helpers.js
  core/overlay.css
  core/preset-names.d.ts            generated preset name type
  core/presets/*.js + index.js      one file per transition + generated registry
```

## Wiring

In the shared layout (the one every page uses):

```astro
---
import { ClientRouter } from 'astro:transitions';
import PixelTransition from '../components/pixel-transition/PixelTransition.astro';
---
<html lang="en" transition:animate="none">
  <head>
    …
    <ClientRouter />
  </head>
  <body>
    <PixelTransition preset="bloom" color="#0b0b0f" target="main" />
    <slot />
  </body>
</html>
```

- `transition:animate="none"` on `<html>` turns off Astro's default cross-fade, which would
  otherwise run on top of the pixels and delay the reveal. If individual elements have their
  own `transition:animate`/`transition:name`, ask whether to keep them; morphs still run while
  the screen is covered, so they're invisible and only add delay.
- Props: `preset` (`rain | bloom | sweep | iris | scanline | shutter`, or `demo1`–`demo6`), `color` (any CSS colour;
  default is the preset colour or `--pixel-transition-color` from CSS), `target` (selector of
  the element that moves with the pixels, `""` for none).
- If the project has several layouts, render `<PixelTransition />` in each with the same
  props: `transition:persist="pixel-transition"` keeps one overlay across them. A page whose
  layout lacks it drops the overlay; the next page that has it creates a fresh one.

## Per-link control

Put `data-pixel-transition` on a link, or on any ancestor to cover a whole group:

```astro
<a href="/work/amali" data-pixel-transition="iris">Amali</a>   <!-- this link uses Iris -->
<nav data-pixel-transition="shutter">…</nav>                   <!-- every link in this nav -->
<a href="/cart" data-pixel-transition="off">Cart</a>           <!-- no transition -->
```

Going back from a page replays the preset that brought you there, mirrored (and nothing if you
arrived with `off`). Programmatic `navigate()` from `astro:transitions/client` uses the default.

## How it works

- `astro:before-preparation`: cover starts (pixels + `pageOut` on the old `main`), and
  `event.loader` is wrapped so the swap waits for both the cover and the next page's HTML.
  `event.direction === 'back'` selects the mirrored animation.
- `astro:page-load`: the new page is in the DOM and its scripts ran; reveal starts
  (pixels clear + `pageIn` on the new `main`).
- The overlay element is persisted, so cells are built once; the bundled `<script>` runs once
  per visit, so listeners are never doubled.
- Links with `data-astro-reload`, other origins and `target="_blank"` aren't handled by the
  router, so they get no transition. Nothing to change in links.

## Gotchas

- No `<ClientRouter />` → full page loads, no transition. Adding the router is a real change
  (scripts re-run rules change), so mention it to the user if the project doesn't have it yet:
  inline scripts that set things up on `DOMContentLoaded` should move to `astro:page-load`.
- `prefetch` makes the cover→reveal tighter; suggest `prefetch: true` in `astro.config` if it
  isn't on.
- If the site already has its own `astro:before-preparation` loader wrapper (another
  transition), the two will chain. Replace it, after asking.
- Existing per-page scripts that animate `main` on `astro:page-load` will fight `pageIn`; set
  `target` to an inner wrapper or `""`.
