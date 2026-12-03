/**
 * Run a preset's builders against a recording stand-in for GSAP (no browser needed) and
 * compute the state the cells / page end in. Used by sync.mjs to enforce the preset
 * contract. It models what matters for the contract (final property values, in order),
 * not timing.
 */

const NON_VISUAL = new Set([
  'duration', 'ease', 'stagger', 'delay', 'repeat', 'yoyo', 'immediateRender', 'overwrite',
  'onComplete', 'onStart', 'onUpdate', 'clearProps', 'transformOrigin', 'willChange', 'id',
]);

/** A minimal GSAP look-alike that records tweens instead of running them. */
export function createStubGsap() {
  const tween = (type, targets, a, b) => {
    const from = type === 'fromTo' ? a : {};
    const to = type === 'fromTo' ? b : a;
    const dur = type === 'set' ? 0 : (to.duration ?? 0.5);
    const anim = {
      kind: 'tween', type, targets, from, to,
      duration: () => dur,
      totalDuration: () => dur + staggerSpan(to.stagger, targets),
    };
    return anim;
  };
  const timeline = () => {
    const steps = [];
    const tl = {
      kind: 'timeline', steps,
      set(t, v) { steps.push(tween('set', t, v)); return tl; },
      to(t, v) { steps.push(tween('to', t, v)); return tl; },
      from(t, v) { steps.push(tween('from', t, v)); return tl; },
      fromTo(t, f, v) { steps.push(tween('fromTo', t, f, v)); return tl; },
      add(child) { if (child && typeof child === 'object') steps.push(child); return tl; },
      call() { return tl; },
      eventCallback() { return tl; },
      totalDuration: () => steps.reduce((sum, s) => sum + (s.totalDuration?.() ?? 0), 0),
      duration: () => tl.totalDuration(),
    };
    return tl;
  };
  return {
    to: (t, v) => tween('to', t, v),
    from: (t, v) => tween('from', t, v),
    fromTo: (t, f, v) => tween('fromTo', t, f, v),
    set: (t, v) => tween('set', t, v),
    timeline,
    utils: { random: (a, b) => (a + b) / 2, toArray: (x) => (Array.isArray(x) ? x : [x]) },
  };
}

// Rough length of a stagger, for the timing warning (GSAP grid staggers use distance).
function staggerSpan(stagger, targets) {
  const n = Array.isArray(targets) ? targets.length : 1;
  if (!stagger || n < 2) return 0;
  if (typeof stagger === 'number') return stagger * (n - 1);
  if (typeof stagger === 'function') {
    let max = 0;
    for (let i = 0; i < n; i++) max = Math.max(max, stagger(i, targets[i], targets));
    return max;
  }
  const each = stagger.each ?? (stagger.amount ? stagger.amount / (n - 1) : 0);
  if (!stagger.grid) return each * (n - 1);
  const [rows, cols] = stagger.grid;
  const corner = Math.hypot(rows - 1, cols - 1);
  const half = Math.hypot((rows - 1) / 2, (cols - 1) / 2);
  const span = { start: corner, end: corner, center: half, edges: half }[stagger.from] ?? corner;
  return each * span;
}

/** Apply an animation's property changes, in order, to a state object. */
export function applyAnimation(state, anim) {
  if (!anim || typeof anim !== 'object') return state;
  if (anim.kind === 'timeline') {
    for (const step of anim.steps) applyAnimation(state, step);
    return state;
  }
  const assign = (vars) => {
    for (const [k, v] of Object.entries(vars ?? {})) {
      if (NON_VISUAL.has(k)) continue;
      if (k === 'scale') { state.scaleX = v; state.scaleY = v; }
      else if (k === 'attr') state.attr = { ...state.attr, ...v };
      else state[k] = v;
    }
  };
  if (anim.type === 'from') { assign(anim.to); return state; } // ends at the current state
  if (anim.type === 'fromTo') assign(anim.from);
  assign(anim.to);
  return state;
}

export const num = (v, fallback) => (v === undefined ? fallback : Number(v));

/** Visual summary of a state. */
export const look = (s) => ({
  scaleX: num(s.scaleX, 1),
  scaleY: num(s.scaleY, 1),
  opacity: num(s.opacity ?? s.autoAlpha, 1),
});

/* ------------------------------------------------------------------ */
/* Shape presets: SVG path geometry                                    */
/* ------------------------------------------------------------------ */

/** Every `attr.d` value an animation uses, in order (from and to vars, nested timelines). */
export function collectPaths(anim, out = []) {
  if (!anim || typeof anim !== 'object') return out;
  if (anim.kind === 'timeline') {
    for (const step of anim.steps) collectPaths(step, out);
    return out;
  }
  for (const vars of [anim.from, anim.to]) if (vars?.attr?.d) out.push(vars.attr.d);
  return out;
}

