// Töne aus dem Synthesizer: Schritte, Hieb, Bersten, Nachrieseln. Keine Dateien.

let ctx: AudioContext | null = null, noise: AudioBuffer;
function hiss(at: number, length: number, type: BiquadFilterType, from: number, to: number, gain: number, q = 0.8) {
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain(), t = ctx!.currentTime + at;
  s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + length);
  s.connect(f).connect(g).connect(ctx!.destination); s.start(t, Math.random()); s.stop(t + length + 0.05);
}
function thud(at: number, from: number, to: number, length: number, gain: number) {
  const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + at;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + length);
  o.connect(g).connect(ctx!.destination); o.start(t); o.stop(t + length + 0.05);
}
const stepAt = { leap: [0.62, 0.86, 1.08, 1.72, 3.9, 4.25, 4.6], wall: [0.55, 0.85, 1.12, 4.15, 4.5, 4.85] };
export const sound = {
  wake() {
    if (!ctx) { ctx = new AudioContext(); noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    void ctx.resume();
  },
  follow(f: { roman: boolean; heard: number; script: { hit: number } }, t: number) {
    if (!ctx) return;
    const past = (x: number) => f.heard < x && t >= x;
    for (const s of f.roman ? stepAt.wall : stepAt.leap) if (past(s)) { thud(0, 95, 42, 0.16, 0.35); hiss(0, 0.09, 'bandpass', 900, 300, 0.14); }
    if (f.roman && past(1.36)) { thud(0, 150, 50, 0.25, 0.6); hiss(0, 0.18, 'bandpass', 1500, 400, 0.4); }
    if (past(f.script.hit - 0.12)) hiss(0, 0.5, 'bandpass', 500, 2600, 0.16, 2.5);
    if (past(f.script.hit)) {
      thud(0, 130, 28, 1.1, 0.9); hiss(0, 0.9, 'lowpass', f.roman ? 3200 : 5200, 220, 0.7); hiss(0.01, 0.12, 'highpass', 3800, 2200, 0.5);
      for (let i = 0; i < 22; i++) { const at = 0.25 + Math.random() * 2.6; hiss(at, 0.05 + Math.random() * 0.06, 'bandpass', (f.roman ? 700 : 1900) * (0.6 + Math.random()), 400, 0.16 * (1 - at / 3.4), 5); if (i < 9) thud(at, 190 + Math.random() * 120, 70, 0.07, 0.16); }
    }
    f.heard = t;
  },
};
