// Skelett und Posen. Eine Pose sagt, wo Becken, Füße, Schild und Waffe sind; Arme und Beine rechnen sich daraus.

import * as THREE from 'three';
import { BONES, GRIP, REST, type Block, type V3 } from './kit.ts';

export const SCALE = 0.56; // Meter → Felder

export interface Pose {
  pelvis: V3; pelvisR: V3; chestR: V3; headR: V3;
  footL: V3; footLR: V3; footR: V3; footRR: V3; // Versatz des Knöchels aus der Ruhelage, Drehung
  shield: V3; shieldR: V3; weapon: V3; weaponR: V3; // Griff im Raum der Figur; Waffe zeigt entlang y
}
const KEYS = ['pelvis', 'pelvisR', 'chestR', 'headR', 'footL', 'footLR', 'footR', 'footRR', 'shield', 'shieldR', 'weapon', 'weaponR'] as const;
export function blend(a: Pose, b: Pose, t: number): Pose {
  const out = {} as Pose;
  for (const k of KEYS) out[k] = [0, 1, 2].map((i) => a[k][i] + (b[k][i] - a[k][i]) * t) as V3;
  return out;
}
export const change = (p: Pose, d: Partial<Pose>): Pose => ({ ...p, ...d });

const v = (a: V3) => new THREE.Vector3(...a);
const euler = (r: V3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ'));
const rest = Object.fromEntries(BONES.map((b) => [b, v(REST[b].at)])) as Record<string, THREE.Vector3>;

// Drehung, die die Achse a (und ungefähr die Richtung pa) auf b (und pb) legt
function frame(d: THREE.Vector3, p: THREE.Vector3): THREE.Quaternion {
  const y = d.clone().normalize(), x = new THREE.Vector3().crossVectors(y, p).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
const turn = (d0: THREE.Vector3, p0: THREE.Vector3, d1: THREE.Vector3, p1: THREE.Vector3) => frame(d1, p1).multiply(frame(d0, p0).invert());

export class Figure {
  group = new THREE.Group();
  bones: THREE.Bone[] = [];
  meshes: THREE.SkinnedMesh[] = [];
  private q: Record<string, THREE.Quaternion> = {};
  private p: Record<string, THREE.Vector3> = {};

  constructor(blocks: Block[], materials: Record<string, THREE.Material>) {
    const inverse: THREE.Matrix4[] = [];
    for (const b of BONES) {
      const bone = new THREE.Bone(); // flach: jede Pose setzt Knochen direkt im Raum der Figur
      bone.position.copy(rest[b]);
      this.bones.push(bone); this.group.add(bone);
      inverse.push(new THREE.Matrix4().makeTranslation(rest[b].clone().negate()));
    }
    const skeleton = new THREE.Skeleton(this.bones, inverse);
    for (const { mat, geo } of blocks) {
      const mesh = new THREE.SkinnedMesh(geo, materials[mat]);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = mat;
      this.meshes.push(mesh); this.group.add(mesh);
    }
    this.group.scale.setScalar(SCALE);
  }
  private set(b: string, p: THREE.Vector3, q: THREE.Quaternion) { this.p[b] = p; this.q[b] = q; }
  // Punkt, der in Ruhe bei `r` liegt, mit Knochen b bewegt
  private carry(b: string, r: THREE.Vector3) { return r.clone().sub(rest[b]).applyQuaternion(this.q[b]).add(this.p[b]); }
  private limb(a: string, m: string, e: string, target: THREE.Vector3, start: THREE.Vector3, pole: THREE.Vector3, pole0: THREE.Vector3) {
    const l1 = rest[a].distanceTo(rest[m]), l2 = rest[m].distanceTo(rest[e]);
    const d = target.clone().sub(start), L = Math.min(d.length(), (l1 + l2) * 0.999), dir = d.normalize();
    const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), k = Math.sqrt(Math.max(0, 1 - c * c));
    const mid = start.clone().addScaledVector(dir, l1 * c).addScaledVector(side, l1 * k), end = start.clone().addScaledVector(dir, L);
    this.set(a, start, turn(rest[m].clone().sub(rest[a]), pole0, mid.clone().sub(start), side));
    this.set(m, mid, turn(rest[e].clone().sub(rest[m]), pole0, end.clone().sub(mid), side));
    return end;
  }
  apply(o: Pose) {
    const pq = euler(o.pelvisR);
    this.set('pelvis', rest.pelvis.clone().add(v(o.pelvis)), pq);
    const cq = pq.clone().multiply(euler(o.chestR));
    this.set('chest', this.carry('pelvis', rest.chest), cq);
    this.set('head', this.carry('chest', rest.head), euler([o.headR[0], o.headR[1], o.headR[2]]).premultiply(cq.clone().slerp(new THREE.Quaternion(), 0.6)));
    const FWD = new THREE.Vector3(0, 0, -1), BACK = new THREE.Vector3(0, 0, 1);
    for (const S of ['L', 'R'] as const) {
      const f = euler(S === 'L' ? o.footLR : o.footRR), ankle = rest['foot' + S].clone().add(v(S === 'L' ? o.footL : o.footR));
      const pole = FWD.clone().applyQuaternion(f).add(FWD.clone().applyQuaternion(pq)).add(new THREE.Vector3(S === 'L' ? -0.25 : 0.25, 0, 0));
      const end = this.limb('leg' + S, 'shin' + S, 'foot' + S, ankle, this.carry('pelvis', rest['leg' + S]), pole, FWD);
      this.set('foot' + S, end, f);
    }
    this.set('shield', v(o.shield), euler(o.shieldR));
    this.set('weapon', v(o.weapon), euler(o.weaponR));
    this.arm('L', this.p.shield.clone().add(new THREE.Vector3(0, 0, 0.06).applyQuaternion(this.q.shield)), new THREE.Vector3(1, 0, 0).applyQuaternion(this.q.shield), new THREE.Vector3(-0.7, -0.6, 0.3).applyQuaternion(cq), BACK);
    this.arm('R', this.p.weapon, new THREE.Vector3(0, 1, 0).applyQuaternion(this.q.weapon), new THREE.Vector3(0.75, -0.5, 0.45).applyQuaternion(cq), BACK);
    BONES.forEach((b, i) => { this.bones[i].position.copy(this.p[b]); this.bones[i].quaternion.copy(this.q[b]); });
  }
  // Arm so stellen, dass die Faust den Griff umschließt
  private arm(S: 'L' | 'R', grip: THREE.Vector3, axis: THREE.Vector3, pole: THREE.Vector3, pole0: THREE.Vector3) {
    const start = this.carry('chest', rest['arm' + S]);
    let along = grip.clone().sub(start).normalize(), q = new THREE.Quaternion(), wrist = grip.clone();
    for (let i = 0; i < 3; i++) {
      const z = axis.clone().multiplyScalar(axis.dot(new THREE.Vector3(S === 'L' ? 1 : 0, 1, -0.3)) < 0 ? 1 : -1);
      const y = along.clone().addScaledVector(z, -along.dot(z)).normalize().negate(), x = new THREE.Vector3().crossVectors(y, z);
      q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      wrist = grip.clone().sub(v(GRIP).applyQuaternion(q));
      const end = this.limb('arm' + S, 'fore' + S, 'hand' + S, wrist, start, pole, pole0);
      along = end.clone().sub(this.p['fore' + S]).normalize();
      wrist = end;
    }
    this.set('hand' + S, wrist, q);
  }
}
