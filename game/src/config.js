// Aurora Mail Run — shared constants: palette, course layout and flight tuning.
// A night mail flight over a snowy fjord: thread eight glowing delivery rings
// strung along the water, keep fuel and hull in hand, then put the plane down
// gently on the ice runway beyond the last village.

export const TITLE = 'Aurora Mail Run';
export const SUBTITLE = 'Night courier over the fjord';

export const PALETTE = {
  skyTop: '#070d24',
  skyMid: '#12264d',
  horizon: '#2c4a73',
  auroraA: 'rgba(64,255,178,',
  auroraB: 'rgba(64,196,255,',
  auroraC: 'rgba(178,102,255,',
  moon: '#f4ecd8',
  waterDeep: [9, 28, 56],
  waterShine: [28, 76, 112],
  ice: [138, 168, 204],
  snow: [178, 200, 230],
  snowShade: [104, 132, 176],
  rock: [52, 62, 86],
  pine: [22, 58, 52],
  shore: [104, 128, 160],
  ringNext: '#ffd166',
  ringDone: '#52ffa8',
  ringWait: '#7fd4ff',
  amber: '#ffb454',
  panel: 'rgba(10,18,36,0.82)',
  panelEdge: 'rgba(127,212,255,0.55)',
  text: '#eaf4ff',
  dim: '#9db8d8',
  danger: '#ff5d5d',
  good: '#52ffa8',
};

export const FLIGHT = {
  startAltitude: 285,
  startSpeed: 64,          // knots-ish, shown on the HUD
  minSpeed: 30,
  maxSpeed: 128,
  stallSpeed: 40,
  cruiseThrottle: 0.62,
  turnRate: 0.62,          // radians of heading per second at full bank
  climbRate: 26,           // metres per second at full pitch input
  fuelSeconds: 300,        // a full tank at cruise, less at full throttle
  ringRadius: 58,
  ringCount: 8,
};

export const CONTROLS = [
  ['Mouse', 'steer — bank and climb'],
  ['A / D or ← / →', 'bank left / right'],
  ['W / S or ↑ / ↓', 'throttle up / down'],
  ['Shift', 'boost (burns fuel fast)'],
  ['C', 'chase / cockpit camera'],
  ['M', 'sound on / off'],
  ['Enter', 'take off · R restart'],
];

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
// Deterministic hash noise so the fjord is the same every flight and screenshot.
export function hashNoise(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(
    lerp(hashNoise(xi, zi), hashNoise(xi + 1, zi), u),
    lerp(hashNoise(xi, zi + 1), hashNoise(xi + 1, zi + 1), u), v);
}
export function mixColor(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
export function cssColor(c, alpha = 1) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
}
