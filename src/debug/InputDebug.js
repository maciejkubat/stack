import { BUTTON_ACTIONS } from '../input/actions.js';
import { formatInput } from './formatInput.js';

// Debug view of the input layer: each player's device and actions, plus a
// press counter per button so one-step "pressed" edges are visible.
export class InputDebug {
  /** @param {import('../input/InputManager.js').InputManager} input */
  constructor(input) {
    this.input = input;
    this.presses = input.players.map(() => Object.fromEntries(BUTTON_ACTIONS.map((n) => [n, 0])));
  }

  /** Call once per physics step, after input.poll(). */
  record() {
    this.input.players.forEach((state, i) => {
      for (const name of BUTTON_ACTIONS) {
        if (state[name].pressed) this.presses[i][name] += 1;
      }
    });
  }

  lines() {
    const { input } = this;
    const lines = input.players.map((state, i) => {
      const device = input.slots.deviceFor(i);
      const label = device ? device.label : '(empty)';
      const c = this.presses[i];
      return (
        `P${i + 1} ${label.padEnd(16)} ${formatInput(state)}` +
        `  presses J${c.jump} D${c.down} R${c.restart} P${c.pause}`
      );
    });
    const free = input
      .connectedDevices()
      .filter((d) => !input.slots.isAssigned(d.id))
      .map((d) => d.label);
    lines.push(`unassigned: ${free.length ? free.join(', ') : 'none'}`);
    return lines;
  }
}
