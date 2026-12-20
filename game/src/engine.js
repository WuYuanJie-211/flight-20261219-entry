// SKYLINE EXPRESS — deterministic fixed-timestep flight simulation.
// The same step() drives live play and the screenshot autopilot, so every
// number on screen is engine state, never a staged constant.

import { ROUTE_LENGTH, RINGS, PODS, AIRCRAFT, WEATHERS, SHIFTS, RIVALS, terrainH } from './data.js';

export const DT = 1 / 60;
const CRUISE_ABOVE = 55; // metres above terrain on the racing line

export function newFlight(shiftIdx = 2, aircraftIdx = 0) {
  const shift = SHIFTS[shiftIdx];
  const plane = AIRCRAFT[aircraftIdx];
  return {
    shiftIdx, aircraftIdx,
    weather: WEATHERS[shift.weather],
    t: 0, s: 0, u: 0, v: CRUISE_ABOVE, // s along route, u lateral, v height above terrain
    vu: 0, vv: 0, speed: 0, throttle: 0, roll: 0, pitch: 0,
    fuel: plane.tank, score: 0, ringsHit: 0, perfect: 0, streak: 0, mult: 1,
    cargo: shift.cargo, podsTaken: 0, nearMiss: 0,
    ringState: RINGS.map(() => 0), // 0 pending, 1 hit, 2 perfect, -1 missed
    podState: PODS.map(() => 0),
    nextRing: 0, finished: false, finishTime: 0, landing: 0, grade: '',
    events: [], // {kind, text, at} for HUD callouts
  };
}

export function altitude(st) { return terrainH(st.s) + st.v; }
export function windAt(st) {
  // The exact wind the physics step applies: base flow plus a gust wave.
  return st.weather.wind + st.weather.gust * Math.sin(st.t * 0.7 + st.s * 0.001);
}
export function heading(st) {
  // Route bends east; heading swings with the centreline slope.
  const slope = (Math.atan2(120 * 0.00055 * Math.cos(st.s * 0.00055), 1)) * 180 / Math.PI;
  return Math.round((92 + slope * 8 + st.roll * 14 + 360) % 360);
}

function rivalSpeed(rival, rs, t) {
  // Segment cruise speed from the rival's airframe table, spooled up off the
  // strip, then a heavy slowdown for the summit stop: fast planes land badly.
  const seg = rs < 2000 ? 0 : rs < 4500 ? 1 : rs < 6500 ? 2 : 3;
  let v = rival.seg[seg];
  v *= 0.45 + 0.55 * Math.min(1, t / 6);
  if (rs > ROUTE_LENGTH - 900) v *= 0.32; // heavy summit stop: fast planes land badly
  v *= 1 + rival.wobble * Math.sin(t * 0.35 + rival.seg[0]);
  return v;
}
export function rivalS(rival, t) {
  // Deterministic numeric integration of the rival's pace curve, so ghost
  // positions, HUD deltas and the final rank all read one engine truth.
  let rs = 0;
  const dt = 0.25;
  for (let tt = 0; tt < t; tt += dt) rs += rivalSpeed(rival, rs, tt) * Math.min(dt, t - tt);
  return Math.min(rs, ROUTE_LENGTH);
}
export function rivalLanePos(rival, i, rs) {
  // The rival's true position on its own offset line: a fixed lateral lane
  // and cruise height from the airframe table, with a gentle weave so the
  // ghost flies a spline rather than a ruler-straight rail.
  return {
    du: rival.lane + Math.sin(rs * 0.004 + i * 2.1) * 9,
    v: rival.cruise + Math.cos(rs * 0.003 + i * 1.7) * 4,
  };
}
export function rivalFinishTime(rival) {
  // Integrate the pace curve to the platform: the ghost's true finish time,
  // used for the final rank so a capped position never fakes a win.
  let rs = 0, t = 0;
  const dt = 0.25;
  while (rs < ROUTE_LENGTH && t < 400) { rs += rivalSpeed(rival, rs, t) * dt; t += dt; }
  return t;
}
export function rivalDelta(st, i) {
  // Seconds ahead (+) / behind (-) the player, converted at cruise pace so
  // the number stays meaningful during the slow landing.
  const rs = rivalS(RIVALS[i], st.t);
  return (rs - st.s) / 85;
}

