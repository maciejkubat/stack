// Default device bindings. One place to change them; remapping is T-5.5.2.

// Two independent halves of one keyboard. Keys are physical positions
// (KeyboardEvent.code), so the halves stay put on AZERTY and other layouts.
// The halves must not share any key. `buttonNames` are what the UI shows.
export const KEYBOARD_LAYOUTS = {
  left: {
    label: 'Keyboard WASD',
    keys: {
      left: ['KeyA'],
      right: ['KeyD'],
      jump: ['KeyW'],
      down: ['KeyS'],
      restart: ['KeyR'],
      pause: ['Escape'],
    },
    buttonNames: { left: 'A', right: 'D', jump: 'W', down: 'S', restart: 'R', pause: 'Esc' },
  },
  right: {
    label: 'Keyboard arrows',
    keys: {
      left: ['ArrowLeft'],
      right: ['ArrowRight'],
      jump: ['ArrowUp'],
      down: ['ArrowDown'],
      restart: ['Backspace'],
      pause: ['Enter', 'NumpadEnter'],
    },
    buttonNames: { left: '←', right: '→', jump: '↑', down: '↓', restart: 'Backspace', pause: 'Enter' },
  },
};

// Indices in the W3C "standard" gamepad layout (Xbox names, PlayStation in
// brackets): 0 = A [Cross], 8 = Back/View [Select/Share], 9 = Start/Menu
// [Options], 12-15 = d-pad up, down, left, right.
export const GAMEPAD = {
  buttons: {
    jump: [0],
    down: [13],
    left: [14],
    right: [15],
    restart: [8],
    pause: [9],
  },
  // What the UI shows for each action.
  buttonNames: { left: 'Left', right: 'Right', jump: 'A', down: 'Down', restart: 'Back', pause: 'Start' },
  // Left stick. Values inside the dead zone are ignored; the rest is rescaled
  // so movement ramps from 0 at the dead zone edge to 1 at full tilt.
  stickX: 0,
  stickY: 1,
  stickDeadzone: 0.25,
  // Stick pushed down this far counts as the "down" action.
  stickDownThreshold: 0.5,
  // Analog buttons (e.g. triggers) count as pressed above this value.
  buttonThreshold: 0.5,
};
