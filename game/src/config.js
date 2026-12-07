// Stellar Drift — tuning constants. All distances in world pixels, time in seconds.
export const WORLD = { width: 4200, height: 3000 };
export const VIEW = { width: 1280, height: 800 };
export const STEP = 1 / 60;
export const BEST_KEY = 'stellar-drift-best';

export const SHIP = {
  radius: 14,
  thrust: 340, // acceleration while thrusting
  maxSpeed: 320,
  drag: 0.35, // per-second velocity damping
  turn: 0, // 8-way thrust, no turning model
  fuelDrain: 1.1, // fuel per second while thrusting
  fuelMax: 100,
  hullMax: 100,
  collectRange: 46, // extra reach beyond a planet's edge
  scanRange: 260, // distance at which a planet can be charted
  invulnerableSeconds: 1.2,
};

export const ASTEROIDS = { count: 26, minRadius: 10, maxRadius: 26, minSpeed: 12, maxSpeed: 42, damage: 12 };

// Planets: fixed layout so every seed plays the same map; the seed shuffles
// asteroid fields, starfields and flavour text only.
export const PLANETS = [
  { id: 'hearth', name: 'Hearth Station', kind: 'station', x: 320, y: 1500, radius: 46, color: '#7dd3fc', ring: false, resource: 'fuel', amount: 0, blurb: 'Home. Dock to refuel and repair.' },
  { id: 'vesta', name: 'Vesta Prime', kind: 'rocky', x: 950, y: 720, radius: 64, color: '#d97706', ring: false, resource: 'minerals', amount: 40, blurb: 'Rust-red highlands, rich mineral seams.' },
  { id: 'zephyr', name: 'Zephyr', kind: 'gas', x: 1850, y: 520, radius: 96, color: '#a78bfa', ring: true, resource: 'fuel', amount: 60, blurb: 'A banded giant. Skim hydrogen from its clouds.' },
  { id: 'glacies', name: 'Glacies', kind: 'ice', x: 2950, y: 880, radius: 58, color: '#bae6fd', ring: false, resource: 'minerals', amount: 25, blurb: 'Frozen methane seas over buried ore.' },
  { id: 'pyra', name: 'Pyra', kind: 'lava', x: 3450, y: 1950, radius: 72, color: '#f97316', ring: false, resource: 'artifact', amount: 1, blurb: 'A molten world. Something old sleeps in its core.' },
  { id: 'verdant', name: 'Verdant', kind: 'jungle', x: 2250, y: 2450, radius: 80, color: '#4ade80', ring: false, resource: 'artifact', amount: 1, blurb: 'A green world humming with signals.' },
  { id: 'kestrel', name: 'Kestrel Wreck', kind: 'derelict', x: 900, y: 2450, radius: 52, color: '#94a3b8', ring: false, resource: 'artifact', amount: 1, blurb: 'A dead freighter. Its black box is intact.' },
];

export const WIN_ARTIFACTS = 3;
export const SCORE = { chart: 25, mineral: 1, artifact: 100, win: 250 };
