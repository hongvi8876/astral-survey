// Everything the player sees: the star system, the ship, the HUD and the screens. It reads
// the world's state and draws it, and never changes it. The playfield is a fixed 1280x720
// logical area scaled to the window. Animations run on the world's own clock, so a staged
// screenshot is the same frame every time.
import { FIELD, FONT, MISSION, PALETTE, SCAN_REACH, SUN } from './config.js';
import { createRandom } from './random.js';

const TAU = Math.PI * 2;

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function hashSeed(text) {
  let h = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    h ^= text.charCodeAt(index);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const stars = [];
  const starRandom = createRandom(7);
  for (let index = 0; index < 220; index += 1) {
    stars.push({
      x: starRandom() * FIELD.width,
      y: starRandom() * FIELD.height,
      r: 0.5 + starRandom() * 1.4,
      phase: starRandom() * TAU,
      speed: 0.4 + starRandom() * 1.2,
    });
  }
  const nebulae = [
    { x: 220, y: 130, r: 260, color: PALETTE.nebulaA },
    { x: 1050, y: 560, r: 300, color: PALETTE.nebulaB },
    { x: 1080, y: 120, r: 200, color: PALETTE.nebulaC },
    { x: 300, y: 620, r: 220, color: PALETTE.nebulaA },
  ];

  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    offsetX = (canvas.width - FIELD.width * scale) / 2;
    offsetY = (canvas.height - FIELD.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - offsetX) / scale,
      y: (clientY - rect.top - offsetY) / scale,
    };
  }

  function circle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function ring(x, y, r, stroke, width) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function drawStarfield(t) {
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of nebulae) {
      const gradient = ctx.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      gradient.addColorStop(0, nebula.color);
      gradient.addColorStop(1, 'rgba(5,7,13,0)');
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = gradient;
      ctx.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    ctx.globalAlpha = 1;
    for (const star of stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(t * star.speed + star.phase);
      ctx.globalAlpha = twinkle;
      circle(star.x, star.y, star.r, PALETTE.star);
    }
    ctx.globalAlpha = 1;
  }

  function drawSun(t) {
    const glow = ctx.createRadialGradient(SUN.x, SUN.y, SUN.radius * 0.4, SUN.x, SUN.y, SUN.radius * 3.2);
    glow.addColorStop(0, 'rgba(255,154,60,0.55)');
    glow.addColorStop(0.5, 'rgba(255,154,60,0.14)');
    glow.addColorStop(1, 'rgba(255,154,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(SUN.x - SUN.radius * 3.2, SUN.y - SUN.radius * 3.2, SUN.radius * 6.4, SUN.radius * 6.4);
    circle(SUN.x, SUN.y, SUN.radius, PALETTE.sunCore);
    ctx.globalAlpha = 0.5;
    circle(SUN.x - 12, SUN.y - 8, 10, '#ff9a3c');
    circle(SUN.x + 14, SUN.y + 10, 8, '#ff9a3c');
    ctx.globalAlpha = 1;
    ring(SUN.x, SUN.y, SUN.radius + 3, 'rgba(255,215,106,0.5)', 1.5);
    void t;
  }

  function drawOrbit(body) {
    ring(SUN.x, SUN.y, body.orbit, PALETTE.orbit, 1);
  }

  function drawBody(body, t) {
    const { x, y, radius: r } = body;
    if (!body.revealed) return;
    switch (body.kind) {
      case 'station': {
        ring(x, y, r, '#c8d2e0', 3);
        circle(x, y, 7, '#c8d2e0');
        for (let spoke = 0; spoke < 4; spoke += 1) {
          const a = (spoke * Math.PI) / 2 + t * 0.05;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7);
          ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          ctx.strokeStyle = '#8b93a3';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        const blink = 0.5 + 0.5 * Math.sin(t * 4);
        ctx.globalAlpha = blink;
        circle(x, y - r - 4, 2.5, '#9fe870');
        ctx.globalAlpha = 1;
        break;
      }
      case 'depot': {
        ctx.beginPath();
        for (let side = 0; side < 6; side += 1) {
          const a = (side * Math.PI) / 3 - Math.PI / 2;
          const px = x + Math.cos(a) * r;
          const py = y + Math.sin(a) * r;
          if (side === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#5a6b8c';
        ctx.fill();
        ctx.strokeStyle = '#c8d2e0';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        circle(x - 5, y, 4, '#4fc3f7');
        circle(x + 5, y, 4, '#4fc3f7');
        break;
      }
      case 'beacon': {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#7ee8fa';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
        const pulse = (t * 0.8) % 1;
        ctx.globalAlpha = 1 - pulse;
        ring(x, y, 8 + pulse * 22, '#7ee8fa', 1.5);
        ctx.globalAlpha = 1;
        break;
      }
      case 'verdant': {
        circle(x, y, r, '#2e8b57');
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.clip();
        circle(x - 8, y + 4, 12, '#1f6fb2');
        circle(x + 10, y - 8, 9, '#1f6fb2');
        circle(x + 4, y + 12, 7, '#1f6fb2');
        ctx.strokeStyle = 'rgba(238,241,245,0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x - 4, y - 6, 14, 0.4, 1.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + 8, y + 8, 10, 2.4, 3.8);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'desert': {
        circle(x, y, r, '#c96a3b');
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.clip();
        ctx.strokeStyle = '#8f4423';
        ctx.lineWidth = 3;
        for (let dune = -1; dune <= 1; dune += 1) {
          ctx.beginPath();
          ctx.arc(x + dune * 8, y + dune * 10, 16, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case 'ice': {
        circle(x, y, r, '#cfe8f5');
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.clip();
        circle(x - 5, y - 3, 4, '#9fc3d8');
        circle(x + 6, y + 5, 3, '#9fc3d8');
        circle(x + 2, y - 8, 2.5, '#9fc3d8');
        ctx.strokeStyle = '#7fa8c4';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - r, y + 2);
        ctx.lineTo(x + r, y - 4);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'gas': {
        circle(x, y, r, '#d8a35a');
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.clip();
        ctx.fillStyle = '#b97f3e';
        ctx.fillRect(x - r, y - 12, r * 2, 7);
        ctx.fillRect(x - r, y + 8, r * 2, 6);
        ctx.fillStyle = '#e8c88f';
        ctx.fillRect(x - r, y - 2, r * 2, 5);
        ctx.fillStyle = '#c96a3b';
        ctx.beginPath();
        ctx.ellipse(x + 10, y + 12, 12, 6, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'ringed': {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(x, y, r + 18, (r + 18) * 0.32, -0.35, Math.PI, TAU);
        ctx.strokeStyle = 'rgba(210,190,150,0.7)';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.restore();
        circle(x, y, r, '#b08968');
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.clip();
        ctx.fillStyle = '#8f6b4a';
        ctx.fillRect(x - r, y - 6, r * 2, 4);
        ctx.restore();
        ctx.beginPath();
        ctx.ellipse(x, y, r + 18, (r + 18) * 0.32, -0.35, 0, Math.PI);
        ctx.strokeStyle = 'rgba(230,210,170,0.9)';
        ctx.lineWidth = 5;
        ctx.stroke();
        break;
      }
      case 'asteroids': {
        const rockRandom = createRandom(hashSeed(body.id));
        const rocks = [];
        for (let index = 0; index < 7; index += 1) {
          rocks.push({
            dx: (rockRandom() - 0.5) * r * 1.6,
            dy: (rockRandom() - 0.5) * r * 1.6,
            size: 5 + rockRandom() * 9,
            shade: rockRandom(),
          });
        }
        const spin = t * 0.12;
        for (const rock of rocks) {
          const rx = rock.dx * Math.cos(spin) - rock.dy * Math.sin(spin);
          const ry = rock.dx * Math.sin(spin) + rock.dy * Math.cos(spin);
          circle(x + rx, y + ry, rock.size, rock.shade < 0.5 ? '#8b93a3' : '#6b7486');
        }
        ring(x, y, r, 'rgba(139,147,163,0.35)', 1);
        break;
      }
      case 'derelict': {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.4);
        ctx.fillStyle = '#5a6b8c';
        ctx.fillRect(-14, -6, 28, 12);
        ctx.fillStyle = '#2a3450';
        ctx.fillRect(-24, -3, 10, 6);
        ctx.fillRect(14, -3, 10, 6);
        ctx.restore();
        const blink = 0.5 + 0.5 * Math.sin(t * 2.5);
        ctx.globalAlpha = blink;
        circle(x, y - 10, 2.5, '#e5534b');
        ctx.globalAlpha = 1;
        break;
      }
      case 'anomaly': {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 1.8);
        glow.addColorStop(0, 'rgba(168,85,247,0.5)');
        glow.addColorStop(1, 'rgba(168,85,247,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - r * 1.8, y - r * 1.8, r * 3.6, r * 3.6);
        for (let arc = 0; arc < 3; arc += 1) {
          ctx.beginPath();
          ctx.arc(x, y, r * (0.45 + arc * 0.22), t * (0.8 + arc * 0.3) + arc * 2.1, t * (0.8 + arc * 0.3) + arc * 2.1 + 3.6);
          ctx.strokeStyle = arc === 0 ? '#d8b4fe' : '#a855f7';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        circle(x, y, 5, '#f5f3ff');
        break;
      }
      default:
        circle(x, y, r, '#8b93a3');
    }
    // Label: the name once scanned, a question mark while it is still unknown.
    ctx.font = '11px ' + FONT;
    ctx.textAlign = 'center';
    if (body.scanned) {
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(body.name, x, y + r + 16);
    } else {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('?', x, y + r + 16);
    }
    if (body.scanned && body.kind !== 'station' && body.kind !== 'depot') {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '10px ' + FONT;
      ctx.fillText(`+${body.ore} ore`, x, y + r + 29);
    }
  }

  /**
   * The ship, drawn as a proper little spaceship (nose to +x): a tapered fuselage with a
   * bright cockpit canopy, two swept wings, twin engine nacelles, and a flame behind each
   * nacelle while thrusting. The old plain triangle read as a cursor arrow; the wings,
   * canopy and nacelles are what make it read as a ship at a glance. Same collision
   * radius (11) and overall size as before — only the drawing changed.
   * `pose` is the interpolated pose from the loop (or null: draw the physics pose).
   */
  function drawShip(state, t, pose) {
    const ship = pose || state.ship;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      // A slow, gentle flicker (about 9 and 5 Hz) instead of the old 40 Hz buzz, which
      // read as jitter on top of the ship.
      const flicker = 9 + 3 * Math.sin(state.elapsed * 9) + 1.5 * Math.sin(state.elapsed * 5.3);
      for (const side of [-1, 1]) {
        const ny = side * 5.5;
        ctx.beginPath();
        ctx.moveTo(-12, ny - 2.5);
        ctx.lineTo(-12 - flicker, ny);
        ctx.lineTo(-12, ny + 2.5);
        ctx.closePath();
        ctx.fillStyle = PALETTE.flame;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-12, ny - 1.2);
        ctx.lineTo(-12 - flicker * 0.55, ny);
        ctx.lineTo(-12, ny + 1.2);
        ctx.closePath();
        ctx.fillStyle = PALETTE.flameCore;
        ctx.fill();
      }
    }
    // Swept wings, one each side, trailing back from the fuselage.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(2, side * 3.5);
      ctx.lineTo(-13, side * 11);
      ctx.lineTo(-7, side * 4);
      ctx.closePath();
      ctx.fillStyle = PALETTE.shipDark;
      ctx.fill();
      ctx.strokeStyle = PALETTE.shipAccent;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Twin engine nacelles flanking the tail.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-9, side * 5.5, 4.5, 2.6, 0, 0, TAU);
      ctx.fillStyle = PALETTE.shipDark;
      ctx.fill();
      ctx.strokeStyle = PALETTE.shipAccent;
      ctx.lineWidth = 1;
      ctx.stroke();
      circle(-12.5, side * 5.5, 1.2, PALETTE.flameCore);
    }
    // Fuselage: a tapered dart, pointed nose to +x.
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(2, -4.5);
    ctx.lineTo(-11, -3);
    ctx.lineTo(-11, 3);
    ctx.lineTo(2, 4.5);
    ctx.closePath();
    ctx.fillStyle = PALETTE.ship;
    ctx.fill();
    ctx.strokeStyle = PALETTE.shipAccent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Cockpit canopy: a bright ellipse over the front half of the fuselage.
    ctx.beginPath();
    ctx.ellipse(6, 0, 6, 3.2, 0, 0, TAU);
    ctx.fillStyle = PALETTE.canopy;
    ctx.fill();
    ctx.strokeStyle = PALETTE.shipAccent;
    ctx.lineWidth = 1;
    ctx.stroke();
    // A small glint on the canopy so it reads as glass, not paint.
    ctx.beginPath();
    ctx.ellipse(7.5, -1, 2, 1, -0.3, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    // Spine stripe down the centreline, nose to tail.
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-10, 0);
    ctx.strokeStyle = PALETTE.shipAccent;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    void t;
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      circle(p.x, p.y, p.size, p.color);
    }
    ctx.globalAlpha = 1;
  }

  function drawScanFlash(state) {
    const flash = state.scanFlash;
    if (flash === null) return;
    const progress = 1 - flash.t / 0.9;
    ctx.globalAlpha = Math.max(0, 1 - progress);
    ring(flash.body.x, flash.body.y, flash.body.radius + 12 + progress * 70, PALETTE.scan, 2.5);
    ring(flash.body.x, flash.body.y, flash.body.radius + 4 + progress * 40, '#ffffff', 1);
    ctx.globalAlpha = 1;
  }

  function drawScanRange(state) {
    if (state.status !== 'playing') return;
    for (const body of state.bodies) {
      if (!body.revealed || body.scanned) continue;
      // Stations and depots are places to dock, not things to scan.
      if (body.kind === 'station' || body.kind === 'depot') continue;
      const d = Math.hypot(state.ship.x - body.x, state.ship.y - body.y);
      if (d <= body.radius + SCAN_REACH) {
        ctx.setLineDash([6, 6]);
        ring(body.x, body.y, body.radius + SCAN_REACH, 'rgba(126,232,250,0.5)', 1.5);
        ctx.setLineDash([]);
        return;
      }
    }
  }

  function drawWaypoint(waypoint, t) {
    if (waypoint === null) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    ctx.globalAlpha = 0.6 + 0.4 * pulse;
    ctx.strokeStyle = PALETTE.scan;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(waypoint.x - 8, waypoint.y);
    ctx.lineTo(waypoint.x + 8, waypoint.y);
    ctx.moveTo(waypoint.x, waypoint.y - 8);
    ctx.lineTo(waypoint.x, waypoint.y + 8);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawHud(state) {
    ctx.fillStyle = 'rgba(16,20,31,0.85)';
    ctx.fillRect(0, 0, FIELD.width, 46);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, 46, FIELD.width, 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px ' + FONT;
    ctx.fillText('ASTRAL SURVEY', 16, 24);
    // Fuel gauge.
    const fuelX = 210;
    ctx.font = '12px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('FUEL', fuelX, 24);
    ctx.fillStyle = '#1b2233';
    ctx.fillRect(fuelX + 44, 16, 150, 14);
    const fuelFrac = Math.max(0, state.fuel / 100);
    ctx.fillStyle = state.fuel <= 30 ? PALETTE.fuelLow : PALETTE.fuel;
    ctx.fillRect(fuelX + 44, 16, 150 * fuelFrac, 14);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 13px ' + FONT;
    ctx.fillText(String(Math.ceil(state.fuel)), fuelX + 202, 24);
    // Ore, time, sites.
    ctx.fillStyle = PALETTE.ore;
    ctx.font = 'bold 15px ' + FONT;
    ctx.fillText(`ORE ${state.ore}`, 440, 24);
    ctx.fillStyle = PALETTE.time;
    ctx.fillText(`TIME ${formatTime(state.timeLeft)}`, 560, 24);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`SITES ${state.discovered}/${MISSION.sites}`, 690, 24);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px ' + FONT;
    ctx.fillText('P pause · M sound', 1150, 24);
    ctx.textBaseline = 'alphabetic';
  }

  function drawLog(state) {
    const entries = state.log.slice(-5);
    const width = 470;
    const height = 30 + entries.length * 18;
    const x = 14;
    const y = FIELD.height - height - 12;
    ctx.fillStyle = 'rgba(16,20,31,0.82)';
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, width, height);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 11px ' + FONT;
    ctx.fillText('DISCOVERY LOG', x + 12, y + 20);
    ctx.font = '12px ' + FONT;
    entries.forEach((entry, index) => {
      ctx.fillStyle = index === entries.length - 1 ? PALETTE.text : PALETTE.log;
      ctx.fillText(`${formatTime(entry.t)}  ${entry.text}`, x + 12, y + 42 + index * 18);
    });
  }

  function drawScanHint(state) {
    if (state.status !== 'playing') return;
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px ' + FONT;
    if (state.scanTarget !== null) {
      ctx.fillStyle = PALETTE.scan;
      ctx.fillText(`SCANNING ${state.scanTarget.name.toUpperCase()}… hold still`, FIELD.width / 2, 68);
      return;
    }
    for (const body of state.bodies) {
      if (!body.revealed || body.scanned) continue;
      // Stations and depots are places to dock, not things to scan.
      if (body.kind === 'station' || body.kind === 'depot') continue;
      const d = Math.hypot(state.ship.x - body.x, state.ship.y - body.y);
      if (d <= body.radius + SCAN_REACH) {
        ctx.fillStyle = PALETTE.scan;
        ctx.fillText(`IN RANGE — press SPACE to scan ${body.name}`, FIELD.width / 2, 68);
        return;
      }
    }
  }

  function panel(width, height) {
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    ctx.fillStyle = 'rgba(16,20,31,0.92)';
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, width, height);
    return { x, y };
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(5,7,13,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const { x, y } = panel(640, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText('ASTRAL SURVEY', FIELD.width / 2, y + 64);
    ctx.fillStyle = PALETTE.shipAccent;
    ctx.font = '16px ' + FONT;
    ctx.fillText('A deep-space survey run', FIELD.width / 2, y + 96);
    ctx.fillStyle = PALETTE.log;
    ctx.font = '14px ' + FONT;
    ctx.fillText(`Survey ${MISSION.sites} sites across the system, then dock at Harborlight`, FIELD.width / 2, y + 132);
    ctx.fillText('before the window closes. Watch your fuel — depots refuel the ship.', FIELD.width / 2, y + 156);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '13px ' + FONT;
    ctx.fillText('WASD / arrows — thrust    ·    SPACE — scan    ·    Click — set a waypoint', FIELD.width / 2, y + 196);
    ctx.fillText('P — pause    ·    M — sound', FIELD.width / 2, y + 220);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Best score ${best}`, FIELD.width / 2, y + 252);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 16px ' + FONT;
    ctx.fillText('Press Space or click to start', FIELD.width / 2, y + 292);
    void state;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5,7,13,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const { y } = panel(420, 150);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 32px ' + FONT;
    ctx.fillText('PAUSED', FIELD.width / 2, y + 66);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px ' + FONT;
    ctx.fillText('Press P to resume', FIELD.width / 2, y + 104);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(5,7,13,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const won = state.status === 'won';
    const { y } = panel(560, 300);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? PALETTE.gold : PALETTE.fuelLow;
    ctx.font = 'bold 36px ' + FONT;
    ctx.fillText(
      won ? 'SURVEY COMPLETE' : state.status === 'stranded' ? 'STRANDED' : 'TIME UP',
      FIELD.width / 2,
      y + 62,
    );
    ctx.fillStyle = PALETTE.log;
    ctx.font = '14px ' + FONT;
    ctx.fillText(
      won
        ? 'Every site surveyed, and the ship came home.'
        : state.status === 'stranded'
          ? 'Out of fuel, adrift among the stars.'
          : 'The survey window closed.',
      FIELD.width / 2,
      y + 94,
    );
    ctx.fillStyle = PALETTE.text;
    ctx.font = '15px ' + FONT;
    ctx.fillText(`Ore collected  ${state.ore}`, FIELD.width / 2, y + 140);
    ctx.fillText(`Sites surveyed  ${state.discovered}/${MISSION.sites}`, FIELD.width / 2, y + 166);
    ctx.fillText(`Time left  ${formatTime(state.timeLeft)}   ·   Fuel  ${Math.ceil(state.fuel)}`, FIELD.width / 2, y + 192);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 17px ' + FONT;
    ctx.fillText(`Score  ${state.score}     Best  ${best}`, FIELD.width / 2, y + 226);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 15px ' + FONT;
    ctx.fillText('Press Space or click to fly again', FIELD.width / 2, y + 264);
  }

  function draw(state, screen, best, waypoint, pose) {
    const t = state.elapsed;
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    drawStarfield(t);
    for (const body of state.bodies) drawOrbit(body);
    drawSun(t);
    for (const body of state.bodies) {
      drawBody(body, t);
      if (state.scanTarget === body) {
        ctx.beginPath();
        ctx.strokeStyle = PALETTE.scan;
        ctx.lineWidth = 3;
        ctx.arc(body.x, body.y, body.radius + 14, -Math.PI / 2, -Math.PI / 2 + state.scanProgress * Math.PI * 2);
        ctx.stroke();
      }
    }
    drawScanRange(state);
    drawScanFlash(state);
    drawParticles(state);
    drawWaypoint(waypoint, t);
    drawShip(state, t, pose || null);
    drawHud(state);
    drawLog(state);
    drawScanHint(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw, resize, toLogical };
}

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
