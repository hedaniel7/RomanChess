// Ein Mann: Netz mit Skelett. Eine Haltung nennt nur Ziele (Hüfte, Brust, Kopf, Füße, Griffpunkte), Arme und Beine rechnen sich selbst.
// Knochen liegen flach; q[b] ist die Drehung gegenüber der Ruhehaltung im Raum des Mannes (Füße bei 0, Blick nach +z, links = +x).
import * as THREE from 'three';

type V3 = THREE.Vector3; type Q4 = THREE.Quaternion;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Finger: Name, Krümmung in lockerer Hand, Anteil an der Faust */
const FINGERS: [string, number, number][] = [['ind', 0.08, 0.96], ['mid', 0.18, 1], ['rin', 0.27, 1.02], ['lit', 0.34, 1.06]];
const S = ['L', 'R'] as const, ID = new THREE.Quaternion();

/** Griff einer Hand: Punkt, Richtung des Schafts (Daumenseite), Ellbogenrichtung. `over` = Daumen zeigt vom Ziel weg (Speer über der Schulter). */
export interface Hold { at: V3; dir: V3; elbow: V3; grip: number; over: number }
export interface Pose { hip: V3; hipQ: Q4; chestQ: Q4; headQ: Q4; foot: [V3, V3]; footQ: [Q4, Q4]; toe: [number, number]; hold: [Hold, Hold]; /** sitzt auf einem Pferd: Knie nach außen */ astride?: boolean }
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

