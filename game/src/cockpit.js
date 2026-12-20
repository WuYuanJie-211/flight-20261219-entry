// SKYLINE EXPRESS — cockpit interior (v4).
// A framed glasshouse: side pillars, top brow, a lit six-gauge panel and a
// centre stick. Rain runs on the canopy glass; the gust chip reads the
// engine wind model, so the storm shot shows real simulation state.

import { RINGS } from './data.js';
import { W, H, clamp, txt, panel, rr, fmtTime } from './palette.js';
import { altitude, heading, windAt } from './engine.js';
import { drawCanopyRain } from './weather.js';
import { drawCompassTape, drawMinimap, drawMissionBanner, drawEventToast } from './hud.js';

function gauge(ctx, x, y, r, label, frac, bigText, color, unit = '') {
  ctx.fillStyle = '#0b1526';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,255,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(220,238,255,0.5)'; ctx.lineWidth = 1.4;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i * Math.PI * 1.5 / 10;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#eaf6ff'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
  txt(ctx, label, x, y + r * 0.55, 19, 'rgba(220,238,255,0.9)', 'center', 800);
  txt(ctx, bigText, x, y + r + 22, 36, '#ffffff', 'center', 900);
  if (unit) {
    ctx.font = '900 36px system-ui, Arial, sans-serif';
    const nw = ctx.measureText(bigText).width;
    txt(ctx, unit, x + nw / 2 + 7, y + r + 27, 19, 'rgba(220,238,255,0.75)', 'left', 800);
  }
}

function attitudeBall(ctx, x, y, r, st) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-st.roll * 0.55);
  const off = clamp(st.pitch * 60, -r * 0.6, r * 0.6);
  ctx.fillStyle = '#3a86d4'; ctx.fillRect(-r, -r + off, r * 2, r);
  ctx.fillStyle = '#8a5a3b'; ctx.fillRect(-r, off, r * 2, r);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r, off - 1.4, r * 2, 2.8);
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,210,255,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.18, y);
  ctx.moveTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
  txt(ctx, 'ATTITUDE', x, y + r + 22, 19, '#ffffff', 'center', 900);
}

