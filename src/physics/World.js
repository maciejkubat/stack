// Deterministic box physics against a static tile map.
//
// Each step: apply gravity, then move along X and resolve, then along Y and
// resolve. Tiles and other bodies are both solid. Moves are split into
// sub-steps of at most half a tile (or half the smallest body) so fast bodies
// cannot tunnel through thin walls. Finally, find which body each one is
// standing on.
//
// Determinism: only + - * / and Math.floor/ceil/min/max are used (exact in
// IEEE 754), and bodies are processed in a stable order (by direction and
// height, then by id).

export class World {
  /**
   * @param {object} options
   * @param {import('./TileMap.js').TileMap} options.tileMap
   * @param {number} options.gravity px/s^2
   * @param {number} options.maxFallSpeed px/s
   */
  constructor({ tileMap, gravity, maxFallSpeed }) {
    this.tileMap = tileMap;
    this.gravity = gravity;
    this.maxFallSpeed = maxFallSpeed;
    this.bodies = [];
  }

  addBody(body) {
    this.bodies.push(body);
    return body;
  }

  removeAllBodies() {
    this.bodies = [];
  }

  step(dt) {
    // Who stood on whom at the start of the step, for carrying. Bodies that
    // pass through each other don't carry or lift each other.
    const carriers = this.bodies.map((b) =>
      b.groundBody && !passesThrough(b, b.groundBody) ? b.groundBody : null,
    );

    for (const b of this.bodies) {
      b.prevX = b.x;
      b.prevY = b.y;
      b.onGround = false;
      b.groundBody = null;
      b.rider = null;
      b.touching.left = b.touching.right = b.touching.up = b.touching.down = false;
    }

    // Lift: a body standing on another never moves down faster, or up slower,
    // than its carrier. If the carrier jumps, the rider gets its upward speed
    // and they rise together; a rider's own jump is faster, so it is kept.
    // Moving platforms are carried by exact displacement after they move.
    this.bodies.forEach((b, i) => {
      const carrier = carriers[i];
      if (carrier && !carrier.isPlatform && b.vy > carrier.vy) b.vy = carrier.vy;
    });

    for (const b of this.bodies) {
      if (!b.isPlatform) {
        b.vy = Math.min(b.vy + this.gravity * b.gravityScale * dt, this.maxFallSpeed);
      }
    }

    // Each body moves out of the way before the one behind it in its
    // direction of travel: rising bodies top first, the rest bottom first. A
    // falling stack falls together, and a rising one rises together, instead
    // of one body running into where the other was. Ordered after gravity, so
    // a stack turning over at the top of a jump is ordered by the way it
    // actually moves this step.
    for (const b of this.moveOrder()) {
      this.moveX(b, b.vx * dt);
      this.moveY(b, b.vy * dt);
    }

    // Carrying: a body that stood on another moves along with it, by however
    // far the carrier actually moved this step (bottom up, so a carrier has
    // been carried itself before it carries the next body up).
    const carrierOf = new Map(this.bodies.map((b, i) => [b, carriers[i]]));
    for (const b of this.bottomUp()) {
      const carrier = carrierOf.get(b);
      if (carrier && !carrier.isPlatform) this.moveX(b, carrier.x - carrier.prevX);
    }

    // Moving platforms (US-4.5) are kinematic: their velocity is set by the
    // level's hazard controller, they ignore gravity and terrain, and they
    // carry whoever stands on them by their exact displacement this step.
    for (const b of this.bodies) {
      if (b.isPlatform) this.movePlatform(b, dt);
    }

    // Standing on another body. A body standing on a grounded body is on the
    // ground too; standing on one that is in the air isn't, so a square can't
    // jump off its partner mid-air. Bottom up, so the support below is known.
    for (const b of this.bottomUp()) {
      if (b.isPlatform) {
        b.onGround = true;
        b.groundBody = null;
        continue;
      }
      b.groundBody = this.bodyBelow(b);
      if (b.groundBody) b.groundBody.rider = b;
      if (b.groundBody && b.groundBody.onGround) b.onGround = true;

      // While riding, vx is relative to the carrier: convert when getting on
      // or off, so momentum is kept (jumping off a walking partner carries on
      // forward; landing on one doesn't make you slide).
      const before = carrierOf.get(b);
      if (b.groundBody !== before) {
        if (before) b.vx += (before.x - before.prevX) / dt;
        if (b.groundBody) b.vx -= (b.groundBody.x - b.groundBody.prevX) / dt;
      }
    }
  }

