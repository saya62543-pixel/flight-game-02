// HUD and overlays: lit round gauges for speed, altitude and heading, a
// compass tape, mission card, fuel/hull/throttle bars, a target arrow, and
// the title / landed / crashed screens.

import { CONTROLS, PALETTE, SUBTITLE, TITLE, clamp } from './config.js';
import { altitudeFeet, headingDegrees, nextTarget, targetBearing, targetDistance } from './plane.js';
import { wrapAngle } from './config.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill(); ctx.stroke();
}

function gauge(ctx, cx, cy, r, label, value, unit, frac, colour) {
  const glow = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
  glow.addColorStop(0, 'rgba(255,180,84,0.20)');
  glow.addColorStop(1, 'rgba(8,14,28,0.92)');
  ctx.fillStyle = glow;
  ctx.strokeStyle = 'rgba(255,180,84,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Tick ring.
  ctx.strokeStyle = 'rgba(234,244,255,0.65)';
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  // Needle.
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.4;
  ctx.shadowColor = colour; ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * r * 0.78, cy + Math.sin(na) * r * 0.78);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#eaf4ff';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 ${r * 0.34}px system-ui, sans-serif`;
  ctx.fillText(value, cx, cy + r * 0.44);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `600 ${r * 0.24}px system-ui, sans-serif`;
  ctx.fillText(`${label} ${unit}`, cx, cy + r * 0.68);
}

function bar(ctx, x, y, w, label, frac, colour) {
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = 'rgba(234,244,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 9, 4); ctx.fill();
  ctx.fillStyle = colour;
  ctx.shadowColor = colour; ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(4, w * clamp(frac, 0, 1)), 9, 4);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function compassTape(ctx, W, s) {
  const w = Math.min(430, W * 0.42), x = W / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, 40);
  const hdg = headingDegrees(s);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, 32, 8); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const px = W / 2 + (d - (hdg % 15)) * (w / 130);
    const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    ctx.fillStyle = names[deg] ? PALETTE.amber : PALETTE.dim;
    ctx.font = names[deg] ? '800 17px system-ui, sans-serif' : '600 12px system-ui, sans-serif';
    ctx.fillText(names[deg] || String(deg).padStart(3, '0'), px, y + 26);
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.ringNext;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, y + 40); ctx.lineTo(W / 2 + 7, y + 40); ctx.lineTo(W / 2, y + 50);
  ctx.closePath(); ctx.fill();
}

