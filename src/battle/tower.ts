// Der Belagerungsturm: rollt auf echten Rädern, dreht sich in Fahrtrichtung, rammt, und oben steht ein Bogenschütze. Am Ende zerbricht er in Stücke.
import * as THREE from 'three';
import type { Side } from './cast.ts';
import { gear } from './gear.ts';
import { clamp, smooth } from './man.ts';
import { Archer } from './archer.ts';
import type { Body, Models } from './soldier.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export class Tower implements Body {
  readonly group = new THREE.Group(); readonly tall = 3.3; readonly archer: Archer; readonly side: Side; private pieces: Piece[] = []; private src: THREE.Mesh | null = null; readonly wide = 0.72; aside: THREE.Vector3 | null = null; private box = new THREE.Group(); private wheels: { o: THREE.Object3D; r: number }[] = []; private home: number; private heading: number; private drift = V(); private speed = 0; private goal: { to: THREE.Vector3; top: number; dir: number; done: () => void } | null = null; private job: { t: number; length: number; step(k: number): void; done(): void } | null = null; private mats: THREE.MeshStandardMaterial[] = [];
  constructor(src: THREE.Group, side: Side, m: Models, seed: number) {
    this.side = side; this.archer = new Archer(m, side, seed); this.archer.group.position.set(0, FLOOR[side], 0); this.box.add(this.archer.group); if (side === 'german') { const l = gear.ladder(m.mats, 1.95); l.position.set(0.05, 0.02, -0.98); l.rotation.x = 0.11; this.box.add(l); }
    const s = src.clone(true); s.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; if (!this.mats.length) this.mats.push((m.material as THREE.MeshStandardMaterial).clone()); m.material = this.mats[0]; if (!m.name.startsWith('wheel')) this.src = m; else this.wheels.push({ o: m, r: m.userData.r as number }); } }); this.box.add(s); this.group.add(this.box); this.home = side === 'roman' ? Math.PI : 0; this.heading = this.home;
  }
  get still() { return !this.goal && !this.aside && !this.job && !this.pieces.length; }
  /** Welt-Ort der Brust des Schützen. */
  get perch() { return this.archer.group.localToWorld(V(0, 1.35, 0)); }
  stand(at: THREE.Vector3) { this.goal = this.job = null; this.aside = null; this.speed = 0; this.drift.set(0, 0, 0); this.group.position.copy(at); this.heading = this.home; this.box.position.set(0, 0, 0); this.box.quaternion.identity(); this.group.rotation.y = this.heading; this.group.visible = this.box.visible = this.archer.group.visible = true; this.archer.watch(null); this.clear(); }
  private clear() { for (const p of this.pieces) p.o.removeFromParent(); this.pieces.length = 0; }
  /** Rollt vorwärts oder rückwärts, je nachdem, was weniger Drehen braucht. */
  go(to: THREE.Vector3, top = 0): Promise<void> { this.aside = null; const d = to.clone().sub(this.group.position), a = Math.atan2(d.x, d.z), dir = Math.abs(turnTo(this.heading, a)) <= Math.PI / 2 + 0.01 ? 1 : -1; return new Promise((done) => { this.goal = { to: to.clone(), top: top || clamp(d.length() / 2.4, 2.0, 4.6), dir, done }; }); }
  private run(length: number, step: (k: number) => void): Promise<void> { return new Promise((done) => { this.job = { t: 0, length, step, done }; }); }
  /** Rammstoß in Richtung `d`. */
  ram(d: THREE.Vector3): Promise<void> { const at = this.group.position.clone(); return this.run(0.5, (k) => { const s = k < 0.35 ? smooth(0, 0.35, k) : 1 - smooth(0.35, 1, k); this.roll(this.group.position.distanceTo(at.clone().addScaledVector(d, 0.55 * s))); this.group.position.copy(at).addScaledVector(d, 0.55 * s); }); }
  /** Bricht in Bretter und Balken auseinander, die in Richtung `d` fliegen. */
  shatter(d: THREE.Vector3, power = 1) {
    this.group.updateMatrixWorld(true); this.box.visible = false; const q = this.box.getWorldQuaternion(new THREE.Quaternion()), M = this.box.matrixWorld;
    const make = (g: THREE.BufferGeometry, at: THREE.Vector3, half: number, wheel = false) => { const o = new THREE.Group(), m = new THREE.Mesh(g, this.mats[0]); m.castShadow = m.receiveShadow = true; m.position.copy(at).negate(); o.add(m); o.position.copy(at).applyMatrix4(M); o.quaternion.copy(q); this.group.parent!.add(o); const r = () => Math.random() - 0.5, out = o.position.clone().sub(this.group.position).setY(0).multiplyScalar(1.6); this.pieces.push({ o, half, v: d.clone().multiplyScalar(1.6 * power + Math.random() * 1.2).add(out).add(V(r() * 2, 1.2 + Math.random() * 2.2 * power, r() * 2)), w: V(r() * 7, r() * 5, r() * 7), wheel }); };
    for (const c of chunks(this.src!)) make(c.g, c.at, c.half); for (const w of this.wheels) { const g = (w.o as THREE.Mesh).geometry, o = make; const at = w.o.position.clone(); const p = V(); o(g.clone().translate(at.x, at.y, at.z), p.copy(at), w.r * 0.5, true); }
  }
  /** Trümmer: fallen, liegen, versinken. */
  private debris(dt: number) { for (const p of this.pieces) { p.v.y -= 9.8 * dt; p.o.position.addScaledVector(p.v, dt); const w = p.w.length(); if (w > 0.01) p.o.quaternion.premultiply(turn.setFromAxisAngle(ax.copy(p.w).divideScalar(w), w * dt)); if (p.o.position.y < p.half * 0.55 && p.v.y < 0) { p.o.position.y = p.half * 0.55; p.v.y *= -0.22; p.v.x *= 0.62; p.v.z *= 0.62; p.w.multiplyScalar(0.5); } } }
  /** Die Trümmer sinken weg. `k` von 0 nach 1. */
  sink(k: number) { for (const p of this.pieces) { p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.o.position.y -= k * 0.05; } if (k >= 1) { this.clear(); this.group.visible = false; } }
  private roll(s: number) { for (const w of this.wheels) w.o.rotation.x += s / w.r; }
  update(t: number, dt: number) {
    if (this.archer.group.visible && this.box.visible) this.archer.update(t, dt, this.group.rotation.y, this.home); if (this.pieces.length) this.debris(dt);
    const at = this.group.position, j = this.job; if (j) { j.t += dt; const k = Math.min(1, j.t / j.length); j.step(k); if (k >= 1) { if (this.job === j) this.job = null; j.done(); } return; }
    if (this.goal) { // erst drehen, dann rollen
      const g = this.goal, d = g.to.clone().sub(at).setY(0), L = d.length(), yaw = L > 0.02 ? Math.atan2(d.x * g.dir, d.z * g.dir) : this.heading, off = turnTo(this.heading, yaw), turn = clamp(off, -dt * 4.2, dt * 4.2); this.heading += turn; for (const w of this.wheels) w.o.rotation.x += (Math.sign(w.o.position.x || 1) * -turn * 0.7) / w.r;
      if (Math.abs(off) < 0.12) { this.speed += (Math.min(g.top, 0.25 + L * 2.4) - this.speed) * (1 - Math.exp(-dt * 5)); const s = Math.min(L, this.speed * dt); if (L > 1e-3) at.addScaledVector(d, s / L); this.roll(s * g.dir); if (L - s < 0.015) { at.copy(g.to); this.goal = null; g.done(); } }
    } else if (this.aside) { this.drift.lerp(this.aside.clone().sub(at).setY(0).multiplyScalar(4).clampLength(0, 1.8), 1 - Math.exp(-dt * 6)); at.addScaledVector(this.drift, dt); }
    else { this.speed = 0; this.heading += clamp(turnTo(this.heading, this.home), -dt * 3.2, dt * 3.2); }
    this.group.rotation.y = this.heading; const shake = Math.min(1, this.speed / 3); this.box.rotation.set(Math.sin(at.x * 9 + at.z * 9) * 0.008 * shake, 0, Math.sin(at.x * 7 + at.z * 7 + 1) * 0.010 * shake);
  }
}
const FLOOR = { roman: 1.55, german: 1.73 }, turn = new THREE.Quaternion(), ax = V();
interface Piece { o: THREE.Group; v: THREE.Vector3; w: THREE.Vector3; half: number; wheel: boolean }
const split = new WeakMap<THREE.BufferGeometry, { g: THREE.BufferGeometry; at: THREE.Vector3; half: number }[]>();
/** Netz nach Wänden und Höhen in Stücke teilen: gleiche Punkte, eigene Dreieckslisten. */
function chunks(m: THREE.Mesh) {
  const have = split.get(m.geometry); if (have) return have; m.updateMatrix(); const g = m.geometry, P = g.attributes.position as THREE.BufferAttribute, ix = g.index!, cells = new Map<string, number[]>(), a = V(), b = V(), c = V();
  for (let k = 0; k < ix.count; k += 3) { const t = [ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)]; a.fromBufferAttribute(P, t[0]); b.fromBufferAttribute(P, t[1]); c.fromBufferAttribute(P, t[2]); a.add(b).add(c).divideScalar(3).applyMatrix4(m.matrix); const wall = Math.abs(a.x) > 0.42 && Math.abs(a.x) >= Math.abs(a.z) ? (a.x > 0 ? 'R' : 'L') + (a.z > 0.1 ? 1 : 0) : Math.abs(a.z) > 0.42 ? (a.z > 0 ? 'V' : 'H') + (a.x > 0 ? 1 : 0) : 'I' + (a.x > 0 ? 1 : 0), key = wall + (a.y > 1.45 ? 3 : a.y > 0.95 ? 2 : a.y > 0.5 ? 1 : 0); let l = cells.get(key); if (!l) cells.set(key, (l = [])); l.push(...t); }
  const out: { g: THREE.BufferGeometry; at: THREE.Vector3; half: number }[] = []; for (const l of cells.values()) { if (l.length < 60) continue; const n = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) n.setAttribute(k, v); n.setIndex(l); const box = new THREE.Box3(); for (const i of l) box.expandByPoint(a.fromBufferAttribute(P, i)); const at = box.getCenter(V()), size = box.getSize(V()); n.boundingSphere = new THREE.Sphere(at.clone(), size.length()); out.push({ g: n, at: at.applyMatrix4(m.matrix), half: Math.min(size.x, size.y, size.z) }); } split.set(m.geometry, out); return out;
}
