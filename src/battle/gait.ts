// Schrittzyklus aus einer fertigen Bewegung lesen: wo stehen die Füße, wie weit trägt ein Doppelschritt?
import * as THREE from 'three';
import { clamp, type Clips, type Man, type Pose } from './man.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export interface Gait { frames: { foot: [THREE.Vector3, THREE.Vector3]; q: [THREE.Quaternion, THREE.Quaternion]; hip: number }[]; span: number }
export function readGait(m: Man, clips: Clips, name: string, min: number, max: number): Gait {
  const N = 24, c = clips.get(name), frames: Gait['frames'] = [];
  for (let i = 0; i < N; i++) { m.q.forEach((q) => q.identity()); m.clip(clips, name, (i / N) * c.length, 1, V(), new THREE.Quaternion()); const h = m.pos[0], f = (b: string) => m.pos[m.i[b]].clone().sub(V(h.x, 0, h.z)); frames.push({ foot: [f('foL'), f('foR')], q: [m.q[m.i.foL].clone(), m.q[m.i.foR].clone()], hip: h.y }); }
  let v = 0; for (let i = 0; i < N; i++) for (const n of [0, 1]) { const a = frames[i].foot[n], b = frames[(i + 1) % N].foot[n]; if (Math.min(a.y, b.y) < 0.16) v = Math.max(v, ((a.z - b.z) * N) / c.length); }
  return { frames, span: clamp(v * c.length, min, max) };
}
/** Mischt den Zyklus mit Gewicht w über die Füße der Haltung. Gibt die Hüfthöhe zurück. */
export function stride(g: Gait, phase: number, w: number, p: Pose): number {
  const N = g.frames.length, x = (((phase % 1) + 1) % 1) * N, i = Math.floor(x) % N, a = g.frames[i], b = g.frames[(i + 1) % N], u = x - Math.floor(x);
  for (const n of [0, 1] as const) { p.foot[n].lerp(a.foot[n].clone().lerp(b.foot[n], u), w); p.footQ[n].slerp(a.q[n].clone().slerp(b.q[n], u), w); p.toe[n] *= 1 - w; }
  return a.hip + (b.hip - a.hip) * u;
}
