import { FLASH_FILTER, NORMAL_FILTER, OVERSCALE, byDir, definePreset, gridStagger } from '../helpers.js';

export default definePreset({
  name: 'scanline',
  label: 'Scanline Flash',
  description: 'Thin horizontal bars stretch shut while the page over-exposes to white.',
  mood: 'bold, glitchy',
  aliases: ['demo5', 'flash'],
  demo: 5,
  credit: 'Codrops "Pixel Transition" demo 5 (MIT), after an animation by Niccolò Miranda',
  color: 'rgb(20, 21, 19)',
  theme: { background: '#394235', text: '#000', gradient: '#c4b478 → #815615' }, // original demo look
  grid: { rows: 20, columns: 4 },
  portraitGrid: { rows: 24, columns: 3 },
  details: [
    'Bars animate `scaleY`; `scaleX` stays at 1.03 so neighbouring bars overlap (the page behind is white mid-flash, so any seam would show as a bright line).',
    'Cover: `scaleY 0→1.03` + fade in, 0.3 s `power1.in`, origin bottom, from `start`, each 0.02. Back: origin top, from `end`.',
    'Reveal: `scaleY→0` + fade out, 0.3 s `power3`, origin top (back: bottom), same `from`.',
    'Page out: `filter: brightness(800%) saturate(600%)`, 0.7 s `power2.in`. Page in: back to normal, 0.8 s `power4`.',
    '`filter` on a large page is the heaviest effect of the set; prefer a smaller `target` on image-heavy pages.',
  ],

  cover: ({ gsap, cells, dir, grid }) =>
    gsap.fromTo(
      cells,
      { scaleY: 0, scaleX: OVERSCALE, opacity: 0, transformOrigin: byDir(dir, '50% 100%', '50% 0%') },
      {
        duration: 0.3,
        ease: 'power1.in',
        scaleY: OVERSCALE,
        opacity: 1,
        stagger: gridStagger(grid, byDir(dir, 'start', 'end'), 0.02),
      }
    ),

  reveal: ({ gsap, cells, dir, grid }) =>
    gsap
      .timeline()
      .set(cells, { transformOrigin: byDir(dir, '50% 0%', '50% 100%') })
      .to(cells, {
        duration: 0.3,
        ease: 'power3',
        scaleY: 0,
        opacity: 0,
        stagger: gridStagger(grid, byDir(dir, 'start', 'end'), 0.02),
      }),

  pageOut: ({ gsap, page }) =>
    gsap.fromTo(page, { filter: NORMAL_FILTER }, { duration: 0.7, ease: 'power2.in', filter: FLASH_FILTER }),

  pageIn: ({ gsap, page }) =>
    gsap.fromTo(page, { filter: FLASH_FILTER, opacity: 1 }, { duration: 0.8, ease: 'power4', filter: NORMAL_FILTER }),
});
