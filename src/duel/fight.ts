// Choreografie: Posen und Zeitpläne beider Schlagszenen. Alles ist eine Funktion der Zeit,
// darum lässt sich jede Stelle anspringen, verlangsamen oder überspringen.

import { blend, change, type Pose } from './rig.ts';
import { step, type V3 } from './kit.ts';

const PI = Math.PI;
export const ROMAN: Pose = {
  pelvis: [0, -0.035, 0], pelvisR: [0, -0.12, 0], chestR: [-0.05, 0.1, 0], headR: [0, 0, 0],
  footL: [-0.01, 0, -0.13], footLR: [0, 0.1, 0], footR: [0.05, 0, 0.13], footRR: [0, -0.6, 0],
  shield: [-0.09, 0.88, -0.35], shieldR: [0, 0.04, 0], weapon: [0.37, 0.9, -0.1], weaponR: [0, 0, 0],
};
const GERMAN: Pose = {
  pelvis: [0.02, -0.06, 0], pelvisR: [0, -0.3, 0], chestR: [-0.12, 0.2, 0.03], headR: [0, 0.1, 0],
  footL: [-0.06, 0, -0.2], footLR: [0, 0.25, 0], footR: [0.09, 0, 0.2], footRR: [0, -0.8, 0],
  shield: [-0.33, 1.06, -0.28], shieldR: [0, 0.38, 0.1], weapon: [0.37, 1.02, -0.14], weaponR: [-0.2, 0, -0.14],
};
const CROUCH = change(GERMAN, { pelvis: [0, -0.2, 0.02], pelvisR: [-0.18, -0.45, 0], chestR: [-0.28, 0.25, 0], headR: [0.3, 0.2, 0], footL: [-0.1, 0, -0.34], footR: [0.12, 0, 0.3], shield: [-0.24, 0.98, -0.42], shieldR: [0.1, 0.25, 0.15], weapon: [0.36, 1.12, 0.05], weaponR: [-1.35, 0.12, 0] });
const ROAR = change(GERMAN, { pelvis: [0, -0.05, -0.02], chestR: [0.16, 0.3, -0.06], headR: [0.28, 0, 0.1], shield: [-0.52, 1.18, -0.16], shieldR: [0, 0.85, 0.25], weapon: [0.44, 1.72, -0.06], weaponR: [-0.35, 0, -0.25] });
const LEAN = change(GERMAN, { pelvis: [0.05, -0.05, 0], pelvisR: [0, 0.35, 0.03], chestR: [-0.04, -0.15, -0.04], headR: [0, -0.35, 0.05], footL: [-0.1, 0, -0.04], footLR: [0, 0.6, 0], footR: [0.08, 0, 0.08], shield: [-0.4, 0.82, -0.12], shieldR: [0.05, 0.7, 0.2], weapon: [0.3, 1.18, -0.3], weaponR: [0.12, 0, 0.2] });
export const WILD = [GERMAN, CROUCH, ROAR, LEAN];
export const GERMAN_IDLE = GERMAN;

// Atmen
export function breathe(p: Pose, t: number): Pose {
  const b = Math.sin(t * 1.6) * 0.5 + 0.5;
  return change(p, { chestR: [p.chestR[0] + 0.018 * b, p.chestR[1] + 0.012 * Math.sin(t * 0.7), p.chestR[2]], headR: [p.headR[0], p.headR[1] + 0.07 * Math.sin(t * 0.43), p.headR[2]], shield: [p.shield[0], p.shield[1] + 0.006 * b, p.shield[2]], pelvis: [p.pelvis[0], p.pelvis[1] - 0.006 * b, p.pelvis[2]] });
}

// Schritte: dist = gelaufene Meter, S = Länge eines Bodenkontakts, w = wie stark der Gang die Pose überschreibt
function walk(p: Pose, dist: number, S: number, lift: number, w: number): Pose {
  if (w <= 0) return p;
  const foot = (phase: number, side: number): [V3, V3] => {
    const f = phase - Math.floor(phase);
    if (f < 0.6) { const k = f / 0.6; return [[side * 0.01, step(0.75, 1, k) * 0.06, S * (k - 0.5)], [step(0.7, 1, k) * -0.5, side * -0.12, 0]]; }
    const k = (f - 0.6) / 0.4; return [[side * 0.01, Math.sin(k * PI) * lift + 0.06 * (1 - k), S * (0.5 - step(0, 1, k))], [-0.5 * (1 - k) + 0.25 * Math.sin(k * PI), side * -0.12, 0]];
  };
  const phi = dist / (S / 0.6), [l, lr] = foot(phi, -1), [r, rr] = foot(phi + 0.5, 1), bob = 0.03 * Math.cos(phi * 4 * PI), sway = 0.1 * Math.sin(phi * 2 * PI);
  const up = (a: V3): V3 => [a[0], a[1] + bob, a[2]];
  const g = change(p, { footL: l, footLR: lr, footR: r, footRR: rr, pelvis: [p.pelvis[0], p.pelvis[1] - 0.05 + bob, p.pelvis[2]], pelvisR: [p.pelvisR[0], sway, p.pelvisR[2]], chestR: [p.chestR[0], p.chestR[1] - sway * 1.5, p.chestR[2]], shield: up(p.shield), weapon: up(p.weapon) });
  return blend(p, g, w);
}