  // Move one kinematic platform by its velocity, carrying every body standing
  // on it (a whole stack, not just the bottom square). A platform stopped by
  // another body simply waits this step.
  movePlatform(p, dt) {
    const dx = p.vx * dt;
    const dy = p.vy * dt;
    p.blocked = false;
    p.onGround = true;
    if (dx === 0 && dy === 0) return;

    // Everyone resting on the platform, directly or via another body.
    const riders = [];
    const frontier = [p];
    const onTopOf = (b, support) =>
      !b.isPlatform &&
      b !== support &&
      !passesThrough(b, support) &&
      Math.abs(b.y + b.h - support.y) <= CONTACT_EPSILON &&
      b.x + b.w - support.x > OVERLAP_EPSILON &&
      support.x + support.w - b.x > OVERLAP_EPSILON;
    while (frontier.length) {
      const support = frontier.shift();
      for (const b of this.bodies) {
        if (!riders.includes(b) && onTopOf(b, support)) {
          riders.push(b);
          frontier.push(b);
        }
      }
    }
    const target = { x: p.x + dx, y: p.y + dy, w: p.w, h: p.h };
    const blocked = this.bodies.some(
      (b) => !b.isPlatform && !riders.includes(b) && overlaps(target, b),
    );
    if (blocked) {
      p.vx = 0;
      p.vy = 0;
      p.blocked = true;
      return;
    }

    p.x += dx;
    p.y += dy;
    // Move the riders without colliding them into each other: moving up, the
    // top of a stack goes first; moving down, the bottom goes first.
    const ordered = riders.slice().sort((a, b) => (dy < 0 ? a.y - b.y : b.y - a.y) || a.id - b.id);
    for (const b of ordered) {
      const beforeY = b.y;
      this.moveX(b, dx, p);
      this.moveY(b, dy, p);
      // If a rider couldn't rise with the platform (a ceiling above it),
      // stop the platform flush under the rider instead of overlapping it.
      if (dy < 0 && b.y > beforeY + dy + CONTACT_EPSILON) {
        p.y = Math.max(p.y, b.y + b.h);
        p.vy = 0;
        p.blocked = true;
      }
    }
  }