/**
 * The path's structure with the numbers removed ("M # # V # Q # # # # V # z"). GSAP's
 * attribute plugin interpolates a `d` string number by number, so every shape a preset
 * morphs between must have the same structure, or the shape jumps instead of morphing.
 */
export const pathSignature = (d) =>
  d.replace(/-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/gi, '#').replace(/\s*([A-Za-z])\s*/g, ' $1 ').replace(/\s+/g, ' ').trim();

/** Flatten an absolute SVG path (M L H V Q C Z) into a polygon. Throws on other commands. */
export function pathToPolygon(d) {
  const tokens = d.match(/[A-Za-z]|-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/gi) ?? [];
  const pts = [];
  let i = 0;
  let cmd = null;
  let x = 0;
  let y = 0;
  let start = [0, 0];
  const n = () => Number(tokens[i++]);
  const curve = (fn) => {
    for (let s = 1; s <= 16; s++) pts.push(fn(s / 16));
  };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    switch (cmd) {
      case 'M': x = n(); y = n(); start = [x, y]; pts.push([x, y]); cmd = 'L'; break;
      case 'L': x = n(); y = n(); pts.push([x, y]); break;
      case 'H': x = n(); pts.push([x, y]); break;
      case 'V': y = n(); pts.push([x, y]); break;
      case 'Q': {
        const [x0, y0, cx, cy, x1, y1] = [x, y, n(), n(), n(), n()];
        curve((t) => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1]);
        [x, y] = [x1, y1];
        break;
      }
      case 'C': {
        const [x0, y0, c1x, c1y, c2x, c2y, x1, y1] = [x, y, n(), n(), n(), n(), n(), n()];
        const b = (a, p, q, r, t) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * p + 3 * (1 - t) * t * t * q + t ** 3 * r;
        curve((t) => [b(x0, c1x, c2x, x1, t), b(y0, c1y, c2y, y1, t)]);
        [x, y] = [x1, y1];
        break;
      }
      case 'Z':
      case 'z': [x, y] = start; pts.push([x, y]); break;
      default:
        throw new Error(`path command "${cmd}" not supported by the checks; use absolute M L H V Q C Z`);
    }
  }
  return pts;
}

/**
 * Share of a 40×40 grid of sample points inside the viewBox (0–100) that the path covers
 * (even-odd rule). 1 = the whole screen is covered, 0 = nothing is.
 */
export function pathCoverage(d, size = 100) {
  const poly = pathToPolygon(d);
  let inside = 0;
  const N = 40;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const px = ((c + 0.5) / N) * size;
      const py = ((r + 0.5) / N) * size;
      let hit = false;
      for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
        const [xa, ya] = poly[a];
        const [xb, yb] = poly[b];
        if (ya > py !== yb > py && px < ((xb - xa) * (py - ya)) / (yb - ya) + xa) hit = !hit;
      }
      if (hit) inside++;
    }
  }
  return inside / (N * N);
}

/**
 * Share of the screen a `clip-path: inset(top right bottom left)` leaves visible (percentages,
 * 1–4 values like CSS). Returns null for anything else (circle(), polygon(), px values…).
 */
export function clipCoverage(clip) {
  const m = /^\s*inset\(([^)]*)\)\s*$/.exec(String(clip ?? ''));
  if (!m) return null;
  const parts = m[1].trim().split(/\s+/);
  if (!parts.every((p) => /^-?\d*\.?\d+%$/.test(p) || p === '0')) return null;
  const v = parts.map((p) => parseFloat(p));
  const [t, r = t, b = t, l = r] = v;
  return Math.max(0, 1 - (t + b) / 100) * Math.max(0, 1 - (l + r) / 100);
}

/** Minimal stand-ins for the DOM a `mount` needs (createElementNS, setAttribute, appendChild). */
export function createFakeOverlay() {
  const node = (tag) => ({
    tag,
    attrs: {},
    children: [],
    style: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    appendChild(c) { this.children.push(c); return c; },
    replaceChildren(...c) { this.children = c; },
  });
  const el = node('div');
  el.ownerDocument = { createElementNS: (_ns, tag) => node(tag), createElement: (tag) => node(tag) };
  el.replaceChildren = function () { this.children = []; };
  return el;
}

/** Every `d` attribute set on the fake DOM by `mount`. */
export function mountedPaths(el, out = []) {
  if (el.attrs?.d) out.push(el.attrs.d);
  for (const c of el.children ?? []) mountedPaths(c, out);
  return out;
}