// input: {throttle:-1..1, roll:-1..1, pitch:-1..1, brake:bool, boost:bool}
export function step(st, input) {
  if (st.finished) return st;
  const plane = AIRCRAFT[st.aircraftIdx];
  const w = st.weather;
  st.t += DT;

  st.throttle = clamp(st.throttle + input.throttle * DT * 0.9, 0, 1);
  const topSpeed = plane.top * (input.boost ? 1.22 : 1);
  const target = st.throttle * topSpeed * (input.brake ? 0.45 : 1);
  st.speed += (target - st.speed) * Math.min(1, DT * (input.brake ? 2.2 : 0.8));
  if (st.fuel <= 0) st.speed = Math.max(24, st.speed - DT * 6); // glide on fumes

  const rollTarget = input.roll * 0.9;
  st.roll += (rollTarget - st.roll) * Math.min(1, DT * 6);
  st.pitch += (input.pitch * 0.5 - st.pitch) * Math.min(1, DT * 5);

  const wind = w.wind + w.gust * Math.sin(st.t * 0.7 + st.s * 0.001);
  st.vu += (st.roll * 46 * plane.agility + wind * 0.55 - st.vu * 1.4) * DT;
  st.vv += (st.pitch * 34 * plane.agility - st.vv * 1.6) * DT;
  st.u = clamp(st.u + st.vu * DT, -260, 260);
  st.v = clamp(st.v + st.vv * DT, 6, 190);

  const prevS = st.s;
  st.s += st.speed * DT;
  st.fuel = Math.max(0, st.fuel - DT * (0.30 + st.throttle * 0.74 + (input.boost ? 0.45 : 0)));

  // Ring crossings between prevS and st.s.
  for (let i = 0; i < RINGS.length; i++) {
    const ring = RINGS[i];
    if (ring.s > prevS && ring.s <= st.s && st.ringState[i] === 0) {
      const du = st.u - ring.du, dv = (st.v - CRUISE_ABOVE) - ring.dv;
      const d = Math.hypot(du, dv);
      if (d <= ring.r) {
        const perfect = d <= ring.r * 0.38;
        st.ringState[i] = perfect ? 2 : 1;
        st.ringsHit++;
        if (perfect) st.perfect++;
        st.streak++;
        st.mult = 1 + Math.min(9, st.streak) * 0.25;
        const pts = Math.round((perfect ? 160 : 100) * st.mult);
        st.score += pts;
        pushEvent(st, perfect ? 'PERFECT' : 'RING', perfect ? `RING ${ring.n} PERFECT +${pts}` : `RING ${ring.n} +${pts}`);
      } else {
        st.ringState[i] = -1;
        st.streak = 0; st.mult = 1;
        if (d <= ring.r * 1.7) { st.nearMiss++; st.score += 15; pushEvent(st, 'NEAR', `NEAR MISS +15`); }
        else pushEvent(st, 'MISS', `MISSED RING ${ring.n}`);
      }
      if (i === st.nextRing) st.nextRing++;
    }
  }
  while (st.nextRing < RINGS.length && st.ringState[st.nextRing] !== 0) st.nextRing++;

  // Fuel pods: scoop one by flying through its cell.
  for (let i = 0; i < PODS.length; i++) {
    const pod = PODS[i];
    if (!st.podState[i] && Math.abs(st.s - pod.s) < 14 && Math.abs(st.u - pod.du) < 22 && Math.abs((st.v - CRUISE_ABOVE) - pod.dv) < 20) {
      st.podState[i] = 1; st.podsTaken++;
      st.fuel = Math.min(AIRCRAFT[st.aircraftIdx].tank, st.fuel + pod.fuel);
      pushEvent(st, 'FUEL', `FUEL POD +${pod.fuel}`);
    }
  }

  if (st.s >= ROUTE_LENGTH) finish(st);
  return st;
}

