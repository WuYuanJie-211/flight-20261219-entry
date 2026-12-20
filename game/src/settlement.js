// SKYLINE EXPRESS — night debrief (v4).
// The lit summit approach fills the frame; the debrief panel (486 px, 38%
// of width) sits over the right of the scene with the big score, the flight
// breakdown and the full 24-courier campaign ladder, player row lit gold.

import { RINGS, SHIFTS, buildLadder, countsLine } from './data.js';
import { W, txt, txtShadow, fmtTime, panel, rr } from './palette.js';

export function drawDebrief(ctx, view) {
  const st = view.st;
  // scene caption on the open left of the frame
  txtShadow(ctx, 'NIGHT SUMMIT', 48, 84, 44, '#ffffff', 'left', 900);
  txtShadow(ctx, 'FINAL APPROACH · DELIVERY COMPLETE', 50, 118, 17, '#ffe9b0', 'left', 800);
  const line = countsLine();
  ctx.font = '800 15px system-ui, Arial, sans-serif';
  const tw = ctx.measureText(line).width + 28;
  panel(ctx, 48, 136, tw, 32, 9, 'rgba(8,20,40,0.72)', 'rgba(255,211,77,0.7)');
  txt(ctx, line, 62, 152, 15, '#ffd34d', 'left', 800);
  if (st.rank) {
    panel(ctx, 48, 178, 252, 36, 9, 'rgba(8,20,40,0.72)', 'rgba(81,255,158,0.6)');
    txt(ctx, `GHOST RANK ${st.rank} OF 4`, 174, 196, 16, '#b9ffd9', 'center', 900);
  }

  // debrief panel: 486 px wide (38% of frame), right side
  const x = W - 486 - 16, y = 44, w = 486, h = 712;
  panel(ctx, x, y, w, h, 16, 'rgba(7,17,34,0.92)', 'rgba(255,211,77,0.65)');
  txt(ctx, 'DELIVERY COMPLETE', x + 28, y + 30, 27, '#ffffff', 'left', 900);
  txt(ctx, SHIFTS[st.shiftIdx].name, x + 28, y + 56, 14, 'rgba(220,238,255,0.75)', 'left', 800);

  // big score + grade badge
  txt(ctx, String(st.score), x + 28, y + 104, 60, '#ffd34d', 'left', 900);
  txt(ctx, 'POINTS', x + 30, y + 136, 13, 'rgba(220,238,255,0.75)', 'left', 800);
  ctx.fillStyle = st.grade === 'S' ? '#ffe066' : '#51ff9e';
  ctx.beginPath(); ctx.arc(x + w - 66, y + 94, 38, 0, 7); ctx.fill();
  txt(ctx, st.grade || '—', x + w - 66, y + 96, 42, '#0a1a10', 'center', 900);
  txt(ctx, 'GRADE', x + w - 66, y + 142, 12, 'rgba(220,238,255,0.75)', 'center', 800);

  // breakdown rows — all engine numbers
  const b = st.breakdown || { landing: st.landing, timeBonus: 0, fuelBonus: 0, cargoBonus: 0, ringScore: st.score };
  const rows = [
    ['RINGS', `${st.ringsHit}/${RINGS.length} · ${st.perfect} PERFECT`, `${b.ringScore}`],
    ['TIME', fmtTime(st.finishTime || st.t), `+${b.timeBonus}`],
    ['FUEL LEFT', `${Math.round(st.fuel)} · ${st.podsTaken} PODS`, `+${b.fuelBonus}`],
    ['LANDING', 'PRECISION STOP', `${b.landing}`],
    ['CARGO', `${st.cargo} PARCELS`, `+${b.cargoBonus}`],
  ];
  rows.forEach((r, i) => {
    const ry = y + 168 + i * 29;
    txt(ctx, r[0], x + 28, ry, 15, 'rgba(220,238,255,0.8)', 'left', 800);
    txt(ctx, r[1], x + 170, ry, 15, '#ffffff', 'left', 800);
    txt(ctx, r[2], x + w - 28, ry, 17, '#ffd34d', 'right', 900);
  });

  // 24-courier campaign ladder
  const ly = y + 330;
  txt(ctx, 'CAMPAIGN LADDER · 24 COURIERS', x + 28, ly, 16, '#ffe9b0', 'left', 900);
  const ladder = buildLadder(st.score, st.shiftIdx);
  const rowH = 13.8;
  ladder.forEach((row, i) => {
    const ry = ly + 20 + i * rowH;
    if (row.player) {
      rr(ctx, x + 16, ry - 8, w - 32, rowH + 3, 5);
      ctx.fillStyle = 'rgba(255,211,77,0.28)'; ctx.fill();
    }
    txt(ctx, `${i + 1}`, x + 44, ry, 11.5, row.player ? '#ffd34d' : 'rgba(220,238,255,0.65)', 'right', 800);
    txt(ctx, row.name, x + 56, ry, 11.5, row.player ? '#ffffff' : 'rgba(234,246,255,0.85)', 'left', row.player ? 900 : 700);
    txt(ctx, String(row.score), x + w - 28, ry, 11.5, row.player ? '#ffd34d' : 'rgba(234,246,255,0.85)', 'right', 800);
  });

  txt(ctx, 'ENTER NEXT SHIFT · R REFLY · ESC TITLE', x + w / 2, y + h - 22, 13, 'rgba(220,238,255,0.7)', 'center', 800);
}
