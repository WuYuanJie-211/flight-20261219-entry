// SKYLINE EXPRESS — palette and drawing helpers (v4).
// Four time-of-day beats share one route: dawn coast, midday snow ridge,
// dusk storm coast, night summit. Every module reads colours from here.

import { SEGMENTS } from './data.js';

export const W = 1280, H = 800;
export const CRUISE = 55; // metres above terrain on the racing line (engine CRUISE_ABOVE)

export const BEATS = {
  dawn: {
    sky: ['#274b8f', '#7d9fd6', '#f7b267', '#ffd9a0'],
    farRidge: '#5f74a8', nearRidge: '#46598c', snow: 'rgba(255,244,230,0.9)',
    ground: ['#5d9b4e', '#6fae57', '#87b95e', '#4f8a44', '#a8b95e'],
    sea: '#2e6ea8', seaGlint: '#ffd9a0',
    cloud: 'rgba(255,226,196,0.95)', cloudShade: 'rgba(120,110,160,0.35)',
    ink: '#10233f', lit: false,
  },
  midday: {
    sky: ['#2f7fd0', '#7fc2f2', '#cdeafd', '#eef9ff'],
    farRidge: '#9db9d6', nearRidge: '#7fa5c9', snow: 'rgba(255,255,255,0.98)',
    ground: ['#eef4fa', '#dfe9f2', '#8fbf6a', '#c9b06a', '#a8c686'],
    sea: '#3a86c4', seaGlint: '#ffffff',
    cloud: 'rgba(255,255,255,0.95)', cloudShade: 'rgba(160,190,220,0.35)',
    ink: '#10233f', lit: false,
  },
  dusk: {
    sky: ['#2b2a4a', '#6b4a7a', '#c65d3b', '#f2a65a'],
    farRidge: '#4a3a5e', nearRidge: '#382c4a', snow: 'rgba(255,214,190,0.85)',
    ground: ['#4a6b52', '#3e5f49', '#5d7a52', '#33503e', '#6b7a4a'],
    sea: '#274b6e', seaGlint: '#ffb37a',
    cloud: 'rgba(70,58,96,0.92)', cloudShade: 'rgba(30,24,48,0.5)',
    ink: '#14102a', lit: true,
  },
  night: {
    sky: ['#050b1e', '#0d1b3a', '#1b2f57', '#2a4470'],
    farRidge: '#16263f', nearRidge: '#0f1c30', snow: 'rgba(200,220,255,0.8)',
    ground: ['#1c2f42', '#22384c', '#182a3c', '#263e54', '#1a3044'],
    sea: '#0d2440', seaGlint: '#9fd0ff',
    cloud: 'rgba(24,36,60,0.85)', cloudShade: 'rgba(6,10,22,0.6)',
    ink: '#dbeafe', lit: true,
  },
};

export function beatName(st) {
  for (const seg of SEGMENTS) if (st.s >= seg.from && st.s < seg.to) return seg.beat;
  return 'night';
}
export function segIndex(s) {
  for (let i = 0; i < SEGMENTS.length; i++) if (s < SEGMENTS[i].to) return i;
  return SEGMENTS.length - 1;
}

// ---------- small helpers ----------
export function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export function txt(ctx, s, x, y, size, color, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, Arial, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
export function txtShadow(ctx, s, x, y, size, color, align = 'left', weight = 800) {
  txt(ctx, s, x + 2, y + 2, size, 'rgba(4,10,24,0.55)', align, weight);
  txt(ctx, s, x, y, size, color, align, weight);
}
export function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
  return `rgb(${r},${g},${b})`;
}
export function panel(ctx, x, y, w, h, r, fill, stroke) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}
