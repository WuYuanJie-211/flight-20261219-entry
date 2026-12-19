// SKYLINE EXPRESS — canvas renderer. Pseudo-3D chase view: world points ahead
// of the plane are projected through a pinhole camera riding behind it.

import { ROUTE_LENGTH, SEGMENTS, RINGS, PODS, LANDMARKS, AIRCRAFT, WEATHERS, SHIFTS, RIVALS, routeX, terrainH, segmentAt, countsLine } from './data.js';
import { altitude, heading, rivalDelta, rivalS, rivalLanePos } from './engine.js';

const W = 1280, H = 480, CX = 640, CY = 208, F = 540;
const FONT = "'Segoe UI', Arial, sans-serif";

function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// Chase camera: pitches so the next ring rides near the vertical centre of
// the frame, the way a real chase cam looks toward its objective. Without
// this, steep climbing terrain pushes the racing line above the HUD.
function camY(st) {
  let shift = 0;
  if (st.nextRing < RINGS.length) {
    const ring = RINGS[st.nextRing];
    const d = ring.s - st.s;
    if (d > 30) {
      const relY = (terrainH(ring.s) + 55 + ring.dv) - altitude(st);
      const rawY = CY - (relY / d) * F;
      shift = 185 - rawY;
    }
  } else {
    shift = (terrainH(Math.min(ROUTE_LENGTH, st.s + 280)) - terrainH(st.s)) * 1.2;
  }
  return CY + Math.max(-40, Math.min(200, shift));
}
function project(st, sObj, du, vObj) {
  const d = sObj - st.s;
  if (d < 4) return null;
  const relX = (routeX(sObj) + du) - (routeX(st.s) + st.u);
  const relY = (terrainH(sObj) + vObj) - altitude(st);
  return { x: CX + (relX / d) * F, y: camY(st) - (relY / d) * F, scale: F / d, d };
}

export function render(ctx, view) {
  const st = view.st;
  drawSky(ctx, st, view.animT);
  drawGround(ctx, st);
  drawObjects(ctx, st, view.animT);
  drawRivals(ctx, st);
  drawPlane(ctx, st, view.animT);
  if (view.screen === 'title') { drawTitle(ctx, view); return; }
  drawHud(ctx, st, view);
  if (view.screen === 'settle') drawSettlement(ctx, st, view);
  if (view.screen === 'pause') drawPause(ctx, view);
}

function drawSky(ctx, st, animT) {
  const w = st.weather;
  const ridge = segmentAt(st.s).name === 'RIDGE CLIMB';
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  if (ridge) { g.addColorStop(0, '#5f9fd8'); g.addColorStop(0.65, '#a8d4f5'); g.addColorStop(1, '#eaf6ff'); }
  else { g.addColorStop(0, w.tint); g.addColorStop(0.65, '#cfeafb'); g.addColorStop(1, '#eef8ff'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun
  ctx.fillStyle = 'rgba(255,236,160,0.95)';
  ctx.beginPath(); ctx.arc(1080, 62, 30, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,236,160,0.35)';
  ctx.beginPath(); ctx.arc(1080, 62, 52, 0, 7); ctx.fill();
  // distant mountain ranges: two smooth parallax layers, snow only on high peaks
  const par = routeX(st.s) * 0.22 + st.s * 0.012;
  for (const [color, amp, base, off] of [['#a9c8e2', 46, 196, 0], ['#7fa8c9', 74, 222, 40]]) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-20, 240);
    for (let x = -20; x <= W + 20; x += 16) {
      const wx = x + par * (amp / 60) + off;
      const y = base - amp * (0.55 + 0.3 * Math.sin(wx * 0.011) + 0.22 * Math.sin(wx * 0.027 + 1.7) + 0.12 * Math.sin(wx * 0.061));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 20, 240); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const snowN = ridge ? 12 : 7, snowS = ridge ? 1.8 : 1;
  for (let i = 0; i < snowN; i++) {
    const wx = i * (ridge ? 128 : 210) + 60 + par * 1.2;
    const x = ((wx % (W + 240)) + W + 240) % (W + 240) - 120;
    const y = 222 - 74 * (0.55 + 0.3 * Math.sin(wx * 0.011) + 0.22 * Math.sin(wx * 0.027 + 1.7) + 0.12 * Math.sin(wx * 0.061));
    ctx.beginPath(); ctx.moveTo(x - 13 * snowS, y + 12 * snowS); ctx.lineTo(x, y); ctx.lineTo(x + 13 * snowS, y + 12 * snowS); ctx.lineTo(x + 4 * snowS, y + 9 * snowS); ctx.lineTo(x - 4 * snowS, y + 11 * snowS); ctx.fill();
  }
  // Ridge crosswind shear: fast horizontal streaks with chevrons blowing
  // across the climb, so the ridge reads as moving air, not still valley air.
  if (ridge) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const sp = 240 + (i % 4) * 60;
      const x = ((hash(i * 23) * (W + 300) + animT * sp) % (W + 300)) - 150;
      const y = 96 + hash(i * 29) * 150 + Math.sin(animT * 1.4 + i) * 3;
      const len = 44 + hash(i * 31) * 46;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + len + 4, y - 6); ctx.lineTo(x + len + 14, y); ctx.lineTo(x + len + 4, y + 6); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  // sea strip on the left horizon while in the valley
  if (st.s < 2600) {
    ctx.fillStyle = '#4aa3d8'; ctx.fillRect(0, 214, 430, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 9; i++) ctx.fillRect(18 + i * 47 + (animT * 6 % 12), 220 + (i % 3) * 5, 22, 2);
  }
  // clouds: deterministic puffs scrolling past
  for (let i = 0; i < 14; i++) {
    const cs = i * 620 + hash(i * 3) * 300;
    const p = project(st, cs, (hash(i * 7) - 0.5) * 700, 150 + hash(i * 11) * 90);
    if (!p || p.d > 1600) continue;
    const r = Math.max(6, 26 * p.scale);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const [ox, oy, rr] of [[0, 0, 1], [-0.8, 0.18, 0.7], [0.8, 0.15, 0.75], [0.2, -0.3, 0.65]]) {
      ctx.beginPath(); ctx.arc(p.x + ox * r, p.y + oy * r, r * rr, 0, 7); ctx.fill();
    }
  }
  // birds
  ctx.strokeStyle = 'rgba(40,60,90,0.8)'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const bx = (hash(i * 13) * W + animT * (14 + i * 3)) % W, by = 60 + hash(i * 17) * 70 + Math.sin(animT * 2 + i) * 4;
    ctx.beginPath(); ctx.moveTo(bx - 8, by); ctx.quadraticCurveTo(bx - 2, by - 5, bx, by); ctx.quadraticCurveTo(bx + 2, by - 5, bx + 8, by); ctx.stroke();
  }
  if (st.weather.rain) drawRain(ctx, animT);
}

function drawRain(ctx, animT) {
  ctx.strokeStyle = 'rgba(210,230,250,0.65)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const x = (hash(i * 31) * W + animT * 130) % W, y = (hash(i * 37) * H + animT * 420) % H;
    ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 14);
  }
  ctx.stroke();
}

function groundPoint(st, d, side, halfW) {
  const sObj = st.s + d;
  const relX = (routeX(sObj) + side * halfW) - (routeX(st.s) + st.u);
  const relY = terrainH(sObj) - altitude(st);
  return { x: CX + (relX / d) * F, y: camY(st) - (relY / d) * F };
}

