/**
 * Pixel page-transition engine: the state machine every framework adapter drives.
 * It knows nothing about routers or presets' looks; presets know nothing about routers.
 *
 *   const pt = createPixelTransition(overlayEl, { preset: 'bloom', color: '#000', page: 'main' });
 *   await pt.cover({ dir: 'forward' });   // squares fill the screen, the page animates out
 *   // ...swap the route...
 *   await pt.reveal({ dir: 'forward' });  // squares clear, the new page animates in
 *
 * Both return Promise<boolean>: true when the animation finished, false when it was
 * superseded (a newer cover/reveal) or the engine was destroyed.
 *
 * States: idle → covering → covered → revealing → idle
 * - cover() while covering reuses the running cover; cover() while revealing reverses the
 *   reveal from where it is, so nothing flashes.
 * - prefers-reduced-motion: a 200 ms overlay fade, no page motion.
 * - The overlay blocks pointer events while visible (no double navigations).
 */
import { gsap } from 'gsap';
import { OVERSCALE } from './helpers.js';
import { captureScreen, pageBackground, placeSnapshot } from './snapshot.js';
import { PRESETS, DEFAULT_PRESET, PRESET_ALIASES, getPreset } from './presets/index.js';

/** Version of the installed files (see CHANGELOG.md in the skill). */
export const VERSION = '2.2.2';

// A capture taken just before an instant cover (prepareInstant) is used if it's this fresh.
const SHOT_MAX_AGE_MS = 1500;

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const PAGE_PROPS = 'transform,transformOrigin,opacity,filter';

// Pages given will-change by paintBeforeReveal (cleared with the page's other styles).
const promotedPages = new WeakSet();

const isRendered = (el) => (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0);

function resolveTarget(target) {
  if (typeof document === 'undefined' || !target) return null;
  if (typeof target === 'string') {
    // Routers may keep visited pages mounted but hidden (Next.js 16 / React <Activity>),
    // so several elements can match: use the one actually on screen.
    const all = document.querySelectorAll(target);
    for (const el of all) if (isRendered(el)) return el;
    return all[0] ?? null;
  }
  if (typeof Element !== 'undefined' && target instanceof Element) return target;
  if (typeof target === 'object' && 'current' in target) return target.current ?? null;
  return null;
}

// Longest the reveal waits for the new page's images to load, and then to be painted
// (see paintBeforeReveal).
const PAINT_MAX_MS = 1000;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** <img>s of `root` that are at least partly on screen (and not broken). */
function onScreenImages(root) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const found = [];
  for (const img of root.querySelectorAll('img')) {
    if (img.complete && !img.naturalWidth) continue; // broken: nothing to wait for
    const r = img.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
    found.push(img);
  }
  return found;
}

/**
 * Before a reveal: let the browser load, decode and paint the new page's on-screen images
 * while the screen is still covered, so the reveal doesn't stall on them.
 *
 * Chrome doesn't raster what an opaque layer hides, so under a covering overlay the new page
 * isn't painted at all; it would be painted, and its images decoded, tile by tile as the
 * reveal uncovers it, and every one of those frames waits for that work (measured with large
 * photos: Inner's 0.7 s reveal got 5–9 frames, up to 650 ms each). For a few frames the
 * overlay is 0.99 opaque (no visible difference) so the page underneath gets painted.
 * Pages without images on screen skip all of this. Each step is capped at PAINT_MAX_MS.
 */
async function paintBeforeReveal(overlay, pageEl) {
  const root = pageEl ?? overlay.ownerDocument.body;
  // The page is still covered: drop what pageOut left (e.g. opacity 0, which isn't painted).
  if (pageEl) gsap.set(pageEl, { clearProps: PAGE_PROPS });
  const images = onScreenImages(root);
  if (!images.length) return;
  // pageIn moves the page with a transform, which gives it its own GPU layer when the reveal
  // starts: painted again from scratch, images and all. Give it that layer now, so what's
  // painted here is what the reveal moves (unless the developer set will-change themselves).
  if (pageEl && !pageEl.style.willChange) {
    pageEl.style.willChange = 'transform, opacity';
    promotedPages.add(pageEl);
  }
  gsap.set(overlay, { opacity: 0.99 });
  try {
    // Loaded and decoded (a slow network shouldn't hold the cover forever)…
    await Promise.race([Promise.all(images.map((img) => img.decode().catch(() => {}))), delay(PAINT_MAX_MS)]);
    // …then painted. A frame doesn't start until the previous one's raster is done, and the
    // main thread can run a frame ahead of it, so three frames (measured: two weren't enough).
    await Promise.race([
      (async () => {
        for (let i = 0; i < 3; i++) await nextFrame();
      })(),
      delay(PAINT_MAX_MS),
    ]);
  } finally {
    gsap.set(overlay, { opacity: 1 });
  }
}

