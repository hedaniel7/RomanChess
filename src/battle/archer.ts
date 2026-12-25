// Der Bogenschütze auf dem Turm: steht, schaut, spannt, schießt. Körper vom Reiter derselben Seite, Bogen nach Daniels Schützenblättern.
import * as THREE from 'three';
import type { Side } from './cast.ts';
import { gear } from './gear.ts';
import { clamp, Man, newPose, smooth } from './man.ts';
import { own, type Models } from './soldier.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), E = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const ARCHER = { roman: 'horseman', german: 'rider' } as const;
export class Archer {
  readonly man: Man; readonly group: THREE.Group; private bow: THREE.Group; private arrow: THREE.Group; private cords: THREE.Mesh[]; private pose = newPose(); private yaw = 0; private aim = 0; private pull = 0; private nocked = 0; private foe: THREE.Vector3 | null = null; private shot: { t: number; at: () => THREE.Vector3; loose: (from: THREE.Vector3) => void; done: () => void; off: boolean } | null = null; private seed: number;
  constructor(m: Models, side: Side, seed: number) {
    this.seed = seed; this.man = new Man({ scene: own(m.files[ARCHER[side]]!) }, side); this.group = this.man.group; this.bow = gear.bow(m.mats, side === 'roman'); this.arrow = gear.arrow(m.mats); const q = gear.quiver(m.mats); q.position.set(-0.17, 1.02, -0.14); q.rotation.set(-0.35, 0, 0.35); this.quiver = q;
    this.cords = [0, 1].map(() => new THREE.Mesh(cordShape, cordMat)); this.group.add(this.bow, this.arrow, q, ...this.cords);
  }
  private quiver: THREE.Group;
  /** Schaut dorthin und hebt den Bogen halb. */
  watch(at: THREE.Vector3 | null) { this.foe = at; }
  /** Ein Schuss: Pfeil greifen, spannen, loslassen. `loose` bekommt die Stelle, an der der Pfeil die Sehne verlässt. */
  shoot(at: () => THREE.Vector3, loose: (from: THREE.Vector3) => void): Promise<void> { return new Promise((done) => { this.shot = { t: 0, at, loose, done, off: false }; }); }
  /** `heading` = Drehung des Turms, auf dem er steht. */
  update(t: number, dt: number, heading: number, home: number) {
    const s = this.shot, at = s ? s.at() : this.foe, here = this.group.getWorldPosition(V()), p = this.pose, man = this.man, br = Math.sin(t * 1.9 + this.seed * 5), d = at ? at.clone().sub(here) : null; const want = d ? Math.atan2(d.x, d.z) : home; this.yaw += turnTo(this.yaw, want) * (1 - Math.exp(-dt * 10)); this.group.rotation.y = this.yaw - heading;
    let pull = 0, has = 0, reach = 0; if (s) { s.t += dt; const u = s.t; reach = u < 0.16 ? smooth(0, 0.09, u) * (1 - smooth(0.09, 0.16, u)) : 0; has = u > 0.11 ? 1 : 0; pull = smooth(0.13, 0.31, u); if (u > 0.36) { if (!s.off) { s.off = true; s.loose(this.string.clone().applyMatrix4(this.group.matrixWorld)); } has = 0; pull = 0; } if (u > 0.43) { this.shot = null; s.done(); } }
    this.aim += ((s || this.foe ? 1 : 0) - this.aim) * (1 - Math.exp(-dt * 9)); this.pull = pull > 0 ? pull : this.pull * Math.exp(-dt * 60); this.nocked = has; const a = this.aim, slope = d ? clamp(Math.atan2(d.y - 1.4, Math.hypot(d.x, d.z)), -1.0, 0.4) : 0, ank = man.rest[man.i.foL].y;
    p.foot[0].set(0.10, ank, 0.20); p.foot[1].set(-0.12, ank, -0.20); p.footQ[0].copy(E(0, -0.5, 0)); p.footQ[1].copy(E(0, -1.35, 0)); p.toe = [0, 0]; p.hip.set(0, man.rest[0].y - 0.03 + br * 0.003, 0); p.hipQ.copy(E(0, -0.75 * a, 0)); p.chestQ.copy(E(-slope * 0.5 * a + br * 0.01, -1.05 * a, 0)); p.headQ.copy(E(-slope * 0.6 * a + 0.04, (1 - a) * 0.3 * Math.sin(t * 0.4 + this.seed), 0));
    const dir = V(0, Math.sin(slope), Math.cos(slope)), sh = V(0.02, 1.43, 0.10), [L, R] = p.hold; L.grip = 1; L.over = R.over = 0; L.at.set(0.34, 0.92 + br * 0.005, 0.20).lerp(sh.clone().addScaledVector(dir, 0.58), a); L.dir.set(0.12, 0.75, 0.65).lerp(V(0.10, Math.cos(slope), -Math.sin(slope)), a).normalize(); L.elbow.set(0.8, -0.5, -0.2);
    const rest = L.at.clone().addScaledVector(dir, -0.17), full = sh.clone().addScaledVector(dir, -0.10).add(V(-0.07, 0.02, 0)); this.string.copy(rest).lerp(full, this.pull); const hand = this.string.clone().add(V(-0.03, 0, 0)).lerp(V(-0.24, 1.12, -0.06), reach); R.at.set(-0.32, 0.86 + br * 0.005, 0.06).lerp(hand, s ? 1 : a * 0.35); R.dir.set(0, 0.3, 1).lerp(V(0.2, 1, 0.1), a).normalize(); R.elbow.set(-1, 0.15 * a - 0.3, -0.7); R.grip = s ? 0.8 : 0.3; man.solve(p, dt).finish([1, R.grip], dt);
    const g = V(), hq = new THREE.Quaternion(); man.held(0, false, g, hq); this.bow.position.copy(g); const y = L.dir.clone(), z = dir.clone().addScaledVector(y, -dir.dot(y)).normalize(); this.bow.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
    const nock = this.pull > 0.02 ? this.string : g.clone().addScaledVector(z, -0.17); (['top', 'low'] as const).forEach((k, n) => { const e = (this.bow.userData[k] as THREE.Vector3).clone().applyQuaternion(this.bow.quaternion).add(g), v = nock.clone().sub(e), c = this.cords[n]; c.position.copy(e); c.scale.set(1, v.length(), 1); c.quaternion.setFromUnitVectors(UP, v.normalize()); });
    this.arrow.visible = !!has && reach < 0.3; if (this.arrow.visible) { const line = g.clone().sub(this.string).normalize(); this.arrow.position.copy(this.string).addScaledVector(line, 0.74); this.arrow.quaternion.setFromUnitVectors(UP, line); } man.point('pelvis', V(-0.19, 1.0, -0.13), this.quiver.position); this.quiver.quaternion.copy(man.q[man.i.pelvis]).multiply(E(-0.3, 0, 0.3));
  }
  private string = V();
}
const cordShape = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 4, 1).translate(0, 0.5, 0), cordMat = new THREE.MeshStandardMaterial({ color: '#d8cbb0', roughness: 0.9 });