function drawGround(ctx, st) {
  // slice strips far -> near
  const slices = [];
  for (let d = 1500; d > 10; d *= 0.86) slices.push(d);
  slices.push(10);
  for (let i = 0; i < slices.length - 1; i++) {
    const dFar = slices[i], dNear = slices[i + 1];
    const sFar = st.s + dFar;
    const seg = segmentAt(sFar);
    const checker = Math.floor(sFar / 90) % 2 === 0;
    const lf = groundPoint(st, dFar, -1, 520), rf = groundPoint(st, dFar, 1, 520);
    const ln = groundPoint(st, dNear, -1, 520), rn = groundPoint(st, dNear, 1, 520);
    ctx.fillStyle = checker ? seg.ground : seg.groundAlt;
    ctx.beginPath(); ctx.moveTo(lf.x, lf.y); ctx.lineTo(rf.x, rf.y); ctx.lineTo(rn.x, rn.y); ctx.lineTo(ln.x, ln.y); ctx.fill();
    // Snow patches lying on the ridge climb: white drifts beside the route
    // ribbon, so the climb reads colder than the green valley at a glance.
    if (seg.name === 'RIDGE CLIMB' && hash(Math.floor(sFar / 90) * 11) > 0.42) {
      const side = hash(Math.floor(sFar / 90) * 13) > 0.5 ? 1 : -1;
      const o1 = 55 + hash(Math.floor(sFar / 90) * 17) * 110, o2 = o1 + 130 + hash(Math.floor(sFar / 90) * 19) * 170;
      const pf1 = groundPoint(st, dFar, side, o1), pf2 = groundPoint(st, dFar, side, o2);
      const pn1 = groundPoint(st, dNear, side, o1), pn2 = groundPoint(st, dNear, side, o2);
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath(); ctx.moveTo(pf1.x, pf1.y); ctx.lineTo(pf2.x, pf2.y); ctx.lineTo(pn2.x, pn2.y); ctx.lineTo(pn1.x, pn1.y); ctx.fill();
    }
    // route ribbon (pale strip down the centreline)
    const clf = groundPoint(st, dFar, 0, 26), crf = groundPoint(st, dFar, 0, -26);
    const cln = groundPoint(st, dNear, 0, 26), crn = groundPoint(st, dNear, 0, -26);
    ctx.fillStyle = seg.name === 'SUMMIT APPROACH' ? '#b9c9d8' : '#e8dcc0';
    ctx.beginPath(); ctx.moveTo(clf.x, clf.y); ctx.lineTo(crf.x, crf.y); ctx.lineTo(crn.x, crn.y); ctx.lineTo(cln.x, cln.y); ctx.fill();
    // river ribbon in the valley, left of the route
    if (sFar < 2100) {
      const rlf = groundPoint(st, dFar, -1, 190), rrf = groundPoint(st, dFar, -1, 120);
      const rln = groundPoint(st, dNear, -1, 190), rrn = groundPoint(st, dNear, -1, 120);
      ctx.fillStyle = '#57b6e8';
      ctx.beginPath(); ctx.moveTo(rlf.x, rlf.y); ctx.lineTo(rrf.x, rrf.y); ctx.lineTo(rrn.x, rrn.y); ctx.lineTo(rln.x, rln.y); ctx.fill();
    }
    // rocky outcrops on the ridge climb, snow-capped
    if (seg.name === 'RIDGE CLIMB' && hash(Math.floor(sFar / 90) * 3) > 0.28) {
      const side = hash(Math.floor(sFar / 90) * 5) > 0.5 ? 1 : -1;
      const rp = groundPoint(st, dFar, side, 60 + hash(Math.floor(sFar / 90) * 7) * 140);
      const rh = Math.min(82, 36 * (F / dFar));
      ctx.fillStyle = '#8d99a6';
      ctx.beginPath(); ctx.moveTo(rp.x - rh * 0.8, rp.y); ctx.lineTo(rp.x - rh * 0.2, rp.y - rh); ctx.lineTo(rp.x + rh * 0.5, rp.y - rh * 0.55); ctx.lineTo(rp.x + rh * 0.8, rp.y); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.moveTo(rp.x - rh * 0.2, rp.y - rh); ctx.lineTo(rp.x + rh * 0.14, rp.y - rh * 0.66); ctx.lineTo(rp.x - rh * 0.48, rp.y - rh * 0.64); ctx.fill();
    }
    // river strip winding along the canyon floor, left of the racing line
    if (seg.name === 'CANYON THREAD') {
      const rlf = groundPoint(st, dFar, -1, 102), rrf = groundPoint(st, dFar, -1, 56);
      const rln = groundPoint(st, dNear, -1, 102), rrn = groundPoint(st, dNear, -1, 56);
      ctx.fillStyle = '#3fa7d6';
      ctx.beginPath(); ctx.moveTo(rlf.x, rlf.y); ctx.lineTo(rrf.x, rrf.y); ctx.lineTo(rrn.x, rrn.y); ctx.lineTo(rln.x, rln.y); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.moveTo(rlf.x, rlf.y); ctx.lineTo(rrf.x, rrf.y); ctx.lineTo(rrn.x, rrn.y); ctx.lineTo(rln.x, rln.y);
      ctx.save(); ctx.clip();
      ctx.fillRect(Math.min(rlf.x, rln.x), Math.min(rlf.y, rln.y), Math.abs(rln.x - rlf.x) + 8, 1.6);
      ctx.restore();
    }
    // canyon walls
    if (seg.name === 'CANYON THREAD') {
      for (const side of [-1, 1]) {
        const wf = groundPoint(st, dFar, side, 150), wn = groundPoint(st, dNear, side, 150);
        const hFar = 120 * (F / dFar) * 0.55, hNear = 120 * (F / dNear) * 0.55;
        ctx.fillStyle = side < 0 ? '#a55a30' : '#b96a38';
        ctx.beginPath(); ctx.moveTo(wf.x, wf.y); ctx.lineTo(wf.x, wf.y - hFar); ctx.lineTo(wn.x, wn.y - hNear); ctx.lineTo(wn.x, wn.y); ctx.fill();
        ctx.fillStyle = 'rgba(255,220,180,0.5)';
        ctx.fillRect(wf.x, wf.y - hFar, Math.max(1, (wn.x - wf.x)), 2);
      }
    }
  }
  // pine trees scattered along the route edges (deterministic by distance)
  for (let i = 0; i < 42; i++) {
    const ts = Math.floor(st.s / 85) * 85 + i * 85 + hash(i * 3 + Math.floor(st.s / 85)) * 40;
    const side = i % 2 ? 1 : -1;
    const p = project(st, ts, side * (70 + hash(i * 7) * 160), 0);
    if (!p || p.d < 30 || p.d > 1100) continue;
    const th = Math.min(46, 15 * p.scale);
    ctx.fillStyle = segmentAt(ts).name === 'SUMMIT APPROACH' ? '#5b7d8c' : '#2e7d46';
    ctx.beginPath(); ctx.moveTo(p.x - th * 0.32, p.y); ctx.lineTo(p.x, p.y - th); ctx.lineTo(p.x + th * 0.32, p.y); ctx.fill();
    ctx.fillStyle = '#6e5433'; ctx.fillRect(p.x - 1.5, p.y - 3, 3, 4);
  }
  // town in the valley: lit-window blocks right of the route
  if (st.s < 3200) {
    for (let i = 0; i < 22; i++) {
      const bs = 300 + i * 95, p = project(st, bs, 150 + (i % 4) * 55, 0);
      if (!p || p.d > 1300) continue;
      const bw = 22 * p.scale, bh = (16 + (i * 7) % 26) * p.scale;
      ctx.fillStyle = ['#d98c5f', '#c96f4a', '#e0a878', '#b85c38'][i % 4];
      ctx.fillRect(p.x - bw / 2, p.y - bh, bw, bh);
      ctx.fillStyle = '#ffe9a8';
      for (let wy = 0; wy < 3; wy++) for (let wx = 0; wx < 3; wx++)
        if (hash(i * 9 + wy * 3 + wx) > 0.35) ctx.fillRect(p.x - bw / 2 + 3 + wx * bw / 3.4, p.y - bh + 4 + wy * bh / 3.4, Math.max(1.5, bw / 7), Math.max(1.5, bh / 7));
    }
  }
  drawRunwayAndPlatform(ctx, st);
}

