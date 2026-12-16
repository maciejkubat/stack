# Stack: Feedback (US-5.2)

Juice for jumping, landing, stacking, falling off and winning. The pure logic is in `src/gameplay/squash.js`, `src/gameplay/feedback.js` and `src/audio/sfx.js`; the scene wiring is in `src/scenes/GameScene.js` and `src/render/SquareView.js`, with settings in `FEEDBACK` in `src/config.js`.

## Squash and stretch (T-5.2.1)

Each square keeps a scale state `{ sx, sy }` (starts at 1:1). A **jump** stretches it tall (`0.82 × 1.22`), a **land** or **stack** squashes it wide (`1.25 × 0.78`). The scale eases exponentially back to 1:1 with time constant `0.07 s` and snaps when within `0.004`.

`SquareView.render(alpha, tilt, squash)` draws at the same rounded whole-pixel position, but when squashed/stretched it changes the origin to the bottom center `(0.5, 1)` and calls `setScale(sx, sy)`, so the square's feet stay on the ground while the top moves. At 1:1 it returns to its normal top-left origin `(0, 0)`.

## Feedback events (T-5.2.2, T-5.2.3)

`collectFeedbackEvents(tracker, players, stepEvents, flags)` runs after each physics step:

- **jump:** `jumpState.justJumped` is true on the step a jump starts (normal, boosted or carrying).
- **land:** the square was airborne on the previous step, is on the ground now, was falling faster than `LAND_MIN_SPEED` (80 px/s), and is not on its partner.
- **stack:** it landed on its partner (falling fast enough, newly on the partner). Landing on a moving platform counts as **land**.
- The small settle on spawn is ignored because its falling speed is below the thresholds, so stacked spawns do not beep on level start.
- **fallOff:** `updatePlayers` pushes this event when a wobble fall succeeds (US-2.4). A deliberate down+jump dismount is not a fall-off.
- **win:** passed as a flag.

`GameScene.applyFeedback` applies events per player:

- jump → stretch + `jump` sound
- land → squash + `land` sound
- stack → squash + `stack` sound
- fallOff → `fallOff` sound + a light camera shake on the world camera
  (`FEEDBACK.shake`, 140 ms, 0.004 of the camera width divided by
  `RENDER_SCALE` to compensate for the HiDPI zoom). The UI camera and bars do
  not shake.
- win → `win` sound when the level completes.

## Sounds (T-5.2.2)

No audio files: `SoundBoard` (`src/audio/sfx.js`) synthesizes short tones with Web Audio oscillators and gain envelopes:

| Sound | Shape |
|---|---|
| `jump` | triangle sweep 420 → 760 Hz, 0.09 s |
| `land` | sine sweep 170 → 80 Hz, 0.09 s |
| `stack` | sine two-note chime 440 / 660 Hz, 60 ms apart |
| `fallOff` | triangle sweep 620 → 150 Hz, 0.28 s |
| `win` | triangle arpeggio C5 E5 G5 C6, 90 ms apart |

The `AudioContext` is created lazily. `main.js` calls `sound.unlock()` on the first keydown/pointerdown so browser autoplay rules let it run; if audio is unavailable or blocked, `play()` silently returns false and the game keeps working.

## Checks

`test/feedback.test.js` covers squash/stretch values and easing, jump/land/stack event detection (including ignored spawn settle and slow drops), platform landings, fall-off event pass-through, a real wobble simulation raising `fallOff`, sound definitions and Web Audio scheduling via a fake context, and graceful fallback when audio is missing/broken. `test/squareView.test.js` checks bottom-center scaling and the reset back to normal origin.
