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
 * Identity function that documents the preset shape (and gives editors autocompletion).
 *
 * @template {string} N
 * @param {{
 *   name: N,                       // key used in props: lowercase, one word, = file name
 *   label: string,                 // display name: says what you SEE ("Diagonal Sweep")
 *   description: string,           // one sentence: what happens to the squares and the page
 *   mood: string,                  // feel, to help pick one for a site ("calm, editorial")
 *   aliases?: string[],            // other accepted names (e.g. 'demo3')
 *   demo?: number,                 // Codrops demo number, if based on one
 *   credit?: string,               // attribution, if based on someone else's work
 *   color: string,                 // default cell colour
 *   theme?: { background: string, text: string, gradient: string }, // original demo look (docs)
 *   grid: { rows: number, columns: number },          // landscape grid
 *   portraitGrid?: { rows: number, columns: number }, // default: rows/columns swapped
 *   details?: string[],            // timing notes for references/presets.md
 *   cover: (ctx: CellsContext) => any,   // squares fill the screen (end: full coverage)
 *   reveal: (ctx: CellsContext) => any,  // squares clear (end: invisible)
 *   pageOut?: (ctx: PageContext) => any, // leaving page moves while covering
 *   pageIn?: (ctx: PageContext) => any,  // arriving page settles while revealing (use fromTo)
 * }} preset
 *
 * @typedef {{ gsap: any, dir: 'forward' | 'back', grid: { rows: number, columns: number } }} BaseContext
 * @typedef {BaseContext & { cells: HTMLElement[] }} CellsContext
 * @typedef {BaseContext & { page: HTMLElement }} PageContext
 */
export const definePreset = (preset) => preset;
