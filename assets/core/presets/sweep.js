import { OVERSCALE, byDir, definePreset, gridStagger, viewportOrigin } from '../helpers.js';

export default definePreset({
  name: 'sweep',
  label: 'Diagonal Sweep',
  description: 'A diagonal wave of squares sweeps in from the corner; the page zooms back.',
  mood: 'directional, confident',
  aliases: ['demo3', 'diagonal'],
  demo: 3,
  credit: 'Codrops "Pixel Transition" demo 3 (MIT), after an animation by Niccolò Miranda',
  color: 'rgb(223, 107, 71)',
  theme: { background: '#000', text: '#fff', gradient: '#81e2c6 → #e7613c' }, // original demo look
  grid: { rows: 7, columns: 13 },
  details: [
    'Cover: `scale 0→1.03` + fade in, 0.3 s `power1.inOut`, grid stagger from `end` (back: `start`), each 0.035.',
    'Reveal: `scale→0` + fade out, 0.3 s `power3`, same origin.',
    'Page out: `scale 0.75` (back 1.2), 0.7 s `power2.in`, no fade.',
    'Page in: from `scale 1.2` (back 0.75) to 1, 0.9 s `expo`.',
  ],

  cover: ({ gsap, cells, dir, grid }) =>
    gsap.fromTo(
      cells,
      { scale: 0, opacity: 0, transformOrigin: '50% 50%' },
      {
        duration: 0.3,
        ease: 'power1.inOut',
        scale: OVERSCALE,
        opacity: 1,
        stagger: gridStagger(grid, byDir(dir, 'end', 'start'), 0.035),
      }
    ),

  reveal: ({ gsap, cells, dir, grid }) =>
    gsap.to(cells, {
      duration: 0.3,
      ease: 'power3',
      scale: 0,
      opacity: 0,
      stagger: gridStagger(grid, byDir(dir, 'end', 'start'), 0.035),
    }),

  pageOut: ({ gsap, page, dir }) =>
    gsap.to(page, { duration: 0.7, ease: 'power2.in', scale: byDir(dir, 0.75, 1.2), transformOrigin: viewportOrigin(page) }),

  pageIn: ({ gsap, page, dir }) =>
    gsap.fromTo(
      page,
      { scale: byDir(dir, 1.2, 0.75), opacity: 1, transformOrigin: viewportOrigin(page) },
      { duration: 0.9, ease: 'expo', scale: 1 }
    ),
});
