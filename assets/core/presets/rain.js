import { OVERSCALE, byDir, definePreset, rowStagger, vh } from '../helpers.js';

export default definePreset({
  name: 'rain',
  label: 'Pixel Rain',
  description: 'Squares fall into place row by row with a ragged edge; the page sinks away.',
  mood: 'calm, editorial',
  aliases: ['demo1', 'rows'],
  demo: 1,
  credit: 'Codrops "Pixel Transition" demo 1 (MIT), after an animation by Niccolò Miranda',
  color: '#000',
  theme: { background: '#272f2e', text: '#fff', gradient: '#4cfa68 → #1b35ea' }, // original demo look
  grid: { rows: 8, columns: 14 },
  details: [
    'Cover: `scale 0→1.03` + fade in, 0.4 s `power3.inOut`, origin top (back: bottom); stagger per cell `0.03 × (row + random 0–5)`, back walks from the last cell.',
    'Reveal: `scale→0` + fade out, 0.4 s `power2`, origin bottom (back: top), same stagger.',
    'Page out: `y +15vh` (back `-15vh`) + fade, 0.8 s `power3.inOut`.',
    'Page in: from `y -25vh` (back `+15vh`) + fade, 0.8 s `power3`.',
  ],

  cover: ({ gsap, cells, dir, grid }) =>
    gsap.fromTo(
      cells,
      { scale: 0, opacity: 0, transformOrigin: byDir(dir, '50% 0%', '50% 100%') },
      {
        duration: 0.4,
        ease: 'power3.inOut',
        scale: OVERSCALE,
        opacity: 1,
        stagger: rowStagger(grid, { reverse: dir === 'back' }),
      }
    ),

  reveal: ({ gsap, cells, dir, grid }) =>
    gsap
      .timeline()
      .set(cells, { transformOrigin: byDir(dir, '50% 100%', '50% 0%') })
      .to(cells, {
        duration: 0.4,
        ease: 'power2',
        scale: 0,
        opacity: 0,
        stagger: rowStagger(grid, { reverse: dir === 'back' }),
      }),

  pageOut: ({ gsap, page, dir }) =>
    gsap.to(page, { duration: 0.8, ease: 'power3.inOut', y: vh(byDir(dir, 15, -15)), opacity: 0 }),

  pageIn: ({ gsap, page, dir }) =>
    gsap.fromTo(
      page,
      { y: vh(byDir(dir, -25, 15)), opacity: 0 },
      { duration: 0.8, ease: 'power3', y: 0, opacity: 1 }
    ),
});
