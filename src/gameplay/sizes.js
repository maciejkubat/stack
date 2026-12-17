// Square sizes (US-2.5): each player's size profile, the movement and jump
// settings it gives, and the pair's size choice (remembered between sessions).
//
// Sizes share the world's gravity: a higher jump is a faster take-off with a
// longer time to the top (height × k, time to apex × √k keeps gravity the same).
//
// Pure JS (no Phaser) so it can be unit tested in Node.

import { SIZES, SIZE_MODES } from '../config.js';
import { jumpParams } from './jump.js';
import { movementParams } from './movement.js';

export const SIZE_STORAGE_KEY = 'stack.sizes';

/** The size mode with this id, or the first (same size) if unknown. */
export function sizeMode(id) {
  return SIZE_MODES.find((m) => m.id === id) ?? SIZE_MODES[0];
}

/** Each player's size profile for a size mode: [player 1, player 2]. */
export function playerSizes(modeId) {
  return sizeMode(modeId).sizes.map((name) => SIZES[name]);
}

/** Movement settings for a size, from the base settings (MOVEMENT). */
export function sizeMovementParams(feel, size) {
  return movementParams({
    ...feel,
    maxSpeed: feel.maxSpeed * size.speedScale,
    carrySpeedScale: size.carrySpeedScale ?? feel.carrySpeedScale,
  });
}

/** Jump settings for a size, from the base settings (JUMP), with the same gravity. */
export function sizeJumpParams(feel, size, dt) {
  const k = size.jumpScale;
  return jumpParams(
    {
      ...feel,
      height: feel.height * k,
      minHeight: feel.minHeight * k,
      timeToApex: feel.timeToApex * Math.sqrt(k),
      carryJumpScale: size.carryJumpScale ?? feel.carryJumpScale,
    },
    dt,
  );
}

/**
 * Where a square of this size stands on a tile whose top-left is `point`
 * (a spawn or a checkpoint): centred, on the tile's floor.
 */
export function placeOnTile(point, size, tileSize) {
  return { x: point.x + (tileSize - size.w) / 2, y: point.y + tileSize - size.h };
}

/** The pair's size choice, remembered in storage (null: not remembered). */
export class SizeStore {
  /** @param {Pick<Storage, 'getItem' | 'setItem'> | null} [storage] */
  constructor(storage = null) {
    this.storage = storage;
    this.listeners = new Set();
    let saved = null;
    try {
      saved = storage ? storage.getItem(SIZE_STORAGE_KEY) : null;
    } catch {
      saved = null;
    }
    this.mode = sizeMode(saved).id;
  }

  get current() {
    return sizeMode(this.mode);
  }

  /** Cycle the choice forward (1) or back (-1), save it, and tell listeners. */
  cycle(dir = 1) {
    const i = SIZE_MODES.findIndex((m) => m.id === this.mode);
    this.set(SIZE_MODES[(i + Math.sign(dir) + SIZE_MODES.length) % SIZE_MODES.length].id);
    return this.current;
  }

  set(id) {
    this.mode = sizeMode(id).id;
    try {
      if (this.storage) this.storage.setItem(SIZE_STORAGE_KEY, this.mode);
    } catch {
      // Storage unavailable: the choice lasts for this session.
    }
    for (const listener of this.listeners) listener(this.current);
  }

  /** @returns {() => void} unsubscribe */
  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/**
 * The lobby's size switch: left or right newly pressed by a joined player
 * (-1 or 1), else 0. `prev` holds each player's last direction (updated).
 * @param {number[]} prev
 * @param {{ moveX: number }[]} actions one per player
 * @param {boolean[]} joined
 */
export function sizeCycleDirection(prev, actions, joined) {
  let dir = 0;
  actions.forEach((a, i) => {
    const x = !joined[i] ? 0 : a.moveX <= -0.5 ? -1 : a.moveX >= 0.5 ? 1 : 0;
    if (x !== 0 && prev[i] !== x && dir === 0) dir = x;
    prev[i] = x;
  });
  return dir;
}

/**
 * Where each player's square starts (top-left, px): centred on its spawn
 * tile's floor, except that a square whose spawn is directly above its
 * partner's (a stacked start) stands right on top of the partner, whatever
 * their sizes.
 * @param {{ x: number, y: number }[]} spawns tile top-lefts, in player order
 * @param {{ w: number, h: number }[]} sizes
 */
export function spawnPositions(spawns, sizes, tileSize) {
  const at = spawns.map((s, i) => placeOnTile(s, sizes[i], tileSize));
  spawns.forEach((s, i) => {
    const below = spawns.findIndex((o) => o.x === s.x && o.y === s.y + tileSize);
    if (below !== -1) at[i] = { x: at[below].x + (sizes[below].w - sizes[i].w) / 2, y: at[below].y - sizes[i].h };
  });
  return at;
}
