// Kamera im Kampf: quer von der Seite, hochkant schräg über die Schulter. Sie zoomt mit, der eigene Zoom bleibt erhalten,
// und sie schwenkt von selbst auf die Seite des Kampfes, solange niemand sie führt.
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
/** Zwei, denen die Kamera folgt: ein Zweikampf oder eine Szene. `least` = Mindestabstand, für alles Hohe. */
export interface Pair { readonly R: { readonly pos: THREE.Vector3 }; readonly G: { readonly pos: THREE.Vector3 }; readonly axis: number; facing(t: number): number; least?: number; high?: number }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
export class FightCam {
  readonly aim = V(0, 0.98, 0); shake = 0; on = false; private auto = 6.6; private zoom = 1; private touched = -9; private camera: THREE.PerspectiveCamera; private controls: OrbitControls;
  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.camera = camera; this.controls = controls;
    controls.addEventListener('start', () => { this.touched = Infinity; }); controls.addEventListener('end', () => { this.touched = performance.now(); if (this.on) this.zoom = Math.min(1.8, Math.max(0.3, camera.position.distanceTo(this.aim) / this.auto)); });
  }
  private slant() { return this.camera.aspect < 0.8 ? 0.85 : 0.3; }
  private wide(f: Pair) { return Math.max(f.least ?? (this.camera.aspect > 1.2 ? 5.0 : 6.2), (f.R.pos.distanceTo(f.G.pos) * Math.cos(this.slant()) + 1.6) / 2 / (Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect)); }
  private mid(f: Pair) { return f.R.pos.clone().add(f.G.pos).multiplyScalar(0.5).setY(f.high ?? 0.98); }
  static fov(aspect: number) { return aspect < 0.8 ? 46 : aspect < 1.2 ? 38 : 32; }
  /** An den Anfang eines Kampfes stellen; `near` = Blickrichtung, die möglichst beibehalten wird. */
  start(f: Pair, near?: number) { this.on = true; this.aim.copy(this.mid(f)); this.auto = this.wide(f); this.zoom = 1; this.touched = -9; const a = near === undefined ? f.axis + this.slant() : near + this.off(f, 0, near), d = this.auto; this.camera.position.set(this.aim.x + Math.cos(a) * d, 1.2 + d * 0.15, this.aim.z - Math.sin(a) * d); this.controls.target.copy(this.aim); this.controls.update(); }
  /** Kürzester Schwenk von der Richtung `az` zu einer guten Seite. */
  private off(f: Pair, t: number, az: number) { const a = f.facing(t), s = this.slant(); return [a + s, a - s, a + Math.PI - s, a + Math.PI + s].map((x) => wrap(x - az)).reduce((m, x) => (Math.abs(x) < Math.abs(m) ? x : m)); }
  update(f: Pair, t: number, dt: number, now: number) {
    const { camera, controls, aim } = this, old = aim.clone(); aim.lerp(this.mid(f), 1 - Math.exp(-dt * 2.2)); controls.target.copy(aim); camera.position.add(aim.clone().sub(old)); this.auto += (this.wide(f) - this.auto) * (1 - Math.exp(-dt * 1.7));
    if (this.touched !== Infinity) { const o = camera.position.clone().sub(aim), len = o.length(); o.multiplyScalar(1 + ((this.auto * this.zoom) / len - 1) * (1 - Math.exp(-dt * 3))); if (now - this.touched > 7000 || this.touched < 0) o.applyAxisAngle(UP, this.off(f, t, Math.atan2(-o.z, o.x)) * (1 - Math.exp(-dt * 0.9))); camera.position.copy(aim).add(o); }
    controls.update(); if (camera.position.y < 0.35) camera.position.y = 0.35; this.shake *= Math.exp(-dt * 9); const s = this.shake * 0.012; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s;
  }
}
