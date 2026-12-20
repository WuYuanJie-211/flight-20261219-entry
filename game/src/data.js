// SKYLINE EXPRESS — world data (v4). Every count printed on screen comes
// from these arrays: 12 shifts, 36 rings, 24 couriers, 128 landmarks,
// 18 fuel pods, 6 aircraft, 4 weathers. One route, four time-of-day beats:
// dawn coast, midday snow ridge, dusk storm coast, night summit.

export const ROUTE_LENGTH = 8200; // metres, coast airstrip to summit platform

export const SEGMENTS = [
  { name: 'DAWN COAST', from: 0, to: 2000, beat: 'dawn',
    mission: 'CLEAR THE HARBOUR GATES BEFORE THE TIDE TURNS' },
  { name: 'SNOW RIDGE', from: 2000, to: 4500, beat: 'midday',
    mission: 'THREAD THE SNOW-RIDGE GATES — THE PACK IS ON YOUR WING' },
  { name: 'STORM COAST', from: 4500, to: 6500, beat: 'dusk',
    mission: 'RIDE THE SQUALL HOME — MIND THE GUSTS OFF THE CLIFFS' },
  { name: 'NIGHT SUMMIT', from: 6500, to: 8200, beat: 'night',
    mission: 'BRING HER DOWN THE LIGHTS TO THE SUMMIT PLATFORM' },
];

// Route centreline: lateral offset (m, +right) and terrain height (m) as
// smooth functions of distance along the route.
export function routeX(s) {
  return 120 * Math.sin(s * 0.00055) + 60 * Math.sin(s * 0.0016 + 1.3) + 26 * Math.sin(s * 0.0042);
}
export function terrainH(s) {
  const coast = 55 + 12 * Math.sin(s * 0.0011);
  const ridge = 55 + 660 * smooth((s - 2000) / 2500) + 42 * Math.sin(s * 0.002);
  const storm = 715 + 85 * Math.sin(s * 0.0018 + 0.6);
  const summit = 800 + 250 * smooth((s - 6500) / 1700);
  if (s < 2000) return coast;
  if (s < 4500) return ridge;
  if (s < 6500) return storm;
  return summit;
}
function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

// 36 numbered rings, 9 per segment, tightening as the route climbs.
export const RINGS = [];
for (let i = 0; i < 36; i++) {
  RINGS.push({
    n: i + 1,
    s: 380 + i * 212,
    du: 36 * Math.sin(i * 1.7 + 0.4),   // lateral offset from centreline
    dv: 26 * Math.cos(i * 1.3),         // height above the cruise line
    r: 30 - Math.floor(i / 9) * 2,      // 30, 28, 26, 24 m apertures
  });
}

// 18 fuel pods floating just off the racing line.
export const PODS = [];
for (let i = 0; i < 18; i++) {
  PODS.push({ s: 650 + i * 430, du: (i % 2 ? -30 : 30), dv: 10 * Math.sin(i * 2.1), fuel: 8 });
}

// 128 named landmarks beside the route: turbines, pylons, cranes, masts...
const LANDMARK_KINDS = ['turbine', 'pylon', 'mast', 'containers', 'spire', 'lighthouse',
  'barn', 'silo', 'crane', 'watertower', 'windmill', 'radiotower', 'windsock', 'bridge'];
const NAME_BASE = ['Kite', 'Bravo', 'Cinder', 'Dune', 'Ember', 'Flint', 'Gale', 'Harbor',
  'Iris', 'Juniper', 'Kestrel', 'Larch', 'Mesa', 'North', 'Onyx', 'Pine', 'Quartz', 'Ridge',
  'Sable', 'Tern', 'Umber', 'Vale', 'Wren', 'Yarrow', 'Zephyr', 'Alder', 'Basalt', 'Copper',
  'Drift', 'Elk', 'Fable', 'Granite', 'Heron', 'Indigo', 'Jasper', 'Kelp', 'Lumen', 'Marlin',
  'Nimbus', 'Opal', 'Pumice', 'Quill', 'Raven', 'Sorrel', 'Topaz', 'Vesper', 'Willow', 'Yew'];
