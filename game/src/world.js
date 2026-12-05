// The game's rules and state, with no drawing and no browser in it: the ship, the star
// system, scanning, fuel, the mission clock and the discovery log. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.
import { BODIES, DOCK_REACH, DOCK_SPEED, FIELD, FUEL, MISSION, SCAN_CHANNEL, SCAN_COOLDOWN, SCAN_REACH, SHIP, SITE_KINDS, SUN } from './config.js';

export const EVENT_SCAN = 1;
export const EVENT_DISCOVER = 2;
export const EVENT_DOCK = 4;
export const EVENT_OVER = 8;
export const EVENT_LOW_FUEL = 16;
export const EVENT_WIN = 32;

function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

function speedOf(ship) {
  return Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
}

export function createWorld(random) {
  // px/py/pangle hold the ship's pose at the start of the current physics step, so the
  // renderer can interpolate between steps and the motion stays smooth on any display.
  const ship = { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false, px: 0, py: 0, pangle: -Math.PI / 2 };
  const bodies = BODIES.map((def) => ({
    ...def,
    x: 0,
    y: 0,
    angle: def.angle,
    startAngle: def.angle,
    scanned: false,
    revealed: !def.hidden,
  }));
  const particles = [];
  for (let index = 0; index < 96; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffb347' });
  }
  const state = {
    ship,
    bodies,
    particles,
    fuel: FUEL.start,
    ore: 0,
    timeLeft: MISSION.timeLimit,
    elapsed: 0,
    discovered: 0,
    status: 'playing',
    score: 0,
    log: [],
    scanCooldown: 0,
    scanFlash: null,
    scanTarget: null,
    scanProgress: 0,
    docked: null,
  };
  let lowFuelWarned = false;

  function bodyById(id) {
    for (let index = 0; index < bodies.length; index += 1) {
      if (bodies[index].id === id) return bodies[index];
    }
    return null;
  }

  function placeBodies() {
    for (const body of bodies) {
      body.x = SUN.x + body.orbit * Math.cos(body.angle);
      body.y = SUN.y + body.orbit * Math.sin(body.angle);
    }
  }

  function addLog(text) {
    state.log.push({ t: state.elapsed, text });
    if (state.log.length > 40) state.log.shift();
  }

  function freeParticle() {
    for (let index = 0; index < particles.length; index += 1) {
      if (!particles[index].active) return particles[index];
    }
    return null;
  }

  function spawnExhaust() {
    const back = ship.angle + Math.PI;
    for (let count = 0; count < 2; count += 1) {
      const p = freeParticle();
      if (p === null) return;
      const spread = (random() - 0.5) * 0.9;
      const speed = 60 + random() * 60;
      p.active = true;
      p.x = ship.x + Math.cos(back) * (SHIP.radius + 2);
      p.y = ship.y + Math.sin(back) * (SHIP.radius + 2);
      p.vx = ship.vx * 0.4 + Math.cos(back + spread) * speed;
      p.vy = ship.vy * 0.4 + Math.sin(back + spread) * speed;
      p.life = 0.35 + random() * 0.25;
      p.maxLife = p.life;
      p.size = 2 + random() * 2;
      p.color = random() < 0.5 ? '#ffb347' : '#fff3b0';
    }
  }

  function spawnBurst(x, y, color) {
    for (let count = 0; count < 14; count += 1) {
      const p = freeParticle();
      if (p === null) return;
      const a = random() * Math.PI * 2;
      const speed = 40 + random() * 120;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * speed;
      p.vy = Math.sin(a) * speed;
      p.life = 0.5 + random() * 0.5;
      p.maxLife = p.life;
      p.size = 2 + random() * 2;
      p.color = color;
    }
  }

  function reset() {
    const home = bodyById('home');
    for (const body of bodies) {
      body.angle = body.startAngle;
      body.scanned = false;
      body.revealed = !body.hidden;
    }
    placeBodies();
    ship.x = home.x + 64;
    ship.y = home.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.thrusting = false;
    ship.px = ship.x;
    ship.py = ship.y;
    ship.pangle = ship.angle;
    for (const p of particles) p.active = false;
    state.fuel = FUEL.start;
    state.ore = 0;
    state.timeLeft = MISSION.timeLimit;
    state.elapsed = 0;
    state.discovered = 0;
    state.status = 'playing';
    state.score = 0;
    state.log.length = 0;
    state.scanCooldown = 0;
    state.scanFlash = null;
    state.scanTarget = null;
    state.scanProgress = 0;
    state.docked = null;
    lowFuelWarned = false;
    addLog(`Mission: survey ${MISSION.sites} sites, then return to Harborlight.`);
  }

  /** The nearest revealed, unscanned body worth flying to: a survey site or the beacon. */
  function nearestDiscoveryTarget() {
    let best = null;
    let bestDist = Infinity;
    for (const body of bodies) {
      if (!body.revealed || body.scanned) continue;
      if (!SITE_KINDS.includes(body.kind) && body.kind !== 'beacon') continue;
      const d = distance(ship.x, ship.y, body.x, body.y);
      if (d < bestDist) {
        bestDist = d;
        best = body;
      }
    }
    return best;
  }

  function nearestRefuel() {
    let best = null;
    let bestDist = Infinity;
    for (const body of bodies) {
      if (body.kind !== 'station' && body.kind !== 'depot') continue;
      const d = distance(ship.x, ship.y, body.x, body.y);
      if (d < bestDist) {
        bestDist = d;
        best = body;
      }
    }
    return best;
  }

  function inScanRange(body) {
    return distance(ship.x, ship.y, body.x, body.y) <= body.radius + SCAN_REACH;
  }

  /** Start scanning the nearest unscanned revealed body in range; 0 when none can be scanned. */
  function tryScan() {
    if (state.status !== 'playing' || state.scanCooldown > 0 || state.scanTarget !== null) return 0;
    let target = null;
    let bestDist = Infinity;
    for (const body of bodies) {
      if (!body.revealed || body.scanned) continue;
      // Stations and depots are places to dock, not things to scan.
      if (body.kind === 'station' || body.kind === 'depot') continue;
      const d = distance(ship.x, ship.y, body.x, body.y);
      if (d <= body.radius + SCAN_REACH && d < bestDist) {
        bestDist = d;
        target = body;
      }
    }
    if (target === null) return 0;
    state.scanTarget = target;
    state.scanProgress = 0;
    return EVENT_SCAN;
  }

  /** Finish the scan the ship has been holding: the discovery lands now. */
  function completeScan() {
    const target = state.scanTarget;
    state.scanTarget = null;
    state.scanProgress = 0;
    target.scanned = true;
    state.scanCooldown = SCAN_COOLDOWN;
    state.scanFlash = { body: target, t: 0.9 };
    state.ore += target.ore;
    spawnBurst(target.x, target.y, '#7ee8fa');
    let events = EVENT_SCAN;
    if (SITE_KINDS.includes(target.kind)) {
      state.discovered += 1;
      addLog(`${target.name} surveyed — +${target.ore} ore. (${state.discovered}/${MISSION.sites})`);
      events |= EVENT_DISCOVER;
    } else if (target.kind === 'beacon') {
      const rift = bodyById('rift');
      rift.revealed = true;
      addLog('Beacon decoded — a hidden site revealed: Whisper Rift.');
      events |= EVENT_DISCOVER;
    } else {
      addLog(`${target.name} scanned.`);
    }
    return events;
  }

  /**
   * One fixed step. `thrust` is the wanted thrust vector (x and y each -1..1). With
   * `harmless` set (the title screen's backdrop) the planets drift but nothing is spent,
   * found or lost.
   */
  function step(dt, thrust, harmless) {
    let events = 0;
    // Remember the pose before this step so the renderer can interpolate.
    ship.px = ship.x;
    ship.py = ship.y;
    ship.pangle = ship.angle;
    for (const body of bodies) {
      body.angle += body.spin * dt;
    }
    placeBodies();
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (state.scanFlash !== null) {
      state.scanFlash.t -= dt;
      if (state.scanFlash.t <= 0) state.scanFlash = null;
    }
    if (state.scanCooldown > 0) state.scanCooldown -= dt;
    if (state.status !== 'playing') return events;

    state.elapsed += dt;
    if (!harmless) state.timeLeft = Math.max(0, state.timeLeft - dt);

    const magnitude = Math.min(1, Math.sqrt(thrust.x * thrust.x + thrust.y * thrust.y));
    ship.thrusting = magnitude > 0.05 && state.fuel > 0;
    if (ship.thrusting && !harmless) {
      ship.vx += thrust.x * SHIP.accel * dt;
      ship.vy += thrust.y * SHIP.accel * dt;
      state.fuel = Math.max(0, state.fuel - SHIP.fuelBurn * magnitude * dt);
      spawnExhaust();
    }
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = speedOf(ship);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < SHIP.radius) {
      ship.x = SHIP.radius;
      ship.vx = Math.abs(ship.vx) * 0.3;
    } else if (ship.x > FIELD.width - SHIP.radius) {
      ship.x = FIELD.width - SHIP.radius;
      ship.vx = -Math.abs(ship.vx) * 0.3;
    }
    if (ship.y < SHIP.radius) {
      ship.y = SHIP.radius;
      ship.vy = Math.abs(ship.vy) * 0.3;
    } else if (ship.y > FIELD.height - SHIP.radius) {
      ship.y = FIELD.height - SHIP.radius;
      ship.vy = -Math.abs(ship.vy) * 0.3;
    }

    // A scan needs the ship to hold still in range for its channel; drifting out cancels it.
    if (state.scanTarget !== null) {
      const target = state.scanTarget;
      if (distance(ship.x, ship.y, target.x, target.y) <= target.radius + SCAN_REACH) {
        state.scanProgress += dt / SCAN_CHANNEL;
        if (state.scanProgress >= 1) events |= completeScan();
      } else {
        state.scanTarget = null;
        state.scanProgress = 0;
      }
    }

    // Bodies are solid: the ship slides around them instead of flying through.
    for (const body of [...bodies, { x: SUN.x, y: SUN.y, radius: SUN.radius }]) {
      const dx = ship.x - body.x;
      const dy = ship.y - body.y;
      const dist = Math.hypot(dx, dy);
      const minDist = body.radius + SHIP.radius;
      if (dist > 0 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        ship.x = body.x + nx * minDist;
        ship.y = body.y + ny * minDist;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= into * nx;
          ship.vy -= into * ny;
        }
      }
    }

    // The nose turns toward the direction of travel gradually (SHIP.turnRate), not in a
    // snap: a snapping nose was one of the things that made the flight look jerky.
    const moving = speedOf(ship);
    if (moving > 25) {
      const wanted = Math.atan2(ship.vy, ship.vx);
      let diff = wanted - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ship.angle += diff * Math.min(1, SHIP.turnRate * dt);
    }

    if (!harmless && state.fuel <= FUEL.low && !lowFuelWarned) {
      lowFuelWarned = true;
      addLog('Fuel low — find a depot or return to Harborlight.');
      events |= EVENT_LOW_FUEL;
    }
    if (!harmless && state.fuel > FUEL.low + 10) lowFuelWarned = false;

    // Docking: slow near a station or depot refuels; home with a full survey wins.
    let docked = null;
    for (const body of bodies) {
      if (body.kind !== 'station' && body.kind !== 'depot') continue;
      if (distance(ship.x, ship.y, body.x, body.y) <= body.radius + DOCK_REACH && speedOf(ship) < DOCK_SPEED) {
        docked = body;
        break;
      }
    }
    if (docked !== null && !harmless) {
      if (state.docked === null) {
        addLog(`Docked at ${docked.name}.`);
        events |= EVENT_DOCK;
      }
      state.docked = docked;
      state.fuel = Math.min(FUEL.max, state.fuel + FUEL.refill * dt);
      if (docked.kind === 'station' && state.discovered >= MISSION.sites) {
        state.status = 'won';
        state.score = state.ore + Math.ceil(state.timeLeft) + Math.floor(state.fuel / 2);
        addLog(`Survey complete — ${state.ore} ore brought home.`);
        return events | EVENT_WIN | EVENT_OVER;
      }
    } else {
      state.docked = null;
    }

    if (!harmless && state.fuel <= 0 && speedOf(ship) < 15) {
      state.status = 'stranded';
      addLog('Out of fuel, adrift. The survey ends here.');
      return events | EVENT_OVER;
    }
    if (!harmless && state.timeLeft <= 0) {
      state.status = 'timeout';
      addLog('The survey window closed.');
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    tryScan,
    nearestDiscoveryTarget,
    nearestRefuel,
    inScanRange,
    bodyById,
    speedOf: () => speedOf(ship),
  };
}
