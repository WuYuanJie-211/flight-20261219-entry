// SKYLINE EXPRESS — terrain and world geometry (v4).
// Pseudo-3D chase camera over a 1280x800 frame: sky takes the top ~45%,
// perspective ground bands carry coast, snow fields, storm cliffs and the
// night summit, with towns, landmarks and airfields placed by route metres.

import { ROUTE_LENGTH, RINGS, LANDMARKS, TOWNS, routeX } from './data.js';
import { W, H, CRUISE, BEATS, clamp, hash, shade } from './palette.js';

// ---------- projection ----------
// dz = metres ahead of the plane, lat = metres right of the centreline,
// h = metres above local terrain.
export function makeCam(st) {
  const next = st.nextRing < RINGS.length ? RINGS[st.nextRing] : null;
  const aimU = next ? st.u * 0.25 + next.du * 0.75 : st.u * 0.5;
  const horizon = 352 - clamp((st.v - CRUISE) * 0.4, -20, 26);
  return { aimU, horizon, s: st.s, u: st.u, v: st.v };
}
export function pxPerM(dz) { return 700 / (dz + 115); }
export function groundScreenY(cam, dz) { return cam.horizon + 448 * 115 / (dz + 115); }
export function proj(cam, s, lat, h) {
  const dz = s - cam.s;
  const k = pxPerM(Math.max(dz, -60));
  return {
    dz, k,
    x: 640 + (lat - cam.aimU) * k,
    y: groundScreenY(cam, Math.max(dz, -60)) - (h || 0) * k,
  };
}
export function planeScreenPos(cam, st) {
  // The chase plane sits low-centre, 54 px lower than the first v4 cut so
  // its nose, prop disc and tail fin all stay below the hero ring's lower
  // rim; lateral offset from the aim line and height above cruise move it
  // a little, bank comes from engine roll.
  const k = pxPerM(0);
  return {
    x: 640 + (st.u - cam.aimU) * k * 0.4,
    y: 566 - clamp((st.v - CRUISE) * 0.9, -46, 54),
    k,
  };
}

