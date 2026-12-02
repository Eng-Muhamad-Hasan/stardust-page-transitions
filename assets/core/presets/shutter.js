import { OVERSCALE, byDir, definePreset, gridStagger, vw } from '../helpers.js';

export default definePreset({
  name: 'shutter',
  label: 'Shutter',
  description: 'Solid blocks slide shut left to right like shutters; the page glides aside.',
  mood: 'clean, corporate',
  aliases: ['demo6', 'wipe'],
  demo: 6,
  credit: 'Codrops "Pixel Transition" demo 6 (MIT), after an animation by Niccolò Miranda',
  color: 'rgb(84, 87, 84)',
  theme: { background: '#7f837f', text: '#000', gradient: '#000' }, // original demo look
  grid: { rows: 6, columns: 11 },
  details: [
    'Blocks animate `scaleX` only, no fade; `scaleY` stays at 1.03 so rows overlap.',
    'Cover: `scaleX 0→1.03`, 0.3 s `power4.in`, origin left, from `start`, each 0.04. Back: origin right, from `end`.',
    'Reveal: `scaleX→0`, 0.5 s `power4`, origin right (back: left), same `from`.',
    'Page out: `x +5vw` (back `-5vw`) + fade, 1.1 s `power3.inOut`. Page in: from `x -10vw` (back `+10vw`) + fade, 0.9 s `power4`.',
  ],

  cover: ({ gsap, cells, dir, grid }) =>
    gsap.fromTo(
      cells,
      { scaleX: 0, scaleY: OVERSCALE, opacity: 1, transformOrigin: byDir(dir, '0% 50%', '100% 50%') },
      {
        duration: 0.3,
        ease: 'power4.in',
        scaleX: OVERSCALE,
        stagger: gridStagger(grid, byDir(dir, 'start', 'end'), 0.04),
      }
    ),

  reveal: ({ gsap, cells, dir, grid }) =>
    gsap
      .timeline()
      .set(cells, { transformOrigin: byDir(dir, '100% 50%', '0% 50%') })
      .to(cells, {
        duration: 0.5,
        ease: 'power4',
        scaleX: 0,
        stagger: gridStagger(grid, byDir(dir, 'start', 'end'), 0.04),
      }),

  pageOut: ({ gsap, page, dir }) =>
    gsap.to(page, { duration: 1.1, ease: 'power3.inOut', x: vw(byDir(dir, 5, -5)), opacity: 0 }),

  pageIn: ({ gsap, page, dir }) =>
    gsap.fromTo(
      page,
      { x: vw(byDir(dir, -10, 10)), opacity: 0 },
      { duration: 0.9, ease: 'power4', x: 0, opacity: 1 }
    ),
});
