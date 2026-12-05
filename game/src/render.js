// Astral Survey — all drawing. DOM-free: it only reads world state and
// draws into the 2D context it is handed. The ship is drawn with
// render interpolation (alpha blends the previous and current pose).

import {
  FIELD_W,
  FIELD_H,
  PALETTE,
  SCAN_REACH,
  SCAN_CHANNEL,
  SHIP_RADIUS,
  scoreOf,
} from './config.js';
import { mulberry32, range } from './random.js';
import { surveyedCount, formatClock, formatStamp } from './world.js';

const TAU = Math.PI * 2;

// --- Background: seeded starfield + nebula blobs, cached per seed. ---
let bgCache = { seed: -1, stars: [], nebulae: [] };

function background(seed) {
  if (bgCache.seed === seed) return bgCache;
  const rng = mulberry32(seed * 7919 + 13);
  const stars = [];
  for (let i = 0; i < 220; i += 1) {
    stars.push({
      x: rng() * FIELD_W,
      y: rng() * FIELD_H,
      r: 0.5 + rng() * 1.4,
      phase: rng() * TAU,
      speed: 0.4 + rng() * 1.2,
      warm: rng() < 0.25,
    });
  }
  const nebulae = [];
  const colors = ['rgba(64, 90, 180, 0.16)', 'rgba(150, 70, 160, 0.13)', 'rgba(50, 140, 120, 0.12)'];
  for (let i = 0; i < 6; i += 1) {
    nebulae.push({
      x: rng() * FIELD_W,
      y: rng() * FIELD_H,
      r: 140 + rng() * 220,
      color: colors[i % colors.length],
    });
  }
  bgCache = { seed, stars, nebulae };
  return bgCache;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return a + d * t;
}

