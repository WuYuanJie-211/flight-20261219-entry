// SKYLINE EXPRESS — chase-camera renderer.
// A projected 3D scene (camera behind the plane, terrain strips, hoops,
// rivals and landmarks all placed by the same projection) so the game reads
// as flight over country, not a diagram. Every number drawn comes from the
// engine state; placement noise is a seeded hash, never Math.random, so a
// staged screenshot is byte-stable.

import { ROUTE_LENGTH, SEGMENTS, RINGS, PODS, LANDMARKS, AIRCRAFT, SHIFTS, RIVALS, segmentAt, terrainH, routeX, countsLine } from './data.js';
import { altitude, heading, rivalS, rivalLanePos, rivalDelta } from './engine.js';

const W = 1280, H = 480;
const SCENE_Y = 62, SCENE_H = 376; // scene viewport between HUD bars
const FOCAL = 540;

function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

// Lateral terrain profile: how the ground rises away from the racing line.
export function groundY(s, u) {
  const base = terrainH(s);
  const au = Math.abs(u);
  if (s < 2000) { // valley: river channel, coast to the left, low hills right
    const riverU = -150 + 46 * Math.sin(s * 0.0021);
    let y = base + Math.max(0, au - 300) * 0.16 + 6 * Math.sin(s * 0.01 + u * 0.02);
    y -= 9 * Math.exp(-((u - riverU) ** 2) / 900);
    const coastU = -370 + 55 * Math.sin(s * 0.0013);
    if (u < coastU) return base - 7; // sea level
    if (u < coastU + 26) return base - 3; // shore shelf
    return y;
  }
  if (s < 4500) { // ridge climb: mountains shoulder both sides, ridge line capped so sky spans the frame
    const m = Math.min(185, Math.pow(Math.max(0, au - 150), 1.12) * 0.42);
    return base + m + 26 * Math.sin(s * 0.004 + u * 0.008) * Math.min(1, au / 220);
  }
  if (s < 6500) { // canyon: flat floor, strata walls
    if (au <= 92) return base + 3 * Math.sin(s * 0.006 + u * 0.03);
    return base + Math.min(215, (au - 92) * 1.25) + 14 * Math.sin(s * 0.003 + au * 0.02);
  }
  // summit: snowy plateau, platform flat at the end
  let y = base + Math.max(0, au - 240) * 0.22 + 8 * Math.sin(s * 0.005 + u * 0.01);
  if (s > ROUTE_LENGTH - 420 && au < 130) y = terrainH(ROUTE_LENGTH);
  return y;
}

function groundColor(s, u, y) {
  const seg = segmentAt(s);
  const base = terrainH(s);
  if (s < 2000) {
    const coastU = -370 + 55 * Math.sin(s * 0.0013);
    if (u < coastU) return '#3f9be0';
    if (u < coastU + 26) return '#eed9a4';
    const riverU = -150 + 46 * Math.sin(s * 0.0021);
    if (Math.abs(u - riverU) < 17) return '#4aa8e8';
  }
  if (s >= 2000 && s < 4500 && y > base + 55) return '#f2f8ff'; // snow caps
  if (s >= 2000 && s < 4500 && y > base + 30) return '#93a883'; // rocky shoulder
  if (s >= 4500 && s < 6500) {
    const band = Math.floor((y - base) / 34) % 3;
    if (Math.abs(u) > 92) return ['#c98a4b', '#b97a3e', '#d99a5b'][band];
    const riverU = -40 + 30 * Math.sin(s * 0.0024);
    if (Math.abs(u - riverU) < 13) return '#57b6e8';
  }
  if (s >= 6500) return (Math.floor(s / 90) + Math.floor(u / 90)) % 2 ? '#eef4fa' : '#dde9f2';
  const cs = Math.floor(s / 120), cu = Math.floor(u / 120);
  const h = hash(cs * 7.3 + cu * 3.1);
  if (s < 2000 && h > 0.82) return '#a9c95e'; // ripe field
  if (s < 2000 && h < 0.14) return '#4f9440'; // dark pasture
  if (s >= 2000 && s < 4500 && h > 0.84) return '#c2b49a'; // scree patch
  if (s >= 2000 && s < 4500 && h < 0.16) return '#6f8f57'; // pine-dark slope
  return (cs + cu) % 2 ? seg.ground : seg.groundAlt;
}

// Camera + projection. World X = routeX(s) + u (route bends), Y up.
function makeCam(st, cockpit) {
  const camS = cockpit ? st.s + 2 : st.s - 30;
  const planeY = terrainH(st.s) + st.v;
  // Look slightly toward the next ring so the objective rides mid-frame.
  let look = 0;
  if (st.nextRing < RINGS.length) {
    const ring = RINGS[st.nextRing];
    const d = Math.max(40, ring.s - st.s);
    look = clamp(((terrainH(ring.s) + 55 + ring.dv) - planeY) / d, -0.3, 0.62) * 230;
  }
  return {
    s: camS,
    x: routeX(camS) + st.u * (cockpit ? 1 : 0.52),
    y: planeY + (cockpit ? 5 : 24),
    horizon: SCENE_Y + SCENE_H * 0.40 + st.pitch * 26 + look,
    cockpit,
  };
}
function proj(cam, s, u, y) {
  const dz = s - cam.s;
  if (dz < 3) return null;
  const wx = routeX(s) + u;
  return { x: W / 2 + (wx - cam.x) * FOCAL / dz, y: cam.horizon - (y - cam.y) * FOCAL / dz, dz, k: FOCAL / dz };
}

// ---------- scene ----------
function drawSky(ctx, st, cam) {
  const seg = segmentAt(st.s);
  const g = ctx.createLinearGradient(0, SCENE_Y, 0, cam.horizon + 60);
  g.addColorStop(0, '#2f8fe0'); g.addColorStop(0.5, '#57aef0'); g.addColorStop(1, '#bfe6ff');
  ctx.fillStyle = g; ctx.fillRect(0, SCENE_Y, W, SCENE_H);
  // sun with rays, upper right
  const sx = 1085, sy = SCENE_Y + 52;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(st.t * 0.02);
  ctx.fillStyle = 'rgba(255,214,64,0.35)';
  for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.fillRect(26, -3, 16, 6); }
  ctx.restore();
  ctx.fillStyle = '#ffd93b'; ctx.beginPath(); ctx.arc(sx, sy, 24, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(sx, sy, 17, 0, 7); ctx.fill();
  // clouds: projected billboards drifting with the route
  for (let i = 0; i < 34; i++) {
    const cs = cam.s + 120 + i * 150 + hash(i * 3.1) * 90;
    const cu = -520 + hash(i * 7.7) * 1040;
    const cy = terrainH(cs) + 190 + hash(i * 5.3) * 130;
    const p = proj(cam, cs, cu, cy);
    if (!p || p.x < -160 || p.x > W + 160) continue;
    const r = clamp(46 * p.k, 6, 90);
    ctx.fillStyle = 'rgba(148,180,214,0.55)'; // shaded cloud bellies for volume
    for (const [dx, dy, rr] of [[0, 0.3, 0.95], [-0.8, 0.4, 0.65], [0.85, 0.38, 0.7]]) {
      ctx.beginPath(); ctx.arc(p.x + dx * r, p.y + dy * r * 0.5, r * rr, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (const [dx, dy, rr] of [[0, 0, 1], [-0.8, 0.12, 0.7], [0.85, 0.1, 0.75], [0.2, -0.28, 0.6]]) {
      ctx.beginPath(); ctx.arc(p.x + dx * r, p.y + dy * r * 0.5, r * rr, 0, 7); ctx.fill();
    }
  }
  // distant peaks layer (ridge + summit), skyline silhouettes clipped at the horizon
  if (st.s > 1900) {
    for (let i = 0; i < 9; i++) {
      const ps = cam.s + 900 + i * 260;
      const side = i % 2 ? 1 : -1;
      const p = proj(cam, ps, side * (430 + hash(i * 9.1) * 260), terrainH(ps) + 175 + hash(i * 4.4) * 80);
      if (!p) continue;
      const wdt = 220 * p.k, hgt = Math.min(240 * p.k, cam.horizon + 30 - p.y);
      if (hgt < 12) continue;
      ctx.fillStyle = '#a8c8e8';
      ctx.beginPath(); ctx.moveTo(p.x - wdt, p.y + hgt); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + wdt, p.y + hgt); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(p.x - wdt * 0.24, p.y + hgt * 0.3); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + wdt * 0.24, p.y + hgt * 0.3);
      ctx.lineTo(p.x + wdt * 0.08, p.y + hgt * 0.2); ctx.lineTo(p.x - wdt * 0.05, p.y + hgt * 0.26); ctx.closePath(); ctx.fill();
    }
  }
  // distance haze so far terrain melts into the sky instead of ending in a hard edge
  const hz = ctx.createLinearGradient(0, cam.horizon - 46, 0, cam.horizon + 44);
  hz.addColorStop(0, 'rgba(190,224,248,0)'); hz.addColorStop(0.55, 'rgba(190,224,248,0.16)'); hz.addColorStop(1, 'rgba(190,224,248,0)');
  ctx.fillStyle = hz; ctx.fillRect(0, cam.horizon - 46, W, 90);
  // valley horizon: headland hills left and right so the skyline is never empty
  if (st.s < 2100) {
    ctx.fillStyle = '#9fc7a8';
    ctx.beginPath();
    ctx.moveTo(-40, cam.horizon + 34);
    ctx.quadraticCurveTo(150, cam.horizon - 52, 330, cam.horizon + 20);
    ctx.quadraticCurveTo(430, cam.horizon + 40, 520, cam.horizon + 34);
    ctx.lineTo(-40, cam.horizon + 34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5d4b8';
    ctx.beginPath();
    ctx.moveTo(W + 40, cam.horizon + 36);
    ctx.quadraticCurveTo(W - 190, cam.horizon - 40, W - 360, cam.horizon + 24);
    ctx.lineTo(W + 40, cam.horizon + 36);
    ctx.closePath(); ctx.fill();
    // lighthouse on the left point
    const lh = proj(cam, cam.s + 1350, -395, terrainH(cam.s + 1350) + 34);
    if (lh) {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(lh.x - 3, lh.y - 26, 6, 26);
      ctx.fillStyle = '#e63946'; ctx.fillRect(lh.x - 3, lh.y - 19, 6, 5); ctx.fillRect(lh.x - 3, lh.y - 9, 6, 5);
      ctx.fillStyle = '#ffd93b'; ctx.beginPath(); ctx.arc(lh.x, lh.y - 29, 3.6, 0, 7); ctx.fill();
    }
  }
  // bird flock
  ctx.strokeStyle = 'rgba(30,60,90,0.75)'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const bx = 240 + i * 26 + Math.sin(st.t * 0.4 + i) * 6, by = SCENE_Y + 66 + (i % 3) * 9;
    const flap = Math.sin(st.t * 6 + i * 1.3) * 3;
    ctx.beginPath(); ctx.moveTo(bx - 7, by + flap); ctx.quadraticCurveTo(bx, by - 3, bx + 7, by + flap); ctx.stroke();
  }
}