interface ArmState { elbow: V3; /** Zwischenstufen der Glättung */ elbow1: V3; rel1: Q4; rel: Q4; hand: Q4; roll: number; fresh: boolean }
const armState = (): ArmState => ({ elbow: new THREE.Vector3(), elbow1: new THREE.Vector3(), rel1: new THREE.Quaternion(), rel: new THREE.Quaternion(), hand: new THREE.Quaternion(), roll: 0, fresh: true });
export class Man {
  readonly group = new THREE.Group(); // steht auf dem Boden, Blick +z
  readonly mesh: THREE.SkinnedMesh;
  readonly names: string[]; readonly i: Record<string, number> = {};
  readonly rest: V3[]; readonly pos: V3[]; readonly q: Q4[];
  private bones: THREE.Bone[]; private tips: Record<string, V3> = {}; /** trägt ein Kleid bis zum Knöchel */ long = false; /** Größe gegenüber einem Mann von 1,80 m. */ size = 1; /** Beinlänge und Höhe des Beckens über den Hüftgelenken. */ leg = 0.84; seat = 0.045;
  readonly gripRest: [V3, V3]; 
  readonly kind: 'roman' | 'german';
  constructor(gltf: { scene: THREE.Group }, kind: 'roman' | 'german') {
    this.kind = kind;
    let m!: THREE.SkinnedMesh; gltf.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) m = o as THREE.SkinnedMesh; });
    this.mesh = m; this.bones = m.skeleton.bones; this.names = this.bones.map((b) => b.name); this.names.forEach((n, k) => (this.i[n] = k));
    this.rest = this.bones.map((b) => b.position.clone()); this.pos = this.rest.map((p) => p.clone()); this.q = this.rest.map(() => new THREE.Quaternion());
    const body = m.userData as { tips: Record<string, number[]>; scale: number; long: boolean }; // Maße aus tools/men/skin.py
    for (const [k, p] of Object.entries(body.tips)) this.tips[k] = v(p[0], p[1], p[2]);
    this.gripRest = [this.tips.gripL, this.tips.gripR]; this.long = body.long; this.size = body.scale; const at = (b: string) => this.rest[this.i[b]]; this.leg = at('thL').distanceTo(at('caL')) + at('caL').distanceTo(at('foL')); this.seat = this.rest[0].y - at('thL').y;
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
  solve(p: Pose, dt = 0) {
    const { q, i, pos } = this; pos[i.pelvis].copy(p.hip); q[i.pelvis].copy(p.hipQ);
    q[i.spine1].copy(p.hipQ).slerp(p.chestQ, 0.3); q[i.spine2].copy(p.hipQ).slerp(p.chestQ, 0.68); q[i.spine3].copy(p.chestQ); q[i.neck].copy(p.chestQ).slerp(p.headQ, 0.5); q[i.head].copy(p.headQ);
    this.trunk();
    S.forEach((s, n) => {
      // Beine
      const kq = p.footQ[n].clone().slerp(p.hipQ, 0.45), pole = v(n ? -0.10 : 0.10, 0, 1).applyQuaternion(kq); if (p.astride) pole.set(n ? -0.75 : 0.75, 0.2, 1).applyQuaternion(p.hipQ);
      this.child('pelvis', 'th' + s); this.limb('th' + s, 'ca' + s, 'fo' + s, p.foot[n], pole, v(0, 0, 1)); q[i['fo' + s]].copy(p.footQ[n]); q[i['ba' + s]].copy(p.footQ[n]).multiply(new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), -p.toe[n]));
      // Arme: Schulter geht mit, dann Hand so drehen, dass das Handgelenk möglichst gerade bleibt
      const h = p.hold[n], cl = i['clav' + s], sh = this.rest[i['up' + s]].clone().sub(this.rest[cl]); this.child('spine3', 'clav' + s);
      const mid = this.rest[cl].clone().sub(this.rest[i.spine3]).add(sh).applyQuaternion(q[i.spine3]).add(pos[i.spine3]), to = h.at.clone().sub(mid), local = to.clone().normalize().applyQuaternion(p.chestQ.clone().invert());
      const reach = smooth(0.35, 0.62, to.length()), sg = n ? -1 : 1; // hochziehen, vorschieben
      q[cl].copy(p.chestQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -sg * local.z * 0.30 * reach, sg * clamp(local.y + 0.35, -0.1, 1.2) * 0.34, 'YXZ')));
      this.child('clav' + s, 'up' + s);
      const dir = h.dir.clone().normalize(), thumb = h.over > 0.5 ? dir.clone().negate() : dir, hr = this.rest[i['hand' + s]], g0 = this.gripRest[n].clone().sub(hr), hq = q[i['hand' + s]], lo = i['lo' + s], hi = i['hand' + s];
      // Ellbogen ein Stück um die Achse Schulter–Hand schwenken, bis das Handgelenk entspannt ist; dann die Hand so wenig wie möglich gegen den Unterarm drehen
      // Die Hand macht einen Bogen um die eigene Schulter: näher als 25 cm lässt sich ein Arm nicht falten
      const at = h.at.clone(), away = at.clone().sub(this.pos[i['up' + s]]), near = away.length(); if (near < 0.25) at.copy(this.pos[i['up' + s]]).add(away.add(v(sg * 0.45, -0.35, 0.82).applyQuaternion(p.chestQ).multiplyScalar(1.6 * (0.25 - near))).normalize().multiplyScalar(0.25));
      const arm = this.arms[n], place = (pole: V3, times: number) => { let bend = 0; for (let r = 0; r < times; r++) { wrist.copy(at).sub(off.copy(g0).applyQuaternion(hq)); this.limb('up' + s, 'lo' + s, 'hand' + s, wrist, pole, v(0, 0, -1)); bend = this.wrist(q[lo], pos[hi].clone().sub(pos[lo]).normalize(), thumb, n, hq); } return bend; }, wrist = v(), off = v();
      const axis = at.clone().sub(this.pos[i['up' + s]]).normalize(), from = arm.fresh ? q[lo].clone() : arm.hand; let sum = 0, best = 0; for (const a of [-0.75, -0.4, 0, 0.4, 0.75]) { hq.copy(from); const w = Math.exp(-(place(h.elbow.clone().applyAxisAngle(axis, a), 3) + a * a * 0.55) * 6); sum += w; best += w * a; }
      // Der Arm hat ein Gedächtnis: Ellbogen und Hand gehen auf die neue Lösung zu, statt zu ihr zu springen. Sonst wechselt er zwischen zwei gleich guten Haltungen hin und her und die Waffe zittert.
      const chest = p.chestQ.clone().invert(), want = h.elbow.clone().applyAxisAngle(axis, best / sum); want.addScaledVector(axis, -want.dot(axis)).normalize().applyQuaternion(chest); const e = arm.fresh ? 1 : 1 - Math.exp(-dt * 26), k = arm.fresh ? 1 : 1 - Math.exp(-dt * 34); // zweimal glätten: das löscht auch schnelles Hin und Her zwischen zwei Lösungen
      if (want.dot(arm.elbow) < -0.98) want.add(v(0, -0.4, -0.2)); const e1 = arm.fresh ? want.clone() : arm.elbow1.clone().lerp(want, e).normalize(), el = arm.fresh ? want : arm.elbow.clone().lerp(e1, e); el.normalize(); this.next[n].elbow1.copy(e1); this.next[n].elbow.copy(el); el.applyQuaternion(p.chestQ);
      hq.copy(from); place(el, 3); this.next[n].roll = this.roll; const rel = q[lo].clone().invert().multiply(hq); if (!arm.fresh) { rel.copy(arm.rel1.clone().slerp(rel, k)); this.next[n].rel1.copy(rel); rel.copy(arm.rel.clone().slerp(rel, k)); } else this.next[n].rel1.copy(rel); this.next[n].rel.copy(rel);
      // Haltung der Hand steht fest, jetzt nur noch den Griff genau an seinen Ort bringen
      hq.copy(q[lo]).multiply(rel); for (let r = 0; r < 5; r++) { this.limb('up' + s, 'lo' + s, 'hand' + s, wrist.copy(at).sub(off.copy(g0).applyQuaternion(hq)), el, v(0, 0, -1)); hq.copy(q[lo]).multiply(rel); } this.next[n].hand.copy(hq);
    });
    return this;
  }
  private arms: [ArmState, ArmState] = [armState(), armState()]; private next: [ArmState, ArmState] = [armState(), armState()]; private roll = 0;
  /** Neue Szene: der Arm darf sofort in seine Haltung springen. */
  forget() { for (const a of this.arms) a.fresh = true; }
  /** Hand an den Schaft legen. Drehung um den Unterarm ist billig (Elle/Speiche), Knicken im Handgelenk teuer; der Schaft darf schräg in der Faust liegen. Gibt zurück, wie unbequem es ist. */
  private wrist(lo: Q4, f: V3, thumb: V3, n: number, out: Q4) {
    const t0 = v(0, 0, 1).applyQuaternion(lo); t0.addScaledVector(f, -t0.dot(f)).normalize(); const al = clamp(thumb.dot(f), -1, 1), side = thumb.clone().addScaledVector(f, -al), len = side.length();
    const want = side.addScaledVector(t0, 0.6 * smooth(0.5, 0.05, len)).normalize(); const inward = n ? 1 : -1, raw = Math.atan2(f.dot(t0.clone().cross(want)), t0.dot(want)) * inward; // einwärts drehen geht weiter (1.75) als auswärts (-1.15)
    let roll = raw, over = 0; if (raw > 1.75 || raw < -1.15) { const hi = (raw - 1.75 + 4 * Math.PI) % (2 * Math.PI), lw = (-1.15 - raw + 4 * Math.PI) % (2 * Math.PI), stay = this.arms[n].fresh ? 0 : this.arms[n].roll > 0.3 ? 0.6 : -0.6; roll = hi - stay < lw ? 1.75 : -1.15; over = Math.min(hi, lw); } this.roll = roll; const twist = roll * inward;
    const tq = new THREE.Quaternion().setFromAxisAngle(f, twist), t1 = t0.clone().applyQuaternion(tq);
    // Rest: so weit knicken, wie nötig ist, nachdem der Schaft bis zu 35 Grad schräg liegen darf
    const ang = Math.acos(clamp(t1.dot(thumb), -1, 1)), need = Math.max(0, ang - 0.62), bend = Math.min(need, 0.75), ax = t1.clone().cross(thumb); if (ax.lengthSq() < 1e-8) ax.copy(f); ax.normalize();
    out.copy(lo).premultiply(tq).premultiply(new THREE.Quaternion().setFromAxisAngle(ax, bend)); return bend * bend * 1.3 + 3 * Math.max(0, need - 0.75) + over ** 2 * 0.8 + Math.max(0, Math.abs(twist) - 0.9) ** 2 * 0.35;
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
  /** Hilfsknochen (Unterarmdrehung, Finger, Rock) und Übergabe an die Grafikkarte. */
  finish(grip: [number, number], dt = 0) {
    this.next.forEach((x, n) => { const a = this.arms[n]; a.elbow.copy(x.elbow); a.elbow1.copy(x.elbow1); a.rel1.copy(x.rel1); a.rel.copy(x.rel); a.hand.copy(x.hand); a.roll = x.roll; a.fresh = false; });
    const { q, i, pos } = this, t = new THREE.Quaternion(), pi = q[i.pelvis].clone().invert();
    S.forEach((s, n) => {
      const lo = q[i['lo' + s]], ha = q[i['hand' + s]], tw = i['tw' + s], ax = this.rest[i['hand' + s]].clone().sub(this.rest[i['lo' + s]]).normalize();
      // nur die Drehung um die Unterarmachse, zur Hälfte
      t.copy(lo).invert().multiply(ha); const d = t.x * ax.x + t.y * ax.y + t.z * ax.z; let an = 2 * Math.atan2(d, t.w); if (an > Math.PI) an -= 2 * Math.PI; if (an < -Math.PI) an += 2 * Math.PI;
      q[tw].copy(lo).multiply(t.setFromAxisAngle(ax, an * 0.55)); this.child('lo' + s, 'tw' + s);
      this.child('fo' + s, 'ba' + s); const sg = n ? 1 : -1, g = grip[n];
      // Finger krümmen sich um die Knöchellinie der Hand, der Daumen legt sich von vorn darüber
      const knuckle = this.tips['axis' + s], c1 = 1.00, c2 = 1.25;
      FINGERS.forEach(([f, loose, tight]) => { const a1 = g * c1 * tight + (1 - g) * loose, a2 = g * c2 * tight + (1 - g) * loose * 1.3; q[i[f + '1' + s]].copy(ha).multiply(t.setFromAxisAngle(knuckle, sg * a1)); this.child('hand' + s, f + '1' + s); q[i[f + '2' + s]].copy(q[i[f + '1' + s]]).multiply(t.setFromAxisAngle(knuckle, sg * a2)); this.child(f + '1' + s, f + '2' + s); });
      q[i['thu' + s]].copy(ha).multiply(t.setFromEuler(new THREE.Euler(g * -0.28, 0, sg * g * 0.25))); this.child('hand' + s, 'thu' + s); q[i['thu2' + s]].copy(q[i['thu' + s]]).multiply(t.setFromEuler(new THREE.Euler(g * 0.1, 0, sg * g * -0.80))); this.child('thu' + s, 'thu2' + s);
      // Rock: vorn folgt nur dem Bein, das nach vorn geht, hinten umgekehrt
      const leg = pi.clone().multiply(q[i['th' + s]]), dz = v(0, -1, 0).applyQuaternion(leg).z;
      if (this.long) { // Ein Kleid hängt bis zum Knöchel: es folgt der Linie Hüfte–Fuß, nicht nur dem Oberschenkel
        const h = pos[i['th' + s]], d = pos[i['fo' + s]].clone().sub(h).applyQuaternion(pi), r = this.rest[i['fo' + s]].clone().sub(this.rest[i['th' + s]]), a = Math.atan2(d.z, -d.y) - Math.atan2(r.z, -r.y), k = Math.atan2(dz, Math.sqrt(Math.max(0.01, 1 - dz * dz))) * 0.55, side = clamp(Math.atan2(d.x, -d.y) - Math.atan2(r.x, -r.y), -0.5, 0.5) * 0.5;
        const put = (b: string, x: number) => { q[i[b]].copy(q[i.pelvis]).multiply(t.setFromEuler(new THREE.Euler(-clamp(x, -0.9, 0.9), 0, side))); this.child('pelvis', b); }; put('skF' + s, Math.max(a, k, -0.04)); put('skB' + s, Math.min(a, 0.04)); return;
      }
      const set = (b: string, f: number) => { q[i[b]].copy(q[i.pelvis]).multiply(t.copy(ID).slerp(leg, f)); this.child('pelvis', b); };
      set('skF' + s, 0.22 + 0.86 * smooth(-0.05, 0.4, dz)); set('skB' + s, 0.22 + 0.74 * smooth(-0.05, 0.4, -dz));
    });
    for (let b = 0; b < this.bones.length; b++) { this.bones[b].position.copy(pos[b]); this.bones[b].quaternion.copy(q[b]); }
  }
  /** Lage eines gehaltenen Gegenstands (Schaft = +y, Klinge zeigt zu den Knöcheln = +z) im Raum des Mannes. */
  held(n: 0 | 1, over: boolean, at: V3, quat: Q4) {
    const s = S[n], ha = this.q[this.i['hand' + s]], p = this.pos[this.i['hand' + s]]; at.copy(this.gripRest[n]).sub(this.rest[this.i['hand' + s]]).applyQuaternion(ha).add(p);
    const k0 = this.tips['kno' + s].clone().sub(this.rest[this.i['hand' + s]]).applyQuaternion(ha), y = v(0, 0, over ? -1 : 1).applyQuaternion(ha), z = k0.addScaledVector(y, -k0.dot(y)).normalize(); M.makeBasis(y.clone().cross(z), y, z); quat.setFromRotationMatrix(M);
  }
  /** Punkt am Körper (Ruhelage) → jetzt, im Raum des Mannes. */
  point(bone: string, restPoint: V3, out = v()) { const b = this.i[bone]; return out.copy(restPoint).sub(this.rest[b]).applyQuaternion(this.q[b]).add(this.pos[b]); }
  tip(k: string) { return this.tips[k]; }
}
