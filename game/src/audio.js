// Every sound the game makes, synthesized with WebAudio: no audio files, nothing loaded.
// The context is created on the first user gesture, so a silent page never complains.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(startFreq, endFreq, seconds, type, volume, delay) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const at = ctx.currentTime + (delay || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(startFreq, at);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), at + seconds);
      gain.gain.setValueAtTime(volume || 0.12, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + seconds + 0.02);
    } catch {
      // Sound is decoration: a failure here never breaks the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    toggleMuted() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** A short ping when a scan answers. */
    scan() {
      tone(880, 1320, 0.18, 'sine', 0.1);
    },
    /** Two bright notes when a site is discovered. */
    discover() {
      tone(523.25, 523.25, 0.14, 'triangle', 0.12);
      tone(783.99, 783.99, 0.22, 'triangle', 0.12, 0.12);
    },
    /** A soft clunk when the ship docks. */
    dock() {
      tone(180, 120, 0.12, 'square', 0.06);
    },
    /** A rising arpeggio for a completed survey. */
    win() {
      tone(523.25, 523.25, 0.16, 'triangle', 0.12);
      tone(659.25, 659.25, 0.16, 'triangle', 0.12, 0.14);
      tone(783.99, 783.99, 0.16, 'triangle', 0.12, 0.28);
      tone(1046.5, 1046.5, 0.3, 'triangle', 0.12, 0.42);
    },
    /** A low fall for a lost ship. */
    lose() {
      tone(330, 110, 0.5, 'sawtooth', 0.07);
    },
  };
}