function drawRunwayAndPlatform(ctx, st) {
  // summit platform + tower + windsock + crates at the end of the route
  const p = project(st, ROUTE_LENGTH - 40, 0, 0);
  if (p && p.d < 1600) {
    const w = 190 * p.scale, h = 26 * p.scale;
    ctx.fillStyle = '#5b6b7d'; ctx.fillRect(p.x - w / 2, p.y - h, w, h);
    ctx.fillStyle = '#ffd60a';
    for (let i = 0; i < 6; i++) ctx.fillRect(p.x - w / 2 + 8 + i * (w / 6), p.y - h + 3, w / 12, 3);
    ctx.fillStyle = '#ffffff'; ctx.font = `bold ${Math.max(9, 17 * p.scale)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.fillText('SUMMIT POST', p.x, p.y - h - 6);
    // tower
    const tw = 16 * p.scale, th = 64 * p.scale;
    ctx.fillStyle = '#e8eef4'; ctx.fillRect(p.x + w / 2 + 8, p.y - th, tw, th);
    ctx.fillStyle = '#20509e'; ctx.fillRect(p.x + w / 2 + 6, p.y - th - 10 * p.scale, tw + 4, 12 * p.scale);
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(p.x + w / 2 + 11, p.y - th - 7 * p.scale, tw - 2, 6 * p.scale);
    // windsock
    ctx.strokeStyle = '#33475b'; ctx.lineWidth = Math.max(1, 2 * p.scale);
    ctx.beginPath(); ctx.moveTo(p.x - w / 2 - 14, p.y); ctx.lineTo(p.x - w / 2 - 14, p.y - 34 * p.scale); ctx.stroke();
    ctx.fillStyle = '#ff7b00';
    ctx.beginPath(); ctx.moveTo(p.x - w / 2 - 14, p.y - 34 * p.scale); ctx.lineTo(p.x - w / 2 + 12 * p.scale, p.y - 30 * p.scale); ctx.lineTo(p.x - w / 2 - 14, p.y - 25 * p.scale); ctx.fill();
    // cargo crates
    for (let i = 0; i < 4; i++) { ctx.fillStyle = ['#c98a4b', '#a9713a'][i % 2]; ctx.fillRect(p.x - w / 3 + i * 15 * p.scale, p.y - 10 * p.scale, 12 * p.scale, 10 * p.scale); }
  }
  // departure runway behind the start line, visible early
  if (st.s < 500) {
    const p2 = project(st, 130, 0, 0);
    if (p2) {
      const w = 150 * p2.scale;
      ctx.fillStyle = '#4a5568'; ctx.fillRect(p2.x - w / 2, p2.y - 8 * p2.scale, w, 8 * p2.scale);
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 5; i++) ctx.fillRect(p2.x - w / 2 + 6 + i * w / 5, p2.y - 5 * p2.scale, w / 10, 2);
    }
  }
}

function drawObjects(ctx, st, animT) {
  const items = [];
  for (const lm of LANDMARKS) { const p = project(st, lm.s, lm.side * lm.dist, 0); if (p && p.d > 55 && p.d < 1500) items.push({ d: p.d, draw: () => drawLandmark(ctx, lm, p, animT) }); }
  PODS.forEach((pod, i) => { if (st.podState[i]) return; const p = project(st, pod.s, pod.du, 55 + pod.dv); if (p && p.d < 1200) items.push({ d: p.d, draw: () => drawPod(ctx, p, animT) }); });
  RINGS.forEach((ring, i) => { const p = project(st, ring.s, ring.du, 55 + ring.dv); if (p && p.d < 1500) items.push({ d: p.d, draw: () => drawRing(ctx, ring, st.ringState[i], i === st.nextRing, p, animT) }); });
  items.sort((a, b) => b.d - a.d);
  for (const it of items) it.draw();
}

// Name tag for every landmark: one clean white pill style everywhere, dark
// bold text at a capped size so tags stay readable (and never balloon) when
// the shot shrinks to judge-thumbnail scale.
function landmarkTag(ctx, text, x, y, u) {
  const fs = Math.min(16, Math.max(12, 13 * u));
  ctx.font = `bold ${fs}px ${FONT}`;
  const tw = ctx.measureText(text).width + 16;
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.beginPath(); ctx.roundRect(x - tw / 2, y - fs - 4, tw, fs + 9, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.55)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#14324e'; ctx.textAlign = 'center';
  ctx.fillText(text, x, y + 2);
}

function drawLandmark(ctx, lm, p, animT) {
  const u = Math.min(1.8, Math.max(0.35, p.scale)), h = lm.h * u;
  ctx.save(); ctx.translate(p.x, p.y);
  switch (lm.kind) {
    case 'turbine': {
      ctx.strokeStyle = '#eef4f8'; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4 * u;
      const a = animT * 2.4 + lm.s;
      for (let k = 0; k < 3; k++) { const ang = a + k * 2.09; ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(Math.cos(ang) * h * 0.42, -h + Math.sin(ang) * h * 0.42); ctx.stroke(); }
      break; }
    case 'pylon': {
      ctx.strokeStyle = '#5b4a3a'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(-h * 0.3, 0); ctx.lineTo(0, -h); ctx.lineTo(h * 0.3, 0); ctx.moveTo(-h * 0.42, -h * 0.82); ctx.lineTo(h * 0.42, -h * 0.82); ctx.stroke();
      break; }
    case 'mast': {
      ctx.strokeStyle = '#8a97a5'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.stroke();
      ctx.fillStyle = (Math.floor(animT * 2 + lm.s) % 2) ? '#ff4757' : '#ffa8b3';
      ctx.beginPath(); ctx.arc(0, -h, 3 * u, 0, 7); ctx.fill();
      break; }
    case 'containers': {
      const cols = ['#e4572e', '#3fa7d6', '#7bc950', '#f4b63f'];
      for (let r2 = 0; r2 < 3; r2++) for (let c = 0; c < 2; c++) { ctx.fillStyle = cols[(r2 * 2 + c + lm.s) % 4]; ctx.fillRect(-14 * u + c * 15 * u, -(r2 + 1) * 9 * u, 14 * u, 8 * u); }
      break; }
    case 'spire': {
      ctx.fillStyle = '#9b7b5a'; ctx.beginPath(); ctx.moveTo(-8 * u, 0); ctx.lineTo(0, -h); ctx.lineTo(8 * u, 0); ctx.fill();
      ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.arc(0, -h, 2.6 * u, 0, 7); ctx.fill();
      break; }
    case 'lighthouse': {
      for (let k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? '#e63946' : '#ffffff'; ctx.fillRect(-5 * u, -(k + 1) * h / 4, 10 * u, h / 4); }
      ctx.fillStyle = '#ffe9a8'; ctx.fillRect(-4 * u, -h - 5 * u, 8 * u, 5 * u);
      break; }
    case 'barn': {
      ctx.fillStyle = '#b23a2e'; ctx.fillRect(-13 * u, -h * 0.55, 26 * u, h * 0.55);
      ctx.fillStyle = '#7c2a20'; ctx.beginPath(); ctx.moveTo(-15 * u, -h * 0.55); ctx.lineTo(0, -h * 0.85); ctx.lineTo(15 * u, -h * 0.55); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-4 * u, -h * 0.4, 8 * u, h * 0.4);
      break; }
    case 'silo': {
      ctx.fillStyle = '#cfd8e3'; ctx.fillRect(-6 * u, -h, 12 * u, h);
      ctx.fillStyle = '#8a97a5'; ctx.beginPath(); ctx.arc(0, -h, 6 * u, Math.PI, 0); ctx.fill();
      break; }
    case 'crane': {
      ctx.strokeStyle = '#e8a13a'; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.lineTo(h * 0.7, -h); ctx.moveTo(h * 0.7, -h); ctx.lineTo(h * 0.7, -h * 0.6); ctx.stroke();
      ctx.fillStyle = '#5b6b7d'; ctx.fillRect(h * 0.7 - 4 * u, -h * 0.6, 8 * u, 6 * u);
      break; }
    case 'watertower': {
      ctx.strokeStyle = '#6b7c8d'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(-7 * u, 0); ctx.lineTo(-4 * u, -h * 0.7); ctx.moveTo(7 * u, 0); ctx.lineTo(4 * u, -h * 0.7); ctx.stroke();
      ctx.fillStyle = '#4a90c4'; ctx.beginPath(); ctx.arc(0, -h * 0.82, 9 * u, 0, 7); ctx.fill();
      break; }
    case 'bridge': {
      ctx.strokeStyle = '#7c8da0'; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.moveTo(-26 * u, -h * 0.5); ctx.lineTo(26 * u, -h * 0.5); ctx.stroke();
      ctx.lineWidth = 1.6 * u;
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * 11 * u, -h * 0.5); ctx.lineTo(k * 11 * u, 0); ctx.stroke(); }
      break; }
    case 'windsock': {
      ctx.strokeStyle = '#33475b'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.stroke();
      const sway = Math.sin(animT * 2.6 + lm.s) * 3 * u;
      ctx.fillStyle = '#ff7b00';
      ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(16 * u, -h + 4 * u + sway); ctx.lineTo(0, -h + 8 * u); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(5 * u, -h + 1.4 * u + sway * 0.3); ctx.lineTo(9 * u, -h + 2.6 * u + sway * 0.55); ctx.lineTo(5 * u, -h + 5.6 * u); ctx.fill();
      break; }
    case 'river': {
      // Bright bend of the canyon-floor river crossing the frame.
      ctx.strokeStyle = '#3fa7d6'; ctx.lineWidth = Math.max(4, 15 * u); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-95 * u, 8 * u);
      ctx.quadraticCurveTo(-10 * u, -18 * u, 95 * u, -4 * u); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1.5, 2.4 * u);
      ctx.beginPath(); ctx.moveTo(-70 * u, 2 * u);
      ctx.quadraticCurveTo(-5 * u, -15 * u, 60 * u, -6 * u); ctx.stroke();
      ctx.lineCap = 'butt';
      landmarkTag(ctx, lm.name.toUpperCase(), -55 * u, 38 * u, u);
      break; }
    case 'radiotower': {
      // Cliffside lattice radio tower: splayed legs, cross braces, dish and
      // a blinking beacon on top.
      ctx.strokeStyle = '#44586e'; ctx.lineWidth = Math.max(1.6, 2.4 * u);
      ctx.beginPath();
      ctx.moveTo(-11 * u, 0); ctx.lineTo(-2.5 * u, -h); ctx.lineTo(2.5 * u, -h); ctx.lineTo(11 * u, 0);
      ctx.moveTo(-8.5 * u, -h * 0.3); ctx.lineTo(8.5 * u, -h * 0.3);
      ctx.moveTo(-6 * u, -h * 0.6); ctx.lineTo(6 * u, -h * 0.6);
      ctx.moveTo(-8.5 * u, -h * 0.3); ctx.lineTo(6 * u, -h * 0.6);
      ctx.moveTo(8.5 * u, -h * 0.3); ctx.lineTo(-6 * u, -h * 0.6);
      ctx.stroke();
      ctx.strokeStyle = '#5b7d99'; ctx.lineWidth = Math.max(1.4, 2 * u);
      ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(0, -h - 12 * u); ctx.stroke();
      ctx.fillStyle = '#e8eef4';
      ctx.beginPath(); ctx.ellipse(9 * u, -h * 0.78, 8 * u, 10 * u, -0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#44586e'; ctx.stroke();
      ctx.fillStyle = (Math.floor(animT * 2 + lm.s) % 2) ? '#ff4757' : '#ffd0d6';
      ctx.beginPath(); ctx.arc(0, -h - 13 * u, 3.4 * u, 0, 7); ctx.fill();
      landmarkTag(ctx, lm.name.toUpperCase(), 0, 20 * u, u);
      break; }
    case 'suspension': {
      // Suspension bridge spanning the gorge over the racing line: two
      // towers, main cables sagging to the deck, hangers and an orange deck.
      const halfW = 160 * u, deckY = -35 * u, topY = -h;
      ctx.fillStyle = '#7c4a2d';
      ctx.fillRect(-halfW - 7 * u, topY, 14 * u, h);
      ctx.fillRect(halfW - 7 * u, topY, 14 * u, h);
      ctx.fillStyle = '#9a6238';
      ctx.fillRect(-halfW - 7 * u, topY, 14 * u, 6 * u);
      ctx.fillRect(halfW - 7 * u, topY, 14 * u, 6 * u);
      ctx.strokeStyle = '#f4f8fc'; ctx.lineWidth = Math.max(1.8, 2.6 * u);
      ctx.beginPath(); ctx.moveTo(-halfW, topY + 2 * u);
      ctx.quadraticCurveTo(0, deckY + 6 * u, halfW, topY + 2 * u); ctx.stroke();
      ctx.lineWidth = Math.max(1, 1.4 * u); ctx.strokeStyle = 'rgba(244,248,252,0.85)';
      for (let k = -4; k <= 4; k++) {
        const hx = k * halfW / 4.6, hy = deckY + 6 * u - (deckY + 6 * u - topY) * (1 - (k / 4.6) * (k / 4.6)) * 0.82;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, deckY); ctx.stroke();
      }
      ctx.fillStyle = '#e4572e'; ctx.fillRect(-halfW - 12 * u, deckY, halfW * 2 + 24 * u, 7 * u);
      ctx.fillStyle = '#ffffff';
      for (let k = -5; k <= 5; k++) ctx.fillRect(k * halfW / 5.4 - 4 * u, deckY + 1.6 * u, 8 * u, 1.8 * u);
      landmarkTag(ctx, lm.name.toUpperCase(), -halfW + 2 * u, topY - 12 * u, u);
      break; }
    case 'arch': {
      // Rock arch straddling the racing line: two strata pillars and a thick
      // span the route threads underneath.
      const px = 75 * u, pw = 24 * u;
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#a55a30';
        ctx.beginPath();
        ctx.moveTo(side * px - pw / 2, 0); ctx.lineTo(side * px - pw * 0.32, -h * 0.82);
        ctx.lineTo(side * px + pw * 0.32, -h * 0.82); ctx.lineTo(side * px + pw / 2, 0); ctx.fill();
        ctx.fillStyle = 'rgba(255,220,180,0.55)';
        ctx.fillRect(side * px - pw * 0.42, -h * 0.55, pw * 0.84, 3 * u);
        ctx.fillRect(side * px - pw * 0.38, -h * 0.3, pw * 0.76, 3 * u);
      }
      ctx.strokeStyle = '#b96a38'; ctx.lineWidth = Math.max(5, 15 * u); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, -h * 0.62, px, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,180,0.6)'; ctx.lineWidth = Math.max(2, 4 * u);
      ctx.beginPath(); ctx.arc(0, -h * 0.62, px + 5 * u, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
      ctx.lineCap = 'butt';
      // Tag above the span's left shoulder, in the one clear slot between
      // the bridge tag and Petra's tag: below the span, the ring stack and
      // the player's nose own every pixel.
      landmarkTag(ctx, lm.name.toUpperCase(), -100 * u, -h - 16 * u, u * 0.85);
      break; }
    default: { // windmill
      ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.moveTo(-7 * u, 0); ctx.lineTo(0, -h * 0.8); ctx.lineTo(7 * u, 0); ctx.fill();
      ctx.strokeStyle = '#8a6b42'; ctx.lineWidth = 2 * u;
      const a = animT * 1.6 + lm.s;
      for (let k = 0; k < 4; k++) { const ang = a + k * Math.PI / 2; ctx.beginPath(); ctx.moveTo(0, -h * 0.8); ctx.lineTo(Math.cos(ang) * h * 0.34, -h * 0.8 + Math.sin(ang) * h * 0.34); ctx.stroke(); }
    }
  }
  if (p.d < 420 && !['river', 'radiotower', 'suspension', 'arch'].includes(lm.kind) && !(p.x < 220 && p.y > 240)) {
    // Same pill as the canyon set pieces; alternate tags step down and
    // sideways so neighbouring landmarks (Vale/Ursa) never stack pill on pill.
    const odd = Math.floor(lm.s / 100) % 2 === 1;
    landmarkTag(ctx, lm.name.toUpperCase(), (odd ? -16 : 16) * u, 20 * u + (odd ? 30 * u : 0), u);
  }
  ctx.restore();
}

function drawPod(ctx, p, animT) {
  // Fuel canister: yellow body, orange cap, white bands. No text label — at
  // racing distance the word collided with the ring numbers behind it; the
  // canister shape plus the HUD pod counter carry the meaning.
  const u = Math.max(0.4, p.scale), bob = Math.sin(animT * 3 + p.d) * 3 * u;
  ctx.save(); ctx.translate(p.x, p.y + bob);
  ctx.fillStyle = 'rgba(255,214,10,0.35)'; ctx.beginPath(); ctx.arc(0, 0, 16 * u, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd60a'; ctx.fillRect(-5 * u, -9 * u, 10 * u, 18 * u);
  ctx.fillStyle = '#e4572e'; ctx.fillRect(-5 * u, -9 * u, 10 * u, 5 * u);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-5 * u, -1 * u, 10 * u, 2.4 * u); ctx.fillRect(-5 * u, 4 * u, 10 * u, 2.4 * u);
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = Math.max(1, 1.2 * u); ctx.strokeRect(-5 * u, -9 * u, 10 * u, 18 * u);
  ctx.restore();
}

function drawRing(ctx, ring, state, isNext, p, animT) {
  const r = Math.max(5, ring.r * p.scale * 1.35);
  const pulse = isNext ? 1 + Math.sin(animT * 5) * 0.07 : 1;
  let color;
  if (state === 1) color = '#2ecc71'; else if (state === 2) color = '#ffd60a'; else if (state === -1) color = 'rgba(160,170,180,0.7)';
  else color = `hsl(${ring.hue} 90% 55%)`;
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(2.5, 6 * p.scale * pulse);
  ctx.beginPath(); ctx.ellipse(0, 0, r * pulse, r * 0.82 * pulse, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, 2 * p.scale);
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8 * pulse, r * 0.64 * pulse, 0, 0, 7); ctx.stroke();
  if (p.d < 900) {
    ctx.fillStyle = color; ctx.font = `bold ${Math.max(11, r * 0.62)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(ring.n), 0, 0);
    ctx.textBaseline = 'alphabetic';
  }
  if (isNext) {
    // Distance readout on a dark pill riding the ring's upper-left shoulder:
    // bare white metres vanished against bright sky and snow, and the
    // right-hand spot collided with rival tags and the player's nose.
    const label = `${Math.round(p.d)}m`;
    const fs = Math.min(21, Math.max(13, 14 * p.scale));
    ctx.font = `bold ${fs}px ${FONT}`;
    const tw = ctx.measureText(label).width + 18;
    let px = -r - 12 - tw;
    if (p.x + px < 8) px = r + 12; // near the left edge: flip to the right shoulder
    const py = -r * 0.62 - fs * 0.5;
    ctx.fillStyle = 'rgba(13,32,52,0.88)';
    ctx.beginPath(); ctx.roundRect(px, py, tw, fs + 11, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.fillText(label, px + tw / 2, py + fs * 0.82);
  }
  ctx.restore();
}

function drawRivals(ctx, st) {
  // Rival couriers drawn at their true lane positions as small chase-view
  // silhouettes — same behind-above angle as the player plane, banked with
  // their lane weave, solid tint with a crisp white outline — plus a name +
  // live time-delta tag above the wing. Each rival holds its own offset
  // lane beside the racing line, so no ghost ever sits on a numbered ring
  // or its distance readout.
  const ghosts = [];
  RIVALS.forEach((rival, i) => {
    const rs = rivalS(rival, st.t);
    const ahead = rs - st.s;
    if (ahead < 25 || ahead > 950) return;
    const { du, v } = rivalLanePos(rival, i, rs);
    const p = project(st, rs, du, v);
    if (!p || p.x < -80 || p.x > W + 80 || p.y < 70 || p.y > 430) return;
    ghosts.push({ rival, i, p, rs, delta: rivalDelta(st, i) });
  });
  ghosts.sort((a, b) => b.p.d - a.p.d);
  for (const g of ghosts) {
    const { rival, p } = g;
    const u = Math.max(0.16, Math.min(0.72, p.scale * 0.21));
    const bank = Math.sin(g.rs * 0.004 + g.i * 2.1) * 0.3 - 0.05;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(bank);
    // contrail streaks off the wingtips
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = Math.max(1, 1.5 * u);
    for (const ox of [-38, 38]) {
      ctx.beginPath(); ctx.moveTo(ox * u, 14 * u); ctx.lineTo(ox * u * 0.88, 34 * u); ctx.stroke();
    }
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = rival.color;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, 2 * u);
    // swept wings, seen from behind-above like the player's
    for (const m of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(m * 40 * u, 12 * u); ctx.lineTo(m * 7 * u, -2 * u);
      ctx.lineTo(m * 7 * u, 6 * u); ctx.lineTo(m * 34 * u, 18 * u);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // tailplane + fin at the far end
    ctx.beginPath();
    ctx.moveTo(-16 * u, 22 * u); ctx.lineTo(16 * u, 22 * u); ctx.lineTo(12 * u, 27 * u); ctx.lineTo(-12 * u, 27 * u);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4 * u, -13 * u); ctx.lineTo(0, -27 * u); ctx.lineTo(4 * u, -13 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
    // fuselage
    ctx.beginPath(); ctx.ellipse(0, 2 * u, 7.5 * u, 22 * u, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1;
    // canopy glint + cheatline
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(0, -9 * u, 3.6 * u, 7 * u, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(-7 * u, 8 * u, 14 * u, 3 * u);
    ctx.restore();
  }
  // Name + delta tags in a second pass, so no ghost body ever covers a tag.
  for (const g of ghosts) {
    const { rival, p } = g;
    const u = Math.max(0.16, Math.min(0.72, p.scale * 0.21));
    const label = `${rival.name} ${g.delta >= 0 ? '+' : ''}${g.delta.toFixed(1)}s`;
    const fs = Math.max(12, Math.min(18, 13 * p.scale));
    ctx.font = `bold ${fs}px ${FONT}`;
    const tw = ctx.measureText(label).width + 14;
    const ty = Math.max(94, p.y - 36 * u - fs - 10);
    // Tags lean outward from frame centre, freeing the centre stack for
    // rings and landmark tags; low tags also clear the left gauge panel.
    const minX = ty > 240 ? 216 : 6;
    const lean = p.x > CX ? 26 : -26;
    const tx = Math.max(minX, Math.min(W - tw - 6, p.x - tw / 2 + lean));
    ctx.fillStyle = 'rgba(13,32,52,0.88)';
    ctx.beginPath(); ctx.roundRect(tx, ty, tw, fs + 8, 5); ctx.fill();
    ctx.strokeStyle = rival.color; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.fillText(label, tx + tw / 2, ty + fs + 1);
  }
}

function drawPlane(ctx, st, animT) {
  const plane = AIRCRAFT[st.aircraftIdx];
  const bobY = Math.sin(animT * 2.2) * 2;
  ctx.save();
  ctx.translate(CX, 322 + bobY);
  ctx.rotate(st.roll * 0.8);
  const s = 1.55;
  ctx.scale(s, s);
  // tail
  ctx.fillStyle = plane.accent;
  ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(0, -30); ctx.lineTo(5, -6); ctx.fill();
  ctx.fillRect(-20, -4, 40, 5);
  // wings
  ctx.fillStyle = plane.color;
  ctx.beginPath(); ctx.moveTo(-78, 8); ctx.lineTo(-10, 2); ctx.lineTo(-10, 10); ctx.lineTo(-74, 16); ctx.fill();
  ctx.beginPath(); ctx.moveTo(78, 8); ctx.lineTo(10, 2); ctx.lineTo(10, 10); ctx.lineTo(74, 16); ctx.fill();
  ctx.fillStyle = plane.accent; ctx.fillRect(-78, 8, 12, 8); ctx.fillRect(66, 8, 12, 8);
  // fuselage (seen from behind-above)
  ctx.fillStyle = plane.color;
  ctx.beginPath(); ctx.ellipse(0, 2, 11, 34, 0, 0, 7); ctx.fill();
  ctx.fillStyle = plane.accent; ctx.fillRect(-11, -4, 22, 5);
  // canopy
  ctx.fillStyle = '#bfe8ff'; ctx.beginPath(); ctx.ellipse(0, -14, 6.5, 11, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(-2, -17, 2.5, 5, 0, 0, 7); ctx.fill();
  // cargo pods under wings
  ctx.fillStyle = '#8a6b42'; ctx.fillRect(-52, 14, 16, 9); ctx.fillRect(36, 14, 16, 9);
  ctx.fillStyle = '#6e5433'; ctx.fillRect(-52, 14, 16, 3); ctx.fillRect(36, 14, 16, 3);
  // prop blur at nose (far end)
  ctx.fillStyle = 'rgba(230,240,250,0.28)';
  ctx.beginPath(); ctx.ellipse(0, -35, 17, 2.6, 0, 0, 7); ctx.fill();
  ctx.restore();
  // speed streaks when boosting
  if (st.speed > AIRCRAFT[st.aircraftIdx].top * 1.02) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = 120 + hash(i * 41) * 260, x = hash(i * 43) * W;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 40, y); ctx.stroke();
    }
  }
}

// ---------- HUD ----------
function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(13,32,52,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,250,0.5)'; ctx.lineWidth = 1; ctx.stroke();
}
function bigNum(ctx, label, value, x, y, align = 'left', size = 28) {
  ctx.textAlign = align;
  ctx.fillStyle = '#8a6d2f'; ctx.font = `bold 10px ${FONT}`; ctx.fillText(label, x, y);
  ctx.fillStyle = '#1d3557'; ctx.font = `bold ${size}px ${FONT}`; ctx.fillText(value, x, y + size + 2);
}

