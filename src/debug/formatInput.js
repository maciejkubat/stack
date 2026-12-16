import { BUTTON_ACTIONS } from '../input/actions.js';

const LETTERS = { jump: 'J', down: 'D', restart: 'R', pause: 'P' };

/**
 * One-line summary of input, e.g. "x:-1.00 J . . P".
 * Accepts a raw sample (booleans) or an ActionState ({ held }).
 */
export function formatInput(input) {
  const x = input.moveX;
  const sign = x > 0 ? '+' : x < 0 ? '-' : ' ';
  const buttons = BUTTON_ACTIONS.map((name) => {
    const v = input[name];
    const held = typeof v === 'object' ? v.held : v;
    return held ? LETTERS[name] : '.';
  });
  return `x:${sign}${Math.abs(x).toFixed(2)} ${buttons.join(' ')}`;
}
