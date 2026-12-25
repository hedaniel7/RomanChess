// Platzhalter für alles, was noch kein lebendiger Mann ist: die einfachen Figuren des bisherigen Spiels als Standbilder.
// Jedes Standbild ist ein einziges Netz (Farben an den Ecken), damit ein volles Brett das Telefon nicht bremst.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bishop } from '../pieces/bishop.ts';
import { king } from '../pieces/king.ts';
import { knight } from '../pieces/knight.ts';
import { pawn } from '../pieces/pawn.ts';
import { queen } from '../pieces/queen.ts';
import { rook } from '../pieces/rook.ts';
import { colorOf, type Color, type Piece } from '../rules.ts';
import { smooth } from './man.ts';
import { SQ } from './stage.ts';

const BUILD: Record<string, (c: Color) => THREE.Object3D> = { p: pawn, n: knight, b: bishop, r: rook, q: queen, k: king };
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide }), shapes = new Map<Piece, THREE.BufferGeometry>(), UP = new THREE.Vector3(0, 1, 0);

function shape(piece: Piece): THREE.BufferGeometry {
  let g = shapes.get(piece); if (g) return g;
  const parts: THREE.BufferGeometry[] = [], figure = BUILD[piece.toLowerCase()](colorOf(piece)); figure.updateMatrixWorld(true);
  figure.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(), n = src.attributes.position.count, c = (m.material as THREE.MeshLambertMaterial).color, out = new THREE.BufferGeometry(), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3); out.setAttribute('position', src.attributes.position); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.applyMatrix4(m.matrixWorld); parts.push(out); });
  g = mergeGeometries(parts); g.computeVertexNormals(); shapes.set(piece, g); return g;
}

export class Statue {
  readonly group = new THREE.Group(); private mesh: THREE.Mesh; private yaw: number; private job: { t: number; length: number; step(k: number): void; done(): void } | null = null;
  constructor(piece: Piece) { this.mesh = new THREE.Mesh(shape(piece), mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.scale.setScalar(SQ); this.yaw = colorOf(piece) === 'w' ? 0 : Math.PI; this.group.add(this.mesh); }
  aside: THREE.Vector3 | null = null; private drift = new THREE.Vector3();
  stand(at: THREE.Vector3) { this.job = null; this.aside = null; this.drift.set(0, 0, 0); this.group.position.copy(at); this.group.quaternion.setFromAxisAngle(UP, this.yaw); this.mesh.position.set(0, 0, 0); this.group.visible = true; }
  private run(length: number, step: (k: number) => void): Promise<void> { return new Promise((done) => { this.job = { t: 0, length, step, done }; }); }
  go(to: THREE.Vector3, hop = 0): Promise<void> { this.aside = null; const from = this.group.position.clone(); return this.run(0.35 + 0.07 * from.distanceTo(to), (k) => { const e = smooth(0, 1, k); this.group.position.lerpVectors(from, to, e); this.group.position.y = hop * Math.sin(Math.PI * e); }); }
  /** Kurzer Ausfall in Richtung `d`. */
  lunge(d: THREE.Vector3): Promise<void> { const at = this.group.position.clone(), rest = this.group.quaternion.clone(), axis = UP.clone().cross(d), q = new THREE.Quaternion(); return this.run(0.36, (k) => { const s = Math.sin(Math.PI * k); this.group.position.copy(at).addScaledVector(d, 0.42 * s); this.group.quaternion.copy(rest).premultiply(q.setFromAxisAngle(axis, 0.35 * s)); }); }
  /** Umkippen über den Rand des Sockels, dann versinken. */
  async topple(d: THREE.Vector3): Promise<void> {
    const at = this.group.position.clone(), rest = this.group.quaternion.clone(), axis = UP.clone().cross(d), q = new THREE.Quaternion(), edge = 0.35 * SQ;
    await this.run(0.45, (k) => { const a = (Math.PI / 2) * k * k; this.group.quaternion.copy(rest).premultiply(q.setFromAxisAngle(axis, a)); this.group.position.copy(at).addScaledVector(d, edge * (1 - Math.cos(a))); this.group.position.y = edge * Math.sin(a); });
    const y = this.group.position.y; await this.run(0.4, (k) => { this.group.position.y = y - 1.4 * k; }); this.group.visible = false;
  }
  update(dt: number) { const j = this.job; if (!j) { if (this.aside) { const at = this.group.position; this.drift.lerp(this.aside.clone().sub(at).setY(0).multiplyScalar(4).clampLength(0, 2.1), 1 - Math.exp(-dt * 7)); at.addScaledVector(this.drift, dt); } return; } j.t += dt; const k = Math.min(1, j.t / j.length); j.step(k); if (k >= 1) { if (this.job === j) this.job = null; j.done(); } }
}
