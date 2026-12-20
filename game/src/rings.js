// SKYLINE EXPRESS — ring gates, fuel pods and hit sparks (v4).
// The next gate is a thin glowing gold torus on the nose line with its
// aperture fully open; the number rides a small pennant beside the ring,
// never a badge on the plane. Passed gates turn green, misses grey out.

import { RINGS, PODS } from './data.js';
import { CRUISE, clamp, txt } from './palette.js';
import { proj } from './terrain.js';

export function ringScreenPos(cam, ring) {
  return proj(cam, ring.s, ring.du, CRUISE + ring.dv);
}

export function drawRingGate(ctx, cam, ring, state, isNext, animT) {
  const p = ringScreenPos(cam, ring);
  // a gate at/behind the camera plane (dz < 12) is passed, not drawn —
  // projecting it would paint a giant torus over the hero gate. Pending
  // gates beyond the next-but-one (dz > 460) stay off-frame so the hero
  // aperture reads clean with a single depth ring inside it.
  if (p.dz < 12 || p.dz > 1700) return;
  if (!isNext && state === 0 && p.dz > 460) return;
  const R = Math.max(7, ring.r * p.k);
  if (p.x < -R - 60 || p.x > 1280 + R + 60) return;

  let core = '#ffd34d', glow = 'rgba(255,190,60,0.5)', width = Math.max(2.4, R * 0.075);
  if (state === 1 || state === 2) { core = '#51ff9e'; glow = 'rgba(81,255,158,0.35)'; width = Math.max(2, R * 0.06); }
  else if (state === -1) { core = 'rgba(170,180,195,0.55)'; glow = 'rgba(170,180,195,0.12)'; width = Math.max(1.6, R * 0.045); }
  else if (!isNext) { core = '#7fd8ff'; glow = 'rgba(127,216,255,0.3)'; width = Math.max(1.8, R * 0.055); }

  const pulse = isNext ? 1 + Math.sin(animT * 4) * 0.03 : 1;
  // outer glow halo, then the thin torus itself — aperture stays open
  ctx.strokeStyle = glow; ctx.lineWidth = width * 2.6;
  ctx.beginPath(); ctx.arc(p.x, p.y, R * pulse, 0, 7); ctx.stroke();
  ctx.strokeStyle = core; ctx.lineWidth = width;
  ctx.beginPath(); ctx.arc(p.x, p.y, R * pulse, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, width * 0.32);
  ctx.beginPath(); ctx.arc(p.x, p.y, R * pulse - width * 0.4, 0, 7); ctx.stroke();
  // four tick studs on the torus
  ctx.fillStyle = core;
  for (let q = 0; q < 4; q++) {
    const a = q * Math.PI / 2 + 0.4;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(a) * R * pulse, p.y + Math.sin(a) * R * pulse, Math.max(1.6, width * 0.55), 0, 7);
    ctx.fill();
  }
  if (state === 2) { // perfect: small star at the top stud
    ctx.fillStyle = '#ffffff';
    txt(ctx, '★', p.x, p.y - R * pulse - width, Math.max(10, R * 0.22), '#ffffff', 'center', 800);
  }
  // pennant number beside the ring, clear of the aperture and the nose line
  if (R > 26) {
    const px = p.x + R * 0.78, py = p.y - R * 0.72;
    ctx.strokeStyle = core; ctx.lineWidth = Math.max(1.4, width * 0.4);
    ctx.beginPath(); ctx.moveTo(p.x + R * 0.6, p.y - R * 0.55); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = isNext ? '#ffb52e' : 'rgba(20,40,70,0.85)';
    ctx.beginPath();
    ctx.moveTo(px, py - R * 0.16); ctx.lineTo(px + R * 0.52, py); ctx.lineTo(px, py + R * 0.16);
    ctx.closePath(); ctx.fill();
    txt(ctx, String(ring.n), px + R * 0.14, py + 1, Math.max(11, R * 0.24),
      isNext ? '#3a2403' : '#ffffff', 'center', 900);
  }
}

export function drawRings(ctx, st, cam, animT) {
  // far gates first so the hero gate overdraws cleanly
  const order = RINGS.map((r, i) => i).sort((a, b) => RINGS[b].s - RINGS[a].s);
  for (const i of order) {
    drawRingGate(ctx, cam, RINGS[i], st.ringState[i], i === st.nextRing, animT);
  }
}

export function drawFuelPods(ctx, st, cam, animT) {
  for (let i = 0; i < PODS.length; i++) {
    if (st.podState[i]) continue;
    const pod = PODS[i];
    const p = proj(cam, pod.s, pod.du, CRUISE + pod.dv + Math.sin(animT * 2 + i) * 1.5);
    if (p.dz < 8 || p.dz > 1100) continue;
    const w = clamp(16 * p.k * 0.32, 4, 34), h = w * 1.35;
    ctx.fillStyle = 'rgba(81,255,158,0.25)';
    ctx.beginPath(); ctx.arc(p.x, p.y, w * 1.15, 0, 7); ctx.fill();
    ctx.fillStyle = '#1e8449';
    ctx.fillRect(p.x - w / 2, p.y - h / 2, w, h);
    ctx.fillStyle = '#51ff9e';
    ctx.fillRect(p.x - w * 0.14, p.y - h * 0.34, w * 0.28, h * 0.68);
    ctx.fillRect(p.x - w * 0.34, p.y - h * 0.14, w * 0.68, h * 0.28);
    if (w > 15) txt(ctx, `+${pod.fuel}`, p.x, p.y - h * 0.85, Math.max(10, w * 0.6), '#b9ffd9', 'center', 800);
  }
}

// Spark burst on the most recent ring hit, aged from engine event time.
export function drawSparkBurst(ctx, st, cam) {
  const ev = [...st.events].reverse().find(e => e.kind === 'RING' || e.kind === 'PERFECT');
  if (!ev) return;
  const age = st.t - ev.at;
  if (age < 0 || age > 0.9) return;
  const idx = Math.min(st.ringsHit - 1, RINGS.length - 1);
  if (idx < 0) return;
  const p = ringScreenPos(cam, RINGS[Math.max(0, st.nextRing - 1)]);
  // cap the burst radius (the just-passed ring projects huge at dz~0)
  // and fade it with age so it reads as a celebration halo, not clutter
  const R = Math.min(120, Math.max(10, RINGS[Math.max(0, st.nextRing - 1)].r * p.k));
  ctx.save();
  ctx.globalAlpha = 0.85 * (1 - age / 0.9);
  ctx.strokeStyle = ev.kind === 'PERFECT' ? '#ffe066' : '#7fd8ff';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + age * 2;
    const r0 = R * (0.7 + age * 0.9), r1 = r0 + 14 + age * 22;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0);
    ctx.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.restore();
}