type Ease = 'io' | 'in' | 'out' | 'lin';
const ease = { io: (t: number) => t * t * (3 - 2 * t), in: (t: number) => t * t * t, out: (t: number) => 1 - (1 - t) ** 3, lin: (t: number) => t };
type Key<T> = [number, T, Ease?];
function track<T>(keys: Key<T>[], t: number, mixer: (a: T, b: T, k: number) => T): T {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const [t0, a] = keys[i - 1], [t1, b, e] = keys[i]; return mixer(a, b, ease[e ?? 'io']((t - t0) / (t1 - t0))); }
  return keys[keys.length - 1][1];
}
const num = (a: number, b: number, k: number) => a + (b - a) * k;
const D = Math.SQRT2; // Abstand zweier Felder über Eck

export interface Moment { pose: Pose; s: number; y: number } // s = Weg entlang der Schlagrichtung in Feldern
export interface Script {
  hit: number; end: number;
  attacker(t: number): Moment; victim(t: number): Moment;
  hitAt: V3; // Trefferpunkt am Opfer: seitlich, Höhe, davor (Felder)
}

// ---------- Germane springt den Römer an ----------
const RAISED = change(GERMAN, { pelvis: [0, 0, 0], pelvisR: [0.12, -0.35, 0], chestR: [0.24, -0.4, 0], headR: [-0.1, 0.5, 0], footL: [-0.05, 0.3, -0.24], footLR: [-0.4, 0, 0], footR: [0.04, 0.16, 0.36], footRR: [-1.0, 0, 0], shield: [-0.45, 1.22, -0.2], shieldR: [0, 0.6, 0.35], weapon: [0.33, 1.9, 0.16], weaponR: [-2.0, 0.1, 0] });
const STAB = change(RAISED, { pelvis: [0, -0.06, -0.08], pelvisR: [-0.25, 0.2, 0], chestR: [-0.42, 0.45, 0], headR: [0.12, -0.3, 0], footL: [-0.06, 0.1, -0.36], footLR: [0.2, 0, 0], footR: [0.06, 0.12, 0.38], footRR: [-0.9, 0, 0], shield: [-0.5, 1.12, -0.05], shieldR: [0, 1.0, 0.3], weapon: [0.1, 1.38, -0.56], weaponR: [-2.12, 0.05, 0] });
const LANDED = change(STAB, { pelvis: [0, -0.36, -0.08], pelvisR: [-0.35, 0.25, 0], chestR: [-0.35, 0.35, 0], headR: [0.4, -0.2, 0], footL: [-0.1, 0, -0.42], footLR: [0, 0.1, 0], footR: [0.1, 0.05, 0.42], footRR: [-0.7, -0.4, 0], shield: [-0.52, 0.86, -0.1], weapon: [0.14, 0.92, -0.56], weaponR: [-2.0, 0.05, 0] });
const RUN = change(GERMAN, { pelvisR: [-0.18, -0.1, 0], chestR: [-0.12, -0.05, 0], headR: [0.25, 0.1, 0], shield: [-0.34, 1.1, -0.32], weapon: [0.35, 1.62, 0.06], weaponR: [-1.62, 0.06, 0] });
const BRACE = change(ROMAN, { pelvis: [0, -0.13, 0.05], chestR: [0.02, 0.05, 0], headR: [0.22, 0, 0], footL: [-0.02, 0, -0.2], footR: [0.07, 0, 0.3], shield: [-0.09, 1.08, -0.37], shieldR: [0.3, 0.02, 0], weapon: [0.38, 1.1, 0.04], weaponR: [-1.1, 0.1, 0] });

export const LEAP: Script = {
  hit: 1.62, end: 5.4, hitAt: [0, 0.68, 0.16],
  attacker(t) {
    const s = track<number>([[0.35, 0], [1.22, 0.56, 'in'], [1.7, 0.8, 'lin'], [3.5, 0.8], [4.7, D]], t, num);
    const y = t > 1.2 && t < 1.74 ? 0.4 * 4 * ((t - 1.2) / 0.54) * (1 - (t - 1.2) / 0.54) : 0;
    let pose = track<Pose>([[0, GERMAN], [0.42, CROUCH, 'out'], [0.75, RUN], [1.2, RUN], [1.42, RAISED, 'out'], [1.63, STAB, 'in'], [1.85, LANDED, 'out'], [2.7, LANDED], [3.5, ROAR], [4.0, GERMAN]], t, blend);
    pose = walk(pose, s / 0.56, 0.62, 0.2, step(0.42, 0.7, t) * step(1.24, 1.14, t));
    pose = walk(pose, s / 0.56, 0.5, 0.14, step(3.5, 3.75, t) * step(4.72, 4.45, t));
    return { pose, s, y };
  },
  victim: (t) => ({ pose: track<Pose>([[0, ROMAN], [0.8, ROMAN], [1.25, BRACE], [1.7, BRACE]], t, blend), s: 0, y: 0 }),
};

