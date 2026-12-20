// SKYLINE EXPRESS — heads-up display (v4).
// The HUD frames the edges of the 1280x800 frame: compass tape across the
// top, speed tape left, altitude tape right, minimap top-right, and a slim
// translucent bottom strip (96 px, 12% of height) with big ALT / SPD / HDG /
// SCORE digits. Every number is engine state.

import { RINGS, AIRCRAFT, SHIFTS, countsLine, segmentAt, ROUTE_LENGTH } from './data.js';
import { W, H, clamp, txt, txtShadow, fmtTime, panel, rr } from './palette.js';
import { altitude, heading, windAt, rivalDelta } from './engine.js';
import { RIVALS } from './data.js';

const INK = '#eaf6ff';
const DIM = 'rgba(220,238,255,0.75)';
const GLASS = 'rgba(8,20,40,0.62)';
const EDGE = 'rgba(160,210,255,0.5)';

export function drawCompassTape(ctx, st) {
  const x0 = 380, x1 = 900, y = 12, h = 40;
  panel(ctx, x0, y, x1 - x0, h, 10, GLASS, EDGE);
  const hdg = heading(st);
  ctx.save();
  rr(ctx, x0 + 4, y + 4, x1 - x0 - 8, h - 8, 8); ctx.clip();
  for (let d = -75; d <= 75; d += 5) {
    const deg = ((hdg + d) % 360 + 360) % 360;
    const x = 640 + d * 3.4;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, y + h - 8); ctx.lineTo(x, y + h - (major ? 20 : 13)); ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10).padStart(2, '0');
      txt(ctx, label, x, y + 13, 13, INK, 'center', 800);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath(); ctx.moveTo(640, y + h - 4); ctx.lineTo(632, y + h + 6); ctx.lineTo(648, y + h + 6); ctx.closePath(); ctx.fill();
  txt(ctx, `${String(hdg).padStart(3, '0')}°`, 640, y - 2, 15, '#ffd34d', 'center', 900);
}

function drawVerticalTape(ctx, x, label, value, min, max, unit, color) {
  const y0 = 190, y1 = 550, w = 74;
  panel(ctx, x, y0, w, y1 - y0, 12, GLASS, EDGE);
  const cy = (y0 + y1) / 2;
  const span = max - min;
  const step = span / 10;
  ctx.save();
  rr(ctx, x + 3, y0 + 26, w - 6, y1 - y0 - 32, 9); ctx.clip();
  for (let v = Math.floor((value - span / 2) / step) * step; v <= value + span / 2; v += step) {
    if (v < min) continue;
    const y = cy - (v - value) / span * (y1 - y0 - 60);
    if (y < y0 + 24 || y > y1 - 8) continue;
    ctx.strokeStyle = DIM; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + w - 16, y); ctx.lineTo(x + w - 6, y); ctx.stroke();
    txt(ctx, String(Math.round(v)), x + w - 20, y, 12, DIM, 'right', 700);
  }
  ctx.restore();
  txt(ctx, label, x + w / 2, y0 + 14, 13, color, 'center', 900);
  panel(ctx, x - 4, cy - 21, w + 8, 42, 9, 'rgba(8,20,40,0.9)', color);
  txt(ctx, String(Math.round(value)), x + w / 2, cy - 4, 24, '#ffffff', 'center', 900);
  txt(ctx, unit, x + w / 2, cy + 13, 10, DIM, 'center', 700);
}

export function drawSpeedTape(ctx, st) {
  drawVerticalTape(ctx, 16, 'SPD', st.speed * 3.6, 0, 500, 'KM/H', '#7fd8ff');
}
export function drawAltitudeTape(ctx, st) {
  drawVerticalTape(ctx, W - 90, 'ALT', altitude(st), 0, 2000, 'METRES', '#ffd34d');
}

