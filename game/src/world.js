// Astral Survey — simulation state, physics step, scan, dock, win/lose.
// Pure logic: no DOM, no canvas. The renderer only reads this state.

import {
  BODIES,
  SITE_IDS,
  SUN_X,
  SUN_Y,
  SHIP_RADIUS,
  SHIP_ACCEL,
  SHIP_DRAG,
  SHIP_MAX_SPEED,
  SHIP_TURN_RATE,
  FUEL_MAX,
  FUEL_BURN,
  FUEL_REFILL,
  CLOCK_START,
  SCAN_REACH,
  SCAN_CHANNEL,
  SCAN_COOLDOWN,
  DOCK_REACH,
  DOCK_MAX_SPEED,
  STRANDED_SPEED,
  scoreOf,
} from './config.js';

const TAU = Math.PI * 2;

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

// Shortest signed turn from `from` to `to`, in (-PI, PI].
function angleDiff(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

export function bodyPosition(body) {
  if (body.kind === 'sun') return { x: SUN_X, y: SUN_Y };
  const a = degToRad(body.angle);
  return { x: SUN_X + body.orbit * Math.cos(a), y: SUN_Y + body.orbit * Math.sin(a) };
}

export function createWorld(seed = 1) {
  const bodies = BODIES.map((def) => ({
    ...def,
    x: 0,
    y: 0,
    surveyed: false,
    revealed: !def.hidden,
  }));
  for (const body of bodies) {
    const pos = bodyPosition(body);
    body.x = pos.x;
    body.y = pos.y;
  }
  const home = bodies.find((b) => b.id === 'home');
  const world = {
    seed,
    phase: 'title', // title | playing | paused | won | lost
    time: 0, // elapsed wall time in the current phase, seconds
    clock: CLOCK_START,
    fuel: FUEL_MAX,
    ore: 0,
    bodies,
    ship: {
      x: home.x + home.r + 34,
      y: home.y,
      px: home.x + home.r + 34,
      py: home.y,
      vx: 0,
      vy: 0,
      angle: Math.PI, // facing back toward the station
      pangle: Math.PI,
      thrusting: false,
      thrustPower: 0, // 0..1, how much of the burn is aligned with the turn
      waypoint: null,
    },
    scan: { targetId: null, progress: 0, cooldown: 0 },
    scanTarget: null, // body currently in scan range (for the hint)
    dockedId: null,
    log: [],
    particles: [],
    flash: null, // expanding ring after a completed survey
    events: [], // sound cues for the boot code to play
    loseReason: '',
    score: 0,
    best: 0,
    muted: false,
  };
  try {
    world.best = Number(window.localStorage.getItem('astral-survey-best') || 0) || 0;
  } catch (err) {
    world.best = 0;
  }
  addLog(world, 'Survey ship ready. Dock at Harborlight to refuel.');
  addLog(world, 'Scan 8 sites, then dock home to complete the mission.');
  return world;
}

export function surveyedCount(world) {
  let n = 0;
  for (const id of SITE_IDS) {
    const body = world.bodies.find((b) => b.id === id);
    if (body && body.surveyed) n += 1;
  }
  return n;
}

export function bodyById(world, id) {
  return world.bodies.find((b) => b.id === id) || null;
}

// A body the player may scan: a site or the beacon, revealed, not yet surveyed.
// Stations and depots are never scannable.
export function isScannable(body) {
  if (!body) return false;
  if (body.kind === 'station' || body.kind === 'depot' || body.kind === 'sun') return false;
  if (!body.revealed) return false;
  if (body.surveyed) return false;
  return true;
}

export function nearestDiscoveryTarget(world) {
  const ship = world.ship;
  let bestBody = null;
  let bestDist = Infinity;
  for (const body of world.bodies) {
    if (!isScannable(body)) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      bestBody = body;
    }
  }
  return bestBody;
}

export function addLog(world, text) {
  world.log.push({ t: world.time, text });
  if (world.log.length > 40) world.log.splice(0, world.log.length - 40);
}

function spawnParticles(world, x, y, n, color, speed, life) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * TAU;
    const s = speed * (0.4 + Math.random() * 0.8);
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
      color,
      size: 1 + Math.random() * 2,
    });
  }
}

function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-1.5 * dt);
    p.vy *= Math.exp(-1.5 * dt);
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.flash) {
    world.flash.r += 260 * dt;
    world.flash.alpha -= dt / 0.8;
    if (world.flash.alpha <= 0) world.flash = null;
  }
}

