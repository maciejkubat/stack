// Color math for checking the palette: WCAG contrast, perceptual distance
// (OKLab), and color vision deficiency simulation. Colors are 0xRRGGBB numbers.
//
// Pure JS (no Phaser) so it can be unit tested in Node.

export function hexToRgb(color) {
  return [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];
}

/** 0xRRGGBB -> '#rrggbb', for Phaser text styles and CSS. */
export function cssColor(color) {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function channelToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearToChannel(v) {
  const x = Math.min(1, Math.max(0, v));
  const c = x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
  return Math.round(c * 255);
}

export function toLinearRgb(color) {
  return hexToRgb(color).map(channelToLinear);
}

function fromLinearRgb([r, g, b]) {
  return (linearToChannel(r) << 16) | (linearToChannel(g) << 8) | linearToChannel(b);
}

/** WCAG 2 relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(color) {
  const [r, g, b] = toLinearRgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio, 1 to 21. */
export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** OKLab [L, a, b] (Björn Ottosson, 2020). */
export function toOklab(color) {
  const [r, g, b] = toLinearRgb(color);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/**
 * Perceptual distance in OKLab. About 0.02 is just noticeable; 0.1 and up
 * is clearly different at a glance.
 */
export function oklabDistance(a, b) {
  const p = toOklab(a);
  const q = toOklab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// Machado, Oliveira & Fernandes (2009), severity 1.0, applied to linear RGB.
const CVD_MATRICES = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

export const CVD_TYPES = Object.freeze(Object.keys(CVD_MATRICES));

/** How `color` looks with the given color vision deficiency. */
export function simulateCvd(color, type) {
  const m = CVD_MATRICES[type];
  if (!m) throw new Error(`Unknown color vision deficiency: ${type}`);
  const v = toLinearRgb(color);
  return fromLinearRgb(m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]));
}

/** Smallest OKLab distance between two colors across normal vision and every CVD type. */
export function worstCaseDistance(a, b) {
  let min = oklabDistance(a, b);
  for (const type of CVD_TYPES) {
    min = Math.min(min, oklabDistance(simulateCvd(a, type), simulateCvd(b, type)));
  }
  return min;
}