function finish(st) {
  st.finished = true;
  st.finishTime = st.t;
  st.s = ROUTE_LENGTH;
  // Precision stop on the summit platform: centred, low and slow scores best.
  const centre = Math.max(0, 1 - Math.abs(st.u) / 120);
  const low = Math.max(0, 1 - Math.abs(st.v - 14) / 60);
  const slow = Math.max(0, 1 - Math.max(0, st.speed - 40) / 70);
  st.landing = Math.round(400 * centre * (0.5 + 0.5 * low) * (0.5 + 0.5 * slow));
  st.speed = 0; // stopped on the summit platform: the parked plane reads 0 km/h
  const timeBonus = Math.max(0, Math.round((SHIFTS[st.shiftIdx].window - st.t) * 12));
  const fuelBonus = Math.round(st.fuel * 4);
  const cargoBonus = st.cargo * 150;
  st.breakdown = { landing: st.landing, timeBonus, fuelBonus, cargoBonus, ringScore: st.score };
  st.score += st.landing + timeBonus + fuelBonus + cargoBonus;
  st.rank = 1 + RIVALS.filter(r => rivalFinishTime(r) < st.t).length;
  const ratio = st.ringsHit / RINGS.length;
  st.grade = st.score >= 11500 && ratio >= 0.9 ? 'S' : st.score >= 9800 ? 'A' : st.score >= 7800 ? 'B' : st.score >= 5600 ? 'C' : 'D';
  pushEvent(st, 'DONE', 'DELIVERY COMPLETE');
}

function pushEvent(st, kind, text) {
  st.events.push({ kind, text, at: st.t });
  if (st.events.length > 6) st.events.shift();
}
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

// Autopilot used by screenshot staging AND the in-game demo key (H).
// PD steering toward the next ring (or the platform on final approach).
export function autopilotInput(st) {
  let tu = 0, tv = CRUISE_ABOVE;
  if (st.nextRing < RINGS.length) {
    const ring = RINGS[st.nextRing];
    tu = ring.du; tv = CRUISE_ABOVE + ring.dv;
    // Detour for a fuel pod when thirsty and the next ring is not imminent.
    if (st.fuel < 55 && ring.s - st.s > 220) {
      for (let i = 0; i < PODS.length; i++) {
        const pod = PODS[i];
        if (!st.podState[i] && pod.s - st.s > 40 && pod.s - st.s < 420 && pod.s < ring.s - 60) {
          tu = pod.du; tv = CRUISE_ABOVE + pod.dv; break;
        }
      }
    }
  } else if (st.s > ROUTE_LENGTH - 700) {
    tu = 0; tv = 14; // descend onto the summit platform
  }
  // Aim at the following ring a little early when close, for smooth lines.
  const roll = clamp(((tu - st.u) * 0.045 - st.vu * 0.028), -1, 1);
  const pitch = clamp(((tv - st.v) * 0.05 - st.vv * 0.03), -1, 1);
  const finalSlow = st.s > ROUTE_LENGTH - 500;
  return {
    throttle: st.throttle < (finalSlow ? 0.42 : 0.92) ? 1 : (finalSlow ? -0.6 : 0),
    roll, pitch,
    brake: finalSlow && st.speed > 46,
    boost: st.s > 2400 && st.s < 4300,
  };
}

// Run the autopilot deterministically to a target distance (or the finish).
export function flyAutopilotTo(st, targetS, maxSteps = 60 * 240) {
  let n = 0;
  while (!st.finished && st.s < targetS && n++ < maxSteps) step(st, autopilotInput(st));
  return st;
}

export function snapshot(st) {
  return {
    t: +st.t.toFixed(2), s: Math.round(st.s), u: +st.u.toFixed(1), v: +st.v.toFixed(1),
    alt: Math.round(altitude(st)), speedKmh: Math.round(st.speed * 3.6), heading: heading(st),
    fuel: +st.fuel.toFixed(1), score: st.score, ringsHit: st.ringsHit, perfect: st.perfect,
    wind: +windAt(st).toFixed(2), nextRing: st.nextRing, nextRingDist: st.nextRing < RINGS.length ? Math.round(RINGS[st.nextRing].s - st.s) : null,
    mult: st.mult, pods: st.podsTaken, finished: st.finished, grade: st.grade, rank: st.rank || null,
    breakdown: st.breakdown || null,
    rivals: RIVALS.map((r, i) => ({ name: r.name, delta: +rivalDelta(st, i).toFixed(2) })),
  };
}
