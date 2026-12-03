import { bezierEase, definePreset, vh } from '../helpers.js';

// The demo's CustomEase curve, without the plugin (see bezierEase in helpers.js).
const EASE = bezierEase('M0,0 C0.38,0.05 0.48,0.58 0.65,0.82 0.82,1 1,1 1,1');

// Inner shows the old and the new page together. The engine captures a live copy of the
// screen (`snapshot: true`) into `layer.slot` the moment the transition starts, so the cover
// is instant: the screen looks unchanged while the route swaps underneath. The reveal then
// plays the demo: the copy of the old page sinks back into the backdrop while the new page is
// uncovered from the bottom edge.
export default definePreset({
  name: 'inner',
  label: 'Inner',
  description: 'The page sinks back into the dark while the new page rises over it from the bottom.',
  mood: 'layered, cinematic',
  credit: 'Codrops tutorial "Building Asynchronous Page Transitions in Vanilla JavaScript" (MIT per its README)',
  color: '#000',
  theme: { background: '#fff (page), #000 (behind)', text: '#000', gradient: 'none' },
  layerLabel: 'page snapshot',
  snapshot: true,
  details: [
    'Cover is instant: the engine copies the visible page into the overlay (`snapshot: true`), so the route can change at once.',
    'Reveal: the old page sinks back (`y -30vh`, `scale 0.8`) and darkens (a black scrim to `opacity 0.6`) while the new page is uncovered from the bottom (`clip-path: inset()`), together, 0.7 s on the demo\'s custom ease. Browser back plays the same animation (one animation, as in the demo).',
    'The darkening is its own black scrim, so it looks the same whatever `color` is: the demo fades the page to `opacity 0.4` over a black body, which is the same picture as black at 0.6 over the page. The transition colour fills the margins around the shrinking page (`#000` in the demo).',
    'Browser back/forward in React captures the page just before the router renders (Navigation API / capture-phase popstate); if nothing could be captured, a page-coloured sheet sinks back instead.',
    'The copy is static: videos show their current frame, iframes an empty box, web components only their light-DOM content.',
  ],

  mount: ({ el }) => {
    const doc = el.ownerDocument;
    const root = doc.createElement('div'); // clips; its background is the dark behind the page
    root.className = 'pt-inner';
    const slot = doc.createElement('div'); // holds the snapshot; this is what sinks back
    slot.className = 'pt-inner-page';
    const scrim = doc.createElement('div'); // darkens the old page as it sinks
    scrim.className = 'pt-inner-scrim';
    root.appendChild(slot);
    root.appendChild(scrim);
    el.appendChild(root);
    return {
      root,
      slot,
      scrim,
      clear: () => {
        slot.replaceChildren();
        slot.style.background = '';
      },
    };
  },

  // Instant: the copy of the screen is already in place, shown whole.
  cover: ({ gsap, layer }) =>
    gsap
      .timeline()
      .set(layer.root, { clipPath: 'inset(0% 0% 0% 0%)' })
      .set(layer.slot, { y: 0, scale: 1, opacity: 1 })
      .set(layer.scrim, { opacity: 0 }),

  // One animation for both directions (as in the demo): browser back plays it the same way.
  reveal: ({ gsap, layer }) =>
    gsap
      .timeline({ defaults: { duration: 0.7, ease: EASE } })
      // the new page is uncovered from the bottom edge: what's left of the old page shrinks
      // toward the top…
      .to(layer.root, { clipPath: 'inset(0% 0% 100% 0%)' }, 0)
      // …while it sinks back…
      .to(layer.slot, { y: vh(-30), scale: 0.8 }, 0)
      // …and darkens (the demo's page at opacity 0.4 over a black body, as a scrim)
      .to(layer.scrim, { opacity: 0.6 }, 0),
});
