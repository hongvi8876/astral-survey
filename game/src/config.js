// All tuning numbers and names in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SUN = { x: 600, y: 360, radius: 44 };

export const SHIP = {
  radius: 11,
  accel: 200,
  drag: 0.45,
  maxSpeed: 170,
  /** Fuel burned per second at full thrust. */
  fuelBurn: 6,
  /**
   * How fast the nose turns toward the direction of travel, per second. Kept well below
   * the old snap rate: the ship now swings its nose around gradually instead of jumping,
   * which is what made the flight look jerky.
   */
  turnRate: 4,
};

export const FUEL = {
  max: 100,
  start: 100,
  /** Fuel refilled per second while docked. */
  refill: 45,
  /** Below this the HUD warns and the autopilot heads for a depot. */
  low: 30,
};

/** The mission clock, in seconds, and how many sites a complete survey needs. */
export const MISSION = { timeLimit: 180, sites: 8 };

/** How close the ship must be to scan a body, past the body's own radius. */
export const SCAN_REACH = 85;
/** Seconds of holding still in range to complete a scan. */
export const SCAN_CHANNEL = 2;
/** Seconds between scans. */
export const SCAN_COOLDOWN = 1;
/** The ship must be slower than this to dock at a station or depot. */
export const DOCK_SPEED = 60;
/** Docking distance, past the body's own radius. */
export const DOCK_REACH = 26;

/**
 * Every body in the system. `orbit` is the distance from the sun, `angle` the starting
 * position on that orbit in radians, `spin` how fast it travels around the sun.
 * `kind` decides how it is drawn and what it is: station, depot, beacon, or one of the
 * eight survey sites (verdant, desert, ice, gas, ringed, asteroids, derelict, anomaly).
 * `ore` is what a scan of it is worth. The anomaly starts hidden: scanning the beacon
 * reveals it.
 */
export const BODIES = [
  { id: 'home', name: 'Harborlight Station', kind: 'station', orbit: 120, angle: 3.665, spin: 0.0075, radius: 20, ore: 0 },
  { id: 'thistledown', name: 'Thistledown', kind: 'verdant', orbit: 170, angle: 0.960, spin: 0.0066, radius: 26, ore: 12 },
  { id: 'beacon', name: 'First Light Beacon', kind: 'beacon', orbit: 190, angle: 5.498, spin: 0.0062, radius: 10, ore: 6 },
  { id: 'ember', name: 'Ember Dune', kind: 'desert', orbit: 220, angle: 2.531, spin: 0.0058, radius: 22, ore: 14 },
  { id: 'glacier', name: "Glacier's Tear", kind: 'ice', orbit: 250, angle: 4.451, spin: 0.0055, radius: 16, ore: 16 },
  { id: 'kestrel', name: 'Depot Kestrel', kind: 'depot', orbit: 260, angle: 0.262, spin: 0.0054, radius: 16, ore: 0 },
  { id: 'banded', name: 'Banded King', kind: 'gas', orbit: 290, angle: 1.309, spin: 0.0051, radius: 40, ore: 22 },
  { id: 'ark', name: 'Silent Ark', kind: 'derelict', orbit: 290, angle: 3.403, spin: 0.0051, radius: 22, ore: 34 },
  { id: 'halo', name: 'Halo', kind: 'ringed', orbit: 320, angle: 1.920, spin: 0.0049, radius: 28, ore: 26 },
  { id: 'shatter', name: 'The Shatter', kind: 'asteroids', orbit: 320, angle: 4.014, spin: 0.0049, radius: 34, ore: 30 },
  { id: 'meridian', name: 'Depot Meridian', kind: 'depot', orbit: 340, angle: 5.236, spin: 0.0047, radius: 16, ore: 0 },
  { id: 'rift', name: 'Whisper Rift', kind: 'anomaly', orbit: 340, angle: 2.967, spin: 0.0047, radius: 24, ore: 50, hidden: true },
];

/** The kinds that count toward a complete survey. */
export const SITE_KINDS = ['verdant', 'desert', 'ice', 'gas', 'ringed', 'asteroids', 'derelict', 'anomaly'];

export const PALETTE = {
  space: '#05070d',
  nebulaA: '#1b2a4a',
  nebulaB: '#3a1b4a',
  nebulaC: '#123a2e',
  star: '#dfe8ff',
  sunCore: '#ffd76a',
  sunGlow: '#ff9a3c',
  orbit: '#2a3450',
  ship: '#e8f1ff',
  shipAccent: '#4fc3f7',
  shipDark: '#5a6b8c',
  canopy: '#bfe9ff',
  flame: '#ffb347',
  flameCore: '#fff3b0',
  panel: '#10141f',
  panelEdge: '#2a3450',
  text: '#eef1f5',
  muted: '#8b93a3',
  gold: '#f2c94c',
  fuel: '#4fc3f7',
  fuelLow: '#e5534b',
  ore: '#f2c94c',
  time: '#9fe870',
  scan: '#7ee8fa',
  log: '#aeb8cc',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'astral-survey.best';
