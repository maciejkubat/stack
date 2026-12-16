# Stack: User Stories

Stack is a minimalist 2D couch co-op game for two players. Each player is a square. One square can stand on the other: the top square jumps higher, and the bottom square carries its partner. The pair must get through gaps and ledges, swapping who is on top as each level demands.

**Player count:** exactly two players, on one screen. Single player and three or more players are out of scope. With two squares, a stack is always one square on top of the other, so the core decision is *who goes on top, and when*.

Priorities: **P0** = needed for a playable prototype, **P1** = needed for a complete game, **P2** = polish.

---

## Epic 1: Core Movement

### US-1.1 Move my square (P0)
As a player, I want to move my square left and right so that I can navigate the level.
- Acceptance criteria:
  - Movement uses one analog stick, the d-pad, or my half of the keyboard.
  - Acceleration and deceleration feel responsive, with no floaty sliding.
  - Squares collide with walls and floors.

### US-1.2 Jump (P0)
As a player, I want to jump with a single button so that I can reach ledges.
- Acceptance criteria:
  - Jump height varies with how long the button is held.
  - A short grace period after leaving a ledge still allows a jump (coyote time).
  - A jump pressed just before landing still triggers (input buffering).

### US-1.3 Land on my partner (P0)
As a player, I want to land on top of my partner so that we can form a stack.
- Acceptance criteria:
  - A square standing on its partner counts as grounded.
  - The top square moves with the bottom one when it walks.
  - The squares cannot overlap or clip through each other.

---

## Epic 2: Stacking Mechanics

### US-2.1 Top square jumps higher (P0)
As the player on top, I want a boosted jump so that stacking is rewarded.
- Acceptance criteria:
  - Jumping off my partner uses a boosted jump, set by one multiplier in config.
  - A jump from the top is visibly higher than a jump from the ground.

### US-2.2 Bottom square carries its partner (P0)
As the bottom player, I want to carry my partner so that we can cross terrain together.
- Acceptance criteria:
  - The bottom square moves slower while carrying.
  - The bottom square has a reduced jump while carrying.
  - The top square stays on while the bottom player moves normally.

### US-2.3 Dismount (P0)
As the top player, I want to step off or drop down so that we can swap roles.
- Acceptance criteria:
  - Pressing down plus jump drops off the partner, or walking moves off the side.
  - Dismounting does not disturb the bottom square.

### US-2.6 Pull up (P0)
As a player on top of a wall, I want to pull my partner up after me so that we can both get past obstacles that need a stack.
- Acceptance criteria:
  - Standing near the top edge of a wall and holding down reaches down. If my partner jumps against the wall just below me, they are lifted up onto the ledge beside me.
  - Pulling up reaches exactly as high as the boosted jump: walls the top player can get over with a stack, the partner can be pulled up.
  - The lift never moves a square into terrain or into its partner.

(Added while authoring the test levels for US-4.2: with only the boost, a wall or gap that needs a stack can get just one player across, because the second player is left alone with no one to stand on.)

### US-2.4 Stack stability (P1)
As a player, I want the stack to wobble when the bottom square moves sharply so that stacking has risk.
- Acceptance criteria:
  - The top square tilts slightly when the bottom square accelerates or stops sharply.
  - The top square falls off if the lean passes a threshold.
  - Wobble is readable and fair, with a visual cue before falling off.

### US-2.5 Differentiated square sizes (P2)
As a pair, we want our squares to be different sizes so that who goes on top is a meaningful choice.
- Acceptance criteria:
  - The larger square carries better. The smaller square jumps better.
  - Size is visible and consistent across levels.

---

## Epic 3: Local Multiplayer

### US-3.1 Join the game (P0)
As a player, I want to join by pressing a button on my controller or my half of the keyboard so that setup is fast.
- Acceptance criteria:
  - Exactly two players, each on a gamepad or one half of a shared keyboard.
  - Each player has a distinct color and shape marker for accessibility.
  - The game starts when both players have joined. Either player can leave before it starts.

### US-3.2 Shared keyboard (P0)
As a pair without gamepads, we want to share one keyboard so that we can play right away.
- Acceptance criteria:
  - Two separate key layouts on one keyboard (left side and right side), with no overlapping keys.
  - Both players can press keys at the same time without inputs being lost.
  - Gamepad and keyboard players can be mixed.

### US-3.3 Levels need both players (P1)
As a pair, we want every level to need both of us so that neither player is a passenger.
- Acceptance criteria:
  - No level can be finished by one player while the other waits.
  - Later levels require swapping who is on top at least once.

### US-3.4 Controller disconnect (P2)
As a player, I want the game to pause if a controller disconnects so that my partner isn't left playing alone.
- Acceptance criteria:
  - A disconnect pauses the game and shows which player needs to reconnect.
  - Reconnecting the same or another device resumes the game for that player.

---

## Epic 4: Levels and Goals

