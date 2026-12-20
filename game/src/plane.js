// SKYLINE EXPRESS — aircraft drawing (v4).
// One rear-chase renderer draws the player's hero plane and every rival:
// thick shaded fuselage, big glossy canopy, prop disc, wingtip lights,
// contrails and a terrain shadow. Span is a parameter, so rivals are the
// same aircraft seen smaller, never toy cut-outs.

import { clamp, shade } from './palette.js';
import { proj, groundScreenY } from './terrain.js';

export function drawPlaneShadow(ctx, cam, st, span, px) {
  // Shadow on the terrain beneath the plane, lifted into the visible ground
  // band (the true dz=0 ground line sits under the bottom HUD strip).
  const gy = groundScreenY(cam, 58);
  ctx.fillStyle = 'rgba(8,18,36,0.32)';
  ctx.beginPath();
  ctx.ellipse(px, gy - 6, span * 0.36, span * 0.05, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(8,18,36,0.18)';
  ctx.beginPath();
  ctx.ellipse(px, gy - 6, span * 0.46, span * 0.07, 0, 0, 7);
  ctx.fill();
}

export function drawContrails(ctx, x, y, span, bank, animT) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(bank);
  for (const side of [-1, 1]) {
    const tx = side * span * 0.485, ty = span * 0.045;
    const g = ctx.createLinearGradient(tx, ty, tx + side * span * 0.1, ty + span * 0.34);
    g.addColorStop(0, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = Math.max(2, span * 0.014);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + side * span * 0.05, ty + span * 0.17, tx + side * span * 0.11, ty + span * 0.34);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawChasePlane(ctx, x, y, span, bank, colors, animT, opts = {}) {
  const { body, accent, canopy } = colors;
  const s = span; // full wingspan in px
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);

  // fuselage height 0.285 x span: the slightly shorter body keeps the
  // banked cover plane's tail >= 20 px above the stat bar (y=704)
  const wingY = s * 0.02, fusW = s * 0.115, fusH = s * 0.285;

  // tail fin behind the fuselage top, kept low so the whole airframe
  // stays below the hero ring's lower rim on the cover framing
  ctx.fillStyle = shade(accent.startsWith('#') ? accent : '#20509e', 0.92);
  ctx.beginPath();
  ctx.moveTo(-fusW * 0.28, -fusH * 0.30);
  ctx.lineTo(0, -fusH * 0.54);
  ctx.lineTo(fusW * 0.28, -fusH * 0.30);
  ctx.closePath(); ctx.fill();

  // horizontal stabilisers
  ctx.fillStyle = shade(body, 0.82);
  ctx.beginPath();
  ctx.moveTo(-s * 0.20, fusH * 0.34); ctx.lineTo(-fusW * 0.4, fusH * 0.22);
  ctx.lineTo(fusW * 0.4, fusH * 0.22); ctx.lineTo(s * 0.20, fusH * 0.34);
  ctx.lineTo(s * 0.185, fusH * 0.44); ctx.lineTo(-s * 0.185, fusH * 0.44);
  ctx.closePath(); ctx.fill();

  // main wings with dihedral shading and aileron lines
  for (const side of [-1, 1]) {
    const tipX = side * s * 0.5, tipY = wingY - s * 0.035;
    const rootY = wingY + s * 0.028;
    const g = ctx.createLinearGradient(0, wingY - s * 0.05, 0, wingY + s * 0.07);
    g.addColorStop(0, shade(body, 1.12)); g.addColorStop(0.55, body); g.addColorStop(1, shade(body, 0.72));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(side * fusW * 0.32, wingY - s * 0.045);
    ctx.lineTo(tipX, tipY - s * 0.012);
    ctx.lineTo(tipX, tipY + s * 0.02);
    ctx.lineTo(side * fusW * 0.36, rootY + s * 0.045);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = shade(body, 0.6); ctx.lineWidth = Math.max(1, s * 0.004);
    ctx.beginPath();
    ctx.moveTo(side * s * 0.16, wingY + s * 0.03);
    ctx.lineTo(side * s * 0.44, tipY + s * 0.016);
    ctx.stroke();
    // accent stripe near the tip
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(side * s * 0.40, tipY - s * 0.004);
    ctx.lineTo(side * s * 0.47, tipY - s * 0.008);
    ctx.lineTo(side * s * 0.47, tipY + s * 0.016);
    ctx.lineTo(side * s * 0.40, tipY + s * 0.012);
    ctx.closePath(); ctx.fill();
    // wingtip navigation light
    ctx.fillStyle = side < 0 ? '#ff5a5a' : '#51ff9e';
    ctx.beginPath(); ctx.arc(tipX - side * s * 0.006, tipY + s * 0.004, Math.max(1.6, s * 0.008), 0, 7); ctx.fill();
  }

  // fuselage: thick shaded body, nose up-frame. Side gradient gives the
  // roundness; a clipped vertical gradient darkens the lower fuselage
  // and lifts the spine so the airframe reads 3D, never flat.
  const fg = ctx.createLinearGradient(-fusW, 0, fusW, 0);
  fg.addColorStop(0, shade(body, 0.68)); fg.addColorStop(0.32, shade(body, 1.08));
  fg.addColorStop(0.55, body); fg.addColorStop(1, shade(body, 0.62));
  const fusPath = () => {
    ctx.beginPath();
    ctx.moveTo(0, -fusH * 0.52);
    ctx.bezierCurveTo(fusW * 0.72, -fusH * 0.44, fusW * 0.86, -fusH * 0.1, fusW * 0.8, fusH * 0.2);
    ctx.bezierCurveTo(fusW * 0.72, fusH * 0.42, fusW * 0.3, fusH * 0.52, 0, fusH * 0.52);
    ctx.bezierCurveTo(-fusW * 0.3, fusH * 0.52, -fusW * 0.72, fusH * 0.42, -fusW * 0.8, fusH * 0.2);
    ctx.bezierCurveTo(-fusW * 0.86, -fusH * 0.1, -fusW * 0.72, -fusH * 0.44, 0, -fusH * 0.52);
    ctx.closePath();
  };
  ctx.fillStyle = fg;
  fusPath(); ctx.fill();
  ctx.save();
  fusPath(); ctx.clip();
  const vg = ctx.createLinearGradient(0, -fusH * 0.52, 0, fusH * 0.52);
  vg.addColorStop(0, 'rgba(255,255,255,0.22)');
  vg.addColorStop(0.38, 'rgba(255,255,255,0)');
  vg.addColorStop(0.72, 'rgba(6,16,34,0.12)');
  vg.addColorStop(1, 'rgba(6,16,34,0.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(-fusW, -fusH * 0.52, fusW * 2, fusH * 1.04);
  ctx.restore();
  // belly stripe, tapered toward the tail
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-fusW * 0.22, fusH * 0.16); ctx.lineTo(fusW * 0.22, fusH * 0.16);
  ctx.lineTo(fusW * 0.1, fusH * 0.5); ctx.lineTo(-fusW * 0.1, fusH * 0.5);
  ctx.closePath(); ctx.fill();

  // glossy canopy, sized to the fuselage with a shaded lower rim
  const cg = ctx.createRadialGradient(-fusW * 0.2, -fusH * 0.28, fusW * 0.08, 0, -fusH * 0.16, fusW * 0.7);
  cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.4, canopy); cg.addColorStop(1, shade(canopy, 0.42));
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(0, -fusH * 0.18, fusW * 0.44, fusH * 0.185, 0, 0, 7);
  ctx.fill();
  // canopy highlight gradient: bright upper-left glass falling to a
  // shaded lower rim, clipped to the canopy ellipse
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -fusH * 0.18, fusW * 0.44, fusH * 0.185, 0, 0, 7);
  ctx.clip();
  const hg = ctx.createLinearGradient(-fusW * 0.44, -fusH * 0.37, fusW * 0.24, -fusH * 0.04);
  hg.addColorStop(0, 'rgba(255,255,255,0.65)');
  hg.addColorStop(0.45, 'rgba(255,255,255,0.10)');
  hg.addColorStop(1, 'rgba(6,16,34,0.30)');
  ctx.fillStyle = hg;
  ctx.fillRect(-fusW * 0.44, -fusH * 0.37, fusW * 0.88, fusH * 0.37);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(0, -fusH * 0.18, fusW * 0.44, fusH * 0.185, 0, 0, 7);
  ctx.strokeStyle = shade(body, 0.5); ctx.lineWidth = Math.max(1.2, s * 0.005);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath(); ctx.ellipse(-fusW * 0.17, -fusH * 0.26, fusW * 0.13, fusH * 0.055, -0.4, 0, 7); ctx.fill();
  // spine highlight down the fuselage
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(1.4, s * 0.006);
  ctx.beginPath(); ctx.moveTo(0, -fusH * 0.44); ctx.lineTo(0, fusH * 0.3); ctx.stroke();

  // prop disc at the nose: blurred ellipse + two blade arcs, flattened and
  // seated on the nose so the disc's top edge stays at least 12 px below
  // the hero ring's lower rim on the cover framing
  const propY = -fusH * 0.515;
  ctx.fillStyle = 'rgba(240,246,255,0.20)';
  ctx.beginPath(); ctx.ellipse(0, propY, s * 0.115, s * 0.010, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,60,0.55)'; ctx.lineWidth = Math.max(1.4, s * 0.007);
  const pa = animT * 26;
  for (let b = 0; b < 2; b++) {
    const ang = pa + b * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * -s * 0.11, propY + Math.sin(ang) * s * 0.008);
    ctx.lineTo(Math.cos(ang) * s * 0.11, propY - Math.sin(ang) * s * 0.008);
    ctx.stroke();
  }
  ctx.fillStyle = shade(body, 0.5);
  ctx.beginPath(); ctx.ellipse(0, propY, fusW * 0.3, s * 0.010, 0, 0, 7); ctx.fill();

  ctx.restore();
  if (opts.contrails) drawContrails(ctx, x, y, span, bank, animT);
}

