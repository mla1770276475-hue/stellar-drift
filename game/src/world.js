// Stellar Drift — the game's rules and state, with no drawing and no browser in it:
// the ship, planets, asteroids, scanning, collecting, fuel, hull, score, win and loss.
// step() advances one fixed step and returns what happened as bit flags.
import { ASTEROIDS, PLANETS, SCORE, SHIP, WIN_ARTIFACTS, WORLD } from './config.js';
import { range } from './random.js';

export const EVENT_CHART = 1;
export const EVENT_COLLECT = 2;
export const EVENT_HIT = 4;
export const EVENT_WIN = 8;
export const EVENT_OVER = 16;
export const EVENT_REFUEL = 32;

const FLAVOUR_CHART = [
  'Survey complete.',
  'Mapped and logged.',
  'Charts updated.',
  'Worth the trip.',
];

function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const ship = {
    x: 0, y: 0, vx: 0, vy: 0, angle: 0,
    fuel: SHIP.fuelMax, hull: SHIP.hullMax,
    thrusting: false, invulnerable: 0,
  };
  const planets = PLANETS.map((p) => ({ ...p, charted: false, collected: false }));
  const asteroids = [];
  for (let i = 0; i < ASTEROIDS.count; i += 1) {
    asteroids.push({ x: 0, y: 0, vx: 0, vy: 0, radius: 0, spin: 0, angle: 0 });
  }
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = layer === 0 ? 130 : layer === 1 ? 90 : 50;
    for (let i = 0; i < count; i += 1) {
      stars.push({ x: random() * WORLD.width, y: random() * WORLD.height, layer, size: layer === 0 ? 1 : layer === 1 ? 1.6 : 2.4, tw: random() * Math.PI * 2 });
    }
  }
  const state = {
    ship, planets, asteroids, stars,
    minerals: 0, artifacts: 0, score: 0,
    elapsed: 0, won: false, over: false, overReason: '',
    log: [], logSeq: 0, collectCooldown: 0,
  };

  function addLog(text) {
    state.logSeq += 1;
    state.log.push({ seq: state.logSeq, at: state.elapsed, text });
    if (state.log.length > 6) state.log.shift();
  }

  function placeAsteroids() {
    for (const a of asteroids) {
      // Keep the spawn corridor around Hearth Station clear.
      let x = 0;
      let y = 0;
      do {
        x = range(random, 60, WORLD.width - 60);
        y = range(random, 60, WORLD.height - 60);
      } while (distance(x, y, 320, 1500) < 420);
      a.x = x;
      a.y = y;
      const ang = random() * Math.PI * 2;
      const sp = range(random, ASTEROIDS.minSpeed, ASTEROIDS.maxSpeed);
      a.vx = Math.cos(ang) * sp;
      a.vy = Math.sin(ang) * sp;
      a.radius = range(random, ASTEROIDS.minRadius, ASTEROIDS.maxRadius);
      a.spin = range(random, -0.8, 0.8);
      a.angle = random() * Math.PI * 2;
    }
  }

  function reset() {
    ship.x = 320;
    ship.y = 1380;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.fuel = SHIP.fuelMax;
    ship.hull = SHIP.hullMax;
    ship.thrusting = false;
    ship.invulnerable = 0;
    for (const p of planets) {
      p.charted = false;
      p.collected = false;
    }
    placeAsteroids();
    state.minerals = 0;
    state.artifacts = 0;
    state.score = 0;
    state.elapsed = 0;
    state.won = false;
    state.over = false;
    state.overReason = '';
    state.log = [];
    state.logSeq = 0;
    state.collectCooldown = 0;
    addLog('Launched from Hearth Station. Three relics out there — bring them home.');
  }

  function nearestPlanet(maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const p of planets) {
      const d = distance(ship.x, ship.y, p.x, p.y) - p.radius;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** The planet close enough to interact with right now, if any. */
  function interactable() {
    const p = nearestPlanet(SHIP.scanRange);
    if (!p) return null;
    const d = distance(ship.x, ship.y, p.x, p.y) - p.radius;
    return { planet: p, dist: d };
  }

  function dockedAtStation() {
    const home = planets[0];
    return distance(ship.x, ship.y, home.x, home.y) - home.radius < 90;
  }

  function step(dt, input, allowInput) {
    // input: {x, y} thrust direction (-1..1 each), collect: boolean
    if (state.over || state.won) return 0;
    let events = 0;
    state.elapsed += dt;
    if (state.collectCooldown > 0) state.collectCooldown -= dt;
    if (ship.invulnerable > 0) ship.invulnerable -= dt;

    const mag = Math.hypot(input.x, input.y);
    ship.thrusting = false;
    if (allowInput && mag > 0.1 && ship.fuel > 0) {
      const nx = input.x / Math.max(1, mag);
      const ny = input.y / Math.max(1, mag);
      ship.vx += nx * SHIP.thrust * dt;
      ship.vy += ny * SHIP.thrust * dt;
      ship.angle = Math.atan2(ny, nx);
      ship.thrusting = true;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrain * dt);
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    const damp = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= damp;
    ship.vy *= damp;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.x = Math.max(SHIP.radius, Math.min(WORLD.width - SHIP.radius, ship.x));
    ship.y = Math.max(SHIP.radius, Math.min(WORLD.height - SHIP.radius, ship.y));

    // Asteroids drift and wrap.
    for (const a of asteroids) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.angle += a.spin * dt;
      if (a.x < -40) a.x = WORLD.width + 40;
      if (a.x > WORLD.width + 40) a.x = -40;
      if (a.y < -40) a.y = WORLD.height + 40;
      if (a.y > WORLD.height + 40) a.y = -40;
      if (ship.invulnerable <= 0 && distance(ship.x, ship.y, a.x, a.y) < SHIP.radius + a.radius - 2) {
        ship.hull = Math.max(0, ship.hull - ASTEROIDS.damage);
        ship.invulnerable = SHIP.invulnerableSeconds;
        // Bounce the ship away from the rock.
        const dx = ship.x - a.x;
        const dy = ship.y - a.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        ship.vx = (dx / d) * 220;
        ship.vy = (dy / d) * 220;
        events |= EVENT_HIT;
        addLog(`Hull hit by an asteroid — ${Math.round(ship.hull)}% integrity left.`);
        if (ship.hull <= 0) {
          state.over = true;
          state.overReason = 'destroyed';
          events |= EVENT_OVER;
          return events;
        }
      }
    }

    // Planets: auto-chart on approach, collect on command.
    for (const p of planets) {
      const d = distance(ship.x, ship.y, p.x, p.y) - p.radius;
      if (!p.charted && d < SHIP.scanRange) {
        p.charted = true;
        state.score += SCORE.chart;
        events |= EVENT_CHART;
        addLog(`Charted ${p.name} — ${p.blurb} ${FLAVOUR_CHART[Math.floor(random() * FLAVOUR_CHART.length)]}`);
      }
    }
    if (allowInput && input.collect && state.collectCooldown <= 0) {
      const near = nearestPlanet(SHIP.collectRange + 40);
      if (near && near.id !== 'hearth') {
        const d = distance(ship.x, ship.y, near.x, near.y) - near.radius;
        if (d <= SHIP.collectRange && !near.collected) {
          near.collected = true;
          state.collectCooldown = 0.8;
          events |= EVENT_COLLECT;
          if (near.resource === 'fuel') {
            ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + near.amount);
            addLog(`Skimmed ${near.amount} fuel from ${near.name}. Tanks at ${Math.round(ship.fuel)}%.`);
          } else if (near.resource === 'minerals') {
            state.minerals += near.amount;
            state.score += near.amount * SCORE.mineral;
            addLog(`Mined ${near.amount} minerals on ${near.name}. Cargo: ${state.minerals}.`);
          } else if (near.resource === 'artifact') {
            state.artifacts += 1;
            state.score += SCORE.artifact;
            addLog(`Recovered a relic on ${near.name} (${state.artifacts}/${WIN_ARTIFACTS}). Bring them home.`);
          }
        }
      }
    }

    // Home station: refuel, repair, and win.
    if (dockedAtStation()) {
      if (ship.fuel < SHIP.fuelMax || ship.hull < SHIP.hullMax) {
        ship.fuel = SHIP.fuelMax;
        ship.hull = SHIP.hullMax;
        events |= EVENT_REFUEL;
        addLog('Docked at Hearth Station — tanks full, hull patched.');
      }
      if (state.artifacts >= WIN_ARTIFACTS && !state.won) {
        state.won = true;
        state.score += SCORE.win;
        events |= EVENT_WIN;
        addLog(`All ${WIN_ARTIFACTS} relics home. The drift is over — mission complete.`);
      }
    }

    // Adrift: out of fuel and nowhere to refuel.
    if (ship.fuel <= 0 && !state.won) {
      const near = nearestPlanet(SHIP.collectRange + 200);
      const canRefuel = dockedAtStation() || (near && near.resource === 'fuel' && !near.collected);
      if (!canRefuel) {
        state.over = true;
        state.overReason = 'adrift';
        events |= EVENT_OVER;
        addLog('Fuel exhausted, adrift between the stars.');
      }
    }
    return events;
  }

  return { state, reset, step, nearestPlanet, interactable, dockedAtStation };
}
