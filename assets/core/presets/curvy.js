import { byDir, definePreset, mountPath, vh } from '../helpers.js';

// One SVG path in a 0–100 viewBox stretched over the screen. All eight shapes share the
// same structure (M x y V y Q cx cy x y V y z), so GSAP can morph any one into any other.
// Edit shapes visually at https://yqnn.github.io/svg-path-editor/
const SHAPES = {
  // anchored at the bottom: rises from below, or sinks out through the bottom
  rising: {
    empty: 'M 0 100 V 100 Q 50 100 100 100 V 100 z', // flat line along the bottom edge
    crest: 'M 0 100 V 50 Q 50 0 100 50 V 100 z', //    top edge bulges up
    trough: 'M 0 100 V 50 Q 50 100 100 50 V 100 z', // top edge sags down
    full: 'M 0 100 V 0 Q 50 0 100 0 V 100 z',
  },
  // anchored at the top: drops in from above, or rolls off through the top
  falling: {
    full: 'M 0 0 V 100 Q 50 100 100 100 V 0 z',
    crest: 'M 0 0 V 50 Q 50 0 100 50 V 0 z', //       bottom edge bulges up
    trough: 'M 0 0 V 50 Q 50 100 100 50 V 0 z', //    bottom edge sags down
    empty: 'M 0 0 V 0 Q 50 0 100 0 V 0 z', //         flat line along the top edge
  },
};

// Forward: the wave rises from the bottom and rolls off the top, its edges bulging up.
// Back: it drops from the top and sinks out through the bottom, edges sagging down.
const coverFrom = (dir) => byDir(dir, SHAPES.rising, SHAPES.falling);
const revealFrom = (dir) => byDir(dir, SHAPES.falling, SHAPES.rising);
const curve = (dir, shapes) => byDir(dir, shapes.crest, shapes.trough);

export default definePreset({
  name: 'curvy',
  label: 'Curvy',
  description: 'A curved wave rises from the bottom, covers the screen and rolls off the top.',
  mood: 'fluid, elegant',
  aliases: ['curve', 'tide'],
  credit: 'Codrops Sketch 021 "SVG Path Page Transition (Vertical)" (MIT)',
  color: '#000',
  theme: { background: '#f3efe6', text: '#000', gradient: 'none (second view #cbb37e)' },
  layerLabel: 'SVG path',
  details: [
    'One SVG path, morphed through its `d` attribute (GSAP attribute plugin); every shape has the same commands and number count, so each morph interpolates smoothly.',
    'Cover: from a flat line at the bottom to a crest (0.8 s `power4.in`), then flat across the top (0.2 s `power1`). Back: mirrored, from the top with a trough.',
    'Reveal: the wave lifts off the top, its trailing edge curving (0.2 s `sine.in`), then clears (1 s `power4`). Back: mirrored, out through the bottom.',
    'Page out: `y -6vh` (back `+6vh`) + fade, 1 s `power3.in`. Page in: from `y +8vh` (back `-8vh`) + fade, 1.2 s `power4` (added; the sketch only switches views).',
    'Morphing `d` repaints the shape every frame (not compositor-only like transforms); it is one element, so the cost is small.',
  ],

  mount: ({ el }) => mountPath(el, SHAPES.rising.empty),

  cover: ({ gsap, layer, dir }) => {
    const shapes = coverFrom(dir);
    return gsap
      .timeline()
      .set(layer.path, { attr: { d: shapes.empty } })
      .to(layer.path, { duration: 0.8, ease: 'power4.in', attr: { d: curve(dir, shapes) } })
      .to(layer.path, { duration: 0.2, ease: 'power1', attr: { d: shapes.full } });
  },

  reveal: ({ gsap, layer, dir }) => {
    const shapes = revealFrom(dir);
    return gsap
      .timeline()
      .set(layer.path, { attr: { d: shapes.full } })
      .to(layer.path, { duration: 0.2, ease: 'sine.in', attr: { d: curve(dir, shapes) } })
      .to(layer.path, { duration: 1, ease: 'power4', attr: { d: shapes.empty } });
  },

  pageOut: ({ gsap, page, dir }) =>
    gsap.to(page, { duration: 1, ease: 'power3.in', y: vh(byDir(dir, -6, 6)), opacity: 0 }),

  pageIn: ({ gsap, page, dir }) =>
    gsap.fromTo(
      page,
      { y: vh(byDir(dir, 8, -8)), opacity: 0 },
      { duration: 1.2, ease: 'power4', y: 0, opacity: 1 }
    ),
});
