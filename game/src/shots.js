// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (aim for the nearest unscanned site or the beacon, refuel when the tank runs low, scan in
// range), so the frame is what real play looks like and the same seed always gives the same
// frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 18;
const SCAN_LIMIT_SECONDS = 240;
const END_LIMIT_SECONDS = 600;

/**
 * Steer the ship toward a target: full thrust when far, a gentle arrival when close.
 * Returns the thrust vector and whether to scan this step.
 */
function autopilot(state, world, forceId) {
  const ship = state.ship;
  if (state.scanTarget !== null) {
    // Hold still while the scan channels: brake to a stop beside the body.
    let bx = -ship.vx / 240;
    let by = -ship.vy / 240;
    const brake = Math.hypot(bx, by);
    if (brake > 1) {
      bx /= brake;
      by /= brake;
    }
    return { x: bx, y: by, scan: false };
  }
  let target = null;
  if (forceId) target = world.bodyById(forceId);
  if (target === null || target === undefined) {
    if (state.docked !== null && state.fuel < 90) target = state.docked;
    else if (state.fuel < 30) target = world.nearestRefuel();
    else target = world.nearestDiscoveryTarget();
    if (target === null) target = world.bodyById('home');
  }
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const arrive = target.radius + 30;
  const cap = Math.max(45, Math.min(300, (dist - arrive) * 1.4));
  const desired = dist > 4
    ? { x: (dx / dist) * cap, y: (dy / dist) * cap }
    : { x: 0, y: 0 };
  let tx = (desired.x - ship.vx) / 240;
  let ty = (desired.y - ship.vy) / 240;
  const magnitude = Math.hypot(tx, ty);
  if (magnitude > 1) {
    tx /= magnitude;
    ty /= magnitude;
  }
  const scannable = target.kind !== 'station' && target.kind !== 'depot';
  const scan = scannable && !target.scanned && world.inScanRange(target);
  return { x: tx, y: ty, scan };
}

/** Run the autopilot for `seconds` of game time, or until the mission ends. */
function runPilot(world, seconds, forceId) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const pilot = autopilot(world.state, world, forceId);
    const events = world.step(STEP, { x: pilot.x, y: pilot.y }, false);
    if (pilot.scan) world.tryScan();
    if (events & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene (start, play, scan or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'scan' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { x: 0, y: 0 }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    runPilot(world, PLAY_SECONDS, null);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'scan') {
    // Fly to Halo and stop the moment it is scanned, so the scan ring is mid-bloom.
    const steps = Math.floor(SCAN_LIMIT_SECONDS / STEP);
    for (let index = 0; index < steps; index += 1) {
      const pilot = autopilot(world.state, world, 'halo');
      const events = world.step(STEP, { x: pilot.x, y: pilot.y }, false);
      if (pilot.scan) world.tryScan();
      if (world.bodyById('halo').scanned || events & EVENT_OVER) break;
    }
    for (let index = 0; index < 24; index += 1) {
      world.step(STEP, { x: 0, y: 0 }, false);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  runPilot(world, END_LIMIT_SECONDS, null);
  const over = world.state.status !== 'playing';
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
