// Stoff mit Falten: Rock und Ärmel.

import { REST, TAU, mix, shell, step, type V3, type Weights } from './kit.ts';

// Rock von y0 (Taille) bis y1 (Saum); fold = Tiefe der Falten am Saum
export function skirt(y0: number, y1: number, fold: number, wide = 1) {
  return shell((u, v) => {
    const a = u * TAU, f = v * (Math.sin(a * 11 + 1.3 * Math.sin(a * 3)) * 0.55 + Math.sin(a * 17 + 2) * 0.25 + Math.sin(a * 29) * 0.12);
    const rx = mix(0.165, 0.225 * wide, Math.pow(v, 0.8)) + f * fold * 0.55, rz = mix(0.125, 0.19 * wide, Math.pow(v, 0.8)) + f * fold * 0.55;
    return [Math.sin(a) * rx, mix(y0, y1, v) + 0.008 * v * Math.sin(a * 5), -Math.cos(a) * rz];
  }, 150, 22, 0.008, { closed: true });
}
const skirtWeights: Weights = (x, y) => {
  const t = step(1.0, 0.62, y) * 0.8, l = step(0.1, -0.1, x);
  return [['pelvis', 1 - t], ['legL', t * l], ['legR', t * (1 - l)]];
};
skirt.weights = skirtWeights;

// Ärmel entlang des Arms: t0..t1 läuft von der Schulter (0) über den Ellbogen (1) bis zum Handgelenk (2)
export function sleeve(side: -1 | 1, t0: number, t1: number, r0: number, r1: number, fold: number) {
  const S = side < 0 ? 'L' : 'R', a = REST['arm' + S].at, b = REST['fore' + S].at, c = REST['hand' + S].at;
  const path = (t: number): V3 => { const [p, q, k] = t < 1 ? [a, b, t] : [b, c, t - 1]; return [mix(p[0], q[0], k), mix(p[1], q[1], k), mix(p[2], q[2], k)]; };
  return shell((u, v) => {
    const w = u * TAU, t = mix(t0, t1, v), p = path(t);
    const r = mix(r0, r1, v) + fold * (Math.sin(w * 7 + v * 5) * 0.5 * v + Math.sin(v * 21 + Math.sin(w) * 2.5) * 0.5 * Math.sin(v * Math.PI));
    return [p[0] + Math.sin(w) * r, p[1], p[2] + Math.cos(w) * r];
  }, 44, Math.ceil((t1 - t0) * 22), 0.007, { closed: true, mid: (p) => [side * 0.245, p[1], 0] });
}
sleeve.weights = (side: -1 | 1): Weights => {
  const S = side < 0 ? 'L' : 'R';
  return (_, y) => { const t = step(1.2, 1.08, y), c = step(1.38, 1.46, y) * 0.5; return [['chest', c], ['arm' + S, (1 - t) * (1 - c)], ['fore' + S, t]]; };
};