/** Preset object for a name, alias or custom preset object (falls back to the default). */
export function resolvePreset(preset) {
  if (preset && typeof preset === 'object') return preset;
  const found = getPreset(preset);
  if (preset && !found) {
    console.warn(`[pixel-transition] Unknown preset "${preset}", using "${DEFAULT_PRESET}".`);
  }
  return found ?? PRESETS[DEFAULT_PRESET];
}

export function createPixelTransition(el, options = {}) {
  const defaultPreset = resolvePreset(options.preset);
  let preset = defaultPreset; // preset of the transition in progress
  const defaultPage = options.page ?? null;

  let state = 'idle';
  let grid = null;
  let cells = [];
  let layer = null; // what a `mount` preset built (e.g. { path }); null for grid presets
  let built = null; // what the overlay holds now: 'rowsxcolumns' for a grid, or the mount preset
  let tl = null;
  let gen = 0;
  let settle = null;
  let pending = null;
  let paintTicket = 0; // bumped by cover()/coverInstant()/destroy(): a waiting reveal gives up
  // Page elements this engine has put inline styles on (pageOut / pageIn). Every one is
  // cleaned before it's left behind: routers may keep old pages mounted but hidden
  // (Next.js 16), and half-finished styles would show when the user comes back.
  const styledPages = new Set();

  el.classList.add('pt-overlay');
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--pt-preset-color', preset.color);
  if (options.color) el.style.setProperty('--pixel-transition-color', options.color);

  /* ---------- the overlay's content: a grid of cells, or a preset's own layer ---------- */

  // Switch the preset for the next transition (only called while idle).
  const use = (next) => {
    const p = next ? resolvePreset(next) : defaultPreset;
    if (p === preset) return;
    preset = p;
    built = null; // force a rebuild for the new preset
    el.style.setProperty('--pt-preset-color', preset.color);
  };

  const pickGrid = () => {
    const portrait = window.innerHeight > window.innerWidth;
    if (!portrait) return preset.grid;
    return preset.portraitGrid ?? { rows: preset.grid.columns, columns: preset.grid.rows };
  };

  // (Re)build only when needed: preset switch, or a grid size change (rotation).
  const build = () => {
    if (preset.mount) {
      // The preset builds its own DOM (e.g. an SVG path) inside a 1×1 overlay.
      if (built === preset) return;
      built = preset;
      grid = null;
      cells = [];
      el.style.setProperty('--pt-rows', '1');
      el.style.setProperty('--pt-columns', '1');
      el.replaceChildren();
      layer = preset.mount({ el }) ?? null;
      return;
    }
    const next = pickGrid();
    const key = `${next.rows}x${next.columns}`;
    if (built === key) return;
    built = key;
    grid = next;
    layer = null;
    el.style.setProperty('--pt-rows', String(grid.rows));
    el.style.setProperty('--pt-columns', String(grid.columns));
    const frag = document.createDocumentFragment();
    cells = Array.from({ length: grid.rows * grid.columns }, () => {
      const cell = document.createElement('div');
      cell.className = 'pt-cell';
      frag.appendChild(cell);
      return cell;
    });
    el.replaceChildren(frag);
  };

  // `snapshot: true` presets (Inner) get a live copy of the screen as it is right now. Taken
  // before the overlay shows, and excluding the overlay itself.
  let pendingShot = null; // { snapshot, at } from prepareInstant()
  const capture = (p = preset) => (p.snapshot ? captureScreen({ doc: el.ownerDocument, exclude: el }) : null);
  // Put it in the layer's `slot` (after show(): restoring its scroll position needs layout).
  // Without a capture (back/forward with nothing captured) the slot shows the page colour.
  const placeCapture = (snapshot) => {
    const slot = layer?.slot;
    if (!preset.snapshot || !slot) return;
    if (snapshot) {
      slot.style.background = '';
      placeSnapshot(slot, snapshot);
    } else {
      slot.replaceChildren();
      slot.style.background = pageBackground(el.ownerDocument);
    }
  };

  // Jump straight to "fully covered" (back/forward, reduced motion).
  const fillNow = (ctx) => {
    if (!preset.mount) {
      gsap.set(cells, { scale: OVERSCALE, opacity: 1 });
      return;
    }
    const anim = preset.cover({ ...ctx, cells, layer });
    anim.progress(1); // render the cover's end state…
    anim.kill(); // …and drop the animation (its end values stay)
  };

  /* ---------- state ---------- */

  const setState = (s) => {
    state = s;
    if (s === 'idle') delete el.dataset.ptState;
    else el.dataset.ptState = s;
  };

  const show = () => {
    el.style.visibility = 'visible';
    el.style.pointerEvents = 'auto';
    gsap.set(el, { opacity: 1 });
  };

  const hide = () => {
    el.style.visibility = '';
    el.style.pointerEvents = '';
    gsap.set(el, { clearProps: 'opacity' });
  };

  // Remove the inline styles the engine added to page elements (all, or all but `keep`).
  // Only clearProps: never killTweensOf(page), which would also kill the developer's own
  // tweens on that element. The engine's own page tweens live in `tl`, which stop() kills.
  const cleanPages = (keep = null) => {
    for (const page of styledPages) {
      if (page === keep) continue;
      gsap.set(page, { clearProps: PAGE_PROPS });
      if (promotedPages.delete(page)) page.style.willChange = '';
      styledPages.delete(page);
    }
  };

  // Kill whatever runs now; its promise resolves false.
  const stop = () => {
    gen++;
    tl?.kill();
    tl = null;
    const s = settle;
    settle = null;
    pending = null;
    s?.(false);
  };

  // Track a timeline; resolve when it completes (or at `at` seconds), then enter `endState`.
  const run = (timeline, endState, { at, onEnd } = {}) => {
    const my = ++gen;
    tl = timeline;
    pending = new Promise((resolve) => {
      settle = resolve;
      const done = () => {
        if (my !== gen) return;
        settle = null;
        pending = null;
        setState(endState);
        onEnd?.();
        if (endState === 'idle') {
          tl = null;
          hide();
        }
        resolve(true);
      };
      if (at == null) timeline.eventCallback('onComplete', done);
      else timeline.call(done, null, at);
    });
    return pending;
  };

  // Covering while a reveal runs: play the reveal backwards from where it is.
  const reverseReveal = () => {
    const t = tl;
    const prev = settle;
    settle = null;
    prev?.(false);
    const my = ++gen;
    setState('covering');
    show();
    pending = new Promise((resolve) => {
      settle = resolve;
      t.eventCallback('onReverseComplete', () => {
        if (my !== gen) return;
        settle = null;
        pending = null;
        setState('covered');
        resolve(true);
      });
      t.timeScale(1.5).reverse();
    });
    return pending;
  };

  const context = (dir) => ({ gsap, dir: dir === 'back' ? 'back' : 'forward', grid });

  /* ---------- public API ---------- */

  return {
    el,
    /** Preset object of the current (or last) transition. */
    get preset() {
      return preset;
    },
    /** 'idle' | 'covering' | 'covered' | 'revealing' */
    get state() {
      return state;
    },
    get cells() {
      return cells;
    },
    /** What a `mount` preset built (null for grid presets). */
    get layer() {
      return layer;
    },

    /**
     * The overlay fills the screen; the page element animates out.
     * `preset` overrides the default for this one transition (its reveal uses it too).
     */
    cover({ dir = 'forward', page, preset: override } = {}) {
      paintTicket++; // a reveal still waiting for images gives up
      if (state === 'covered') return Promise.resolve(true);
      if (state === 'covering' && pending) return pending;
      if (state === 'revealing' && tl) return reverseReveal();

      stop();
      use(override);
      build();
      const snapshot = capture(); // before the overlay shows
      setState('covering');
      show();
      placeCapture(snapshot);
      const ctx = { ...context(dir), snapshot };
      const pageEl = resolveTarget(page ?? defaultPage);
      const timeline = gsap.timeline();

      if (prefersReducedMotion()) {
        fillNow(ctx);
        timeline.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: 'none' });
        return run(timeline, 'covered');
      }

      const coverAnim = preset.cover({ ...ctx, cells, layer });
      timeline.add(coverAnim, 0);
      if (pageEl && preset.pageOut) {
        styledPages.add(pageEl);
        timeline.add(preset.pageOut({ ...ctx, page: pageEl }), 0);
      }
      // Resolve as soon as the screen is covered, even if the page tween runs longer.
      return run(timeline, 'covered', { at: coverAnim.totalDuration() });
    },

    /** The overlay clears the screen; the (new) page element animates in. */
    async reveal({ dir = 'forward', page } = {}) {
      if (state === 'idle') return true;
      if (state === 'covering' && pending) {
        const ok = await pending;
        if (!ok) return false;
      }
      if (state === 'covered') {
        // Get the new page's images painted while it's still covered. A newer cover(),
        // reveal() or destroy() meanwhile wins (a newer navigation reveals again).
        const ticket = ++paintTicket;
        tl?.kill(); // a pageOut still running would restyle the page while it's painted
        const target = resolveTarget(page ?? defaultPage);
        if (target) styledPages.add(target); // cleaned even if this reveal is superseded
        await paintBeforeReveal(el, target);
        if (ticket !== paintTicket || state !== 'covered') return false;
      }

      stop(); // kills the cover timeline, including a pageOut still running…
      setState('revealing');
      const ctx = context(dir);
      const pageEl = resolveTarget(page ?? defaultPage);
      cleanPages(pageEl); // …so every page we're leaving behind is cleaned now
      if (pageEl) {
        // Reset transforms for pageIn. Opacity stays (pageIn's start state replaces it in this
        // same frame); paintBeforeReveal has already cleared it on a covered page.
        gsap.set(pageEl, { clearProps: 'transform,filter' });
        styledPages.add(pageEl);
      }
      const timeline = gsap.timeline();
      const onEnd = () => {
        cleanPages();
        layer?.clear?.(); // e.g. drop Inner's snapshot (it holds a copy of the old page)
      };

      if (prefersReducedMotion()) {
        if (pageEl) gsap.set(pageEl, { clearProps: 'opacity' });
        timeline.to(el, { opacity: 0, duration: 0.2, ease: 'none' });
        return run(timeline, 'idle', { onEnd });
      }

      timeline.add(preset.reveal({ ...ctx, cells, layer }), 0);
      if (pageEl && preset.pageIn) timeline.add(preset.pageIn({ ...ctx, page: pageEl }), 0);
      return run(timeline, 'idle', { onEnd });
    },

    /**
     * Cover immediately (browser back/forward, where the route has already changed). A
     * snapshot preset uses the capture from prepareInstant(); without one it shows the
     * backdrop colour instead of the old page.
     */
    coverInstant({ preset: override } = {}) {
      paintTicket++;
      stop();
      use(override);
      build();
      const fresh = pendingShot && performance.now() - pendingShot.at < SHOT_MAX_AGE_MS;
      const snapshot = preset.snapshot && fresh ? pendingShot.snapshot : null;
      pendingShot = null;
      setState('covered');
      show();
      placeCapture(snapshot);
      fillNow({ ...context('forward'), snapshot });
      return Promise.resolve(true);
    },

    /**
     * Capture the screen now, for a coverInstant() that is about to follow (call it when a
     * navigation starts that you didn't initiate, before the router renders the new page).
     * Does nothing unless idle and the preset is a snapshot preset.
     */
    prepareInstant({ preset: override } = {}) {
      if (state !== 'idle') return;
      const p = override ? resolvePreset(override) : defaultPreset;
      if (!p.snapshot) return;
      // One navigation can fire several events (navigate, then popstate). Keep the first
      // capture: by the later event the router may already show the new page.
      if (pendingShot && performance.now() - pendingShot.at < 300) return;
      pendingShot = { snapshot: capture(p), at: performance.now() };
    },

    destroy() {
      paintTicket++;
      stop();
      cleanPages(); // the leaving page and a page caught mid-reveal
      layer?.clear?.();
      pendingShot = null;

      el.replaceChildren();
      cells = [];
      grid = null;
      layer = null;
      built = null;
      setState('idle');
      hide();
    },
  };
}

export { PRESETS, DEFAULT_PRESET, PRESET_ALIASES, getPreset };
