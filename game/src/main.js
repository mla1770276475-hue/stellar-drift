// Stellar Drift — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and victory.
//
// ?seed=N fixes the asteroid field. ?shot=start|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_COLLECT, ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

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

function beep(freq, dur, type) {
  try {
    beep.ctx = beep.ctx || new (window.AudioContext || window.webkitAudioContext)();
    const ctx = beep.ctx;
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // Audio is a garnish: a browser without it still plays.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  renderer.snap(world.state, window.innerWidth || 1280, window.innerHeight || 800);
  let painted = 0;
  function paint() {
    const near = world.interactable();
    renderer.draw(world.state, scene.screen, scene.best, world.state.elapsed, near);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let muted = false;

  function announce(text) {
    status.textContent = text;
  }

  function frame(now) {
    const frameDt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const acts = input.actions();
    if (acts & ACTION_PAUSE && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
      announce(screen === SCREEN_PAUSED ? 'Paused' : 'Playing');
    }
    if (screen === SCREEN_TITLE && acts & ACTION_CONFIRM) {
      world.reset();
      screen = SCREEN_PLAY;
      announce('Playing: chart the planets, recover three relics, bring them home.');
    } else if ((screen === SCREEN_OVER || screen === SCREEN_WIN) && acts & ACTION_CONFIRM) {
      world.reset();
      screen = SCREEN_PLAY;
      announce('Playing again.');
    }
    if (screen === SCREEN_PLAY) {
      accumulator += frameDt;
      const rect = canvas.getBoundingClientRect();
      const shipScreen = renderer.shipScreenPos(world.state);
      const thrust = input.thrust(rect, shipScreen);
      const collect = input.collectHeld() || (acts & ACTION_COLLECT) !== 0;
      let events = 0;
      while (accumulator >= STEP) {
        events |= world.step(STEP, { x: thrust.x, y: thrust.y, collect }, true);
        accumulator -= STEP;
      }
      if (events & EVENT_HIT && !muted) beep(110, 0.18, 'sawtooth');
      if ((events & (EVENT_WIN | EVENT_OVER)) !== 0) {
        if (events & EVENT_WIN) {
          screen = SCREEN_WIN;
          if (world.state.score > best) {
            best = world.state.score;
            saveBest(best);
          }
          if (!muted) beep(660, 0.4, 'sine');
          announce('Mission complete. All relics home.');
        } else {
          screen = SCREEN_OVER;
          if (world.state.score > best) {
            best = world.state.score;
            saveBest(best);
          }
          if (!muted) beep(70, 0.5, 'sawtooth');
          announce('Mission lost.');
        }
      }
      if (acts & ACTION_COLLECT && muted === false && world.state.collectCooldown <= 0) {
        // Soft click for the collect key, even when nothing is in range.
        beep(880, 0.05, 'square');
      }
    }
    if (acts & ACTION_PAUSE && screen === SCREEN_TITLE) muted = !muted;
    const near = world.interactable();
    renderer.draw(world.state, screen, best, world.state.elapsed, near);
    requestAnimationFrame(frame);
  }

  // Mute lives on the M key, read straight off keydown so it works anywhere.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') muted = !muted;
  });

  world.reset();
  announce('Stellar Drift. Press Enter to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
