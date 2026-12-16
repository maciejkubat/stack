import { DEPTH } from './depth.js';
import { reachingEdge } from '../gameplay/pullUp.js';

// The pull-up's rope (US-2.6). While a square holds down near the top edge of
// a wall, a rope runs from it over the edge and hangs down the wall face,
// ending in a knot exactly at the pull-up's reach: a partner who jumps
// against the wall and touches the knot gets pulled up. During a lift the
// rope runs from the helper to the climber.
//
// Drawn in the helper's color with horizontal and vertical lines only, so it
// stays crisp (whole pixels, palette colors only).

const ROPE = 2; // px thick
const KNOT = 8; // px square
const HAND = 10; // px below the helper's top where the rope leaves it

export class RopeView {
  /**
   * @param {import('phaser').Scene} scene
   * @param {import('../physics/World.js').World} world
   * @param {typeof import('../config.js').PULL_UP} params
   */
  constructor(scene, world, params) {
    this.world = world;
    this.params = params;
    this.graphics = scene.add.graphics().setDepth(DEPTH.ropes);
  }

  /**
   * @param {{ body: object, actions: object, pullState: object }[]} players
   * @param {{ rect: { x: number, y: number } }[]} views the squares as drawn this frame
   * @param {{ players: number[] }} palette
   */
  render(players, views, palette) {
    const g = this.graphics;
    g.clear();
    players.forEach((p, i) => {
      const drawn = views[i].rect;
      g.fillStyle(palette.players[i]);
      const lifting = players.findIndex((o) => o.pullState.active && o.pullState.helper === p.body);
      if (lifting !== -1) {
        this.drawLift(drawn, views[lifting].rect);
      } else if (p.actions.down.held) {
        for (const dir of [-1, 1]) {
          const edge = reachingEdge(p.body, dir, this.world, this.params);
          if (edge) this.drawHanging(drawn, p.body, edge, dir);
        }
      }
    });
  }

  // From the helper over the edge and down the wall face to the knot.
  drawHanging(drawn, body, edge, dir) {
    const g = this.graphics;
    const handY = Math.round(drawn.y + HAND);
    const ropeX = dir > 0 ? edge.face + 1 : edge.face - 1 - ROPE;
    const fromX = dir > 0 ? drawn.x + body.w : drawn.x;
    const knotY = edge.ledgeTop + this.params.reach;
    g.fillRect(Math.min(fromX, ropeX), handY, Math.abs(ropeX - fromX) + ROPE, ROPE);
    g.fillRect(ropeX, handY, ROPE, knotY - handY);
    g.fillRect(ropeX + ROPE / 2 - KNOT / 2, knotY - KNOT / 2, KNOT, KNOT);
  }

  // From the helper to the top of the square it is lifting.
  drawLift(helper, climber) {
    const g = this.graphics;
    const handY = Math.round(helper.y + HAND);
    const climberCenter = Math.round(climber.x + 16 - ROPE / 2);
    const fromX = climber.x < helper.x ? helper.x : helper.x + 32;
    g.fillRect(Math.min(fromX, climberCenter), handY, Math.abs(climberCenter - fromX) + ROPE, ROPE);
    if (climber.y > handY) g.fillRect(climberCenter, handY, ROPE, climber.y - handY);
  }

  destroy() {
    this.graphics.destroy();
  }
}