function drawGround(ctx, st, cam) {
  const rows = [];
  for (let dz = 2400; dz > 8; dz = dz > 1500 ? dz - 220 : dz > 500 ? dz - 90 : dz > 200 ? dz - 42 : dz - 16) rows.push(dz);
  const latN = 22, latMax = 760;
  for (let r = 0; r < rows.length - 1; r++) {
    const sFar = cam.s + rows[r], sNear = cam.s + rows[r + 1];
    for (let c = 0; c < latN; c++) {
      const u0 = -latMax + (2 * latMax * c) / latN, u1 = -latMax + (2 * latMax * (c + 1)) / latN;
      const y00 = groundY(sFar, u0), y01 = groundY(sFar, u1), y10 = groundY(sNear, u0), y11 = groundY(sNear, u1);
      const p00 = proj(cam, sFar, u0, y00), p01 = proj(cam, sFar, u1, y01);
      const p10 = proj(cam, sNear, u0, y10), p11 = proj(cam, sNear, u1, y11);
      if (!p00 || !p01 || !p10 || !p11) continue;
      if (p10.y < SCENE_Y - 40 && p11.y < SCENE_Y - 40) continue;
      const sm = (sFar + sNear) / 2, um = (u0 + u1) / 2, ym = Math.max(y00, y01, y10, y11);
      ctx.fillStyle = groundColor(sm, um, ym);
      ctx.beginPath();
      ctx.moveTo(p00.x, p00.y); ctx.lineTo(p01.x, p01.y); ctx.lineTo(p11.x, p11.y); ctx.lineTo(p10.x, p10.y);
      ctx.closePath(); ctx.fill();
      // slope shading: darker when the quad falls away to the right
      const shade = clamp((y01 - y00) * 0.012, -0.26, 0.26);
      if (Math.abs(shade) > 0.03) {
        // sunlit faces warm, shadow faces cool blue-grey — no flat white-out
        ctx.fillStyle = shade > 0 ? `rgba(255,244,214,${shade})` : `rgba(70,100,145,${-shade * 1.15})`;
        ctx.fill();
      }
    }
  }
  drawRunway(ctx, cam, -260, 430, '09');           // valley airstrip
  drawRunway(ctx, cam, ROUTE_LENGTH - 430, ROUTE_LENGTH + 60, '27'); // summit platform strip
}

