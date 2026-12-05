// Astral Survey — boot, fixed-step loop with render interpolation,
// screens, and ?shot= staging for screenshots.

import { FIELD_W, FIELD_H } from './config.js';
import { createWorld, stepWorld, startMission } from './world.js';
import { drawScene } from './render.js';
import { input, attachInput, moveVector, consumeConfirm, consumePause, consumeMute } from './input.js';
import { ensureAudio, setMuted, playEvent } from './audio.js';
import { stageScene } from './shots.js';

const DT = 1 / 60;
const MAX_FRAME = 0.25;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot') || '';

const world = createWorld(seed);

// Fit the 1280x720 canvas into the window, keeping the aspect ratio.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD_W, window.innerHeight / FIELD_H);
  canvas.style.width = `${Math.floor(FIELD_W * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// Convert a client (mouse) point to logical field coordinates.
function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * FIELD_W,
    y: ((clientY - rect.top) / rect.height) * FIELD_H,
  };
}

attachInput(canvas, toLogical);

// Build one frame's input from the keys / waypoint.
function readInput() {
  const move = moveVector();
  if (move) {
    return { mx: move.x, my: move.y, scan: input.scan, confirm: false };
  }
  if (input.waypoint) {
    const ship = world.ship;
    const dx = input.waypoint.x - ship.x;
    const dy = input.waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 18) {
      input.waypoint = null;
      return { mx: 0, my: 0, scan: input.scan, confirm: false };
    }
    return { mx: dx / dist, my: dy / dist, scan: input.scan, confirm: false };
  }
  return { mx: 0, my: 0, scan: input.scan, confirm: false };
}

function drainEvents() {
  for (const event of world.events) playEvent(event);
  world.events.length = 0;
}

// --- Screenshot staging: run a scene synchronously, paint it twice,
// then signal readiness. No game loop runs in this mode.
if (shot) {
  const state = stageScene(world, shot);
  drawScene(ctx, world, 1);
  drawScene(ctx, world, 1);
  window.__shotReady = true;
  window.__shotState = state;
} else {
  // --- Live game loop.
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let frameTime = (now - last) / 1000;
    last = now;
    if (frameTime > MAX_FRAME) frameTime = MAX_FRAME;
    if (frameTime < 0) frameTime = 0;
    acc += frameTime;

    // Edge-triggered controls.
    if (consumeMute()) {
      world.muted = !world.muted;
      setMuted(world.muted);
    }
    if (consumePause()) {
      if (world.phase === 'playing') world.phase = 'paused';
      else if (world.phase === 'paused') world.phase = 'playing';
    }
    const confirm = consumeConfirm();
    if (confirm) {
      ensureAudio();
      if (world.phase === 'title' || world.phase === 'won' || world.phase === 'lost') {
        startMission(world);
      }
    }

    let steps = 0;
    while (acc >= DT && steps < 5) {
      stepWorld(world, readInput(), DT);
      acc -= DT;
      steps += 1;
    }
    if (steps === 5) acc = 0; // drop backlog rather than spiral

    drainEvents();
    const alpha = world.phase === 'playing' ? acc / DT : 1;
    drawScene(ctx, world, alpha);
  }

  window.addEventListener('pointerdown', ensureAudio, { once: true });
  window.addEventListener('keydown', ensureAudio, { once: true });
  requestAnimationFrame(frame);
}
