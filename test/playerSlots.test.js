import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PlayerSlots } from '../src/input/PlayerSlots.js';

const dev = (id) => ({ id });

test('has two empty slots by default', () => {
  const slots = new PlayerSlots();
  assert.equal(slots.count, 2);
  assert.equal(slots.deviceFor(0), null);
  assert.equal(slots.deviceFor(1), null);
  assert.equal(slots.freeSlot(), 0);
});

test('assigns devices to slots and looks them up both ways', () => {
  const slots = new PlayerSlots();
  const a = dev('keyboard:left');
  const b = dev('gamepad:0');
  slots.assign(0, a);
  slots.assign(1, b);
  assert.equal(slots.deviceFor(0), a);
  assert.equal(slots.deviceFor(1), b);
  assert.equal(slots.slotOf('gamepad:0'), 1);
  assert.equal(slots.slotOf('gamepad:9'), -1);
  assert.equal(slots.isAssigned('keyboard:left'), true);
  assert.equal(slots.freeSlot(), -1);
});

test('a device moves instead of being in two slots', () => {
  const slots = new PlayerSlots();
  const a = dev('gamepad:0');
  slots.assign(0, a);
  slots.assign(1, a);
  assert.equal(slots.deviceFor(0), null);
  assert.equal(slots.deviceFor(1), a);
});

test('assigning to an occupied slot replaces its device', () => {
  const slots = new PlayerSlots();
  slots.assign(0, dev('keyboard:left'));
  slots.assign(0, dev('gamepad:0'));
  assert.equal(slots.deviceFor(0).id, 'gamepad:0');
  assert.equal(slots.isAssigned('keyboard:left'), false);
});

test('unassign frees a slot', () => {
  const slots = new PlayerSlots();
  slots.assign(0, dev('a'));
  slots.assign(1, dev('b'));
  slots.unassign(0);
  assert.equal(slots.freeSlot(), 0);
});

test('rejects slots that do not exist', () => {
  const slots = new PlayerSlots();
  assert.throws(() => slots.assign(2, dev('a')), RangeError);
  assert.throws(() => slots.deviceFor(-1), RangeError);
});