function missionCard(ctx, s) {
  panel(ctx, 16, 14, 278, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('✉  AURORA POST — NIGHT RUN', 30, 38);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '600 14px system-ui, sans-serif';
  const target = nextTarget(s);
  ctx.fillText(target
    ? `Deliver to ring ${s.nextRing + 1} of 8`
    : 'All delivered — land on runway 36', 30, 62);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(`Parcels ${'●'.repeat(s.delivered)}${'○'.repeat(8 - s.delivered)}`, 30, 84);
  ctx.fillText(`Wind ${s.wind >= 0 ? '→' : '←'} ${Math.abs(Math.round(s.wind))} kt cross`, 150, 84);
}

function scoreCard(ctx, W, s) {
  panel(ctx, W - 196, 14, 180, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('SCORE', W - 32, 36);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(String(s.score).padStart(5, '0'), W - 32, 68);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '600 13px system-ui, sans-serif';
  const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
  ctx.fillText(`⏱ ${mins}:${String(secs).padStart(2, '0')}   ✉ ${s.delivered}/8`, W - 32, 92);
}

function targetArrow(ctx, W, H, s) {
  const rel = wrapAngle(targetBearing(s) - s.heading);
  const cx = W / 2, cy = 96;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rel);
  ctx.fillStyle = nextTarget(s) ? PALETTE.ringNext : PALETTE.good;
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(10, 10); ctx.lineTo(0, 4); ctx.lineTo(-10, 10);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(targetDistance(s))} m`, cx, cy + 34);
  void H;
}

function instrumentCluster(ctx, W, H, s) {
  const cockpit = s.camera === 'cockpit';
  const r = cockpit ? Math.min(86, H * 0.115) : Math.min(64, H * 0.088);
  const cy = H - r - 26;
  const startX = cockpit ? W / 2 - r * 2.25 : 34 + r;
  const gap = r * 2.25;
  panel(ctx, startX - r - 16, cy - r - 14, gap * 2 + r * 2 + 32, r * 2 + 28);
  gauge(ctx, startX, cy, r, 'SPEED', String(Math.round(s.speed)), 'kt',
    s.speed / 140, s.stall ? PALETTE.danger : '#7fd4ff');
  gauge(ctx, startX + gap, cy, r, 'ALTITUDE', String(altitudeFeet(s)), 'ft',
    s.y / 700, PALETTE.good);
  gauge(ctx, startX + gap * 2, cy, r, 'HEADING',
    String(Math.round(headingDegrees(s))).padStart(3, '0'), '°',
    headingDegrees(s) / 360, PALETTE.amber);

  // Throttle / fuel / hull stack, bottom right.
  const bw = 196, bx = W - bw - 30, by = H - 128;
  panel(ctx, bx - 16, by - 30, bw + 32, 118);
  bar(ctx, bx, by, bw, `THROTTLE ${Math.round(s.throttle * 100)}%`, s.throttle, '#7fd4ff');
  bar(ctx, bx, by + 36, bw, `FUEL ${Math.round(s.fuel)}%`, s.fuel / 100,
    s.fuel < 22 ? PALETTE.danger : PALETTE.amber);
  bar(ctx, bx, by + 72, bw, `HULL ${Math.round(s.hull)}%`, s.hull / 100,
    s.hull < 35 ? PALETTE.danger : PALETTE.good);
}

function warnings(ctx, W, H, s, time) {
  const notes = [];
  if (s.phase === 'flying' && s.stall) notes.push(['⚠ STALL — NOSE DOWN, ADD POWER', PALETTE.danger]);
  else if (s.phase === 'flying' && s.fuel < 18 && s.fuel > 0) notes.push(['⚠ LOW FUEL', PALETTE.amber]);
  else if (s.phase === 'flying' && s.message && time < s.messageUntil) {
    notes.push([s.message, PALETTE.ringNext]);
  }
  if (!notes.length) return;
  const [text, colour] = notes[0];
  ctx.font = '800 25px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 44;
  panel(ctx, W / 2 - w / 2, H * 0.20, w, 46);
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.shadowColor = colour; ctx.shadowBlur = 12;
  ctx.fillText(text, W / 2, H * 0.20 + 31);
  ctx.shadowBlur = 0;
}

export function drawHud(ctx, W, H, s, time) {
  missionCard(ctx, s);
  compassTape(ctx, W, s);
  scoreCard(ctx, W, s);
  if (s.phase === 'flying') targetArrow(ctx, W, H, s);
  instrumentCluster(ctx, W, H, s);
  warnings(ctx, W, H, s, time);
  ctx.fillStyle = 'rgba(157,184,216,0.85)';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Mouse steer · W/S throttle · Shift boost · C camera · M sound · R restart',
    W / 2, H - 10);
}

export function drawTitle(ctx, W, H, time) {
  ctx.fillStyle = 'rgba(5,10,24,0.38)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#52ffa8';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('✦  A U R O R A   P O S T  ✦', W / 2, H * 0.16);
  ctx.fillStyle = PALETTE.text;
  ctx.shadowColor = 'rgba(82,255,198,0.8)'; ctx.shadowBlur = 26;
  ctx.font = `900 ${Math.min(76, W * 0.062)}px system-ui, sans-serif`;
  ctx.fillText(TITLE.toUpperCase(), W / 2, H * 0.16 + 66);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(`${SUBTITLE} — eight parcels, one tank, one ice runway`, W / 2, H * 0.16 + 102);

  const bw = 430, bx = W / 2 - bw / 2, by = H * 0.16 + 132;
  panel(ctx, bx, by, bw, CONTROLS.length * 27 + 34);
  ctx.font = '600 15.5px system-ui, sans-serif';
  CONTROLS.forEach(([key, what], i) => {
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.amber;
    ctx.fillText(key, W / 2 - 14, by + 36 + i * 27);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(what, W / 2 + 14, by + 36 + i * 27);
  });
  const pulse = 0.72 + Math.sin(time * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = PALETTE.ringNext;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRESS ENTER OR CLICK TO TAKE OFF', W / 2, by + CONTROLS.length * 27 + 78);
  ctx.globalAlpha = 1;
}

export function drawEnd(ctx, W, H, s) {
  ctx.fillStyle = 'rgba(5,10,24,0.45)';
  ctx.fillRect(0, 0, W, H);
  const won = s.phase === 'landed';
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? PALETTE.good : PALETTE.danger;
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 24;
  ctx.font = `900 ${Math.min(64, W * 0.055)}px system-ui, sans-serif`;
  ctx.fillText(won ? 'MAIL DELIVERED ✓' : 'SORTIE OVER', W / 2, H * 0.30);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.text;
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(s.endReason, W / 2, H * 0.30 + 44);
  const bw = 420, bx = W / 2 - bw / 2, by = H * 0.30 + 74;
  panel(ctx, bx, by, bw, 150);
  ctx.font = '700 19px system-ui, sans-serif';
  const rows = [
    ['Parcels delivered', `${s.delivered} / 8`],
    ['Flight time', `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`],
    ['Fuel / hull left', `${Math.round(s.fuel)}% / ${Math.round(s.hull)}%`],
    ['Final score', String(s.score)],
  ];
  rows.forEach(([k, v], i) => {
    ctx.textAlign = 'left'; ctx.fillStyle = PALETTE.dim;
    ctx.fillText(k, bx + 34, by + 40 + i * 34);
    ctx.textAlign = 'right'; ctx.fillStyle = PALETTE.text;
    ctx.fillText(v, bx + bw - 34, by + 40 + i * 34);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ringNext;
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('PRESS R OR ENTER TO FLY AGAIN', W / 2, by + 196);
}
