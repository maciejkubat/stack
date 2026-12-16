// An axis-aligned box simulated by the World. Position is the top-left corner.

let nextId = 1;

export function createBody({ x, y, w = 32, h = 32, vx = 0, vy = 0, id = nextId++ }) {
  return {
    id,
    x,
    y,
    w,
    h,
    vx,
    vy,
    // Multiplies world gravity for this body (e.g. heavier while falling).
    gravityScale: 1,
    // Position at the start of the last step, for render interpolation.
    prevX: x,
    prevY: y,
    // On a tile, or standing on a body that is itself on the ground.
    onGround: false,
    // The body this one is standing on (in contact, directly below), or null.
    groundBody: null,
    // The body standing on this one, or null (the reverse of groundBody).
    rider: null,
    // A body this one passes through (no collision, standing or carrying
    // between them), e.g. while dropping off a partner; null normally.
    passThrough: null,
    touching: { left: false, right: false, up: false, down: false },
  };
}
