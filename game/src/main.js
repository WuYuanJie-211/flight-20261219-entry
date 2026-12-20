// SKYLINE EXPRESS — entry point: input, game loop, screens, sound, shot staging.

import { SHIFTS, AIRCRAFT, RINGS } from './data.js';
import { newFlight, step, autopilotInput, flyAutopilotTo, snapshot, DT } from './engine.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const view = {
  screen: 'title',
  shiftIdx: 6,          // SHIFT 07 · SQUALL POST
  aircraftIdx: 2,       // PELICAN HAULER
  st: newFlight(6, 2),
  animT: 0,
  // Campaign state: the courier starts on Shift 07 (Squall Post), so Shifts
  // 01-06 are already flown and graded; later shifts earn grades on delivery.
  grades: SHIFTS.map((_, i) => (['A', 'S', 'B', 'A', 'S', 'A'][i] || '')),
  autopilot: false,
  cockpit: false,
  sound: true,
};

// ---------- sound (WebAudio, generated — no files) ----------
let audio = null, engineOsc = null, engineGain = null;
function ensureAudio() {
  if (audio || shot) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = audio.createOscillator(); engineOsc.type = 'sawtooth';
    engineGain = audio.createGain(); engineGain.gain.value = 0;
    const filt = audio.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    engineOsc.connect(filt).connect(engineGain).connect(audio.destination);
    engineOsc.start();
  } catch { audio = null; }
}
function blip(freq, dur = 0.12, type = 'sine', gain = 0.12) {
  if (!audio || !view.sound) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
}
let lastEventCount = 0;
function audioEvents() {
  const st = view.st;
  if (engineGain && view.sound) {
    engineGain.gain.value = view.screen === 'flight' ? 0.015 + st.throttle * 0.05 : 0;
    engineOsc.frequency.value = 55 + st.throttle * 85 + st.speed * 0.4;
  }
  if (st.events.length !== lastEventCount) {
    lastEventCount = st.events.length;
    const ev = st.events[st.events.length - 1];
    if (ev) {
      if (ev.kind === 'PERFECT') { blip(880, 0.14); blip(1320, 0.18, 'sine', 0.08); }
      else if (ev.kind === 'RING') blip(660, 0.12);
      else if (ev.kind === 'FUEL') blip(520, 0.16, 'triangle');
      else if (ev.kind === 'MISS') blip(180, 0.2, 'square', 0.06);
      else if (ev.kind === 'DONE') { blip(784, 0.2); blip(988, 0.24); blip(1175, 0.3); }
    }
  }
}

// ---------- input ----------
const keys = new Set();
let mouse = { x: 640, y: 400, active: false };
addEventListener('keydown', (e) => {
  ensureAudio();
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  keys.add(k);
  handleKey(k);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) / r.width * 1280;
  mouse.y = (e.clientY - r.top) / r.height * 800;
  mouse.active = true;
});
canvas.addEventListener('pointerdown', () => {
  ensureAudio();
  if (view.screen === 'title') startFlight();
});

function handleKey(k) {
  if (view.screen === 'title') {
    if (k === 'arrowdown' || k === 's') view.shiftIdx = (view.shiftIdx + 1) % SHIFTS.length;
    else if (k === 'arrowup' || k === 'w') view.shiftIdx = (view.shiftIdx + SHIFTS.length - 1) % SHIFTS.length;
    else if (k === 'arrowright' || k === 'd') view.aircraftIdx = (view.aircraftIdx + 1) % AIRCRAFT.length;
    else if (k === 'arrowleft' || k === 'a') view.aircraftIdx = (view.aircraftIdx + AIRCRAFT.length - 1) % AIRCRAFT.length;
    else if (k === 'enter' || k === ' ') startFlight();
    view.st = newFlight(view.shiftIdx, view.aircraftIdx);
    return;
  }
  if (view.screen === 'flight') {
    if (k === 'p' || k === 'escape') view.screen = 'pause';
    else if (k === 'r') startFlight();
    else if (k === 'h') { view.autopilot = !view.autopilot; blip(view.autopilot ? 740 : 440, 0.1); }
    else if (k === 'c') { view.cockpit = !view.cockpit; blip(view.cockpit ? 620 : 500, 0.09); }
    else if (k === 'm') { view.sound = !view.sound; if (engineGain) engineGain.gain.value = 0; }
    return;
  }
  if (view.screen === 'pause') {
    if (k === 'p' || k === 'escape') view.screen = 'flight';
    else if (k === 'r') startFlight();
    return;
  }
  if (view.screen === 'settle') {
    if (k === 'enter') { view.shiftIdx = Math.min(SHIFTS.length - 1, view.shiftIdx + 1); startFlight(); }
    else if (k === 'r') startFlight();
    else if (k === 'escape') { view.screen = 'title'; view.st = newFlight(view.shiftIdx, view.aircraftIdx); }
  }
}

