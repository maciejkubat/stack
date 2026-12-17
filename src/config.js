// Central place for tunable constants. Physics code reads from here so
// behavior can be tuned without touching logic.

export const VIEW = {
  width: 960,
  height: 540,
};

// High-DPI rendering: the canvas backing store is larger than the logical
// 960 × 540 game coordinates, and every camera zooms by this factor so game
// code keeps using logical px. Text is rendered at this resolution too,
// which keeps it crisp on Retina/HiDPI screens (Chrome, macOS) and when the
// canvas is scaled to fit the window. In Node (tests) it is 1.
function renderScale() {
  if (typeof window === 'undefined') return 1;
  const dpr = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  const fitOf = (w, h) => (w > 0 && h > 0 ? Math.min(w / VIEW.width, h / VIEW.height) : 0);
  const winFit = fitOf(window.innerWidth, window.innerHeight);
  const screenFit = typeof screen !== 'undefined' ? fitOf(screen.width, screen.height) : 0;
  const fit = Math.max(1, winFit, screenFit);
  // Cap at 4× so a very large display can't allocate an enormous framebuffer.
  return Math.min(4, Math.max(1, Math.ceil(dpr * fit)));
}
export const RENDER_SCALE = renderScale();

// Screen bars above and below the level (US-5.3): the hints and palette
// button on top, the players' devices below. The level is drawn between them.
export const HUD = {
  top: 28, // px
  bottom: 28, // px
};

// The part of the screen the level is drawn in, between the bars.
export const WORLD_VIEW = Object.freeze({ w: VIEW.width, h: VIEW.height - HUD.top - HUD.bottom });

// The shared camera (US-5.3): frames both squares, zooming out as they move
// apart, and never shows anything outside the level.
export const CAMERA = {
  // Level kept in view around the squares, so you can see where you're going.
  padding: { x: 160, y: 96 }, // px
  // Never closer than 1:1 (squares at their full 32 px)...
  maxZoom: 1,
  // ...and never further out than this, where squares are 16 px (crisp, as
  // the game renders at the screen's full resolution). It also limits the
  // level size: every level must fit on screen at this zoom, at most 60 × 30
  // tiles (checked by validateLevel).
  minZoom: 0.5,
  // Smoothing: how quickly the camera catches up (time constants: about 63%
  // of the way there after this long, 95% after three times it).
  panTime: 0.12, // s
  zoomTime: 0.3, // s
};

export const PHYSICS = {
  stepHz: 60,
  // Catch-up cap per rendered frame; beyond this, time is dropped.
  maxStepsPerFrame: 5,
  tileSize: 32,
  // Gravity and fall speed come from JUMP below.
};

// Horizontal movement (US-1.1), described by how it should feel; the
// accelerations are derived from these (movementParams in gameplay/movement.js).
// test/movementFeel.test.js checks the feel targets in docs/movement.md.
// Tune live in the browser console: `stack.MOVEMENT.maxSpeed = 300`.
export const MOVEMENT = {
  maxSpeed: 256, // px/s: 8 tiles a second
  timeToMaxSpeed: 0.1, // s: standing to full speed on the ground
  stopTime: 0.08, // s: full speed to standing on the ground, after letting go
  turnTime: 0.06, // s: cancelling full speed by pushing the other way
  airControl: 0.6, // air acceleration as a fraction of ground acceleration
  airStopTime: 0.35, // s: full speed to standing in the air (keeps momentum)
  carrySpeedScale: 0.75, // top speed while carrying your partner (US-2.2): 192 px/s
  dismountSpeed: 256, // px/s sideways, relative to the partner, when dropping off them (US-2.3)
};

// Jumping and gravity (US-1.2), described by how the jump should feel; gravity
// and the jump speed are derived from these (jumpParams in gameplay/jump.js).
// test/jumpFeel.test.js checks the targets in docs/movement.md.
// Tune live in the browser console: `stack.JUMP.height = 96`.
export const JUMP = {
  height: 80, // px: clears a 2-tile wall (64 px) but not a 3-tile one (96 px)
  minHeight: 40, // px: a tap (released straight away); clears a 1-tile step
  timeToApex: 0.32, // s: from the ground to the top of a full jump
  fallGravityScale: 1.6, // gravity multiplier while falling (snappier landings)
  maxFallSpeed: 900, // px/s
  coyoteTime: 0.1, // s: can still jump this long after walking off a ledge
  bufferTime: 0.1, // s: a jump pressed this long before landing still happens
  // Jump height multiplier when jumping off your partner (US-2.1). From on top
  // (32 px up) a 1.5x full jump reaches 152 px: clears a 4-tile wall (128 px)
  // but not a 5-tile one (160 px).
  partnerBoost: 1.5,
  // Jump height multiplier while carrying your partner (US-2.2): 48 px, enough
  // to hop a 1-tile step with your partner aboard but not a 2-tile wall. A
  // fixed hop (no variable height), or a tap would fling the partner upward.
  carryJumpScale: 0.6,
};

// Stack wobble (US-2.4), described by how it should feel; the spring is
// derived from these (wobbleParams in gameplay/wobble.js). Lean is measured
// against the threshold: 1 falls off. test/wobble.test.js checks the targets
// in docs/movement.md. Tune live in the browser console: `stack.WOBBLE.sensitivity = 0.03`.
export const WOBBLE = {
  period: 0.6, // s: one swing back and forth
  damping: 0.25, // 0 swings forever, 1 doesn't swing; 0.25 dies away in about a second
  // Lean per px/s of change in the bottom square's speed. A stop from the
  // carrying speed leans about halfway (48%), a full reversal 89%.
  sensitivity: 0.035,
  warnAt: 0.7, // lean at which the warning cue comes on
  cueHold: 0.4, // s the cue stays on after the lean drops back under warnAt
  minWarning: 0.3, // s the cue must have been on before a lean can tip the square off
  maxTilt: 20, // degrees drawn at the threshold
};