  /**
   * True if no solid tile and no body (other than those in `ignore`) overlaps
   * the rectangle. Columns outside the map count as solid, like everywhere.
   */
  isAreaFree(x, y, w, h, ignore = []) {
    const ts = this.tileMap.tileSize;
    const c0 = Math.floor(x / ts);
    const c1 = Math.ceil((x + w) / ts) - 1;
    const r0 = Math.floor(y / ts);
    const r1 = Math.ceil((y + h) / ts) - 1;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (this.tileMap.isSolid(c, r)) return false;
      }
    }
    const area = { x, y, w, h };
    return !this.bodies.some((o) => !ignore.includes(o) && overlaps(area, o));
  }

  /**
   * Bodies ordered from the lowest (largest bottom edge) to the highest, ties
   * broken by id so the order is deterministic. `this.bodies` itself keeps
   * insertion order.
   */
  bottomUp() {
    return this.bodies.slice().sort((a, b) => b.y + b.h - (a.y + a.h) || a.id - b.id);
  }

  /**
   * Movement order: bodies moving up (vy < 0) first, highest first; then the
   * rest, lowest first. Ties broken by id, so the order is deterministic.
   */
  moveOrder() {
    const dynamic = this.bodies.filter((b) => !b.isPlatform);
    const rising = dynamic.filter((b) => b.vy < 0).sort((a, b) => a.y - b.y || a.id - b.id);
    const rest = dynamic.filter((b) => !(b.vy < 0)).sort((a, b) => b.y + b.h - (a.y + a.h) || a.id - b.id);
    return [...rising, ...rest];
  }

  /**
   * The body directly below `b` and in contact with it (within
   * CONTACT_EPSILON), or null. Contact rather than overlap, so two bodies
   * falling together, exactly flush, still count as stacked.
   */
  bodyBelow(b) {
    for (const o of this.bodies) {
      if (o === b || passesThrough(b, o)) continue;
      const horizontal = b.x + b.w - o.x > OVERLAP_EPSILON && o.x + o.w - b.x > OVERLAP_EPSILON;
      if (horizontal && Math.abs(b.y + b.h - o.y) <= CONTACT_EPSILON) return o;
    }
    return null;
  }

  // Half of the smallest thing that could be hit, so nothing is skipped over.
  maxSubstep(b) {
    let min = Math.min(this.tileMap.tileSize, b.w, b.h);
    for (const o of this.bodies) min = Math.min(min, o.w, o.h);
    return min / 2;
  }

  moveX(b, dx, ignore = null) {
    if (dx === 0) return;
    const n = Math.ceil(Math.abs(dx) / this.maxSubstep(b));
    const part = dx / n;
    for (let i = 0; i < n; i++) {
      b.x += part;
      if (this.resolveX(b, part, ignore)) {
        b.vx = 0;
        return;
      }
    }
  }

  moveY(b, dy, ignore = null) {
    if (dy === 0) return;
    const n = Math.ceil(Math.abs(dy) / this.maxSubstep(b));
    const part = dy / n;
    for (let i = 0; i < n; i++) {
      b.y += part;
      if (this.resolveY(b, part, ignore)) {
        b.vy = 0;
        return;
      }
    }
  }

  // Sub-steps are smaller than a tile and the body was free before the move,
  // so only the leading column/row can contain a newly hit tile, and any
  // overlapping body was hit on the leading side. When several things are
  // hit, snap to the one that stops the body earliest.

  resolveX(b, dir, ignore = null) {
    const { tileSize: ts } = this.tileMap;
    let limit = null;

    const r0 = Math.floor(b.y / ts);
    const r1 = Math.ceil((b.y + b.h) / ts) - 1;
    const col = dir > 0 ? Math.ceil((b.x + b.w) / ts) - 1 : Math.floor(b.x / ts);
    for (let r = r0; r <= r1; r++) {
      if (this.tileMap.isSolid(col, r)) {
        limit = dir > 0 ? col * ts - b.w : (col + 1) * ts;
        break;
      }
    }

    for (const o of this.bodies) {
      if (o === b || o === ignore || passesThrough(b, o) || !overlaps(b, o)) continue;
      const l = dir > 0 ? o.x - b.w : o.x + o.w;
      if (limit === null || (dir > 0 ? l < limit : l > limit)) limit = l;
    }

    if (limit === null) return false;
    b.x = limit;
    if (dir > 0) b.touching.right = true;
    else b.touching.left = true;
    return true;
  }

  resolveY(b, dir, ignore = null) {
    const { tileSize: ts } = this.tileMap;
    let limit = null;
    let onTile = false; // stopped by a tile (bodies are handled in bodyBelow)

    const c0 = Math.floor(b.x / ts);
    const c1 = Math.ceil((b.x + b.w) / ts) - 1;
    const row = dir > 0 ? Math.ceil((b.y + b.h) / ts) - 1 : Math.floor(b.y / ts);
    for (let c = c0; c <= c1; c++) {
      if (this.tileMap.isSolid(c, row)) {
        limit = dir > 0 ? row * ts - b.h : (row + 1) * ts;
        onTile = true;
        break;
      }
    }

    for (const o of this.bodies) {
      if (o === b || o === ignore || passesThrough(b, o) || !overlaps(b, o)) continue;
      const l = dir > 0 ? o.y - b.h : o.y + o.h;
      if (limit === null || (dir > 0 ? l < limit : l > limit)) {
        limit = l;
        onTile = false;
      }
    }

    if (limit === null) return false;
    b.y = limit;
    if (dir > 0) {
      b.touching.down = true;
      if (onTile) b.onGround = true;
    } else {
      b.touching.up = true;
    }
    return true;
  }

  /** Plain-data copy of the simulation state, for tests and debugging. */
  snapshot() {
    return this.bodies.map(({ id, x, y, vx, vy, onGround }) => ({ id, x, y, vx, vy, onGround }));
  }
}

// Penetration below this is treated as touching, so floating point rounding
// on stacked bodies (e.g. 415.29999999999995 + 32) doesn't register as a hit.
export const OVERLAP_EPSILON = 1e-6;

// A body this close above another (bottom edge to top edge) is standing on it.
export const CONTACT_EPSILON = 1e-6;

/** True if either body is set to pass through the other. */
export function passesThrough(a, b) {
  return a.passThrough === b || b.passThrough === a;
}

export function overlaps(a, b) {
  return (
    a.x + a.w - b.x > OVERLAP_EPSILON &&
    b.x + b.w - a.x > OVERLAP_EPSILON &&
    a.y + a.h - b.y > OVERLAP_EPSILON &&
    b.y + b.h - a.y > OVERLAP_EPSILON
  );
}