function startFlight() {
  view.st = newFlight(view.shiftIdx, view.aircraftIdx);
  view.screen = 'flight';
  view.autopilot = false;
  lastEventCount = 0;
  statusEl.textContent = `Shift started: ${SHIFTS[view.shiftIdx].name}`;
  blip(523, 0.12); blip(784, 0.14, 'sine', 0.09);
}

function currentInput() {
  if (view.autopilot) return autopilotInput(view.st);
  let roll = 0, pitch = 0, throttle = 0;
  if (keys.has('a') || keys.has('arrowleft')) roll -= 1;
  if (keys.has('d') || keys.has('arrowright')) roll += 1;
  if (keys.has('arrowup')) pitch += 1;
  if (keys.has('arrowdown')) pitch -= 1;
  if (keys.has('w')) throttle += 1;
  if (keys.has('s')) throttle -= 1;
  if (mouse.active && roll === 0 && pitch === 0) {
    roll = Math.max(-1, Math.min(1, (mouse.x - 640) / 260));
    pitch = Math.max(-1, Math.min(1, (400 - mouse.y) / 220));
  }
  return {
    throttle, roll, pitch,
    brake: keys.has(' '),
    boost: keys.has('shift'),
  };
}

// ---------- shot staging ----------
// ?shot=cover|ridge|storm|settle&seed=N : one autopilot flight (Shift 07
// Squall Post, PELICAN HAULER) frozen at four consecutive moments of the
// real simulation — dawn coast, snow ridge, storm cockpit, night debrief.
// The cover freezes the first step past ring 5 (t=17.47 s): the autopilot
// banks toward ring 6 with engine roll 0.500, which the chase renderer
// turns into a 9.2-degree bank about the plane centre — engine state,
// never a staged rotation. Ridge/storm stop just short of their next
// gate so the hero ring sits on the nose line at screenshot distance.
const SHOT_SHIFT = 6, SHOT_PLANE = 2;
const SHOT_TARGETS = {
  cover: RINGS[4].s,
  ridge: RINGS[15].s - 130,
  storm: RINGS[25].s - 115,
  settle: Infinity,
};
function stageShot(name) {
  const st = newFlight(SHOT_SHIFT, SHOT_PLANE);
  flyAutopilotTo(st, SHOT_TARGETS[name]);
  view.st = st;
  view.shiftIdx = SHOT_SHIFT; view.aircraftIdx = SHOT_PLANE;
  view.cockpit = name === 'storm';
  view.animT = st.t;
  if (name === 'settle') {
    view.grades[SHOT_SHIFT] = st.grade;
    view.screen = 'settle';
  } else {
    view.screen = 'flight';
  }
  render(ctx, view);
  window.__state = snapshot(st);
  window.__shotReady = true;
}

// ---------- main loop ----------
let lastTs = 0, acc = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  const dtReal = Math.min(0.1, (ts - lastTs) / 1000 || 0);
  lastTs = ts;
  view.animT += dtReal;
  if (view.screen === 'flight') {
    acc += dtReal;
    while (acc >= DT) {
      step(view.st, currentInput());
      acc -= DT;
      if (view.st.finished) {
        view.grades[view.shiftIdx] = view.st.grade;
        view.screen = 'settle';
        statusEl.textContent = `Delivery complete. Score ${view.st.score}, grade ${view.st.grade}.`;
        break;
      }
    }
    audioEvents();
  } else if (view.screen === 'title') {
    // gentle backdrop flight behind the title panels
    step(view.st, autopilotInput(view.st));
    if (view.st.s > 2600 || view.st.finished) view.st = newFlight(view.shiftIdx, view.aircraftIdx);
    view.animT = view.st.t;
  }
  render(ctx, view);
  window.__state = snapshot(view.st);
  window.__screen = view.screen;
}

if (shot && SHOT_TARGETS[shot] !== undefined) {
  stageShot(shot);
} else {
  requestAnimationFrame(loop);
}