// Pull up (US-2.6): a square standing near the top edge of a wall, holding
// down, lifts its partner up when the partner jumps against the wall below.
export const PULL_UP = {
  // How far below the ledge top the climber's top may be. A climber's jump
  // gets its top 16 px below a 4-tile wall's top (in reach) and 48 px below a
  // 5-tile one (out of reach): the same limit as the boosted jump.
  reach: 24, // px
  speed: 320, // px/s, the lift (and the helper stepping back to make room)
  // How far back from the edge the helper may stand (its near side to the
  // wall face). Anywhere from hanging over the edge to 2 squares back works;
  // if it stands on the landing spot, it steps back during the lift.
  helperRange: 64, // px
  maxGap: 16, // px the climber may be away from the wall face
};

// Feedback (US-5.2): squash/stretch scales on jump and land, and the camera
// shake when a square falls off the stack (wobble, US-2.4).
export const FEEDBACK = {
  squash: {
    jump: { x: 0.82, y: 1.22 }, // tall and narrow
    land: { x: 1.25, y: 0.78 }, // short and wide
    time: 0.07, // s time constant to ease back to 1:1
    epsilon: 0.004, // snap to 1 when this close
  },
  // Phaser camera shake: duration in ms, intensity as a fraction of the
  // camera's width/height (divided by RENDER_SCALE, see GameScene).
  shake: {
    duration: 140,
    intensity: 0.004,
  },
};

// Restart and respawn (US-4.4).
export const RESTART = {
  // Hold restart this long to reset the level, so a stray tap can't wipe out
  // the pair's progress. Well under the 1 s the story allows.
  holdTime: 0.5, // s
  // A square whose top is this far below the bottom of the map has fallen
  // out of the level: it respawns at its last checkpoint, or the level resets.
  fallMargin: 32, // px
};

// Square sizes (US-2.5). In the lobby the pair chooses the same size (both
// regular: the game as tuned) or different sizes, one big and one small. The
// big square carries better (not slowed down by its partner, a 60 px hop that
// carries its partner over a spike, and its rider wobbles less); the small one
// jumps better (100 px: a 3-tile ledge alone, and 182 px boosted off the big
// one: a 5-tile wall) and is a little faster, but carries worse. Sizes can't exceed a tile: 1-tile tunnels must still fit, so the big
// square keeps the regular collider and the small one is 24 px.
// Regular's carrying values come from MOVEMENT and JUMP (so live tuning applies).
export const SIZES = {
  regular: { name: 'regular', w: 32, h: 32, speedScale: 1, jumpScale: 1, carrySpeedScale: null, carryJumpScale: null, wobbleScale: 1 },
  big: { name: 'big', w: 32, h: 32, speedScale: 1, jumpScale: 1, carrySpeedScale: 1, carryJumpScale: 0.75, wobbleScale: 0.6 },
  small: { name: 'small', w: 24, h: 24, speedScale: 1.1, jumpScale: 1.25, carrySpeedScale: 0.6, carryJumpScale: 0.45, wobbleScale: 1.4 },
};

// The size choices in the lobby, cycled with left/right: player 1's size, player 2's.
export const SIZE_MODES = [
  { id: 'equal', sizes: ['regular', 'regular'], label: 'same size' },
  { id: 'p1-big', sizes: ['big', 'small'], label: 'P1 big, P2 small' },
  { id: 'p2-big', sizes: ['small', 'big'], label: 'P1 small, P2 big' },
];

// Lobby (US-3.1): once both players have joined, the game starts after this
// countdown; either player can still leave to cancel it.
export const LOBBY = {
  startDelay: 1.5, // s
};

// Each player's marker shape (US-3.1), so players can be told apart without
// color: player 1, player 2. Drawn by render/markers.js.
export const PLAYER_MARKERS = ['circle', 'triangle'];

// The game palettes (US-5.1). Players cycle through them in game; the first
// is the default. Game code must not use any other color, and every palette
// must pass the contrast and color-blindness criteria in docs/palette.md
// (checked by test/palette.test.js).
export const PALETTES = [
  {
    name: 'Night',
    background: 0x0b0c0f,
    terrain: 0x5a6170,
    // Player 1, player 2.
    players: [0xffc53d, 0x6ec6ff],
    exit: 0xf5f3ee,
    text: 0xe6e6e6,
  },
  {
    name: 'Paper',
    background: 0xf4f1ea,
    terrain: 0x1a1c21,
    players: [0xe8590c, 0x1971c2],
    exit: 0x8a8178,
    text: 0x1a1c21,
  },
  {
    name: 'Forest',
    background: 0x0a120f,
    terrain: 0x4c6a5c,
    players: [0xffb86b, 0x7cc8ff],
    exit: 0xf3f6ee,
    text: 0xe3ebe6,
  },
  {
    name: 'Dusk',
    background: 0x120e1a,
    terrain: 0x6a5f82,
    players: [0xffc46b, 0x8ec5ff],
    exit: 0xf7f7f2,
    text: 0xece6f5,
  },
];
