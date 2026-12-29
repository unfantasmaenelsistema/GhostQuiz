const SOUND_STORAGE_KEY = 'ghostquiz_sound_v1';

let audioCtx: AudioContext | null = null;
let soundEnabled = loadSoundPreference();

function loadSoundPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function getContext(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType, gainValue: number, delay = 0): void {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playCorrectSound(): void {
  playTone(523.25, 0.14, 'sine', 0.065, 0);
  playTone(659.25, 0.16, 'sine', 0.065, 0.07);
  playTone(783.99, 0.24, 'triangle', 0.055, 0.14);
}

export function playWrongSound(): void {
  playTone(260, 0.15, 'triangle', 0.05, 0);
  playTone(196, 0.22, 'triangle', 0.045, 0.09);
}

export function playShieldEarnedSound(): void {
  playTone(587.33, 0.12, 'sine', 0.055, 0);
  playTone(880, 0.18, 'sine', 0.06, 0.08);
  playTone(1174.66, 0.26, 'sine', 0.045, 0.16);
}

export function playShieldSavedSound(): void {
  playTone(440, 0.12, 'triangle', 0.05, 0);
  playTone(659.25, 0.2, 'sine', 0.06, 0.07);
}

export function playStartSound(): void {
  playTone(440, 0.12, 'triangle', 0.055, 0);
  playTone(554.37, 0.12, 'triangle', 0.055, 0.09);
  playTone(659.25, 0.12, 'triangle', 0.055, 0.18);
  playTone(880, 0.28, 'sine', 0.07, 0.27);
}

export function playFinishSound(): void {
  playTone(523.25, 0.16, 'sine', 0.065, 0);
  playTone(659.25, 0.16, 'sine', 0.065, 0.1);
  playTone(783.99, 0.18, 'sine', 0.065, 0.2);
  playTone(1046.5, 0.45, 'triangle', 0.07, 0.31);
}

export function playClickSound(): void {
  playTone(560, 0.045, 'sine', 0.025, 0);
}
