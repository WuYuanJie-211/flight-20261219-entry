// SKYLINE EXPRESS — weather and light (v4).
// Sun and moon per beat, three cloud layers, storm rain streaks and a
// lightning bolt that lights the dusk coast. Rain and gust strength come
// from the engine weather table; nothing here invents numbers.

import { W, BEATS, hash } from './palette.js';

export function drawSunMoon(ctx, beat, cam) {
  if (beat === 'dawn') {
    const x = 300, y = cam.horizon - 46, r = 34;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r * 4.2);
    g.addColorStop(0, 'rgba(255,224,160,0.95)'); g.addColorStop(0.3, 'rgba(255,190,110,0.5)');
    g.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 4.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff7dd'; ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, 7); ctx.fill();
  } else if (beat === 'midday') {
    const x = 1085, y = 72, r = 27;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r * 3.4);
    g.addColorStop(0, 'rgba(255,246,200,0.95)'); g.addColorStop(0.35, 'rgba(255,230,150,0.45)');
    g.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6cf'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  } else if (beat === 'dusk') {
    const x = 1050, y = cam.horizon - 30, r = 40;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r * 4.4);
    g.addColorStop(0, 'rgba(255,180,100,0.9)'); g.addColorStop(0.3, 'rgba(240,120,60,0.45)');
    g.addColorStop(1, 'rgba(240,120,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 4.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb37a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  } else { // night moon with halo and craters, clear of the debrief panel
    const x = 700, y = 150, r = 26;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r * 3.6);
    g.addColorStop(0, 'rgba(200,224,255,0.55)'); g.addColorStop(1, 'rgba(200,224,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.6, 0, 7); ctx.fill();
    ctx.fillStyle = '#eef4ff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9d6ea';
    ctx.beginPath(); ctx.arc(x - 8, y - 4, 5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 7, y + 8, 3.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 3, y - 11, 2.6, 0, 7); ctx.fill();
  }
}

export function drawCloudLayers(ctx, st, cam, animT, beat) {
  const B = BEATS[beat];
  const layers = [
    { n: 5, yBase: 40, yVar: 60, wMin: 150, wVar: 190, par: 0.006, alpha: 0.75 },
    { n: 6, yBase: 110, yVar: 90, wMin: 100, wVar: 150, par: 0.014, alpha: 0.9 },
    { n: 4, yBase: 210, yVar: 70, wMin: 80, wVar: 110, par: 0.03, alpha: 1 },
  ];
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li];
    for (let i = 0; i < L.n; i++) {
      const seed = li * 17 + i * 3;
      const cx = ((hash(seed + 1) * 1560 - st.s * L.par - animT * (2 + li * 2)) % 1560 + 1560) % 1560 - 140;
      const cy = L.yBase + hash(seed + 2) * L.yVar;
      const cw = L.wMin + hash(seed + 3) * L.wVar;
      ctx.globalAlpha = L.alpha;
      ctx.fillStyle = B.cloud;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, cw * 0.15, 0, 0, 7);
      ctx.ellipse(cx - cw * 0.28, cy + 5, cw * 0.3, cw * 0.11, 0, 0, 7);
      ctx.ellipse(cx + cw * 0.3, cy + 4, cw * 0.32, cw * 0.12, 0, 0, 7);
      ctx.ellipse(cx + cw * 0.05, cy - cw * 0.07, cw * 0.26, cw * 0.1, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = B.cloudShade;
      ctx.beginPath(); ctx.ellipse(cx, cy + cw * 0.11, cw * 0.42, cw * 0.07, 0, 0, 7); ctx.fill();
      if (beat === 'dawn' || beat === 'dusk') {
        ctx.fillStyle = beat === 'dawn' ? 'rgba(255,190,120,0.5)' : 'rgba(255,150,90,0.4)';
        ctx.beginPath(); ctx.ellipse(cx, cy + cw * 0.13, cw * 0.4, cw * 0.045, 0, 0, 7); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  // heavy storm deck on the dusk beat
  if (beat === 'dusk') {
    ctx.fillStyle = 'rgba(38,30,58,0.55)';
    ctx.beginPath();
    ctx.ellipse(300, 60, 360, 52, 0, 0, 7);
    ctx.ellipse(760, 38, 420, 60, 0, 0, 7);
    ctx.ellipse(1150, 70, 320, 48, 0, 0, 7);
    ctx.fill();
  }
}

// Lightning: a branched bolt from the storm deck plus a sky flash whose
// strength follows a deterministic strike cycle on engine time.
export function drawLightning(ctx, st, cam) {
  const cycle = (st.t * 0.16) % 1;
  const flash = cycle > 0.9 ? 1 : cycle > 0.84 ? 0.45 : 0.12;
  if (flash > 0.13) {
    ctx.fillStyle = `rgba(210,225,255,${flash * 0.16})`;
    ctx.fillRect(0, 0, W, cam.horizon + 60);
  }
  const bx = 940 + Math.sin(Math.floor(st.t * 0.16) * 7.3) * 90;
  ctx.strokeStyle = `rgba(230,240,255,${0.35 + flash * 0.65})`;
  ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bx, 96);
  ctx.lineTo(bx - 22, 168); ctx.lineTo(bx + 8, 176); ctx.lineTo(bx - 30, 262);
  ctx.lineTo(bx - 4, 268); ctx.lineTo(bx - 38, cam.horizon + 6);
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(bx + 8, 176); ctx.lineTo(bx + 44, 226); ctx.lineTo(bx + 30, 232); ctx.lineTo(bx + 62, 286);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx - 30, 262); ctx.lineTo(bx - 72, 302);
  ctx.stroke();
  // lit coast patch under the strike
  const g = ctx.createRadialGradient(bx - 30, cam.horizon + 30, 6, bx - 30, cam.horizon + 30, 190);
  g.addColorStop(0, `rgba(200,220,255,${flash * 0.35})`); g.addColorStop(1, 'rgba(200,220,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(bx - 230, cam.horizon - 60, 400, 220);
}

// Rain streaks across the whole view (chase view) — slanted by the wind.
export function drawRain(ctx, st, wind) {
  if (!st.weather.rain) return;
  ctx.strokeStyle = 'rgba(200,225,255,0.5)';
  ctx.lineWidth = 1.6;
  const slant = wind * 1.6;
  ctx.beginPath();
  for (let i = 0; i < 110; i++) {
    const rx = (hash(i * 3.1) * 1400 + st.t * 260 * (0.5 + hash(i))) % 1400 - 60;
    const ry = (hash(i * 7.7) * 840 + st.t * 620 * (0.7 + hash(i * 2))) % 840 - 20;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + slant, ry + 26);
  }
  ctx.stroke();
}

// Rain running on the cockpit canopy: short beads and streaks on the glass.
export function drawCanopyRain(ctx, st, wind, glass) {
  if (!st.weather.rain) return;
  ctx.strokeStyle = 'rgba(210,232,255,0.65)';
  ctx.lineWidth = 1.7;
  for (let i = 0; i < 70; i++) {
    const rx = glass.x + hash(i * 4.3) * glass.w;
    const drift = (st.t * (30 + hash(i) * 60) + hash(i * 9) * 500) % (glass.h + 60);
    const ry = glass.y + drift - 30;
    if (ry < glass.y || ry > glass.y + glass.h) continue;
    const len = 12 + hash(i * 6) * 26;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + wind * 0.5, ry + len);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220,238,255,0.8)';
    ctx.beginPath(); ctx.arc(rx + wind * 0.5, ry + len, 1.9, 0, 7); ctx.fill();
  }
}