function drawBackground(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  grad.addColorStop(0, PALETTE.bgTop);
  grad.addColorStop(1, PALETTE.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  const bg = background(world.seed);
  for (const neb of bg.nebulae) {
    const g = ctx.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.r);
    g.addColorStop(0, neb.color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(neb.x - neb.r, neb.y - neb.r, neb.r * 2, neb.r * 2);
  }
  for (const star of bg.stars) {
    const tw = 0.55 + 0.45 * Math.sin(world.time * star.speed + star.phase);
    ctx.globalAlpha = tw;
    ctx.fillStyle = star.warm ? '#ffe9b0' : PALETTE.star;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// --- Bodies, one drawing per kind. ---
function drawBody(ctx, world, body) {
  const { x, y, r } = body;
  ctx.save();
  ctx.translate(x, y);

  switch (body.kind) {
    case 'sun': {
      const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.1);
      glow.addColorStop(0, 'rgba(255, 190, 80, 0.55)');
      glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.1, 0, TAU);
      ctx.fill();
      const core = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
      core.addColorStop(0, '#fff3c4');
      core.addColorStop(0.6, '#ffb347');
      core.addColorStop(1, '#ff7b2f');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      break;
    }
    case 'verdant': {
      ctx.fillStyle = '#2f9e5f';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1e7a45';
      ctx.beginPath();
      ctx.arc(-r * 0.3, r * 0.2, r * 0.42, 0, TAU);
      ctx.arc(r * 0.35, -r * 0.3, r * 0.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(180, 230, 200, 0.5)';
      ctx.beginPath();
      ctx.arc(-r * 0.45, -r * 0.4, r * 0.28, 0, TAU);
      ctx.fill();
      break;
    }
    case 'beacon': {
      const pulse = 0.6 + 0.4 * Math.sin(world.time * 3);
      ctx.strokeStyle = `rgba(142, 242, 255, ${0.5 + 0.4 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 6 + 3 * pulse, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#8ef2ff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, TAU);
      ctx.fill();
      break;
    }
    case 'desert': {
      ctx.fillStyle = '#d9a05b';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#b07f3e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -r * 0.2, r * 0.7, 0.3, Math.PI - 0.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.35, r * 0.55, Math.PI + 0.4, TAU - 0.4);
      ctx.stroke();
      break;
    }
    case 'ice': {
      ctx.fillStyle = '#cfe8f5';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#7fb8d9';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.2);
      ctx.lineTo(-r * 0.1, r * 0.1);
      ctx.lineTo(r * 0.3, -r * 0.5);
      ctx.moveTo(r * 0.1, r * 0.5);
      ctx.lineTo(r * 0.5, r * 0.1);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(-r * 0.35, -r * 0.45, r * 0.25, 0, TAU);
      ctx.fill();
      break;
    }
    case 'gas': {
      const bands = ['#d8b06a', '#b98a4e', '#e8cf9a', '#a87c46', '#d8b06a'];
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.clip();
      bands.forEach((color, i) => {
        ctx.fillStyle = color;
        const y0 = -r + (i * 2 * r) / bands.length;
        ctx.fillRect(-r, y0, r * 2, (2 * r) / bands.length);
      });
      ctx.restore();
      ctx.strokeStyle = 'rgba(120, 80, 30, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
      break;
    }
    case 'derelict': {
      ctx.fillStyle = '#8a94a6';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#5a6373';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.7, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#3a4152';
      ctx.fillRect(-r * 0.5, -r * 0.12, r * 0.7, r * 0.24);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(r * 0.45, -r * 0.35, 2.5, 0, TAU);
      ctx.fill();
      break;
    }
    case 'ringed': {
      ctx.fillStyle = '#c98f5f';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#8a5f36';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.65, 0.4, Math.PI + 0.4);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(230, 200, 150, 0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.7, r * 0.42, -0.35, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(200, 160, 110, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.45, r * 0.34, -0.35, 0, TAU);
      ctx.stroke();
      break;
    }
    case 'asteroids': {
      ctx.fillStyle = '#7d838f';
      const rocks = [
        [-0.5, -0.3, 0.42], [0.4, -0.45, 0.36], [0.55, 0.35, 0.4],
        [-0.35, 0.45, 0.33], [0.05, 0.05, 0.5], [-0.7, 0.15, 0.25], [0.15, -0.65, 0.28],
      ];
      for (const [dx, dy, s] of rocks) {
        ctx.beginPath();
        ctx.arc(dx * r, dy * r, s * r, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(160, 170, 185, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, TAU);
      ctx.stroke();
      break;
    }
    case 'anomaly': {
      const spin = world.time * 0.8;
      ctx.strokeStyle = 'rgba(190, 120, 255, 0.85)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        const a0 = spin + (i * TAU) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.55 + i * 0.18), a0, a0 + Math.PI * 1.1);
        ctx.stroke();
      }
      ctx.fillStyle = '#2a1040';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c77dff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, TAU);
      ctx.fill();
      break;
    }
    case 'station':
    case 'depot': {
      // Metallic hub with docking arms and lights.
      ctx.fillStyle = '#aeb8cc';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#6d7789';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#c8d2e4';
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.fillStyle = body.kind === 'station' ? '#ffd166' : '#7ddf8e';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, TAU);
      ctx.fill();
      const blink = 0.5 + 0.5 * Math.sin(world.time * 2.5);
      ctx.fillStyle = `rgba(255, 90, 80, ${blink})`;
      ctx.beginPath();
      ctx.arc(r * 0.75, -r * 0.75, 2.5, 0, TAU);
      ctx.fill();
      break;
    }
    default:
      break;
  }
  ctx.restore();

  // Name label under the body (small, dim so the map stays readable).
  if (body.kind !== 'sun') {
    ctx.fillStyle = 'rgba(200, 214, 240, 0.75)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(body.name, x, y + r + 14);
  }
  // Surveyed marker.
  if (body.surveyed) {
    ctx.strokeStyle = '#7ddf8e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r + 5, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#7ddf8e';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓', x + r + 8, y - r - 4);
  }
}

// --- The ship: a proper little spaceship, not a triangle. ---
// Fuselage, cockpit canopy, swept wings, engine nacelles, twin flames.
// Drawn in local space, nose pointing +x, then rotated to the heading.
function drawShip(ctx, world, alpha) {
  const ship = world.ship;
  const x = lerp(ship.px, ship.x, alpha);
  const y = lerp(ship.py, ship.y, alpha);
  const angle = lerpAngle(ship.pangle, ship.angle, alpha);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Engine flames (slow flicker so the flight reads smooth, not jittery).
  if (ship.thrusting) {
    const flick = 0.75 + 0.25 * Math.sin(world.time * 6);
    const len = 15 * flick * Math.max(0.2, ship.thrustPower || 0.5);
    for (const side of [-1, 1]) {
      const grad = ctx.createLinearGradient(-13, side * 7, -13 - len, side * 7);
      grad.addColorStop(0, PALETTE.flameA);
      grad.addColorStop(1, 'rgba(255, 120, 71, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-12, side * 7 - 3.5);
      ctx.lineTo(-13 - len, side * 7);
      ctx.lineTo(-12, side * 7 + 3.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Swept wings.
  ctx.fillStyle = PALETTE.shipTrim;
  ctx.beginPath();
  ctx.moveTo(2, 4);
  ctx.lineTo(-14, 13);
  ctx.lineTo(-10, 4);
  ctx.lineTo(-3, 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2, -4);
  ctx.lineTo(-14, -13);
  ctx.lineTo(-10, -4);
  ctx.lineTo(-3, -2);
  ctx.closePath();
  ctx.fill();

  // Engine nacelles.
  ctx.fillStyle = '#c3cede';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(-15, side * 7 - 3, 9, 6, 3);
    ctx.fill();
  }

  // Fuselage: a tapered body with a slight waist, nose to the right.
  const hull = ctx.createLinearGradient(0, -6, 0, 6);
  hull.addColorStop(0, '#ffffff');
  hull.addColorStop(1, '#c9d3e6');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(8, 4.5);
  ctx.lineTo(-8, 5.5);
  ctx.lineTo(-14, 3);
  ctx.lineTo(-14, -3);
  ctx.lineTo(-8, -5.5);
  ctx.lineTo(8, -4.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5a6b8c';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Cockpit canopy.
  ctx.fillStyle = PALETTE.shipCanopy;
  ctx.beginPath();
  ctx.ellipse(7, 0, 5.5, 3.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.ellipse(8.5, -1, 2.4, 1.3, -0.3, 0, TAU);
  ctx.fill();

  // Panel line + tail fin.
  ctx.strokeStyle = 'rgba(90, 107, 140, 0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-4, 4.5);
  ctx.lineTo(-4, -4.5);
  ctx.stroke();
  ctx.fillStyle = PALETTE.shipTrim;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-14, -6);
  ctx.lineTo(-11, 0);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // Waypoint marker.
  if (ship.waypoint) {
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.9)';
    ctx.lineWidth = 2;
    const wx = ship.waypoint.x;
    const wy = ship.waypoint.y;
    ctx.beginPath();
    ctx.arc(wx, wy, 9, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx - 13, wy);
    ctx.lineTo(wx - 5, wy);
    ctx.moveTo(wx + 5, wy);
    ctx.lineTo(wx + 13, wy);
    ctx.moveTo(wx, wy - 13);
    ctx.lineTo(wx, wy - 5);
    ctx.moveTo(wx, wy + 5);
    ctx.lineTo(wx, wy + 13);
    ctx.stroke();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (world.flash) {
    const radius = Math.max(0.1, world.flash.r);
    ctx.globalAlpha = Math.max(0, Math.min(1, world.flash.alpha));
    ctx.strokeStyle = '#8ef2ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(world.flash.x, world.flash.y, radius, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawScanOverlay(ctx, world) {
  const target = world.scanTarget;
  if (!target) return;
  // Faint range circle around the body being scanned.
  ctx.strokeStyle = 'rgba(142, 242, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r + SCAN_REACH, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  // Progress ring around the body while the channel runs.
  if (world.scan.progress > 0) {
    const frac = Math.min(1, world.scan.progress / SCAN_CHANNEL);
    ctx.strokeStyle = PALETTE.scanRing;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.r + 12, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
    ctx.stroke();
  }
}

function drawHud(ctx, world) {
  ctx.fillStyle = PALETTE.hudBar;
  ctx.fillRect(0, 0, FIELD_W, 46);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px system-ui, sans-serif';

  // FUEL bar + number.
  const fuelW = 150;
  const fuelX = 18;
  ctx.fillText('FUEL', fuelX, 24);
  const barX = fuelX + 52;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(barX, 16, fuelW, 14);
  const fuelFrac = Math.max(0, world.fuel / 100);
  ctx.fillStyle = world.fuel < 30 ? PALETTE.fuelLow : PALETTE.fuel;
  ctx.fillRect(barX, 16, fuelW * fuelFrac, 14);
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText(String(Math.round(world.fuel)), barX + fuelW + 8, 24);

  // ORE / TIME / SITES.
  ctx.fillText(`ORE  ${world.ore}`, 320, 24);
  ctx.fillText(`TIME  ${formatClock(world.clock)}`, 480, 24);
  ctx.fillText(`SITES  ${surveyedCount(world)}/8`, 640, 24);
  if (world.best > 0) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(`BEST  ${world.best}`, 800, 24);
  }

  // Controls reminder, right side.
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD fly · click waypoint · SPACE scan · P pause · M mute', FIELD_W - 16, 24);
  ctx.textAlign = 'left';
}

function drawHint(ctx, world) {
  let text = '';
  if (world.dockedId) {
    const body = world.bodies.find((b) => b.id === world.dockedId);
    text = `Docked at ${body ? body.name : 'station'} — refueling…`;
  } else if (world.scanTarget) {
    const target = world.scanTarget;
    if (world.scan.progress > 0) {
      const pct = Math.min(99, Math.floor((world.scan.progress / SCAN_CHANNEL) * 100));
      text = `Scanning ${target.name}… ${pct}% — hold still!`;
    } else {
      text = `Hold SPACE to scan ${target.name}  (+${target.ore} ORE)`;
    }
  }
  if (!text) return;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(6, 12, 28, 0.72)';
  ctx.fillRect((FIELD_W - w) / 2, 56, w, 28);
  ctx.fillStyle = PALETTE.scanRing;
  ctx.fillText(text, FIELD_W / 2, 71);
  ctx.textAlign = 'left';
}

function drawLog(ctx, world) {
  const entries = world.log.slice(-5);
  if (entries.length === 0) return;
  ctx.font = '13px system-ui, sans-serif';
  const lineH = 20;
  const pad = 10;
  const boxW = 470;
  const boxH = entries.length * lineH + pad * 2;
  const boxX = 14;
  const boxY = FIELD_H - boxH - 14;
  ctx.fillStyle = PALETTE.logBg;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  entries.forEach((entry, i) => {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(formatStamp(entry.t), boxX + pad, boxY + pad + i * lineH + lineH / 2);
    ctx.fillStyle = PALETTE.hudText;
    const text = entry.text.length > 62 ? `${entry.text.slice(0, 62)}…` : entry.text;
    ctx.fillText(text, boxX + pad + 44, boxY + pad + i * lineH + lineH / 2);
  });
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(3, 6, 15, 0.72)';
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent || PALETTE.accent;
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText(title, FIELD_W / 2, 210);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '17px system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, FIELD_W / 2, 280 + i * 30);
  });
  ctx.textAlign = 'left';
}

function drawTitle(ctx, world) {
  overlay(ctx, 'ASTRAL SURVEY', [
    'Survey 8 sites across the star map, then dock at Harborlight Station.',
    'Scanning the First Light Beacon reveals a hidden anomaly worth 50 ORE.',
    'If you reveal it, survey it too before you dock home.',
    '',
    'WASD / arrows — fly      Click — set a waypoint',
    'SPACE or E — scan      P — pause      M — mute',
    '',
    'Press SPACE or click to launch',
  ]);
  if (world.best > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Best score: ${world.best}`, FIELD_W / 2, 500);
    ctx.textAlign = 'left';
  }
}

function drawEnd(ctx, world) {
  if (world.phase === 'won') {
    const timeBonus = Math.ceil(Math.max(0, world.clock));
    const fuelBonus = Math.floor(world.fuel / 2);
    overlay(
      ctx,
      'MISSION COMPLETE',
      [
        `All 8 sites surveyed and docked at Harborlight Station.`,
        '',
        `ORE collected      ${world.ore}`,
        `Time bonus         +${timeBonus}`,
        `Fuel bonus         +${fuelBonus}`,
        `SCORE              ${world.score}`,
        `Best               ${world.best}`,
        '',
        'Press SPACE to play again',
      ],
      '#7ddf8e',
    );
  } else {
    overlay(
      ctx,
      'MISSION FAILED',
      [
        world.loseReason ? `Reason: ${world.loseReason}.` : '',
        `Sites surveyed: ${surveyedCount(world)}/8      ORE: ${world.ore}`,
        '',
        'Press SPACE to try again',
      ],
      '#ff7a6b',
    );
  }
}

// Main entry: draw the whole frame. alpha blends the ship between its
// previous and current physics pose (render interpolation).
export function drawScene(ctx, world, alpha = 1) {
  ctx.clearRect(0, 0, FIELD_W, FIELD_H);
  drawBackground(ctx, world);
  for (const body of world.bodies) {
    if (body.hidden && !body.revealed) continue;
    drawBody(ctx, world, body);
  }
  drawParticles(ctx, world);
  drawScanOverlay(ctx, world);
  if (world.phase !== 'title') {
    drawShip(ctx, world, alpha);
  } else {
    // On the title screen the ship sits parked beside Harborlight.
    drawShip(ctx, world, 1);
  }
  if (world.phase === 'playing' || world.phase === 'paused') {
    drawHud(ctx, world);
    drawHint(ctx, world);
    drawLog(ctx, world);
  }
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'paused') {
    overlay(ctx, 'PAUSED', ['Press P to resume', 'M — mute'], '#dfe8ff');
  }
  if (world.phase === 'won' || world.phase === 'lost') drawEnd(ctx, world);
}
