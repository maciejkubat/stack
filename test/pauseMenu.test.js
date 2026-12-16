// US-6.2: pause menu rules — openable by either player, Resume/Restart/Quit,
// navigation with press edges, pause closes it again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PAUSE_OPTIONS,
  closePause,
  createPauseMenu,
  openPause,
  selectedOption,
  updatePauseMenu,
} from '../src/gameplay/pauseMenu.js';
import { ActionState, neutralSample } from '../src/input/actions.js';

const act = ({ x = 0, pause = false, jump = false } = {}) => ({
  moveX: x,
  pause: { pressed: pause },
  jump: { pressed: jump },
});

test('T-6.2.1: the menu has Resume, Restart and Quit and starts closed', () => {
  assert.deepEqual(
    PAUSE_OPTIONS.map((o) => o.id),
    ['resume', 'restart', 'quit'],
  );
  const menu = createPauseMenu();
  assert.equal(menu.active, false);
  assert.equal(selectedOption(menu).id, 'resume');
  assert.equal(updatePauseMenu(menu, [act(), act()]), null);
  assert.equal(menu.active, false);
});

test('T-6.2.1: either player can open the pause menu', () => {
  for (const player of [0, 1]) {
    const menu = createPauseMenu(2);
    const actions = [act(), act()];
    actions[player] = act({ pause: true });
    assert.equal(updatePauseMenu(menu, actions), 'opened');
    assert.equal(menu.active, true);
    assert.equal(menu.index, 0);
  }
});

test('T-6.2.1: left/right moves the selection with wrap-around, only on press edges', () => {
  const menu = createPauseMenu();
  updatePauseMenu(menu, [act({ pause: true }), act()]);
  assert.equal(menu.index, 0);
  // Holding right moves once, not every poll.
  assert.equal(updatePauseMenu(menu, [act({ x: 1 }), act()]), null);
  assert.equal(menu.index, 1);
  updatePauseMenu(menu, [act({ x: 1 }), act()]);
  assert.equal(menu.index, 1);
  // Release and press again moves on.
  updatePauseMenu(menu, [act({ x: 0 }), act()]);
  updatePauseMenu(menu, [act({ x: 1 }), act()]);
  assert.equal(menu.index, 2);
  assert.equal(selectedOption(menu).id, 'quit');
  // Wraps to Resume.
  updatePauseMenu(menu, [act({ x: 0 }), act()]);
  updatePauseMenu(menu, [act({ x: 1 }), act()]);
  assert.equal(menu.index, 0);
  // Left from Resume wraps to Quit.
  updatePauseMenu(menu, [act({ x: 0 }), act()]);
  updatePauseMenu(menu, [act({ x: -1 }), act()]);
  assert.equal(menu.index, 2);
});

test('T-6.2.1: jump confirms the highlighted option and closes the menu', () => {
  const menu = createPauseMenu();
  updatePauseMenu(menu, [act({ pause: true }), act()]);
  assert.equal(updatePauseMenu(menu, [act({ jump: true }), act()]), 'resume');
  assert.equal(menu.active, false);

  updatePauseMenu(menu, [act(), act({ pause: true })]);
  updatePauseMenu(menu, [act({ x: 1 }), act()]);
  assert.equal(updatePauseMenu(menu, [act({ jump: true }), act()]), 'restart');

  updatePauseMenu(menu, [act(), act({ pause: true })]);
  updatePauseMenu(menu, [act({ x: -1 }), act()]);
  assert.equal(updatePauseMenu(menu, [act({ jump: true }), act()]), 'quit');
});

test('T-6.2.1: pressing pause again while open resumes; reopening resets to Resume', () => {
  const menu = createPauseMenu();
  updatePauseMenu(menu, [act({ pause: true }), act()]);
  updatePauseMenu(menu, [act({ x: 1 }), act()]);
  assert.equal(menu.index, 1);
  assert.equal(updatePauseMenu(menu, [act({ pause: true }), act()]), 'resume');
  assert.equal(menu.active, false);
  openPause(menu);
  assert.equal(menu.index, 0);
  closePause(menu);
  assert.equal(menu.active, false);
});

test('T-6.2.1: a direction held while opening does not move the selection', () => {
  const menu = createPauseMenu();
  // Player 2 pauses while player 1 already holds right.
  assert.equal(updatePauseMenu(menu, [act({ x: 1 }), act({ pause: true })]), 'opened');
  assert.equal(menu.index, 0);
  updatePauseMenu(menu, [act({ x: 1 }), act()]);
  assert.equal(menu.index, 0, 'held direction does not advance');
  updatePauseMenu(menu, [act({ x: 0 }), act()]);
  updatePauseMenu(menu, [act({ x: 1 }), act()]);
  assert.equal(menu.index, 1, 'a fresh press moves');
});

test('T-6.2.1: works with real ActionState edges (held jump does not confirm twice)', () => {
  const menu = createPauseMenu();
  const a = [new ActionState(), new ActionState()];
  a[1].update({ ...neutralSample(), pause: true });
  assert.equal(updatePauseMenu(menu, a), 'opened');
  a[1].update({ ...neutralSample() });
  assert.equal(updatePauseMenu(menu, a), null);
  a[0].update({ ...neutralSample(), jump: true });
  assert.equal(updatePauseMenu(menu, a), 'resume');
  a[0].update({ ...neutralSample(), jump: true });
  assert.equal(updatePauseMenu(menu, a), null, 'a held jump edge does not fire again');
});
