import { getSoundMuted } from '../data/localStore';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || getSoundMuted()) return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(freq: number, durationMs: number, type: OscillatorType = 'triangle', gainPeak = 0.08, delayMs = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

export function playChessSound(kind: 'move' | 'capture' | 'check' | 'end' | 'notify') {
  try {
    if (kind === 'move') {
      playTone(260, 70, 'triangle', 0.09);
      playTone(170, 50, 'sine', 0.05, 18);
    } else if (kind === 'capture') {
      playTone(360, 85, 'sawtooth', 0.06);
      playTone(150, 95, 'triangle', 0.1, 20);
    } else if (kind === 'check') {
      playTone(580, 120, 'sine', 0.09);
      playTone(760, 140, 'triangle', 0.07, 70);
    } else if (kind === 'end') {
      playTone(440, 120, 'triangle', 0.08, 0);
      playTone(554, 120, 'triangle', 0.08, 90);
      playTone(659, 220, 'triangle', 0.09, 180);
    } else if (kind === 'notify') {
      playTone(520, 90, 'sine', 0.06, 0);
      playTone(660, 120, 'sine', 0.06, 80);
    }
  } catch {
    // ignore Web Audio blocks before gesture
  }
}
