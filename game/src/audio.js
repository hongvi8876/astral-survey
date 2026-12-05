// Synthesised sound effects with WebAudio — no audio files.
// Everything is guarded: no context exists until the player first
// interacts, and every call is a no-op when muted or unavailable.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = !!value;
}

export function isMuted() {
  return muted;
}

// Call from a user gesture (keydown / click) so the browser allows audio.
export function ensureAudio() {
  if (ctx || muted) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  } catch (err) {
    ctx = null;
  }
}

function tone(freq, dur, type, gain, when = 0, slideTo = 0) {
  if (!ctx || muted) return;
  try {
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch (err) {
    // Audio must never break the game.
  }
}

// Short blip while a scan channels.
export function playScanTick() {
  tone(880, 0.07, 'sine', 0.05);
}

// Two-note chime when a survey completes.
export function playDiscovery() {
  tone(523.25, 0.16, 'sine', 0.12);
  tone(783.99, 0.28, 'sine', 0.12, 0.12);
}

// Soft clunk when docking.
export function playDock() {
  tone(180, 0.14, 'triangle', 0.14, 0, 120);
  tone(320, 0.1, 'sine', 0.08, 0.05);
}

// Rising arpeggio for the win.
export function playWin() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.3, 'sine', 0.12, i * 0.13));
}

// Low falling tone for the loss.
export function playLose() {
  tone(330, 0.5, 'sawtooth', 0.07, 0, 110);
  tone(165, 0.7, 'triangle', 0.1, 0.15, 82);
}

// Quiet UI click.
export function playClick() {
  tone(660, 0.05, 'square', 0.03);
}

export function playEvent(name) {
  switch (name) {
    case 'scan-tick':
      playScanTick();
      break;
    case 'discovery':
      playDiscovery();
      break;
    case 'dock':
      playDock();
      break;
    case 'win':
      playWin();
      break;
    case 'lose':
      playLose();
      break;
    case 'click':
      playClick();
      break;
    default:
      break;
  }
}
