// US-4.6: level select grid, locked/unlocked states and launching.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LevelSelect, SELECT_COLUMNS } from '../src/levels/LevelSelect.js';
import { ProgressStore } from '../src/levels/ProgressStore.js';
import { InputManager } from '../src/input/InputManager.js';
import { KeyboardState } from '../src/input/KeyboardDevice.js';
import { neutralSample } from '../src/input/actions.js';

const ORDER = ['01-move', '02-stack', '03-carry', '04-dismount', '05-swap', '06-spikes'];

function make() {
  const progress = new ProgressStore(ORDER);
  const select = new LevelSelect(ORDER, progress);
  return { progress, select };
}

test('T-4.6.1: a grid of all levels in order, with locked/unlocked/completed states', () => {
  const { progress, select } = make();
  assert.equal(SELECT_COLUMNS, 5);
  assert.equal(select.count, 6);
  assert.equal(select.rows, 2);
  assert.equal(select.cells.length, 6);
  assert.deepEqual(
    select.cells.map((c) => [c.index, c.row, c.col, c.unlocked, c.completed]),
    [
      [0, 0, 0, true, false],
      [1, 0, 1, false, false],
      [2, 0, 2, false, false],
      [3, 0, 3, false, false],
      [4, 0, 4, false, false],
      [5, 1, 0, false, false],
    ],
  );
  progress.complete('01-move');
  assert.equal(select.isCompleted(0), true);
  assert.equal(select.isUnlocked(1), true);
  assert.equal(select.isUnlocked(2), false);
  assert.equal(select.cells[0].completed, true);
  assert.equal(select.cells[1].unlocked, true);
});

test('T-4.6.1: starts on the saved current level and can select any valid cell', () => {
  const progress = new ProgressStore(ORDER);
  progress.complete('01-move');
  const select = new LevelSelect(ORDER, progress);
  assert.equal(select.selectedName, '02-stack');
  assert.equal(select.selectedIndex, 1);
  assert.equal(select.select(4), true);
  assert.equal(select.selectedName, '05-swap');
  assert.equal(select.select(99), false);
  assert.equal(select.select(-1), false);
  assert.equal(select.selectedName, '05-swap');
  assert.equal(new LevelSelect(ORDER, progress, { selected: '04-dismount' }).selectedName, '04-dismount');
  assert.equal(new LevelSelect(ORDER, progress, { selected: 'nope' }).selectedName, '02-stack');
});

test('T-4.6.1: horizontal moves wrap through the list; vertical moves stay in a column', () => {
  const { select } = make();
  assert.equal(select.move(-1), 5, 'left from the first wraps to the last');
  assert.equal(select.move(1), 0, 'right from the last wraps to the first');
  assert.equal(select.move(1), 1);
  assert.equal(select.move(0, 1), 1, 'no cell below in that column');
  select.select(0);
  assert.equal(select.move(0, 1), 5, 'down keeps the column');
  assert.equal(select.move(0, 1), 5, 'down clamps on the last row');
  assert.equal(select.move(0, -1), 0, 'up returns to row 0');
  assert.equal(select.move(0, -1), 0, 'up at the top row clamps');
});

test('T-4.6.2: locked levels can be looked at but not launched; unlocked levels launch', () => {
  const { progress, select } = make();
  select.select(1);
  assert.equal(select.canPlay(), false);
  assert.equal(select.play(), null);
  select.select(0);
  assert.equal(select.canPlay(), true);
  assert.equal(select.play(), '01-move');
  progress.complete('01-move');
  select.select(1);
  assert.equal(select.play(), '02-stack');
});

test('T-4.6.2: launching from the grid fills missing player slots without replacing assigned devices', () => {
  const input = new InputManager({ keyboard: new KeyboardState(), getGamepads: () => [] });
  const pad = { id: 'gamepad:0', connected: true, label: 'Pad', sample: () => neutralSample() };
  input.assign(0, pad);
  input.fillFreeSlotsWithKeyboard();
  assert.equal(input.slots.deviceFor(0), pad, 'the gamepad slot is kept');
  assert.match(input.slots.deviceFor(1).id, /^keyboard:/, 'the empty slot gets a free keyboard half');

  const fresh = new InputManager({ keyboard: new KeyboardState(), getGamepads: () => [] });
  fresh.fillFreeSlotsWithKeyboard();
  assert.deepEqual(fresh.slots.devices.map((d) => d.id), ['keyboard:left', 'keyboard:right']);
});

// Pagination: 15 levels per page (5 × 3).
const MANY = Array.from({ length: 32 }, (_, i) => `level-${String(i + 1).padStart(2, '0')}`);

test('pages: 15 levels a page; the page shown is the one holding the selection', () => {
  const select = new LevelSelect(MANY, new ProgressStore(MANY));
  assert.equal(select.pageSize, 15);
  assert.equal(select.pageCount, 3);
  assert.equal(select.page, 0);
  assert.deepEqual(select.pageIndices(), Array.from({ length: 15 }, (_, i) => i));
  assert.deepEqual(select.pageIndices(2), [30, 31], 'the last page is shorter');
  select.select(17);
  assert.equal(select.page, 1);
  assert.deepEqual(select.cells[17], { ...select.cells[17], page: 1, row: 0, col: 2 });
  assert.equal(select.rows, 3);
  select.select(31);
  assert.equal(select.rows, 1, 'rows used on the short last page');
});

test('pages: right from the last level of a page goes on to the next page, and back', () => {
  const select = new LevelSelect(MANY, new ProgressStore(MANY));
  select.select(14);
  assert.equal(select.move(1), 15);
  assert.equal(select.page, 1);
  assert.equal(select.move(-1), 14);
  assert.equal(select.page, 0);
  select.select(0);
  assert.equal(select.move(-1), 31, 'wraps to the very last level');
  assert.equal(select.page, 2);
});

test('pages: changing page keeps the place on the grid, wraps, and clamps on a short page', () => {
  const select = new LevelSelect(MANY, new ProgressStore(MANY));
  select.select(7);
  assert.equal(select.changePage(1), 22);
  assert.equal(select.changePage(1), 31, 'only two levels on the last page: the last one');
  assert.equal(select.changePage(1), 1, 'wraps back to the first page');
  assert.equal(select.changePage(-1), 31);
  const single = new LevelSelect(ORDER, new ProgressStore(ORDER));
  assert.equal(single.changePage(1), single.selectedIndex, 'one page: nothing to change');
});

test('pages: up and down stay on the page', () => {
  const select = new LevelSelect(MANY, new ProgressStore(MANY));
  select.select(17); // page 1, row 0, col 2
  assert.equal(select.move(0, 1), 22);
  assert.equal(select.move(0, 1), 27);
  assert.equal(select.move(0, 1), 27, 'clamps at the page bottom, not on to the next page');
  assert.equal(select.move(0, -1), 22);
  assert.equal(select.move(0, -1), 17);
  assert.equal(select.move(0, -1), 17, 'clamps at the page top');
  select.select(30); // last page, one row
  assert.equal(select.move(0, 1), 30);
});
