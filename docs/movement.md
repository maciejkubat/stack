# Stack: Movement, Jumping and Stacking

Horizontal movement for US-1.1 (move my square), jumping for US-1.2 (jump), standing on and being carried by your partner for US-1.3 (land on my partner), the boosted jump off your partner for US-2.1, carrying your partner for US-2.2, and dropping off your partner for US-2.3. The code is in `src/gameplay/movement.js`, `src/gameplay/jump.js`, `src/gameplay/stacking.js`, `src/gameplay/dismount.js`, `src/gameplay/players.js` and `src/physics/World.js`, and the settings are in `MOVEMENT` and `JUMP` in `src/config.js`.

## Controls

| | Player 1 (left half) | Player 2 (right half) | Gamepad |
|---|---|---|---|
| Move | A / D | ← / → | Left stick or d-pad |
| Jump | W | ↑ | A (Cross) |
| Drop off your partner | S + W | ↓ + ↑ | Down + A |
| Pull your partner up (hold, at a wall top) | S | ↓ | Down |

The analog stick sets a proportional speed: half tilt walks at half speed. The d-pad and keys always move at full speed. Holding jump longer jumps higher.

## How it works

Each physics step, before the world moves the bodies, a square's horizontal speed moves toward `input × maxSpeed`. The rate depends on the situation:

| Situation | Rate used |
|---|---|
| Speeding up on the ground | ground acceleration |
| No input, on the ground | ground deceleration |
| Input against current motion, on the ground | turn acceleration (until the square stops, then ground acceleration) |
| Stick eased back to a smaller tilt | ground or air deceleration, down to the new speed |
| Any input in the air | air acceleration |
| No input in the air | air deceleration |

The world then moves the square and stops it flush at walls, terrain and the other square. Pushing into a wall doesn't jitter.

## Settings

The settings describe how movement should feel, and the accelerations are derived from them (`movementParams`).

| Setting | Value | Meaning | Derived |
|---|---|---|---|
| `maxSpeed` | 256 px/s | 8 tiles a second, so crossing the sandbox level takes about 3.5 s | |
| `timeToMaxSpeed` | 0.10 s | Standing to full speed on the ground | ground accel 2560 px/s² |
| `stopTime` | 0.08 s | Full speed to standing on the ground, after letting go | ground decel 3200 px/s² |
| `turnTime` | 0.06 s | Cancelling full speed by pushing the other way. Faster than stopping, because the player is actively steering. | turn accel 4267 px/s² |
| `airControl` | 0.6 | Air acceleration as a fraction of ground acceleration | air accel 1536 px/s² |
| `airStopTime` | 0.35 s | Full speed to standing in the air. Letting go mid-air keeps some momentum. | air decel 731 px/s² |
| `carrySpeedScale` | 0.75 | Top speed multiplier while carrying your partner (US-2.2) | 192 px/s while carrying |
| `dismountSpeed` | 256 px/s | Sideways speed, relative to your partner, when dropping off them (US-2.3) | off in about 8 steps |

## Feel targets

The acceptance criterion "responsive, with no floaty sliding" is made measurable with these targets. `test/movementFeel.test.js` checks them against the real settings.

| Target | Limit | Measured |
|---|---|---|
| Time to full speed | ≤ 0.12 s | 0.117 s |
| Time to stop after letting go | ≤ 0.1 s | 0.083 s |
| Slide while stopping | < 16 px (half a square) | 8.2 px |
| Full speed one way to full speed the other | ≤ 0.25 s | 0.167 s |

The tests also check that turning is at least as snappy as stopping, that air control is weaker than ground control but still usable (at least 0.3), and that crossing the level at full speed takes 2 to 6 seconds.

Measured times are whole physics steps (1/60 s), so they can be slightly longer than the settings. For example, 0.10 s to full speed measures as 7 steps (0.117 s) because of rounding in the last step.

