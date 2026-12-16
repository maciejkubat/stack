import { GAMEPAD } from './bindings.js';
import { neutralSample } from './actions.js';

// One physical gamepad, identified by its browser index. Polls the Gamepad
// API on every sample, so readings are fresh each physics step.
//
// `getGamepads` is injected (normally `() => navigator.getGamepads()`) so the
// device can be tested in Node with fake pads.

export class GamepadDevice {
  /**
   * @param {number} index browser gamepad index
   * @param {() => ArrayLike<Gamepad | null>} getGamepads
   * @param {typeof GAMEPAD} [bindings]
   */
  constructor(index, getGamepads, bindings = GAMEPAD) {
    this.index = index;
    this.getGamepads = getGamepads;
    this.bindings = bindings;
    this.id = `gamepad:${index}`;
    this.label = `Gamepad ${index + 1}`;
    this.buttonNames = bindings.buttonNames;
  }

  pad() {
    const pad = this.getGamepads()[this.index];
    return pad && pad.connected ? pad : null;
  }

  get connected() {
    return this.pad() !== null;
  }

  /** @returns raw action sample (see actions.js); neutral if disconnected */
  sample() {
    const pad = this.pad();
    if (!pad) return neutralSample();
    const b = this.bindings;
    const held = (name) => b.buttons[name].some((i) => this.isPressed(pad, i));

    let moveX = applyDeadzone(pad.axes[b.stickX] ?? 0, b.stickDeadzone);
    // The d-pad overrides the stick.
    const dLeft = held('left');
    const dRight = held('right');
    if (dLeft || dRight) moveX = (dRight ? 1 : 0) - (dLeft ? 1 : 0);

    return {
      moveX,
      jump: held('jump'),
      down: held('down') || (pad.axes[b.stickY] ?? 0) > b.stickDownThreshold,
      restart: held('restart'),
      pause: held('pause'),
    };
  }

  /** True if any button is pressed; used to join a player slot. */
  anyButtonPressed() {
    const pad = this.pad();
    if (!pad) return false;
    return pad.buttons.some((_, i) => this.isPressed(pad, i));
  }

  isPressed(pad, i) {
    const button = pad.buttons[i];
    return Boolean(button && (button.pressed || button.value > this.bindings.buttonThreshold));
  }
}

/** Zero inside the dead zone, rescaled to 0..1 outside it, sign preserved. */
export function applyDeadzone(value, deadzone) {
  const mag = Math.abs(value);
  if (mag <= deadzone) return 0;
  return (Math.sign(value) * (Math.min(mag, 1) - deadzone)) / (1 - deadzone);
}

/** Indices of all currently connected gamepads. */
export function connectedGamepadIndices(getGamepads) {
  const out = [];
  const pads = getGamepads();
  for (let i = 0; i < pads.length; i++) {
    if (pads[i] && pads[i].connected) out.push(i);
  }
  return out;
}