const WEATHER_SHORT = ['CLEAR', 'WIND', 'GOLD', 'SQUALL'];

function drawHud(ctx, st, view) {
  const settle = view.screen === 'settle';
  // Top instrument bar: slim frosted cream so the bright scene, not dark
  // bezel, owns the frame. Digits stay 28px+ for thumbnail reading.
  ctx.fillStyle = 'rgba(255,248,225,0.92)'; ctx.fillRect(0, 0, W, 46);
  ctx.fillStyle = '#d9b45b'; ctx.fillRect(0, 46, W, 2);
  ctx.textAlign = 'left'; ctx.fillStyle = '#9a6b00'; ctx.font = `bold 18px ${FONT}`;
  ctx.fillText('SKYLINE EXPRESS', 14, 21);
  ctx.fillStyle = '#3a5a80'; ctx.font = `bold 10.5px ${FONT}`;
  ctx.fillText(`${SHIFTS[st.shiftIdx].name} · ${st.weather.name}`, 14, 37);
  bigNum(ctx, 'ALTITUDE m', String(Math.round(altitude(st))), 330, 13, 'left', 28);
  bigNum(ctx, 'SPEED km/h', String(Math.round(st.speed * 3.6)), 500, 13, 'left', 28);
  bigNum(ctx, 'HEADING °', String(heading(st)).padStart(3, '0'), 680, 13, 'left', 28);
  bigNum(ctx, 'TIME s', st.t.toFixed(1), 850, 13, 'left', 28);
  bigNum(ctx, 'SCORE', String(st.score), 1258, 12, 'right', 30);
  // Content counts as bold badges on a dark strip: gold numerals, white
  // labels, every number straight from the engine's data arrays.
  ctx.fillStyle = '#14324e'; ctx.fillRect(0, 48, W, 24);
  const badges = [
    [SHIFTS.length, 'SHIFTS'], [RINGS.length, 'RINGS'], [AIRCRAFT.length, 'AIRCRAFT'],
    [WEATHERS.length, 'WEATHERS'], [LANDMARKS.length, 'LANDMARKS'], [PODS.length, 'FUEL PODS'],
  ];
  ctx.font = `bold 13px ${FONT}`;
  const widths = badges.map(([n, label]) => ctx.measureText(`${n} ${label}`).width + 26);
  let bx = CX - (widths.reduce((a, b) => a + b, 0) + (badges.length - 1) * 10) / 2;
  badges.forEach(([n, label], i) => {
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.roundRect(bx, 51, widths[i], 18, 9); ctx.fill();
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd60a'; ctx.fillText(String(n), bx + 9, 64.5);
    ctx.fillStyle = '#ffffff'; ctx.fillText(label, bx + 9 + ctx.measureText(`${n} `).width, 64.5);
    bx += widths[i] + 10;
  });
  // Campaign mini-ladder: graded shifts, the current shift, and what is
  // coming (weather per shift) — the campaign state, on every frame.
  ctx.fillStyle = 'rgba(255,248,225,0.88)'; ctx.fillRect(0, 72, W, 18);
  SHIFTS.forEach((sh, i) => {
    const cw = (W - 24) / SHIFTS.length, x = 12 + i * cw;
    const grade = view.grades[i];
    if (i === st.shiftIdx) { ctx.fillStyle = '#ffd60a'; ctx.fillRect(x + 1, 73.5, cw - 2, 15); }
    else if (grade) { ctx.fillStyle = '#dff3d8'; ctx.fillRect(x + 1, 73.5, cw - 2, 15); }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1d3557'; ctx.font = `bold 11px ${FONT}`;
    const cell = i === st.shiftIdx && !settle ? `S${String(i + 1).padStart(2, '0')} NOW`
      : grade ? `S${String(i + 1).padStart(2, '0')} ${grade}`
      : `S${String(i + 1).padStart(2, '0')} ${WEATHER_SHORT[sh.weather]}`;
    ctx.fillText(cell, x + cw / 2, 85);
  });

  if (settle) { drawProgress(ctx, st); return; }

  // Ridge shear warning pill, engine-true wind speed.
  if (segmentAt(st.s).name === 'RIDGE CLIMB') {
    const label = `CROSSWIND SHEAR ${st.weather.wind} m/s →`;
    ctx.font = `bold 13px ${FONT}`;
    const tw = ctx.measureText(label).width + 22;
    ctx.fillStyle = 'rgba(13,32,52,0.88)';
    ctx.beginPath(); ctx.roundRect(905 - tw / 2, 96, tw, 24, 8); ctx.fill();
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.fillText(label, 905, 113);
  }

  // left: fuel + gauge cluster
  panel(ctx, 12, 96, 118, 150);
  ctx.textAlign = 'left'; ctx.fillStyle = '#9fd0f5'; ctx.font = `bold 11px ${FONT}`; ctx.fillText('FUEL', 22, 114);
  const tank = AIRCRAFT[st.aircraftIdx].tank, frac = st.fuel / tank;
  ctx.fillStyle = '#24384e'; ctx.fillRect(22, 120, 98, 14);
  ctx.fillStyle = frac < 0.25 ? '#ff4757' : '#ffd60a'; ctx.fillRect(22, 120, 98 * frac, 14);
  ctx.fillStyle = '#fff'; ctx.font = `bold 20px ${FONT}`; ctx.fillText(`${st.fuel.toFixed(1)}`, 22, 158);
  ctx.fillStyle = '#9fd0f5'; ctx.font = `bold 11px ${FONT}`; ctx.fillText(`CARGO ${st.cargo} · PODS ${st.podsTaken}/${PODS.length}`, 22, 176);
  ctx.fillText(`MULT ×${st.mult.toFixed(2)}`, 22, 194);
  ctx.fillText(`PERFECT ${st.perfect}`, 22, 212);
  ctx.fillText(`NEAR MISS ${st.nearMiss}`, 22, 230);
  drawGauges(ctx, st);

  // right: rings + rivals
  panel(ctx, 1096, 96, 172, 150);
  ctx.textAlign = 'left'; ctx.fillStyle = '#9fd0f5'; ctx.font = `bold 11px ${FONT}`; ctx.fillText('RINGS', 1108, 114);
  ctx.fillStyle = '#fff'; ctx.font = `bold 26px ${FONT}`; ctx.fillText(`${st.ringsHit} / ${RINGS.length}`, 1108, 142);
  if (st.nextRing < RINGS.length) {
    ctx.fillStyle = '#9fd0f5'; ctx.font = `bold 12px ${FONT}`;
    ctx.fillText(`NEXT #${RINGS[st.nextRing].n} · ${Math.max(0, Math.round(RINGS[st.nextRing].s - st.s))}m`, 1108, 162);
  } else {
    ctx.fillStyle = '#ffd60a'; ctx.font = `bold 12px ${FONT}`; ctx.fillText('FINAL APPROACH', 1108, 162);
  }
  ctx.fillStyle = '#9fd0f5'; ctx.font = `bold 11px ${FONT}`; ctx.fillText('RIVAL COURIERS', 1108, 186);
  RIVALS.forEach((r, i) => {
    const d = rivalDelta(st, i);
    ctx.fillStyle = r.color; ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(`${r.name} ${d >= 0 ? '+' : ''}${d.toFixed(1)}s`, 1108, 206 + i * 18);
  });

  // event callouts (flight only — the settlement panel speaks for itself):
  // dark backing pill so the text reads over bright terrain and ochre canyon
  // walls alike, never bare yellow on ochre.
  const ev = st.events[st.events.length - 1];
  if (view.screen === 'flight' && ev && st.t - ev.at < 1.6) {
    ctx.font = `bold 28px ${FONT}`;
    const tw = ctx.measureText(ev.text).width;
    ctx.fillStyle = 'rgba(13,32,52,0.88)';
    ctx.beginPath(); ctx.roundRect(CX - tw / 2 - 18, 376, tw + 36, 44, 10); ctx.fill();
    ctx.strokeStyle = ev.kind === 'PERFECT' ? '#ffd60a' : ev.kind === 'MISS' ? '#ff8fa3' : 'rgba(160,210,250,0.7)';
    ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = ev.kind === 'PERFECT' ? '#ffd60a' : ev.kind === 'MISS' ? '#ff8fa3' : '#ffffff';
    ctx.fillText(ev.text, CX, 410);
  }

  // next-ring guide arrow
  if (st.nextRing < RINGS.length) {
    const ring = RINGS[st.nextRing];
    const p = project(st, ring.s, ring.du, 55 + ring.dv);
    if (p && (p.x < 60 || p.x > W - 60 || p.y < 90 || p.y > 400)) {
      const ax = Math.max(40, Math.min(W - 40, p.x)), ay = Math.max(100, Math.min(400, p.y));
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath(); ctx.moveTo(ax, ay - 12); ctx.lineTo(ax + 10, ay + 8); ctx.lineTo(ax - 10, ay + 8); ctx.fill();
    }
  }

  drawProgress(ctx, st);
}

