// Stellar Drift — all drawing. Canvas 2D, camera follows the ship, parallax starfield,
// shaded planets, HUD with resource figures, minimap, discovery log, and the four screens.
import { SHIP, VIEW, WIN_ARTIFACTS, WORLD } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_WIN = 4;

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let camX = 0;
  let camY = 0;

  function resize() {
    const w = window.innerWidth || VIEW.width;
    const h = window.innerHeight || VIEW.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function camera(state, w, h) {
    const tx = Math.max(0, Math.min(WORLD.width - w, state.ship.x - w / 2));
    const ty = Math.max(0, Math.min(WORLD.height - h, state.ship.y - h / 2));
    camX += (tx - camX) * 0.12;
    camY += (ty - camY) * 0.12;
    return { x: camX, y: camY };
  }

  /** Jump the camera straight onto the ship (staged screenshots paint twice). */
  function snap(state, w, h) {
    camX = Math.max(0, Math.min(WORLD.width - w, state.ship.x - w / 2));
    camY = Math.max(0, Math.min(WORLD.height - h, state.ship.y - h / 2));
  }

  function drawStars(state, cam, w, h, t) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, w, h);
    for (const s of state.stars) {
      const par = 1 - s.layer * 0.22;
      let sx = (s.x - cam.x * par) % WORLD.width;
      let sy = (s.y - cam.y * par) % WORLD.height;
      if (sx < 0) sx += WORLD.width;
      if (sy < 0) sy += WORLD.height;
      if (sx > w || sy > h) continue;
      const tw = 0.55 + 0.45 * Math.sin(t * 1.4 + s.tw);
      ctx.globalAlpha = tw * (0.5 + s.layer * 0.22);
      ctx.fillStyle = s.layer === 2 ? '#fde68a' : '#e2e8f0';
      ctx.fillRect(sx, sy, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(p, cam, t) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    if (x < -p.radius - 40 || y < -p.radius - 40 || x > 1400 || y > 900) return;
    if (p.ring) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(196,181,253,0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 1.55, p.radius * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const g = ctx.createRadialGradient(x - p.radius * 0.35, y - p.radius * 0.35, p.radius * 0.1, x, y, p.radius);
    g.addColorStop(0, shade(p.color, 1.35));
    g.addColorStop(0.55, p.color);
    g.addColorStop(1, shade(p.color, 0.35));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface texture: a few darker blotches.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    const seed = p.x * 7 + p.y * 13;
    for (let i = 0; i < 5; i += 1) {
      const a = (seed + i * 1.7) % (Math.PI * 2);
      const r = p.radius * (0.25 + ((seed + i * 3) % 10) / 22);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * p.radius * 0.45, y + Math.sin(a) * p.radius * 0.45, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.kind === 'station') {
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, p.radius + 9, t * 0.4, t * 0.4 + Math.PI * 1.5);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HEARTH', x, y + 4);
    }
    // Name tag + status.
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(226,232,240,0.9)';
    ctx.fillText(p.name, x, y + p.radius + 18);
    if (p.charted) {
      ctx.fillStyle = p.collected ? '#4ade80' : '#facc15';
      ctx.fillText(p.collected ? '✓ surveyed' : 'charted — press E to land', x, y + p.radius + 34);
    }
    // Interaction ring.
    if (p.charted && !p.collected) {
      ctx.strokeStyle = 'rgba(250,204,21,0.5)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, p.radius + SHIP.collectRange, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawAsteroids(state, cam) {
    ctx.fillStyle = '#78716c';
    ctx.strokeStyle = '#57534e';
    for (const a of state.asteroids) {
      const x = a.x - cam.x;
      const y = a.y - cam.y;
      if (x < -40 || y < -40 || x > 1400 || y > 900) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a.angle);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const ang = (i / 8) * Math.PI * 2;
        const rr = a.radius * (0.75 + ((i * 37) % 10) / 28);
        if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawShip(state, cam, t) {
    const s = state.ship;
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.angle + Math.PI / 2);
    if (s.invulnerable > 0 && Math.floor(t * 12) % 2 === 0) ctx.globalAlpha = 0.35;
    // Flame.
    if (s.thrusting) {
      const fl = 16 + Math.random() * 10;
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.lineTo(0, 12 + fl);
      ctx.lineTo(6, 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(11, 12);
    ctx.lineTo(0, 6);
    ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(0, -2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function bar(x, y, w, label, frac, color) {
    ctx.fillStyle = 'rgba(2,6,23,0.72)';
    ctx.fillRect(x - 6, y - 4, w + 12, 24);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y + 11);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 52, y + 2, w - 52, 10);
    ctx.fillStyle = color;
    ctx.fillRect(x + 52, y + 2, Math.max(0, (w - 52) * Math.max(0, Math.min(1, frac))), 10);
  }

  function drawHud(state, w) {
    const s = state.ship;
    bar(14, 12, 210, 'FUEL', s.fuel / SHIP.fuelMax, s.fuel < 25 ? '#ef4444' : '#38bdf8');
    bar(14, 42, 210, 'HULL', s.hull / SHIP.hullMax, s.hull < 30 ? '#ef4444' : '#4ade80');
    ctx.fillStyle = 'rgba(2,6,23,0.72)';
    ctx.fillRect(14, 72, 210, 26);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`⛏ Minerals ${state.minerals}    ◆ Relics ${state.artifacts}/${WIN_ARTIFACTS}    ★ ${state.score}`, 20, 90);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(226,232,240,0.8)';
    ctx.fillText(`T+${Math.floor(state.elapsed)}s`, w - 16, 28);
    ctx.textAlign = 'left';
  }

  function drawMinimap(state, w, h) {
    const mw = 150;
    const mh = 107;
    const x0 = w - mw - 14;
    const y0 = h - mh - 14;
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    ctx.fillStyle = 'rgba(2,6,23,0.72)';
    ctx.fillRect(x0 - 6, y0 - 6, mw + 12, mh + 12);
    for (const p of state.planets) {
      ctx.fillStyle = p.collected ? '#4ade80' : p.charted ? '#facc15' : p.color;
      ctx.beginPath();
      ctx.arc(x0 + p.x * sx, y0 + p.y * sy, p.kind === 'station' ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f8fafc';
    const s = state.ship;
    ctx.beginPath();
    ctx.arc(x0 + s.x * sx, y0 + s.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLog(state, w, h) {
    const lines = state.log.slice(-4);
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    lines.forEach((entry, i) => {
      const y = h - 24 - (lines.length - 1 - i) * 18;
      ctx.fillStyle = 'rgba(2,6,23,0.66)';
      const tw = ctx.measureText(entry.text).width;
      ctx.fillRect(14, y - 13, tw + 12, 17);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(entry.text, 20, y);
    });
    void w;
  }

  function drawPrompt(state, w, h, near) {
    if (!near) return;
    const p = near.planet;
    let text = '';
    if (p.id === 'hearth') text = 'Hearth Station — dock to refuel and repair';
    else if (!p.charted) text = `Approaching ${p.name}…`;
    else if (!p.collected) text = `Press E to land on ${p.name}`;
    else text = `${p.name} — already surveyed`;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(2,6,23,0.78)';
    ctx.fillRect(w / 2 - tw / 2 - 14, h - 84, tw + 28, 30);
    ctx.fillStyle = '#fde68a';
    ctx.fillText(text, w / 2, h - 63);
    ctx.textAlign = 'left';
  }

  function panel(w, h, title, lines, accent) {
    ctx.fillStyle = 'rgba(2,6,23,0.82)';
    const pw = 560;
    const ph = 92 + lines.length * 26;
    ctx.fillRect(w / 2 - pw / 2, h / 2 - ph / 2, pw, ph);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(w / 2 - pw / 2, h / 2 - ph / 2, pw, ph);
    ctx.fillStyle = accent;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, w / 2, h / 2 - ph / 2 + 44);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '15px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 - ph / 2 + 82 + i * 26));
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, t, near) {
    const { w, h } = resize();
    const cam = camera(state, w, h);
    drawStars(state, cam, w, h, t);
    for (const p of state.planets) drawPlanet(p, cam, t);
    drawAsteroids(state, cam);
    if (screen !== SCREEN_TITLE) drawShip(state, cam, t);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state, w);
      drawMinimap(state, w, h);
      drawLog(state, w, h);
      drawPrompt(state, w, h, near);
    }
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(2,6,23,0.55)';
      ctx.fillRect(0, 0, w, h);
      panel(w, h, 'STELLAR DRIFT', [
        'Three relics are scattered across this system. Chart the planets,',
        'land, recover the relics, and bring them home to Hearth Station.',
        '',
        'WASD / arrows — thrust    ·    mouse hold — steer    ·    E — land & collect',
        'P — pause    ·    Watch your fuel: skim Zephyr or dock home to refill.',
        '',
        'Press Enter to launch',
      ], '#38bdf8');
    } else if (screen === SCREEN_PAUSED) {
      panel(w, h, 'PAUSED', ['Press P to resume.'], '#facc15');
    } else if (screen === SCREEN_OVER) {
      const reason = state.overReason === 'adrift'
        ? 'Out of fuel, adrift between the stars.'
        : 'Your ship was torn apart by the rocks.';
      panel(w, h, 'MISSION LOST', [
        reason,
        `Score ${state.score}   ·   Relics ${state.artifacts}/${WIN_ARTIFACTS}   ·   Best ${best}`,
        '',
        'Press Enter to try again',
      ], '#ef4444');
    } else if (screen === SCREEN_WIN) {
      panel(w, h, 'MISSION COMPLETE', [
        `All ${WIN_ARTIFACTS} relics are home. The drift is over.`,
        `Score ${state.score}   ·   Best ${best}`,
        '',
        'Press Enter to fly again',
      ], '#4ade80');
    }
  }

  function shipScreenPos(state, w, h) {
    const cam = { x: camX, y: camY };
    void w;
    void h;
    return { x: state.ship.x - cam.x, y: state.ship.y - cam.y };
  }

  return { draw, resize, shipScreenPos, snap };
}
