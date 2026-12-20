// SKYLINE EXPRESS — v3 renderer.
// Rear chase camera, full-bleed perspective terrain, HUD framing the edges.
// Every number drawn comes from engine state (snapshot fields on view.st);
// this file only turns that state into pixels.

import {
  ROUTE_LENGTH, SEGMENTS, RINGS, PODS, LANDMARKS, AIRCRAFT, SHIFTS, RIVALS,
  routeX, terrainH, segmentAt,
} from './data.js';
import { altitude, heading, rivalS, rivalLanePos, rivalDelta } from './engine.js';

const W = 1280, H = 480;
const CRUISE = 55; // matches engine CRUISE_ABOVE

export function groundY(s, u) {
  return terrainH(s) + 4 * Math.sin(s * 0.002 + (u || 0) * 0.01);
}

// ---------- small helpers ----------
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function txt(ctx, s, x, y, size, color, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, Arial, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
function segIdx(s) {
  for (let i = 0; i < SEGMENTS.length; i++) if (s < SEGMENTS[i].to) return i;
  return SEGMENTS.length - 1;
}

// ---------- projection ----------
// Pseudo-3D chase camera. dz = metres ahead of the plane, lat = metres
// right of the route centreline, h = metres above local terrain.
function makeCam(st) {
  const next = st.nextRing < RINGS.length ? RINGS[st.nextRing] : null;
  const aimU = next ? st.u * 0.3 + next.du * 0.7 : st.u * 0.5;
  const horizon = 176 - clamp((st.v - CRUISE) * 0.35, -16, 22);
  return { aimU, horizon, s: st.s };
}
function pxPerM(dz) { return 350 / (dz + 92); }
function groundScreenY(cam, dz) { return cam.horizon + 304 * 92 / (dz + 92); }
function proj(cam, s, lat, h) {
  const dz = s - cam.s;
  const k = pxPerM(Math.max(dz, -60));
  return {
    dz, k,
    x: 640 + (lat - cam.aimU) * k,
    y: groundScreenY(cam, Math.max(dz, -60)) - (h || 0) * k,
  };
}

// ---------- sky, far country ----------
const SKIES = [
  ['#2f7fd0', '#8fd0f7', '#dff3ff'],
  ['#3a86d4', '#93c9f2', '#e8f6ff'],
  ['#5ea9e6', '#a5d3f5', '#ffe9bd'],
  ['#4f9ede', '#b7dcf7', '#f2faff'],
];
function drawSky(ctx, st, cam, animT) {
  const seg = segIdx(st.s);
  const g = ctx.createLinearGradient(0, 0, 0, cam.horizon + 30);
  g.addColorStop(0, SKIES[seg][0]); g.addColorStop(0.62, SKIES[seg][1]); g.addColorStop(1, SKIES[seg][2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, cam.horizon + 34);

  // sun (lower and larger in the canyon's golden light)
  const sunX = seg === 2 ? 1010 : 1085, sunY = seg === 2 ? 96 : 58, sunR = seg === 2 ? 34 : 25;
  const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, sunR * 3.4);
  sg.addColorStop(0, 'rgba(255,246,200,0.95)'); sg.addColorStop(0.35, 'rgba(255,230,150,0.45)'); sg.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, sunR * 3.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff6cf'; ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 7); ctx.fill();

  // big soft clouds, slow parallax
  for (let i = 0; i < 9; i++) {
    const cx = ((hash(i * 3 + 1) * 1500 - st.s * 0.012 - animT * 3) % 1500 + 1500) % 1500 - 110;
    const cy = 26 + hash(i * 7 + 2) * 105;
    const cw = 90 + hash(i * 5 + 3) * 130;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw * 0.5, cw * 0.16, 0, 0, 7);
    ctx.ellipse(cx - cw * 0.28, cy + 4, cw * 0.3, cw * 0.12, 0, 0, 7);
    ctx.ellipse(cx + cw * 0.3, cy + 3, cw * 0.32, cw * 0.13, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,205,230,0.35)';
    ctx.beginPath(); ctx.ellipse(cx, cy + cw * 0.12, cw * 0.42, cw * 0.08, 0, 0, 7); ctx.fill();
  }

  // far ridges: two silhouette layers, snow caps on ridge / summit
  const layers = seg === 2
    ? [{ c: '#c99a68', base: cam.horizon + 6, amp: 46, seed: 41 }, { c: '#b07f4e', base: cam.horizon + 16, amp: 30, seed: 97 }]
    : [{ c: '#9db9d6', base: cam.horizon + 4, amp: 58, seed: 41 }, { c: '#7fa5c9', base: cam.horizon + 14, amp: 38, seed: 97 }];
  for (const L of layers) {
    ctx.fillStyle = L.c; ctx.beginPath(); ctx.moveTo(-20, L.base + 40);
    for (let x = -20; x <= W + 20; x += 40) {
      const p = hash(Math.floor((x + st.s * 0.02) / 40) + L.seed);
      ctx.lineTo(x, L.base - L.amp * (0.35 + p * 0.85));
    }
    ctx.lineTo(W + 20, L.base + 40); ctx.closePath(); ctx.fill();
  }
  if (seg === 1 || seg === 3) {
    // snow caps on the far layer peaks
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (let x = 0; x <= W; x += 40) {
      const p = hash(Math.floor((x + st.s * 0.02) / 40) + 41);
      if (p > 0.62) {
        const y = layers[0].base - layers[0].amp * (0.35 + p * 0.85);
        ctx.beginPath(); ctx.moveTo(x - 13, y + 11); ctx.lineTo(x + 3, y - 1); ctx.lineTo(x + 17, y + 11); ctx.closePath(); ctx.fill();
      }
    }
  }
  if (seg === 1 || seg === 3) {
    // one hero snow peak on the left so the ridge reads at thumbnail size
    ctx.fillStyle = '#8fb0d4';
    ctx.beginPath(); ctx.moveTo(-30, cam.horizon + 22); ctx.lineTo(150, 52); ctx.lineTo(330, cam.horizon + 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a9c6e4';
    ctx.beginPath(); ctx.moveTo(150, 52); ctx.lineTo(330, cam.horizon + 22); ctx.lineTo(150, cam.horizon + 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(150, 52); ctx.lineTo(196, 96); ctx.lineTo(172, 92); ctx.lineTo(158, 104); ctx.lineTo(140, 90); ctx.lineTo(118, 98); ctx.closePath(); ctx.fill();
  }
  // birds
  ctx.strokeStyle = 'rgba(30,50,80,0.65)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const bx = 240 + i * 46 + Math.sin(animT * 0.6 + i) * 8, by = 74 + i * 13 + Math.cos(animT * 0.9 + i * 2) * 3;
    const f = 3 + Math.sin(animT * 6 + i * 2) * 2;
    ctx.beginPath(); ctx.moveTo(bx - 7, by + f); ctx.lineTo(bx, by); ctx.lineTo(bx + 7, by + f); ctx.stroke();
  }
}

// ---------- ground strips ----------
const DZ_EDGES = [0, 42, 92, 152, 232, 332, 462, 622, 822, 1062, 1352, 1702, 2122];
const LAT_CELLS = [-560, -340, -210, -125, -62, 0, 62, 125, 210, 340, 560];
const FIELD_COLORS = [
  ['#69b455', '#7cc464', '#5aa347', '#a9c46a', '#d9c27a', '#8fbf6f'],
  ['#7fae62', '#8cab72', '#6f9b57', '#b7c98a', '#d9c27a', '#a8bf7d'],
  ['#d99a55', '#c98a4b', '#e8b06a', '#b97a3e', '#e5c184', '#cd8f4f'],
  ['#eef4fa', '#dfe9f2', '#ccdbe8', '#ffffff', '#cfe0ee', '#e6eef7'],
];
function stripColor(seg, cellI, bandS) {
  const h = hash(cellI * 13.7 + Math.floor(bandS / 95) * 3.1);
  const pal = FIELD_COLORS[seg];
  if (seg === 1 && h > 0.94) return '#f4f9ff'; // sparse snow patches on the ridge
  return pal[Math.floor(h * pal.length) % pal.length];
}
function drawGround(ctx, st, cam) {
  const seg = segIdx(st.s);
  for (let e = DZ_EDGES.length - 2; e >= 0; e--) {
    const dzFar = DZ_EDGES[e + 1], dzNear = DZ_EDGES[e];
    const bandS = st.s + (dzFar + dzNear) / 2;
    const bSeg = segIdx(bandS);
    for (let c = 0; c < LAT_CELLS.length - 1; c++) {
      const l0 = LAT_CELLS[c], l1 = LAT_CELLS[c + 1];
      const p00 = proj(cam, st.s + dzNear, l0, 0), p01 = proj(cam, st.s + dzNear, l1, 0);
      const p10 = proj(cam, st.s + dzFar, l0, 0), p11 = proj(cam, st.s + dzFar, l1, 0);
      ctx.fillStyle = stripColor(bSeg, c, bandS);
      ctx.beginPath();
      ctx.moveTo(p00.x, p00.y); ctx.lineTo(p01.x, p01.y); ctx.lineTo(p11.x, p11.y); ctx.lineTo(p10.x, p10.y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,70,40,0.14)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p00.x, p00.y); ctx.lineTo(p10.x, p10.y); ctx.stroke();
    }
    // river ribbon down the canyon floor
    if (bSeg === 2) {
      const r0 = proj(cam, st.s + dzNear, -78, 0), r1 = proj(cam, st.s + dzNear, -18, 0);
      const r2 = proj(cam, st.s + dzFar, -4, 0), r3 = proj(cam, st.s + dzFar, -56, 0);
      ctx.fillStyle = '#3fc1d4';
      ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.lineTo(r3.x, r3.y); ctx.closePath(); ctx.fill();
    }
    // route centreline dashes (the racing line on the ground)
    if (e % 2 === 0) {
      const c0 = proj(cam, st.s + dzNear, -3, 0), c1 = proj(cam, st.s + dzNear, 3, 0);
      const c2 = proj(cam, st.s + dzFar, 3, 0), c3 = proj(cam, st.s + dzFar, -3, 0);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.closePath(); ctx.fill();
    }
  }
  drawSea(ctx, st, cam);
  // canyon walls: strata cliffs converging on both sides
  if (st.s > 4250 && st.s < 6800) drawCanyonWalls(ctx, st, cam);
}

