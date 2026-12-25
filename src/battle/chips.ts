// Holzsplitter und Funken: kurzlebige Teilchen, zwei Zeichenaufrufe.
import * as THREE from 'three';
interface Bit { p: THREE.Vector3; v: THREE.Vector3; w: THREE.Vector3; e: THREE.Euler; s: THREE.Vector3; life: number }
export class Chips {
  readonly wood: THREE.InstancedMesh; readonly spark: THREE.InstancedMesh; private a: Bit[] = []; private b: Bit[] = [];
  constructor() {
    this.wood = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#b98d55', roughness: 0.9 }), 90); this.spark = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3.4, 1.2) }), 70);
    for (const m of [this.wood, this.spark]) { m.frustumCulled = false; m.count = 0; }
  }
  burst(at: THREE.Vector3, dir: THREE.Vector3, n: number, kind: 'wood' | 'spark') {
    const list = kind === 'wood' ? this.a : this.b, r = () => Math.random() - 0.5, W = kind === 'wood';
    for (let i = 0; i < n; i++) { if (list.length >= (W ? 90 : 70)) list.shift(); list.push({ p: at.clone(), v: dir.clone().multiplyScalar(W ? 1.2 : 1.6).add(new THREE.Vector3(r() * 3, r() * 2.4 + 0.8, r() * 3).multiplyScalar(W ? 0.9 : 1.3)), w: new THREE.Vector3(r() * 30, r() * 30, r() * 30), e: new THREE.Euler(r() * 6, r() * 6, r() * 6), s: W ? new THREE.Vector3(0.003 + Math.random() * 0.005, 0.02 + Math.random() ** 2 * 0.07, 0.003 + Math.random() * 0.004) : new THREE.Vector3(0.0022, 0.0022, 0.02), life: W ? 7 : 0.14 + Math.random() * 0.22 }); }
  }
  step(dt: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), f = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3();
    for (const [list, mesh, W] of [[this.a, this.wood, true], [this.b, this.spark, false]] as const) {
      for (let i = list.length - 1; i >= 0; i--) { const b = list[i]; b.life -= dt; if (b.life <= 0) { list.splice(i, 1); continue; } b.v.y -= 9.8 * dt * (W ? 1 : 0.6); b.p.addScaledVector(b.v, dt); if (b.p.y < 0.005) { b.p.y = 0.005; b.v.multiplyScalar(0); b.w.set(0, 0, 0); b.e.x = Math.PI / 2; } b.e.x += b.w.x * dt; b.e.y += b.w.y * dt; b.e.z += b.w.z * dt; }
      list.forEach((b, i) => { if (W) q.setFromEuler(b.e); else q.setFromUnitVectors(f, d.copy(b.v).normalize()); d.copy(b.s).multiplyScalar(W ? Math.min(1, b.life) : 1); if (!W) d.z *= 0.6 + b.v.length() * 0.35; mesh.setMatrixAt(i, m.compose(b.p, q, d)); }); mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