// ---------- sky and far country ----------
export function drawSky(ctx, st, cam, beat) {
  const B = BEATS[beat];
  const g = ctx.createLinearGradient(0, 0, 0, cam.horizon + 40);
  g.addColorStop(0, B.sky[0]); g.addColorStop(0.45, B.sky[1]);
  g.addColorStop(0.8, B.sky[2]); g.addColorStop(1, B.sky[3]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, cam.horizon + 44);

  if (beat === 'night') {
    for (let i = 0; i < 90; i++) {
      const sx = hash(i * 3.7) * W, sy = hash(i * 9.1) * 250;
      ctx.fillStyle = `rgba(220,235,255,${0.35 + hash(i) * 0.6})`;
      ctx.fillRect(sx, sy, hash(i * 5) > 0.85 ? 2.4 : 1.4, 1.4);
    }
  }
  // far ridge silhouettes, two parallax layers with snow caps
  const layers = [
    { c: B.farRidge, base: cam.horizon + 8, amp: 92, seed: 41, par: 0.02 },
    { c: B.nearRidge, base: cam.horizon + 22, amp: 58, seed: 97, par: 0.045 },
  ];
  for (const L of layers) {
    ctx.fillStyle = L.c; ctx.beginPath(); ctx.moveTo(-20, L.base + 46);
    for (let x = -20; x <= W + 20; x += 36) {
      const p = hash(Math.floor((x + st.s * L.par) / 36) + L.seed);
      ctx.lineTo(x, L.base - L.amp * (0.3 + p * 0.9));
    }
    ctx.lineTo(W + 20, L.base + 46); ctx.closePath(); ctx.fill();
  }
  if (beat === 'midday' || beat === 'night') {
    ctx.fillStyle = B.snow;
    for (let x = 0; x <= W; x += 36) {
      const p = hash(Math.floor((x + st.s * 0.02) / 36) + 41);
      if (p > 0.6) {
        const y = cam.horizon + 8 - 92 * (0.3 + p * 0.9);
        ctx.beginPath();
        ctx.moveTo(x - 13, y + 11); ctx.lineTo(x, y); ctx.lineTo(x + 13, y + 11);
        ctx.lineTo(x + 5, y + 8); ctx.lineTo(x, y + 13); ctx.lineTo(x - 6, y + 8);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}

// ---------- ground ----------
const DZ_EDGES = [0, 40, 85, 140, 205, 280, 370, 475, 600, 750, 930, 1150, 1400, 1700, 2050];
const LAT_CELLS = [-720, -430, -265, -155, -72, 0, 72, 155, 265, 430, 720];

function cellColor(beat, seg, cellI, bandS, latMid) {
  const B = BEATS[beat];
  const h = hash(cellI * 13.7 + Math.floor(bandS / 90) * 7.3);
  // the sea holds the right-hand side on both coastal beats
  if ((seg === 0 || seg === 2) && latMid > 300) return B.sea;
  if ((seg === 0 || seg === 2) && latMid > 210 && h > 0.45) return B.sea;
  return B.ground[Math.floor(h * B.ground.length) % B.ground.length];
}

export function drawGround(ctx, st, cam, beat) {
  const seg = st.s < 2000 ? 0 : st.s < 4500 ? 1 : st.s < 6500 ? 2 : 3;
  for (let b = DZ_EDGES.length - 2; b >= 0; b--) {
    const dz0 = DZ_EDGES[b], dz1 = DZ_EDGES[b + 1];
    const sMid = cam.s + (dz0 + dz1) / 2;
    const y0 = groundScreenY(cam, dz0), y1 = groundScreenY(cam, dz1);
    for (let c = 0; c < LAT_CELLS.length - 1; c++) {
      const lat0 = LAT_CELLS[c], lat1 = LAT_CELLS[c + 1];
      const x00 = 640 + (lat0 - cam.aimU) * pxPerM(dz0), x01 = 640 + (lat1 - cam.aimU) * pxPerM(dz0);
      const x10 = 640 + (lat0 - cam.aimU) * pxPerM(dz1), x11 = 640 + (lat1 - cam.aimU) * pxPerM(dz1);
      ctx.fillStyle = cellColor(beat, seg, c, sMid, (lat0 + lat1) / 2);
      ctx.beginPath();
      ctx.moveTo(x00, y0); ctx.lineTo(x01, y0); ctx.lineTo(x11, y1); ctx.lineTo(x10, y1);
      ctx.closePath(); ctx.fill();
    }
    // route road: a pale ribbon down the centreline
    const rx0 = 640 + (routeX(cam.s + dz0) * 0.06 - cam.aimU) * pxPerM(dz0);
    const rx1 = 640 + (routeX(cam.s + dz1) * 0.06 - cam.aimU) * pxPerM(dz1);
    ctx.strokeStyle = beat === 'night' ? 'rgba(160,190,230,0.35)' : 'rgba(255,252,240,0.4)';
    ctx.lineWidth = Math.max(1, 7 * pxPerM(dz0) * 0.4);
    ctx.beginPath(); ctx.moveTo(rx0, y0); ctx.lineTo(rx1, y1); ctx.stroke();
    if (beat === 'night' || beat === 'dusk') {
      // road lamps marching away
      ctx.fillStyle = '#ffca7a';
      const lampEvery = 130;
      const sLamp = Math.ceil((cam.s + dz0) / lampEvery) * lampEvery;
      if (sLamp < cam.s + dz1) {
        const p = proj(cam, sLamp, 14, 3);
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, 2.2 * p.k * 0.3), 0, 7); ctx.fill();
      }
    }
  }
  // sea sun-glints on the coastal beats
  if (seg === 0 || seg === 2) {
    ctx.fillStyle = BEATS[beat].seaGlint;
    for (let i = 0; i < 26; i++) {
      const dz = 120 + hash(i * 7.9 + Math.floor(st.s / 200)) * 900;
      const lat = 330 + hash(i * 3.1) * 320;
      const p = proj(cam, cam.s + dz, lat, 0);
      ctx.globalAlpha = 0.25 + hash(i * 5) * 0.5;
      ctx.fillRect(p.x, p.y, 14 * p.k * 0.35, 2);
    }
    ctx.globalAlpha = 1;
  }
}

// ---------- airfields ----------
function drawRunway(ctx, cam, s0, s1, beat, label, halfW = 22) {
  s0 = Math.max(s0, cam.s + 4); // never project the strip behind the camera
  const p0a = proj(cam, s0, -halfW, 0), p0b = proj(cam, s0, halfW, 0);
  const p1a = proj(cam, s1, -halfW, 0), p1b = proj(cam, s1, halfW, 0);
  ctx.fillStyle = beat === 'night' ? '#232f42' : '#4a5568';
  ctx.beginPath();
  ctx.moveTo(p0a.x, p0a.y); ctx.lineTo(p0b.x, p0b.y); ctx.lineTo(p1b.x, p1b.y); ctx.lineTo(p1a.x, p1a.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2; ctx.setLineDash([10, 12]);
  ctx.beginPath();
  const c0 = proj(cam, s0, 0, 0), c1 = proj(cam, s1, 0, 0);
  ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y); ctx.stroke();
  ctx.setLineDash([]);
  // seven white threshold bars across the near end of the strip
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  const inner = halfW - 3, slot = (inner * 2) / 7;
  for (let i = 0; i < 7; i++) {
    const la = -inner + i * slot + slot * 0.19, lb = la + slot * 0.62;
    const a = proj(cam, s0 + 8, la, 0), b = proj(cam, s0 + 8, lb, 0);
    const c = proj(cam, s0 + 52, lb, 0), d = proj(cam, s0 + 52, la, 0);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }
  if (beat === 'night' || beat === 'dusk') {
    for (let s = s0; s <= s1; s += 60) {
      for (const side of [-24, 24]) {
        const p = proj(cam, s, side, 1);
        ctx.fillStyle = '#ffca7a';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, 3.4 * p.k * 0.3), 0, 7); ctx.fill();
      }
    }
    // green threshold bar + approach light string
    const t = proj(cam, s1, 0, 1);
    ctx.fillStyle = '#51ff9e';
    ctx.fillRect(t.x - 26 * t.k * 0.3, t.y - 2, 52 * t.k * 0.3, 3.4);
    for (let i = 1; i <= 5; i++) {
      const p = proj(cam, s1 + i * 55, 0, 1);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, 3 * p.k * 0.3), 0, 7); ctx.fill();
    }
  }
  if (label) {
    const p = proj(cam, (s0 + s1) / 2, -135, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `800 ${Math.max(9, 15 * p.k * 0.3)}px system-ui, Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText(label, p.x, p.y);
  }
}
export function drawAirfields(ctx, st, cam, beat) {
  if (cam.s < 900) drawRunway(ctx, cam, -40, 520, beat, 'COAST STRIP');
  // the coast strip's far runway runs under the harbour gates: a converging
  // strip with threshold bars visible below the hero ring on the cover beat
  if (cam.s >= 900 && cam.s < 2100) drawRunway(ctx, cam, 1520, 2250, beat, null, 17);
  if (cam.s > 6800) drawRunway(ctx, cam, 7900, 8450, beat, 'SUMMIT PLATFORM');
}

// ---------- towns and trees ----------
function drawHouse(ctx, x, y, k, seed, lit) {
  const w = 16 * k * 0.32, h = 11 * k * 0.32;
  if (w < 2) return;
  const walls = ['#f2e3c9', '#e8d5b5', '#d9e2ec', '#f0c9a8', '#e3d0f0'][seed % 5];
  ctx.fillStyle = walls; ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = ['#b5523c', '#8a5a3b', '#5b6b8c', '#a33b3b'][seed % 4];
  ctx.beginPath();
  ctx.moveTo(x - w * 0.62, y - h); ctx.lineTo(x, y - h * 1.75); ctx.lineTo(x + w * 0.62, y - h);
  ctx.closePath(); ctx.fill();
  if (lit) {
    ctx.fillStyle = '#ffd98a';
    const wy = y - h * 0.55;
    ctx.fillRect(x - w * 0.28, wy, Math.max(1.4, w * 0.16), Math.max(1.4, h * 0.22));
    if (seed % 2) ctx.fillRect(x + w * 0.12, wy, Math.max(1.4, w * 0.16), Math.max(1.4, h * 0.22));
  }
}
function drawChurch(ctx, x, y, k, lit) {
  const w = 13 * k * 0.32, h = 20 * k * 0.32;
  if (w < 2) return;
  ctx.fillStyle = '#e9e2d0'; ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = '#5b6b8c';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.3, y - h); ctx.lineTo(x, y - h * 2.1); ctx.lineTo(x + w * 0.3, y - h);
  ctx.closePath(); ctx.fill();
  if (lit) { ctx.fillStyle = '#ffd98a'; ctx.fillRect(x - 1.4, y - h * 0.7, 2.8, h * 0.3); }
}
export function drawTowns(ctx, st, cam, beat) {
  const lit = BEATS[beat].lit;
  for (const town of TOWNS) {
    const dz = town.s - cam.s;
    if (dz < -80 || dz > 1900) continue;
    for (let i = 0; i < town.size; i++) {
      const hs = town.s + (hash(i * 3.3 + town.s) - 0.5) * 260;
      const lat = town.side * town.dist + (hash(i * 7.1 + town.s) - 0.5) * 90;
      const p = proj(cam, hs, lat, 0);
      if (p.x < -40 || p.x > W + 40) continue;
      if (i === 0) drawChurch(ctx, p.x, p.y, p.k, lit);
      else drawHouse(ctx, p.x, p.y, p.k, i + town.s, lit);
    }
    if (dz > 60 && dz < 1200) {
      const p = proj(cam, town.s, town.side * town.dist, 30);
      ctx.fillStyle = beat === 'night' ? 'rgba(219,234,254,0.9)' : 'rgba(16,35,63,0.85)';
      ctx.font = `800 ${Math.max(9, 14 * p.k * 0.3)}px system-ui, Arial, sans-serif`;
      ctx.textAlign = 'center'; ctx.fillText(town.name, p.x, p.y);
    }
  }
  // harbour boats near the coast towns
  if (beat === 'dawn' || beat === 'dusk') {
    for (let i = 0; i < 6; i++) {
      const bs = 700 + i * 160 + Math.floor(cam.s / 900) * 0;
      const p = proj(cam, bs, 330 + (i % 3) * 60, 0);
      if (p.dz < 40 || p.dz > 1400) continue;
      const bw = 26 * p.k * 0.3;
      ctx.fillStyle = '#7a4a2b';
      ctx.beginPath();
      ctx.moveTo(p.x - bw, p.y); ctx.lineTo(p.x + bw, p.y); ctx.lineTo(p.x + bw * 0.6, p.y + bw * 0.32); ctx.lineTo(p.x - bw * 0.6, p.y + bw * 0.32);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - bw * 1.1); ctx.stroke();
      ctx.fillStyle = 'rgba(255,250,238,0.95)';
      ctx.beginPath(); ctx.moveTo(p.x, p.y - bw * 1.1); ctx.lineTo(p.x + bw * 0.7, p.y - bw * 0.1); ctx.lineTo(p.x, p.y - bw * 0.1); ctx.closePath(); ctx.fill();
    }
  }
}
export function drawTrees(ctx, st, cam, beat) {
  const dark = beat === 'night' ? '#0d1f18' : beat === 'dusk' ? '#24382a' : '#2e6b34';
  const snowTree = beat === 'midday';
  for (let i = 0; i < 46; i++) {
    const ts = cam.s + 60 + hash(i * 11.3 + Math.floor(cam.s / 160)) * 1500;
    const lat = (hash(i * 5.7) - 0.5) * 900;
    if (Math.abs(lat) < 60) continue;
    const p = proj(cam, ts, lat, 0);
    const th = 22 * p.k * 0.3;
    if (th < 2.4 || p.x < -20 || p.x > W + 20) continue;
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - th * 1.7); ctx.lineTo(p.x - th * 0.55, p.y); ctx.lineTo(p.x + th * 0.55, p.y);
    ctx.closePath(); ctx.fill();
    if (snowTree) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - th * 1.7); ctx.lineTo(p.x - th * 0.3, p.y - th * 0.95); ctx.lineTo(p.x + th * 0.3, p.y - th * 0.95);
      ctx.closePath(); ctx.fill();
    }
  }
}

// ---------- landmarks ----------
function drawLandmark(ctx, lm, p, animT, beat) {
  const k = p.k * 0.3, h = lm.h * k;
  if (h < 3) return;
  const x = p.x, y = p.y;
  const steel = beat === 'night' ? '#8fa8c8' : '#5b6b8c';
  ctx.strokeStyle = steel; ctx.fillStyle = steel; ctx.lineWidth = Math.max(1.2, 2.4 * k);
  switch (lm.kind) {
    case 'turbine': {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
      const a = animT * 2.4 + lm.s;
      for (let b = 0; b < 3; b++) {
        const ang = a + b * 2.094;
        ctx.beginPath(); ctx.moveTo(x, y - h);
        ctx.lineTo(x + Math.cos(ang) * h * 0.42, y - h + Math.sin(ang) * h * 0.42); ctx.stroke();
      }
      break;
    }
    case 'pylon': {
      ctx.beginPath();
      ctx.moveTo(x - h * 0.3, y); ctx.lineTo(x, y - h); ctx.lineTo(x + h * 0.3, y);
      ctx.moveTo(x - h * 0.42, y - h * 0.82); ctx.lineTo(x + h * 0.42, y - h * 0.82);
      ctx.moveTo(x - h * 0.3, y - h * 0.6); ctx.lineTo(x + h * 0.3, y - h * 0.6);
      ctx.stroke();
      break;
    }
    case 'mast': case 'radiotower': {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - h * 0.18, y - h * 0.7); ctx.lineTo(x + h * 0.18, y - h * 0.7); ctx.stroke();
      if (Math.sin(animT * 3 + lm.s) > 0 || beat === 'night') {
        ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(x, y - h, Math.max(1.6, 3 * k), 0, 7); ctx.fill();
      }
      break;
    }
    case 'containers': {
      const cols = ['#c0392b', '#2471a3', '#b7950b', '#1e8449'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = cols[(i + lm.s) % 4];
        ctx.fillRect(x - h * 0.5, y - h * (0.3 + i * 0.3), h, h * 0.28);
      }
      break;
    }
    case 'spire': {
      ctx.fillStyle = beat === 'night' ? '#c8d6ea' : '#e9e2d0';
      ctx.fillRect(x - h * 0.16, y - h * 0.7, h * 0.32, h * 0.7);
      ctx.beginPath(); ctx.moveTo(x - h * 0.2, y - h * 0.7); ctx.lineTo(x, y - h * 1.25); ctx.lineTo(x + h * 0.2, y - h * 0.7); ctx.closePath(); ctx.fill();
      break;
    }
    case 'lighthouse': {
      ctx.fillStyle = '#f4f1e8'; ctx.fillRect(x - h * 0.14, y - h, h * 0.28, h);
      ctx.fillStyle = '#c0392b'; ctx.fillRect(x - h * 0.14, y - h * 0.75, h * 0.28, h * 0.16);
      ctx.fillRect(x - h * 0.14, y - h * 0.4, h * 0.28, h * 0.16);
      ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(x, y - h * 1.04, Math.max(2, 4 * k), 0, 7); ctx.fill();
      if (beat === 'night' || beat === 'dusk' || beat === 'dawn') {
        const ba = Math.sin(animT * 0.8) * 0.5 - 0.4;
        ctx.fillStyle = 'rgba(255,217,138,0.20)';
        ctx.beginPath(); ctx.moveTo(x, y - h * 1.04);
        ctx.lineTo(x + Math.cos(ba) * h * 3.4, y - h * 1.04 + Math.sin(ba) * h * 3.4 - h * 0.3);
        ctx.lineTo(x + Math.cos(ba) * h * 3.4, y - h * 1.04 + Math.sin(ba) * h * 3.4 + h * 0.3);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'barn': {
      ctx.fillStyle = '#a33b3b'; ctx.fillRect(x - h * 0.45, y - h * 0.55, h * 0.9, h * 0.55);
      ctx.fillStyle = '#7a2a2a';
      ctx.beginPath(); ctx.moveTo(x - h * 0.55, y - h * 0.55); ctx.lineTo(x, y - h * 0.9); ctx.lineTo(x + h * 0.55, y - h * 0.55); ctx.closePath(); ctx.fill();
      break;
    }
    case 'silo': {
      ctx.fillStyle = '#cfd8dc'; ctx.fillRect(x - h * 0.2, y - h, h * 0.4, h);
      ctx.beginPath(); ctx.arc(x, y - h, h * 0.2, Math.PI, 0); ctx.fill();
      break;
    }
    case 'crane': {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.lineTo(x + h * 0.9, y - h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + h * 0.75, y - h); ctx.lineTo(x + h * 0.75, y - h * 0.55); ctx.stroke();
      ctx.fillStyle = '#c0392b'; ctx.fillRect(x + h * 0.62, y - h * 0.55, h * 0.26, h * 0.18);
      break;
    }
    case 'watertower': {
      ctx.beginPath(); ctx.moveTo(x - h * 0.25, y); ctx.lineTo(x - h * 0.12, y - h * 0.7);
      ctx.moveTo(x + h * 0.25, y); ctx.lineTo(x + h * 0.12, y - h * 0.7); ctx.stroke();
      ctx.fillStyle = '#7fb3d5'; ctx.beginPath(); ctx.ellipse(x, y - h * 0.82, h * 0.3, h * 0.2, 0, 0, 7); ctx.fill();
      break;
    }
    case 'windmill': {
      ctx.fillStyle = '#e9e2d0';
      ctx.beginPath(); ctx.moveTo(x - h * 0.22, y); ctx.lineTo(x - h * 0.1, y - h * 0.8); ctx.lineTo(x + h * 0.1, y - h * 0.8); ctx.lineTo(x + h * 0.22, y); ctx.closePath(); ctx.fill();
      const a = animT * 1.6 + lm.s;
      ctx.strokeStyle = '#8a5a3b';
      for (let b = 0; b < 4; b++) {
        const ang = a + b * 1.571;
        ctx.beginPath(); ctx.moveTo(x, y - h * 0.85);
        ctx.lineTo(x + Math.cos(ang) * h * 0.4, y - h * 0.85 + Math.sin(ang) * h * 0.4); ctx.stroke();
      }
      break;
    }
    case 'windsock': {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
      ctx.fillStyle = '#f39c12';
      ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.55, y - h * 0.92); ctx.lineTo(x, y - h * 0.84); ctx.closePath(); ctx.fill();
      break;
    }
    case 'bridge': {
      ctx.beginPath(); ctx.moveTo(x - h * 1.4, y - h * 0.3); ctx.lineTo(x + h * 1.4, y - h * 0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - h * 0.7, y); ctx.lineTo(x - h * 0.7, y - h * 0.3);
      ctx.moveTo(x + h * 0.7, y); ctx.lineTo(x + h * 0.7, y - h * 0.3); ctx.stroke();
      break;
    }
    case 'suspension': {
      ctx.beginPath(); ctx.moveTo(x - h * 2.2, y - h * 0.35); ctx.lineTo(x + h * 2.2, y - h * 0.35); ctx.stroke();
      for (const sx of [-1.1, 1.1]) {
        ctx.beginPath(); ctx.moveTo(x + sx * h, y); ctx.lineTo(x + sx * h, y - h); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(x - h * 2.2, y - h * 0.35); ctx.lineTo(x - h * 1.1, y - h);
      ctx.lineTo(x + h * 1.1, y - h); ctx.lineTo(x + h * 2.2, y - h * 0.35); ctx.stroke();
      break;
    }
    case 'arch': {
      ctx.strokeStyle = beat === 'night' ? '#5a708c' : '#b07f4e'; ctx.lineWidth = Math.max(2, 7 * k);
      ctx.beginPath(); ctx.arc(x, y, h * 1.15, Math.PI, 0); ctx.stroke();
      break;
    }
    default: {
      ctx.fillRect(x - 2, y - h, 4, h);
    }
  }
}
export function drawLandmarks(ctx, st, cam, animT, beat) {
  const vis = [];
  for (const lm of LANDMARKS) {
    const dz = lm.s - cam.s;
    if (dz < -30 || dz > 2000) continue;
    vis.push(lm);
  }
  vis.sort((a, b) => b.s - a.s); // far first
  for (const lm of vis) {
    const p = proj(cam, lm.s, lm.side * lm.dist, 0);
    if (p.x < -120 || p.x > W + 120) continue;
    drawLandmark(ctx, lm, p, animT, beat);
  }
}
export { ROUTE_LENGTH };