export function drawMinimap(ctx, st) {
  const x = W - 228, y = 64, w = 212, h = 128;
  panel(ctx, x, y, w, h, 12, GLASS, EDGE);
  txt(ctx, 'ROUTE MAP', x + 12, y + 15, 12, DIM, 'left', 800);
  const mx = (s) => x + 14 + (s / ROUTE_LENGTH) * (w - 28);
  const my = (s) => y + h - 26 - (s / ROUTE_LENGTH) * (h - 58) + Math.sin(s * 0.0016) * 5;
  ctx.strokeStyle = 'rgba(160,210,255,0.7)'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let s = 0; s <= ROUTE_LENGTH; s += 160) {
    const px = mx(s), py = my(s);
    if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (let i = 0; i < RINGS.length; i++) {
    const r = RINGS[i];
    ctx.fillStyle = st.ringState[i] > 0 ? '#51ff9e' : st.ringState[i] < 0 ? '#8a94a6' : i === st.nextRing ? '#ffd34d' : '#7fd8ff';
    ctx.beginPath(); ctx.arc(mx(r.s), my(r.s), i === st.nextRing ? 3.4 : 2, 0, 7); ctx.fill();
  }
  RIVALS.forEach((r, i) => {
    const d = rivalDelta(st, i);
    const rs = clamp(st.s + d * 85, 0, ROUTE_LENGTH);
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.arc(mx(rs), my(rs) - 6, 3, 0, 7); ctx.fill();
  });
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(mx(st.s), my(st.s), 4.4, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mx(st.s), my(st.s), 7.4, 0, 7); ctx.stroke();
  const seg = segmentAt(st.s);
  txt(ctx, seg.name, x + w - 12, y + 15, 12, '#ffd34d', 'right', 900);
}

export function drawTitleBlock(ctx, st, beat) {
  const big = beat === 'dawn';
  const tx = 104, ty = big ? 134 : 116;
  txtShadow(ctx, 'SKYLINE EXPRESS', tx, ty, big ? 52 : 34, '#ffffff', 'left', 900);
  txtShadow(ctx, 'COURIER FLIGHT · 36 GATES TO THE SUMMIT', tx + 2, ty + (big ? 34 : 26), big ? 17 : 13, '#ffe9b0', 'left', 800);
  const line = countsLine();
  ctx.font = `800 ${big ? 17 : 14}px system-ui, Arial, sans-serif`;
  const tw = ctx.measureText(line).width + 28;
  panel(ctx, tx, ty + (big ? 50 : 40), tw, big ? 34 : 28, 9, 'rgba(8,20,40,0.72)', 'rgba(255,211,77,0.7)');
  txt(ctx, line, tx + 14, ty + (big ? 67 : 54), big ? 17 : 14, '#ffd34d', 'left', 800);
  // rival delta chips under the counts strip, clear of the hero ring
  RIVALS.forEach((r, i) => {
    const d = rivalDelta(st, i);
    const cx = tx + i * 150, cy = ty + (big ? 96 : 78);
    panel(ctx, cx, cy, 140, 30, 8, GLASS, r.color);
    txt(ctx, `${r.name} ${d >= 0 ? '+' : ''}${d.toFixed(1)}s`, cx + 70, cy + 15, 14, '#ffffff', 'center', 800);
  });
}

export function drawMissionBanner(ctx, st) {
  const seg = segmentAt(st.s);
  const label = seg.mission;
  ctx.font = '800 16px system-ui, Arial, sans-serif';
  const tw = ctx.measureText(label).width + 36;
  const x = 640 - tw / 2, y = 62;
  panel(ctx, x, y, tw, 32, 9, 'rgba(8,20,40,0.66)', 'rgba(255,211,77,0.55)');
  txt(ctx, label, 640, y + 16, 16, '#ffe9b0', 'center', 800);
}

export function drawEventToast(ctx, st, cx = 880) {
  const ev = st.events[st.events.length - 1];
  if (!ev || st.t - ev.at > 1.7) return;
  const big = ev.kind === 'PERFECT';
  txtShadow(ctx, ev.text, cx, 180, big ? 38 : 30, big ? '#ffe066' : '#bfe9ff', 'center', 900);
}

