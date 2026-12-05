// Astral Survey — deterministic autopilot and staged screenshot scenes.
// The autopilot plays the real rules forward from a fresh world:
// aim at the nearest unscanned site or the beacon, refuel when fuel runs
// low, brake to a stop while a scan channels, scan in range.

import { SITE_IDS, SCAN_REACH, DOCK_REACH, scoreOf } from './config.js';
import {
  createWorld,
  stepWorld,
  surveyedCount,
  nearestDiscoveryTarget,
  bodyById,
  isScannable,
} from './world.js';

const DT = 1 / 60;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function nearestRefuel(world) {
  const ship = world.ship;
  let bestBody = null;
  let bestDist = Infinity;
  for (const body of world.bodies) {
    if (!body.refuel) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      bestBody = body;
    }
  }
  return bestBody;
}

// One autopilot input for the current world state. `forceId` pins the
// target to one body (used by the scan screenshot scene).
export function autopilotInput(world, forceId = null) {
  const ship = world.ship;
  const out = { mx: 0, my: 0, scan: false, confirm: false };
  if (world.phase !== 'playing') return out;

  // Docked and refueling: sit still until the tanks are full.
  if (world.dockedId && world.fuel < 99) {
    return out;
  }

  // Pick a target: refuel when low, else the nearest unscanned site or
  // beacon, else Harborlight to finish the mission.
  let target = null;
  let targetKind = 'survey';
  if (forceId) {
    const forced = bodyById(world, forceId);
    if (forced && isScannable(forced)) {
      target = forced;
      targetKind = 'survey';
    }
  }
  if (!target && world.fuel < 30 && !world.dockedId) {
    target = nearestRefuel(world);
    targetKind = 'refuel';
  } else if (!target && surveyedCount(world) < SITE_IDS.length) {
    target = nearestDiscoveryTarget(world);
    targetKind = 'survey';
  } else if (!target) {
    // All 8 sites done — but grab the hidden rift first if it is known
    // and still unscanned, otherwise the mission would end without its ore.
    const rift = bodyById(world, 'rift');
    if (rift && rift.revealed && !rift.surveyed) {
      target = rift;
      targetKind = 'survey';
    } else {
      target = bodyById(world, 'home');
      targetKind = 'dock';
    }
  }
  if (!target) return out;

  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const dirX = dist > 0.0001 ? dx / dist : 0;
  const dirY = dist > 0.0001 ? dy / dist : 0;
  const speed = Math.hypot(ship.vx, ship.vy);

  // Are we inside this target's scan range (survey targets only)?
  const scanRange = targetKind === 'survey' && isScannable(target) ? target.r + SCAN_REACH : -1;
  const inScanRange = scanRange > 0 && dist < scanRange;
  const dockRange = targetKind !== 'survey' ? target.r + DOCK_REACH : -1;
  const inDockRange = dockRange > 0 && dist < dockRange;

  // In scan range: brake to a stop, then hold the scan.
  if (inScanRange) {
    if (speed > 8) {
      out.mx = -ship.vx / speed;
      out.my = -ship.vy / speed;
    } else {
      out.scan = true;
    }
    return out;
  }

  // Docked and refueling: sit still until the tanks are full.
  if (world.dockedId && targetKind === 'refuel' && world.fuel < 99) {
    return out;
  }

  // In dock range at home with everything surveyed: stop thrusting so
  // the dock (and the win) engages.
  if (inDockRange && targetKind === 'dock') {
    if (speed > 30) {
      out.mx = -ship.vx / speed;
      out.my = -ship.vy / speed;
    }
    return out;
  }

  // Approach: how fast may we still be closing?
  const edge = targetKind === 'survey' ? target.r + SCAN_REACH : target.r + DOCK_REACH;
  const approachDist = Math.max(0, dist - edge);
  const desiredSpeed = targetKind === 'dock' ? clamp(approachDist * 0.45, 10, 80) : clamp(approachDist * 0.5, 30, 120);
  const closing = ship.vx * dirX + ship.vy * dirY;
  if (closing > desiredSpeed) {
    // Too fast toward the target: brake against the velocity.
    if (speed > 1) {
      out.mx = -ship.vx / speed;
      out.my = -ship.vy / speed;
    }
  } else {
    out.mx = dirX;
    out.my = dirY;
  }
  return out;
}

// Step the world with the autopilot until `stop` says so or the cap hits.
function runUntil(world, stop, maxSeconds, forceId = null) {
  const maxSteps = Math.floor(maxSeconds * 60);
  let steps = 0;
  while (steps < maxSteps) {
    if (stop(world, steps)) break;
    stepWorld(world, autopilotInput(world, forceId), DT);
    steps += 1;
    if (world.phase === 'won' || world.phase === 'lost') break;
  }
  return steps;
}

function snapshot(world) {
  return {
    phase: world.phase,
    sites: surveyedCount(world),
    ore: world.ore,
    fuel: Math.round(world.fuel * 10) / 10,
    timeLeft: Math.round(world.clock * 10) / 10,
    score: world.phase === 'won' ? scoreOf(world) : null,
    dockedId: world.dockedId,
  };
}

// Scenes, each run from a fresh world. main.js calls one per ?shot=.

export function stageStart(world) {
  // Idle 5 s on the title screen (planets drift, stars twinkle).
  for (let i = 0; i < 5 * 60; i += 1) {
    stepWorld(world, { mx: 0, my: 0, scan: false, confirm: false }, DT);
  }
  return snapshot(world);
}

export function stagePlay(world) {
  world.phase = 'playing';
  const steps = runUntil(world, (_w, s) => s >= 18 * 60, 18);
  return { ...snapshot(world), steps };
}

export function stageScan(world) {
  world.phase = 'playing';
  const halo = bodyById(world, 'halo');
  // Fly straight to Halo until it is surveyed, then 24 more steps so the
  // survey flash ring is mid-bloom.
  runUntil(world, () => halo.surveyed, 170, 'halo');
  for (let i = 0; i < 24; i += 1) {
    stepWorld(world, { mx: 0, my: 0, scan: false, confirm: false }, DT);
  }
  return snapshot(world);
}

export function stageEnd(world) {
  world.phase = 'playing';
  runUntil(world, () => world.phase === 'won' || world.phase === 'lost', 175);
  return snapshot(world);
}

export function stageScene(world, name) {
  switch (name) {
    case 'start':
      return stageStart(world);
    case 'play':
      return stagePlay(world);
    case 'scan':
      return stageScan(world);
    case 'end':
      return stageEnd(world);
    default:
      return stageStart(world);
  }
}

// Headless self-test helper: fresh world, autopilot to the end.
export function selfTest(seed = 1) {
  const world = createWorld(seed);
  world.phase = 'playing';
  runUntil(world, () => world.phase === 'won' || world.phase === 'lost', 175);
  return snapshot(world);
}