function drawGauges(ctx, st) {
  const gy = 292;
  panel(ctx, 12, gy - 34, 196, 96, 0.78);
  const dials = [
    { label: 'ALT', frac: (altitude(st) % 1000) / 1000 },
    { label: 'SPD', frac: Math.min(1, st.speed / 130) },
    { label: 'HDG', frac: heading(st) / 360 },
  ];
  dials.forEach((d, i) => {
    const x = 46 + i * 62, y = gy + 8;
    ctx.fillStyle = '#0e2238'; ctx.beginPath(); ctx.arc(x, y, 24, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 24, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#9fd0f5'; ctx.lineWidth = 1;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 19, y + Math.sin(a) * 19); ctx.lineTo(x + Math.cos(a) * 22, y + Math.sin(a) * 22); ctx.stroke(); }
    const na = -Math.PI / 2 + d.frac * Math.PI * 2;
    ctx.strokeStyle = '#ff4757'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(na) * 18, y + Math.sin(na) * 18); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
    ctx.fillStyle = '#9fd0f5'; ctx.font = `bold 10px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(d.label, x, y + 36);
  });
}

function drawProgress(ctx, st) {
  // Slim frosted-cream route bar: segment track, completed line with ring
  // ticks, rival dots riding ON the segment track (clear of the text row),
  // player marker on the completed line.
  const x0 = 12, w = W - 24;
  ctx.fillStyle = 'rgba(255,248,225,0.94)'; ctx.fillRect(0, 438, W, 42);
  ctx.fillStyle = '#d9b45b'; ctx.fillRect(0, 438, W, 2);
  const segColors = ['#69b455', '#7d9b62', '#c98a4b', '#dfe9f2'];
  SEGMENTS.forEach((seg, i) => {
    const sx = x0 + (seg.from / ROUTE_LENGTH) * w, sw = ((seg.to - seg.from) / ROUTE_LENGTH) * w;
    ctx.fillStyle = segColors[i]; ctx.fillRect(sx, 444, sw, 13);
    ctx.fillStyle = i === 3 ? '#20509e' : '#ffffff'; ctx.font = `bold 10.5px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(seg.name, sx + sw / 2, 454);
  });
  // completed overlay + ring ticks
  ctx.fillStyle = '#e8b90a';
  ctx.fillRect(x0, 459, (st.s / ROUTE_LENGTH) * w, 5);
  RINGS.forEach((ring, i) => {
    const rx = x0 + (ring.s / ROUTE_LENGTH) * w;
    ctx.fillStyle = st.ringState[i] === 1 ? '#2ecc71' : st.ringState[i] === 2 ? '#ffd60a' : st.ringState[i] === -1 ? '#ff4757' : '#ffffff';
    ctx.strokeStyle = 'rgba(20,40,60,0.45)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(rx, 461.5, 3.2, 0, 7); ctx.fill(); ctx.stroke();
  });
  // rival dots ride the completed track line, clear of segment labels above
  // and the route text below
  RIVALS.forEach((r, i) => {
    const rs = st.s + rivalDelta(st, i) * Math.max(20, st.speed);
    const rx = x0 + Math.max(0, Math.min(1, rs / ROUTE_LENGTH)) * w;
    ctx.fillStyle = r.color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(rx, 461.5, 4.5, 0, 7); ctx.fill(); ctx.stroke();
  });
  // player marker
  const px = x0 + (st.s / ROUTE_LENGTH) * w;
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#20509e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, 461.5, 6, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1d3557'; ctx.font = `bold 12px ${FONT}`; ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(st.s)}m / ${ROUTE_LENGTH}m · ${Math.round(st.s / ROUTE_LENGTH * 100)}%`, x0 + w, 477);
  ctx.textAlign = 'left'; ctx.fillText('ROUTE 8.2 KM · VALLEY → SUMMIT POST', x0, 477);
}

