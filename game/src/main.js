// Aurora Mail Run — entry point. Wires input, flight model, renderer, HUD
// and sound into one loop, handles title / flying / landed / crashed, and
// provides the fixed ?shot= scenes the screenshots are taken from.

import { createAudio } from './audio.js';
import { drawEnd, drawHud, drawTitle } from './hud.js';
import { createInput } from './input.js';
import { newSortie, stepFlight } from './plane.js';
import { drawScene } from './render.js';
import { RUNWAY, WORLD, fjordCentre } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

let W = 0, H = 0;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

let sortie = newSortie();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

// Fixed scenes for the entry screenshots: real renders of this same code,
// parked at the best-looking moments of a sortie.
function applyShot(name) {
  const s = sortie;
  s.phase = 'flying';
  const aim = (tx, tz) => Math.atan2(tx - s.x, tz - s.z);
  if (name === 'cover') {
    s.z = 20; s.x = fjordCentre(20) - 95; s.y = 318;
    s.heading = aim(WORLD.rings[0].x, WORLD.rings[0].z);
    s.roll = -0.16; s.speed = 79; s.throttle = 0.68; s.time = 14;
    s.message = 'DELIVER TO RING 1 OF 8'; s.messageUntil = 99;
  } else if (name === 'bank') {
    s.z = 1380; s.x = fjordCentre(1380) - 70; s.y = 292;
    s.heading = aim(WORLD.rings[2].x, WORLD.rings[2].z);
    s.roll = 0.46; s.pitch = 0.12; s.speed = 88; s.throttle = 0.78;
    s.delivered = 2; s.nextRing = 2; s.score = 2500; s.fuel = 74; s.time = 96;
    WORLD.rings[0].done = true; WORLD.rings[1].done = true;
    s.message = 'DEAD CENTRE! +1500'; s.messageUntil = 999;
  } else if (name === 'cockpit') {
    s.camera = 'cockpit';
    s.z = 2020; s.x = fjordCentre(2020) + 30; s.y = 262;
    s.heading = aim(WORLD.rings[3].x, WORLD.rings[3].z);
    s.roll = -0.22; s.speed = 82; s.throttle = 0.72;
    s.delivered = 3; s.nextRing = 3; s.score = 4000; s.fuel = 63; s.time = 151;
    WORLD.rings[0].done = WORLD.rings[1].done = WORLD.rings[2].done = true;
  } else if (name === 'approach') {
    s.z = 5080; s.x = RUNWAY.x - 38; s.y = 118;
    s.heading = aim(RUNWAY.x, RUNWAY.z0 + 260);
    s.roll = 0.07; s.pitch = -0.18; s.speed = 57; s.throttle = 0.34;
    s.delivered = 8; s.nextRing = 8; s.score = 10850; s.fuel = 41; s.hull = 92;
    s.time = 238;
    for (const ring of WORLD.rings) ring.done = true;
    s.message = 'ALL MAIL DELIVERED — LAND ON THE ICE RUNWAY'; s.messageUntil = 999;
  }
  return name;
}
const shotMode = shot ? applyShot(shot) : null;

function startSortie() {
  const camera = sortie.camera;
  sortie = newSortie();
  sortie.camera = camera;
  sortie.phase = 'flying';
  audio.unlock();
  status.textContent = 'Takeoff. Deliver eight parcels through the glowing rings, then land on runway 36.';
}

let last = performance.now();
let wallTime = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  wallTime += dt;
  const s = sortie;

  for (const code of input.drainPressed()) {
    if (code === 'KeyM') {
      status.textContent = audio.toggleMute() ? 'Sound off.' : 'Sound on.';
    } else if (code === 'KeyC') {
      s.camera = s.camera === 'chase' ? 'cockpit' : 'chase';
      status.textContent = `${s.camera} camera.`;
    } else if (code === 'Enter' || code === 'MouseDown') {
      if (s.phase === 'title' || s.phase === 'landed' || s.phase === 'crashed') startSortie();
      else audio.unlock();
    } else if (code === 'KeyR') {
      startSortie();
    }
  }

  if (!shotMode) {
    if (s.phase === 'title') {
      // Gentle sway behind the title; the fjord does the showing off.
      s.heading = Math.sin(wallTime * 0.12) * 0.07;
      s.roll = Math.sin(wallTime * 0.3) * 0.05;
      s.time = wallTime;
    } else {
      const events = [];
      stepFlight(s, input.read(), dt, events);
      for (const event of events) {
        audio.cue(event);
        if (event === 'ring' || event === 'centre') {
          status.textContent = `Delivered ${s.delivered} of 8. Score ${s.score}.`;
        }
        if (event === 'win') status.textContent = `Landed. Final score ${s.score}.`;
        if (event === 'crash' || event === 'splash') status.textContent = s.endReason;
      }
    }
  }

  audio.engine(s.throttle, s.speed, s.phase === 'flying' && !shotMode);

  ctx.save();
  if (s.shake > 0 && !shotMode) {
    ctx.translate((Math.random() - 0.5) * s.shake * 7, (Math.random() - 0.5) * s.shake * 7);
  }
  drawScene(ctx, W, H, s, shotMode ? s.time : wallTime);
  ctx.restore();

  drawHud(ctx, W, H, s, shotMode ? s.time : s.time);
  if (s.phase === 'title') drawTitle(ctx, W, H, wallTime);
  if (s.phase === 'landed' || s.phase === 'crashed') drawEnd(ctx, W, H, s);
}
requestAnimationFrame(frame);
