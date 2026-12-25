// Der Belagerungsturm: rollt auf echten Rädern, dreht sich in Fahrtrichtung, rammt und bricht am Ende zusammen.
import * as THREE from 'three';
import type { Side } from './cast.ts';
import { clamp, smooth } from './man.ts';
import type { Body } from './soldier.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export class Tower implements Body {
  readonly group = new THREE.Group(); readonly tall = 2.05; readonly wide = 0.72; aside: THREE.Vector3 | null = null; private box = new THREE.Group(); private wheels: { o: THREE.Object3D; r: number }[] = []; private home: number; private heading: number; private drift = V(); private speed = 0; private goal: { to: THREE.Vector3; top: number; dir: number; done: () => void } | null = null; private job: { t: number; length: number; step(k: number): void; done(): void } | null = null; private mats: THREE.MeshStandardMaterial[] = [];
  constructor(src: THREE.Group, side: Side) {
    const s = src.clone(true); s.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; if (!this.mats.length) this.mats.push((m.material as THREE.MeshStandardMaterial).clone()); m.material = this.mats[0]; if (m.name.startsWith('wheel')) this.wheels.push({ o: m, r: m.userData.r as number }); } }); this.box.add(s); this.group.add(this.box); this.home = side === 'roman' ? Math.PI : 0; this.heading = this.home;
  }
  get still() { return !this.goal && !this.aside && !this.job; }
  stand(at: THREE.Vector3) { this.goal = this.job = null; this.aside = null; this.speed = 0; this.drift.set(0, 0, 0); this.group.position.copy(at); this.heading = this.home; this.box.position.set(0, 0, 0); this.box.quaternion.identity(); this.group.rotation.y = this.heading; this.group.visible = true; }
  /** Rollt vorwärts oder rückwärts, je nachdem, was weniger Drehen braucht. */
  go(to: THREE.Vector3): Promise<void> { this.aside = null; const d = to.clone().sub(this.group.position), a = Math.atan2(d.x, d.z), dir = Math.abs(turnTo(this.heading, a)) <= Math.PI / 2 + 0.01 ? 1 : -1; return new Promise((done) => { this.goal = { to: to.clone(), top: clamp(d.length() / 2.4, 2.0, 4.6), dir, done }; }); }
  private run(length: number, step: (k: number) => void): Promise<void> { return new Promise((done) => { this.job = { t: 0, length, step, done }; }); }
  /** Rammstoß in Richtung `d`. */
  ram(d: THREE.Vector3): Promise<void> { const at = this.group.position.clone(); return this.run(0.5, (k) => { const s = k < 0.35 ? smooth(0, 0.35, k) : 1 - smooth(0.35, 1, k); this.roll(this.group.position.distanceTo(at.clone().addScaledVector(d, 0.55 * s))); this.group.position.copy(at).addScaledVector(d, 0.55 * s); }); }
  /** Kippt über die Räder, schlägt auf und versinkt. */
  async collapse(d: THREE.Vector3, crash: () => void): Promise<void> {
    const l = d.clone().applyAxisAngle(UP, -this.group.rotation.y), axis = UP.clone().cross(l), edge = 0.62, q = new THREE.Quaternion(), tip = (a: number) => { q.setFromAxisAngle(axis, a); this.box.quaternion.copy(q); this.box.position.copy(l).multiplyScalar(edge).sub(l.clone().multiplyScalar(edge).applyQuaternion(q)); };
    await this.run(0.85, (k) => tip((Math.PI / 2) * k ** 2.6)); crash(); await this.run(0.35, (k) => tip(Math.PI / 2 - 0.10 * Math.sin(Math.PI * k) * (1 - k))); const y = this.box.position.y; await this.run(0.9, (k) => { this.box.position.y = y - 1.75 * k * k; }); this.group.visible = false;
  }
  private roll(s: number) { for (const w of this.wheels) w.o.rotation.x += s / w.r; }
  update(_t: number, dt: number) {
    const at = this.group.position, j = this.job; if (j) { j.t += dt; const k = Math.min(1, j.t / j.length); j.step(k); if (k >= 1) { if (this.job === j) this.job = null; j.done(); } return; }
    if (this.goal) { // erst drehen, dann rollen
      const g = this.goal, d = g.to.clone().sub(at).setY(0), L = d.length(), yaw = L > 0.02 ? Math.atan2(d.x * g.dir, d.z * g.dir) : this.heading, off = turnTo(this.heading, yaw), turn = clamp(off, -dt * 4.2, dt * 4.2); this.heading += turn; for (const w of this.wheels) w.o.rotation.x += (Math.sign(w.o.position.x || 1) * -turn * 0.7) / w.r;
      if (Math.abs(off) < 0.12) { this.speed += (Math.min(g.top, 0.25 + L * 2.4) - this.speed) * (1 - Math.exp(-dt * 5)); const s = Math.min(L, this.speed * dt); if (L > 1e-3) at.addScaledVector(d, s / L); this.roll(s * g.dir); if (L - s < 0.015) { at.copy(g.to); this.goal = null; g.done(); } }
    } else if (this.aside) { this.drift.lerp(this.aside.clone().sub(at).setY(0).multiplyScalar(4).clampLength(0, 1.8), 1 - Math.exp(-dt * 6)); at.addScaledVector(this.drift, dt); }
    else { this.speed = 0; this.heading += clamp(turnTo(this.heading, this.home), -dt * 3.2, dt * 3.2); }
    this.group.rotation.y = this.heading; const shake = Math.min(1, this.speed / 3); this.box.rotation.set(Math.sin(at.x * 9 + at.z * 9) * 0.008 * shake, 0, Math.sin(at.x * 7 + at.z * 7 + 1) * 0.010 * shake);
  }
}
