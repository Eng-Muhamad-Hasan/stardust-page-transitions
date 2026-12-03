/**
 * Building blocks for presets. Dependency-free on purpose: presets import only this file,
 * and receive `gsap` through their context, so every preset can be loaded and validated in
 * plain Node (scripts/sync.mjs) without a browser or GSAP installed.
 */

/**
 * Scale a cell reaches when the screen is covered. Neighbouring cells must overlap on BOTH
 * axes, otherwise fractional device-pixel ratios (e.g. 125 %) show hairline seams between
 * them. sync.mjs enforces this for every preset.
 */
export const OVERSCALE = 1.03;

/** Filter values for the over-exposure flash. */
export const FLASH_FILTER = 'brightness(800%) saturate(600%)';
export const NORMAL_FILTER = 'brightness(100%) saturate(100%)';

/** Percent of the viewport height / width, in px (page motion must not depend on page length). */
export const vh = (n) => (window.innerHeight * n) / 100;
export const vw = (n) => (window.innerWidth * n) / 100;

/** Transform origin at the centre of the viewport, expressed in the element's own box. */
export const viewportOrigin = (el) => {
  const r = el.getBoundingClientRect();
  return `${window.innerWidth / 2 - r.left}px ${window.innerHeight / 2 - r.top}px`;
};

/** GSAP grid stagger. `from`: 'start' | 'end' | 'center' | 'edges' | 'random' | index. */
export const gridStagger = (grid, from, each) => ({ grid: [grid.rows, grid.columns], from, each });

/**
 * Stagger by row with random jitter (Pixel Rain). `reverse` walks from the last cell.
 * Returns a GSAP function-based stagger.
 */
export const rowStagger = (grid, { each = 0.03, jitter = 5, reverse = false } = {}) =>
  (index, _target, list) => {
    const i = reverse ? list.length - index - 1 : index;
    return each * (Math.floor(i / grid.columns) + Math.random() * jitter);
  };

/** Pick a value for the forward or the back (browser back/forward) direction. */
export const byDir = (dir, forward, back) => (dir === 'back' ? back : forward);

/**
 * A GSAP ease from a CustomEase-style path ("M0,0 C x1,y1 x2,y2 x3,y3 …", any number of cubic
 * segments), without the CustomEase plugin: GSAP accepts any (progress) => value function as
 * an ease. Keeps presets free of plugin registration. Paste curves from https://gsap.com/docs/v3/Eases/CustomEase
 */
export const bezierEase = (path) => {
  const n = (path.match(/-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/gi) ?? []).map(Number);
  const cubic = (a, b, c, d, t) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
  const xs = [];
  const ys = [];
  let [x0, y0] = n;
  for (let i = 2; i + 5 < n.length; i += 6) {
    const [x1, y1, x2, y2, x3, y3] = n.slice(i, i + 6);
    for (let k = xs.length ? 1 : 0; k <= 200; k++) {
      const t = k / 200;
      xs.push(cubic(x0, x1, x2, x3, t));
      ys.push(cubic(y0, y1, y2, y3, t));
    }
    [x0, y0] = [x3, y3];
  }
  return (p) => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    let lo = 0;
    let hi = xs.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] < p) lo = mid;
      else hi = mid;
    }
    const span = xs[hi] - xs[lo] || 1;
    return ys[lo] + ((p - xs[lo]) / span) * (ys[hi] - ys[lo]);
  };
};

export const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * For shape presets' `mount`: put one full-screen SVG with one path into the overlay.
 * The SVG stretches its 0–100 viewBox over the whole screen (preserveAspectRatio none), and
 * gets the `pt-layer` / `pt-shape` classes (overscan + colour, see overlay.css).
 * Animate the path's `d` with `attr: { d }`. Every `d` the preset uses must have the same
 * commands and number count, or GSAP can't interpolate and the shape jumps (sync.mjs checks).
 */
export const mountPath = (el, d, { viewBox = '0 0 100 100' } = {}) => {
  const doc = el.ownerDocument;
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'pt-layer');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('class', 'pt-shape');
  path.setAttribute('d', d);
  svg.appendChild(path);
  el.appendChild(svg);
  return { svg, path };
};

/**
 * Identity function that documents the preset shape (and gives editors autocompletion).
 * A preset is either a GRID preset (`grid`; cover/reveal animate `cells`) or a SHAPE preset
 * (`mount`; cover/reveal animate whatever `mount` returned, as `layer`).
 *
 * @template {string} N
 * @param {{
 *   name: N,                       // key used in props: lowercase, one word, = file name
 *   label: string,                 // display name: says what you SEE ("Diagonal Sweep")
 *   description: string,           // one sentence: what happens on screen and to the page
 *   mood: string,                  // feel, to help pick one for a site ("calm, editorial")
 *   aliases?: string[],            // other accepted names (e.g. 'demo3')
 *   demo?: number,                 // Codrops "Pixel Transition" demo number, if based on one
 *   credit?: string,               // attribution, if based on someone else's work
 *   color: string,                 // default cell / shape colour
 *   theme?: { background: string, text: string, gradient: string }, // original demo look (docs)
 *   grid?: { rows: number, columns: number },          // GRID: landscape grid
 *   portraitGrid?: { rows: number, columns: number },  // GRID: default swaps rows/columns
 *   mount?: (ctx: { el: HTMLElement }) => any,         // SHAPE: build DOM in the overlay, return the layer
 *   layerLabel?: string,           // SHAPE: what the layer is, for the docs ("SVG path")
 *   details?: string[],            // timing notes for references/presets.md
 *   cover: (ctx: CoverContext) => any,   // fill the screen (end: full coverage)
 *   reveal: (ctx: CoverContext) => any,  // clear the screen (end: nothing visible)
 *   pageOut?: (ctx: PageContext) => any, // leaving page moves while covering
 *   pageIn?: (ctx: PageContext) => any,  // arriving page settles while revealing (use fromTo)
 * }} preset
 *
 * @typedef {{ gsap: any, dir: 'forward' | 'back', grid: { rows: number, columns: number } | null }} BaseContext
 * @typedef {BaseContext & { cells: HTMLElement[], layer: any }} CoverContext
 * @typedef {BaseContext & { page: HTMLElement }} PageContext
 */
export const definePreset = (preset) => preset;