// Rival ghosts: true engine positions on their offset lanes, drawn with the
// same chase renderer at distance scale. The one in-world tag per rival
// carries its live engine delta on a navy pill at 22 px, parked off the
// outer wingtip and clamped clear of the side tapes and frame edges.
export function drawRivalPlane(ctx, cam, rival, rs, pos, animT, delta) {
  const p = proj(cam, rs, pos.du, pos.v);
  if (p.dz < 12 || p.dz > 1500) return false;
  const span = clamp(560 * p.k * 0.32, 26, 262);
  const bank = Math.sin(rs * 0.004 + rival.lane) * 0.14;
  drawChasePlane(ctx, p.x, p.y, span, bank,
    { body: rival.color, accent: rival.accent, canopy: rival.canopy }, animT, { contrails: span > 90 });
  if (span > 54) {
    const label = `${rival.name} ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}s`;
    ctx.font = '800 22px system-ui, Arial, sans-serif';
    const tw = ctx.measureText(label).width + 30, th = 36;
    const side = p.x < 640 ? -1 : 1;
    let txp = p.x + side * (span * 0.34 + tw * 0.30);
    const typ = p.y - span * 0.16;
    txp = clamp(txp, 102 + tw / 2, 1280 - 102 - tw / 2);
    // left-side tags stay below the cover title lockup (facts pill
    // bottom y=264, tag half-height 18 -> centre >= 288 keeps a 6 px gap)
    const cy = clamp(typ, side < 0 ? 288 : 120, 664);
    ctx.beginPath();
    ctx.roundRect(txp - tw / 2, cy - th / 2, tw, th, 9);
    ctx.fillStyle = 'rgba(7,17,34,0.92)'; ctx.fill();
    ctx.strokeStyle = rival.color; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, txp, cy + 1);
  }
  return true;
}
