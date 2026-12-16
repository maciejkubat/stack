// Fixed-timestep loop with an accumulator.
//
// Rendering runs at whatever rate the browser gives us; the simulation always
// advances in identical steps of `stepMs`. After the same number of ticks the
// simulation state is identical regardless of frame rate.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

export class FixedStepLoop {
  /**
   * @param {object} options
   * @param {(dtSeconds: number, tick: number) => void} options.onStep
   * @param {number} [options.stepMs] duration of one simulation step
   * @param {number} [options.maxStepsPerFrame] cap to avoid a spiral of death
   */
  constructor({ onStep, stepMs = 1000 / 60, maxStepsPerFrame = 5 }) {
    this.onStep = onStep;
    this.stepMs = stepMs;
    this.dt = stepMs / 1000;
    this.maxStepsPerFrame = maxStepsPerFrame;
    this.accumulator = 0;
    this.tick = 0;
    this.droppedMs = 0;
  }

  /**
   * Feed real elapsed time; runs zero or more fixed steps.
   * @param {number} deltaMs real time since the last frame
   * @returns {{ steps: number, alpha: number }} alpha in [0, 1) is how far we
   *   are between the previous and the current simulation state, for
   *   render interpolation.
   */
  advance(deltaMs) {
    this.accumulator += Math.max(0, deltaMs);

    let steps = 0;
    while (this.accumulator >= this.stepMs && steps < this.maxStepsPerFrame) {
      this.onStep(this.dt, this.tick);
      this.tick += 1;
      this.accumulator -= this.stepMs;
      steps += 1;
    }

    // Too far behind (e.g. tab was in the background): drop the backlog
    // instead of trying to catch up, which would freeze the game.
    if (this.accumulator >= this.stepMs) {
      this.droppedMs += this.accumulator - (this.accumulator % this.stepMs);
      this.accumulator %= this.stepMs;
    }

    return { steps, alpha: this.accumulator / this.stepMs };
  }

  reset() {
    this.accumulator = 0;
    this.tick = 0;
    this.droppedMs = 0;
  }
}
