// Ein Mann: Netz mit Skelett. Eine Haltung nennt nur Ziele (Hüfte, Brust, Kopf, Füße, Griffpunkte), Arme und Beine rechnen sich selbst.
// Knochen liegen flach; q[b] ist die Drehung gegenüber der Ruhehaltung im Raum des Mannes (Füße bei 0, Blick nach +z, links = +x).
import * as THREE from 'three';

type V3 = THREE.Vector3; type Q4 = THREE.Quaternion;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const S = ['L', 'R'] as const, ID = new THREE.Quaternion();

/** Griff einer Hand: Punkt, Richtung des Schafts (Daumenseite), Ellbogenrichtung. `over` = Daumen zeigt vom Ziel weg (Speer über der Schulter). */
export interface Hold { at: V3; dir: V3; elbow: V3; grip: number; over: number }
export interface Pose { hip: V3; hipQ: Q4; chestQ: Q4; headQ: Q4; foot: [V3, V3]; footQ: [Q4, Q4]; toe: [number, number]; hold: [Hold, Hold] }
export const newPose = (): Pose => ({ hip: v(0, 1, 0), hipQ: new THREE.Quaternion(), chestQ: new THREE.Quaternion(), headQ: new THREE.Quaternion(), foot: [v(), v()], footQ: [new THREE.Quaternion(), new THREE.Quaternion()], toe: [0, 0],
  hold: [0, 1].map(() => ({ at: v(), dir: v(0, 0, 1), elbow: v(0, -1, -0.4), grip: 1, over: 0 })) as [Hold, Hold] });

const M = new THREE.Matrix4(), M2 = new THREE.Matrix4();
/** Drehung, die (a0, b0) auf (a, b) legt; a genau, b so gut es geht. */
function frame(a0: V3, b0: V3, a: V3, b: V3, out: Q4) {
  const y0 = a0.clone().normalize(), x0 = b0.clone().addScaledVector(y0, -b0.dot(y0)).normalize(), z0 = x0.clone().cross(y0);
  const y1 = a.clone().normalize(), x1 = b.clone().addScaledVector(y1, -b.dot(y1)); if (x1.lengthSq() < 1e-8) x1.set(y1.y, -y1.x, 0.01); x1.normalize(); const z1 = x1.clone().cross(y1);
  M.makeBasis(x0, y0, z0).transpose(); M2.makeBasis(x1, y1, z1).multiply(M); return out.setFromRotationMatrix(M2);
}

export interface Clips { bones: string[]; get(name: string): Clip }
export interface Clip { n: number; length: number; hip: Int16Array; q: Int16Array }
export function readClips(head: { bones: string[]; clips: Record<string, { n: number; at: number }> }, bin: ArrayBuffer): Clips {
  const made: Record<string, Clip> = {}, B = head.bones.length;
  for (const [k, c] of Object.entries(head.clips)) made[k] = { n: c.n, length: (c.n - 1) / 30, hip: new Int16Array(bin, c.at, c.n * 3), q: new Int16Array(bin, c.at + c.n * 6, c.n * B * 4) };
  return { bones: head.bones, get: (n) => made[n] };
}