A browser check of the running game, using real key presses, measured the same numbers: 7 steps to full speed, then 5 steps (0.083 s) and 8.18 px to stop. It also confirmed that both players move at once, stop flush against each other and against walls, and that a half-tilted stick walks at 128 px/s.

## Jumping

### How it works

Each physics step, after movement and before the world moves the bodies, `updateJump`:

1. **Tracks the ground:** counts how many steps the square has been in the air.
2. **Starts a jump** if jump was pressed recently enough (buffering) and the square is on the ground or left it recently enough (coyote time), and it hasn't already jumped since it last stood on the ground. The square's upward speed is set to the take-off speed.
3. **Cuts the jump short** if the button isn't held while the square is still rising faster than the cut speed. This gives variable jump height.
4. **Sets fall gravity:** gravity is multiplied while falling, so jumps rise smoothly but land quickly.

### Settings

Gravity and the jump speeds are derived from the jump settings (`jumpParams`). Because the derivation accounts for the 60 Hz physics steps, jumps in the game reach exactly the configured heights. The textbook formula would fall about 4 px short.

| Setting | Value | Meaning | Derived |
|---|---|---|---|
| `height` | 80 px | Full jump. Clears a 2-tile wall (64 px) but not a 3-tile wall (96 px), which needs stacking. | take-off 513 px/s |
| `minHeight` | 40 px | A tap (jump released straight away). Clears a 1-tile step. | cut speed 329 px/s |
| `timeToApex` | 0.32 s | Ground to the top of a full jump | gravity 1563 px/s² |
| `fallGravityScale` | 1.6 | Gravity multiplier while falling | fall gravity 2500 px/s² |
| `maxFallSpeed` | 900 px/s | Terminal falling speed | |
| `coyoteTime` | 0.1 s | Can still jump this long after walking off a ledge | 6 steps |
| `bufferTime` | 0.1 s | A jump pressed this long before landing still happens | 6 steps |
| `partnerBoost` | 1.5 | Jump height multiplier when jumping off your partner (US-2.1). Applies to full jumps and taps. | 120 px full, 60 px tap; take-off 625.5 px/s |
| `carryJumpScale` | 0.6 | Jump height multiplier while carrying your partner (US-2.2). A fixed hop with no variable height. | 48 px; take-off 400.5 px/s |

### Targets and measurements

`test/jumpFeel.test.js` checks these with the real settings, by simulating the square in a real physics world:

| Target | Measured |
|---|---|
| A full jump rises `height` (80 px), within 0.5 px | 80.05 px |
| A tap rises `minHeight` (40 px), within 0.5 px | 40.1 px |
| Holding longer never jumps lower | 40.1, 47.7, 61.8, 74.1, then 80 px for 1, 2, 4, 6 and 9+ steps held |
| A full jump takes 0.5 to 0.9 s from take-off to landing | 0.58 s (19 steps up) |
| Clears a 1-tile step with a tap, and a 2-tile wall with a full jump | yes |
| Cannot clear a 3-tile wall | correct |
| Coyote time: can jump 1 to 6 steps after walking off a ledge, not 7 or later | exact |
| Buffering: a press 1 to 6 steps before landing jumps on landing, 7 or more does not | exact |
| No mid-air jumps: pressing in the air, and coyote time after a normal jump, never give a second jump | correct |
| Holding jump doesn't keep jumping | correct |

Holding jump for more than about 0.13 s (8 steps) always gives the full jump, because by then the square's upward speed is already below the cut speed. Lowering `minHeight` widens that window if playtesting shows players want finer control.

A buffered jump follows the button at the moment of landing: if jump is still held, it's a full jump, and if it was a quick tap, it's a short hop.

### Browser checks

Checked in the running game:

- **Real key presses:** a tap rose 40.05 px, a 100 ms press rose 74.14 px, and a long press rose 80.04 px. Player 2 jumped over the sandbox's 1-tile step and 2-tile block while walking. The ground flag stayed true on all 73 steps of walking on flat floor.
- **Coyote time and buffering on exact steps:** inputs were injected into the game's own keyboard state inside the step loop, because real key presses can't be timed to a single 1/60 s step. Player 2 walked off the 2-tile block. Pressing 3 or 6 steps after leaving jumped in mid-air, and 7 or 12 steps didn't. On a 13-step fall, pressing 1, 3 or 6 steps before landing jumped on landing, and 7 steps before didn't.

## Stacking

### Rules

- **Standing on:** after each physics step, every square looks for a square directly below it, in contact within 0.000001 px. That square is its `groundBody`. Contact rather than overlap is what lets a stack falling together, exactly flush, still count as stacked.
- **Roles:** a square standing on its partner is the *top* (`isOnPartner`), and a square with its partner standing on it is the *bottom* (`isCarrying`, using the body's `rider`, the reverse of `groundBody`). The debug overlay shows `top` and `bottom`.
- **Ground:** standing on a partner counts as being on the ground only while the partner is on the ground themselves. So the top square can jump off a standing partner, but not off a falling or jumping one. Without this rule, a square could land on its falling partner and jump again in mid-air.
- **No coyote time off an airborne partner:** while the top square rides a partner who is in the air, it gets no coyote time either. Without this, the top square could jump up to 6 steps after its partner's carrying jump and rise 150.9 px instead of 120, clearing a 5-tile wall. Walking off the edge of a *standing* partner still gets coyote time.
- **Boosted jump (US-2.1):** a jump off the partner, including a coyote jump just after walking off them, multiplies the jump heights by `partnerBoost`. The jump state remembers whether the last ground was the partner.
- **Carrying (US-2.2):** the bottom square's top speed is multiplied by `carrySpeedScale`. Its jump is a fixed hop of `height × carryJumpScale`. A carrying jump has no variable height because the partner is lifted at the full take-off speed: when it could be cut, a tapped carrying jump rose 40 px while the partner was flung 80 px, separating by up to 72 px.
- **Carried along:** a square that was standing on its partner at the start of a step is moved along by however far the partner actually moved that step, with normal collision. If the partner walks into a wall, both stop. If the partner walks under a gap only one square high, the top square hits the edge, is scraped off, and drops.
- **Lift:** at the start of each step, a square standing on its partner is never moving down faster, or up slower, than the partner. When the partner jumps, the top square gets the partner's upward speed, and since both then get the same gravity, they rise and fall as one. A top square's own jump is faster, so it is never overridden.
- **Relative speed:** while riding, the top square's horizontal speed is relative to its partner. Getting off (jumping or walking off) adds the partner's speed, and landing on a moving partner subtracts it. So jumping off a walking partner keeps their speed, and holding the same direction lands you back on them.
- **Order:** each step, gravity is applied first. Then squares moving up are moved highest first, and the rest lowest first (ties broken by id). Each square moves out of the way before the one behind it in its direction of travel, so a stack falls together and rises together. The order uses the speed *after* gravity: ordering by the speed before gravity opened a 0.127 px gap on the step where a jumping stack turns over at the top.

### Checks

`test/stacking.test.js` and `test/stackStability.test.js` cover the rules above in a real physics world, using both possible orders of adding the squares. The stability tests run for 10 simulated seconds:

| Check | Result |
|---|---|
| Resting for 10 s | No movement at all, flush on every step |
| Bottom square walking with starts, stops, turns and analog speeds for 10 s | The top square never slides, sinks or bobs |
| Top square walking around on a walking partner | Flush on every step |
| Top square jumping and landing back 10 times | Flush after every landing |
| Falling stack, and a stack walking off a 2-tile ledge | Gap of 0 on every step, lands stacked |
| What is drawn on screen (about 1,300 frames, at 5 interpolation points per step, with fractional positions) | The drawn squares never show a gap, an overlap or a sideways offset |

Before the processing order was fixed, a falling stack with the top square processed first opened a 0.43 px gap on its first step, and a stack walking off a ledge came apart. The tests reproduced both before the fix.

Browser checks in the running game, with player 1 (added to the world first, the order that used to fail) on top of player 2:

- Player 1 on player 2 is grounded and stands on player 2. A real W press jumped 80.04 px off player 2 and landed back on top.
- Player 2 walking at full speed for 92 steps: player 1's position relative to player 2 changed by exactly 0.
- A stack dropped from mid-air (12 steps in the air) and a stack walking off the 2-tile block (13 steps in the air): gap 0, slide 0, still stacked on landing.
- Resting for 2 s, then walking right, left and right: over 231 physics steps and 231 drawn frames, the gap, overlap and sideways offset were all 0 px, and the bottom square's height never changed.

### Boosted jump and carrying checks (US-2.1, US-2.2)

`test/roles.test.js`, `test/boostJump.test.js` and `test/carryJump.test.js` check these in a real physics world:

| Check | Result |
|---|---|
| Full jump off the partner | 120 px (80 × 1.5) |
| Tap off the partner | 60 px (40 × 1.5) |
| Jump from the ground, even next to the partner, and the bottom square's own jump | 80 px, not boosted |
| Coyote jump just after walking off the partner | boosted |
| Carrying, top speed | 192 px/s, back to 256 px/s as soon as the partner hops off |
| Carrying jump, held or tapped | 48 px both, the partner lifted the same, gap 0 every step |
| Carrying jump in both orders of adding the squares, while walking, and under a low ceiling | the stack stays together; under the ceiling both stop with no overlap |
| Top square pressing jump 1 to 8 steps into its partner's carrying jump | rides the 48 px hop, no extra height |

Level-design rules the tests confirm:

| Situation | Clears | Doesn't clear |
|---|---|---|
| Jump from the ground | 2-tile wall | 3-tile wall |
| Carrying jump, with the partner aboard | 1-tile step | 2-tile wall (for the bottom square) |
| Jump off a standing partner, without the boost | 3-tile wall | 4-tile wall |
| Jump off a standing partner, with the boost | 4-tile wall | 5-tile wall |

A brute-force check tried 91 combinations of jump timings for the two players against 4-tile and 5-tile walls. The top square got over the 4-tile wall in 28 of them and over the 5-tile wall in none.

Browser checks in the running game, with real key presses unless noted:

- **Roles:** apart, neither role. Stacked, player 1 is `top` and player 2 is `bottom`. Mid-jump, neither. Landed back, the roles return.
- **Boost:** held jump off the partner 120 px, tapped 60.05 px, held from the floor 80.04 px.
- **Carrying:** walking at 192 px/s. Held carrying jump 48.05 px, tapped 48.05 px, the partner lifted the same with a gap of 0. After the partner hopped off, walking at 256 px/s again.
- **Lift (before the carrying jump was reduced):** a full carrying jump lifted the partner 80.04 px with a gap of 0 on all 68 steps.
- **No coyote off an airborne partner** (presses injected on exact steps): player 1 pressing jump 3 steps into player 2's carrying jump just rode the 48 px hop.

## Wobble (US-2.4)

The top square leans when the square it stands on changes speed sharply, and falls off if the lean passes a threshold. The code is in `src/gameplay/wobble.js`, the settings in `WOBBLE` in `src/config.js`.

### Rules

- **The lean:** a damped spring, measured against the threshold: 1 falls off, 0.5 is halfway. Each step, the bottom square's change in speed kicks it. By inertia, the top tips back when the stack sets off and forward when it stops. The spring pulls it upright, and a wobble dies away in about a second. Changes in speed include stopping dead against a wall.
- **Drawn as a tilt:** the physics boxes stay upright, and the tilt is only drawn. The top square is rotated about the bottom corner it leans over, up to 20° at the threshold (`maxTilt`), like a box tipping off its partner's edge.
- **Warning:** past 70% (`warnAt`), the top square flashes between its color and the palette's exit color. The flash stays on until the lean has been back under 70% for 0.4 s (`cueHold`).
- **Falling off:** past the threshold, the top square drops off its partner on the side it leans to, exactly like dropping off on purpose (sideways at 256 px/s relative to the partner, passing through it until clear). If a wall is on that side, it can't fall that way: it teeters at the edge and swings back.
- **Fair:** a lean can only tip the square off once the warning has been showing for at least 0.3 s (`minWarning`). A swing that reaches the threshold sooner teeters at the edge and swings back. Without this rule, setting off and then reversing at the wrong moment dropped the partner after just 0.05 s of warning, with no chance to react.
- **What it means in play:** ordinary driving never drops the partner. A start, a stop, a wall bump, a carrying hop, and even a full reversal or a stop-and-turn-back are all safe, though a reversal sets off the warning. Shaking back and forth in rhythm with the wobble knocks the top square off. Reversing every 0.2 to 0.43 s does it, after 2 to 4 reversals.
- **Order:** each step, falls are decided first, for both players, before dropping off, pulling up and moving (`updatePlayers`).

### Settings

| Setting | Value | Meaning |
|---|---|---|
| `period` | 0.6 s | One swing back and forth |
| `damping` | 0.25 | 0 swings forever, 1 doesn't swing |
| `sensitivity` | 0.035 | Lean per px/s of change in the bottom square's speed |
| `warnAt` | 0.7 | Lean at which the warning starts |
| `cueHold` | 0.4 s | How long the warning stays on after the lean drops back |
| `minWarning` | 0.3 s | How long the warning must have shown before a fall |
| `maxTilt` | 20° | Tilt drawn at the threshold |

Tune live in the browser console, for example `stack.WOBBLE.sensitivity = 0.03`. The debug overlay shows the top square's lean (`top, lean 48%`, with `!` while warning).

### Targets and measurements

Measured in the real physics, carrying at 192 px/s (`test/wobble.test.js`, both orders of adding the squares):

| Situation | Target | Measured peak lean | Falls? |
|---|---|---|---|
| Setting off | about 40% | 40% | no |
| Stopping | about halfway | 48% | no |
| Stopping from half speed | small | 24% | no |
| Running into a wall | about halfway | 46% | no |
| Carrying hop while walking | small | 40% (the start) | no |
| Full reversal | warns, doesn't fall | 89% | no |
| Stop, then turn back after any pause up to 40 steps | doesn't fall | 48% to 89% | no |
| Shaking, reversing every 12 to 26 steps | falls, after a warning | over 100% | yes, after 0.32 to 0.53 s of warning |
| Shaking faster (under 12 steps) or slower (over 26) | | under 100% | no |

The tests also check that the square falls to the side it leans to and lands beside its partner, and that a wall on that side holds it on. Every fall in a sweep of shaking rhythms comes after at least 0.3 s of unbroken warning. A stop is upright again within 1.5 s. With no wobble settings, the stack never leans, as before. The level solutions run with wobble on, and their completion steps are unchanged.

Browser checks, with real key presses (player 1 on player 2 in the sandbox):

- Setting off right leaned the top square back 41%, drawn as a 7° tilt to the left about its bottom-left corner. Stopping against the sandbox's block leaned it forward 48% (9.6°), and it was upright again 1.6 s later.
- Reversing peaked at 85% with the warning flashing between the exit color and player 1's yellow, 5 frames each, and didn't fall.
- Shaking right and left every 0.3 s knocked player 1 off after 0.62 s of warning. It landed on the floor beside player 2.
- With the square tilted at −5.9° and 15.7°, every pixel of the play area was a palette color.

## Dropping off (US-2.3)

### Rules

- **Down + jump while standing on your partner drops off to the side.** It isn't a jump: the square never rises, and the jump press is used up (it can't jump at once or as a buffered jump on landing). On the floor, down + jump is an ordinary jump, so holding down by accident never eats a jump.
- **Side:** the held direction; otherwise the side the square already hangs over; otherwise the side the partner is walking away from, so it drops behind them; otherwise right, then left. Only sides with room count (the area beside the partner, from the top square's top down to the partner's bottom). With no room on either side, as in a 1-tile-wide shaft, nothing happens.
- **Pass-through:** during the drop the two squares ignore each other: no collision, no standing on each other, and no carry or lift (the body's `passThrough` link). So the square slips diagonally off the corner straight away, instead of sliding along the top and catching on the edge. It moves at `dismountSpeed` relative to its partner.
- **End:** the pass-through ends the moment the square is horizontally clear of its partner, so they can never be left overlapping. The square's speed is then set to match its partner's, so it drops straight down beside them instead of drifting on with the dismount speed. Without that, it landed 65.6 px away instead of beside its partner.
- **Safety net:** if the square still hasn't cleared its partner after 30 steps (pinned against a wall the partner is walking toward), it is put back on top of its partner.
- **Partner undisturbed:** from the step the drop starts, neither square counts as being on or carrying the other. So the partner below isn't blocked, lifted or slowed, and a jump it makes on the same step is an ordinary jump.
- **Step order:** dismounts are decided for both players before anyone's movement or jump (`updatePlayers` in `src/gameplay/players.js`, shared by the game and the tests), so the result doesn't depend on which player is processed first.

### Checks

`test/dismount.test.js` checks these in a real physics world:

| Check | Result |
|---|---|
| Down + jump on the partner | Lands on the floor beside the partner (32 to 37 px apart: clear, plus at most one step's travel) and never rises |
| Jump held through the drop | No jump, now or on landing |
| Side choice | Held direction, then the side it hangs over, then behind a walking partner, then a side with room. Against a wall it drops off the open side even with the wall side held. |
| No room either side | Nothing happens, no jump |
| Down + jump on the floor | Ordinary 80 px jump |
| Pass-through | Already falling on the first step. Window of at most 10 steps (8 in practice). Never overlapping after it, never in terrain, lands flush. |
| Partner walking the same way as the drop | Doesn't catch the square again |
| Partner jumping as the square drops | Doesn't lift it |
| Pinned against a wall by the walking partner | The window runs its full 30 steps, then the square is put back on top of its partner, not inside them |
| Partner undisturbed (both orders of adding the squares) | A standing partner doesn't move at all. A walking partner moves exactly as a lone square with the same state and input would, on every step from the drop on. A jump on the drop step is an ordinary jump. |

Before the fix in `stacking.js`, the partner was held to the carrying speed on the drop step (0.43 px behind where it would be alone), and a jump on that step was a 48 px carrying hop. The tests reproduced both, and fail again if the fix is removed.

Browser checks in the running game:

- **Real key presses:** S + W dropped player 1 off to the right, 34.1 px from player 2, and A held + S + W dropped off to the left, 34 px away. Neither rose above its starting height, and player 2 didn't move at all.
- **Pass-through:** already falling on the first step (y 416 to 416.43), a window of 8 steps, no overlap after it, and player 2 unmoved.
- **Partner undisturbed** (presses injected on exact steps): player 2 walking at the carrying speed (192 px/s) sped up on the drop step itself (234.7, then 256 px/s), and its jump on that step rose an ordinary 80.04 px.

## Pulling up (US-2.6)

Added while authoring the test levels: with only the boost, a wall or gap that needs a stack can get just one player across. The last player over is always alone, so anywhere they could cross from, the first player could have crossed from alone too.

### Rules

- **Who:** a square standing on solid ground (not on its partner) near the top edge of a wall, holding **down**, reaches down. Its partner, in the air against the wall face just below, is pulled up.
- **Where the helper may stand:** anywhere from hanging over the edge to 2 squares back from it: its near side at most 64 px from the wall face (`PULL_UP.helperRange`). The edge is searched for from the helper's trailing side, so a helper hanging far over the edge still finds it.
- **Where the climber may be:** at most 16 px from the wall face (`PULL_UP.maxGap`), with a solid tile beside its feet. Jumping straight up or walking into the wall both work.
- **Reach:** the climber's top must be within 24 px below the ledge top (`PULL_UP.reach` in `src/config.js`). A climber's jump gets its top 16 px above a 3-tile wall's top, 16 px below a 4-tile wall's top (in reach) and 48 px below a 5-tile wall's top (out of reach). So the partner can be pulled up exactly the walls the top player can get over with a boost.
- **Landing:** the climber lands on the edge tile of the ledge. If the helper is standing on that spot, it steps back to make room during the lift (the space it steps into must be free). A helper hanging over the edge is right above the climber: the climber holds still until the helper has stepped out of the way.
- **The lift:** up the wall face, then over onto the ledge, at 320 px/s (17 steps for a 4-tile wall). The path is checked to be free before it starts. The climber's input is ignored and its gravity is off during the lift, and the lift stops safely if something gets in the way. It moves the climber (and a helper stepping back) by setting velocity, so the physics still moves them and drawing stays smooth.
- **Order:** pull-ups are decided for both players before anyone moves (`updatePlayers` in `src/gameplay/players.js`).

### The rope

So players can see the move, a square holding down near a wall top lets down a rope (`src/render/RopeView.js`), in its own color: from the square over the edge and down the wall face, ending in a knot exactly at the reach. A partner who jumps against the wall and touches the knot gets pulled up. During the lift the rope runs from the helper's hand to the climber. It is drawn with horizontal and vertical rectangles only, at whole pixels, between the exit markers and the squares (`DEPTH.ropes`).

### Checks

`test/pullUp.test.js` covers, with both orders of adding the squares: pulled up a 4-tile and a 3-tile wall, nothing overlapping. It also covers no pull-up on a 5-tile wall, without down held, with the helper 3 squares back, with the climber away from the wall, or with the way up blocked. The lift never enters terrain and ignores the climber holding away. The full co-op move works: boost the top player over a 4-tile wall, then they pull the other up.

Five human-like cases, all of which failed before the rules were loosened: the helper right at the edge, hanging over it, hanging far over it, the climber walking into the wall as it jumps, and the climber 12 px from the wall. In each the climber ends up on the edge tile and the helper has made room.

Browser checks, with real key presses: player 2 standing right at the edge of The Wall held ↓ (the rope appeared), player 1 jumped against the wall with W, player 2 stepped back from x 452 to 480 and player 1 was lifted onto the ledge at (448, 320). Screenshots confirmed the hanging rope and the lift rope.

### History

The first version demanded the helper stand exactly one square back from the edge and the climber within 8 px of the wall. In play nobody stood there: people walk right up to the edge, or over it, and the pull-up silently did nothing. It now accepts where people actually stand, and the rope shows when it will work.

### Known limitations

- **One wall face at a time:** the helper reaches down on whichever side its partner is on. There is no pulling up through a hole in a floor.

## Square sizes (US-2.5)

In the lobby the pair picks **same size** (both squares regular: the game exactly as tuned above), **P1 big, P2 small**, or **P1 small, P2 big**. The choice holds for every level. The big square carries better; the small square jumps better. So who goes on top is a real choice.

### Rules

- **Sizes** are profiles in `SIZES` (`src/config.js`), and the choices are in `SIZE_MODES`. Each player gets its own movement and jump settings, derived from `MOVEMENT` and `JUMP` (`sizeMovementParams` and `sizeJumpParams` in `src/gameplay/sizes.js`), so live tuning still applies.
- **No bigger than a tile:** 1-tile tunnels must fit every square. So the big square keeps the regular 32 px collider, and the small square is 24 px. It is drawn smaller, in the lobby as well as in the game.
- **One gravity:** a higher jump is a faster take-off with a longer time to the top (height × k, time to apex × √k). Both squares fall alike, so a stack falls together.
- **Carrying** uses the carrier's settings: its speed while carrying, its carry hop, and how hard it rocks its rider (`wobbleScale` scales the lean kick in `updateWobble`).
- **Spawns and respawns** stand the square centred on its tile's floor (`placeOnTile`). In a stacked start, the top square stands right on its partner (`spawnPositions`).

| | Regular (same size) | Big | Small |
|---|---|---|---|
| Square | 32 px | 32 px | 24 px |
| Top speed | 256 px/s | 256 px/s | 282 px/s |
| Jump | 80 px: a 2-tile wall | 80 px | 100 px: a 3-tile ledge alone |
| Boosted off the partner (feet above the floor) | 152 px: a 4-tile wall | 144 px off a small square: a 4-tile wall | 182 px off a big square: a 5-tile wall |
| Speed while carrying | 192 px/s | 256 px/s: not slowed down | 169 px/s |
| Carry hop | 48 px | 60 px | 45 px |
| Carrying over a 1-tile spike | no: above it for 49 px of travel, 64 needed | yes: 78 px | no: 34 px |
| Rider's lean when the carrier stops | × 1 | × 0.6 | × 1.4 |

Pull-ups work either way round, up to a 4-tile wall, as before.

### Checks

`test/sizes.test.js` measures these in the real physics. Same size gives the original settings exactly, and all sizes share one gravity. The small square jumps 100 px and the big one 80. The test also checks the top speeds and the carrying speeds, and the carry hops: both carriers keep their rider aboard over a 1-tile step. It checks the boosts (small on big clears 5 tiles, big on small 4), that a big carrier rocks its rider less, that pull-ups work both ways round, centred spawns, and the remembered lobby choice. `test/sizeLevels.test.js` plays every level's solution with each size choice, and checks what levels 31-33 are built on (docs/levels.md).

Browser checks, with real key presses: in the lobby, D cycled the choice forward and A back. The squares were redrawn at their sizes with `P1 · small` / `P2 · big` headers, and the choice was still there after a reload. In a level, the small square was drawn smaller and stood on the floor, and its label read `(small)`. The solutions of levels 31-33, recorded in Node with each size choice and replayed as key presses, completed on exactly the same step in the browser.

### Known limitations

- **Not playtested.** The values make the level rules above clean (3-tile ledge, 5-tile wall, a spike carried over), but whether they feel fair needs people playing. The big square's carried hop over a spike works from a takeoff window about 25 px wide (about 6 frames), so it takes some practice.

## Tuning

These values were chosen to meet the targets above, but they haven't been playtested by people yet. To tune while playing:

1. Run the game (`npm run dev`) and open the browser console.
2. Change values, for example `stack.MOVEMENT.maxSpeed = 300`, `stack.MOVEMENT.stopTime = 0.12` or `stack.JUMP.height = 96`. Changes apply on the next physics step.
3. Press `` ` `` to open the debug overlay. Its `move:` line shows the measured movement times and stopping distance, and its `jump:` line shows gravity and take-off speed, for the current values.
4. Copy the values you like into `MOVEMENT` or `JUMP` in `src/config.js`, and run `npm test` to check the targets. Reloading the page discards console changes.

Invalid values (for example a negative time) are ignored with a console warning, and the last valid settings stay in use.

## Known limitations

- **Not playtested.** The boost, carrying penalties and the no-coyote rule were chosen to keep the level-design steps above clean. Whether they feel good needs people playing; all of them can be tuned live (`stack.JUMP.partnerBoost`, `stack.JUMP.carryJumpScale`, `stack.MOVEMENT.carrySpeedScale`). The same goes for the wobble (US-2.4, `stack.WOBBLE`): its targets are measured, but whether shaking feels like a fair risk needs people playing (T-2.4.5).