export function startMission(world) {
  if (world.phase !== 'title' && world.phase !== 'won' && world.phase !== 'lost') return;
  const fresh = createWorld(world.seed);
  fresh.best = world.best;
  fresh.muted = world.muted;
  Object.keys(fresh).forEach((key) => {
    world[key] = fresh[key];
  });
  world.phase = 'playing';
  world.events.push('click');
}

function endMission(world, won, reason) {
  world.phase = won ? 'won' : 'lost';
  world.loseReason = won ? '' : reason;
  if (won) {
    world.score = scoreOf(world);
    if (world.score > world.best) {
      world.best = world.score;
      try {
        window.localStorage.setItem('astral-survey-best', String(world.best));
      } catch (err) {
        // Best score is a nicety, never a failure.
      }
    }
    addLog(world, `Mission complete — score ${world.score}.`);
    world.events.push('win');
  } else {
    addLog(world, `Mission failed — ${reason}.`);
    world.events.push('lose');
  }
}

// One fixed physics step. `input` is { mx, my, scan, confirm } where
// mx/my is the wanted thrust direction (unit vector, or 0,0 for none).
export function stepWorld(world, input, dt) {
  world.time += dt;
  updateParticles(world, dt);

  if (world.phase === 'title') {
    // Drift the planets slowly behind the title screen.
    for (const body of world.bodies) {
      if (body.kind === 'sun') continue;
      body.angle += body.rate * dt;
      const pos = bodyPosition(body);
      body.x = pos.x;
      body.y = pos.y;
    }
    return;
  }
  if (world.phase !== 'playing') return;

  const ship = world.ship;

  // Mission clock.
  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    endMission(world, false, 'time ran out');
    return;
  }

  // Planets drift on their orbits.
  for (const body of world.bodies) {
    if (body.kind === 'sun') continue;
    body.angle += body.rate * dt;
    const pos = bodyPosition(body);
    body.x = pos.x;
    body.y = pos.y;
  }

  // Remember the previous pose for render interpolation.
  ship.px = ship.x;
  ship.py = ship.y;
  ship.pangle = ship.angle;

  // --- Steering: the nose turns gradually toward the wanted direction.
  const wantThrust = input.mx !== 0 || input.my !== 0;
  let wantedAngle = null;
  if (wantThrust) {
    wantedAngle = Math.atan2(input.my, input.mx);
    const diff = angleDiff(ship.angle, wantedAngle);
    const turn = clamp(diff, -SHIP_TURN_RATE * dt, SHIP_TURN_RATE * dt);
    ship.angle += turn;
  }

  // --- Thrust along the facing, burning fuel. Only the component of the
  // burn that is aligned with the wanted direction counts, so the ship
  // turns its nose first and never burns away from where it wants to go.
  // That keeps the flight smooth instead of circling the target.
  ship.thrusting = false;
  ship.thrustPower = 0;
  if (wantThrust && wantedAngle !== null && world.fuel > 0) {
    const align = Math.cos(angleDiff(ship.angle, wantedAngle));
    const power = Math.max(0, align);
    if (power > 0.05) {
      ship.vx += Math.cos(ship.angle) * SHIP_ACCEL * power * dt;
      ship.vy += Math.sin(ship.angle) * SHIP_ACCEL * power * dt;
      world.fuel = Math.max(0, world.fuel - FUEL_BURN * power * dt);
      ship.thrusting = true;
      ship.thrustPower = power;
      // A few exhaust sparkles from the engine nacelles.
      const bx = ship.x - Math.cos(ship.angle) * 13;
      const by = ship.y - Math.sin(ship.angle) * 13;
      spawnParticles(world, bx, by, 1, '#ffb347', 40, 0.35);
    }
  }

  // --- Drag, speed cap, integrate.
  const dragFactor = Math.exp(-SHIP_DRAG * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Keep the ship inside the field.
  if (ship.x < SHIP_RADIUS) { ship.x = SHIP_RADIUS; if (ship.vx < 0) ship.vx = 0; }
  if (ship.x > 1280 - SHIP_RADIUS) { ship.x = 1280 - SHIP_RADIUS; if (ship.vx > 0) ship.vx = 0; }
  if (ship.y < SHIP_RADIUS) { ship.y = SHIP_RADIUS; if (ship.vy < 0) ship.vy = 0; }
  if (ship.y > 720 - SHIP_RADIUS) { ship.y = 720 - SHIP_RADIUS; if (ship.vy > 0) ship.vy = 0; }

  // --- Bodies are solid: slide around them instead of flying through.
  for (const body of world.bodies) {
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const dist = Math.hypot(dx, dy);
    const minDist = body.r + SHIP_RADIUS;
    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      ship.x = body.x + nx * minDist;
      ship.y = body.y + ny * minDist;
      // Remove the velocity component pushing into the body (slide).
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= into * nx;
        ship.vy -= into * ny;
      }
    }
  }

  // --- Docking: slow and close to a station or depot, not thrusting.
  const currentSpeed = Math.hypot(ship.vx, ship.vy);
  world.dockedId = null;
  if (!ship.thrusting && currentSpeed < DOCK_MAX_SPEED) {
    for (const body of world.bodies) {
      if (!body.refuel) continue;
      const dist = Math.hypot(body.x - ship.x, body.y - ship.y);
      if (dist < body.r + DOCK_REACH) {
        world.dockedId = body.id;
        break;
      }
    }
  }
  if (world.dockedId) {
    // Hold station and refuel.
    ship.vx = 0;
    ship.vy = 0;
    const wasFull = world.fuel >= FUEL_MAX - 0.01;
    world.fuel = Math.min(FUEL_MAX, world.fuel + FUEL_REFILL * dt);
    if (!wasFull && world.fuel >= FUEL_MAX - 0.01) {
      const body = bodyById(world, world.dockedId);
      addLog(world, `Tanks full at ${body ? body.name : 'station'}.`);
    }
    // Win: docked at Harborlight with every site surveyed. If the hidden
    // Whisper Rift has been revealed, it must be surveyed too before the
    // mission can end — otherwise docking home to refuel would cut the
    // mission short before its 50 ORE are collected.
    const rift = bodyById(world, 'rift');
    const riftDone = !rift || !rift.revealed || rift.surveyed;
    if (world.dockedId === 'home' && surveyedCount(world) >= SITE_IDS.length && riftDone) {
      endMission(world, true, '');
      return;
    }
  }

  // --- Scanning: hold the scan key in range of a scannable body.
  world.scanTarget = null;
  let nearest = null;
  let nearestDist = Infinity;
  for (const body of world.bodies) {
    if (!isScannable(body)) continue;
    const dist = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (dist < body.r + SCAN_REACH && dist < nearestDist) {
      nearest = body;
      nearestDist = dist;
    }
  }
  world.scanTarget = nearest;
  if (world.scan.cooldown > 0) world.scan.cooldown -= dt;

  if (input.scan && nearest && world.scan.cooldown <= 0) {
    if (world.scan.targetId !== nearest.id) {
      world.scan.targetId = nearest.id;
      world.scan.progress = 0;
    }
    world.scan.progress += dt;
    if (Math.floor(world.scan.progress * 4) !== Math.floor((world.scan.progress - dt) * 4)) {
      world.events.push('scan-tick');
    }
    if (world.scan.progress >= SCAN_CHANNEL) {
      // Survey complete.
      nearest.surveyed = true;
      world.ore += nearest.ore;
      world.scan.targetId = null;
      world.scan.progress = 0;
      world.scan.cooldown = SCAN_COOLDOWN;
      world.flash = { x: nearest.x, y: nearest.y, r: nearest.r + 4, alpha: 0.9 };
      spawnParticles(world, nearest.x, nearest.y, 26, '#8ef2ff', 90, 0.9);
      addLog(world, `Surveyed ${nearest.name} — +${nearest.ore} ORE.`);
      world.events.push('discovery');
      if (nearest.id === 'beacon') {
        const rift = bodyById(world, 'rift');
        if (rift) {
          rift.revealed = true;
          addLog(world, 'First Light reveals a hidden anomaly: the Whisper Rift!');
        }
      }
    }
  } else {
    world.scan.targetId = null;
    world.scan.progress = 0;
  }

  // --- Stranded: out of fuel and barely moving, not docked.
  const finalSpeed = Math.hypot(ship.vx, ship.vy);
  if (world.fuel <= 0 && finalSpeed < STRANDED_SPEED && !world.dockedId) {
    endMission(world, false, 'stranded without fuel');
  }
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatStamp(t) {
  const total = Math.floor(t);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