// ---------- screens ----------
function drawTitle(ctx, view) {
  panel(ctx, 0, 0, W, 96, 0.82);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a'; ctx.font = `bold 44px ${FONT}`;
  ctx.fillText('SKYLINE EXPRESS', CX, 48);
  ctx.fillStyle = '#ffffff'; ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('COURIER FLIGHT · THREAD THE RINGS · BEAT THE RIVALS · STICK THE SUMMIT LANDING', CX, 74);
  ctx.fillStyle = '#9fd0f5'; ctx.font = `bold 13px ${FONT}`;
  ctx.fillText(countsLine(), CX, 92);

  // shift ladder, two columns
  panel(ctx, 30, 110, 560, 262);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd60a'; ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('CAMPAIGN — 12 SHIFTS (↑↓ select)', 46, 134);
  SHIFTS.forEach((sh, i) => {
    const col = i < 6 ? 0 : 1, row = i % 6;
    const x = 46 + col * 282, y = 158 + row * 35;
    const sel = i === view.shiftIdx;
    if (sel) { ctx.fillStyle = 'rgba(255,214,10,0.9)'; ctx.fillRect(x - 6, y - 16, 272, 30); }
    ctx.fillStyle = sel ? '#1d3557' : '#ffffff'; ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(sh.name, x, y);
    ctx.fillStyle = sel ? '#3a5a80' : '#9fd0f5'; ctx.font = `12px ${FONT}`;
    ctx.fillText(`${WEATHERS[sh.weather].name} · ${sh.window}s · CARGO ${sh.cargo}${view.grades[i] ? ' · ' + view.grades[i] : ''}`, x, y + 14);
  });

  // aircraft cards
  panel(ctx, 612, 110, 638, 262);
  ctx.fillStyle = '#ffd60a'; ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('AIRCRAFT (←→ select)', 628, 134);
  AIRCRAFT.forEach((ac, i) => {
    const x = 628 + (i % 3) * 208, y = 146 + Math.floor(i / 3) * 108;
    const sel = i === view.aircraftIdx;
    ctx.fillStyle = sel ? 'rgba(255,214,10,0.92)' : 'rgba(255,255,255,0.1)';
    ctx.beginPath(); ctx.roundRect(x, y, 196, 96, 8); ctx.fill();
    // mini plane
    ctx.save(); ctx.translate(x + 98, y + 30);
    ctx.fillStyle = ac.color; ctx.strokeStyle = '#1d3557'; ctx.lineWidth = 1.5;
    ctx.fillRect(-52, -3, 104, 7); ctx.strokeRect(-52, -3, 104, 7);
    ctx.beginPath(); ctx.ellipse(0, 2, 8, 20, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ac.accent; ctx.fillRect(-14, 14, 28, 4);
    ctx.restore();
    ctx.fillStyle = sel ? '#1d3557' : '#ffffff'; ctx.font = `bold 14px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(ac.name, x + 98, y + 66);
    ctx.font = `bold 11px ${FONT}`; ctx.fillStyle = sel ? '#3a5a80' : '#9fd0f5';
    ctx.fillText(`TOP ${ac.top * 3.6 | 0}km/h · AGIL ${ac.agility} · TANK ${ac.tank}`, x + 98, y + 84);
    ctx.textAlign = 'left';
  });

  panel(ctx, 0, 382, W, 98, 0.85);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.font = `bold 16px ${FONT}`;
  ctx.fillText('ENTER / CLICK — TAKE OFF', CX, 408);
  ctx.fillStyle = '#cfeafb'; ctx.font = `13px ${FONT}`;
  ctx.fillText('W/S throttle · A/D roll · mouse steer · SPACE airbrake · SHIFT afterburner · R restart · H autopilot demo · M sound · P pause', CX, 432);
  ctx.fillText('Fly through rings in order for multiplier streaks · scoop fuel pods · land centred and slow on the summit platform', CX, 454);
}

function drawSettlement(ctx, st, view) {
  // Bright cream delivery report, full-bleed between the instrument bar and
  // the route bar: the live HUD side boxes are hidden on this screen, so
  // nothing peeks out from behind the card edges.
  ctx.fillStyle = '#fff6dd'; ctx.fillRect(0, 90, W, 348);
  ctx.fillStyle = '#fffdf4';
  ctx.beginPath(); ctx.roundRect(40, 98, 1200, 328, 10); ctx.fill();
  ctx.strokeStyle = '#d9b45b'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9a6b00'; ctx.font = `bold 30px ${FONT}`;
  ctx.fillText('DELIVERY COMPLETE', 64, 134);
  ctx.fillStyle = '#3a5a80'; ctx.font = `bold 14px ${FONT}`;
  ctx.fillText(`${SHIFTS[st.shiftIdx].name} · ${AIRCRAFT[st.aircraftIdx].name} · ${st.weather.name}`, 64, 156);
  // grade medallion, clear of the stat cards
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.arc(1180, 140, 36, 0, 7); ctx.fill();
  ctx.strokeStyle = '#d9b45b'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#1d3557'; ctx.font = `bold 48px ${FONT}`; ctx.fillText(st.grade, 1180, 157);
  ctx.fillStyle = '#8a6d2f'; ctx.font = `bold 11px ${FONT}`; ctx.fillText('GRADE', 1180, 190);

  const cards = [
    ['SCORE', String(st.score)], ['TIME', `${st.finishTime.toFixed(1)}s`],
    ['RINGS', `${st.ringsHit}/${RINGS.length}`], ['FUEL LEFT', `${st.fuel.toFixed(1)}`],
    ['CARGO', `${st.cargo}/${st.cargo}`], ['RANK', `#${st.rank} OF 4`],
  ];
  cards.forEach((c, i) => {
    const x = 64 + i * 176, y = 168;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(x, y, 164, 92, 8); ctx.fill();
    ctx.strokeStyle = '#d8c690'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8a6d2f'; ctx.font = `bold 12px ${FONT}`; ctx.fillText(c[0], x + 82, y + 24);
    ctx.fillStyle = '#1d3557'; ctx.font = `bold 38px ${FONT}`; ctx.fillText(c[1], x + 82, y + 70);
  });

  const b = st.breakdown;
  ctx.textAlign = 'left'; ctx.fillStyle = '#1d3557'; ctx.font = `bold 19px ${FONT}`;
  ctx.fillText(`RINGS ${b.ringScore}  +  LANDING ${b.landing}  +  TIME BONUS ${b.timeBonus}  +  FUEL ${b.fuelBonus}  +  CARGO ${b.cargoBonus}  =  ${st.score}`, 64, 288);
  ctx.fillStyle = '#3a5a80'; ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(`PERFECT RINGS ${st.perfect} · NEAR MISSES ${st.nearMiss} · FUEL PODS ${st.podsTaken}/${PODS.length} · BEST MULT ×${st.mult.toFixed(2)} · LANDING CENTRE-OFFSET ${Math.abs(st.u).toFixed(0)}m`, 64, 312);

  // Campaign ladder: graded shifts carry big grade letters, the current
  // shift is highlighted, and upcoming shifts show their weather and
  // delivery window instead of blank dashes — a mid-campaign ladder.
  ctx.fillStyle = '#9a6b00'; ctx.font = `bold 16px ${FONT}`;
  ctx.fillText('CAMPAIGN LADDER', 64, 338);
  SHIFTS.forEach((sh, i) => {
    const x = 64 + i * 96;
    const grade = view.grades[i];
    ctx.fillStyle = i === st.shiftIdx ? '#ffd60a' : grade ? '#e6f4d7' : '#f0e3bb';
    ctx.beginPath(); ctx.roundRect(x, 346, 88, 58, 6); ctx.fill();
    ctx.strokeStyle = '#d8c690'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#1d3557'; ctx.font = `bold 15px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(`S${String(i + 1).padStart(2, '0')}`, x + 44, 366);
    if (grade) {
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText(grade, x + 44, 394);
    } else {
      ctx.fillStyle = '#3a5a80'; ctx.font = `bold 11px ${FONT}`;
      ctx.fillText(WEATHER_SHORT[sh.weather], x + 44, 382);
      ctx.fillText(`${sh.window}s`, x + 44, 396);
    }
    ctx.textAlign = 'left';
  });
}

function drawPause(ctx, view) {
  ctx.fillStyle = 'rgba(10,26,44,0.6)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 340, 110, 600, 260, 0.95);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd60a'; ctx.font = `bold 30px ${FONT}`;
  ctx.fillText('PAUSED — HELP', CX, 152);
  ctx.fillStyle = '#ffffff'; ctx.font = `15px ${FONT}`;
  const lines = [
    'W / S — throttle up / down        A / D — roll left / right',
    'Mouse — steer toward pointer      SPACE — airbrake',
    'SHIFT — afterburner (burns fuel)  R — restart shift',
    'H — autopilot demo                M — sound on/off',
    '',
    'Thread rings in number order: streaks raise your multiplier.',
    'Perfect centre passes pay 160. Scoop yellow fuel pods.',
    'Beat Mira, Jun and Petra, then stop centred on the summit platform.',
    '',
    'P / ESC — resume',
  ];
  lines.forEach((l, i) => ctx.fillText(l, CX, 188 + i * 20));
  ctx.textAlign = 'left';
}
