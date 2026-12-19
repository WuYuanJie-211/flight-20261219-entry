// SKYLINE EXPRESS — entry point: input, game loop, screens, sound, shot staging.

import { SHIFTS, AIRCRAFT } from './data.js';
import { newFlight, step, autopilotInput, flyAutopilotTo, snapshot, DT } from './engine.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const view = {
  screen: 'title',
  shiftIdx: 2,          // SHIFT 03 · VALLEY BREEZE
  aircraftIdx: 0,       // MULE-3 STOL
  st: newFlight(2, 0),
  animT: 0,
  // Campaign state: the courier starts on Shift 03, so Shifts 01 and 02 are
  // already flown and graded; later shifts earn their grades on delivery.
  grades: SHIFTS.map((_, i) => (i === 0 ? 'A' : i === 1 ? 'S' : '')),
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
let mouse = { x: 640, y: 240, active: false };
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
  mouse.y = (e.clientY - r.top) / r.height * 480;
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
    pitch = Math.max(-1, Math.min(1, (240 - mouse.y) / 180));
  }
  return {
    throttle, roll, pitch,
    brake: keys.has(' '),
    boost: keys.has('shift'),
  };
}

// ---------- shot staging ----------
// ?shot=cover|ridge|canyon|settle&seed=N : one autopilot flight (Shift 3,
// MULE-3) frozen at four consecutive moments of the real simulation.
const SHOT_TARGETS = { cover: 1420, ridge: 3320, ridgepit: 3320, canyon: 5260, settle: Infinity };
function stageShot(name) {
  const st = newFlight(2, 0);
  flyAutopilotTo(st, SHOT_TARGETS[name]);
  view.st = st;
  view.shiftIdx = 2; view.aircraftIdx = 0;
  view.cockpit = name === 'ridgepit';
  view.animT = st.t;
  if (name === 'settle') {
    view.grades[0] = 'A'; view.grades[1] = 'S'; view.grades[2] = st.grade;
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
