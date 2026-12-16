// T-3.1.2: each player has a distinct color and marker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALETTES, PLAYER_MARKERS } from '../src/config.js';
import { drawMarker } from '../src/render/markers.js';
import { contrastRatio } from '../src/render/color.js';

test('two players, two different marker shapes', () => {
  assert.equal(PLAYER_MARKERS.length, 2);
  assert.notEqual(PLAYER_MARKERS[0], PLAYER_MARKERS[1]);
});

test('each marker draws its shape (a stand-in for Phaser graphics records the calls)', () => {
  const calls = [];
  const g = {
    fillStyle: (c) => calls.push(['fillStyle', c]),
    fillCircle: (...a) => calls.push(['fillCircle', ...a]),
    fillTriangle: (...a) => calls.push(['fillTriangle', ...a]),
  };
  drawMarker(g, 0, 100, 50, 20, 0x112233);
  drawMarker(g, 1, 100, 50, 20, 0x445566);
  assert.deepEqual(calls, [
    ['fillStyle', 0x112233],
    ['fillCircle', 100, 50, 10],
    ['fillStyle', 0x445566],
    ['fillTriangle', 100, 40, 110, 60, 90, 60],
  ]);
});

test('markers are readable in every palette: player color on background, and background cut into a player square', () => {
  for (const p of PALETTES) {
    for (const color of p.players) {
      assert.ok(contrastRatio(color, p.background) >= 3, `${p.name}: marker contrast`);
    }
  }
});
