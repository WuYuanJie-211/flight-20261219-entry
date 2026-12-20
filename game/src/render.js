// SKYLINE EXPRESS — scene composition (v4 fixed).
// render() layers the modules in painter order: sky and weather, terrain,
// towns and landmarks, gates and pods, rival aircraft, the hero plane (or
// the cockpit interior), then the HUD for the current screen. The hero
// plane spans 690 px — 54% of the 1280 frame — seated low enough that the
// hero ring's circle and aperture stay fully clear above its nose.

import { AIRCRAFT, RIVALS } from './data.js';
import { beatName } from './palette.js';
import { windAt, rivalS, rivalLanePos, rivalDelta } from './engine.js';
import {
  makeCam, planeScreenPos, drawSky, drawGround, drawAirfields,
  drawTowns, drawTrees, drawLandmarks,
} from './terrain.js';
import { drawSunMoon, drawCloudLayers, drawLightning, drawRain } from './weather.js';
import { drawRings, drawFuelPods, drawSparkBurst } from './rings.js';
import { drawChasePlane, drawPlaneShadow, drawRivalPlane } from './plane.js';
import { drawFlightHUD, drawTitleScreen, drawPause } from './hud.js';
import { drawCockpit } from './cockpit.js';
import { drawDebrief } from './settlement.js';

const HERO_SPAN = 690; // 54% of frame width, clear of the hero ring

function drawWorld(ctx, view, cockpitView) {
  const st = view.st;
  const cam = makeCam(st);
  const beat = beatName(st);
  const animT = view.animT;

  drawSky(ctx, st, cam, beat);
  drawSunMoon(ctx, beat, cam);
  drawCloudLayers(ctx, st, cam, animT, beat);
  if (beat === 'dusk') drawLightning(ctx, st, cam);
  drawGround(ctx, st, cam, beat);
  drawAirfields(ctx, st, cam, beat);
  drawTowns(ctx, st, cam, beat);
  drawTrees(ctx, st, cam, beat);
  drawLandmarks(ctx, st, cam, animT, beat);
  drawFuelPods(ctx, st, cam, animT);

  // rivals far-to-near on their true engine positions, then the gates:
  // the hero ring is nearer than every rival, so it overdraws them.
  const rivals = RIVALS.map((r, i) => ({ r, i, rs: rivalS(r, st.t) }))
    .sort((a, b) => b.rs - a.rs);
  for (const { r, i, rs } of rivals) {
    drawRivalPlane(ctx, cam, r, rs, rivalLanePos(r, i, rs), animT, rivalDelta(st, i));
  }
  // the hit spark burst belongs to the ring just passed (behind the
  // hero gate), so it paints before the gates: the hero ring's torus
  // and aperture stay 100% clear over the burst
  drawSparkBurst(ctx, st, cam);
  drawRings(ctx, st, cam, animT);

  if (!cockpitView) {
    const plane = AIRCRAFT[st.aircraftIdx];
    const pos = planeScreenPos(cam, st);
    const parked = view.screen === 'settle';
    const span = parked ? 540 : HERO_SPAN;
    const px = parked ? 380 : pos.x;
    // cover (dawn) plane seated 12 px lower: nose-to-rim clearance
    // >= 24 px with the tail still >= 20 px above the stat bar
    const py = parked ? 600 : pos.y + (beat === 'dawn' ? 12 : 0);
    drawPlaneShadow(ctx, cam, st, span, px);
    drawChasePlane(ctx, px, py, span, st.roll * 0.32,
      { body: plane.color, accent: plane.accent, canopy: plane.canopy },
      animT, { contrails: !parked && st.speed > 30 });
  }
  if (beat === 'dusk') drawRain(ctx, st, windAt(st));
  return beat;
}

export function render(ctx, view) {
  const beat = drawWorld(ctx, view, view.cockpit && view.screen === 'flight');
  if (view.screen === 'title') {
    drawTitleScreen(ctx, view);
  } else if (view.screen === 'flight') {
    if (view.cockpit) drawCockpit(ctx, view);
    else drawFlightHUD(ctx, view, beat);
  } else if (view.screen === 'pause') {
    drawFlightHUD(ctx, view, beat);
    drawPause(ctx);
  } else if (view.screen === 'settle') {
    drawDebrief(ctx, view);
  }
}
