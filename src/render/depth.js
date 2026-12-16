// Draw order, back to front. The debug overlay draws above all of these.
export const DEPTH = {
  terrain: 0,
  markers: 2, // exit and checkpoints
  ropes: 5,
  squares: 10,
  ui: 100,
};
