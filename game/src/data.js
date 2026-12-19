// SKYLINE EXPRESS — world data. Every count printed on screen comes from these arrays.

export const ROUTE_LENGTH = 8200; // metres, valley airstrip to summit platform

export const SEGMENTS = [
  { name: 'VALLEY FLOOR', from: 0, to: 2000, ground: '#69b455', groundAlt: '#5aa347', sky: '#8fd0f7' },
  { name: 'RIDGE CLIMB', from: 2000, to: 4500, ground: '#8cab72', groundAlt: '#7d9b62', sky: '#93c9f2' },
  { name: 'CANYON THREAD', from: 4500, to: 6500, ground: '#c98a4b', groundAlt: '#b97a3e', sky: '#a5d3f5' },
  { name: 'SUMMIT APPROACH', from: 6500, to: 8200, ground: '#dfe9f2', groundAlt: '#ccdbe8', sky: '#b7dcf7' },
];

// Route centreline: lateral offset (m, +right) and terrain height (m) as smooth
// functions of distance along the route. The spline bends through the canyon.
export function routeX(s) {
  return 120 * Math.sin(s * 0.00055) + 60 * Math.sin(s * 0.0016 + 1.3) + 26 * Math.sin(s * 0.0042);
}
export function terrainH(s) {
  const valley = 60 + 14 * Math.sin(s * 0.0011);
  const ridge = 60 + 640 * smooth((s - 2000) / 2500) + 40 * Math.sin(s * 0.002);
  const canyon = 700 + 90 * Math.sin(s * 0.0018 + 0.6);
  const summit = 790 + 260 * smooth((s - 6500) / 1700);
  if (s < 2000) return valley;
  if (s < 4500) return ridge;
  if (s < 6500) return canyon;
  return summit;
}
function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

// 24 numbered rings, 6 per segment, cyan -> magenta along the route.
export const RINGS = [];
for (let i = 0; i < 24; i++) {
  const s = 420 + i * 318;
  RINGS.push({
    n: i + 1,
    s,
    du: 34 * Math.sin(i * 1.7 + 0.4),       // lateral offset from centreline
    dv: 26 * Math.cos(i * 1.3),             // height above cruise line
    r: 30 - Math.floor(i / 6) * 3,          // tighter rings later
    hue: 185 + i * 5.2,                     // cyan 185 -> magenta ~305
  });
}

// 12 fuel pods floating just off the racing line.
export const PODS = [];
for (let i = 0; i < 12; i++) {
  PODS.push({ s: 700 + i * 640, du: (i % 2 ? -30 : 30), dv: 10 * Math.sin(i * 2.1), fuel: 9 });
}

// 48 named landmarks beside the route: turbines, pylons, masts, containers...
const LANDMARK_KINDS = ['turbine', 'pylon', 'mast', 'containers', 'spire', 'lighthouse',
  'barn', 'silo', 'crane', 'watertower', 'bridge', 'windmill'];
const LANDMARK_NAMES = ['Kite', 'Bravo', 'Cinder', 'Dune', 'Ember', 'Flint', 'Gale', 'Harbor',
  'Iris', 'Juniper', 'Kestrel', 'Larch', 'Mesa', 'North', 'Onyx', 'Pine', 'Quartz', 'Ridge',
  'Sable', 'Tern', 'Umber', 'Vale', 'Wren', 'Yarrow', 'Zephyr', 'Alder', 'Basalt', 'Copper',
  'Drift', 'Elk', 'Fable', 'Granite', 'Heron', 'Indigo', 'Jasper', 'Kelp', 'Lumen', 'Marlin',
  'Nimbus', 'Opal', 'Pumice', 'Quill', 'Raven', 'Sorrel', 'Topaz', 'Ursula', 'Vesper', 'Willow'];
export const LANDMARKS = LANDMARK_NAMES.map((name, i) => ({
  name,
  kind: LANDMARK_KINDS[i % LANDMARK_KINDS.length],
  s: 260 + i * 164,
  side: i % 2 ? 1 : -1,
  dist: 90 + (i * 37) % 150,
  h: 26 + (i * 13) % 40,
}));

// Ridge-climb mid-ground cluster: a water tower, a pylon row, a container
// stack and a windsock close beside the racing line, so the climb reads as
// built country rather than bare slope.
LANDMARKS.push(
  { name: 'Tarn', kind: 'watertower', s: 3480, side: -1, dist: 95, h: 54 },
  { name: 'Ursa', kind: 'pylon', s: 3640, side: 1, dist: 105, h: 60 },
  { name: 'Vega', kind: 'pylon', s: 3790, side: 1, dist: 132, h: 56 },
  { name: 'Wisp', kind: 'containers', s: 3930, side: -1, dist: 100, h: 30 },
  { name: 'Xenon', kind: 'windsock', s: 4090, side: 1, dist: 92, h: 36 },
);

// Canyon Thread set pieces: the gorge is built country, not bare rock. A
// river bend on the canyon floor, a cliffside radio tower, a suspension
// bridge spanning the gorge and a rock arch over the racing line give the
// canyon segment four unmistakable structures at thumbnail size.
LANDMARKS.push(
  { name: 'Silt River', kind: 'river', s: 5560, side: -1, dist: 70, h: 20 },
  { name: 'Echo Radio', kind: 'radiotower', s: 5780, side: -1, dist: 145, h: 78 },
  { name: 'Silt Bridge', kind: 'suspension', s: 5900, side: 0, dist: 0, h: 85 },
  { name: 'Needle Arch', kind: 'arch', s: 6250, side: 0, dist: 0, h: 95 },
);

