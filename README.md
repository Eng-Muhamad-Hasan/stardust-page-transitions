# Stardust page transitions

A [Claude](https://claude.com/claude-code) skill that adds page transitions to **Astro**,
**Next.js (App Router)** and **React Router** projects. A grid of squares or a curved SVG
wave covers the screen while the route changes, then clears to reveal the new page, or (Inner)
the old page sinks back while the new one rises over it. The leaving and arriving pages move
with it, and the browser back button plays a mirrored version.

<!-- Add a short GIF of the transitions here (record it from the preview gallery). -->

## The transitions

| Name | `preset` | What you see | Feels |
|---|---|---|---|
| Pixel Rain | `rain` | Squares fall into place row by row with a ragged edge; the page sinks away | calm, editorial |
| Bloom | `bloom` | Squares bloom out from the centre; the page stretches wide and fades | energetic, playful |
| Diagonal Sweep | `sweep` | A diagonal wave of squares sweeps in from the corner; the page zooms back | directional, confident |
| Iris | `iris` | Closes in from the edges like a camera iris, then opens from the centre | cinematic |
| Scanline Flash | `scanline` | Thin horizontal bars stretch shut while the page over-exposes to white | bold, glitchy |
| Shutter | `shutter` | Solid blocks slide shut left to right like shutters; the page glides aside | clean, corporate |
| Curvy | `curvy` | A curved wave rises from the bottom, covers the screen and rolls off the top | fluid, elegant |
| Inner | `inner` | The page sinks back into the dark while the new page rises over it from the bottom | layered, cinematic |

Watch them all before choosing:

```bash
node scripts/preview.mjs   # opens a gallery at http://localhost:4400/
```

## Install the skill

Clone it into your Claude skills folder:

```bash
git clone https://github.com/Eng-Muhamad-Hasan/stardust-page-transitions ~/.claude/skills/stardust-page-transitions
```

Requires Node.js 18 or newer. No npm install is needed for the skill itself.

## Use it

In a project, ask Claude for page transitions, for example:

> Add page transitions to this site
> Use the Iris transition, with our brand colour
> Add Stardust page transitions, Bloom by default and none on the checkout pages

Claude then:

1. **Detects** your framework, layout file, TypeScript, existing transitions and brand colours.
2. **Shows** the transitions in the live gallery and asks you to pick one (skipped if you
   already named one).
3. **Installs** the files into `src/components/pixel-transition/` and adds GSAP.
4. **Wires** it into your layout and navigation links.
5. **Checks** it in the browser, then tells you how to change or remove it.

The only dependency added to your project is [`gsap`](https://gsap.com).

## In your code

Astro, in the shared layout (requires `<ClientRouter />`):

```astro
<PixelTransition preset="iris" color="#0b0b0f" />
<a href="/work" data-pixel-transition="sweep">Work</a>   <!-- per link -->
<a href="/cart" data-pixel-transition="off">Cart</a>     <!-- opt out -->
```

Next.js (`app/layout`) and React Router (root layout):

```jsx
<PixelTransitionProvider preset="iris" color="#0b0b0f">{children}</PixelTransitionProvider>

<TransitionLink href="/work">Work</TransitionLink>                    {/* React Router: to="/work" */}
<TransitionLink href="/case" transition="sweep">Case study</TransitionLink>
<TransitionLink href="/cart" transition={false}>Cart</TransitionLink>
```

`prefers-reduced-motion` gets a short fade instead. Browser back replays the transition that
brought you to the page, mirrored (Inner plays its one animation both ways).

## Supported

| | Tested with |
|---|---|
| Astro | 5.18 (`<ClientRouter />`; Astro 3–4 `<ViewTransitions />` uses the same events) |
| Next.js | 16.5, App Router (Pages Router is not supported) |
| React Router | 8.5 (v6 and v7 supported; v6 imports are rewritten automatically) |
| React | 19.3 |
| GSAP | 3.15 |

Tested on Windows in Chromium (the app's browser and Chrome 158). Not yet tested in Safari or
Firefox, or with Astro 7, Next.js 13–15 or React Router 6–7.

## Contributing

Each transition is one file in `assets/core/presets/`: a grid of cells, its own SVG layer
(see `curvy.js`), or a live copy of the page (see `inner.js`). Start a new one with
`node scripts/new-preset.mjs <name>` and finish with `node scripts/sync.mjs`, which checks it
and regenerates the docs and types. See [AGENTS.md](AGENTS.md) and
[references/architecture.md](references/architecture.md). Changes are listed in
[CHANGELOG.md](CHANGELOG.md).

## Credits and license

The six grid transitions are based on the [Codrops "Pixel Transition" demos](https://tympanus.net/codrops/?p=71437)
(MIT), after an animation by [Niccolò Miranda](https://www.instagram.com/niccolomiranda/).
Curvy is based on [Codrops Sketch 021, "SVG Path Page Transition (Vertical)"](https://tympanus.net/Sketches/021-svg-path-page-transition-vertical/)
(MIT). Inner is based on the Codrops tutorial ["Building Asynchronous Page Transitions in
Vanilla JavaScript"](https://tympanus.net/codrops/?p=109206) (MIT, per its demo's README).
Animation by [GSAP](https://gsap.com), installed separately under its own license.

[MIT](LICENSE)