function drawRunway(ctx, cam, s0, s1, num) {
  if (s1 < cam.s + 6 || s0 > cam.s + 1600) return;
  const half = 26;
  const quad = (a, b, ua, ub, col) => {
    const pa = proj(cam, a, ua, groundY(a, ua) + 0.4), pb = proj(cam, a, ub, groundY(a, ub) + 0.4);
    const pc = proj(cam, b, ub, groundY(b, ub) + 0.4), pd = proj(cam, b, ua, groundY(b, ua) + 0.4);
    if (!pa || !pb || !pc || !pd) return;
    ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.lineTo(pc.x, pc.y); ctx.lineTo(pd.x, pd.y); ctx.closePath(); ctx.fill();
  };
  const a0 = Math.max(s0, cam.s + 6);
  quad(a0, s1, -half, half, '#5b6770');
  quad(a0, s1, -half, -half + 2.4, '#f5f7fa');
  quad(a0, s1, half - 2.4, half, '#f5f7fa');
  // centreline dashes + threshold stripes
  for (let s = s0 + 26; s < s1 - 20; s += 42) quad(s, s + 20, -1.6, 1.6, '#ffd93b');
  for (let i = -3; i <= 3; i++) if (i !== 0) quad(s0 + 8, s0 + 34, i * 6.4 - 1.8, i * 6.4 + 1.8, '#ffffff');
  // runway number near threshold
  const pn = proj(cam, s0 + 70, 0, groundY(s0 + 70, 0) + 0.6);
  if (pn && pn.dz < 700) {
    ctx.fillStyle = '#ffffff'; ctx.font = `900 ${clamp(30 * pn.k, 8, 44)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText(num, pn.x, pn.y);
  }
  // edge lights
  for (let s = s0 + 10; s < s1; s += 55) {
    for (const u of [-half - 3, half + 3]) {
      const p = proj(cam, s, u, groundY(s, u) + 2.2);
      if (!p) continue;
      ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(p.x, p.y, clamp(2.4 * p.k, 1, 4.5), 0, 7); ctx.fill();
    }
  }
}

// ---------- objects ----------
function collectObjects(st, cam) {
  const objs = [];
  const sMin = cam.s + 8, sMax = cam.s + 1500;
  // trees: seeded scatter, denser in the valley
  for (let s = Math.floor(sMin / 40) * 40; s < sMax; s += 40) {
    for (let j = 0; j < 4; j++) {
      const u = -560 + hash(s * 0.37 + j * 13.7) * 1120;
      if (Math.abs(u) < 44) continue;
      if (s >= 4500 && s < 6500 && Math.abs(u) < 120) continue; // canyon floor stays clear
      if (s < 2000 && u < -330) continue; // not in the sea
      objs.push({ kind: 'tree', s: s + hash(s + j) * 30, u, h: 11 + hash(s * 1.3 + j) * 9 });
    }
  }
  // town clusters: valley town, ridge village, summit station
  const towns = [
    { s: 980, u: 210, n: 14 }, { s: 1250, u: -250, n: 10 },
    { s: 1920, u: 305, n: 13 }, { s: 1980, u: -255, n: 9 },
    { s: 3050, u: 230, n: 12 }, { s: 3900, u: -240, n: 9 },
    { s: 7350, u: 200, n: 10 }, { s: 7900, u: -190, n: 12 },
  ];
  // rocks on the ridge slopes and canyon walls
  for (let s = Math.floor(sMin / 70) * 70; s < sMax; s += 70) {
    if (s < 1900) continue;
    const u = (hash(s * 2.9) - 0.5) * 900;
    if (Math.abs(u) < 55) continue;
    objs.push({ kind: 'rock', s: s + hash(s) * 40, u, h: 6 + hash(s * 1.7) * 9 });
  }
  // sailboats on the valley sea
  for (let s = Math.floor(sMin / 320) * 320; s < Math.min(sMax, 2000); s += 320) {
    objs.push({ kind: 'boat', s: s + hash(s * 1.9) * 140, u: -470 - hash(s * 3.3) * 160, h: 13 });
  }
  for (const t of towns) {
    if (t.s < sMin - 200 || t.s > sMax + 200) continue;
    for (let i = 0; i < t.n; i++) {
      objs.push({
        kind: 'house', s: t.s + (hash(t.s + i * 3) - 0.5) * 260, u: t.u + (hash(t.s * 2 + i * 7) - 0.5) * 150,
        h: 10 + hash(i * 5.1 + t.s) * 14, tone: hash(i * 9.3 + t.s),
      });
    }
  }
  // airstrip buildings at both ends
  for (const [s, u, kind] of [[120, 70, 'hangar'], [210, 86, 'hangar'], [60, -78, 'tower'], [300, -70, 'windsock'],
    [ROUTE_LENGTH - 120, 80, 'hangar'], [ROUTE_LENGTH - 40, -84, 'tower'], [ROUTE_LENGTH - 200, -70, 'windsock']]) {
    objs.push({ kind, s, u, h: kind === 'tower' ? 30 : 16 });
  }
  // landmarks from data
  for (const lm of LANDMARKS) {
    if (lm.s < sMin || lm.s > sMax) continue;
    if (lm.kind === 'river') continue;
    objs.push({ kind: lm.kind, s: lm.s, u: lm.side * lm.dist, h: lm.h, name: lm.name });
  }
  // fuel pods
  for (let i = 0; i < PODS.length; i++) {
    const pod = PODS[i];
    if (st.podState[i] || pod.s < sMin || pod.s > sMax) continue;
    objs.push({ kind: 'pod', s: pod.s, u: pod.du, v: 55 + pod.dv, i });
  }
  objs.sort((a, b) => b.s - a.s);
  return objs;
}

function drawObjects(ctx, st, cam) {
  for (const o of collectObjects(st, cam)) {
    const gy = groundY(o.s, o.u);
    const p = proj(cam, o.s, o.u, gy);
    if (!p || p.x < -220 || p.x > W + 220) continue;
    if (p.dz < 260 && (p.x < 36 || p.x > W - 36)) continue; // near objects hugging the edge read as artifacts
    if ((o.kind === 'tree' || o.kind === 'house' || o.kind === 'rock') && p.dz > 850) continue; // far micro-objects are pixel noise
    if ((o.kind === 'tree' || o.kind === 'house') && p.dz > 480 && gy - terrainH(o.s) > 120) continue; // nothing floats on high far slopes
    if (o.kind === 'house' && Math.abs(groundY(o.s, o.u + 20) - groundY(o.s, o.u - 20)) > 24) continue; // no houses on steep slopes
    const k = p.k;
    const hPx = (o.h || 14) * k;
    // contact shadow so buildings sit on the ground instead of floating
    if (['house', 'tree', 'hangar', 'tower', 'barn', 'silo', 'watertower', 'containers', 'rock'].includes(o.kind)) {
      ctx.fillStyle = 'rgba(25,55,35,0.28)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, Math.max(3, hPx * 0.62), Math.max(1.4, hPx * 0.13), 0, 0, 7); ctx.fill();
    }
    ctx.save(); ctx.translate(p.x, p.y);
    switch (o.kind) {
      case 'tree': {
        ctx.fillStyle = '#7a5230'; ctx.fillRect(-1.2 * k, -hPx * 0.3, 2.4 * k, hPx * 0.3);
        ctx.fillStyle = '#2e7d46';
        ctx.beginPath(); ctx.moveTo(0, -hPx); ctx.lineTo(hPx * 0.34, -hPx * 0.22); ctx.lineTo(-hPx * 0.34, -hPx * 0.22); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#3f9e5f';
        ctx.beginPath(); ctx.moveTo(0, -hPx * 1.12); ctx.lineTo(hPx * 0.24, -hPx * 0.5); ctx.lineTo(-hPx * 0.24, -hPx * 0.5); ctx.closePath(); ctx.fill();
        break;
      }
      case 'house': {
        const wdt = 15 * k, hgt = o.h * k;
        ctx.fillStyle = ['#efe6d2', '#ead9c4', '#e2ebf2', '#eee0dc'][Math.floor(o.tone * 4)];
        ctx.fillRect(-wdt / 2, -hgt, wdt, hgt);
        ctx.fillStyle = ['#b06a4a', '#9c5f46', '#8c6a4c'][Math.floor(o.tone * 3)];
        ctx.beginPath(); ctx.moveTo(-wdt * 0.62, -hgt); ctx.lineTo(0, -hgt - wdt * 0.42); ctx.lineTo(wdt * 0.62, -hgt); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd93b';
        const cols = Math.max(1, Math.floor(wdt / 7)), rows = Math.max(1, Math.floor(hgt / 9));
        for (let cx = 0; cx < cols; cx++) for (let cy = 0; cy < rows; cy++) {
          if (hash(o.s + cx * 7 + cy * 13) > 0.45) ctx.fillRect(-wdt / 2 + 3 + cx * 7, -hgt + 4 + cy * 9, 3.4, 4.4);
        }
        break;
      }
      case 'hangar': {
        const wdt = 46 * k, hgt = 17 * k;
        ctx.fillStyle = '#9db8cc'; ctx.fillRect(-wdt / 2, -hgt * 0.55, wdt, hgt * 0.55);
        ctx.fillStyle = '#6f8fa8'; ctx.beginPath(); ctx.arc(0, -hgt * 0.55, wdt / 2, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#42586b'; ctx.fillRect(-wdt * 0.3, -hgt * 0.5, wdt * 0.6, hgt * 0.5);
        break;
      }
      case 'tower': {
        const hgt = 30 * k;
        ctx.fillStyle = '#e8eef4'; ctx.fillRect(-3.4 * k, -hgt, 6.8 * k, hgt);
        ctx.fillStyle = '#20509e'; ctx.fillRect(-7 * k, -hgt - 7 * k, 14 * k, 7 * k);
        ctx.fillStyle = '#bfe8ff'; ctx.fillRect(-6 * k, -hgt - 6 * k, 12 * k, 3.4 * k);
        ctx.fillStyle = '#e63946'; ctx.fillRect(-7 * k, -hgt - 9.4 * k, 14 * k, 2.4 * k);
        break;
      }
      case 'windsock': {
        const hgt = 20 * k;
        ctx.strokeStyle = '#5b6770'; ctx.lineWidth = Math.max(1.4, 1.6 * k);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -hgt); ctx.stroke();
        const wob = Math.sin(st.t * 2.4 + o.s) * 0.14;
        ctx.save(); ctx.translate(0, -hgt); ctx.rotate(wob);
        ctx.fillStyle = '#ff8c42';
        ctx.beginPath(); ctx.moveTo(0, -3 * k); ctx.lineTo(17 * k, -1.2 * k); ctx.lineTo(17 * k, 1.2 * k); ctx.lineTo(0, 3 * k); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(6 * k, -2.2 * k, 3.4 * k, 4.4 * k);
        ctx.restore();
        break;
      }
      case 'turbine': case 'windmill': {
        const hgt = o.h * k;
        ctx.strokeStyle = '#eef4fa'; ctx.lineWidth = Math.max(1.6, 2.4 * k);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -hgt); ctx.stroke();
        ctx.save(); ctx.translate(0, -hgt); ctx.rotate(st.t * 1.7 + o.s * 0.01);
        ctx.fillStyle = '#ffffff';
        for (let b = 0; b < 3; b++) { ctx.rotate((Math.PI * 2) / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(2.2 * k, -hgt * 0.42); ctx.lineTo(-2.2 * k, -hgt * 0.42); ctx.closePath(); ctx.fill(); }
        ctx.restore();
        break;
      }
      case 'pylon': {
        const hgt = o.h * k, wdt = hgt * 0.5;
        ctx.strokeStyle = '#4a4238'; ctx.lineWidth = Math.max(1.4, 2 * k);
        ctx.beginPath();
        ctx.moveTo(-wdt / 2, 0); ctx.lineTo(-wdt * 0.14, -hgt); ctx.lineTo(wdt * 0.14, -hgt); ctx.lineTo(wdt / 2, 0);
        ctx.moveTo(-wdt * 0.36, -hgt * 0.45); ctx.lineTo(wdt * 0.36, -hgt * 0.45);
        ctx.moveTo(-wdt * 0.62, -hgt * 0.86); ctx.lineTo(wdt * 0.62, -hgt * 0.86);
        ctx.stroke();
        break;
      }
      case 'mast': case 'radiotower': {
        const hgt = o.h * k;
        ctx.strokeStyle = '#8c4a3c'; ctx.lineWidth = Math.max(1.4, 2 * k);
        ctx.beginPath(); ctx.moveTo(-4 * k, 0); ctx.lineTo(0, -hgt); ctx.lineTo(4 * k, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-3 * k, -hgt * 0.5); ctx.lineTo(3 * k, -hgt * 0.5); ctx.stroke();
        const blink = Math.sin(st.t * 3 + o.s) > 0.2;
        ctx.fillStyle = blink ? '#ff4757' : '#8c2f39';
        ctx.beginPath(); ctx.arc(0, -hgt - 2, Math.max(2, 3 * k), 0, 7); ctx.fill();
        break;
      }
      case 'containers': {
        const cols = ['#e4572e', '#3fa7d6', '#7bc950', '#ffd60a'];
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = cols[i % 4];
          ctx.fillRect(-16 * k + (i % 2) * 17 * k, -(Math.floor(i / 2) + 1) * 8 * k, 16 * k, 7.4 * k);
        }
        break;
      }
      case 'lighthouse': {
        const hgt = o.h * k;
        ctx.fillStyle = '#ffffff'; ctx.fillRect(-4 * k, -hgt, 8 * k, hgt);
        ctx.fillStyle = '#e63946';
        ctx.fillRect(-4 * k, -hgt * 0.72, 8 * k, hgt * 0.16); ctx.fillRect(-4 * k, -hgt * 0.4, 8 * k, hgt * 0.16);
        ctx.fillStyle = '#ffd93b'; ctx.beginPath(); ctx.arc(0, -hgt - 2 * k, 3.4 * k, 0, 7); ctx.fill();
        break;
      }
      case 'silo': case 'watertower': {
        const hgt = o.h * k;
        ctx.strokeStyle = '#6f8296'; ctx.lineWidth = Math.max(1.4, 2 * k);
        ctx.beginPath();
        ctx.moveTo(-6 * k, 0); ctx.lineTo(-3.4 * k, -hgt * 0.62);
        ctx.moveTo(6 * k, 0); ctx.lineTo(3.4 * k, -hgt * 0.62);
        ctx.moveTo(-5 * k, -hgt * 0.3); ctx.lineTo(5 * k, -hgt * 0.3);
        ctx.stroke();
        ctx.fillStyle = '#e8eef4';
        ctx.beginPath(); ctx.roundRect(-7.5 * k, -hgt, 15 * k, hgt * 0.4, 3 * k); ctx.fill();
        ctx.fillStyle = '#3fa7d6'; ctx.fillRect(-7.5 * k, -hgt * 0.78, 15 * k, hgt * 0.09);
        ctx.fillStyle = '#8fa5b8';
        ctx.beginPath(); ctx.moveTo(-8.5 * k, -hgt); ctx.lineTo(0, -hgt - 6 * k); ctx.lineTo(8.5 * k, -hgt); ctx.closePath(); ctx.fill();
        break;
      }
      case 'rock': {
        ctx.fillStyle = '#8d99a6';
        ctx.beginPath();
        ctx.moveTo(-hPx * 0.8, 0); ctx.lineTo(-hPx * 0.3, -hPx); ctx.lineTo(hPx * 0.42, -hPx * 0.72); ctx.lineTo(hPx * 0.85, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#aeb9c4';
        ctx.beginPath(); ctx.moveTo(-hPx * 0.3, -hPx); ctx.lineTo(hPx * 0.42, -hPx * 0.72); ctx.lineTo(hPx * 0.1, -hPx * 0.3); ctx.closePath(); ctx.fill();
        break;
      }
      case 'boat': {
        ctx.fillStyle = '#8c5a3c';
        ctx.beginPath(); ctx.moveTo(-9 * k, 0); ctx.lineTo(9 * k, 0); ctx.lineTo(6 * k, 3.4 * k); ctx.lineTo(-6 * k, 3.4 * k); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(0, -hPx); ctx.lineTo(0, -1 * k); ctx.lineTo(7.5 * k, -1 * k); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd93b';
        ctx.beginPath(); ctx.moveTo(0, -hPx * 0.86); ctx.lineTo(0, -1 * k); ctx.lineTo(-6 * k, -1 * k); ctx.closePath(); ctx.fill();
        break;
      }
      case 'barn': {
        const wdt = 22 * k, hgt = 13 * k;
        ctx.fillStyle = '#b8433a'; ctx.fillRect(-wdt / 2, -hgt, wdt, hgt);
        ctx.fillStyle = '#7d2e28'; ctx.beginPath(); ctx.moveTo(-wdt * 0.6, -hgt); ctx.lineTo(0, -hgt - wdt * 0.34); ctx.lineTo(wdt * 0.6, -hgt); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, 1.4 * k);
        ctx.strokeRect(-wdt * 0.18, -hgt * 0.62, wdt * 0.36, hgt * 0.62);
        break;
      }
      case 'crane': {
        const hgt = o.h * k;
        ctx.strokeStyle = '#e8a13a'; ctx.lineWidth = Math.max(1.6, 2.4 * k);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -hgt); ctx.lineTo(hgt * 0.8, -hgt); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(hgt * 0.62, -hgt); ctx.lineTo(hgt * 0.62, -hgt * 0.55); ctx.stroke();
        ctx.fillStyle = '#8c5a3c'; ctx.fillRect(hgt * 0.52, -hgt * 0.55, hgt * 0.2, hgt * 0.12);
        break;
      }
      case 'spire': {
        const hgt = o.h * k;
        ctx.fillStyle = '#e8eef4'; ctx.fillRect(-4 * k, -hgt * 0.55, 8 * k, hgt * 0.55);
        ctx.fillStyle = '#20509e'; ctx.beginPath(); ctx.moveTo(-5 * k, -hgt * 0.55); ctx.lineTo(0, -hgt); ctx.lineTo(5 * k, -hgt * 0.55); ctx.closePath(); ctx.fill();
        break;
      }
      case 'bridge': case 'suspension': {
        // deck spanning the route at this s: two towers + cable + deck
        const pL = proj(cam, o.s, -170, groundY(o.s, -170));
        const pR = proj(cam, o.s, 170, groundY(o.s, 170));
        ctx.restore();
        if (pL && pR) {
          const deckY = Math.min(pL.y, pR.y) - 30 * k;
          ctx.strokeStyle = '#7d5a3c'; ctx.lineWidth = Math.max(2, 4 * k);
          ctx.beginPath(); ctx.moveTo(pL.x, deckY); ctx.lineTo(pR.x, deckY); ctx.stroke();
          ctx.strokeStyle = '#5b6770'; ctx.lineWidth = Math.max(1.2, 2 * k);
          for (const px of [pL.x + (pR.x - pL.x) * 0.22, pL.x + (pR.x - pL.x) * 0.78]) {
            ctx.beginPath(); ctx.moveTo(px, deckY + 60 * k); ctx.lineTo(px, deckY - 46 * k); ctx.stroke();
          }
          ctx.beginPath();
          ctx.moveTo(pL.x, deckY); ctx.quadraticCurveTo((pL.x + pR.x) / 2, deckY - 56 * k, pR.x, deckY); ctx.stroke();
          ctx.fillStyle = '#e4572e';
          const carX = pL.x + ((st.t * 26 + o.s) % Math.max(40, pR.x - pL.x));
          ctx.fillRect(carX, deckY - 6 * k, 12 * k, 5 * k);
        }
        ctx.save(); ctx.translate(p.x, p.y);
        break;
      }
      case 'arch': {
        const pL = proj(cam, o.s, -58, groundY(o.s, -58));
        const pR = proj(cam, o.s, 58, groundY(o.s, 58));
        ctx.restore();
        if (pL && pR) {
          const topY = Math.min(pL.y, pR.y) - o.h * k;
          ctx.fillStyle = '#b97a3e';
          ctx.beginPath();
          ctx.moveTo(pL.x - 12 * k, pL.y); ctx.lineTo(pL.x - 8 * k, topY + 14 * k);
          ctx.quadraticCurveTo((pL.x + pR.x) / 2, topY - 16 * k, pR.x + 8 * k, topY + 14 * k);
          ctx.lineTo(pR.x + 12 * k, pR.y); ctx.lineTo(pR.x - 6 * k, pR.y);
          ctx.quadraticCurveTo((pL.x + pR.x) / 2, topY + 26 * k, pL.x + 6 * k, pL.y);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#d99a5b';
          ctx.beginPath(); ctx.arc((pL.x + pR.x) / 2, topY + 4 * k, 6 * k, 0, 7); ctx.fill();
        }
        ctx.save(); ctx.translate(p.x, p.y);
        break;
      }
      case 'pod': {
        const pp = proj(cam, o.s, o.u, terrainH(o.s) + o.v);
        ctx.restore();
        if (pp) {
          const r = clamp(13 * pp.k, 3, 30);
          const pulse = 1 + Math.sin(st.t * 4 + o.i) * 0.12;
          ctx.fillStyle = 'rgba(255,217,59,0.3)';
          ctx.beginPath(); ctx.arc(pp.x, pp.y, r * 1.7 * pulse, 0, 7); ctx.fill();
          ctx.fillStyle = '#ffd93b';
          ctx.beginPath(); ctx.roundRect(pp.x - r * 0.55, pp.y - r * 0.8, r * 1.1, r * 1.6, r * 0.3); ctx.fill();
          ctx.fillStyle = '#20509e'; ctx.fillRect(pp.x - r * 0.55, pp.y - r * 0.16, r * 1.1, r * 0.32);
          if (pp.dz < 420) {
            ctx.fillStyle = '#7a5b00'; ctx.font = `900 ${clamp(11 * pp.k, 8, 20)}px system-ui, sans-serif`;
            ctx.textAlign = 'center'; ctx.fillText('+FUEL', pp.x, pp.y - r * 1.15);
          }
        }
        ctx.save(); ctx.translate(p.x, p.y);
        break;
      }
      default: {
        ctx.fillStyle = '#8fa5b8'; ctx.fillRect(-4 * k, -hPx, 8 * k, hPx);
      }
    }
    // landmark name tag when close enough to read
    if (o.name && p.dz < 380 && o.kind !== 'pod') {
      ctx.font = `700 ${clamp(9.5 * k, 7, 14)}px system-ui, sans-serif`;
      const label = o.name.toUpperCase();
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath(); ctx.roundRect(-tw / 2 - 5, -hPx - 24, tw + 10, 17, 5); ctx.fill();
      ctx.fillStyle = '#23405e'; ctx.textAlign = 'center';
      ctx.fillText(label, 0, -hPx - 11.5);
    }
    ctx.restore();
  }
}

// ---------- rings ----------
function drawRings(ctx, st, cam) {
  // far to near so near hoops overlap far ones
  const list = RINGS.map((ring, i) => ({ ring, i })).filter(({ ring }) => ring.s > cam.s + 6 && ring.s < cam.s + 1550);
  list.sort((a, b) => b.ring.s - a.ring.s);
  for (const { ring, i } of list) {
    const cy = terrainH(ring.s) + 55 + ring.dv;
    const p = proj(cam, ring.s, ring.du, cy);
    if (!p) continue;
    const state = st.ringState[i];
    const isNext = i === st.nextRing;
    const rPx = ring.r * p.k;
    if (rPx < 2.5) continue;
    // ground shadow
    const ps = proj(cam, ring.s, ring.du, groundY(ring.s, ring.du) + 0.5);
    if (ps) {
      ctx.fillStyle = 'rgba(20,50,30,0.22)';
      ctx.beginPath(); ctx.ellipse(ps.x, ps.y, rPx * 0.9, rPx * 0.16, 0, 0, 7); ctx.fill();
    }
    let col;
    if (state === 2) col = '#ffb703';
    else if (state === 1) col = '#37c978';
    else if (state === -1) col = '#9aa5b1';
    else col = `hsl(${ring.hue} 90% 52%)`;
    const pulse = isNext ? 1 + Math.sin(st.t * 5) * 0.05 : 1;
    ctx.lineWidth = Math.max(2.5, rPx * 0.17);
    ctx.strokeStyle = col;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rPx * pulse, rPx * 0.94 * pulse, 0, 0, 7); ctx.stroke();
    ctx.lineWidth = Math.max(1.2, rPx * 0.06);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rPx * 0.86 * pulse, rPx * 0.8 * pulse, 0, 0, 7); ctx.stroke();
    // hoop struts to the ground on near rings
    if (p.dz < 380) {
      ctx.strokeStyle = 'rgba(70,90,110,0.55)'; ctx.lineWidth = Math.max(1.2, rPx * 0.045);
      ctx.beginPath();
      ctx.moveTo(p.x - rPx * 0.7, p.y + rPx * 0.62); ctx.lineTo(ps ? ps.x - rPx * 0.5 : p.x, ps ? ps.y : p.y + rPx * 2);
      ctx.moveTo(p.x + rPx * 0.7, p.y + rPx * 0.62); ctx.lineTo(ps ? ps.x + rPx * 0.5 : p.x, ps ? ps.y : p.y + rPx * 2);
      ctx.stroke();
    }
    // number (nudged up when the distance tag rides inside the hoop)
    if (rPx > 13) {
      const numY = p.y + (isNext && rPx >= 30 ? -rPx * 0.16 : rPx * 0.03);
      ctx.font = `900 ${rPx * 0.92}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, rPx * 0.1); ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.strokeText(String(ring.n), p.x, numY);
      ctx.fillStyle = state === -1 ? '#7d8894' : col;
      ctx.fillText(String(ring.n), p.x, numY);
      ctx.textBaseline = 'alphabetic';
    }
    if (isNext && p.dz < 900 && rPx >= 30) {
      // distance readout inside the hoop: outlined white text, no heavy pill
      const dist = Math.round(ring.s - st.s);
      const label = `${dist}m`;
      ctx.font = `900 ${clamp(13.5 * p.k, 10, 22)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(22,50,79,0.85)';
      ctx.strokeText(label, p.x, p.y + rPx * 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, p.x, p.y + rPx * 0.5);
      ctx.textBaseline = 'alphabetic';
    }
    if (state === 2 || state === 1) {
      ctx.strokeStyle = state === 2 ? '#ffb703' : '#37c978';
      ctx.lineWidth = Math.max(2, rPx * 0.12);
      ctx.beginPath();
      ctx.moveTo(p.x - rPx * 0.34, p.y); ctx.lineTo(p.x - rPx * 0.1, p.y + rPx * 0.28); ctx.lineTo(p.x + rPx * 0.36, p.y - rPx * 0.3);
      ctx.stroke();
    }
  }
}

// ---------- aircraft ----------
function drawPlaneShape(ctx, x, y, scale, color, accent, roll, pitch, gear, propT, cargo) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(roll * 0.42); ctx.scale(scale, scale * (1 - Math.abs(pitch) * 0.12));
  // wingtip contrails streaming back toward the camera
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-168, 6); ctx.quadraticCurveTo(-205, 34, -196, 96); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(168, 6); ctx.quadraticCurveTo(205, 34, 196, 96); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 5.5;
  ctx.beginPath(); ctx.moveTo(-168, 6); ctx.quadraticCurveTo(-200, 30, -192, 80); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(168, 6); ctx.quadraticCurveTo(200, 30, 192, 80); ctx.stroke();
  // main wing (rear view, tapered chord, winglets)
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-172, -4); ctx.lineTo(-36, -13); ctx.lineTo(36, -13); ctx.lineTo(172, -4);
  ctx.lineTo(168, 9); ctx.lineTo(32, 6); ctx.lineTo(-32, 6); ctx.lineTo(-168, 9);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.moveTo(-172, -4); ctx.lineTo(-160, -17); ctx.lineTo(-152, -5); ctx.lineTo(-146, 7); ctx.lineTo(-168, 9); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(172, -4); ctx.lineTo(160, -17); ctx.lineTo(152, -5); ctx.lineTo(146, 7); ctx.lineTo(168, 9); ctx.closePath(); ctx.fill();
  // cargo crates slung under the wing roots
  if (cargo) {
    for (const cx of [-58, 58]) {
      ctx.fillStyle = '#c98a4b'; ctx.fillRect(cx - 13, 8, 26, 17);
      ctx.strokeStyle = '#8c5a3c'; ctx.lineWidth = 2; ctx.strokeRect(cx - 13, 8, 26, 17);
      ctx.beginPath(); ctx.moveTo(cx - 13, 16); ctx.lineTo(cx + 13, 16); ctx.stroke();
    }
  }
  // fuselage (seen from behind-above)
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-26, 16); ctx.quadraticCurveTo(-28, -28, -13, -46);
  ctx.lineTo(13, -46); ctx.quadraticCurveTo(28, -28, 26, 16);
  ctx.quadraticCurveTo(12, 25, 0, 25); ctx.quadraticCurveTo(-12, 25, -26, 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(-26, 8, 52, 9);
  // canopy glint
  ctx.fillStyle = '#bfe8ff';
  ctx.beginPath(); ctx.ellipse(0, -30, 10.5, 13, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-3.4, -35, 3.6, 6, -0.4, 0, 7); ctx.fill();
  // tail: fin + stabilisers behind the fuselage bottom
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.moveTo(-4, 18); ctx.lineTo(0, 44); ctx.lineTo(5, 18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(-52, 30); ctx.lineTo(52, 30); ctx.lineTo(46, 38); ctx.lineTo(-46, 38); ctx.closePath(); ctx.fill();
  // propeller blur disc at the nose (top of frame in rear view)
  ctx.fillStyle = 'rgba(40,50,60,0.30)';
  ctx.beginPath(); ctx.ellipse(0, -48, 34, 8.5, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,50,60,0.55)'; ctx.lineWidth = 2.6;
  const pa = propT * 40;
  ctx.beginPath(); ctx.moveTo(Math.cos(pa) * -33, -48 + Math.sin(pa) * 3.4); ctx.lineTo(Math.cos(pa) * 33, -48 - Math.sin(pa) * 3.4); ctx.stroke();
  // landing gear
  if (gear) {
    ctx.strokeStyle = '#33404d'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-13, 20); ctx.lineTo(-17, 36); ctx.moveTo(13, 20); ctx.lineTo(17, 36); ctx.stroke();
    ctx.fillStyle = '#1d2733';
    ctx.beginPath(); ctx.arc(-17, 39, 5.4, 0, 7); ctx.arc(17, 39, 5.4, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(ctx, st, cam, view) {
  if (cam.cockpit) return;
  const plane = AIRCRAFT[st.aircraftIdx];
  const px = W / 2 + clamp(st.u * 1.5, -190, 190);
  const py = SCENE_Y + SCENE_H - 74 + clamp(st.pitch * -16, -18, 18) + (st.finished ? 22 : 0);
  // ground shadow
  const ps = proj(cam, st.s + 4, st.u, groundY(st.s + 4, st.u) + 0.5);
  if (ps) {
    ctx.fillStyle = 'rgba(20,50,30,0.28)';
    ctx.beginPath(); ctx.ellipse(px, Math.min(ps.y, SCENE_Y + SCENE_H - 8), 105, 13, 0, 0, 7); ctx.fill();
  }
  const gear = st.s < 620 || st.s > ROUTE_LENGTH - 750 || st.finished;
  drawPlaneShape(ctx, px, py, 1.12, plane.color, plane.accent, st.roll, st.pitch, gear, st.t, st.cargo > 0);
  // ring-event spark burst at the nose, first half-second after a crossing
  const ev = st.events[st.events.length - 1];
  if (ev && (ev.kind === 'PERFECT' || ev.kind === 'RING') && st.t - ev.at < 0.55) {
    const age = (st.t - ev.at) / 0.55;
    ctx.strokeStyle = `rgba(255,217,59,${0.85 * (1 - age)})`;
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(px, py - 44, 34 + age * 66, (34 + age * 66) * 0.42, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${0.9 * (1 - age)})`;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + age * 1.6;
      ctx.beginPath(); ctx.arc(px + Math.cos(a) * (22 + age * 58), py - 44 + Math.sin(a) * (12 + age * 30), 2.6, 0, 7); ctx.fill();
    }
  }
  // speed streaks streaming past the frame edges at cruise
  if (st.speed > 65 && !st.finished) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.2;
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      const yy = SCENE_Y + 30 + hash(i * 7.7) * (SCENE_H - 90);
      const phase = (st.t * (2.2 + hash(i * 3.1)) + hash(i * 5.9) * 7) % 1;
      const xx = side > 0 ? W - phase * 190 : phase * 190;
      const len = 26 + hash(i * 1.3) * 30;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + side * len, yy + len * 0.18); ctx.stroke();
    }
  }
}

