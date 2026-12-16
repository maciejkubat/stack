// Checks every palette against the US-5.1 criteria (see docs/palette.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTES } from '../src/config.js';
import { cssColor } from '../src/render/color.js';
import { measurePalette } from '../src/render/paletteCriteria.js';

const ROLES = ['background', 'terrain', 'exit', 'text'];

test('there are several palettes with unique names', () => {
  assert.ok(PALETTES.length >= 2);
  const names = PALETTES.map((p) => p.name);
  assert.equal(new Set(names).size, names.length, `duplicate names in ${names}`);
});

for (const palette of PALETTES) {
  test(`${palette.name}: defines every role and exactly two player colors`, () => {
    assert.equal(typeof palette.name, 'string');
    for (const role of ROLES) {
      assert.ok(Number.isInteger(palette[role]), `${palette.name} has no ${role} color`);
    }
    assert.equal(palette.players.length, 2);
    assert.ok(palette.players.every(Number.isInteger));
  });

  test(`${palette.name}: meets every contrast and color-blindness criterion`, () => {
    const failures = measurePalette(palette)
      .filter((m) => !m.pass)
      .map((m) => `${m.name}: ${m.value.toFixed(3)} < ${m.min}`);
    assert.deepEqual(failures, []);
  });
}

test('the page background matches the default palette', () => {
  const { background } = PALETTES[0];
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(
    html.includes(`background: ${cssColor(background)}`),
    `index.html should use background: ${cssColor(background)}`,
  );
});

test('game code uses no colors outside the palettes', () => {
  // Debug drawing is exempt: it is not part of the game's look.
  const srcDir = fileURLToPath(new URL('../src/', import.meta.url));
  const allowed = new Set(['config.js']);
  const offenders = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const rel = relative(srcDir, path).replaceAll('\\', '/');
      if (statSync(path).isDirectory()) {
        if (rel !== 'debug') walk(path);
      } else if (rel.endsWith('.js') && !allowed.has(rel)) {
        const matches = readFileSync(path, 'utf8').match(/0x[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{6}\b/g);
        if (matches) offenders.push(`${rel}: ${matches.join(', ')}`);
      }
    }
  };
  walk(srcDir);
  assert.deepEqual(offenders, []);
});
