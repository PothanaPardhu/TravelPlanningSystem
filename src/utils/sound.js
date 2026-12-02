let audioCtx = null;

export function isSoundEnabled() {
  try {
    return localStorage.getItem('tg_sound_enabled') === 'true';
  } catch {
    return false;
  }
}

export function setSoundEnabled(enabled) {
  try {
    localStorage.setItem('tg_sound_enabled', enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

function getCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration = 0.09, type = 'sine', gainPeak = 0.045, delay = 0) {
  if (!isSoundEnabled()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // ignore audio block
  }
}

export function playClickChime() {
  playTone(620, 0.06, 'sine', 0.03);
}

export function playFlightChime() {
  playTone(523.25, 0.12, 'triangle', 0.035, 0);
  playTone(659.25, 0.14, 'triangle', 0.035, 0.06);
}

export function playCelebrateChime() {
  playTone(523.25, 0.14, 'sine', 0.04, 0);
  playTone(659.25, 0.14, 'sine', 0.04, 0.08);
  playTone(783.99, 0.22, 'sine', 0.045, 0.16);
}
