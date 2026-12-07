// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (thrust toward the nearest uncharted or uncollected planet, collect
// when close, skirt asteroids), so the frame is what real play looks like and
// the same seed always gives the same frame.
import { SHIP, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 20;
const END_LIMIT_SECONDS = 900;
const SAMPLE = 1 / 30;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where the ship wants to go next: nearest uncollected planet, else home. */
function targetOf(world, wasteful) {
  const s = world.state.ship;
  let best = null;
  let bestD = Infinity;
  for (const p of world.state.planets) {
    if (p.id === 'hearth' || p.collected) continue;
    const d = dist(s.x, s.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) return best;
  // Everything collected: a careful pilot heads home; a wasteful one keeps
  // wandering and never comes back.
  if (wasteful) {
    let far = null;
    let farD = -1;
    for (const p of world.state.planets) {
      if (p.id === 'hearth') continue;
      const d = dist(s.x, s.y, p.x, p.y);
      if (d > farD) {
        farD = d;
        far = p;
      }
    }
    return far ?? world.state.planets[0];
  }
  return world.state.planets[0];
}

/** Steer toward `target`, dodging the nearest asteroid when it is close. */
function autopilot(world, wasteful) {
  const s = world.state.ship;
  const target = targetOf(world, wasteful);
  let tx = target.x - s.x;
  let ty = target.y - s.y;
  const td = Math.hypot(tx, ty) || 1;
  tx /= td;
  ty /= td;
  // Dodge: if a rock is close ahead, push sideways. A wasteful pilot does not dodge.
  if (!wasteful) {
    for (const a of world.state.asteroids) {
      const d = dist(s.x, s.y, a.x, a.y);
      if (d < 150) {
        const ax = (s.x - a.x) / (d || 1);
        const ay = (s.y - a.y) / (d || 1);
        tx += ax * 1.4;
        ty += ay * 1.4;
      }
    }
  }
  const speed = Math.hypot(s.vx, s.vy);
  const want = wasteful ? 1 : td > 120 ? 1 : Math.max(0, (td - 60) / 120);
  const slow = !wasteful && td < 90 && speed > 60;
  if (slow) {
    // Brake: thrust against velocity.
    const inv = 1 / (speed || 1);
    return { x: -s.vx * inv * 0.9, y: -s.vy * inv * 0.9, collect: false };
  }
  const m = Math.hypot(tx, ty) || 1;
  // A wasteful pilot never lands, so it never refuels: the drift ends adrift.
  return { x: (tx / m) * want, y: (ty / m) * want, collect: !wasteful };
}

/**
 * Set `world` to the named scene (start, play or end) and return the screen to
 * draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { x: 0, y: 0, collect: false }, false);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const wasteful = name === 'end';
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const input = autopilot(world, wasteful);
    const events = world.step(STEP, input, true);
    if (events & EVENT_WIN) break;
    if (events & EVENT_OVER) break;
  }
  if (world.state.won) return { screen: SCREEN_WIN, best: world.state.score };
  if (world.state.over) return { screen: SCREEN_OVER, best: world.state.score };
  return { screen: SCREEN_PLAY, best: world.state.score };
}

export { SAMPLE };