function drawRivals(ctx, st, cam) {
  RIVALS.forEach((rival, i) => {
    const rs = rivalS(rival, st.t);
    const pos = rivalLanePos(rival, i, rs);
    const y = terrainH(rs) + pos.v;
    const p = proj(cam, rs, pos.du, y);
    if (!p || p.dz < 14 || p.dz > 1400) return;
    const scale = clamp((20 * p.k) / 344, 0.03, 0.5); // ~20 m wingspan at true perspective size
    const bank = Math.sin(rs * 0.004 + i * 2.1) * 0.5;
    drawPlaneShape(ctx, p.x, p.y, scale, rival.color, '#ffffff', bank, 0, rs < 500, st.t + i, true);
    const delta = rivalDelta(st, i);
    const label = `${rival.name} ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}s`;
    ctx.font = `900 ${clamp(11.5 * p.k, 9.5, 16)}px system-ui, sans-serif`;
    const tw = ctx.measureText(label).width;
    const ty = p.y - 62 * scale - 20 - i * 8;
    ctx.fillStyle = 'rgba(22,50,79,0.76)';
    ctx.beginPath(); ctx.roundRect(p.x - tw / 2 - 6, ty - 13, tw + 12, 19, 6); ctx.fill();
    ctx.fillStyle = rival.color; ctx.textAlign = 'center';
    ctx.fillText(label, p.x, ty + 1);
  });
}