// One smooth coastline polygon (no per-strip banding), sand rim, wave sparkle.
function drawSea(ctx, st, cam) {
  if (st.s > 2300) return;
  const pts = [];
  for (let e = DZ_EDGES.length - 1; e >= 0; e--) {
    const dz = DZ_EDGES[e];
    const coast = 158 + 46 * Math.sin((st.s + dz) * 0.0016) + 14 * Math.sin((st.s + dz) * 0.006);
    pts.push(proj(cam, st.s + dz, coast, 0));
  }
  const g = ctx.createLinearGradient(0, cam.horizon, 0, H);
  g.addColorStop(0, '#8fd0f0'); g.addColorStop(0.5, '#3fa8d8'); g.addColorStop(1, '#1f7fc0');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.lineTo(W + 60, H); ctx.lineTo(W + 60, cam.horizon - 6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#efdfae'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 46; i++) {
    const dz = hash(i * 17.3) * 1700;
    const coast = 158 + 46 * Math.sin((st.s + dz) * 0.0016);
    const p = proj(cam, st.s + dz, coast + 30 + hash(i * 5.1) * 260, 0);
    if (p.x > W - 8) continue;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 10 + hash(i) * 12, p.y); ctx.stroke();
  }
  // two sailboats
  for (let i = 0; i < 2; i++) {
    const p = proj(cam, st.s + 620 + i * 480, 330 + i * 60, 0);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 13); ctx.lineTo(p.x + 9, p.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c62828'; ctx.fillRect(p.x - 6, p.y, 14, 3);
  }
}