const NAME_SUFFIX = ['', ' Point', ' Reach'];
export const LANDMARKS = [];
for (let i = 0; i < 128; i++) {
  const lm = {
    name: NAME_BASE[i % 48] + NAME_SUFFIX[Math.floor(i / 48)],
    kind: LANDMARK_KINDS[i % LANDMARK_KINDS.length],
    s: 240 + i * 62,
    side: i % 2 ? 1 : -1,
    dist: 95 + (i * 37) % 170,
    h: 26 + (i * 13) % 42,
  };
  if (i === 88) { lm.kind = 'suspension'; lm.side = 0; lm.dist = 0; lm.h = 88; lm.name = 'Silt Bridge'; }
  if (i === 104) { lm.kind = 'arch'; lm.side = 0; lm.dist = 0; lm.h = 96; lm.name = 'Needle Arch'; }
  if (i === 12) { lm.kind = 'lighthouse'; lm.side = 1; lm.dist = 240; lm.h = 58; lm.name = 'Harbor Light'; }
  LANDMARKS.push(lm);
}

// 10 coastal and ridge towns with houses, a church and lit windows.
export const TOWNS = [
  { name: 'PORT SABLE', s: 900, side: 1, dist: 210, size: 14 },
  { name: 'KITE HARBOUR', s: 1650, side: -1, dist: 190, size: 11 },
  { name: 'ALDER FIELDS', s: 2600, side: -1, dist: 220, size: 12 },
  { name: 'JUNIPER TOWN', s: 3350, side: 1, dist: 200, size: 16 },
  { name: 'KESTREL RIDGE', s: 4100, side: -1, dist: 215, size: 13 },
  { name: 'EMBER CLIFFS', s: 4900, side: 1, dist: 230, size: 12 },
  { name: 'GALE WATCH', s: 5650, side: -1, dist: 205, size: 11 },
  { name: 'VESPER BAY', s: 6300, side: 1, dist: 225, size: 14 },
  { name: 'OPAL SUMMIT', s: 7050, side: -1, dist: 210, size: 12 },
  { name: 'CROWN PLATFORM', s: 7750, side: 1, dist: 195, size: 10 },
];

// 6 flyable aircraft with different speed / agility / tank.
export const AIRCRAFT = [
  { name: 'MULE-3 STOL', top: 92, agility: 1.0, tank: 100, color: '#f4b63f', accent: '#20509e', canopy: '#bfe9ff' },
  { name: 'KESTREL GT', top: 112, agility: 1.25, tank: 82, color: '#e4572e', accent: '#ffffff', canopy: '#ffe9c9' },
  { name: 'PELICAN HAULER', top: 84, agility: 0.85, tank: 124, color: '#2e86c4', accent: '#f4b63f', canopy: '#9fd8f2' },
  { name: 'VIPER SCOUT', top: 124, agility: 1.45, tank: 68, color: '#7bc950', accent: '#1d3557', canopy: '#eaffea' },
  { name: 'ORCA FREIGHT', top: 98, agility: 0.95, tank: 112, color: '#f1faee', accent: '#e63946', canopy: '#cfe8ff' },
  { name: 'FALCON-9X', top: 118, agility: 1.35, tank: 76, color: '#ffd60a', accent: '#3a0ca3', canopy: '#fff3c9' },
];

// 4 weathers. Wind pushes the plane sideways; the storm squall adds rain.
export const WEATHERS = [
  { name: 'CLEAR SKIES', wind: 0, gust: 0, rain: 0, sun: 1 },
  { name: 'CROSSWIND', wind: 7, gust: 5, rain: 0, sun: 0.95 },
  { name: 'GOLDEN HOUR', wind: 3, gust: 2, rain: 0, sun: 0.9 },
  { name: 'STORM SQUALL', wind: -9, gust: 8, rain: 1, sun: 0.7 },
];

