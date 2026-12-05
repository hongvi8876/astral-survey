// Astral Survey — game constants, body table and palette.
// A 2D top-down star map: one ship, Newtonian thrust, scan survey sites,
// dock at stations to refuel, survey all 8 sites and dock home to win.

export const FIELD_W = 1280;
export const FIELD_H = 720;
export const SUN_X = 600;
export const SUN_Y = 360;

export const SHIP_RADIUS = 11;
export const SHIP_ACCEL = 200; // px/s^2 of thrust
export const SHIP_DRAG = 0.45; // exponential drag, 1/s
export const SHIP_MAX_SPEED = 170; // px/s
export const SHIP_TURN_RATE = 4; // rad/s — slow, smooth turn

export const FUEL_MAX = 100;
export const FUEL_BURN = 6; // per second of thrust
export const FUEL_REFILL = 45; // per second while docked

export const CLOCK_START = 180; // mission clock, seconds

export const SCAN_REACH = 85; // scan range beyond a body's radius
export const SCAN_CHANNEL = 2.0; // seconds of holding in range
export const SCAN_COOLDOWN = 1.0; // seconds after a completed scan
export const DOCK_REACH = 26; // dock range beyond a body's radius
export const DOCK_MAX_SPEED = 60; // must be slower than this to dock
export const STRANDED_SPEED = 15; // fuel 0 and slower than this = stranded

// Bodies orbit the sun. angle is degrees around the sun, rate is deg/s of drift.
export const BODIES = [
  { id: 'sun', name: 'Sol', kind: 'sun', orbit: 0, angle: 0, rate: 0, r: 44, ore: 0 },
  { id: 'home', name: 'Harborlight Station', kind: 'station', orbit: 120, angle: 210, rate: 0.25, r: 20, ore: 0, refuel: true },
  { id: 'thistledown', name: 'Thistledown', kind: 'verdant', orbit: 170, angle: 55, rate: 0.18, r: 26, ore: 12 },
  { id: 'beacon', name: 'First Light Beacon', kind: 'beacon', orbit: 190, angle: 315, rate: 0.16, r: 10, ore: 6 },
  { id: 'ember', name: 'Ember Dune', kind: 'desert', orbit: 220, angle: 145, rate: 0.14, r: 22, ore: 14 },
  { id: 'glacier', name: "Glacier's Tear", kind: 'ice', orbit: 250, angle: 255, rate: 0.12, r: 16, ore: 16 },
  { id: 'depot-k', name: 'Depot Kestrel', kind: 'depot', orbit: 260, angle: 20, rate: 0.12, r: 16, ore: 0, refuel: true },
  { id: 'banded', name: 'Banded King', kind: 'gas', orbit: 290, angle: 75, rate: 0.1, r: 40, ore: 22 },
  { id: 'ark', name: 'Silent Ark', kind: 'derelict', orbit: 290, angle: 195, rate: 0.1, r: 22, ore: 34 },
  { id: 'halo', name: 'Halo', kind: 'ringed', orbit: 320, angle: 110, rate: 0.09, r: 28, ore: 26 },
  { id: 'shatter', name: 'The Shatter', kind: 'asteroids', orbit: 320, angle: 230, rate: 0.09, r: 34, ore: 30 },
  { id: 'depot-m', name: 'Depot Meridian', kind: 'depot', orbit: 340, angle: 285, rate: 0.09, r: 16, ore: 0, refuel: true },
  // Hidden until the First Light Beacon is scanned.
  { id: 'rift', name: 'Whisper Rift', kind: 'anomaly', orbit: 340, angle: 170, rate: 0.09, r: 24, ore: 50, hidden: true },
];

// The 8 survey sites that count toward the win (the rift is a bonus 9th).
export const SITE_IDS = ['thistledown', 'beacon', 'ember', 'glacier', 'banded', 'ark', 'halo', 'shatter'];

export const PALETTE = {
  bgTop: '#070d1f',
  bgBottom: '#03060f',
  star: '#ffffff',
  hudBar: 'rgba(6, 12, 28, 0.78)',
  hudText: '#dfe8ff',
  hudDim: '#8fa3c8',
  accent: '#ffd166',
  fuel: '#7ddf8e',
  fuelLow: '#ff7a6b',
  ore: '#ffd166',
  logBg: 'rgba(6, 12, 28, 0.66)',
  scanRing: '#8ef2ff',
  shipHull: '#e8edf5',
  shipTrim: '#3d7bfd',
  shipCanopy: '#9fd8ff',
  flameA: '#ffb347',
  flameB: '#ff7847',
};

// Score: ore + ceil(time left) + floor(fuel / 2).
export function scoreOf(world) {
  return world.ore + Math.ceil(Math.max(0, world.clock)) + Math.floor(world.fuel / 2);
}
