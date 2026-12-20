// Rendering: a small software 3D projector over the fjord heightfield.
// Sky, aurora and moon first, then terrain quads far-to-near with fog, then
// villages, pines, lighthouse, runway and the glowing delivery rings, and
// finally the mail plane itself — chase view or cockpit, instruments lit.

import { PALETTE, clamp, cssColor, hashNoise, lerp, mixColor } from './config.js';
import { LIGHTHOUSE, RUNWAY, WORLD, fjordCentre, isWater, terrainHeight } from './world.js';

function makeCamera(s, W, H) {
  const pitch = s.pitch * 0.16;
  const sinH = Math.sin(s.heading), cosH = Math.cos(s.heading);
  const fwd = [sinH * Math.cos(pitch), Math.sin(pitch), cosH * Math.cos(pitch)];
  const right = [cosH, 0, -sinH];
  const up = [-sinH * Math.sin(pitch), Math.cos(pitch), -cosH * Math.sin(pitch)];
  const back = s.camera === 'cockpit' ? -2 : 52;
  const lift = s.camera === 'cockpit' ? 3.5 : 17;
  const eye = [s.x - fwd[0] * back, s.y - fwd[1] * back + lift, s.z - fwd[2] * back];
  const focal = H * 0.92;
  const rollTilt = -s.roll * 0.52;
  const cosR = Math.cos(rollTilt), sinR = Math.sin(rollTilt);
  return {
    eye, focal,
    project(x, y, z) {
      const rx = x - eye[0], ry = y - eye[1], rz = z - eye[2];
      const cz = rx * fwd[0] + ry * fwd[1] + rz * fwd[2];
      if (cz < 7) return null;
      const cx = rx * right[0] + ry * right[1] + rz * right[2];
      const cy = rx * up[0] + ry * up[1] + rz * up[2];
      let sx = (cx / cz) * focal, sy = -(cy / cz) * focal;
      const tx = sx * cosR - sy * sinR, ty = sx * sinR + sy * cosR;
      return { x: W / 2 + tx, y: H * 0.47 + ty, scale: focal / cz, cz };
    },
  };
}