### US-4.1 Reach the exit together (P0)
As a pair, we want to win by getting both squares to the exit so that cooperation is required.
- Acceptance criteria:
  - The level is completed only when both squares are inside the exit zone.
  - The exit zone shows progress, such as "1 of 2 in."

### US-4.2 Gaps and ledges (P0)
As a designer, I want terrain that needs stacking in different ways so that each level poses a puzzle.
- Acceptance criteria:
  - Levels include walls too high to jump, gaps too wide to cross, and low ceilings.
  - Level layouts are defined in data files (such as tilemaps), not hardcoded.

### US-4.3 Level progression (P1)
As a pair, we want a sequence of levels that gets harder so that there is a sense of progress.
- Acceptance criteria:
  - At least 15 levels.
  - Early levels teach one idea each: stacking, carrying, dismounting, swapping, wobble.
  - Progress is saved between sessions.

### US-4.4 Restart and checkpoints (P0)
As a pair, we want a quick restart so that failure is cheap.
- Acceptance criteria:
  - Either player can hold a button to restart, and the level resets in under one second.
  - Falling into a pit respawns the square at the last checkpoint, or resets the level.

### US-4.5 Hazards (P1)
As a designer, I want simple hazards so that the pair has to plan its route.
- Acceptance criteria:
  - Spikes, moving platforms, and buttons or doors.
  - Buttons that need a square standing on them to hold a door open, which splits the pair.

### US-4.6 Level select (P1)
As a pair, we want to choose any unlocked level so that we can replay favorites.

---

## Epic 5: Presentation (Minimalist)

### US-5.1 Minimal visual style (P0)
As a player, I want a clean, flat look so that the stacking is easy to read.
- Acceptance criteria:
  - Flat colors, no textures, a limited palette.
  - The two squares are clearly distinguishable from each other and from the terrain.

### US-5.2 Feedback (P1)
As a player, I want subtle feedback for landing, stacking, and jumping so that the game feels good.
- Acceptance criteria:
  - Small squash-and-stretch on jump and land.
  - A soft sound on stacking and a different one on falling off.
  - Light screen shake on falling off only.

### US-5.3 Camera (P0)
As a pair, we want one shared camera that keeps both squares in view so that neither of us gets lost.
- Acceptance criteria:
  - The camera zooms and pans to frame both squares.
  - Levels fit within a limit that keeps squares readable.

### US-5.4 Audio (P2)
As a player, I want a quiet ambient soundtrack that reacts to the stack so that the game feels cohesive.
- Acceptance criteria:
  - Each player has their own musical layer, and the layers harmonize when the squares are stacked.

### US-5.5 Accessibility (P1)
As a player with color vision deficiency, I want the two players distinguished by more than color.
- Acceptance criteria:
  - Each square has a unique pattern or icon.
  - The controls are remappable.

### US-5.6 Palette choice (P2)
As a pair, we want to switch between color palettes so that the game suits our taste, screen, and room lighting.
- Acceptance criteria:
  - Several palettes, including at least one light palette.
  - Clicking the palette label or pressing a key cycles to the next palette, and the game recolors immediately.
  - The choice is remembered between sessions.
  - Every palette meets the same contrast and color-blindness criteria as the default (see [palette.md](palette.md)).

---

## Epic 6: Menus and Flow

### US-6.1 Title and lobby (P0)
As a player, I want a simple title screen and lobby so that we can start quickly.
- Acceptance criteria:
  - From launch to the first level takes at most three button presses.

### US-6.2 Pause (P1)
As a player, I want to pause the game so that we can take a break.
- Acceptance criteria:
  - Either player can pause. Options are resume, restart, and quit.

### US-6.3 Level complete screen (P1)
As a pair, we want a short summary after each level so that we get a sense of accomplishment.
- Acceptance criteria:
  - Shows time taken and the number of restarts, then goes to the next level.

---

## Epic 7: Technical

### US-7.1 Deterministic physics (P0)
As a developer, I want a fixed-timestep physics loop so that stacking behaves identically on every machine.

### US-7.2 Input abstraction (P0)
As a developer, I want an input layer that maps gamepads and keyboard halves to the two players' actions so that either device works for either player.

### US-7.3 Level format and editor workflow (P1)
As a developer, I want levels stored as simple text or JSON tilemaps so that new levels are quick to author.

### US-7.4 Build and distribution (P2)
As a developer, I want a one-command build for desktop (and optionally web) so that sharing with friends is easy.

---

## Suggested Build Order

1. **Prototype (P0):** US-1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.6, 3.1, 3.2, 4.1, 4.2, 4.4, 5.1, 5.3, 6.1, 7.1, 7.2.
2. **Complete game (P1):** stack stability, levels that need both players, hazards, level progression, pause, accessibility.
3. **Polish (P2):** size variants, controller disconnect handling, audio layering, palette choice, builds.
