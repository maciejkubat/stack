// Prints every palette's measurements as Markdown (npm run palette).
// Use it when changing or adding a palette; test/palette.test.js enforces the
// same criteria.
import { PALETTES } from '../src/config.js';
import { contrastRatio, cssColor } from '../src/render/color.js';
import { measurePalette } from '../src/render/paletteCriteria.js';

const hex = (c) => `\`${cssColor(c)}\``;
const format = (m) => (m.kind === 'contrast' ? `${m.value.toFixed(2)}:1` : m.value.toFixed(3));
const formatMin = (m) => (m.kind === 'contrast' ? `${m.min}:1` : `${m.min}`);

console.log('| Palette | Background | Terrain | Player 1 | Player 2 | Exit | UI text |');
console.log('|---|---|---|---|---|---|---|');
for (const p of PALETTES) {
  console.log(
    `| ${p.name} | ${hex(p.background)} | ${hex(p.terrain)} | ${hex(p.players[0])} | ` +
      `${hex(p.players[1])} | ${hex(p.exit)} | ${hex(p.text)} |`,
  );
}

console.log('');
console.log(`| Criterion | Minimum | ${PALETTES.map((p) => p.name).join(' | ')} |`);
console.log(`|---|---|${PALETTES.map(() => '---|').join('')}`);
const measured = PALETTES.map(measurePalette);
measured[0].forEach((row, i) => {
  const cells = measured.map((ms) => `${format(ms[i])}${ms[i].pass ? '' : ' **FAIL**'}`);
  console.log(`| ${row.name} | ${formatMin(row)} | ${cells.join(' | ')} |`);
});
const brightness = PALETTES.map((p) => `${contrastRatio(p.players[0], p.players[1]).toFixed(2)}:1`);
console.log(`| Player 1 / player 2 (brightness only) | none | ${brightness.join(' | ')} |`);