export class Man {
  readonly group = new THREE.Group(); // steht auf dem Boden, Blick +z
  readonly mesh: THREE.SkinnedMesh;
  readonly names: string[]; readonly i: Record<string, number> = {};
  readonly rest: V3[]; readonly pos: V3[]; readonly q: Q4[];
  private bones: THREE.Bone[]; private tips: Record<string, V3> = {};
  readonly gripRest: [V3, V3]; hipDrop = 0; private apronA = 0; private apronV = 0;
  lateral = v(0, 0, 1);
  readonly kind: 'roman' | 'german';
  constructor(gltf: { scene: THREE.Group }, kind: 'roman' | 'german') {
    this.kind = kind;
    let m!: THREE.SkinnedMesh; gltf.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) m = o as THREE.SkinnedMesh; });
    this.mesh = m; this.bones = m.skeleton.bones; this.names = this.bones.map((b) => b.name); this.names.forEach((n, k) => (this.i[n] = k));
    this.rest = this.bones.map((b) => b.position.clone()); this.pos = this.rest.map((p) => p.clone()); this.q = this.rest.map(() => new THREE.Quaternion());
    for (const [k, p] of Object.entries((m.userData.tips ?? {}) as Record<string, number[]>)) this.tips[k] = v(p[0], p[1], p[2]);
    this.gripRest = kind === 'roman' ? [v(0.303, 0.865, 0.002), v(-0.303, 0.865, 0.002)] : [v(0.283, 0.863, 0.052), v(-0.283, 0.863, 0.052)];
    this.group.add(gltf.scene); m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    const mat = m.material as THREE.MeshStandardMaterial; if (mat.map) mat.map.anisotropy = 6;
  }
  private child(parent: string, name: string) { const p = this.i[parent], c = this.i[name]; return this.pos[c].copy(this.rest[c]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.pos[p]); }
  /** Zweigelenk: Ziel des Endgelenks, `pole` = wohin Knie/Ellbogen zeigen. */
  private limb(up: string, lo: string, end: string, goal: V3, pole: V3, restPole: V3) {
    const a = this.i[up], b = this.i[lo], c = this.i[end], u0 = this.rest[b].clone().sub(this.rest[a]), l0 = this.rest[c].clone().sub(this.rest[b]), A = u0.length(), B = l0.length();
    const s = this.pos[a], d = goal.clone().sub(s); const D = clamp(d.length(), Math.abs(A - B) + 0.02, (A + B) * 0.997); d.normalize();
    const k = (A * A - B * B + D * D) / (2 * D), h = Math.sqrt(Math.max(0, A * A - k * k)), p = pole.clone().addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, -1, 0.01); p.normalize();
    const e = s.clone().addScaledVector(d, k).addScaledVector(p, h), t = s.clone().addScaledVector(d, D);
    frame(u0, restPole, e.clone().sub(s), p, this.q[a]); frame(l0, restPole, t.clone().sub(e), p, this.q[b]); this.pos[b].copy(e); this.pos[c].copy(t);
  }
  /** Haltung → Drehungen aller Knochen. */
  solve(p: Pose) {
    const { q, i, pos } = this; pos[i.pelvis].copy(p.hip); q[i.pelvis].copy(p.hipQ);
    q[i.spine1].copy(p.hipQ).slerp(p.chestQ, 0.3); q[i.spine2].copy(p.hipQ).slerp(p.chestQ, 0.68); q[i.spine3].copy(p.chestQ); q[i.neck].copy(p.chestQ).slerp(p.headQ, 0.5); q[i.head].copy(p.headQ);
    this.trunk();
    S.forEach((s, n) => {
      // Beine
      const kq = p.footQ[n].clone().slerp(p.hipQ, 0.45), pole = v(n ? -0.10 : 0.10, 0, 1).applyQuaternion(kq);
      this.child('pelvis', 'th' + s); this.limb('th' + s, 'ca' + s, 'fo' + s, p.foot[n], pole, v(0, 0, 1)); q[i['fo' + s]].copy(p.footQ[n]); q[i['ba' + s]].copy(p.footQ[n]).multiply(new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), -p.toe[n]));
      // Arme: Schulter geht mit, dann Hand so drehen, dass das Handgelenk möglichst gerade bleibt
      const h = p.hold[n], cl = i['clav' + s], sh = this.rest[i['up' + s]].clone().sub(this.rest[cl]); this.child('spine3', 'clav' + s);
      const mid = this.rest[cl].clone().sub(this.rest[i.spine3]).add(sh).applyQuaternion(q[i.spine3]).add(pos[i.spine3]), to = h.at.clone().sub(mid), local = to.clone().normalize().applyQuaternion(p.chestQ.clone().invert());
      const reach = smooth(0.35, 0.62, to.length()), sg = n ? -1 : 1; // hochziehen, vorschieben
      q[cl].copy(p.chestQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -sg * local.z * 0.30 * reach, sg * clamp(local.y + 0.35, -0.1, 1.2) * 0.34, 'YXZ')));
      this.child('clav' + s, 'up' + s);
      const dir = h.dir.clone().normalize(), thumb = h.over > 0.5 ? dir.clone().negate() : dir, wrist = h.at.clone(), hr = this.rest[i['hand' + s]], k0 = this.rest[i['fin1' + s]].clone().sub(hr), g0 = this.gripRest[n].clone().sub(hr), hq = q[i['hand' + s]];
      for (let r = 0; r < 4; r++) {
        this.limb('up' + s, 'lo' + s, 'hand' + s, wrist, h.elbow, v(0, 0, -1));
        const f = this.pos[i['hand' + s]].clone().sub(this.pos[i['lo' + s]]).normalize(), side = f.clone().addScaledVector(thumb, -f.dot(thumb)); if (side.lengthSq() < 0.02) side.addScaledVector(h.elbow, 0.2); side.normalize();
        const cant = clamp(Math.asin(clamp(f.dot(thumb), -1, 1)) * 0.75, -0.62, 0.62), kd = side.clone().multiplyScalar(Math.cos(cant)).addScaledVector(thumb, Math.sin(cant)), td = thumb.clone().multiplyScalar(Math.cos(cant)).addScaledVector(side, -Math.sin(cant));
        frame(k0, v(0, 0, 1), kd, td, hq); wrist.copy(h.at).sub(g0.clone().applyQuaternion(hq));
      }
    });
    return this;
  }
  private trunk() { this.child('pelvis', 'spine1'); this.child('spine1', 'spine2'); this.child('spine2', 'spine3'); this.child('spine3', 'neck'); this.child('neck', 'head'); }
  /** Fertige Bewegung mit Gewicht w über die aktuelle Haltung legen. `turn`/`at` setzen sie an Ort und Richtung des Mannes. */
  clip(set: Clips, name: string, t: number, w: number, hipBase: V3, turn: Q4, only?: (b: string) => boolean) {
    const c = set.get(name), B = set.bones.length, f = clamp(t * 30, 0, c.n - 1), a = Math.floor(f), b = Math.min(a + 1, c.n - 1), u = f - a, qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), K = 1 / 32767;
    set.bones.forEach((bn, j) => { if (only && !only(bn)) return; const x = (a * B + j) * 4, y = (b * B + j) * 4; qa.set(c.q[x] * K, c.q[x + 1] * K, c.q[x + 2] * K, c.q[x + 3] * K); qb.set(c.q[y] * K, c.q[y + 1] * K, c.q[y + 2] * K, c.q[y + 3] * K); qa.slerp(qb, u).normalize().premultiply(turn); const q = this.q[this.i[bn]]; q.slerp(qa, w); });
    if (!only || only('pelvis')) { const h = v(c.hip[a * 3], c.hip[a * 3 + 1], c.hip[a * 3 + 2]).lerp(v(c.hip[b * 3], c.hip[b * 3 + 1], c.hip[b * 3 + 2]), u).multiplyScalar(1e-4).applyQuaternion(turn).add(this.rest[this.i.pelvis]).add(hipBase); this.pos[this.i.pelvis].lerp(h, w); }
    this.fk();
  }
  fk() { this.trunk(); for (const s of S) { this.child('spine3', 'clav' + s); this.child('clav' + s, 'up' + s); this.child('up' + s, 'lo' + s); this.child('lo' + s, 'hand' + s); this.child('pelvis', 'th' + s); this.child('th' + s, 'ca' + s); this.child('ca' + s, 'fo' + s); } }
  /** Hilfsknochen (Unterarmdrehung, Finger, Schulterplatten, Rock) und Übergabe an die Grafikkarte. */
  finish(grip: [number, number], dt = 0) {
    const { q, i, pos } = this, t = new THREE.Quaternion(), pi = q[i.pelvis].clone().invert(); let front = 0;
    S.forEach((s, n) => {
      const lo = q[i['lo' + s]], ha = q[i['hand' + s]], tw = i['tw' + s], ax = this.rest[i['hand' + s]].clone().sub(this.rest[i['lo' + s]]).normalize();
      // nur die Drehung um die Unterarmachse, zur Hälfte
      t.copy(lo).invert().multiply(ha); const d = t.x * ax.x + t.y * ax.y + t.z * ax.z; let an = 2 * Math.atan2(d, t.w); if (an > Math.PI) an -= 2 * Math.PI; if (an < -Math.PI) an += 2 * Math.PI;
      q[tw].copy(lo).multiply(t.setFromAxisAngle(ax, an * 0.55)); this.child('lo' + s, 'tw' + s);
      this.child('fo' + s, 'ba' + s); const sg = n ? 1 : -1, g = grip[n];
      const c1 = this.kind === 'roman' ? 0.75 : 0.70, c2 = this.kind === 'roman' ? 0.52 : 0.85;
      q[i['fin1' + s]].copy(ha).multiply(t.setFromAxisAngle(v(0, 0, 1), sg * g * c1)); this.child('hand' + s, 'fin1' + s); q[i['fin2' + s]].copy(q[i['fin1' + s]]).multiply(t.setFromAxisAngle(v(0, 0, 1), sg * g * c2)); this.child('fin1' + s, 'fin2' + s);
      q[i['thu' + s]].copy(ha).multiply(t.setFromEuler(new THREE.Euler(g * 0.25, 0, -sg * g * (this.kind === 'roman' ? 0.55 : 0.12)))); this.child('hand' + s, 'thu' + s);
      // Schulterplatten: starr, jede dreht nur einen Teil mit
      const ch = q[i.spine3], arm = ch.clone().invert().multiply(q[i['up' + s]]), turn = 2 * Math.acos(clamp(Math.abs(arm.w))), cap = turn > 1.5 ? 1.5 / turn : 1;
      [0.14, 0.34, 0.54, 0.74].forEach((f, k) => { const b = i[`lam${k + 2}${s}`]; q[b].copy(ch).multiply(t.copy(ID).slerp(arm, f * cap)); pos[b].copy(pos[i['up' + s]]); });
      // Rock: vorn folgt nur dem Bein, das nach vorn geht, hinten umgekehrt
      const leg = pi.clone().multiply(q[i['th' + s]]), dz = v(0, -1, 0).applyQuaternion(leg).z; front = Math.max(front, dz);
      const set = (b: string, f: number) => { q[i[b]].copy(q[i.pelvis]).multiply(t.copy(ID).slerp(leg, f)); this.child('pelvis', b); };
      set('skF' + s, 0.22 + 0.86 * smooth(-0.05, 0.4, dz)); set('skB' + s, 0.22 + 0.74 * smooth(-0.05, 0.4, -dz));
    });
    // Schürze pendelt vor den Beinen
    const want = Math.max(front * 0.95, -0.12); if (dt > 0) { this.apronV += ((want - this.apronA) * 170 - this.apronV * 13) * dt; this.apronA = Math.max(want - 0.02, this.apronA + this.apronV * dt); } else this.apronA = want;
    q[i.apron].copy(q[i.pelvis]).multiply(t.setFromAxisAngle(v(1, 0, 0), -Math.asin(clamp(this.apronA, -0.5, 0.95)))); this.child('pelvis', 'apron');
    for (let b = 0; b < this.bones.length; b++) { this.bones[b].position.copy(pos[b]); this.bones[b].quaternion.copy(q[b]); }
  }
  /** Lage eines gehaltenen Gegenstands (Schaft = +y, Klinge zeigt zu den Knöcheln = +z) im Raum des Mannes. */
  held(n: 0 | 1, over: boolean, at: V3, quat: Q4) {
    const s = S[n], ha = this.q[this.i['hand' + s]], p = this.pos[this.i['hand' + s]]; at.copy(this.gripRest[n]).sub(this.rest[this.i['hand' + s]]).applyQuaternion(ha).add(p);
    const k0 = this.rest[this.i['fin1' + s]].clone().sub(this.rest[this.i['hand' + s]]).applyQuaternion(ha), y = v(0, 0, over ? -1 : 1).applyQuaternion(ha), z = k0.addScaledVector(y, -k0.dot(y)).normalize(); M.makeBasis(y.clone().cross(z), y, z); quat.setFromRotationMatrix(M);
  }
  /** Punkt am Körper (Ruhelage) → jetzt, im Raum des Mannes. */
  point(bone: string, restPoint: V3, out = v()) { const b = this.i[bone]; return out.copy(restPoint).sub(this.rest[b]).applyQuaternion(this.q[b]).add(this.pos[b]); }
  tip(k: string) { return this.tips[k]; }
}
