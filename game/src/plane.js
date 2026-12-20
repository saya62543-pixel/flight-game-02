// Flight model and sortie state: throttle, banked turns, stall, fuel, hull,
// ring deliveries and the landing judgement. Arcade-feel, but every gauge on
// the HUD is a real number this file moves.

import { FLIGHT, clamp, lerp, wrapAngle } from './config.js';
import { RUNWAY, WORLD, fjordCentre, isWater, onRunway, terrainHeight } from './world.js';

export function newSortie() {
  for (const ring of WORLD.rings) { ring.done = false; ring.centreBonus = false; }
  return {
    phase: 'title',            // title | flying | landed | crashed
    time: 0,
    x: fjordCentre(0), y: FLIGHT.startAltitude, z: -120,
    heading: 0,                // radians, 0 = north (+z)
    pitch: 0,                  // visual / climb input, -1..1
    roll: 0,                   // bank, radians
    speed: FLIGHT.startSpeed,
    vy: 0,
    throttle: FLIGHT.cruiseThrottle,
    fuel: 100, hull: 100,
    score: 0, delivered: 0, nextRing: 0,
    message: '', messageUntil: 0,
    stall: false, wind: 0, shake: 0,
    landingGrade: '', endReason: '',
    camera: 'chase',
    particles: [],
  };
}

export function headingDegrees(s) {
  return ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
}
export function altitudeFeet(s) { return Math.max(0, Math.round(s.y * 3.28)); }
export function nextTarget(s) {
  return s.nextRing < WORLD.rings.length ? WORLD.rings[s.nextRing] : null;
}
export function targetBearing(s) {
  const t = nextTarget(s);
  const tx = t ? t.x : RUNWAY.x, tz = t ? t.z : (RUNWAY.z0 + RUNWAY.z1) / 2;
  return Math.atan2(tx - s.x, tz - s.z);
}
export function targetDistance(s) {
  const t = nextTarget(s);
  const tx = t ? t.x : RUNWAY.x, ty = t ? t.y : RUNWAY.elevation;
  const tz = t ? t.z : RUNWAY.z0 + 200;
  return Math.hypot(tx - s.x, ty - s.y, tz - s.z);
}

function say(s, text, seconds = 3.2) {
  s.message = text;
  s.messageUntil = s.time + seconds;
}

function burst(s, x, y, z, colour, n = 26, spread = 26) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
    s.particles.push({
      x, y, z, colour, life: 0, ttl: 0.9 + Math.random() * 0.9,
      vx: Math.cos(a) * Math.cos(b) * spread, vy: Math.sin(b) * spread,
      vz: Math.sin(a) * Math.cos(b) * spread,
    });
  }
}

