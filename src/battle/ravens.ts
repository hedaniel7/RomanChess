// Raben: sitzen im Hain, kreisen über dem Feld, und auf Befehl des Priesters fallen sie über einen her. Ein Zeichenaufruf.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), N = 34;
interface Bird { p: THREE.Vector3; v: THREE.Vector3; home: THREE.Vector3; seat: boolean; phase: number; a: number; rad: number; high: number; speed: number }
export class Ravens {
  readonly mesh: THREE.InstancedMesh; private birds: Bird[] = []; private flap: THREE.InstancedBufferAttribute; private prey: (() => THREE.Vector3) | null = null; private eager = 0;
  constructor(perches: THREE.Vector3[]) {
    const g = shape(); this.flap = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); g.setAttribute('flap', this.flap); const m = new THREE.MeshStandardMaterial({ color: '#0a0b0e', roughness: 0.8, envMapIntensity: 0.35, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 flap; attribute float wing;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { float a = flap.x * abs(wing); float x = transformed.x, k = flap.y; transformed.x = x * mix(1., cos(a), step(.001, abs(wing))) * mix(1., .16, k * step(.001, abs(wing))); transformed.y += abs(x) * sin(a) * step(.001, abs(wing)) * (1. - k); transformed.z -= abs(x) * .9 * k * step(.001, abs(wing)); }'); };
    this.mesh = new THREE.InstancedMesh(g, m, N); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    for (let i = 0; i < N; i++) { const seat = i < Math.min(8, perches.length), home = seat ? perches[i].clone() : V(); this.birds.push({ p: seat ? home.clone() : V(Math.cos(i) * 12, 6 + (i % 5), Math.sin(i) * 12), v: V(), home, seat, phase: Math.random() * 9, a: Math.random() * 6.3, rad: 11.5 + Math.random() * 5, high: 3.2 + Math.random() * 2.4, speed: (0.16 + Math.random() * 0.12) * (i % 3 ? 1 : -1) }); }
  }
  /** Der Schwarm stürzt sich auf `at`; ohne Ziel fliegt er wieder auf. */
  call(at: (() => THREE.Vector3) | null) { this.prey = at; }
  /** `calm` = so viele kreisen ohne Anlass. */
  step(t: number, dt: number, calm = 5) {
    this.eager += ((this.prey ? 1 : 0) - this.eager) * (1 - Math.exp(-dt * 2.4)); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), one = V(0.82, 0.82, 0.82), none = V(0, 0, 0), prey = this.prey?.();
    this.birds.forEach((b, i) => {
      const hunt = !!prey && !b.seat, extra = !b.seat && i >= 8 + calm; let goal: THREE.Vector3; if (hunt) { const a = b.phase + t * (2.6 + (i % 4) * 0.5) * (i % 2 ? 1 : -1), R = 0.55 + 0.45 * Math.sin(t * 3.1 + i); goal = prey!.clone().add(V(Math.cos(a) * R, 0.25 + 0.55 * Math.sin(t * 2.3 + i * 1.7), Math.sin(a) * R)); } else if (b.seat) goal = b.home; else { b.a += dt * b.speed; goal = V(Math.cos(b.a) * b.rad, b.high + 0.5 * Math.sin(t * 0.6 + i) + (extra ? 9 : 0), Math.sin(b.a) * b.rad * 0.9 - 2); }
      const pull = goal.clone().sub(b.p), far = pull.length(), top = hunt ? 10.5 : 5; if (b.seat && far < 0.06) { b.p.copy(b.home); b.v.set(0, 0, 0); } else { b.v.lerp(pull.multiplyScalar(hunt ? 5 : 1.4).clampLength(0, top), 1 - Math.exp(-dt * (hunt ? 6 : 2))); b.p.addScaledVector(b.v, dt); }
      const sp = b.v.length(), sit = b.seat && sp < 0.2, show = !extra || hunt || b.p.y < 13; if (sit) e.set(0, b.phase + 0.5 * Math.sin(t * 0.5 + i), 0); else e.set(-Math.asin(Math.max(-1, Math.min(1, b.v.y / (sp + 1e-3)))) * 0.7, Math.atan2(b.v.x, b.v.z), 0); q.setFromEuler(e); this.mesh.setMatrixAt(i, m.compose(b.p, q, show ? one : none)); const glide = !hunt && Math.sin(t * 0.7 + i * 2) > 0.1; this.flap.setXY(i, sit ? 0 : glide ? 0.12 : Math.sin(t * (hunt ? 26 : 13) + b.phase) * 0.85, sit ? 1 : 0);
    }); this.mesh.instanceMatrix.needsUpdate = true; this.flap.needsUpdate = true;
  }
}
/** Rabe, Blick +z: Leib, Kopf, Schnabel, Schwanz und zwei Flügel (`wing` = 1). */
function shape() {
  const p: number[] = [], w: number[] = [], tri = (a: number[], b: number[], c: number[], k = 0) => { p.push(...a, ...b, ...c); w.push(k, k, k); }, ring = (z: number, r: number, y = 0) => Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r * 0.9, z]);
  const rows = [ring(-0.17, 0.012), ring(-0.09, 0.055), ring(0.02, 0.070), ring(0.12, 0.050, 0.02), ring(0.18, 0.042, 0.045), ring(0.225, 0.020, 0.045), ring(0.30, 0.003, 0.03)]; for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; tri(rows[k][i], rows[k + 1][i], rows[k][j]); tri(rows[k][j], rows[k + 1][i], rows[k + 1][j]); }
  tri([0, 0, -0.10], [-0.06, 0, -0.33], [0.06, 0, -0.33]); for (const s of [-1, 1]) { const f = (x: number, z: number) => [x * s, 0.02, z]; tri(f(0.04, 0.10), f(0.24, 0.14), f(0.04, -0.09), 1); tri(f(0.24, 0.14), f(0.26, -0.10), f(0.04, -0.09), 1); tri(f(0.24, 0.14), f(0.50, 0.02), f(0.26, -0.10), 1); tri(f(0.50, 0.02), f(0.47, -0.13), f(0.26, -0.10), 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('wing', new THREE.Float32BufferAttribute(w, 1)); g.computeVertexNormals(); return g;
}
