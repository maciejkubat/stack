// The shared camera's framing (US-5.3): where to look and how far to zoom so
// both squares are in view, kept inside the level, and eased toward smoothly.
//
// A view is { zoom, x, y }: the zoom, and the level point (px) at the centre
// of the screen. Sizes are { w, h } in px.
//
// Pure JS (no Phaser) so it can be unit tested in Node. The camera only
// affects drawing, never the physics, so it can follow rendered positions
// and the frame time without breaking determinism.

/**
 * The smallest rectangle around all the rectangles (T-5.3.1).
 * @param {{ x: number, y: number, width?: number, height?: number, w?: number, h?: number }[]} rects
 */
export function boundingBox(rects) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    const w = r.w ?? r.width;
    const h = r.h ?? r.height;
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + w);
    y1 = Math.max(y1, r.y + h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * The zoom limits for a level: never closer than maxZoom, and never further
 * out than minZoom, or than it takes to show the whole level (zooming out
 * past that would only show more nothing).
 */
export function zoomRange(level, viewport, params) {
  const whole = Math.min(viewport.w / level.w, viewport.h / level.h);
  const min = Math.max(params.minZoom, Math.min(whole, params.maxZoom));
  return { min, max: params.maxZoom };
}

/**
 * The view that frames `box` with padding around it (T-5.3.2), inside the
 * level (T-5.3.3).
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @param {{ w: number, h: number }} level
 * @param {{ w: number, h: number }} viewport
 * @param {{ padding: { x: number, y: number }, minZoom: number, maxZoom: number }} params
 */
export function frameView(box, level, viewport, params) {
  const fit = Math.min(viewport.w / (box.w + 2 * params.padding.x), viewport.h / (box.h + 2 * params.padding.y));
  const range = zoomRange(level, viewport, params);
  const zoom = Math.min(range.max, Math.max(range.min, fit));
  return clampView({ zoom, x: box.x + box.w / 2, y: box.y + box.h / 2 }, level, viewport);
}

/**
 * Move a view's centre so the screen shows nothing outside the level
 * (T-5.3.3). Along an axis where the level is smaller than the screen, the
 * level is centred.
 */
export function clampView(view, level, viewport) {
  const axis = (centre, seen, length) =>
    seen >= length ? length / 2 : Math.min(Math.max(centre, seen / 2), length - seen / 2);
  return {
    zoom: view.zoom,
    x: axis(view.x, viewport.w / view.zoom, level.w),
    y: axis(view.y, viewport.h / view.zoom, level.h),
  };
}

/**
 * Ease `current` toward `target`: frame-rate independent exponential
 * smoothing. Within `snap` of the target it lands exactly on it, so a camera
 * at rest is exactly at rest (and at exactly 1:1, where drawing is crispest).
 */
export function approach(current, target, dt, time, snap = 0) {
  const next = time <= 0 ? target : target + (current - target) * Math.exp(-dt / time);
  return Math.abs(next - target) <= snap ? target : next;
}

// Closer than this to the target, the camera lands on it.
const SNAP = { zoom: 0.001, px: 0.25 };

/**
 * One frame of the camera easing toward `target` (T-5.3.2). However far it
 * lags, both squares (`box`) stay fully in view, and nothing outside the
 * level is shown (T-5.3.3).
 * @param {{ x: number, y: number, w: number, h: number }} box around the squares
 * @param {number} dt s since the last frame
 */
export function followView(current, target, box, dt, level, viewport, params) {
  const eased = {
    zoom: approach(current.zoom, target.zoom, dt, params.zoomTime, SNAP.zoom),
    x: approach(current.x, target.x, dt, params.panTime, SNAP.px),
    y: approach(current.y, target.y, dt, params.panTime, SNAP.px),
  };
  return clampView(keepInView(eased, box, level, viewport, params), level, viewport);
}

/**
 * Zoom out and move just enough that `box` (the part inside the level) is
 * fully on screen. The smoothing can lag behind a fast fall; this is the hard
 * guarantee that neither square is ever off screen.
 */
export function keepInView(view, box, level, viewport, params) {
  const x0 = Math.max(0, box.x);
  const y0 = Math.max(0, box.y);
  const x1 = Math.min(level.w, box.x + box.w);
  const y1 = Math.min(level.h, box.y + box.h);
  // Both squares out of the level (falling out, about to respawn): nothing to keep.
  if (x1 <= x0 || y1 <= y0) return view;
  const fits = Math.min(viewport.w / (x1 - x0), viewport.h / (y1 - y0));
  const zoom = Math.max(zoomRange(level, viewport, params).min, Math.min(view.zoom, fits));
  const halfW = viewport.w / zoom / 2;
  const halfH = viewport.h / zoom / 2;
  return {
    zoom,
    x: Math.min(Math.max(view.x, x1 - halfW), x0 + halfW),
    y: Math.min(Math.max(view.y, y1 - halfH), y0 + halfH),
  };
}

/**
 * The largest level, in tiles, that fits on screen at the minimum zoom, so
 * both squares can always be in view while still readable.
 */
export function maxLevelTiles(viewport, params, tileSize) {
  return {
    cols: Math.floor(viewport.w / params.minZoom / tileSize),
    rows: Math.floor(viewport.h / params.minZoom / tileSize),
  };
}
