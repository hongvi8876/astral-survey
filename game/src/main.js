// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The ship is drawn at an interpolated pose between physics steps, so the motion stays
// smooth even when a frame lands between two steps. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the star system. ?shot=start|play|scan|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DISCOVER, EVENT_DOCK, EVENT_LOW_FUEL, EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (clientX, clientY) => renderer.toLogical(clientX, clientY));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey 8 sites and return to Harborlight.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(
      world.state.status === 'won'
        ? `Survey complete. Score ${world.state.score}. Best ${best}.`
        : `Mission over. Score ${world.state.score}. Best ${best}.`,
    );
  }

  /** Keyboard thrust wins; otherwise the ship steers toward the clicked waypoint. */
  function resolveThrust() {
    const keys = input.thrust();
    if (keys.fromKeys) return { x: keys.x, y: keys.y };
    const waypoint = input.getWaypoint();
    if (waypoint === null) return { x: 0, y: 0 };
    const ship = world.state.ship;
    const dx = waypoint.x - ship.x;
    const dy = waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 12) {
      input.clearWaypoint();
      return { x: 0, y: 0 };
    }
    const cap = Math.max(45, Math.min(300, dist * 1.4));
    const desired = { x: (dx / dist) * cap, y: (dy / dist) * cap };
    let tx = (desired.x - ship.vx) / 240;
    let ty = (desired.y - ship.vy) / 240;
    const magnitude = Math.hypot(tx, ty);
    if (magnitude > 1) {
      tx /= magnitude;
      ty /= magnitude;
    }
    return { x: tx, y: ty };
  }

  function handleEvents(events) {
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_DISCOVER) audio.discover();
    if (events & EVENT_DOCK) audio.dock();
    if (events & EVENT_WIN) audio.win();
    if (events & EVENT_OVER && !(events & EVENT_WIN)) audio.lose();
    if (events & EVENT_LOW_FUEL) announce('Fuel low.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMuted();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) {
      audio.unlock();
      handleEvents(world.tryScan());
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, true);
      return;
    }
    const events = world.step(STEP, resolveThrust(), false);
    handleEvents(events);
    if (events & EVENT_OVER) endGame();
  }

  /**
   * The ship's pose between the last two physics steps: `alpha` is how far into the
   * next step the frame falls (0..1), from the loop's accumulator. Interpolating the
   * position and the nose angle is what keeps the flight looking smooth instead of
   * stepping once per physics tick.
   */
  function interpolatedShip(alpha) {
    const ship = world.state.ship;
    let angleDiff = ship.angle - ship.pangle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    return {
      x: ship.px + (ship.x - ship.px) * alpha,
      y: ship.py + (ship.y - ship.py) * alpha,
      angle: ship.pangle + angleDiff * alpha,
      thrusting: ship.thrusting,
    };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const moving = screen === SCREEN_TITLE || screen === SCREEN_PLAY;
    const alpha = moving ? Math.min(1, Math.max(0, accumulator / STEP)) : 1;
    renderer.draw(world.state, screen, best, input.getWaypoint(), interpolatedShip(alpha));
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Astral Survey. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