export function drawCockpit(ctx, view) {
  const st = view.st;
  const wind = windAt(st);
  const gustKt = Math.round(Math.abs(wind) * 1.94);

  // glass area first: rain runs on the canopy
  drawCanopyRain(ctx, st, wind, { x: 96, y: 58, w: W - 192, h: 480 });

  // pillars and brow
  const frame = '#101c30';
  ctx.fillStyle = frame;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(118, 0); ctx.lineTo(88, 560); ctx.lineTo(0, 620);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W - 118, 0); ctx.lineTo(W - 88, 560); ctx.lineTo(W, 620);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, 52);
  ctx.fillStyle = 'rgba(160,210,255,0.35)';
  for (let x = 140; x < W - 120; x += 90) { ctx.beginPath(); ctx.arc(x, 26, 3.4, 0, 7); ctx.fill(); }
  txt(ctx, 'SKYLINE EXPRESS · COCKPIT', 1062, 26, 19, 'rgba(220,238,255,0.9)', 'center', 800);

  // angled canopy struts: 17 px dark A-pillars running from the upper
  // corners down to the instrument hood, clear of every gauge
  ctx.lineCap = 'round';
  for (const [x0, x1] of [[120, 302], [W - 120, W - 302]]) {
    ctx.strokeStyle = '#0c1728'; ctx.lineWidth = 17;
    ctx.beginPath(); ctx.moveTo(x0, 50); ctx.lineTo(x1, 556); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,210,255,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0 + (x1 > x0 ? 9 : -9), 56); ctx.lineTo(x1 + (x1 > x0 ? 9 : -9), 548); ctx.stroke();
  }

  // gunsight diamond on the nose line
  ctx.strokeStyle = 'rgba(255,211,77,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(640, 300); ctx.lineTo(664, 324); ctx.lineTo(640, 348); ctx.lineTo(616, 324);
  ctx.closePath(); ctx.stroke();
  ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(640, 324, 3, 0, 7); ctx.fill();

  // instrument panel
  const py = 548;
  const g = ctx.createLinearGradient(0, py, 0, H);
  g.addColorStop(0, '#16263f'); g.addColorStop(0.12, '#0e1a2e'); g.addColorStop(1, '#081222');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, py + 40);
  ctx.quadraticCurveTo(640, py - 26, W, py + 40);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,255,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, py + 40); ctx.quadraticCurveTo(640, py - 26, W, py + 40); ctx.stroke();

  // warning lamps
  const lamps = [
    ['GUST', gustKt > 14, '#ffb37a'],
    ['RAIN', !!st.weather.rain, '#7fd8ff'],
    ['RING', st.events.length > 0 && st.t - st.events[st.events.length - 1].at < 1.2, '#51ff9e'],
    ['FUEL', st.fuel < 24, '#ff5a5a'],
  ];
  lamps.forEach((l, i) => {
    const x = 470 + i * 118, y = py + 34;
    panel(ctx, x - 52, y - 17, 104, 34, 8, l[1] ? 'rgba(60,40,10,0.9)' : 'rgba(20,32,52,0.9)', l[1] ? l[2] : 'rgba(160,210,255,0.3)');
    txt(ctx, l[0], x, y, 19, l[1] ? l[2] : 'rgba(220,238,255,0.45)', 'center', 900);
  });

  // six lit gauges: 19 px dial labels, 36 px numerals under each dial
  const gy = py + 116, r = 50;
  attitudeBall(ctx, 150, gy, r, st);
  gauge(ctx, 330, gy, r, 'SPD', st.speed * 3.6 / 460, `${Math.round(st.speed * 3.6)}`, '#7fd8ff', 'KM/H');
  gauge(ctx, 510, gy, r, 'ALT', altitude(st) / 1600, `${Math.round(altitude(st))}`, '#ffd34d', 'M');
  gauge(ctx, 690, gy, r, 'HDG', heading(st) / 360, `${String(heading(st)).padStart(3, '0')}°`, '#b9ffd9');
  gauge(ctx, 870, gy, r, 'FUEL', st.fuel / 124, `${Math.round(st.fuel)}`, st.fuel < 24 ? '#ff5a5a' : '#51ff9e');
  const vario = Math.round(st.vv);
  gauge(ctx, 1050, gy, r, 'VARIO', 0.5 + clamp(st.vv / 40, -0.5, 0.5), `${vario > 0 ? '+' : ''}${vario}`, '#ffb37a', 'M/S');

  // digital strip under the gauges: SCORE numeral at 36 px
  txt(ctx, 'SCORE', 60, py + 230, 19, 'rgba(220,238,255,0.8)', 'left', 800);
  txt(ctx, `${st.score}`, 142, py + 230, 36, '#ffffff', 'left', 900);
  txt(ctx, `RINGS ${st.ringsHit}/${RINGS.length}`, 380, py + 230, 20, '#ffd34d', 'center', 900);
  txt(ctx, `TIME ${fmtTime(st.t)}`, 900, py + 230, 20, '#eaf6ff', 'center', 900);
  txt(ctx, `GUST ${gustKt} KT`, 1110, py + 230, 20, gustKt > 14 ? '#ffb37a' : '#b9ffd9', 'center', 900);

  // centre stick and throttle quadrant
  ctx.strokeStyle = '#050b16'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(640, H + 6); ctx.lineTo(640 + st.roll * 34, py + 168); ctx.stroke();
  ctx.strokeStyle = '#24344e'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(640, H + 6); ctx.lineTo(640 + st.roll * 34, py + 168); ctx.stroke();
  ctx.fillStyle = '#101c30';
  rr(ctx, 640 + st.roll * 34 - 15, py + 138, 30, 40, 9); ctx.fill();
  ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(640 + st.roll * 34, py + 148, 5, 0, 7); ctx.fill();
  panel(ctx, 1148, py + 148, 110, 34, 8, 'rgba(20,32,52,0.9)', 'rgba(160,210,255,0.35)');
  txt(ctx, `THR ${Math.round(st.throttle * 100)}%`, 1203, py + 165, 19, '#ffffff', 'center', 900);

  // shared HUD furniture that still belongs in the glasshouse
  drawCompassTape(ctx, st);
  drawMissionBanner(ctx, st);
  drawMinimap(ctx, st);
  drawEventToast(ctx, st);
  // gust state chip, top-left of the glass below the mission banner,
  // clear of the left canopy strut
  panel(ctx, 160, 104, 310, 40, 9, 'rgba(8,20,40,0.72)', gustKt > 14 ? '#ffb37a' : 'rgba(160,210,255,0.5)');
  txt(ctx, `WIND ${wind >= 0 ? '+' : ''}${Math.round(wind * 1.94)} KT · GUST ${gustKt} KT`, 315, 124, 19,
    gustKt > 14 ? '#ffb37a' : '#eaf6ff', 'center', 900);
}
