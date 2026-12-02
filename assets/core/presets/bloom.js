import { OVERSCALE, byDir, definePreset, gridStagger, viewportOrigin } from '../helpers.js';

export default definePreset({
  name: 'bloom',
  label: 'Bloom',
  description: 'Squares bloom out from the centre; the page stretches wide and fades.',
  mood: 'energetic, playful',
  aliases: ['demo2', 'burst'],
  demo: 2,
  credit: 'Codrops "Pixel Transition" demo 2 (MIT), after an animation by Niccolò Miranda',
  color: 'rgb(37, 116, 66)',
  theme: { background: '#f9f9f9', text: '#000', gradient: '#81e2c6 → #e7613c' }, // original demo look
  grid: { rows: 9, columns: 17 },
  details: [
    'Cover: `scale 0→1.03` + fade in, 0.25 s `power1.in`, grid stagger from `center` (back: `edges`), each 0.025.',
    'Reveal: `scale→0` + fade out, 0.25 s `power1`, same origin.',
    'Page out: `scaleX 1.8` + fade, 1 s `power3.inOut` (back: `scaleX 0.75`, 0.7 s `power2.in`).',
    'Page in: from `scaleX 0.5` (back 1.8) + fade, 0.8 s `power3` (back `expo`).',
  ],

  cover: ({ gsap, cells, dir, grid }) =>
    gsap.fromTo(
      cells,
      { scale: 0, opacity: 0, transformOrigin: '50% 50%' },
      {
        duration: 0.25,
        ease: 'power1.in',
        scale: OVERSCALE,
        opacity: 1,
        stagger: gridStagger(grid, byDir(dir, 'center', 'edges'), 0.025),
      }
    ),

  reveal: ({ gsap, cells, dir, grid }) =>
    gsap.to(cells, {
      duration: 0.25,
      ease: 'power1',
      scale: 0,
      opacity: 0,
      stagger: gridStagger(grid, byDir(dir, 'center', 'edges'), 0.025),
    }),

  pageOut: ({ gsap, page, dir }) =>
    gsap.to(page, {
      duration: byDir(dir, 1, 0.7),
      ease: byDir(dir, 'power3.inOut', 'power2.in'),
      scaleX: byDir(dir, 1.8, 0.75),
      opacity: 0,
      transformOrigin: viewportOrigin(page),
    }),

  pageIn: ({ gsap, page, dir }) =>
    gsap.fromTo(
      page,
      { scaleX: byDir(dir, 0.5, 1.8), opacity: 0, transformOrigin: viewportOrigin(page) },
      { duration: 0.8, ease: byDir(dir, 'power3', 'expo'), scaleX: 1, opacity: 1 }
    ),
});