export function drawObjectiveChip(ctx, st) {
  if (st.nextRing >= RINGS.length) {
    panel(ctx, 520, 640, 240, 34, 9, GLASS, '#51ff9e');
    txt(ctx, 'FINAL APPROACH · LAND LOW', 640, 657, 15, '#b9ffd9', 'center', 800);
    return;
  }
  const ring = RINGS[st.nextRing];
  const dist = Math.max(0, Math.round(ring.s - st.s));
  const arrow = ring.du - st.u > 12 ? '▶' : ring.du - st.u < -12 ? '◀' : '▲';
  panel(ctx, 500, 640, 280, 34, 9, GLASS, 'rgba(255,211,77,0.65)');
  txt(ctx, `${arrow} RING ${ring.n} · ${dist} m`, 640, 657, 17, '#ffd34d', 'center', 900);
}

export function drawBottomStrip(ctx, st) {
  const y = H - 96;
  ctx.fillStyle = 'rgba(6,16,34,0.78)';
  ctx.fillRect(0, y, W, 96);
  ctx.fillStyle = 'rgba(160,210,255,0.55)';
  ctx.fillRect(0, y, W, 2);
  const cells = [
    ['ALT', `${Math.round(altitude(st))}`, 'm', '#ffd34d'],
    ['SPD', `${Math.round(st.speed * 3.6)}`, 'km/h', '#7fd8ff'],
    ['HDG', `${String(heading(st)).padStart(3, '0')}°`, '', '#b9ffd9'],
    ['SCORE', `${st.score}`, '', '#ffffff'],
  ];
  cells.forEach((c, i) => {
    const x = 36 + i * 196;
    txt(ctx, c[0], x, y + 22, 14, DIM, 'left', 800);
    txt(ctx, c[1], x, y + 58, 42, c[3], 'left', 900);
    if (c[2]) txt(ctx, c[2], x + ctx.measureText(c[1]).width + 8, y + 66, 14, DIM, 'left', 700);
  });
  // fuel bar, rings, time, multiplier, wind on the right half
  const fx = 830;
  txt(ctx, 'FUEL', fx, y + 22, 14, DIM, 'left', 800);
  const tank = AIRCRAFT[st.aircraftIdx].tank;
  const frac = clamp(st.fuel / tank, 0, 1);
  panel(ctx, fx, y + 34, 180, 16, 6, 'rgba(255,255,255,0.14)', EDGE);
  ctx.fillStyle = frac < 0.22 ? '#ff5a5a' : '#51ff9e';
  if (frac > 0.01) { rr(ctx, fx + 2, y + 36, (176) * frac, 12, 5); ctx.fill(); }
  txt(ctx, `${Math.round(st.fuel)}`, fx + 190, y + 42, 20, '#ffffff', 'left', 900);
  txt(ctx, `RINGS ${st.ringsHit}/${RINGS.length}`, fx, y + 72, 19, '#ffd34d', 'left', 900);
  txt(ctx, `TIME ${fmtTime(st.t)}`, fx + 150, y + 72, 19, INK, 'left', 900);
  txt(ctx, `×${st.mult.toFixed(2).replace(/0$/, '')}`, fx + 300, y + 72, 19, '#ffe066', 'left', 900);
  const w = windAt(st);
  txt(ctx, `WIND ${w >= 0 ? '+' : ''}${Math.round(w * 1.94)} KT`, fx + 300, y + 30, 15, Math.abs(w) > 12 ? '#ffb37a' : DIM, 'left', 800);
  txt(ctx, SHIFTS[st.shiftIdx].name, fx + 300, y + 52, 11, DIM, 'left', 700);
}

export function drawFlightHUD(ctx, view, beat) {
  const st = view.st;
  drawTitleBlock(ctx, st, beat);
  drawCompassTape(ctx, st);
  drawMissionBanner(ctx, st);
  drawSpeedTape(ctx, st);
  drawAltitudeTape(ctx, st);
  drawMinimap(ctx, st);
  drawEventToast(ctx, st);
  drawObjectiveChip(ctx, st);
  drawBottomStrip(ctx, st);
  if (view.autopilot) txt(ctx, 'AUTOPILOT', 640, 170, 15, '#7fd8ff', 'center', 900);
}