function drawSky(ctx, W, H, s, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.42, PALETTE.skyMid);
  g.addColorStop(0.62, PALETTE.horizon);
  g.addColorStop(1, '#16283f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Stars, drifting slowly against the heading.
  ctx.fillStyle = '#dfeaff';
  for (let i = 0; i < 190; i++) {
    const sx = ((hashNoise(i, 3) * 1.6 - s.heading * 0.14) % 1 + 1) % 1;
    const sy = hashNoise(i, 5) * 0.52;
    ctx.globalAlpha = 0.35 + hashNoise(i, 7) * 0.65;
    const r = hashNoise(i, 11) < 0.12 ? 1.8 : 1;
    ctx.fillRect(sx * W, sy * H, r, r);
  }
  ctx.globalAlpha = 1;

  // Moon with a cold halo.
  const mx = W * 0.82 - Math.sin(s.heading) * W * 0.1, my = H * 0.14;
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 130);
  halo.addColorStop(0, 'rgba(244,236,216,0.5)');
  halo.addColorStop(1, 'rgba(244,236,216,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(mx - 130, my - 130, 260, 260);
  ctx.fillStyle = PALETTE.moon;
  ctx.beginPath(); ctx.arc(mx, my, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(190,196,205,0.55)';
  ctx.beginPath(); ctx.arc(mx - 9, my - 5, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + 8, my + 10, 4.5, 0, Math.PI * 2); ctx.fill();

  // Aurora ribbons: three translucent curtains swaying over the fjord.
  const bands = [
    { base: 0.06, amp: 22, col: PALETTE.auroraA, a: 0.30, ph: 0 },
    { base: 0.11, amp: 28, col: PALETTE.auroraB, a: 0.22, ph: 2.1 },
    { base: 0.035, amp: 16, col: PALETTE.auroraC, a: 0.18, ph: 4.0 },
  ];
  for (const b of bands) {
    ctx.beginPath();
    for (let x = -20; x <= W + 20; x += 24) {
      const y = H * b.base + Math.sin(x * 0.004 + time * 0.35 + b.ph) * b.amp +
        Math.sin(x * 0.011 - time * 0.22 + b.ph) * b.amp * 0.4;
      if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = W + 20; x >= -20; x -= 24) {
      const y = H * b.base + 74 + Math.sin(x * 0.004 + time * 0.35 + b.ph) * b.amp * 0.7;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const ag = ctx.createLinearGradient(0, H * b.base - 30, 0, H * b.base + 150);
    ag.addColorStop(0, `${b.col}0)`);
    ag.addColorStop(0.35, `${b.col}${b.a})`);
    ag.addColorStop(1, `${b.col}0)`);
    ctx.fillStyle = ag;
    ctx.fill();
  }
}

function terrainColour(x, z, h, slope, time) {
  if (isWater(x, z) || h < 0.5) {
    const shimmer = 0.5 + 0.5 * Math.sin(x * 0.008 + z * 0.005 + time * 1.6);
    let c = mixColor(PALETTE.waterDeep, PALETTE.waterShine, shimmer * 0.34);
    const centreGlow = clamp(1 - Math.abs(x - fjordCentre(z)) / 200, 0, 1);
    c = mixColor(c, [38, 150, 120], centreGlow * 0.28); // aurora on the water
    return c;
  }
  if (h < 7) return mixColor(PALETTE.ice, PALETTE.shore, clamp(h / 7, 0, 1));
  const pineNoise = hashNoise(Math.floor(x / 74), Math.floor(z / 74));
  let c = mixColor(PALETTE.snowShade, PALETTE.snow, clamp(h / 420, 0, 1));
  if (h < 270 && pineNoise > 0.42) {
    c = mixColor(c, PALETTE.pine, clamp((pineNoise - 0.42) * 1.25, 0, 0.6));
  }
  if (slope > 0.55 || h > 460) {
    c = mixColor(c, PALETTE.rock, clamp((slope - 0.4) * 1.1, 0.15, 0.75));
  }
  return c;
}

function drawTerrain(ctx, W, H, s, cam, time) {
  const step = 92, xSpan = 19, zBack = 3, zSpan = 37;
  const ox = Math.round(s.x / step) * step, oz = Math.round(s.z / step) * step;
  const pts = new Map();
  const point = (ix, iz) => {
    const key = ix + ':' + iz;
    if (!pts.has(key)) {
      const x = ox + ix * step, z = oz + iz * step;
      const h = terrainHeight(x, z);
      pts.set(key, { x, z, h, p: cam.project(x, Math.max(h, 0), z) });
    }
    return pts.get(key);
  };
  const quads = [];
  for (let iz = -zBack; iz < zSpan; iz++) {
    for (let ix = -xSpan; ix < xSpan; ix++) {
      const a = point(ix, iz), b = point(ix + 1, iz);
      const c = point(ix + 1, iz + 1), d = point(ix, iz + 1);
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const cz = (a.p.cz + b.p.cz + c.p.cz + d.p.cz) / 4;
      if (cz > 3900) continue;
      const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2;
      const mh = (a.h + b.h + c.h + d.h) / 4;
      const slope = Math.max(Math.abs(b.h - a.h), Math.abs(d.h - a.h)) / step;
      quads.push({ a, b, c, d, cz, col: terrainColour(mx, mz, mh, slope, time) });
    }
  }
  quads.sort((p, q) => q.cz - p.cz);
  const fog = [40, 64, 100];
  for (const q of quads) {
    const fogT = clamp((q.cz - 650) / 2900, 0, 0.86);
    ctx.fillStyle = cssColor(mixColor(q.col, fog, fogT));
    ctx.beginPath();
    ctx.moveTo(q.a.p.x, q.a.p.y); ctx.lineTo(q.b.p.x, q.b.p.y);
    ctx.lineTo(q.c.p.x, q.c.p.y); ctx.lineTo(q.d.p.x, q.d.p.y);
    ctx.closePath(); ctx.fill();
  }
}

function drawRunway(ctx, cam, time) {
  const { x, z0, z1, halfWidth } = RUNWAY;
  const corners = [
    cam.project(x - halfWidth, 3.4, z0), cam.project(x + halfWidth, 3.4, z0),
    cam.project(x + halfWidth, 3.4, z1), cam.project(x - halfWidth, 3.4, z1),
  ];
  if (corners.some(p => !p)) return;
  ctx.fillStyle = '#1d2c44';
  ctx.beginPath();
  corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(234,244,255,0.9)';
  ctx.lineWidth = 2; ctx.stroke();
  // Threshold bars and centreline dashes.
  ctx.fillStyle = '#eaf4ff';
  for (let i = -2; i <= 2; i++) {
    const a = cam.project(x + i * 12 - 3, 3.6, z0 + 14);
    const b = cam.project(x + i * 12 + 3, 3.6, z0 + 58);
    if (a && b) ctx.fillRect(a.x, Math.min(a.y, b.y), Math.max(2, b.x - a.x), Math.abs(b.y - a.y));
  }
  for (let z = z0 + 90; z < z1 - 40; z += 90) {
    const a = cam.project(x - 1.6, 3.6, z), b = cam.project(x + 1.6, 3.6, z + 42);
    if (a && b) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.lineWidth = Math.max(1.5, a.scale * 3.2);
      ctx.strokeStyle = 'rgba(234,244,255,0.95)'; ctx.stroke();
    }
  }
  // Edge lights, warm against the ice, plus green threshold lights.
  for (let z = z0; z <= z1; z += 80) {
    for (const side of [-1, 1]) {
      const p = cam.project(x + side * (halfWidth + 5), 5, z);
      if (!p) continue;
      const r = clamp(p.scale * 2.4, 1, 5);
      ctx.fillStyle = z === z0 ? '#52ffa8' : '#ffd166';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  const label = cam.project(x, 4, z0 + 130);
  if (label && label.cz < 1600) {
    ctx.fillStyle = 'rgba(234,244,255,0.95)';
    ctx.font = `700 ${clamp(label.scale * 26, 10, 54)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('36', label.x, label.y);
  }
  void time;
}

function drawScenery(ctx, cam, time) {
  const items = [];
  for (const pine of WORLD.pines) {
    const p = cam.project(pine.x, pine.y, pine.z);
    if (p && p.cz < 2400) items.push({ cz: p.cz, kind: 'pine', pine, p });
  }
  for (const house of WORLD.houses) {
    const p = cam.project(house.x, house.y, house.z);
    if (p && p.cz < 2600) items.push({ cz: p.cz, kind: 'house', house, p });
  }
  const lp = cam.project(LIGHTHOUSE.x, LIGHTHOUSE.y, LIGHTHOUSE.z);
  if (lp && lp.cz < 3200) items.push({ cz: lp.cz, kind: 'lighthouse', p: lp });
  items.sort((a, b) => b.cz - a.cz);

  for (const item of items) {
    const { p } = item;
    if (item.kind === 'pine') {
      const hgt = item.pine.s * p.scale, wid = hgt * 0.42;
      if (hgt < 2) continue;
      ctx.fillStyle = '#173d36';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - hgt);
      ctx.lineTo(p.x - wid / 2, p.y); ctx.lineTo(p.x + wid / 2, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(232,240,250,0.85)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - hgt);
      ctx.lineTo(p.x - wid * 0.16, p.y - hgt * 0.68);
      ctx.lineTo(p.x + wid * 0.16, p.y - hgt * 0.68);
      ctx.closePath(); ctx.fill();
    } else if (item.kind === 'house') {
      const w = item.house.w * p.scale, h = item.house.h * p.scale;
      if (w < 2) continue;
      ctx.fillStyle = item.house.warm > 0.5 ? '#5a3a34' : '#3d4356';
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = '#dfeaf6';
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - h);
      ctx.lineTo(p.x, p.y - h - h * 0.55);
      ctx.lineTo(p.x + w * 0.62, p.y - h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffca7a';
      ctx.shadowColor = '#ffb454'; ctx.shadowBlur = 7;
      const cols = Math.max(1, Math.floor(w / 9));
      for (let i = 0; i < cols; i++) {
        if (hashNoise(i, item.house.x) > 0.35) {
          ctx.fillRect(p.x - w / 2 + 3 + i * 9, p.y - h * 0.62, 3.4, 4.4);
        }
      }
      ctx.shadowBlur = 0;
    } else {
      const top = cam.project(LIGHTHOUSE.x, LIGHTHOUSE.y + LIGHTHOUSE.height, LIGHTHOUSE.z);
      if (!top) continue;
      const w = Math.max(3, 11 * p.scale);
      for (let i = 0; i < 4; i++) {
        const y0 = lerp(p.y, top.y, i / 4), y1 = lerp(p.y, top.y, (i + 1) / 4);
        ctx.fillStyle = i % 2 ? '#e8eef6' : '#c84b4b';
        ctx.fillRect(p.x - w / 2 + i * w * 0.05, y1, w - i * w * 0.1, y0 - y1);
      }
      ctx.fillStyle = '#ffe9a8';
      ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 26;
      ctx.beginPath(); ctx.arc(top.x, top.y - 4, Math.max(2.5, w * 0.34), 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      const beamA = Math.sin(time * 0.55) * 0.9;
      ctx.fillStyle = 'rgba(255,233,168,0.13)';
      ctx.beginPath();
      ctx.moveTo(top.x, top.y - 4);
      ctx.lineTo(top.x + Math.sin(beamA) * 340 - 46, top.y + 66);
      ctx.lineTo(top.x + Math.sin(beamA) * 340 + 46, top.y + 96);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawRings(ctx, cam, s, time) {
  const rings = WORLD.rings
    .map(ring => ({ ring, p: cam.project(ring.x, ring.y, ring.z) }))
    .filter(r => r.p && r.p.cz < 4200)
    .sort((a, b) => b.p.cz - a.p.cz);
  for (const { ring, p } of rings) {
    const isNext = ring.index === s.nextRing && !ring.done;
    const colour = ring.done ? PALETTE.ringDone : isNext ? PALETTE.ringNext : PALETTE.ringWait;
    // Beacon column so the next delivery point reads from far away.
    if (isNext) {
      const base = cam.project(ring.x, 0, ring.z);
      if (base) {
        const grad = ctx.createLinearGradient(0, p.y, 0, base.y);
        grad.addColorStop(0, 'rgba(255,209,102,0.34)');
        grad.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = grad;
        const bw = Math.max(3, p.scale * 9);
        ctx.fillRect(p.x - bw / 2, p.y, bw, base.y - p.y);
      }
    }
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const q = cam.project(
        ring.x + Math.cos(a) * ring.radius,
        ring.y + Math.sin(a) * ring.radius, ring.z);
      if (!q) { started = false; continue; }
      if (!started) { ctx.moveTo(q.x, q.y); started = true; }
      else ctx.lineTo(q.x, q.y);
    }
    ctx.fillStyle = ring.done ? 'rgba(82,255,168,0.07)' :
      isNext ? 'rgba(255,209,102,0.10)' : 'rgba(127,212,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(p.scale * (isNext ? 4.6 : 3.2), 1.6, 13);
    ctx.shadowColor = colour;
    ctx.shadowBlur = isNext ? 24 + Math.sin(time * 5) * 8 : 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (p.cz < 2400) {
      ctx.fillStyle = colour;
      ctx.font = `700 ${clamp(p.scale * 15, 11, 30)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      const dist = Math.round(Math.hypot(s.x - ring.x, s.y - ring.y, s.z - ring.z));
      ctx.fillText(ring.done ? '✓ DELIVERED' : `MAIL ${ring.index + 1}${isNext ? ` · ${dist}m` : ''}`,
        p.x, p.y - ring.radius * p.scale - 12);
    }
  }
}

function drawCloudsAndParticles(ctx, cam, s) {
  for (const cloud of WORLD.clouds) {
    const p = cam.project(cloud.x, cloud.y, cloud.z);
    if (!p || p.cz > 3600) continue;
    const r = cloud.r * p.scale;
    if (r < 8) continue;
    ctx.fillStyle = 'rgba(190,214,240,0.07)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(p.x + i * r * 0.55, p.y + Math.abs(i) * r * 0.1,
        r * 0.72, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const pt of s.particles) {
    const p = cam.project(pt.x, pt.y, pt.z);
    if (!p) continue;
    const alpha = clamp(1 - pt.life / pt.ttl, 0, 1) * 0.85;
    ctx.fillStyle = `${pt.colour}${alpha})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(p.scale * 2.6, 1, 7), 0, Math.PI * 2);
    ctx.fill();
  }
}

// The mail plane from behind and above: aurora-striped wings, a lit canopy
// with the pilot inside, blinking nav lights and a landing-light beam.
function drawPlaneChase(ctx, W, H, s, time) {
  const cx = W / 2, cy = H * 0.64 - s.pitch * H * 0.035;
  const u = Math.min(W, H) / 100; // one design unit
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(s.roll * 0.88);

  // Landing light beam reaching ahead over the snow.
  const beam = ctx.createLinearGradient(0, -6 * u, 0, -34 * u);
  beam.addColorStop(0, 'rgba(255,238,190,0.20)');
  beam.addColorStop(1, 'rgba(255,238,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-2.4 * u, -5 * u); ctx.lineTo(2.4 * u, -5 * u);
  ctx.lineTo(11 * u, -34 * u); ctx.lineTo(-11 * u, -34 * u);
  ctx.closePath(); ctx.fill();

  const wing = (side) => {
    const g = ctx.createLinearGradient(0, 0, side * 30 * u, 0);
    g.addColorStop(0, '#31517d'); g.addColorStop(0.72, '#4a74a8'); g.addColorStop(1, '#6f9cc9');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(side * 2.6 * u, -3.4 * u);
    ctx.lineTo(side * 29 * u, -8.6 * u);   // swept leading edge to the tip
    ctx.lineTo(side * 30.5 * u, -5.4 * u);
    ctx.lineTo(side * 3.4 * u, 2.6 * u);   // trailing edge back to the root
    ctx.closePath(); ctx.fill();
    // Aurora cheatline along the wing.
    ctx.strokeStyle = 'rgba(82,255,198,0.9)';
    ctx.lineWidth = 0.85 * u;
    ctx.beginPath();
    ctx.moveTo(side * 4 * u, -1.4 * u);
    ctx.quadraticCurveTo(side * 17 * u, -5.6 * u, side * 29.4 * u, -6.8 * u);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(16,30,54,0.55)';
    ctx.lineWidth = 0.32 * u;
    ctx.beginPath();
    ctx.moveTo(side * 12 * u, -4.9 * u); ctx.lineTo(side * 12.6 * u, 0.4 * u);
    ctx.moveTo(side * 21 * u, -6.6 * u); ctx.lineTo(side * 21.4 * u, -2.2 * u);
    ctx.stroke();
  };
  wing(-1); wing(1);

  // Tailplane and fin with the aurora flash.
  ctx.fillStyle = '#3d6494';
  ctx.beginPath();
  ctx.moveTo(-11 * u, 8.6 * u); ctx.lineTo(11 * u, 8.6 * u);
  ctx.lineTo(8.6 * u, 11.4 * u); ctx.lineTo(-8.6 * u, 11.4 * u);
  ctx.closePath(); ctx.fill();
  const fin = ctx.createLinearGradient(0, 2 * u, 0, -9 * u);
  fin.addColorStop(0, '#2b4a73'); fin.addColorStop(1, '#5785b8');
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-1.1 * u, 10.6 * u); ctx.lineTo(-0.7 * u, -1 * u);
  ctx.quadraticCurveTo(0, -8.6 * u, 1.5 * u, -8.2 * u);
  ctx.lineTo(1.7 * u, 10.6 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(82,255,198,0.95)';
  ctx.beginPath();
  ctx.moveTo(-0.55 * u, -3.4 * u);
  ctx.quadraticCurveTo(0.6 * u, -5.4 * u, 1.35 * u, -6.9 * u);
  ctx.lineTo(1.45 * u, -4.6 * u);
  ctx.quadraticCurveTo(0.5 * u, -3.2 * u, -0.4 * u, -1.8 * u);
  ctx.closePath(); ctx.fill();

  // Fuselage, seen from astern: rounded body tapering to the nose.
  const body = ctx.createLinearGradient(-4 * u, 0, 4 * u, 0);
  body.addColorStop(0, '#24405f'); body.addColorStop(0.42, '#5d89ba');
  body.addColorStop(0.62, '#7ba6d2'); body.addColorStop(1, '#2b4a73');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -11.5 * u);
  ctx.quadraticCurveTo(3.9 * u, -8 * u, 3.7 * u, -1 * u);
  ctx.quadraticCurveTo(3.4 * u, 6 * u, 1.7 * u, 11 * u);
  ctx.lineTo(-1.7 * u, 11 * u);
  ctx.quadraticCurveTo(-3.4 * u, 6 * u, -3.7 * u, -1 * u);
  ctx.quadraticCurveTo(-3.9 * u, -8 * u, 0, -11.5 * u);
  ctx.fill();

  // Lit canopy: warm glass, pilot silhouette, instrument glow inside.
  const canopy = ctx.createRadialGradient(-0.8 * u, -6.4 * u, 0.4 * u, 0, -5.4 * u, 3.6 * u);
  canopy.addColorStop(0, '#ffe3ae'); canopy.addColorStop(0.55, '#ffb454');
  canopy.addColorStop(1, '#8a5426');
  ctx.fillStyle = canopy;
  ctx.shadowColor = '#ffb454'; ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.ellipse(0, -5.2 * u, 2.35 * u, 3.5 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(38,26,18,0.92)';
  ctx.beginPath(); ctx.arc(0, -6.1 * u, 1.02 * u, 0, Math.PI * 2); ctx.fill(); // helmet
  ctx.beginPath();
  ctx.ellipse(0, -3.7 * u, 1.45 * u, 1.15 * u, 0, 0, Math.PI * 2); ctx.fill(); // shoulders
  ctx.fillStyle = '#52ffa8';
  ctx.beginPath(); ctx.arc(-1.25 * u, -3.1 * u, 0.3 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7fd4ff';
  ctx.beginPath(); ctx.arc(1.25 * u, -3.1 * u, 0.3 * u, 0, Math.PI * 2); ctx.fill();

  // Exhaust shimmer and parcel panniers under the wings.
  ctx.fillStyle = 'rgba(255,170,90,0.75)';
  ctx.beginPath(); ctx.ellipse(-2.9 * u, 4.6 * u, 0.55 * u, 1.5 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(2.9 * u, 4.6 * u, 0.55 * u, 1.5 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-14.6 * u, -1.2 * u, 4.6 * u, 2.5 * u);
  ctx.fillRect(10 * u, -1.2 * u, 4.6 * u, 2.5 * u);
  ctx.fillStyle = '#e8dcc2';
  ctx.font = `700 ${1.55 * u}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('MAIL', -12.3 * u, 0.75 * u);
  ctx.fillText('MAIL', 12.3 * u, 0.75 * u);

  // Nav lights: red port, green starboard, white strobe on the tail.
  const blink = (Math.sin(time * 6.2) > 0.55) ? 1 : 0.25;
  const nav = (x, y, colour, a) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = colour; ctx.shadowColor = colour; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(x, y, 0.62 * u, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  };
  nav(-30.2 * u, -6.8 * u, '#ff5d5d', 0.95);
  nav(30.2 * u, -6.8 * u, '#52ffa8', 0.95);
  nav(0, 11.2 * u, '#ffffff', blink);
  ctx.restore();
}

// Cockpit shell: windshield pillars, glareshield, nose and prop blur. The
// lit gauge cluster itself is drawn by hud.js over this.
function drawCockpit(ctx, W, H, s, time) {
  ctx.fillStyle = '#101a2c';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, H * 0.66);
  ctx.quadraticCurveTo(W * 0.5, H * 0.55, W, H * 0.66);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(127,212,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.66);
  ctx.quadraticCurveTo(W * 0.5, H * 0.55, W, H * 0.66);
  ctx.stroke();
  // Nose and spinning prop ahead of the windshield.
  const nx = W / 2, ny = H * 0.60;
  ctx.fillStyle = '#3d6494';
  ctx.beginPath();
  ctx.moveTo(nx - W * 0.045, H * 0.70);
  ctx.quadraticCurveTo(nx, H * 0.555, nx + W * 0.045, H * 0.70);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(220,236,255,0.28)';
  ctx.lineWidth = Math.max(3, H * 0.008);
  ctx.beginPath();
  ctx.ellipse(nx, ny, W * 0.085, H * 0.115, s.roll * 0.4 + time * 0.0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d7e6f5';
  ctx.beginPath(); ctx.arc(nx, ny, Math.max(4, H * 0.012), 0, Math.PI * 2); ctx.fill();
  // Panel lamps, placard and yoke so the dashboard reads as flown, not blank.
  const lampCols = ['#52ffa8', '#ffb454', '#7fd4ff', '#52ffa8', '#ffb454'];
  lampCols.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.shadowColor = col; ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(W * 0.16 + i * W * 0.035, H * 0.735, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,180,84,0.9)';
  ctx.font = `700 ${Math.max(12, H * 0.02)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('AURORA POST · NIGHT MAIL', W * 0.145, H * 0.705);
  ctx.strokeStyle = '#2b3d5c';
  ctx.lineWidth = Math.max(7, H * 0.014);
  ctx.beginPath();
  ctx.arc(W / 2, H * 1.02, H * 0.17, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
  ctx.fillStyle = '#ffb454';
  ctx.beginPath(); ctx.arc(W / 2, H * 0.862, 5, 0, Math.PI * 2); ctx.fill();
  // Windshield pillars.
  ctx.fillStyle = '#0c1524';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.055, 0); ctx.lineTo(W * 0.13, H * 0.68); ctx.lineTo(0, H * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.945, 0); ctx.lineTo(W * 0.87, H * 0.68); ctx.lineTo(W, H * 0.72);
  ctx.closePath(); ctx.fill();
}

export function drawScene(ctx, W, H, s, time) {
  const cam = makeCamera(s, W, H);
  drawSky(ctx, W, H, s, time);
  drawTerrain(ctx, W, H, s, cam, time);
  drawRunway(ctx, cam, time);
  drawScenery(ctx, cam, time);
  drawRings(ctx, cam, s, time);
  drawCloudsAndParticles(ctx, cam, s);
  if (s.camera === 'cockpit') drawCockpit(ctx, W, H, s, time);
  else drawPlaneChase(ctx, W, H, s, time);
  return cam;
}
