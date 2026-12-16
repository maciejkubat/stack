// The US-5.1 palette criteria (see docs/palette.md), shared by the tests and
// the report script so they can't drift apart.
import { contrastRatio, worstCaseDistance } from './color.js';

// WCAG 2: 4.5:1 for text, 3:1 for graphics needed to understand the game.
export const TEXT_CONTRAST = 4.5;
export const SHAPE_CONTRAST = 3;
// OKLab distance, worst case over normal vision and protanopia,
// deuteranopia and tritanopia. ~0.02 is just noticeable.
export const PLAYER_DISTANCE = 0.15;
export const EXIT_DISTANCE = 0.1;

/**
 * Measures a palette against every criterion.
 * @returns {{ name: string, kind: 'contrast' | 'distance', value: number, min: number, pass: boolean }[]}
 */
export function measurePalette({ background, terrain, players, exit, text }) {
  const [p1, p2] = players;
  const contrast = (name, a, b, min) => ({ name, kind: 'contrast', value: contrastRatio(a, b), min });
  const distance = (name, a, b, min) => ({ name, kind: 'distance', value: worstCaseDistance(a, b), min });
  return [
    contrast('UI text / background', text, background, TEXT_CONTRAST),
    contrast('Terrain / background', terrain, background, SHAPE_CONTRAST),
    contrast('Player 1 / background', p1, background, SHAPE_CONTRAST),
    contrast('Player 2 / background', p2, background, SHAPE_CONTRAST),
    contrast('Player 1 / terrain', p1, terrain, SHAPE_CONTRAST),
    contrast('Player 2 / terrain', p2, terrain, SHAPE_CONTRAST),
    contrast('Exit / background', exit, background, SHAPE_CONTRAST),
    contrast('Exit / terrain', exit, terrain, SHAPE_CONTRAST),
    distance('Player 1 / player 2', p1, p2, PLAYER_DISTANCE),
    distance('Exit / player 1', exit, p1, EXIT_DISTANCE),
    distance('Exit / player 2', exit, p2, EXIT_DISTANCE),
  ].map((m) => ({ ...m, pass: m.value >= m.min }));
}