// ---------- cockpit ----------
function drawGauge(ctx, x, y, r, label, frac, text, redFrom) {
  ctx.fillStyle = '#101c28'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3d5a76'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = redFrom !== undefined && i / 10 >= redFrom ? '#ff6b6b' : '#cfe3f5';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffd93b'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); ctx.stroke();
  ctx.fillStyle = '#ffd93b'; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#9fc3e8'; ctx.font = '700 9px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.52);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 12px system-ui, sans-serif';
  ctx.fillText(text, x, y + r * 0.82);
}

function drawCockpit(ctx, st, cam) {
  const top = SCENE_Y + SCENE_H - 128;
  // windshield frame
  ctx.fillStyle = '#22303f';
  ctx.beginPath();
  ctx.moveTo(0, SCENE_Y + SCENE_H); ctx.lineTo(0, top + 34); ctx.lineTo(150, top); ctx.lineTo(W - 150, top); ctx.lineTo(W, top + 34); ctx.lineTo(W, SCENE_Y + SCENE_H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e4256'; ctx.fillRect(150, top, W - 300, 10);
  // pillars
  ctx.fillStyle = '#22303f';
  ctx.beginPath(); ctx.moveTo(120, top + 6); ctx.lineTo(196, top + 6); ctx.lineTo(150, SCENE_Y + SCENE_H - 40); ctx.lineTo(96, SCENE_Y + SCENE_H - 40); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W - 196, top + 6); ctx.lineTo(W - 120, top + 6); ctx.lineTo(W - 96, SCENE_Y + SCENE_H - 40); ctx.lineTo(W - 150, SCENE_Y + SCENE_H - 40); ctx.closePath(); ctx.fill();
  // glareshield + instrument panel
  ctx.fillStyle = '#18242f'; ctx.fillRect(120, top + 44, W - 240, 84);
  const gy = top + 86, r = 33;
  const alt = altitude(st), spd = Math.round(st.speed * 3.6), hdg = heading(st);
  drawGauge(ctx, 300, gy, r, 'ALT m', alt / 1200, String(Math.round(alt)));
  drawGauge(ctx, 415, gy, r, 'SPD km/h', spd / 460, String(spd), 0.88);
  drawGauge(ctx, 530, gy, r, 'HDG', hdg / 360, String(hdg).padStart(3, '0'));
  drawGauge(ctx, 750, gy, r, 'FUEL', st.fuel / 100, st.fuel.toFixed(0), 0.001);
  drawGauge(ctx, 865, gy, r, 'VSI', 0.5 + st.vv / 60, (st.vv >= 0 ? '+' : '') + st.vv.toFixed(0));
  drawGauge(ctx, 980, gy, r, 'RINGS', st.ringsHit / 24, `${st.ringsHit}/24`);
  // yoke
  ctx.save(); ctx.translate(W / 2, top + 108); ctx.rotate(st.roll * 0.5);
  ctx.strokeStyle = '#0d141c'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(-46, 8); ctx.quadraticCurveTo(0, -16, 46, 8); ctx.stroke();
  ctx.fillStyle = '#0d141c'; ctx.beginPath(); ctx.arc(0, 2, 11, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd93b'; ctx.beginPath(); ctx.arc(0, 2, 4.4, 0, 7); ctx.fill();
  ctx.restore();
  // centre gunsight on the next ring
  if (st.nextRing < RINGS.length) {
    const ring = RINGS[st.nextRing];
    const p = proj(cam, ring.s, ring.du, terrainH(ring.s) + 55 + ring.dv);
    if (p) {
      ctx.strokeStyle = 'rgba(255,217,59,0.9)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, 7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - 26, p.y); ctx.lineTo(p.x - 9, p.y); ctx.moveTo(p.x + 9, p.y); ctx.lineTo(p.x + 26, p.y);
      ctx.moveTo(p.x, p.y - 26); ctx.lineTo(p.x, p.y - 9); ctx.moveTo(p.x, p.y + 9); ctx.lineTo(p.x, p.y + 26);
      ctx.stroke();
    }
  }
}

// ---------- HUD ----------
function pill(ctx, x, y, text, bg, fg, font = '800 12.5px system-ui, sans-serif') {
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(x, y, tw + 16, 21, 10); ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.fillText(text, x + 8, y + 15);
  return tw + 22;
}

function drawHud(ctx, st, view, cam) {
  const plane = AIRCRAFT[st.aircraftIdx];
  // top bar: title + big flight numbers + content counts on one compact bar
  ctx.fillStyle = '#fdf6e0'; ctx.fillRect(0, 0, W, 62);
  ctx.fillStyle = '#b8860b'; ctx.font = '900 21px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('SKYLINE EXPRESS', 14, 23);
  ctx.fillStyle = '#5b6b7c'; ctx.font = '700 11.5px system-ui, sans-serif';
  ctx.fillText(`${SHIFTS[st.shiftIdx].name} · ${plane.name} · ${st.weather.name}`, 14, 40);
  ctx.fillStyle = '#8a6d1f'; ctx.font = '800 11.5px system-ui, sans-serif';
  ctx.fillText(countsLine(), 14, 56);
  const stats = [
    ['ALTITUDE m', String(Math.round(altitude(st)))],
    ['SPEED km/h', String(Math.round(st.speed * 3.6))],
    ['HEADING °', String(heading(st)).padStart(3, '0')],
    ['TIME s', st.t.toFixed(1)],
    ['SCORE', String(st.score)],
  ];
  const statRight = [566, 748, 930, 1106, 1266];
  stats.forEach(([label, val], i) => {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8a97a5'; ctx.font = '700 10px system-ui, sans-serif';
    ctx.fillText(label, statRight[i], 17);
    ctx.fillStyle = '#16324f'; ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillText(val, statRight[i], 46);
  });
  ctx.textAlign = 'left';
  // (shift ladder lives on the title selector and the settlement panel;
  // the flight view keeps the scene tall instead of stacking bars)
  if (view.screen === 'settle' || view.screen === 'title') { drawRouteStrip(ctx, st); return; }
  // left panel: fuel + cargo state
  panel(ctx, 12, SCENE_Y + 10, 168, 118);
  ctx.fillStyle = '#9fc3e8'; ctx.font = '700 10.5px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('FUEL', 24, SCENE_Y + 28);
  ctx.fillStyle = '#31465e'; ctx.fillRect(24, SCENE_Y + 34, 144, 13);
  ctx.fillStyle = st.fuel < 22 ? '#ff6b6b' : '#ffd93b';
  ctx.fillRect(24, SCENE_Y + 34, 144 * clamp(st.fuel / plane.tank, 0, 1), 13);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText(st.fuel.toFixed(1), 24, SCENE_Y + 72);
  ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = '#d7e6f5';
  ctx.fillText(`CARGO ${st.cargo} · PODS ${st.podsTaken}/${PODS.length}`, 24, SCENE_Y + 90);
  ctx.fillText(`MULT ×${st.mult.toFixed(2)} · PERFECT ${st.perfect}`, 24, SCENE_Y + 106);
  ctx.fillText(`NEAR MISS ${st.nearMiss} · STREAK ${st.streak}`, 24, SCENE_Y + 122);
  // right panel: rings + rivals
  panel(ctx, W - 196, SCENE_Y + 10, 184, 144);
  ctx.fillStyle = '#9fc3e8'; ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.fillText('RINGS', W - 184, SCENE_Y + 28);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText(`${st.ringsHit} / ${RINGS.length}`, W - 184, SCENE_Y + 56);
  ctx.font = '700 12.5px system-ui, sans-serif'; ctx.fillStyle = '#d7e6f5';
  if (st.nextRing < RINGS.length) {
    const ring = RINGS[st.nextRing];
    ctx.fillText(`NEXT #${ring.n} · ${Math.round(ring.s - st.s)}m`, W - 184, SCENE_Y + 74);
  } else ctx.fillText('FINAL APPROACH', W - 184, SCENE_Y + 74);
  ctx.fillStyle = '#9fc3e8'; ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.fillText('RIVAL COURIERS', W - 184, SCENE_Y + 94);
  ctx.font = '800 13.5px system-ui, sans-serif';
  RIVALS.forEach((rival, i) => {
    const d = rivalDelta(st, i);
    ctx.fillStyle = rival.color;
    ctx.fillText(`${rival.name} ${d >= 0 ? '+' : ''}${d.toFixed(1)}s`, W - 184, SCENE_Y + 112 + i * 17);
  });
  // mini gauges bottom-left (instruments lit in chase view too)
  if (!view.cockpit) {
    const gy = SCENE_Y + SCENE_H - 42;
    drawGauge(ctx, 52, gy, 27, 'ALT', altitude(st) / 1200, '');
    drawGauge(ctx, 118, gy, 27, 'SPD', st.speed * 3.6 / 460, '');
    drawGauge(ctx, 184, gy, 27, 'HDG', heading(st) / 360, '');
  }
  // wind tag
  const wind = st.weather.wind + st.weather.gust * Math.sin(st.t * 0.7 + st.s * 0.001);
  if (Math.abs(wind) > 3.5) {
    const label = `CROSSWIND ${wind > 0 ? '→' : '←'} ${Math.abs(wind).toFixed(0)} m/s`;
    ctx.font = '900 13px system-ui, sans-serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(22,50,79,0.72)';
    ctx.beginPath(); ctx.roundRect(192, SCENE_Y + 12, tw + 18, 24, 7); ctx.fill();
    ctx.fillStyle = '#ffd93b'; ctx.textAlign = 'left'; ctx.fillText(label, 201, SCENE_Y + 28.5);
  }
  // event banner: top-centre toast, clear of the ring, the plane and the
  // airspace between them
  const ev = st.events[st.events.length - 1];
  if (ev && st.t - ev.at < 2.4 && !st.finished) {
    ctx.font = '900 22px system-ui, sans-serif';
    const tw = ctx.measureText(ev.text).width;
    const by = SCENE_Y + 8;
    const bx = W / 2 - tw / 2 - 18;
    ctx.fillStyle = ev.kind === 'PERFECT' ? 'rgba(22,50,79,0.94)' : 'rgba(22,50,79,0.88)';
    ctx.beginPath(); ctx.roundRect(bx, by, tw + 36, 36, 10); ctx.fill();
    ctx.strokeStyle = ev.kind === 'PERFECT' ? '#ffd93b' : '#9fc3e8'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = ev.kind === 'MISS' ? '#ffb3ab' : '#ffd93b'; ctx.textAlign = 'center';
    ctx.fillText(ev.text, W / 2, by + 25);
  }
  // autopilot tag
  if (view.autopilot) pill(ctx, 12, SCENE_Y + SCENE_H - 102, 'AUTOPILOT ON (H)', '#37c978', '#ffffff');
  drawRouteStrip(ctx, st);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(22,50,79,0.88)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.4; ctx.stroke();
}

function drawRouteStrip(ctx, st) {
  const y = SCENE_Y + SCENE_H + 4, h = 36;
  ctx.fillStyle = '#fdf6e0'; ctx.fillRect(0, SCENE_Y + SCENE_H, W, H - SCENE_Y - SCENE_H);
  const x0 = 14, x1 = W - 14;
  for (const seg of SEGMENTS) {
    const a = x0 + (seg.from / ROUTE_LENGTH) * (x1 - x0);
    const b = x0 + (seg.to / ROUTE_LENGTH) * (x1 - x0);
    ctx.fillStyle = seg.ground; ctx.fillRect(a, y + 12, b - a, 9);
    ctx.fillStyle = '#40536a'; ctx.font = '700 9.5px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(seg.name, (a + b) / 2, y + 9);
  }
  // ring dots by state
  RINGS.forEach((ring, i) => {
    const x = x0 + (ring.s / ROUTE_LENGTH) * (x1 - x0);
    const state = st.ringState[i];
    ctx.fillStyle = state === 2 ? '#ffb703' : state === 1 ? '#37c978' : state === -1 ? '#c4ccd4' : '#ffffff';
    ctx.strokeStyle = '#40536a'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(x, y + 16.5, i === st.nextRing ? 5.4 : 3.8, 0, 7); ctx.fill(); ctx.stroke();
    if (state === -1) { ctx.strokeStyle = '#8c97a3'; ctx.beginPath(); ctx.moveTo(x - 2.6, y + 14); ctx.lineTo(x + 2.6, y + 19); ctx.stroke(); }
  });
  // rival markers under the bar, player marker above it — clear of the text line
  RIVALS.forEach((rival, i) => {
    const rs = rivalS(rival, st.t);
    const x = x0 + (rs / ROUTE_LENGTH) * (x1 - x0);
    ctx.fillStyle = rival.color;
    ctx.beginPath(); ctx.moveTo(x, y + 22); ctx.lineTo(x - 4, y + 28); ctx.lineTo(x + 4, y + 28); ctx.closePath(); ctx.fill();
  });
  const px = x0 + (st.s / ROUTE_LENGTH) * (x1 - x0);
  ctx.fillStyle = '#16324f';
  ctx.beginPath(); ctx.moveTo(px, y + 11); ctx.lineTo(px - 5.4, y + 2); ctx.lineTo(px + 5.4, y + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#40536a'; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('ROUTE 8.2 KM · VALLEY → SUMMIT', x0, y + 34);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(st.s)}m / ${ROUTE_LENGTH}m · ${Math.round((st.s / ROUTE_LENGTH) * 100)}%`, x1, y + 34);
}

// ---------- settlement ----------
function drawSettlement(ctx, st, view) {
  // confetti over the summit platform
  for (let i = 0; i < 60; i++) {
    const cx = hash(i * 3.7) * W;
    const cy = SCENE_Y + ((hash(i * 8.9) * 300 + st.t * (18 + hash(i) * 22)) % 320);
    ctx.fillStyle = ['#ffd93b', '#ef476f', '#3fa7d6', '#7bc950'][i % 4];
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(st.t * 2 + i);
    ctx.fillRect(-3.4, -1.8, 6.8, 3.6); ctx.restore();
  }
  // panel across the upper scene; the landed plane + platform stay visible below
  const px = 60, py = SCENE_Y + 8, pw = W - 120, ph = 190;
  ctx.fillStyle = 'rgba(253,246,224,0.95)';
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 14); ctx.fill();
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = '#b8860b'; ctx.font = '900 30px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('DELIVERY COMPLETE', px + 22, py + 38);
  ctx.fillStyle = '#5b6b7c'; ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`${SHIFTS[st.shiftIdx].name} · ${AIRCRAFT[st.aircraftIdx].name} · ${st.weather.name}`, px + 22, py + 58);
  // grade badge
  ctx.fillStyle = '#ffd93b'; ctx.beginPath(); ctx.arc(px + pw - 52, py + 40, 30, 0, 7); ctx.fill();
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#16324f'; ctx.font = '900 34px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(st.grade || 'S', px + pw - 52, py + 52);
  ctx.font = '700 9.5px system-ui, sans-serif'; ctx.fillStyle = '#5b6b7c';
  ctx.fillText('GRADE', px + pw - 52, py + 84);
  // six big numbers
  const b = st.breakdown || { ringScore: 0, landing: 0, timeBonus: 0, fuelBonus: 0, cargoBonus: 0 };
  const boxes = [
    ['SCORE', String(st.score)], ['TIME', st.finishTime.toFixed(1) + 's'],
    ['RINGS', `${st.ringsHit}/${RINGS.length}`], ['FUEL LEFT', st.fuel.toFixed(1)],
    ['CARGO', `${st.cargo}/${st.cargo}`], ['RANK', `#${st.rank || 1} OF ${RIVALS.length + 1}`],
  ];
  const bw = (pw - 44 - 5 * 10) / 6;
  boxes.forEach(([label, val], i) => {
    const bx = px + 22 + i * (bw + 10), by = py + 64;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(bx, by, bw, 58, 9); ctx.fill();
    ctx.strokeStyle = '#d9c48a'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#8a97a5'; ctx.font = '700 10.5px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, bx + bw / 2, by + 18);
    ctx.fillStyle = '#16324f'; ctx.font = '900 27px system-ui, sans-serif';
    ctx.fillText(val, bx + bw / 2, by + 47);
  });
  ctx.fillStyle = '#40536a'; ctx.font = '800 17.5px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`RINGS ${b.ringScore} + LANDING ${b.landing} + TIME BONUS ${b.timeBonus} + FUEL ${b.fuelBonus} + CARGO ${b.cargoBonus} = ${st.score}`, px + 22, py + 146);
  ctx.font = '700 13.5px system-ui, sans-serif';
  ctx.fillText(`PERFECT RINGS ${st.perfect} · NEAR MISSES ${st.nearMiss} · FUEL PODS ${st.podsTaken}/${PODS.length} · BEST MULT ×${st.mult.toFixed(2)} · LANDING CENTRE-OFFSET ${Math.round(Math.abs(st.u))}m`, px + 22, py + 168);
  // campaign ladder
  ctx.fillStyle = '#b8860b'; ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('CAMPAIGN LADDER', px + 22, py + ph - 8);
  const lw = (pw - 44 - 11 * 7) / 12;
  SHIFTS.forEach((sh, i) => {
    const bx = px + 22 + i * (lw + 7), by = py + ph + 6;
    const grade = view.grades[i];
    ctx.fillStyle = i === st.shiftIdx ? '#ffd93b' : grade ? '#dff3e4' : '#fdf6e0';
    ctx.beginPath(); ctx.roundRect(bx, by, lw, 46, 7); ctx.fill();
    ctx.strokeStyle = '#d9c48a'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#40536a'; ctx.font = '800 11.5px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('S' + String(i + 1).padStart(2, '0'), bx + lw / 2, by + 16);
    ctx.font = '900 15px system-ui, sans-serif'; ctx.fillStyle = '#16324f';
    ctx.fillText(grade || sh.window + 's', bx + lw / 2, by + 36);
  });
}

