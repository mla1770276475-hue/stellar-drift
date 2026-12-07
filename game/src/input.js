// Stellar Drift — keyboard + mouse input. Arrows/WASD thrust, E or Space collects,
// Enter confirms, P pauses, M mutes. Also exposes a virtual stick for mouse users:
// hold the mouse button and the ship thrusts toward the pointer.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_COLLECT = 4;

const KEYS_THRUST = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    pressed.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onMouseDown(event) {
    mouseDown = true;
    mouseX = event.clientX;
    mouseY = event.clientY;
  }
  function onMouseUp() {
    mouseDown = false;
  }
  function onMouseMove(event) {
    mouseX = event.clientX;
    mouseY = event.clientY;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);

  /** Thrust vector for this frame: keyboard first, mouse hold second. */
  function thrust(canvasRect, shipScreen) {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const dir = KEYS_THRUST[code];
      if (dir) {
        x += dir[0];
        y += dir[1];
      }
    }
    if ((x !== 0 || y !== 0)) return { x, y };
    if (mouseDown && canvasRect && shipScreen) {
      const dx = mouseX - canvasRect.left - shipScreen.x;
      const dy = mouseY - canvasRect.top - shipScreen.y;
      const d = Math.hypot(dx, dy);
      if (d > 24) return { x: dx / d, y: dy / d };
    }
    return { x: 0, y: 0 };
  }

  function actions() {
    let out = 0;
    if (pressed.has('Enter') || pressed.has('NumpadEnter')) out |= ACTION_CONFIRM;
    if (pressed.has('KeyP') || pressed.has('Escape')) out |= ACTION_PAUSE;
    if (pressed.has('KeyE') || pressed.has('Space')) out |= ACTION_COLLECT;
    pressed.clear();
    return out;
  }

  function collectHeld() {
    return held.has('KeyE') || held.has('Space');
  }

  return { thrust, actions, collectHeld };
}
