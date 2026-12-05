// Keyboard + mouse input for Astral Survey.
// Space sets BOTH confirm and scan (a scan must work from Space alone);
// E scans; P pauses; M mutes; Enter / click confirms on menus.

export const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  scan: false, // held
  confirm: false, // edge: set on keydown, consumed by the boot code
  pause: false, // edge
  mute: false, // edge
  waypoint: null, // { x, y } in logical field coordinates, or null
};

// Unit thrust vector from the held movement keys, or null when none.
export function moveVector() {
  let x = 0;
  let y = 0;
  if (input.left) x -= 1;
  if (input.right) x += 1;
  if (input.up) y -= 1;
  if (input.down) y += 1;
  if (x === 0 && y === 0) return null;
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

export function consumeConfirm() {
  const value = input.confirm;
  input.confirm = false;
  return value;
}

export function consumePause() {
  const value = input.pause;
  input.pause = false;
  return value;
}

export function consumeMute() {
  const value = input.mute;
  input.mute = false;
  return value;
}

function isMoveKey(code) {
  return (
    code === 'KeyW' ||
    code === 'KeyA' ||
    code === 'KeyS' ||
    code === 'KeyD' ||
    code === 'ArrowUp' ||
    code === 'ArrowDown' ||
    code === 'ArrowLeft' ||
    code === 'ArrowRight'
  );
}

// Track the two scan keys separately so releasing one does not drop a scan
// the other is still holding.
let spaceHeld = false;
let eHeld = false;

export function attachInput(canvas, toLogical) {
  window.addEventListener('keydown', (event) => {
    switch (event.code) {
      case 'KeyW':
      case 'ArrowUp':
        input.up = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        input.down = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        input.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        input.right = true;
        break;
      case 'Space':
        // Space is both "confirm" and "scan".
        spaceHeld = true;
        input.scan = true;
        input.confirm = true;
        break;
      case 'KeyE':
        eHeld = true;
        input.scan = true;
        break;
      case 'KeyP':
        if (!event.repeat) input.pause = true;
        break;
      case 'KeyM':
        if (!event.repeat) input.mute = true;
        break;
      case 'Enter':
        input.confirm = true;
        break;
      default:
        return;
    }
    if (isMoveKey(event.code) || event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'ArrowDown') {
      event.preventDefault();
    }
    // Any manual steering cancels the waypoint.
    if (isMoveKey(event.code)) input.waypoint = null;
  });

  window.addEventListener('keyup', (event) => {
    switch (event.code) {
      case 'KeyW':
      case 'ArrowUp':
        input.up = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        input.down = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        input.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        input.right = false;
        break;
      case 'Space':
        spaceHeld = false;
        input.scan = eHeld;
        break;
      case 'KeyE':
        eHeld = false;
        input.scan = spaceHeld;
        break;
      default:
        break;
    }
  });

  window.addEventListener('blur', () => {
    input.up = false;
    input.down = false;
    input.left = false;
    input.right = false;
    input.scan = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    input.waypoint = point;
    input.confirm = true;
  });
}
