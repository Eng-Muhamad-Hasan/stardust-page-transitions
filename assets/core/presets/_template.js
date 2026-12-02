// Template for `node scripts/new-preset.mjs <name>`. Files starting with "_" are not
// registered. Placeholders: __NAME__, __LABEL__.
//
// Contract (enforced by `node scripts/sync.mjs`):
//   cover   ends with every cell at scale ≥ 1.03 on both axes and opacity 1
//   reveal  ends with every cell invisible (scale 0 on an axis, or opacity 0)
//   pageIn  ends at the page's natural state (no transform, opacity 1, normal filter)
// Use `dir` ('forward' | 'back') to mirror the effect for browser back/forward.
import { OVERSCALE, byDir, definePreset, gridStagger, vh } from '../helpers.js';

export default definePreset({
  name: '__NAME__',
  label: '__LABEL__',
  description: 'Squares pop in at random until the screen is covered, then pop out the same way.',
  mood: 'describe the feel',
  aliases: [],
  color: '#000',
  grid: { rows: 8, columns: 14 },
  details: ['Cover: `scale 0→1.03`, random order. Reveal: `scale→0`, random order.'],

  cover: ({ gsap, cells, grid }) =>
    gsap.fromTo(
      cells,
      { scale: 0, opacity: 1, transformOrigin: '50% 50%' },
      { duration: 0.3, ease: 'power2.out', scale: OVERSCALE, stagger: gridStagger(grid, 'random', 0.006) }
    ),

  reveal: ({ gsap, cells, grid }) =>
    gsap.to(cells, { duration: 0.3, ease: 'power2.in', scale: 0, stagger: gridStagger(grid, 'random', 0.006) }),

  pageOut: ({ gsap, page, dir }) =>
    gsap.to(page, { duration: 0.6, ease: 'power2.in', y: vh(byDir(dir, -6, 6)), opacity: 0 }),

  pageIn: ({ gsap, page, dir }) =>
    gsap.fromTo(page, { y: vh(byDir(dir, 6, -6)), opacity: 0 }, { duration: 0.7, ease: 'power3', y: 0, opacity: 1 }),
});
