import { OVERSCALE, byDir, definePreset, gridStagger, viewportOrigin } from '../helpers.js';

export default definePreset({
  name: 'iris',
  label: 'Iris',
  description: 'Closes in from the edges like a camera iris, then opens from the centre.',
  mood: 'cinematic',
  aliases: ['demo4'],
  demo: 4,
  credit: 'Codrops "Pixel Transition" demo 4 (MIT), after an animation by Niccolò Miranda',
  color: '#000',
  theme: { background: '#4b7872', text: '#000', gradient: '#97d6c5 → #308c2c' }, // original demo look
  grid: { rows: 9, columns: 17 },
  details: [
    'Cover from `edges`, reveal from `center` (same in both directions), each 0.025.',
    'Cover: `scale 0→1.03` + fade in, 0.25 s `power1.in`. Reveal: `scale→0` + fade out, 0.25 s `power1`.',
    'Page out: `scale 0.75` + fade, 0.7 s `power2.in`.',
    'Page in: from `scale 0.5` (back 0.75) + fade, 0.8 s `power4`.',
  ],

  cover: ({ gsap, cells, grid }) =>
    gsap.fromTo(
      cells,
      { scale: 0, opacity: 0, transformOrigin: '50% 50%' },
      { duration: 0.25, ease: 'power1.in', scale: OVERSCALE, opacity: 1, stagger: gridStagger(grid, 'edges', 0.025) }
    ),

  reveal: ({ gsap, cells, grid }) =>
    gsap.to(cells, { duration: 0.25, ease: 'power1', scale: 0, opacity: 0, stagger: gridStagger(grid, 'center', 0.025) }),

  pageOut: ({ gsap, page }) =>
    gsap.to(page, { duration: 0.7, ease: 'power2.in', scale: 0.75, opacity: 0, transformOrigin: viewportOrigin(page) }),

  pageIn: ({ gsap, page, dir }) =>
    gsap.fromTo(
      page,
      { scale: byDir(dir, 0.5, 0.75), opacity: 0, transformOrigin: viewportOrigin(page) },
      { duration: 0.8, ease: 'power4', scale: 1, opacity: 1 }
    ),
});