function drawCanyonWalls(ctx, st, cam) {
  const bands = ['#e8b06a', '#cd8f4f', '#e5c184', '#b97a3e', '#d99a55'];
  for (const side of [-1, 1]) {
    for (let b = 0; b < bands.length; b++) {
      ctx.fillStyle = bands[b];
      ctx.beginPath();
      let first = true;
      for (let e = DZ_EDGES.length - 1; e >= 0; e--) {
        const dz = DZ_EDGES[e];
        const topH = 150 - b * 26 + 18 * Math.sin((st.s + dz) * 0.004 + side);
        const p = proj(cam, st.s + dz, side * 168, topH);
        if (first) { ctx.moveTo(p.x, p.y); first = false; } else ctx.lineTo(p.x, p.y);
      }
      for (let e = 0; e < DZ_EDGES.length; e++) {
        const dz = DZ_EDGES[e];
        const botH = Math.max(0, 124 - b * 26);
        const p = proj(cam, st.s + dz, side * 168, botH);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath(); ctx.fill();
    }
    // rock speckle + shadow foot so the walls read as cliffs, not rays
    ctx.strokeStyle = 'rgba(120,70,30,0.35)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 16; i++) {
      const dz = 60 + hash(i * 23 + side * 5) * 1300;
      const p = proj(cam, st.s + dz, side * 168, 30 + hash(i * 7) * 105);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + side * 14 * p.k, p.y + 3); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(90,50,20,0.22)';
    ctx.beginPath();
    for (let e = DZ_EDGES.length - 1; e >= 0; e--) {
      const p = proj(cam, st.s + DZ_EDGES[e], side * 168, 16);
      if (e === DZ_EDGES.length - 1) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    for (let e = 0; e < DZ_EDGES.length; e++) {
      const p = proj(cam, st.s + DZ_EDGES[e], side * 168, 0);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath(); ctx.fill();
    // scrub on the rim
    ctx.strokeStyle = 'rgba(90,140,70,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let e = DZ_EDGES.length - 1; e >= 0; e--) {
      const dz = DZ_EDGES[e];
      const p = proj(cam, st.s + dz, side * 168, 152 + 18 * Math.sin((st.s + dz) * 0.004 + side));
      if (e === DZ_EDGES.length - 1) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
}

// ---------- runway / airfields ----------
function drawRunway(ctx, cam, s0, s1, latC, widthM, label) {
  const a = proj(cam, s0, latC - widthM / 2, 0), b = proj(cam, s0, latC + widthM / 2, 0);
  const c = proj(cam, s1, latC + widthM / 2, 0), d = proj(cam, s1, latC - widthM / 2, 0);
  ctx.fillStyle = '#4a5568';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
  // threshold bars + centre dashes + edge lights
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const lat = latC - widthM / 2 + (i + 0.5) * widthM / 4;
    const p0 = proj(cam, s0 + 6, lat, 0), p1 = proj(cam, s0 + 26, lat, 0);
    ctx.lineWidth = Math.max(1.5, p0.k * 2.4); ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
  for (let s = s0 + 50; s < s1 - 20; s += 46) {
    const p0 = proj(cam, s, latC, 0), p1 = proj(cam, s + 20, latC, 0);
    ctx.lineWidth = Math.max(1.2, p0.k * 2); ctx.strokeStyle = '#ffe98a';
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
  ctx.fillStyle = '#ffd166';
  for (let s = s0; s <= s1; s += 60) {
    for (const side of [-1, 1]) {
      const p = proj(cam, s, latC + side * widthM / 2, 0);
      ctx.beginPath(); ctx.arc(p.x, p.y - 1, Math.max(1.2, p.k * 1.1), 0, 7); ctx.fill();
    }
  }
  if (label) {
    const p = proj(cam, s0 + 90, latC, 0);
    txt(ctx, label, p.x, p.y - 4, clamp(p.k * 9, 9, 20), 'rgba(255,255,255,0.9)', 'center', 800);
  }
}
function drawAirfields(ctx, st, cam) {
  // home strip receding below-left on the cover climb; summit platform ahead at the end
  if (st.s < 2100) {
    drawRunway(ctx, cam, st.s + 30, st.s + 560, -150, 34, '09');
    // hangar + windsock beside it
    const hp = proj(cam, st.s + 210, -196, 0);
    const hw = 26 * hp.k, hh = 11 * hp.k;
    ctx.fillStyle = '#8d6e63'; ctx.fillRect(hp.x - hw / 2, hp.y - hh, hw, hh);
    ctx.fillStyle = '#6d4c41'; ctx.beginPath(); ctx.moveTo(hp.x - hw / 2 - 3, hp.y - hh); ctx.lineTo(hp.x, hp.y - hh * 1.7); ctx.lineTo(hp.x + hw / 2 + 3, hp.y - hh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(hp.x - hw * 0.18, hp.y - hh * 0.55, hw * 0.36, hh * 0.55);
  }
  if (st.s > 600 && st.s < 2600) drawRunway(ctx, cam, st.s + 1150, st.s + 1500, 230, 26, ''); // distant second airfield
  if (st.s > 6900) drawRunway(ctx, cam, Math.max(st.s + 20, 7620), 8200, 0, 44, 'SUMMIT');
}

// ---------- ground objects ----------
function drawTree(ctx, x, y, k, dark) {
  const h = 15 * k, w = 5.5 * k;
  ctx.fillStyle = '#6d4c41'; ctx.fillRect(x - w * 0.12, y - h * 0.22, w * 0.24, h * 0.22);
  ctx.fillStyle = dark ? '#1f6b3a' : '#2e8b47';
  ctx.beginPath(); ctx.moveTo(x - w, y - h * 0.18); ctx.lineTo(x, y - h); ctx.lineTo(x + w, y - h * 0.18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark ? '#2a7d46' : '#3aa655';
  ctx.beginPath(); ctx.moveTo(x - w * 0.7, y - h * 0.45); ctx.lineTo(x, y - h * 1.12); ctx.lineTo(x + w * 0.7, y - h * 0.45); ctx.closePath(); ctx.fill();
}
function drawHouse(ctx, x, y, k, seed) {
  const w = 13 * k, h = 8 * k;
  const wall = ['#fff3e0', '#ffe0b2', '#f8e1e7', '#e3f2fd', '#fff8e1'][Math.floor(hash(seed) * 5)];
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(x, y + 1, w * 0.62, h * 0.14, 0, 0, 7); ctx.fill();
  ctx.fillStyle = wall; ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = hash(seed + 1) > 0.5 ? '#c62828' : '#795548';
  ctx.beginPath(); ctx.moveTo(x - w * 0.62, y - h); ctx.lineTo(x, y - h * 1.65); ctx.lineTo(x + w * 0.62, y - h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffca28';
  ctx.fillRect(x - w * 0.3, y - h * 0.62, w * 0.16, h * 0.3);
  ctx.fillRect(x + w * 0.14, y - h * 0.62, w * 0.16, h * 0.3);
  ctx.fillStyle = '#5d4037'; ctx.fillRect(x - w * 0.07, y - h * 0.5, w * 0.14, h * 0.5);
}
function drawChurch(ctx, x, y, k) {
  const w = 15 * k, h = 10 * k;
  ctx.fillStyle = '#fafafa'; ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = '#455a64'; ctx.beginPath(); ctx.moveTo(x - w * 0.6, y - h); ctx.lineTo(x, y - h * 1.7); ctx.lineTo(x + w * 0.6, y - h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#eceff1'; ctx.fillRect(x + w * 0.28, y - h * 2.1, w * 0.24, h * 1.2);
  ctx.fillStyle = '#37474f'; ctx.beginPath(); ctx.moveTo(x + w * 0.22, y - h * 2.1); ctx.lineTo(x + w * 0.4, y - h * 3.0); ctx.lineTo(x + w * 0.58, y - h * 2.1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = Math.max(1, k * 0.7);
  ctx.beginPath(); ctx.moveTo(x + w * 0.4, y - h * 3.25); ctx.lineTo(x + w * 0.4, y - h * 2.95); ctx.moveTo(x + w * 0.32, y - h * 3.12); ctx.lineTo(x + w * 0.48, y - h * 3.12); ctx.stroke();
  ctx.fillStyle = '#ffca28'; ctx.fillRect(x - w * 0.08, y - h * 0.7, w * 0.16, h * 0.45);
}
const TOWNS = [
  { s0: 750, s1: 1650, side: 1, lat: 205, n: 14 },
  { s0: 2950, s1: 3650, side: -1, lat: 175, n: 16 },
  { s0: 3100, s1: 3500, side: 1, lat: 240, n: 8 },
  { s0: 5150, s1: 5550, side: 1, lat: 230, n: 7 },
  { s0: 7000, s1: 7600, side: -1, lat: 190, n: 9 },
];
function drawTowns(ctx, st, cam) {
  for (const t of TOWNS) {
    for (let i = 0; i < t.n; i++) {
      const s = t.s0 + (i + hash(i * 3 + t.s0) * 0.8) * (t.s1 - t.s0) / t.n;
      const dz = s - st.s; if (dz < 15 || dz > 1600) continue;
      const lat = t.side * (t.lat + (hash(i * 7 + t.s0) - 0.5) * 90);
      const p = proj(cam, s, lat, 0);
      if (p.x < -40 || p.x > W + 40) continue;
      const hk = Math.min(p.k, 1.9);
      if (i === 3) drawChurch(ctx, p.x, p.y, hk); else drawHouse(ctx, p.x, p.y, hk, i * 11 + t.s0);
    }
  }
}
function drawTrees(ctx, st, cam) {
  const seg = segIdx(st.s);
  const base = Math.floor(st.s / 85) * 85;
  for (let i = -1; i < 22; i++) {
    const s = base + i * 85 + hash(base + i * 13) * 40;
    const dz = s - st.s; if (dz < 18 || dz > 1550) continue;
    for (const side of [-1, 1]) {
      if (hash(s * 0.3 + side * 7) < 0.3) continue;
      if (seg === 2 && Math.abs(side) && hash(s + side) < 0.55) continue; // sparse in canyon
      const lat = side * (95 + hash(s * 1.7 + side * 3) * 230);
      if (seg === 2 && Math.abs(lat) < 185) continue; // keep off canyon walls
      const p = proj(cam, s, lat, 0);
      if (p.x < -30 || p.x > W + 30) continue;
      drawTree(ctx, p.x, p.y, p.k * (0.8 + hash(s + side) * 0.5), seg === 1 || seg === 3);
    }
  }
}
function drawLandmark(ctx, lm, p, animT) {
  const k = p.k, x = p.x, y = p.y, h = lm.h * k;
  ctx.strokeStyle = '#37474f'; ctx.fillStyle = '#546e7a';
  switch (lm.kind) {
    case 'turbine': case 'windmill': {
      ctx.lineWidth = Math.max(1.4, k * 1.1);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
      ctx.strokeStyle = '#eceff1'; ctx.lineWidth = Math.max(1.2, k * 0.9);
      for (let b = 0; b < 3; b++) {
        const a = animT * 2.4 + b * 2.094 + lm.s * 0.01;
        ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + Math.cos(a) * h * 0.42, y - h + Math.sin(a) * h * 0.42); ctx.stroke();
      }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y - h, Math.max(1.4, k), 0, 7); ctx.fill();
      break;
    }
    case 'pylon': case 'mast': case 'radiotower': {
      ctx.lineWidth = Math.max(1.2, k * 0.9);
      ctx.beginPath();
      ctx.moveTo(x - h * 0.22, y); ctx.lineTo(x, y - h); ctx.lineTo(x + h * 0.22, y);
      ctx.moveTo(x - h * 0.3, y - h * 0.78); ctx.lineTo(x + h * 0.3, y - h * 0.78);
      ctx.moveTo(x - h * 0.16, y - h * 0.45); ctx.lineTo(x + h * 0.16, y - h * 0.45);
      ctx.stroke();
      ctx.fillStyle = '#ef5350'; ctx.beginPath(); ctx.arc(x, y - h - 2, Math.max(1.4, k), 0, 7); ctx.fill();
      break;
    }
    case 'containers': {
      const cols = ['#e4572e', '#3fa7d6', '#7bc950'];
      for (let i = 0; i < 3; i++) { ctx.fillStyle = cols[i]; ctx.fillRect(x - h * 0.5 + (i % 2) * h * 0.55, y - h * 0.32 * (Math.floor(i / 2) + 1), h * 0.52, h * 0.3); }
      break;
    }
    case 'spire': drawChurch(ctx, x, y, k * 1.15); break;
    case 'lighthouse': {
      ctx.fillStyle = '#fff'; ctx.fillRect(x - h * 0.14, y - h, h * 0.28, h);
      ctx.fillStyle = '#e63946'; ctx.fillRect(x - h * 0.14, y - h * 0.75, h * 0.28, h * 0.2); ctx.fillRect(x - h * 0.14, y - h * 0.4, h * 0.28, h * 0.2);
      ctx.fillStyle = '#ffd54f'; ctx.beginPath(); ctx.arc(x, y - h * 1.05, h * 0.12, 0, 7); ctx.fill();
      break;
    }
    case 'barn': {
      ctx.fillStyle = '#b23a2e'; ctx.fillRect(x - h * 0.45, y - h * 0.55, h * 0.9, h * 0.55);
      ctx.fillStyle = '#7f2a20'; ctx.beginPath(); ctx.moveTo(x - h * 0.55, y - h * 0.55); ctx.lineTo(x, y - h); ctx.lineTo(x + h * 0.55, y - h * 0.55); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, k * 0.6); ctx.strokeRect(x - h * 0.14, y - h * 0.4, h * 0.28, h * 0.4);
      break;
    }
    case 'silo': case 'watertower': {
      ctx.fillStyle = '#cfd8dc'; ctx.fillRect(x - h * 0.16, y - h, h * 0.32, h);
      ctx.fillStyle = '#90a4ae'; ctx.beginPath(); ctx.arc(x, y - h, h * 0.16, Math.PI, 0); ctx.fill();
      break;
    }
    case 'crane': {
      ctx.lineWidth = Math.max(1.4, k); ctx.strokeStyle = '#f9a825';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.lineTo(x + h * 0.7, y - h); ctx.moveTo(x + h * 0.55, y - h); ctx.lineTo(x + h * 0.55, y - h * 0.6); ctx.stroke();
      ctx.fillStyle = '#6d4c41'; ctx.fillRect(x + h * 0.45, y - h * 0.6, h * 0.2, h * 0.16);
      break;
    }
    case 'bridge': {
      ctx.strokeStyle = '#78909c'; ctx.lineWidth = Math.max(1.6, k * 1.4);
      ctx.beginPath(); ctx.moveTo(x - h * 0.8, y - h * 0.5); ctx.lineTo(x + h * 0.8, y - h * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - h * 0.8, y); ctx.lineTo(x - h * 0.8, y - h * 0.5); ctx.moveTo(x + h * 0.8, y); ctx.lineTo(x + h * 0.8, y - h * 0.5); ctx.stroke();
      break;
    }
    case 'windsock': {
      ctx.lineWidth = Math.max(1.2, k * 0.8); ctx.strokeStyle = '#eceff1';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
      ctx.fillStyle = '#ff7043';
      ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.5, y - h * 0.9); ctx.lineTo(x, y - h * 0.78); ctx.closePath(); ctx.fill();
      break;
    }
    default: {
      ctx.fillStyle = '#90a4ae'; ctx.fillRect(x - h * 0.2, y - h * 0.7, h * 0.4, h * 0.7);
    }
  }
}
function drawLandmarks(ctx, st, cam, animT) {
  for (const lm of LANDMARKS) {
    const dz = lm.s - st.s;
    if (dz < 12 || dz > 1750) continue;
    if (lm.kind === 'suspension' || lm.kind === 'arch' || lm.kind === 'river') continue; // set pieces below
    const p = proj(cam, lm.s, lm.side * lm.dist, 0);
    if (p.x < -60 || p.x > W + 60) continue;
    p.k = Math.min(p.k, 1.7); // near landmarks must not become white pillars
    drawLandmark(ctx, lm, p, animT);
  }
  // suspension bridge + rock arch set pieces
  for (const lm of LANDMARKS) {
    if (lm.kind !== 'suspension' && lm.kind !== 'arch') continue;
    const dz = lm.s - st.s; if (dz < 20 || dz > 1500) continue;
    const c = proj(cam, lm.s, 0, 0);
    if (lm.kind === 'suspension') {
      const deckY = c.y - Math.max(lm.h * c.k * 0.72, 40), half = Math.max(185 * c.k, 300);
      ctx.strokeStyle = '#4e342e'; ctx.lineWidth = Math.max(3.5, c.k * 3.4);
      ctx.beginPath(); ctx.moveTo(c.x - half, deckY); ctx.lineTo(c.x + half, deckY); ctx.stroke();
      ctx.strokeStyle = '#3e2723'; ctx.lineWidth = Math.max(3, c.k * 2.6);
      for (const sx of [-0.62, 0.62]) { ctx.beginPath(); ctx.moveTo(c.x + sx * half, deckY + Math.max(lm.h * c.k * 0.5, 26)); ctx.lineTo(c.x + sx * half, deckY - Math.max(lm.h * c.k * 0.42, 22)); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, c.k * 0.8);
      ctx.beginPath(); ctx.moveTo(c.x - half, deckY - lm.h * c.k * 0.3);
      ctx.quadraticCurveTo(c.x, deckY + lm.h * c.k * 0.16, c.x + half, deckY - lm.h * c.k * 0.3); ctx.stroke();
      for (let i = -4; i <= 4; i++) {
        const hx = c.x + i * half / 4.6;
        ctx.beginPath(); ctx.moveTo(hx, deckY - lm.h * c.k * 0.3 + Math.abs(i) * 1.2); ctx.lineTo(hx, deckY); ctx.stroke();
      }
    } else {
      const topY = c.y - Math.max(lm.h * c.k * 1.5, 74), half = Math.max(120 * c.k, 195), legW = Math.max(26 * c.k, 26);
      ctx.fillStyle = '#c98a4b';
      ctx.fillRect(c.x - half - legW, topY + lm.h * c.k * 0.4, legW, c.y - topY);
      ctx.fillRect(c.x + half, topY + lm.h * c.k * 0.4, legW, c.y - topY);
      ctx.beginPath(); ctx.ellipse(c.x, topY + lm.h * c.k * 0.42, half + legW, lm.h * c.k * 0.44, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#e8b06a';
      ctx.beginPath(); ctx.ellipse(c.x, topY + lm.h * c.k * 0.4, half + legW * 0.6, lm.h * c.k * 0.3, 0, Math.PI, 0); ctx.fill();
    }
  }
}

// ---------- fuel pods ----------
function drawPods(ctx, st, cam, animT) {
  for (let i = 0; i < PODS.length; i++) {
    if (st.podState[i]) continue;
    const pod = PODS[i], dz = pod.s - st.s;
    if (dz < 15 || dz > 1400) continue;
    const p = proj(cam, pod.s, pod.du, CRUISE + pod.dv);
    const r = clamp(9 * p.k, 3, 20) * (1 + Math.sin(animT * 4 + i) * 0.08);
    ctx.fillStyle = 'rgba(255,183,77,0.3)'; ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.9, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb74d';
    ctx.beginPath(); ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r * 0.7, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r * 0.7, p.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3e0'; ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.28, 0, 7); ctx.fill();
  }
}

// ---------- rings ----------
function ringScreen(cam, ring) {
  const p = proj(cam, ring.s, ring.du, CRUISE + ring.dv);
  const r = clamp(ring.r * p.k * 2.75, 22, 152);
  return { x: p.x, y: p.y, r, dz: p.dz };
}
function drawRing(ctx, cam, ring, isNext, animT) {
  const { x, y, r, dz } = ringScreen(cam, ring);
  if (dz < -40 || dz > 1900) return;
  const col = `hsl(${ring.hue} 90% 62%)`;
  const colD = `hsl(${ring.hue} 85% 45%)`;
  ctx.save();
  ctx.shadowColor = col; ctx.shadowBlur = isNext ? 26 : 10;
  ctx.strokeStyle = colD; ctx.lineWidth = Math.max(4, r * 0.16);
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(3, r * 0.1);
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1.4, r * 0.035);
  ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, 7); ctx.stroke();
  // chevrons pointing in (next ring only — the far ring stays clean)
  if (isNext) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, r * 0.05);
    for (const a of [0.6, 2.5, 4.4]) {
      const cx = x + Math.cos(a + animT * 0.4) * r * 0.7, cy = y + Math.sin(a + animT * 0.4) * r * 0.7;
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.07, 0, 7); ctx.stroke();
    }
  }
  // numbered pennant on top
  const pw = Math.max(20, r * 0.42), ph = Math.max(13, r * 0.26);
  ctx.fillStyle = colD;
  ctx.beginPath(); ctx.moveTo(x, y - r - ph * 0.4); ctx.lineTo(x + pw, y - r + ph * 0.1); ctx.lineTo(x, y - r + ph * 0.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y - r, Math.max(8, r * 0.17), 0, 7); ctx.fill();
  txt(ctx, String(ring.n), x, y - r + 1, Math.max(11, r * 0.24), colD, 'center', 800);
  if (isNext) {
    // distance readout beside the hoop's right edge, clear of the plane
    const dTxt = `${Math.max(0, Math.round(dz))} m`;
    const dSize = clamp(r * 0.24, 14, 22);
    ctx.font = `800 ${dSize}px system-ui, Arial, sans-serif`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(10,25,45,0.85)'; ctx.lineWidth = 4;
    ctx.strokeText(dTxt, x + r + 12, y + r * 0.45);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(dTxt, x + r + 12, y + r * 0.45);
  }
  ctx.restore();
}
function drawSparkBurst(ctx, st, cam) {
  const ev = st.events[st.events.length - 1];
  if (!ev || (ev.kind !== 'PERFECT' && ev.kind !== 'RING')) return;
  const age = st.t - ev.at;
  if (age < 0 || age > 1.5) return;
  const cx = 640, cy = 214;
  const n = ev.kind === 'PERFECT' ? 30 : 18;
  for (let i = 0; i < n; i++) {
    const a = hash(i * 7.3) * Math.PI * 2;
    const d = (18 + hash(i * 3.1) * 95) * Math.min(1, age * 2.2);
    const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d * 0.8;
    ctx.fillStyle = i % 3 ? 'rgba(255,213,79,0.95)' : 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(px, py, 2.6 - age * 1.1, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = `rgba(255,213,79,${0.7 * (1 - age / 1.5)})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 26 + age * 90, 0, 7); ctx.stroke();
}

// ---------- aircraft (rear chase view, ~15° camera elevation) ----------
// Longitudinal axis foreshortened: nose small and far (top), tailplane and
// fin near the camera (bottom). Local units: nose tip (0,-54), tailplane
// trailing corners (±100, 48), wingtips x=±352. Anchor math in drawScene
// relies on those extents — keep them in sync.
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}
function drawPlane(ctx, x, y, wing, body, accent, bank, animT, opts = {}) {
  const u = wing / 700;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(bank); ctx.scale(u, u);
  // contrails streaming back toward the camera corners
  if (opts.contrails) {
    for (const side of [-1, 1]) {
      const g = ctx.createLinearGradient(side * 328, -20, side * 406, 50);
      g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(side * 330, -22);
      ctx.quadraticCurveTo(side * 376, 8 + Math.sin(animT * 2 + side) * 3, side * 406, 50);
      ctx.stroke();
    }
  }
  // prop disc at the far nose: small ellipse, the disc seen at an angle
  ctx.fillStyle = 'rgba(240,248,255,0.20)';
  ctx.beginPath(); ctx.ellipse(0, -42, 27, 16.5, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,90,0.55)'; ctx.lineWidth = 4;
  for (let b = 0; b < 2; b++) {
    const a = animT * 38 + b * Math.PI;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * -25, -42 + Math.sin(a) * -15); ctx.lineTo(Math.cos(a) * 25, -42 + Math.sin(a) * 15); ctx.stroke();
  }
  // tailplane nearest the camera: wide, shallow chord
  ctx.fillStyle = shade(accent, 0.85);
  ctx.beginPath();
  ctx.moveTo(-150, 40); ctx.lineTo(-34, 34); ctx.lineTo(34, 34); ctx.lineTo(150, 40); ctx.lineTo(100, 48); ctx.lineTo(-100, 48);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.moveTo(-150, 40); ctx.lineTo(-126, 38); ctx.lineTo(-108, 47.5); ctx.lineTo(-100, 48); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(150, 40); ctx.lineTo(126, 38); ctx.lineTo(108, 47.5); ctx.lineTo(100, 48); ctx.closePath(); ctx.fill();
  // main wing: swept, slight dihedral, red tips, aileron lines
  for (const side of [-1, 1]) {
    const wg = ctx.createLinearGradient(0, -24, 0, 12);
    wg.addColorStop(0, shade(body, 1.12)); wg.addColorStop(1, shade(body, 0.78));
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(side * 24, -12); ctx.lineTo(side * 352, -24); ctx.lineTo(side * 344, -4); ctx.lineTo(side * 24, 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(side * 352, -24); ctx.lineTo(side * 298, -21); ctx.lineTo(side * 294, -6); ctx.lineTo(side * 344, -4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(30,40,60,0.4)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(side * 120, -17); ctx.lineTo(side * 117, 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 210, -20); ctx.lineTo(side * 207, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 58, 3); ctx.lineTo(side * 290, -7); ctx.stroke();
    // roundel
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(side * 248, -13, 11, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(side * 248, -13, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.arc(side * 248, -13, 3.2, 0, 7); ctx.fill();
    // landing gear hanging below the wing
    ctx.strokeStyle = '#37474f'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(side * 58, 8); ctx.lineTo(side * 72, 30); ctx.stroke();
    ctx.fillStyle = '#212121'; rr(ctx, side * 72 - 8, 27, 16, 20, 6); ctx.fill();
    ctx.fillStyle = '#90a4ae'; ctx.beginPath(); ctx.arc(side * 72, 37, 4, 0, 7); ctx.fill();
  }
  // fuselage: narrow at the far nose, widest amidships, tapering to the tail
  const fg = ctx.createLinearGradient(-26, 0, 26, 0);
  fg.addColorStop(0, shade(body, 0.62)); fg.addColorStop(0.38, shade(body, 1.15)); fg.addColorStop(0.62, shade(body, 1.02)); fg.addColorStop(1, shade(body, 0.6));
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.bezierCurveTo(11, -46, 20, -28, 23, -8);
  ctx.bezierCurveTo(26, 10, 22, 32, 10, 48);
  ctx.lineTo(-10, 48);
  ctx.bezierCurveTo(-22, 32, -26, 10, -23, -8);
  ctx.bezierCurveTo(-20, -28, -11, -46, 0, -54);
  ctx.closePath(); ctx.fill();
  // accent cheatline
  ctx.strokeStyle = accent; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-23, 10); ctx.quadraticCurveTo(0, 19, 23, 10); ctx.stroke();
  // spinner
  ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.ellipse(0, -45, 6, 8.5, 0, 0, 7); ctx.fill();
  // glass canopy + pilot, small and far
  const cg = ctx.createLinearGradient(0, -34, 0, 0);
  cg.addColorStop(0, '#d9f2ff'); cg.addColorStop(0.5, '#6db9e8'); cg.addColorStop(1, '#2b6cb0');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.ellipse(0, -17, 12, 16.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(20,35,60,0.85)'; ctx.beginPath(); ctx.arc(0, -10, 5, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-5, -24, 3.5, 9, 0.25, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,70,0.5)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-12, -17); ctx.lineTo(12, -17); ctx.stroke();
  // vertical fin: a blade standing over the rear fuselage, two-tone faces
  // (drawn before the pod so the pod lettering stays readable)
  ctx.fillStyle = shade(accent, 0.85);
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 46); ctx.lineTo(-13, 42); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(accent, 1.2);
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 46); ctx.lineTo(13, 42); ctx.closePath(); ctx.fill();
  // cargo pod under the belly, near the camera
  ctx.fillStyle = shade(accent, 0.9);
  ctx.beginPath(); ctx.ellipse(0, 24, 19, 20, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-11, 9, 22, 3.5);
  if (wing > 240) txt(ctx, 'POST', 0, 20, 13, '#ffffff', 'center', 800);
  if (wing > 240) txt(ctx, opts.reg || 'M3', 0, 36, 10.5, '#ffffff', 'center', 800);
  ctx.restore();
}
function drawRivals(ctx, st, cam, animT) {
  for (let i = 0; i < RIVALS.length; i++) {
    const r = RIVALS[i];
    const rs = rivalS(r, st.t);
    const pos = rivalLanePos(r, i, rs);
    let dz = rs - st.s;
    const trueDelta = rivalDelta(st, i);
    // formation staging: three readable slots (left-high, left-low, right-high),
    // spread clear of the ring; the tag carries the true engine delta
    const dispDz = clamp(dz, 70, 620);
    const p = proj(cam, st.s + dispDz, pos.du, pos.v);
    const wing = clamp(30000 / (dispDz + 170), 96, 185);
    const slots = [{ x: 268, y: 168 }, { x: 322, y: 218 }, { x: 978, y: 162 }];
    const slot = slots[i];
    const x = clamp(slot.x + (pos.du - r.lane) * 1.2, 110, W - 110);
    const y = clamp(slot.y + (p.y - 220) * 0.18, 130, 320);
    ctx.fillStyle = 'rgba(20,40,30,0.25)';
    ctx.beginPath(); ctx.ellipse(x, groundScreenY(cam, dispDz) - 2, wing * 0.3, wing * 0.05, 0, 0, 7); ctx.fill();
    drawPlane(ctx, x, y, wing, r.color, '#ffffff', clamp(st.roll * 0.3, -0.12, 0.12), animT + i, {});
    // name + delta tag (plane top edge sits at y - 58.5 * wing/700)
    const label = `${r.name} ${trueDelta >= 0 ? '+' : ''}${trueDelta.toFixed(1)}s`;
    ctx.font = '700 12px system-ui, Arial, sans-serif';
    const tw = ctx.measureText(label).width + 14;
    const tagTop = y - wing * 0.084 - 26;
    ctx.fillStyle = 'rgba(10,25,45,0.78)'; rr(ctx, x - tw / 2, tagTop, tw, 18, 9); ctx.fill();
    txt(ctx, label, x, tagTop + 9, 12, '#ffffff', 'center', 700);
  }
}

// ---------- scene ----------
function drawScene(ctx, view, opts = {}) {
  const st = view.st;
  const cam = makeCam(st);
  const animT = view.animT;
  drawSky(ctx, st, cam, animT);
  drawGround(ctx, st, cam);
  drawAirfields(ctx, st, cam);
  drawTowns(ctx, st, cam);
  drawTrees(ctx, st, cam);
  drawLandmarks(ctx, st, cam, animT);
  drawPods(ctx, st, cam, animT);
  // rings: the next hoop big on the nose line, one smaller hoop beyond it
  for (let i = Math.min(RINGS.length - 1, st.nextRing + 1); i >= st.nextRing; i--) {
    if (st.ringState[i] === 0) drawRing(ctx, cam, RINGS[i], i === st.nextRing, animT);
  }
  if (!st.finished) drawRivals(ctx, st, cam, animT);
  // Plane rig: span 620 units (u=0.886 -> ~624px), anchor placed so the
  // nose tip sits ~58px below the next ring's centre while the banked
  // tailplane corner stays >=17px clear of the progress track (top y=378).
  const WING = 620, PU = WING / 700;
  const bank = clamp(st.roll * 0.20, -0.16, 0.16); // <= 9.2 degrees in frame
  const bob = Math.sin(animT * 2.2) * 2;
  const tailDrop = (100 * Math.abs(Math.sin(bank)) + 48 * Math.cos(bank)) * PU;
  const maxPlaneY = 361 - tailDrop;
  const rsNext = st.nextRing < RINGS.length ? ringScreen(cam, RINGS[st.nextRing]) : null;
  let planeY = 296 + bob;
  if (rsNext && rsNext.dz > -40) planeY = clamp(rsNext.y + 106 + bob, 232, maxPlaneY);
  else planeY = Math.min(planeY, maxPlaneY);
  // dotted guide from nose tip to next ring centre
  if (rsNext && !opts.hidePlane) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([2, 7]);
    ctx.beginPath(); ctx.moveTo(640, planeY - 54 * PU); ctx.lineTo(rsNext.x, rsNext.y); ctx.stroke(); ctx.setLineDash([]);
  }
  drawSparkBurst(ctx, st, cam);
  if (!opts.hidePlane) {
    // terrain shadow under the player
    const shY = groundScreenY(cam, 55) + 26;
    ctx.fillStyle = 'rgba(15,45,25,0.32)';
    ctx.beginPath(); ctx.ellipse(640, shY, 205, 17, 0, 0, 7); ctx.fill();
    const ac = AIRCRAFT[view.aircraftIdx];
    drawPlane(ctx, 640, planeY, WING, ac.color, ac.accent, bank, animT, { contrails: st.speed > 20, reg: 'M3' });
  }
  // speed streaks at the frame edges
  if (st.speed > 55 && view.screen === 'flight') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const yy = 90 + hash(i * 31 + Math.floor(animT * 9)) * 250;
      const xx = side < 0 ? 12 + hash(i * 7 + Math.floor(animT * 9)) * 40 : W - 12 - hash(i * 7 + Math.floor(animT * 9)) * 40;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + side * -26, yy + 4); ctx.stroke();
    }
  }
  return cam;
}

// ---------- HUD (edges only; scene centre stays clear) ----------
function gauge(ctx, x, y, r, label, value01, bigText, color) {
  ctx.fillStyle = '#10233c'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3d5a80'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * 0.75 + i * Math.PI * 1.5 / 8;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6));
    ctx.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(value01, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(na) * (r - 9), y + Math.sin(na) * (r - 9)); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
  txt(ctx, bigText, x, y + r * 0.52, 15, '#ffffff', 'center', 800);
  txt(ctx, label, x, y - r - 9, 9, '#9fc3e8', 'center', 700);
}
function attitudeBall(ctx, x, y, r, st) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(clamp(st.roll * 0.24, -0.21, 0.21));
  const py = clamp(st.pitch * 16, -14, 14);
  ctx.fillStyle = '#5db2ec'; ctx.fillRect(-r, -r + py, r * 2, r);
  ctx.fillStyle = '#8a6a45'; ctx.fillRect(-r, py, r * 2, r);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, py); ctx.lineTo(r, py); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#3d5a80'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x - 5, y); ctx.lineTo(x, y + 4); ctx.lineTo(x + 5, y); ctx.lineTo(x + 16, y); ctx.stroke();
  txt(ctx, 'ATTITUDE', x, y - r - 9, 9, '#9fc3e8', 'center', 700);
}
function tape(ctx, x, y, w, h, label, value, min, max, unit, side) {
  ctx.fillStyle = 'rgba(10,25,45,0.66)'; rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(120,170,220,0.38)'; ctx.lineWidth = 1; rr(ctx, x, y, w, h, 8); ctx.stroke();
  txt(ctx, label, x + w / 2, y + 12, 9, '#9fc3e8', 'center', 700);
  const midY = y + h / 2;
  ctx.font = '600 10px system-ui, Arial, sans-serif'; ctx.textAlign = side < 0 ? 'left' : 'right';
  for (let v = min; v <= max; v += (max - min) / 4) {
    const yy = midY + (value - v) / (max - min) * h * 0.9;
    if (yy < y + 24 || yy > y + h - 18 || Math.abs(yy - midY) < 17) continue;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(side < 0 ? x + 4 : x + w - 4, yy); ctx.lineTo(side < 0 ? x + 12 : x + w - 12, yy); ctx.stroke();
    ctx.fillStyle = '#cfe6ff'; ctx.fillText(String(Math.round(v)), side < 0 ? x + 14 : x + w - 14, yy + 3);
  }
  ctx.fillStyle = '#ffd54f'; rr(ctx, x + 3, midY - 11, w - 6, 22, 5); ctx.fill();
  txt(ctx, String(Math.round(value)), x + w / 2, midY + 1, 15, '#10233c', 'center', 800);
  txt(ctx, unit, x + w / 2, y + h - 9, 8, '#9fc3e8', 'center', 700);
}
function compassTape(ctx, st) {
  const hdg = heading(st);
  const x = 450, y = 8, w = 380, h = 30;
  ctx.fillStyle = 'rgba(10,25,45,0.82)'; rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(120,170,220,0.5)'; rr(ctx, x, y, w, h, 8); ctx.stroke();
  const dirs = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save(); rr(ctx, x, y, w, h, 8); ctx.clip();
  // integer headings on a 15° grid, ticks every 5°; labels keep 30px clear
  // of the tape ends and 27px clear of the centre marker
  const cx = x + w / 2, pxPerDeg = 3.1;
  const start = Math.floor((hdg - 62) / 5) * 5;
  for (let a = start; a <= hdg + 62; a += 5) {
    const hd = ((a % 360) + 360) % 360;
    const xx = cx + (a - hdg) * pxPerDeg;
    if (xx < x + 6 || xx > x + w - 6) continue;
    const isCard = hd % 45 === 0, isGrid = hd % 15 === 0;
    ctx.strokeStyle = isGrid ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = isGrid ? 1.6 : 1;
    ctx.beginPath(); ctx.moveTo(xx, y + (isGrid ? 21 : 23)); ctx.lineTo(xx, y + 27); ctx.stroke();
    const labelOk = xx >= x + 30 && xx <= x + w - 30 && Math.abs(xx - cx) >= 27;
    if (isCard && labelOk) txt(ctx, dirs[hd], xx, y + 12, 13, '#ffffff', 'center', 800);
    else if (isGrid && labelOk) txt(ctx, String(hd), xx, y + 12, 11, '#9fc3e8', 'center', 700);
  }
  ctx.restore();
  ctx.fillStyle = '#ffd54f';
  ctx.beginPath(); ctx.moveTo(x + w / 2 - 6, y); ctx.lineTo(x + w / 2 + 6, y); ctx.lineTo(x + w / 2, y + 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(10,25,45,0.85)'; rr(ctx, x + w / 2 - 26, y + h + 3, 52, 18, 9); ctx.fill();
  txt(ctx, `${String(hdg).padStart(3, '0')}°`, x + w / 2, y + h + 12, 13, '#ffd54f', 'center', 800);
}
function minimap(ctx, st, animT) {
  const x = 1108, y = 46, w = 162, h = 118;
  ctx.fillStyle = 'rgba(10,25,45,0.85)'; rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(120,170,220,0.55)'; rr(ctx, x, y, w, h, 10); ctx.stroke();
  txt(ctx, 'ROUTE', x + 10, y + 11, 9, '#9fc3e8', 'left', 700);
  txt(ctx, 'N↑', x + w - 8, y + 11, 9, '#9fc3e8', 'right', 700);
  const mx = s => x + 14 + (routeX(s) + 230) / 460 * (w - 28);
  const my = s => y + h - 12 - s / ROUTE_LENGTH * (h - 34);
  ctx.strokeStyle = '#7cc4e8'; ctx.lineWidth = 2; ctx.beginPath();
  for (let s = 0; s <= ROUTE_LENGTH; s += 200) { if (s === 0) ctx.moveTo(mx(s), my(s)); else ctx.lineTo(mx(s), my(s)); }
  ctx.stroke();
  for (let i = 0; i < RINGS.length; i++) {
    ctx.fillStyle = st.ringState[i] > 0 ? '#69f0ae' : st.ringState[i] < 0 ? '#ef5350' : i === st.nextRing ? '#ffd54f' : '#90a4ae';
    ctx.beginPath(); ctx.arc(mx(RINGS[i].s), my(RINGS[i].s), i === st.nextRing ? 3.4 + Math.sin(animT * 5) * 0.8 : 2.2, 0, 7); ctx.fill();
  }
  for (let i = 0; i < RIVALS.length; i++) {
    const rs = rivalS(RIVALS[i], st.t);
    ctx.fillStyle = RIVALS[i].color; ctx.beginPath(); ctx.arc(mx(rs) + (i - 1) * 4, my(rs), 2.6, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx(st.s), my(st.s), 4, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(mx(st.s), my(st.s), 6.5, 0, 7); ctx.stroke();
  txt(ctx, segmentAt(st.s).name, x + w / 2, y + h - 9, 8.5, '#cfe6ff', 'center', 700);
}
function objectiveText(st) {
  if (st.finished) return 'Delivery complete — summit platform';
  if (st.nextRing < RINGS.length) {
    const r = RINGS[st.nextRing];
    return `Thread Ring ${r.n} of ${RINGS.length} · ${Math.max(0, Math.round(r.s - st.s))} m ahead`;
  }
  return `Final approach · ${Math.max(0, Math.round(ROUTE_LENGTH - st.s))} m to the platform`;
}
function bannerText(st) {
  const ev = st.events[st.events.length - 1];
  if (ev && st.t - ev.at < 3.6 && ev.kind !== 'DONE') {
    return st.nextRing < RINGS.length ? `${ev.text} — NEXT RING ${RINGS[st.nextRing].n} AHEAD` : ev.text;
  }
  if (st.finished) return 'DELIVERY COMPLETE';
  if (st.nextRing < RINGS.length) return `THREAD RING ${RINGS[st.nextRing].n} — LINE UP ON THE GLOWING HOOP`;
  return 'FINAL APPROACH — LAND ON THE SUMMIT PLATFORM';
}
function drawHUD(ctx, view, opts = {}) {
  const st = view.st;
  if (!opts.bottomOnly) {
    // top-left mission card
    ctx.fillStyle = 'rgba(10,25,45,0.85)'; rr(ctx, 10, 8, 252, 56, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(120,170,220,0.55)'; rr(ctx, 10, 8, 252, 56, 10); ctx.stroke();
    txt(ctx, SHIFTS[view.shiftIdx].name, 20, 24, 14, '#ffffff', 'left', 800);
    txt(ctx, objectiveText(st), 20, 44, 12.5, '#ffd54f', 'left', 700);
    ctx.letterSpacing = '2px';
    txt(ctx, 'SKYLINE EXPRESS', 20, 58, 11.5, '#ffd54f', 'left', 800);
    ctx.letterSpacing = '0px';
    compassTape(ctx, st);
  }
  if (!opts.noMinimap && !opts.bottomOnly) minimap(ctx, st, view.animT);
  // mission banner, mid-upper, clear of the ring
  if (!opts.noBanner) {
    const bt = bannerText(st);
    ctx.font = '800 17px system-ui, Arial, sans-serif';
    const bw = ctx.measureText(bt).width + 34;
    ctx.fillStyle = 'rgba(10,25,45,0.85)'; rr(ctx, 640 - bw / 2, 62, bw, 30, 15); ctx.fill();
    ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 1.6; rr(ctx, 640 - bw / 2, 62, bw, 30, 15); ctx.stroke();
    txt(ctx, bt, 640, 78, 17, '#ffffff', 'center', 800);
  }
  // side tapes (slim, slightly translucent)
  if (!opts.bottomOnly) {
    tape(ctx, 10, 150, 48, 180, 'SPEED', st.speed * 3.6, 0, 400, 'KM/H', -1);
    if (!opts.noAltTape) tape(ctx, W - 58, 196, 48, 180, 'ALT', altitude(st), 0, 1200, 'M', 1);
  }
  // route progress bar with segment ticks + ring dots (slim track, top y=378)
  const px0 = 80, px1 = 1200, py = 390;
  ctx.fillStyle = 'rgba(10,25,45,0.85)'; rr(ctx, px0 - 8, 378, px1 - px0 + 16, 18, 7); ctx.fill();
  ctx.fillStyle = '#23405f'; rr(ctx, px0, py, px1 - px0, 5, 2.5); ctx.fill();
  ctx.fillStyle = '#ffd54f'; rr(ctx, px0, py, (px1 - px0) * clamp(st.s / ROUTE_LENGTH, 0, 1), 5, 2.5); ctx.fill();
  for (const seg of SEGMENTS) {
    const sx = px0 + (px1 - px0) * seg.from / ROUTE_LENGTH;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(sx, py - 1, 2, 7);
    txt(ctx, seg.name.split(' ')[0], sx + 6, 384.5, 8.5, '#9fc3e8', 'left', 700);
  }
  for (let i = 0; i < RINGS.length; i++) {
    const rx = px0 + (px1 - px0) * RINGS[i].s / ROUTE_LENGTH;
    ctx.fillStyle = st.ringState[i] > 0 ? '#69f0ae' : st.ringState[i] < 0 ? '#ef5350' : '#cfd8dc';
    ctx.beginPath(); ctx.arc(rx, py + 2.5, 2.2, 0, 7); ctx.fill();
  }
  const mxp = px0 + (px1 - px0) * clamp(st.s / ROUTE_LENGTH, 0, 1);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(mxp - 4.5, py - 3); ctx.lineTo(mxp + 4.5, py - 3); ctx.lineTo(mxp, py + 1); ctx.closePath(); ctx.fill();
  // bottom instrument strip
  ctx.fillStyle = 'rgba(9,22,40,0.97)'; ctx.fillRect(0, 400, W, 80);
  ctx.strokeStyle = '#3d5a80'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 400); ctx.lineTo(W, 400); ctx.stroke();
  gauge(ctx, 66, 451, 27, 'AIRSPEED', st.speed * 3.6 / 400, String(Math.round(st.speed * 3.6)), '#69f0ae');
  gauge(ctx, 150, 451, 27, 'ALTITUDE', altitude(st) / 1200, String(Math.round(altitude(st))), '#7cc4e8');
  attitudeBall(ctx, 234, 451, 27, st);
  gauge(ctx, 318, 451, 27, 'FUEL', st.fuel / AIRCRAFT[view.aircraftIdx].tank, st.fuel.toFixed(0), st.fuel < 20 ? '#ef5350' : '#ffb74d');
  // big digits (sized to survive 256px-wide thumbnails)
  if (opts.noScore) {
    txt(ctx, 'RESULT', 392, 418, 12, '#9fc3e8', 'left', 700);
    txt(ctx, 'SEE DEBRIEF →', 392, 449, 20, '#ffd54f', 'left', 800);
  } else {
    txt(ctx, 'SCORE', 392, 418, 12, '#9fc3e8', 'left', 700);
    txt(ctx, String(st.score).padStart(6, '0'), 392, 449, 40, '#ffffff', 'left', 800);
  }
  txt(ctx, 'RINGS', 566, 418, 12, '#9fc3e8', 'left', 700);
  txt(ctx, `${st.ringsHit}/${RINGS.length}`, 566, 449, 33, '#69f0ae', 'left', 800);
  txt(ctx, 'TIME', 668, 418, 12, '#9fc3e8', 'left', 700);
  txt(ctx, fmtTime(st.t), 668, 449, 36, '#ffffff', 'left', 800);
  txt(ctx, 'MULT', 766, 418, 12, '#9fc3e8', 'left', 700);
  txt(ctx, `×${st.mult.toFixed(2).replace(/0$/, '')}`, 766, 449, 33, '#ffd54f', 'left', 800);
  txt(ctx, 'CARGO', 876, 418, 12, '#9fc3e8', 'left', 700);
  txt(ctx, `${st.cargo} 📦`.replace(' 📦', ''), 876, 449, 33, '#ffffff', 'left', 800);
  txt(ctx, 'PARCELS', 876, 471, 9.5, '#9fc3e8', 'left', 600);
  // throttle + view controls on the right of the strip (rival deltas live
  // on the world tags and the route map, not duplicated here)
  txt(ctx, 'THROTTLE', 940, 418, 10, '#9fc3e8', 'left', 700);
  ctx.fillStyle = '#23405f'; rr(ctx, 940, 426, 220, 10, 5); ctx.fill();
  ctx.fillStyle = '#69f0ae'; rr(ctx, 940, 426, 220 * st.throttle, 10, 5); ctx.fill();
  txt(ctx, view.cockpit ? 'COCKPIT VIEW · C TO EXIT' : view.autopilot ? 'AUTOPILOT ON · H TO TAKE OVER' : 'C COCKPIT · H AUTOPILOT', 940, 452, 13, '#cfe6ff', 'left', 700);
  txt(ctx, 'RIVALS ON ROUTE · SEE TAGS', 940, 470, 10.5, '#9fc3e8', 'left', 600);
}

// ---------- cockpit view ----------
function drawCockpit(ctx, view) {
  const st = view.st;
  // window pillars + roof
  ctx.fillStyle = '#16283f';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(150, 0); ctx.lineTo(70, 300); ctx.lineTo(0, 380); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 150, 0); ctx.lineTo(W - 70, 300); ctx.lineTo(W, 380); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, 26);
  // nose wedge
  ctx.fillStyle = shade(AIRCRAFT[view.aircraftIdx].color, 0.9);
  ctx.beginPath(); ctx.moveTo(560, 400); ctx.lineTo(640, 318); ctx.lineTo(720, 400); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.ellipse(640, 322, 10, 14, 0, 0, 7); ctx.fill();
  // dashboard
  ctx.fillStyle = '#0d1d33';
  ctx.beginPath(); ctx.moveTo(0, 480); ctx.lineTo(0, 392); ctx.quadraticCurveTo(640, 356, W, 392); ctx.lineTo(W, 480); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3d5a80'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 392); ctx.quadraticCurveTo(640, 356, W, 392); ctx.stroke();
  gauge(ctx, 300, 428, 34, 'AIRSPEED', st.speed * 3.6 / 400, String(Math.round(st.speed * 3.6)), '#69f0ae');
  attitudeBall(ctx, 410, 428, 34, st);
  gauge(ctx, 520, 428, 34, 'ALTITUDE', altitude(st) / 1200, String(Math.round(altitude(st))), '#7cc4e8');
  gauge(ctx, 630, 428, 34, 'FUEL', st.fuel / AIRCRAFT[view.aircraftIdx].tank, st.fuel.toFixed(0), '#ffb74d');
  txt(ctx, 'SCORE', 740, 404, 11, '#9fc3e8', 'left', 700);
  txt(ctx, String(st.score).padStart(6, '0'), 740, 432, 34, '#ffffff', 'left', 800);
  txt(ctx, `RINGS ${st.ringsHit}/${RINGS.length} · ${fmtTime(st.t)}`, 740, 458, 15, '#69f0ae', 'left', 800);
  compassTape(ctx, st);
  const bt = bannerText(st);
  ctx.font = '800 16px system-ui, Arial, sans-serif';
  const bw = ctx.measureText(bt).width + 32;
  ctx.fillStyle = 'rgba(10,25,45,0.85)'; rr(ctx, 640 - bw / 2, 68, bw, 28, 14); ctx.fill();
  txt(ctx, bt, 640, 83, 16, '#ffffff', 'center', 800);
}

// ---------- title / pause / settle ----------
function countsStrip() {
  return `${SHIFTS.length} SHIFTS · ${RINGS.length} RINGS · ${RIVALS.length} RIVALS · ${LANDMARKS.length} LANDMARKS · ${PODS.length} FUEL PODS`;
}
function drawLadder(ctx, view, x, y, w, rowH, title) {
  txt(ctx, title, x, y, 12, '#ffd54f', 'left', 800);
  for (let i = 0; i < SHIFTS.length; i++) {
    const yy = y + 16 + i * rowH;
    const sel = i === view.shiftIdx;
    ctx.fillStyle = sel ? 'rgba(255,213,79,0.22)' : 'rgba(255,255,255,0.05)';
    rr(ctx, x - 4, yy - rowH / 2 + 2, w, rowH - 3, 5); ctx.fill();
    txt(ctx, SHIFTS[i].name, x + 4, yy + 2, 10.5, sel ? '#ffffff' : '#cfe6ff', 'left', sel ? 800 : 600);
    const g = view.grades[i];
    if (g) txt(ctx, g, x + w - 16, yy + 2, 13, g === 'S' ? '#ffd54f' : '#69f0ae', 'center', 800);
  }
}
function drawTitle(ctx, view) {
  drawScene(ctx, view, {});
  ctx.fillStyle = 'rgba(8,20,38,0.45)'; ctx.fillRect(0, 0, W, H);
  // centre title block
  ctx.fillStyle = 'rgba(10,25,45,0.92)'; rr(ctx, 340, 26, 600, 150, 16); ctx.fill();
  ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; rr(ctx, 340, 26, 600, 150, 16); ctx.stroke();
  txt(ctx, 'SKYLINE EXPRESS', 640, 66, 44, '#ffffff', 'center', 800);
  txt(ctx, '— COURIER FLIGHT —', 640, 98, 16, '#ffd54f', 'center', 800);
  txt(ctx, 'Thread 24 glowing rings over valley, ridge, canyon and summit.', 640, 122, 13.5, '#cfe6ff', 'center', 600);
  txt(ctx, countsStrip(), 640, 144, 12.5, '#69f0ae', 'center', 800);
  txt(ctx, 'Beat Mira, Jun and Petra to the summit platform.', 640, 164, 12.5, '#cfe6ff', 'center', 600);
  // left: campaign ladder
  ctx.fillStyle = 'rgba(10,25,45,0.9)'; rr(ctx, 18, 26, 296, 300, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(120,170,220,0.5)'; rr(ctx, 18, 26, 296, 300, 14); ctx.stroke();
  drawLadder(ctx, view, 34, 46, 264, 21.5, 'CAMPAIGN LADDER');
  // right: aircraft + controls
  ctx.fillStyle = 'rgba(10,25,45,0.9)'; rr(ctx, 966, 26, 296, 300, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(120,170,220,0.5)'; rr(ctx, 966, 26, 296, 300, 14); ctx.stroke();
  txt(ctx, 'AIRCRAFT', 982, 46, 12, '#ffd54f', 'left', 800);
  for (let i = 0; i < AIRCRAFT.length; i++) {
    const yy = 70 + i * 24, sel = i === view.aircraftIdx;
    ctx.fillStyle = sel ? 'rgba(255,213,79,0.22)' : 'rgba(255,255,255,0.05)';
    rr(ctx, 978, yy - 10, 272, 21, 5); ctx.fill();
    ctx.fillStyle = AIRCRAFT[i].color; ctx.beginPath(); ctx.arc(992, yy, 6, 0, 7); ctx.fill();
    txt(ctx, AIRCRAFT[i].name, 1006, yy + 1, 11.5, sel ? '#ffffff' : '#cfe6ff', 'left', sel ? 800 : 600);
    txt(ctx, `${Math.round(AIRCRAFT[i].top * 3.6)} km/h`, 1242, yy + 1, 10.5, '#9fc3e8', 'right', 600);
  }
  txt(ctx, 'CONTROLS', 982, 224, 12, '#ffd54f', 'left', 800);
  const lines = ['W/S throttle · ←→ roll · ↑↓ pitch', 'Mouse steer · Space brake · Shift boost', 'H autopilot · C cockpit · P pause', '↑↓ shift · ←→ aircraft'];
  lines.forEach((l, i) => txt(ctx, l, 982, 246 + i * 19, 11.5, '#cfe6ff', 'left', 600));
  // take-off button + selected shift
  ctx.fillStyle = '#f4b63f'; rr(ctx, 490, 196, 300, 46, 12); ctx.fill();
  txt(ctx, '▶ TAKE OFF (Enter)', 640, 220, 20, '#10233c', 'center', 800);
  txt(ctx, `${SHIFTS[view.shiftIdx].name} · ${AIRCRAFT[view.aircraftIdx].name} · ${view.st.weather.name}`, 640, 262, 14, '#ffffff', 'center', 800);
  txt(ctx, 'Perfect ring centres build the multiplier. Scoop fuel pods. Land slow, low and centred.', 640, 284, 12, '#cfe6ff', 'center', 600);
  drawHUD(ctx, view, { bottomOnly: true, noBanner: true });
}
function drawPause(ctx, view) {
  drawScene(ctx, view, {});
  ctx.fillStyle = 'rgba(8,20,38,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(10,25,45,0.95)'; rr(ctx, 440, 150, 400, 180, 16); ctx.fill();
  ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; rr(ctx, 440, 150, 400, 180, 16); ctx.stroke();
  txt(ctx, 'PAUSED', 640, 192, 36, '#ffffff', 'center', 800);
  txt(ctx, `${SHIFTS[view.shiftIdx].name} · ${fmtTime(view.st.t)} · SCORE ${view.st.score}`, 640, 230, 14, '#cfe6ff', 'center', 700);
  txt(ctx, 'P / Esc resume · R restart', 640, 262, 14, '#ffd54f', 'center', 700);
  txt(ctx, 'W/S throttle · arrows steer · Space brake · Shift boost', 640, 292, 12, '#9fc3e8', 'center', 600);
  drawHUD(ctx, view);
}
function drawSettle(ctx, view) {
  const st = view.st;
  drawScene(ctx, view, { hidePlane: true });
  // summit runway in screen space: the plane has rolled to a stop on it
  ctx.fillStyle = '#4a5568';
  ctx.beginPath(); ctx.moveTo(120, 398); ctx.lineTo(640, 398); ctx.lineTo(478, 208); ctx.lineTo(332, 208); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffe98a'; ctx.lineWidth = 4; ctx.setLineDash([16, 14]);
  ctx.beginPath(); ctx.moveTo(380, 396); ctx.lineTo(405, 212); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 6; i++) {
    const t = i / 5, yy = lerp(392, 218, t);
    ctx.beginPath(); ctx.arc(lerp(140, 340, t), yy, 3.4 - t * 1.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(lerp(620, 470, t), yy, 3.4 - t * 1.6, 0, 7); ctx.fill();
  }
  txt(ctx, '09', 238, 362, 30, 'rgba(255,255,255,0.9)', 'center', 800);
  txt(ctx, 'SUMMIT', 560, 362, 16, 'rgba(255,255,255,0.85)', 'center', 800);
  // hangar + windsock on the apron
  ctx.fillStyle = '#8d6e63'; ctx.fillRect(616, 246, 66, 30);
  ctx.fillStyle = '#6d4c41'; ctx.beginPath(); ctx.moveTo(610, 246); ctx.lineTo(649, 228); ctx.lineTo(688, 246); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(638, 257, 22, 19);
  ctx.strokeStyle = '#eceff1'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(150, 300); ctx.lineTo(150, 262); ctx.stroke();
  ctx.fillStyle = '#ff7043'; ctx.beginPath(); ctx.moveTo(150, 262); ctx.lineTo(178, 268); ctx.lineTo(150, 274); ctx.closePath(); ctx.fill();
  // player plane stopped on the runway, rivals parked in a row on the apron
  ctx.fillStyle = 'rgba(15,45,25,0.3)';
  ctx.beginPath(); ctx.ellipse(392, 372, 165, 12, 0, 0, 7); ctx.fill();
  const ac = AIRCRAFT[view.aircraftIdx];
  drawPlane(ctx, 392, 288, 540, ac.color, ac.accent, 0, view.animT, { reg: 'M3' });
  const parked = [{ x: 118, y: 336 }, { x: 252, y: 352 }, { x: 612, y: 336 }];
  for (let i = 0; i < RIVALS.length; i++) {
    const { x: px, y: py } = parked[i];
    drawPlane(ctx, px, py, 122, RIVALS[i].color, '#ffffff', 0, view.animT + i, {});
    ctx.font = '800 11px system-ui, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(10,25,45,0.85)'; ctx.lineWidth = 3.5;
    ctx.strokeText(RIVALS[i].name, px, py - 32);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(RIVALS[i].name, px, py - 32);
  }
  drawHUD(ctx, view, { noBanner: true, noMinimap: true, noAltTape: true, noScore: true });
  // debrief card: 400px wide (31% of frame), right-aligned, bottom edge
  // 18px above the progress track; the strip score is suppressed so the
  // score appears once, here
  const b = st.breakdown || { ringScore: st.score, landing: 0, timeBonus: 0, fuelBonus: 0, cargoBonus: 0 };
  ctx.fillStyle = 'rgba(10,25,45,0.94)'; rr(ctx, 864, 30, 400, 330, 16); ctx.fill();
  ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2.5; rr(ctx, 864, 30, 400, 330, 16); ctx.stroke();
  txt(ctx, 'DELIVERY COMPLETE', 888, 56, 15, '#ffd54f', 'left', 800);
  txt(ctx, SHIFTS[view.shiftIdx].name, 888, 76, 12.5, '#9fc3e8', 'left', 700);
  txt(ctx, 'SCORE', 888, 100, 11, '#9fc3e8', 'left', 700);
  txt(ctx, st.score.toLocaleString('en-US'), 888, 128, 42, '#ffffff', 'left', 800);
  txt(ctx, st.grade || '—', 1176, 118, 60, '#ffd54f', 'center', 800);
  txt(ctx, 'GRADE', 1176, 154, 10.5, '#9fc3e8', 'center', 700);
  txt(ctx, `RANK #${st.rank || 1} OF ${RIVALS.length + 1}`, 1176, 174, 15, '#69f0ae', 'center', 800);
  const rows = [
    ['Time', fmtTime(st.t)], ['Rings', `${st.ringsHit}/${RINGS.length} (${st.perfect} perfect)`],
    ['Fuel left', st.fuel.toFixed(1)], ['Cargo', `${st.cargo} parcels`],
    ['Ring score', b.ringScore.toLocaleString('en-US')], ['Landing', `+${b.landing}`],
    ['Time bonus', `+${b.timeBonus}`], ['Fuel bonus', `+${b.fuelBonus}`], ['Cargo bonus', `+${b.cargoBonus}`],
  ];
  rows.forEach((r, i) => {
    const yy = 196 + i * 14.5;
    txt(ctx, r[0], 888, yy, 12, '#9fc3e8', 'left', 600);
    txt(ctx, r[1], 1240, yy, 13, '#ffffff', 'right', 800);
  });
  // campaign ladder row
  txt(ctx, 'CAMPAIGN', 888, 331, 10, '#ffd54f', 'left', 800);
  for (let i = 0; i < SHIFTS.length; i++) {
    const xx = 972 + i * 37;
    ctx.fillStyle = i === view.shiftIdx ? 'rgba(255,213,79,0.3)' : 'rgba(255,255,255,0.07)';
    rr(ctx, xx, 319, 32, 24, 6); ctx.fill();
    txt(ctx, view.grades[i] || '·', xx + 16, 332, 14, view.grades[i] === 'S' ? '#ffd54f' : '#69f0ae', 'center', 800);
  }
  txt(ctx, 'Enter next shift · R fly again · Esc title', 888, 352, 11, '#cfe6ff', 'left', 700);
}

// ---------- entry ----------
export function render(ctx, view) {
  ctx.clearRect(0, 0, W, H);
  if (view.screen === 'title') { drawTitle(ctx, view); return; }
  if (view.screen === 'pause') { drawPause(ctx, view); return; }
  if (view.screen === 'settle') { drawSettle(ctx, view); return; }
  if (view.cockpit) { drawScene(ctx, view, { hidePlane: true }); drawCockpit(ctx, view); return; }
  drawScene(ctx, view, {});
  drawHUD(ctx, view);
}
