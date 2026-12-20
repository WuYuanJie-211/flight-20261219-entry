// SKYLINE EXPRESS — night debrief (v4 final).
// The lit summit approach fills the frame; the debrief panel (486 px, 38%
// of width) sits over the right of the scene: big score with the grade
// badge, three stat tiles, a five-row breakdown at 24 px, and the campaign
// ladder's top 10 at 19 px with the player row (#4) lit gold. Every number
// is engine state — score 12122 = 10480 + 395 + 202 + 145 + 900 on the
// staged flight.

import { RINGS, SHIFTS, buildLadder, countsLine } from './data.js';
import { W, txt, txtShadow, fmtTime, panel, rr } from './palette.js';

const DIM = 'rgba(220,238,255,0.75)';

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
  const x = W - 486 - 16, y = 30, w = 486, h = 740;
  panel(ctx, x, y, w, h, 16, 'rgba(7,17,34,0.94)', 'rgba(255,211,77,0.65)');
  txt(ctx, 'DELIVERY COMPLETE', x + 28, y + 34, 30, '#ffffff', 'left', 900);
  txt(ctx, SHIFTS[st.shiftIdx].name, x + 28, y + 60, 15, DIM, 'left', 800);

  // big score + grade badge
  txt(ctx, String(st.score), x + 28, y + 112, 64, '#ffd34d', 'left', 900);
  txt(ctx, 'POINTS', x + 30, y + 140, 13, DIM, 'left', 800);
  ctx.fillStyle = st.grade === 'S' ? '#ffe066' : '#51ff9e';
  ctx.beginPath(); ctx.arc(x + w - 70, y + 104, 40, 0, 7); ctx.fill();
  txt(ctx, st.grade || '—', x + w - 70, y + 106, 44, '#0a1a10', 'center', 900);
  txt(ctx, 'GRADE', x + w - 70, y + 156, 12, DIM, 'center', 800);

  // three stat tiles: SCORE / RINGS / GRADE, numerals at 36 px
  const tiles = [
    ['SCORE', String(st.score), '#ffd34d'],
    ['RINGS', `${st.ringsHit}/${RINGS.length}`, '#ffffff'],
    ['GRADE', st.grade || '—', '#ffe066'],
  ];
  tiles.forEach((t, i) => {
    const tx = x + 28 + i * 146;
    panel(ctx, tx, y + 168, 138, 76, 10, 'rgba(16,32,56,0.9)',
      i === 2 ? 'rgba(255,224,102,0.7)' : 'rgba(160,210,255,0.4)');
    txt(ctx, t[0], tx + 69, y + 188, 12, DIM, 'center', 800);
    txt(ctx, t[1], tx + 69, y + 218, i === 2 ? 44 : 36, t[2], 'center', 900);
  });

  // breakdown rows — all engine numbers at 24 px (values 26 px)
  const b = st.breakdown || { landing: st.landing, timeBonus: 0, fuelBonus: 0, cargoBonus: 0, ringScore: st.score };
  const rows = [
    ['RINGS', `${st.ringsHit}/${RINGS.length} · ${st.perfect} PERFECT`, `${b.ringScore}`],
    ['LANDING', 'PRECISION STOP', `${b.landing}`],
    ['TIME', fmtTime(st.finishTime || st.t), `+${b.timeBonus}`],
    ['FUEL LEFT', `${Math.round(st.fuel)} · ${st.podsTaken} PODS`, `+${b.fuelBonus}`],
    ['CARGO', `${st.cargo} PARCELS`, `+${b.cargoBonus}`],
  ];
  rows.forEach((r, i) => {
    const ry = y + 280 + i * 36;
    txt(ctx, r[0], x + 28, ry, 24, 'rgba(220,238,255,0.85)', 'left', 800);
    txt(ctx, r[1], x + 152, ry, 24, '#ffffff', 'left', 700);
    txt(ctx, r[2], x + w - 28, ry, 26, '#ffd34d', 'right', 900);
  });

  // campaign ladder: top 10 of 24 at 19 px, player row lit gold; a player
  // outside the top 10 takes the last slot with their true rank shown
  const ly = y + 452;
  txt(ctx, 'CAMPAIGN LADDER · 24 COURIERS — TOP 10', x + 28, ly, 19, '#ffe9b0', 'left', 900);
  const ladder = buildLadder(st.score, st.shiftIdx);
  const playerIdx = ladder.findIndex((r) => r.player);
  const top = ladder.slice(0, 10).map((r, i) => ({ ...r, rank: i + 1 }));
  if (playerIdx >= 10) top[9] = { ...ladder[playerIdx], rank: playerIdx + 1 };
  top.forEach((row, i) => {
    const ry = ly + 28 + i * 24;
    if (row.player) {
      rr(ctx, x + 16, ry - 11, w - 32, 23, 5);
      ctx.fillStyle = 'rgba(255,211,77,0.28)'; ctx.fill();
    }
    txt(ctx, `${row.rank}`, x + 46, ry, 19, row.player ? '#ffd34d' : 'rgba(220,238,255,0.65)', 'right', 800);
    txt(ctx, row.name, x + 60, ry, 19, row.player ? '#ffffff' : 'rgba(234,246,255,0.88)', 'left', row.player ? 900 : 700);
    txt(ctx, String(row.score), x + w - 28, ry, 19, row.player ? '#ffd34d' : 'rgba(234,246,255,0.88)', 'right', 800);
  });

  txt(ctx, 'ENTER NEXT SHIFT · R REFLY · ESC TITLE', x + w / 2, y + h - 24, 13, 'rgba(220,238,255,0.7)', 'center', 800);
}