// ---------- title / pause ----------
function drawTitle(ctx, view) {
  const st = view.st;
  ctx.fillStyle = 'rgba(22,50,79,0.78)'; ctx.fillRect(0, SCENE_Y, 520, SCENE_H);
  ctx.fillStyle = '#ffd93b'; ctx.font = '900 34px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('SKYLINE EXPRESS', 26, SCENE_Y + 48);
  ctx.fillStyle = '#d7e6f5'; ctx.font = '700 13.5px system-ui, sans-serif';
  ctx.fillText('Courier flight: thread 24 numbered rings from the valley', 26, SCENE_Y + 72);
  ctx.fillText('airstrip to the summit platform, beat 3 rival couriers,', 26, SCENE_Y + 90);
  ctx.fillText('and stop dead-centre on the strip.', 26, SCENE_Y + 108);
  let px = 26;
  for (const part of countsLine().split(' · ')) px += pill(ctx, px, SCENE_Y + 122, part, '#fdf6e0', '#16324f', '800 11px system-ui, sans-serif');
  // shift selector
  ctx.fillStyle = '#9fc3e8'; ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('SHIFT  (W/S)', 26, SCENE_Y + 172);
  SHIFTS.forEach((sh, i) => {
    const x = 26 + (i % 4) * 118, y = SCENE_Y + 182 + Math.floor(i / 4) * 30;
    ctx.fillStyle = i === view.shiftIdx ? '#ffd93b' : 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(x, y, 110, 24, 6); ctx.fill();
    ctx.fillStyle = i === view.shiftIdx ? '#16324f' : '#d7e6f5';
    ctx.font = '800 11.5px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`S${String(i + 1).padStart(2, '0')}${view.grades[i] ? ' · ' + view.grades[i] : ''}`, x + 55, y + 16);
  });
  ctx.textAlign = 'left';
  // aircraft selector
  const plane = AIRCRAFT[view.aircraftIdx];
  ctx.fillStyle = '#9fc3e8'; ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('AIRCRAFT  (A/D)', 26, SCENE_Y + 290);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText(plane.name, 26, SCENE_Y + 314);
  ctx.font = '700 12.5px system-ui, sans-serif'; ctx.fillStyle = '#d7e6f5';
  ctx.fillText(`TOP ${Math.round(plane.top * 3.6)} km/h · AGILITY ${plane.agility.toFixed(2)} · TANK ${plane.tank}`, 26, SCENE_Y + 332);
  ctx.fillStyle = '#ffd93b'; ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText('ENTER — TAKE OFF', 300, SCENE_Y + 314);
  // controls card on the right
  panel(ctx, W - 330, SCENE_Y + 18, 300, 150);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('CONTROLS', W - 312, SCENE_Y + 42);
  ctx.font = '700 12.5px system-ui, sans-serif'; ctx.fillStyle = '#d7e6f5';
  const lines = ['A/D or mouse — bank', '↑/↓ — climb / descend', 'W/S — throttle', 'SHIFT — boost · SPACE — brake', 'C — cockpit view · H — autopilot', 'P — pause · R — restart · M — sound'];
  lines.forEach((ln, i) => ctx.fillText(ln, W - 312, SCENE_Y + 66 + i * 17));
}

