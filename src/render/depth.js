// Draw order, back to front.
//
// Depth also decides which camera draws an object (US-5.3): below
// SCREEN_DEPTH it is part of the level, drawn by the world camera (panned and
// zoomed); from SCREEN_DEPTH up it is fixed on screen, drawn by the UI camera
// at 1:1 (render/CameraRig.js).
export const DEPTH = {
  terrain: 0,
  hazards: 1, // spikes, buttons, doors and moving platforms
  markers: 2, // exit and checkpoints
  ropes: 5,
  squares: 10,
  restartBars: 11, // above each square holding restart
  debugWorld: 50, // the debug overlay's boxes and tile outlines
  // Screen space from here up.
  hud: 100, // the bars above and below the level
  ui: 101, // their text and markers
  banner: 110, // level complete summary (US-6.3)
  pause: 115, // pause menu overlay (US-6.2)
  disconnect: 117, // controller disconnected overlay (US-3.4)
  debugText: 120,
};

/** Objects at this depth or above are fixed on screen; below it, in the level. */
export const SCREEN_DEPTH = DEPTH.hud;