// 6 flyable aircraft with different speed / agility / tank.
export const AIRCRAFT = [
  { name: 'MULE-3 STOL', top: 92, agility: 1.0, tank: 100, color: '#f4b63f', accent: '#20509e' },
  { name: 'KESTREL GT', top: 112, agility: 1.25, tank: 82, color: '#e4572e', accent: '#ffffff' },
  { name: 'PELICAN HAULER', top: 84, agility: 0.85, tank: 124, color: '#3fa7d6', accent: '#f2f2f2' },
  { name: 'VIPER SCOUT', top: 124, agility: 1.45, tank: 68, color: '#7bc950', accent: '#1d3557' },
  { name: 'ORCA FREIGHT', top: 98, agility: 0.95, tank: 112, color: '#f1faee', accent: '#e63946' },
  { name: 'FALCON-9X', top: 118, agility: 1.35, tank: 76, color: '#ffd60a', accent: '#3a0ca3' },
];

// 4 weathers. All stay bright; wind pushes the plane sideways.
export const WEATHERS = [
  { name: 'CLEAR SKIES', wind: 0, gust: 0, rain: 0, tint: '#8fd0f7', sun: 1 },
  { name: 'CROSSWIND', wind: 7, gust: 5, rain: 0, tint: '#93c9f2', sun: 0.95 },
  { name: 'GOLDEN HOUR', wind: 3, gust: 2, rain: 0, tint: '#f7c98b', sun: 0.9 },
  { name: 'BRIGHT SQUALL', wind: -9, gust: 8, rain: 1, tint: '#a8c6e0', sun: 0.8 },
];

// 12-shift campaign ladder: weather + delivery window + wind grow per shift.
export const SHIFTS = [
  { name: 'SHIFT 01 · FIRST POST', weather: 0, window: 150, cargo: 4 },
  { name: 'SHIFT 02 · MORNING RUN', weather: 0, window: 140, cargo: 4 },
  { name: 'SHIFT 03 · VALLEY BREEZE', weather: 1, window: 140, cargo: 4 },
  { name: 'SHIFT 04 · RIDGE LETTERS', weather: 1, window: 132, cargo: 4 },
  { name: 'SHIFT 05 · GOLDEN PARCELS', weather: 2, window: 132, cargo: 5 },
  { name: 'SHIFT 06 · CANYON COURIER', weather: 1, window: 126, cargo: 5 },
  { name: 'SHIFT 07 · SQUALL POST', weather: 3, window: 126, cargo: 5 },
  { name: 'SHIFT 08 · SUMMIT MAIL', weather: 2, window: 120, cargo: 6 },
  { name: 'SHIFT 09 · HEADWIND EXPRESS', weather: 1, window: 116, cargo: 6 },
  { name: 'SHIFT 10 · STORM LEDGER', weather: 3, window: 112, cargo: 6 },
  { name: 'SHIFT 11 · DUSK FREIGHT', weather: 2, window: 108, cargo: 7 },
  { name: 'SHIFT 12 · CROWN ROUTE', weather: 3, window: 104, cargo: 8 },
];

// 3 rival courier ghosts racing the same route. Each flies a faster airframe
// with a segment speciality (cruise m/s per segment: valley, ridge, canyon,
// summit), so the lead genuinely changes hands along the route: Mira jumps
// off the strip, Petra owns the ridge climb, Jun threads the canyon fastest,
// and all three pay for their speed with a heavy summit landing slowdown.
// Each rival also flies its own offset line beside the racing spline
// (lane = lateral offset in metres, cruise = height above terrain), the way
// real couriers hold separate lanes through shared airspace: Mira rides the
// high left lane, Jun the low left lane, Petra the high right lane. The
// lanes keep every ghost clear of the numbered rings and their distance
// readouts while staying in frame with its name tag.
export const RIVALS = [
  { name: 'MIRA', color: '#ef476f', plane: 'KESTREL GT', seg: [94, 88, 90, 82], wobble: 0.02, lane: -55, cruise: 64 },
  { name: 'JUN', color: '#06d6a0', plane: 'VIPER SCOUT', seg: [92, 96, 102, 80], wobble: 0.03, lane: -78, cruise: 18 },
  { name: 'PETRA', color: '#e879f9', plane: 'FALCON-9X', seg: [100, 101, 96, 82], wobble: 0.025, lane: 105, cruise: 88 },
];

export function segmentAt(s) {
  for (const seg of SEGMENTS) if (s >= seg.from && s < seg.to) return seg;
  return SEGMENTS[SEGMENTS.length - 1];
}
export function countsLine() {
  return `${SHIFTS.length} SHIFTS · ${RINGS.length} RINGS · ${AIRCRAFT.length} AIRCRAFT · ${WEATHERS.length} WEATHERS · ${LANDMARKS.length} LANDMARKS · ${PODS.length} FUEL PODS`;
}