export function drawTitleScreen(ctx, view) {
  const st = view.st;
  ctx.fillStyle = 'rgba(6,16,34,0.45)';
  ctx.fillRect(0, 0, W, H);
  txtShadow(ctx, 'SKYLINE EXPRESS', 640, 92, 72, '#ffffff', 'center', 900);
  txtShadow(ctx, 'COURIER FLIGHT · DAWN COAST TO NIGHT SUMMIT', 640, 138, 20, '#ffe9b0', 'center', 800);
  const line = countsLine();
  ctx.font = '800 19px system-ui, Arial, sans-serif';
  const tw = ctx.measureText(line).width + 36;
  panel(ctx, 640 - tw / 2, 162, tw, 38, 10, 'rgba(8,20,40,0.8)', 'rgba(255,211,77,0.7)');
  txt(ctx, line, 640, 181, 19, '#ffd34d', 'center', 800);

  // shift list, left
  panel(ctx, 90, 230, 470, 430, 14, 'rgba(8,20,40,0.82)', EDGE);
  txt(ctx, 'CAMPAIGN — CHOOSE YOUR SHIFT', 114, 258, 17, DIM, 'left', 800);
  SHIFTS.forEach((sh, i) => {
    const y = 292 + i * 30;
    const sel = i === view.shiftIdx;
    if (sel) panel(ctx, 106, y - 14, 438, 28, 8, 'rgba(255,211,77,0.22)', '#ffd34d');
    txt(ctx, sh.name, 120, y, 16, sel ? '#ffffff' : INK, 'left', sel ? 900 : 700);
    const grade = view.grades[i];
    if (grade) txt(ctx, grade, 528, y, 17, grade === 'S' ? '#ffe066' : '#b9ffd9', 'right', 900);
  });
  // aircraft + controls, right
  panel(ctx, 720, 230, 470, 430, 14, 'rgba(8,20,40,0.82)', EDGE);
  const plane = AIRCRAFT[view.aircraftIdx];
  txt(ctx, 'AIRCRAFT', 744, 258, 17, DIM, 'left', 800);
  txt(ctx, plane.name, 744, 290, 30, '#ffffff', 'left', 900);
  txt(ctx, `TOP ${Math.round(plane.top * 3.6)} KM/H · AGILITY ${plane.agility.toFixed(2)} · TANK ${plane.tank}`, 744, 322, 16, INK, 'left', 700);
  ctx.fillStyle = plane.color;
  rr(ctx, 744, 338, 120, 22, 8); ctx.fill();
  ctx.fillStyle = plane.accent;
  rr(ctx, 876, 338, 60, 22, 8); ctx.fill();
  txt(ctx, '← → AIRCRAFT · ↑ ↓ SHIFT', 744, 386, 15, DIM, 'left', 700);
  txt(ctx, 'FLY', 744, 428, 17, DIM, 'left', 800);
  const lines = [
    'ARROWS / WASD — PITCH & ROLL',
    'W/S OR MOUSE — THROTTLE & STEER',
    'SPACE BRAKE · SHIFT BOOST',
    'C COCKPIT · H AUTOPILOT · P PAUSE',
    'THREAD GOLD RINGS · SCOOP FUEL PODS',
    'LAND LOW ON THE SUMMIT PLATFORM',
  ];
  lines.forEach((l, i) => txt(ctx, l, 744, 458 + i * 27, 16, INK, 'left', 700));
  txtShadow(ctx, 'ENTER OR CLICK TO FLY', 640, 706, 28, '#ffd34d', 'center', 900);
  void st;
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6,16,34,0.6)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 440, 300, 400, 190, 16, 'rgba(8,20,40,0.92)', EDGE);
  txt(ctx, 'PAUSED', 640, 348, 36, '#ffffff', 'center', 900);
  txt(ctx, 'P RESUME · R RESTART SHIFT', 640, 396, 17, INK, 'center', 700);
  txt(ctx, 'C COCKPIT · H AUTOPILOT · M SOUND', 640, 428, 17, INK, 'center', 700);
}