// ---------- Römer: Marschtritt, Schildstoß, Pilum ----------
const ADVANCE = change(ROMAN, { chestR: [-0.12, 0.05, 0], shield: [-0.09, 0.98, -0.38], weapon: [0.36, 1.5, 0.12], weaponR: [-1.62, 0.02, 0] });
const BASH = change(ADVANCE, { pelvis: [0, -0.12, -0.14], pelvisR: [-0.14, -0.35, 0], chestR: [-0.2, -0.2, 0], headR: [0.2, 0.3, 0], footL: [-0.02, 0, -0.42], footLR: [0, 0, 0], footR: [0.07, 0.04, 0.36], footRR: [-0.5, -0.4, 0], shield: [-0.1, 1.08, -0.66], shieldR: [-0.1, 0.0, 0], weapon: [0.37, 1.56, 0.24], weaponR: [-1.62, 0.02, 0] });
const COCK = change(BASH, { pelvis: [0, -0.1, 0.02], pelvisR: [0, -0.5, 0], chestR: [0.08, -0.45, 0], headR: [0, 0.75, 0], shield: [-0.22, 1.02, -0.4], shieldR: [0, 0.3, 0.05], weapon: [0.36, 1.66, 0.34], weaponR: [-1.66, 0.06, 0] });
const THRUST = change(BASH, { pelvis: [0, -0.2, -0.24], pelvisR: [-0.2, 0.3, 0], chestR: [-0.3, 0.5, 0], headR: [0.3, -0.5, 0], footL: [-0.03, 0, -0.52], footR: [0.07, 0.05, 0.44], footRR: [-0.7, -0.2, 0], shield: [-0.44, 0.98, -0.34], shieldR: [0, 0.75, 0.1], weapon: [0.08, 1.3, -0.72], weaponR: [-1.6, 0.0, 0] });
const HURT = change(GERMAN, { pelvis: [0.03, -0.12, 0.16], pelvisR: [0.2, -0.2, 0], chestR: [0.3, 0.1, 0.1], headR: [0.1, 0.2, 0.1], footL: [-0.06, 0, -0.1], footR: [0.1, 0, 0.42], shield: [-0.58, 1.12, 0.02], shieldR: [0, 1.15, 0.5], weapon: [0.52, 1.2, 0.02], weaponR: [0.25, 0, -0.75] });
const GUARD = change(GERMAN, { pelvis: [0, -0.14, 0.02], shield: [-0.14, 1.12, -0.4], shieldR: [0, 0.08, 0], chestR: [-0.1, 0, 0], weapon: [0.36, 1.2, 0.05], weaponR: [-1.0, 0.1, 0] });

export const WALL: Script = {
  hit: 2.2, end: 5.8, hitAt: [0, 0.68, 0.06],
  attacker(t) {
    const s = track<number>([[0.3, 0], [1.2, 0.42], [1.44, 0.56, 'out'], [3.9, 0.56], [5.1, D]], t, num);
    let pose = track<Pose>([[0, ROMAN], [0.45, ADVANCE], [1.16, ADVANCE], [1.38, BASH, 'out'], [1.55, BASH], [1.95, COCK], [2.06, COCK], [2.2, THRUST, 'in'], [3.2, THRUST], [3.9, ADVANCE], [4.9, ADVANCE], [5.4, ROMAN]], t, blend);
    pose = walk(pose, s / 0.56, 0.46, 0.12, step(0.3, 0.5, t) * step(1.22, 1.1, t));
    pose = walk(pose, s / 0.56, 0.5, 0.12, step(3.8, 4.05, t) * step(5.12, 4.9, t));
    return { pose, s, y: 0 };
  },
  victim: (t) => ({ pose: track<Pose>([[0, GERMAN], [0.6, GERMAN], [1.1, GUARD], [1.34, GUARD], [1.52, HURT, 'out'], [2.2, change(HURT, { headR: [0.25, 0.1, 0.1] })]], t, blend), s: 0, y: 0 }),
};

// Zeitlupe: aus der Uhr der Szene wird die Zeit der Handlung
export function slow(real: number, hit: number): number {
  const a = hit - 0.16, b = hit + 0.34, k = 0.2; // zwischen a und b läuft die Zeit mit 20 %
  if (real < a) return real;
  const r = real - a, long = (b - a) / k;
  return r < long ? a + r * k : b + (r - long);
}
export const slowLength = (s: Script) => s.end + (0.5 / 0.2 - 0.5);