// input: {bank, climb, throttleDelta, boost} each -1..1-ish; events collects
// one-shot sounds/cues for main.js ('ring', 'centre', 'thud', 'splash', 'win').
export function stepFlight(s, input, dt, events) {
  s.time += dt;
  for (const p of s.particles) {
    p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt - 9 * dt; p.z += p.vz * dt;
  }
  s.particles = s.particles.filter(p => p.life < p.ttl);
  if (s.phase !== 'flying') return;

  // Throttle and speed: climbing trades speed, diving buys it back.
  s.throttle = clamp(s.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const boost = input.boost && s.fuel > 0;
  let targetSpeed = FLIGHT.minSpeed + s.throttle * (FLIGHT.maxSpeed - FLIGHT.minSpeed);
  if (boost) targetSpeed += 26;
  if (s.fuel <= 0) targetSpeed = 34;
  s.speed = lerp(s.speed, targetSpeed - s.pitch * 17, 1 - Math.exp(-dt * 0.75));
  s.fuel = clamp(s.fuel - dt * (100 / FLIGHT.fuelSeconds) *
    (0.35 + s.throttle * 1.15 + (boost ? 1.6 : 0)), 0, 100);

  // Banked turn: roll in, heading follows, roll eases back when released.
  const bankTarget = clamp(input.bank, -1, 1) * 0.92;
  s.roll = lerp(s.roll, bankTarget, 1 - Math.exp(-dt * 3.4));
  const turnAuthority = clamp(s.speed / 72, 0.45, 1.25);
  s.heading = wrapAngle(s.heading + Math.sin(s.roll) * FLIGHT.turnRate * turnAuthority * dt);

  // Pitch and vertical speed, with a honest stall below flying speed.
  const pitchTarget = clamp(input.climb, -1, 1);
  s.pitch = lerp(s.pitch, pitchTarget, 1 - Math.exp(-dt * 3.0));
  s.stall = s.speed < FLIGHT.stallSpeed;
  const lift = clamp((s.speed - 30) / 42, 0, 1.15);
  const wantedVy = s.pitch * FLIGHT.climbRate * lift - (s.stall ? 15 : 0) -
    Math.abs(Math.sin(s.roll)) * 3.2;
  s.vy = lerp(s.vy, wantedVy, 1 - Math.exp(-dt * 2.2));
  s.shake = s.stall ? 0.6 : Math.max(0, s.shake - dt * 2);

  // Fjord wind: slow gusts that push the plane sideways off the centreline.
  s.wind = Math.sin(s.time * 0.21) * 4.5 + Math.sin(s.time * 0.047 + 2) * 6;
  const fwdX = Math.sin(s.heading), fwdZ = Math.cos(s.heading);
  const metresPerSecond = s.speed * 1.55;
  s.x += (fwdX * metresPerSecond + Math.cos(s.heading) * s.wind) * dt;
  s.z += (fwdZ * metresPerSecond - Math.sin(s.heading) * s.wind) * dt;
  s.y += s.vy * dt;
  s.y = Math.min(s.y, 760);

  // Contrail puffs from the wingtips in cold air.
  if (Math.random() < dt * 22) {
    s.particles.push({
      x: s.x - fwdX * 14, y: s.y - 1, z: s.z - fwdZ * 14,
      colour: 'rgba(220,238,255,', life: 0, ttl: 1.5,
      vx: -fwdX * 6, vy: -1.5, vz: -fwdZ * 6,
    });
  }

  checkRing(s, events);
  checkGround(s, events);
  if (s.fuel <= 0 && s.phase === 'flying') say(s, 'TANK DRY — GLIDE FOR THE ICE', 2.4);
}

function checkRing(s, events) {
  const ring = nextTarget(s);
  if (!ring) return;
  const d = Math.hypot(s.x - ring.x, s.y - ring.y, s.z - ring.z);
  if (d > ring.radius) return;
  ring.done = true;
  s.delivered += 1;
  s.nextRing += 1;
  const centre = d < ring.radius * 0.38;
  ring.centreBonus = centre;
  const points = centre ? 1500 : 1000;
  s.score += points;
  burst(s, ring.x, ring.y, ring.z, centre ? 'rgba(255,209,102,' : 'rgba(82,255,168,',
    centre ? 44 : 28);
  events.push(centre ? 'centre' : 'ring');
  if (s.nextRing >= WORLD.rings.length) {
    say(s, 'ALL MAIL DELIVERED — LAND ON THE ICE RUNWAY', 4.5);
  } else {
    say(s, centre ? `DEAD CENTRE! +${points}` : `DELIVERED ${s.delivered}/8 · +${points}`);
  }
}

function checkGround(s, events) {
  const ground = terrainHeight(s.x, s.z);
  if (s.y > ground + 5) return;
  const overStrip = onRunway(s.x, s.z);
  const headingErr = Math.abs(wrapAngle(s.heading - RUNWAY.heading));
  if (overStrip && s.delivered >= WORLD.rings.length) {
    if (s.speed <= 62 && s.vy > -9 && headingErr < 0.45 && Math.abs(s.roll) < 0.4) {
      land(s, events);
    } else if (s.speed > 62 || s.vy <= -9) {
      damage(s, events, 34, 'TOO HOT — BOUNCED OFF THE ICE');
      s.y = ground + 26; s.vy = 7; s.speed = Math.max(46, s.speed - 16);
    } else {
      damage(s, events, 22, 'CROSSED UP — STRAIGHTEN HER OUT');
      s.y = ground + 22; s.vy = 6;
    }
    return;
  }
  if (isWater(s.x, s.z)) {
    s.phase = 'crashed';
    s.endReason = 'Ditched in the fjord. The mail is soggy, the pilot is fine.';
    burst(s, s.x, 4, s.z, 'rgba(160,220,255,', 60, 34);
    events.push('splash');
    return;
  }
  if (s.vy < -13 || s.speed > 96) {
    s.phase = 'crashed';
    s.endReason = overStrip
      ? 'Came in before the mail was done and bent the plane on the ice.'
      : 'Flew into the mountainside. The aurora saw everything.';
    burst(s, s.x, s.y + 4, s.z, 'rgba(255,150,90,', 54, 32);
    events.push('crash');
    return;
  }
  damage(s, events, 26, 'SCRAPED THE SNOW — CLIMB!');
  s.y = ground + 30; s.vy = 9; s.speed = Math.max(48, s.speed - 12);
}

function damage(s, events, amount, text) {
  s.hull = clamp(s.hull - amount, 0, 100);
  s.shake = 1;
  say(s, text, 3);
  events.push('thud');
  if (s.hull <= 0) {
    s.phase = 'crashed';
    s.endReason = 'The airframe gave up. Too many hard knocks tonight.';
    events.push('crash');
  }
}

function land(s, events) {
  s.phase = 'landed';
  s.y = RUNWAY.elevation + 4;
  const fuelBonus = Math.round(s.fuel) * 12;
  const hullBonus = Math.round(s.hull) * 10;
  const timeBonus = Math.max(0, 2400 - Math.round(s.time) * 6);
  const gentle = s.vy > -3.5 && s.speed < 52;
  s.landingGrade = gentle ? 'Silk-smooth touchdown' : 'Firm arrival, all parcels dry';
  s.score += fuelBonus + hullBonus + timeBonus + (gentle ? 1000 : 400);
  s.endReason = `${s.landingGrade}. Fuel +${fuelBonus} · Hull +${hullBonus} · Time +${timeBonus}`;
  events.push('win');
}