/** Pfeile in der Luft und im Boden. */
export class Arrows {
  readonly group = new THREE.Group(); private shape: THREE.Group; private fly: { o: THREE.Object3D; from: THREE.Vector3; to: () => THREE.Vector3; t: number; dur: number; hit: (dir: THREE.Vector3, tip: THREE.Vector3) => boolean; burning: boolean }[] = []; private lying: THREE.Object3D[] = [];
  constructor(m: Models) { this.shape = gear.arrow(m.mats); }
  one() { return this.shape.clone(); }
  /** `hit` sagt, ob der Pfeil dort anderswo weiterlebt (im Schild, im Körper); sonst bleibt er stecken, wo er ist. */
  loose(from: THREE.Vector3, to: () => THREE.Vector3, hit: (dir: THREE.Vector3, tip: THREE.Vector3) => boolean, burning = false) { const o = this.shape.clone(); this.group.add(o); this.fly.push({ o, from: from.clone(), to, t: 0, dur: Math.max(0.09, from.distanceTo(to()) / 24), hit, burning }); this.place(this.fly[this.fly.length - 1], 0); return o; }
  private place(f: Arrows['fly'][number], u: number) { const to = f.to(), L = f.from.distanceTo(to), arc = L * L * 0.004, p = f.from.clone().lerp(to, u); p.y += 4 * arc * u * (1 - u); const d = to.clone().sub(f.from); d.y += 4 * arc * (1 - 2 * u); d.normalize(); f.o.position.copy(p); f.o.quaternion.setFromUnitVectors(UP, d); return d; }
  step(dt: number, trail?: (at: THREE.Vector3) => void) { for (let i = this.fly.length - 1; i >= 0; i--) { const f = this.fly[i]; f.t += dt; const u = Math.min(1, f.t / f.dur), d = this.place(f, u); if (f.burning) trail?.(f.o.position); if (u < 1) continue; this.fly.splice(i, 1); if (f.hit(d, f.o.position.clone())) f.o.removeFromParent(); else { f.o.position.addScaledVector(d, 0.05); this.lying.push(f.o); if (this.lying.length > 16) this.lying.shift()!.removeFromParent(); } } }
  /** Pfeile, die im Turm steckten, verschwinden mit ihm. */
  adopt(o: THREE.Object3D) { const i = this.lying.indexOf(o); if (i >= 0) this.lying.splice(i, 1); }
  wipe() { for (const o of [...this.lying, ...this.fly.map((f) => f.o)]) o.removeFromParent(); this.lying.length = 0; this.fly.length = 0; }
}
