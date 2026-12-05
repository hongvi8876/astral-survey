// Keyboard and mouse, with no game rules in it: it reports what the player is doing, and
// the caller decides what that means. Clicking the map sets a waypoint the ship steers
// toward until a thrust key is pressed.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas, toLogical) {
  const keys = new Set();
  let actions = 0;
  let waypoint = null;

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    const key = keyName(event);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    // Space both confirms (start / restart) and scans: it must set both actions, or
    // the player could start the game but never scan with the same key.
    if (key === ' ' || key === 'enter') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'escape') actions |= ACTION_PAUSE;
    if (key === ' ' || key === 'e') actions |= ACTION_SCAN;
    if (key === 'm') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyName(event));
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    waypoint = point;
    actions |= ACTION_CONFIRM;
  });

  function thrust() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) y -= 1;
    if (keys.has('s') || keys.has('arrowdown')) y += 1;
    if (x !== 0 || y !== 0) waypoint = null;
    if (x !== 0 && y !== 0) {
      const scale = 1 / Math.sqrt(2);
      x *= scale;
      y *= scale;
    }
    return { x, y, fromKeys: x !== 0 || y !== 0 };
  }

  return {
    thrust,
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The waypoint, or null; cleared when the player thrusts or the ship arrives. */
    getWaypoint() {
      return waypoint;
    },
    clearWaypoint() {
      waypoint = null;
    },
  };
}
