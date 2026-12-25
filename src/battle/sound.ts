// Geräusche aus dem Synthesizer, keine Dateien: Holz, Eisen, Bruch, Schritte, Fall, leiser Wind.
import type { SoundName } from './fight.ts';
let ctx: AudioContext | null = null, noise: AudioBuffer, out: GainNode;
function hiss(at: number, len: number, type: BiquadFilterType, from: number, to: number, gain: number, q = 0.8) { const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain(), t = ctx!.currentTime + at; s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len + 0.05); }
function tone(at: number, from: number, to: number, len: number, gain: number, type: OscillatorType = 'sine') { const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + at; o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05); }
/** Geparkt auf Daniels Wunsch (26.12.2026): Schritte und Eisen klingen noch nicht gut. Zum Zurückholen hier streichen. */
const PARKED = new Set<SoundName>(['step', 'metal']);
export const sound = {
  on: true,
  wake() { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); const c = ctx.createDynamicsCompressor(); out.connect(c).connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const w = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); w.buffer = noise; w.loop = true; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0.035; w.connect(f).connect(g).connect(out); w.start(); } void ctx.resume(); },
  play(n: SoundName, p = 1) {
    if (!ctx || !this.on || PARKED.has(n)) return; const r = () => 0.9 + Math.random() * 0.2; out.gain.value = 0.9;
    if (n === 'wood') { tone(0, 190 * r(), 70, 0.16, 0.7 * p); hiss(0, 0.09, 'bandpass', 1400 * r(), 500, 0.8 * p, 1.2); tone(0, 420 * r(), 180, 0.06, 0.25 * p, 'triangle'); }
    if (n === 'metal') { for (const [f, g] of [[1870, 0.16], [2960, 0.12], [4410, 0.09], [6230, 0.05]]) tone(0, f * r(), f * 0.985, 0.35 + Math.random() * 0.3, g * p, 'triangle'); hiss(0, 0.05, 'highpass', 5200, 3000, 0.5 * p); tone(0, 150, 60, 0.12, 0.4 * p); }
    if (n === 'crack') { hiss(0, 0.05, 'highpass', 3800, 1800, 1.0 * p); hiss(0.03, 0.14, 'bandpass', 1900, 420, 0.8 * p, 1); for (let i = 0; i < 6; i++) hiss(0.02 + i * 0.022 * r(), 0.025, 'bandpass', 2600 * r(), 1500, 0.4 * p, 3); tone(0, 240, 60, 0.14, 0.6 * p); }
    if (n === 'flesh') { hiss(0, 0.16, 'lowpass', 900, 160, 0.75 * p); tone(0, 110, 45, 0.18, 0.6 * p); hiss(0.04, 0.2, 'bandpass', 500, 220, 0.25 * p, 2); }
    if (n === 'step') { tone(0, 88 * r(), 42, 0.09, 0.28 * p); hiss(0, 0.06, 'bandpass', 900 * r(), 350, 0.16 * p); }
    if (n === 'swing') hiss(0, 0.22, 'bandpass', 420 * r(), 1500, 0.16 * p, 2);
    if (n === 'draw') { hiss(0, 0.26, 'bandpass', 2400, 5200, 0.22 * p, 3); tone(0.2, 3300, 3250, 0.4, 0.05 * p, 'triangle'); }
    if (n === 'fall') { tone(0, 95, 32, 0.3, 0.8 * p); hiss(0, 0.2, 'lowpass', 700, 120, 0.6 * p); hiss(0.02, 0.15, 'bandpass', 2500, 1500, 0.12 * p, 2); }
    if (n === 'thunder') { hiss(0, 0.12, 'highpass', 5200, 1400, 1.1 * p); hiss(0.02, 0.5, 'lowpass', 2600, 240, 1.2 * p, 0.6); hiss(0.10, 2.4, 'lowpass', 420, 60, 1.1 * p, 0.7); tone(0, 90, 28, 1.6, 0.9 * p); hiss(0.7, 1.9, 'lowpass', 260, 50, 0.7 * p, 0.7); }
    if (n === 'drop') { tone(0, 230 * r(), 90, 0.12, 0.45 * p); hiss(0, 0.08, 'bandpass', 1600, 700, 0.4 * p); tone(0.09, 200 * r(), 90, 0.09, 0.2 * p); }
  },
};