function drawPause(ctx, view) {
  ctx.fillStyle = 'rgba(22,50,79,0.72)'; ctx.fillRect(0, SCENE_Y, W, SCENE_H);
  ctx.fillStyle = '#ffd93b'; ctx.font = '900 40px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('PAUSED', W / 2, SCENE_Y + 150);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('P — resume · R — restart shift', W / 2, SCENE_Y + 184);
}

// ---------- entry ----------
export function render(ctx, view) {
  const st = view.st;
  const cockpit = !!view.cockpit && view.screen === 'flight';
  const cam = makeCam(st, cockpit);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, SCENE_Y, W, SCENE_H); ctx.clip();
  drawSky(ctx, st, cam);
  drawGround(ctx, st, cam);
  drawObjects(ctx, st, cam);
  drawRings(ctx, st, cam);
  drawRivals(ctx, st, cam);
  if (view.screen === 'settle') {
    // parked rivals beside the platform (third rival parked further back)
    const parked = [{ x: 215, y: -58, s: 0.58 }, { x: 640, y: -96, s: 0.4 }, { x: 1065, y: -58, s: 0.58 }];
    RIVALS.forEach((rival, i) => {
      const rx = parked[i].x, ry = SCENE_Y + SCENE_H + parked[i].y;
      drawPlaneShape(ctx, rx, ry, parked[i].s, rival.color, '#ffffff', 0, 0, true, 0, false);
      ctx.font = '800 12px system-ui, sans-serif';
      const tw = ctx.measureText(rival.name).width;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath(); ctx.roundRect(rx - tw / 2 - 6, ry + 34, tw + 12, 18, 5); ctx.fill();
      ctx.fillStyle = '#23405e'; ctx.textAlign = 'center'; ctx.fillText(rival.name, rx, ry + 47);
    });
    // bunting over the platform
    for (let i = 0; i < 22; i++) {
      const bx = 120 + i * 48, by = SCENE_Y + 214 + Math.sin(i * 0.7) * 7;
      ctx.fillStyle = ['#ffd93b', '#ef476f', '#3fa7d6', '#7bc950'][i % 4];
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 20, by); ctx.lineTo(bx + 10, by + 16); ctx.closePath(); ctx.fill();
    }
  }
  drawPlayer(ctx, st, cam, view);
  if (cockpit) drawCockpit(ctx, st, cam);
  ctx.restore();
  if (view.screen === 'title') { drawHud(ctx, st, view, cam); drawTitle(ctx, view); return; }
  drawHud(ctx, st, view, cam);
  if (view.screen === 'settle') drawSettlement(ctx, st, view);
  if (view.screen === 'pause') drawPause(ctx, view);
}
