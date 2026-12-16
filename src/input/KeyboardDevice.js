// Keyboard input: one shared KeyboardState fed by DOM events, read by one
// KeyboardDevice per keyboard half.

/**
 * Tracks which keys are down. Call beginStep() once per physics step before
 * devices sample; a key that was pressed and released since the last step
 * still counts as down for that one step, so quick taps are never lost.
 */
export class KeyboardState {
  constructor() {
    this.held = new Set();
    this.latched = new Set();
    this.stepDown = new Set();
  }

  handleKeyDown(code) {
    this.held.add(code);
    this.latched.add(code);
  }

  handleKeyUp(code) {
    this.held.delete(code);
  }

  /** Release everything, e.g. when the window loses focus. */
  clear() {
    this.held.clear();
    this.latched.clear();
    this.stepDown.clear();
  }

  beginStep() {
    this.stepDown = new Set([...this.held, ...this.latched]);
    this.latched.clear();
  }

  isDown(code) {
    return this.stepDown.has(code);
  }

  /**
   * Listen to DOM keyboard events.
   * @param {EventTarget} target usually `window`
   * @param {Iterable<string>} capturedCodes keys whose browser default
   *   (scrolling, back navigation) is suppressed
   * @returns {() => void} detach function
   */
  attach(target, capturedCodes = []) {
    const captured = new Set(capturedCodes);
    const onDown = (e) => {
      if (captured.has(e.code)) e.preventDefault();
      this.handleKeyDown(e.code);
    };
    const onUp = (e) => {
      if (captured.has(e.code)) e.preventDefault();
      this.handleKeyUp(e.code);
    };
    const onBlur = () => this.clear();
    target.addEventListener('keydown', onDown);
    target.addEventListener('keyup', onUp);
    target.addEventListener('blur', onBlur);
    return () => {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    };
  }
}

/** One half of the keyboard acting as a separate device. */
export class KeyboardDevice {
  /**
   * @param {string} id e.g. 'keyboard:left'
   * @param {{ label: string, keys: Record<string, string[]> }} layout
   * @param {KeyboardState} keyboard
   */
  constructor(id, layout, keyboard) {
    this.id = id;
    this.label = layout.label;
    this.keys = layout.keys;
    this.buttonNames = layout.buttonNames;
    this.keyboard = keyboard;
    this.connected = true;
  }

  isHeld(action) {
    return this.keys[action].some((code) => this.keyboard.isDown(code));
  }

  sample() {
    return {
      moveX: (this.isHeld('right') ? 1 : 0) - (this.isHeld('left') ? 1 : 0),
      jump: this.isHeld('jump'),
      down: this.isHeld('down'),
      restart: this.isHeld('restart'),
      pause: this.isHeld('pause'),
    };
  }

  anyButtonPressed() {
    return Object.keys(this.keys).some((action) => this.isHeld(action));
  }

  /** All key codes used by this half. */
  codes() {
    return Object.values(this.keys).flat();
  }
}