// 12-shift campaign: weather + delivery window + cargo grow per shift.
export const SHIFTS = [
  { name: 'SHIFT 01 · FIRST POST', weather: 0, window: 150, cargo: 4 },
  { name: 'SHIFT 02 · MORNING RUN', weather: 0, window: 144, cargo: 4 },
  { name: 'SHIFT 03 · VALLEY BREEZE', weather: 1, window: 140, cargo: 4 },
  { name: 'SHIFT 04 · RIDGE LETTERS', weather: 1, window: 136, cargo: 5 },
  { name: 'SHIFT 05 · GOLDEN PARCELS', weather: 2, window: 132, cargo: 5 },
  { name: 'SHIFT 06 · CANYON COURIER', weather: 1, window: 130, cargo: 5 },
  { name: 'SHIFT 07 · SQUALL POST', weather: 3, window: 126, cargo: 6 },
  { name: 'SHIFT 08 · SUMMIT MAIL', weather: 2, window: 122, cargo: 6 },
  { name: 'SHIFT 09 · HEADWIND EXPRESS', weather: 1, window: 118, cargo: 6 },
  { name: 'SHIFT 10 · STORM LEDGER', weather: 3, window: 114, cargo: 7 },
  { name: 'SHIFT 11 · DUSK FREIGHT', weather: 2, window: 110, cargo: 7 },
  { name: 'SHIFT 12 · CROWN ROUTE', weather: 3, window: 106, cargo: 8 },
];

// 3 rival courier ghosts racing the same route in their own offset lanes.
// Segment cruise speeds (valley, ridge, storm, summit) make the lead change
// hands: Mira jumps off the strip, Petra owns the ridge, Jun threads the
// storm coast fastest, and all three slow hard for the summit stop.
export const RIVALS = [
  { name: 'MIRA', color: '#ef476f', accent: '#ffffff', canopy: '#ffe3ec', plane: 'KESTREL GT', seg: [94, 88, 90, 74], wobble: 0.02, lane: -132, cruise: 92 },
  { name: 'JUN', color: '#06d6a0', accent: '#1d3557', canopy: '#eafff6', plane: 'VIPER SCOUT', seg: [92, 96, 102, 72], wobble: 0.03, lane: -185, cruise: 16 },
  { name: 'PETRA', color: '#e879f9', accent: '#3a0ca3', canopy: '#ffe9ff', plane: 'FALCON-9X', seg: [100, 101, 96, 74], wobble: 0.025, lane: 185, cruise: 44 },
];

// 24-courier campaign ladder: the player plus 23 named rivals. Rival scores
// are computed deterministically from skill and shift, so the debrief ladder
// is engine output, never staged numbers.
const COURIER_NAMES = ['MIRA VOSS', 'PETRA LIND', 'JUN OKAFOR', 'TOMAS REY', 'ADA KOVAC',
  'SILAS MORN', 'RUE TANAKA', 'IVAN PETROV', 'NOA FIELDS', 'ELIF SARIN', 'MARCO BELL',
  'YUKI AMANO', 'OSKAR FREY', 'LENA MARSH', 'DARIO VANE', 'PRIYA NAIR', 'HUGO STEIN',
  'CLEO MARCH', 'BORIS LANE', 'TARA WREN', 'FELIX ORR', 'NINA SOLBERG', 'GAEL MORIN'];
export const COURIERS = COURIER_NAMES.map((name, i) => ({
  name,
  skill: 0.99 - i * 0.016 + ((i * 37) % 10) * 0.004,
  plane: AIRCRAFT[i % AIRCRAFT.length].name,
}));
export function courierScore(courier, i, shiftIdx) {
  // Same scoring economy as the player: a near-perfect 36-gate run with
  // streak multipliers lands near 12,000, so skill maps onto that range.
  return Math.round(3950 + courier.skill * 8200 + shiftIdx * 40 - ((i * 53) % 7) * 22);
}
export function buildLadder(playerScore, shiftIdx) {
  const rows = COURIERS.map((c, i) => ({
    name: c.name, plane: c.plane, score: courierScore(c, i, shiftIdx), player: false,
  }));
  rows.push({ name: 'YOU · SKYLINE EXPRESS', plane: '', score: playerScore, player: true });
  rows.sort((a, b) => b.score - a.score);
  return rows;
}

export function segmentAt(s) {
  for (const seg of SEGMENTS) if (s >= seg.from && s < seg.to) return seg;
  return SEGMENTS[SEGMENTS.length - 1];
}
export function countsLine() {
  return `${SHIFTS.length} SHIFTS · ${RINGS.length} RINGS · ${COURIERS.length + 1} COURIERS · ${LANDMARKS.length} LANDMARKS · ${PODS.length} FUEL PODS`;
}
