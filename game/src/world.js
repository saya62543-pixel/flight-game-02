// The fjord itself: a winding channel of dark water between snow mountains,
// shore villages with lit windows, a lighthouse, pine slopes, and the flat
// ice runway the mail run ends on. Everything is a pure function of position,
// so terrain, collision and scenery always agree.

import { FLIGHT, clamp, hashNoise, lerp, smoothNoise } from './config.js';

// Centreline of the water channel as it winds north (+z).
export function fjordCentre(z) {
  return 300 * Math.sin(z * 0.00042) + 130 * Math.sin(z * 0.00125 + 1.7);
}

export const RUNWAY = (() => {
  const z0 = 5450, z1 = 6250;
  const x = fjordCentre((z0 + z1) / 2);
  return { x, z0, z1, halfWidth: 34, heading: 0, elevation: 3 };
})();

export function onRunway(x, z, margin = 0) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth + margin &&
    z >= RUNWAY.z0 - margin && z <= RUNWAY.z1 + margin;
}

// Ground height in metres. Water sits at 0; the runway shelf is flattened.
export function terrainHeight(x, z) {
  if (onRunway(x, z, 190)) {
    const dx = Math.max(0, Math.abs(x - RUNWAY.x) - RUNWAY.halfWidth - 60) / 130;
    const dz = Math.max(0, Math.max(RUNWAY.z0 - 60 - z, z - RUNWAY.z1 - 60)) / 130;
    const t = clamp(Math.max(dx, dz), 0, 1);
    return lerp(RUNWAY.elevation, rawHeight(x, z), t * t);
  }
  return rawHeight(x, z);
}

function rawHeight(x, z) {
  const d = Math.abs(x - fjordCentre(z));
  if (d < 235) return -7 + smoothNoise(x * 0.01, z * 0.01) * 2; // open water
  const t = (d - 235) / 950;
  const ridge = smoothNoise(x * 0.0016 + 9, z * 0.0016) * 0.65 +
    smoothNoise(x * 0.006, z * 0.006) * 0.35;
  let h = Math.pow(t, 1.55) * 640 * (0.55 + ridge) + (d - 235) * 0.05;
  h += Math.max(0, smoothNoise(x * 0.02, z * 0.02) - 0.72) * 26; // rocky knolls
  return h;
}

export function isWater(x, z) {
  return Math.abs(x - fjordCentre(z)) < 235 && !onRunway(x, z, 120);
}

// The eight delivery rings, strung along the fjord, alternating banks so the
// pilot has to work the turns instead of flying one straight line.
export function buildRings() {
  const plan = [
    { z: 650, off: 0, y: 300 }, { z: 1250, off: -210, y: 250 },
    { z: 1850, off: 230, y: 330 }, { z: 2450, off: -60, y: 215 },
    { z: 3050, off: 260, y: 300 }, { z: 3650, off: -250, y: 260 },
    { z: 4250, off: 90, y: 345 }, { z: 4850, off: -40, y: 235 },
  ];
  return plan.map((p, i) => ({
    index: i, x: fjordCentre(p.z) + p.off, y: p.y, z: p.z,
    radius: FLIGHT.ringRadius, done: false, centreBonus: false,
  }));
}

const VILLAGE_Z = [950, 2150, 3350, 4550];
export function buildVillages() {
  const houses = [];
  VILLAGE_Z.forEach((vz, vi) => {
    const side = vi % 2 === 0 ? 1 : -1;
    for (let i = 0; i < 16; i++) {
      const z = vz + (hashNoise(vi * 31, i) - 0.5) * 420;
      const x = fjordCentre(z) + side * (300 + hashNoise(i, vi * 17) * 190);
      houses.push({
        x, z, y: Math.max(terrainHeight(x, z), 2),
        w: 20 + hashNoise(i * 3, vi) * 16, h: 13 + hashNoise(vi, i * 7) * 12,
        warm: hashNoise(i * 11, vi * 5),
      });
    }
  });
  return houses;
}

export const LIGHTHOUSE = (() => {
  const z = 2720;
  const x = fjordCentre(z) - 285;
  return { x, z, y: Math.max(terrainHeight(x, z), 4), height: 74 };
})();

// Pine trees scattered on the lower slopes, pre-placed once.
export function buildPines(count = 900) {
  const pines = [];
  for (let i = 0; i < count; i++) {
    const z = hashNoise(i, 41) * 6800 - 300;
    const side = hashNoise(i, 97) < 0.5 ? -1 : 1;
    const x = fjordCentre(z) + side * (270 + hashNoise(i, 13) * 780);
    const y = terrainHeight(x, z);
    if (y > 8 && y < 330 && !onRunway(x, z, 160)) {
      pines.push({ x, y, z, s: 13 + hashNoise(i, 71) * 17 });
    }
  }
  return pines;
}

// Low cloud wisps drifting over the water.
export function buildClouds(count = 46) {
  const clouds = [];
  for (let i = 0; i < count; i++) {
    const z = hashNoise(i, 7) * 7000 - 400;
    clouds.push({
      x: fjordCentre(z) + (hashNoise(i, 19) - 0.5) * 1900,
      y: 430 + hashNoise(i, 23) * 190, z,
      r: 130 + hashNoise(i, 29) * 230,
    });
  }
  return clouds;
}

export const WORLD = {
  rings: buildRings(),
  houses: buildVillages(),
  pines: buildPines(),
  clouds: buildClouds(),
};
