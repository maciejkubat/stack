import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hexToRgb,
  cssColor,
  relativeLuminance,
  contrastRatio,
  toOklab,
  oklabDistance,
  simulateCvd,
  worstCaseDistance,
  CVD_TYPES,
} from '../src/render/color.js';

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('hexToRgb and cssColor', () => {
  assert.deepEqual(hexToRgb(0x12abef), [0x12, 0xab, 0xef]);
  assert.equal(cssColor(0x00ff0a), '#00ff0a');
});

test('relative luminance of black, white and primaries (WCAG reference values)', () => {
  close(relativeLuminance(0x000000), 0);
  close(relativeLuminance(0xffffff), 1);
  close(relativeLuminance(0xff0000), 0.2126);
  close(relativeLuminance(0x00ff00), 0.7152);
  close(relativeLuminance(0x0000ff), 0.0722);
});

test('contrast ratio matches WCAG reference values', () => {
  close(contrastRatio(0x000000, 0xffffff), 21);
  close(contrastRatio(0xffffff, 0x000000), 21);
  close(contrastRatio(0x777777, 0xffffff), 4.48, 0.01);
  close(contrastRatio(0x123456, 0x123456), 1);
});

test('OKLab of white is L=1 and neutral', () => {
  const [L, a, b] = toOklab(0xffffff);
  close(L, 1);
  close(a, 0);
  close(b, 0);
  close(oklabDistance(0x000000, 0xffffff), 1);
});

test('CVD simulation keeps grays gray', () => {
  for (const type of CVD_TYPES) {
    assert.equal(simulateCvd(0xffffff, type), 0xffffff);
    assert.equal(simulateCvd(0x000000, type), 0x000000);
    const gray = hexToRgb(simulateCvd(0x808080, type));
    assert.ok(Math.max(...gray) - Math.min(...gray) <= 1, `${type}: ${gray}`);
  }
});

test('red and green are nearly identical with deuteranopia but not normally', () => {
  const red = 0xcc3333;
  const green = 0x669933;
  assert.ok(oklabDistance(red, green) > 0.15);
  const d = oklabDistance(simulateCvd(red, 'deuteranopia'), simulateCvd(green, 'deuteranopia'));
  assert.ok(d < 0.08, `expected red/green to collapse, got ${d}`);
  assert.ok(worstCaseDistance(red, green) <= d);
});

test('unknown CVD type throws', () => {
  assert.throws(() => simulateCvd(0xffffff, 'nope'));
});
