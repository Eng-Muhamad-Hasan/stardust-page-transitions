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
