// Umhänge der Könige und Königinnen, nach ihren Blättern: Purpur, Pelz, Rot und Grün. Ein kleines Netz aus Punkten und Fäden, das fällt, schwingt und dem Körper ausweicht.
import * as THREE from 'three';
import { bloodSkin, type BloodSkin } from './blood.ts';
import type { Who } from './cast.ts';
import type { Man } from './man.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = 10, R = 12; // Spalten, Reihen
type Look = 'purple' | 'fur' | 'red' | 'green';
export const CAPES: Partial<Record<Who, Look>> = { germanicus: 'purple', arminius: 'fur', agrippina: 'red', thusnelda: 'green' };
const mats = new Map<Look, THREE.MeshStandardMaterial>();
interface Thread { a: number; b: number; L: number }
export class Cape {
  readonly mesh: THREE.Mesh; private p: THREE.Vector3[] = []; private o: THREE.Vector3[] = []; private threads: Thread[] = []; private man: Man; private hooks: THREE.Vector3[]; private skin: BloodSkin; private time = Math.random() * 9; private fresh = true; private long: number;
  constructor(man: Man, who: Who) {
    const look = CAPES[who]!; this.man = man; const at = (b: string) => man.rest[man.i[b]], L = at('upL'), n = at('neck'), w = Math.abs(L.x) - 0.015, fur = look === 'fur'; this.long = (fur ? 1.02 : 1.20) * man.size;
    this.hooks = Array.from({ length: C }, (_, i) => { const u = (i / (C - 1)) * 2 - 1, a = Math.abs(u); return V(u * w, n.y + 0.035 - a * a * (n.y - L.y - 0.035) * 0.75, L.z - 0.105 + a ** 2.2 * 0.15 - (fur ? 0.02 : 0)); });
    const wide = (j: number) => 1 + (j / (R - 1)) ** 0.8 * (fur ? 1.35 : man.long ? 2.0 : 1.6), id = (i: number, j: number) => j * C + i, down = this.long / (R - 1), rest = (i: number, j: number) => { const h = this.hooks[i], f = j / (R - 1); return V(h.x * wide(j), h.y - down * j, h.z - 0.05 * f - 0.05 * f * Math.sin(i * 2.1)); };
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { this.p.push(V()); this.o.push(V()); const tie = (i2: number, j2: number) => { if (i2 < C && j2 < R && i2 >= 0) this.threads.push({ a: id(i, j), b: id(i2, j2), L: rest(i, j).distanceTo(rest(i2, j2)) }); }; tie(i + 1, j); tie(i, j + 1); tie(i + 1, j + 1); tie(i - 1, j + 1); tie(i, j + 2); }
    const g = new THREE.PlaneGeometry(1, 1, C - 1, R - 1); this.start = rest; const mat = (mats.get(look) ?? make(look)).clone(); this.skin = bloodSkin(mat); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; man.group.add(this.mesh);
  }
  private start: (i: number, j: number) => THREE.Vector3;
  /** Nach der Haltung aufrufen. */
  update(dt: number, fade: number) {
    const { man, p, o } = this, G = man.group; G.updateWorldMatrix(true, false); const M = G.matrixWorld; this.skin.fade.value = fade; this.mesh.visible = fade > 0.02; this.time += dt;
    const hook = this.hooks.map((h) => man.point('spine3', h).applyMatrix4(M)); if (this.fresh || hook[0].distanceTo(p[0]) > 1.2) { this.fresh = false; for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const q = man.point('spine3', this.start(i, j)).applyMatrix4(M); p[j * C + i].copy(q); o[j * C + i].copy(q); } }
    // Körper als Kapseln: Rumpf und beide Beine
    const J = (b: string) => man.pos[man.i[b]].clone().applyMatrix4(M), s = man.size * G.scale.x, caps: [THREE.Vector3, THREE.Vector3, number][] = [[J('spine3').add(V(0, 0.08, 0)), J('pelvis'), 0.190 * s], [J('pelvis'), J('caL'), 0.165 * s], [J('pelvis'), J('caR'), 0.165 * s], [J('caL'), J('foL'), 0.095 * s], [J('caR'), J('foR'), 0.095 * s], [J('upL'), J('loL'), 0.075 * s], [J('upR'), J('loR'), 0.075 * s]]; if (man.long) { const f = J('foL').add(J('foR')).multiplyScalar(0.5), k = J('pelvis').lerp(f, 0.5); caps.push([J('pelvis'), k, 0.215 * s], [k, f, 0.300 * s]); }
    const N = Math.min(3, Math.max(1, Math.ceil(dt / 0.02))), h = Math.min(0.022, dt / N), d = V(), e = V(), line = new THREE.Line3(), wind = V(Math.sin(this.time * 0.7) * 0.5 + 0.2, 0, Math.sin(this.time * 0.43 + 2) * 0.4);
    if (dt > 0) for (let n = 0; n < N; n++) {
      for (let k = C; k < p.length; k++) { const q = p[k], v = d.copy(q).sub(o[k]).multiplyScalar(0.965); o[k].copy(q); q.add(v); q.y -= 9.8 * h * h; const gust = Math.sin(this.time * 3.1 + k * 0.7) * 0.5 + 0.5; q.addScaledVector(wind, h * h * 1.6 * gust); }
      for (let i = 0; i < C; i++) p[i].lerpVectors(o[i], hook[i], (n + 1) / N);
      for (let r = 0; r < 5; r++) {
        for (const t of this.threads) { const a = p[t.a], b = p[t.b], L = d.copy(b).sub(a).length(); if (L < 1e-6) continue; const f = (L - t.L) / L, stiff = L > t.L ? 0.5 : 0.18; if (t.a < C) { if (t.b >= C) b.addScaledVector(d, -f * stiff * 2); } else { a.addScaledVector(d, f * stiff); b.addScaledVector(d, -f * stiff); } }
        if (r > 2) for (let k = C; k < p.length; k++) { const q = p[k]; for (const [a, b, rad] of caps) { line.set(a, b).closestPointToPoint(q, true, e); d.copy(q).sub(e); const L = d.length(); if (L < rad) { if (L < 1e-4) d.set(0, 0, -1); q.copy(e).addScaledVector(d.normalize(), rad); } } if (q.y < 0.02) q.y = 0.02; }
      }
      for (let i = 0; i < C; i++) o[i].copy(p[i]);
    }
    const inv = M.clone().invert(), pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.length; k++) { d.copy(p[k]).applyMatrix4(inv); pos.setXYZ(k, d.x, d.y, d.z); } pos.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
  forget() { this.fresh = true; }
}
/** Stoff malen: Webung, Falten, Borte wie auf den Blättern; der Pelz aus vielen Strichen mit ausgefranstem Rand. */
function make(look: Look): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!, rnd = Math.random;
  if (look === 'fur') { for (let k = 0; k < 6500; k++) { const x = rnd() * 540 - 14, y = (k / 6500) * 470 - 30, L = 30 + rnd() * 44, edge = 430 - Math.abs(x - 256) * 0.35 + Math.sin(x * 0.09) * 26, mid = 1 - Math.min(1, Math.abs(x - 256) / 200), t = rnd(), a = [[206, 198, 186], [142, 132, 122], [92, 78, 66], [54, 46, 41]][Math.min(3, Math.floor(t * (2.2 + mid * 1.8)))]; if (y > edge) continue; g.strokeStyle = `rgba(${a[0]},${a[1]},${a[2]},.85)`; g.lineWidth = 1 + rnd() * 1.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - 0.5) * 14, y + L * 0.5, x + (rnd() - 0.5) * 20, y + L); g.stroke(); } }
  else { const base = { purple: '#4a1d47', red: '#6e1414', green: '#24391f' }[look]; g.fillStyle = base; g.fillRect(0, 0, 512, 512); for (let k = 0; k < 5200; k++) { const v = rnd() < 0.5; g.fillStyle = `rgba(${v ? 255 : 0},${v ? 225 : 0},${v ? 210 : 0},${0.02 + rnd() * 0.05})`; if (rnd() < 0.5) g.fillRect(rnd() * 512, rnd() * 512, 10 + rnd() * 40, 1.4); else g.fillRect(rnd() * 512, rnd() * 512, 1.4, 10 + rnd() * 40); } for (let k = 0; k < 9; k++) { const x = 30 + k * 56, l = g.createLinearGradient(x - 24, 0, x + 24, 0); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(0.5, `rgba(0,0,0,${0.20 + rnd() * 0.14})`); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(x - 24, 0, 48, 512); }
    const trim = look === 'green' ? '#a08a52' : '#b98a34'; g.fillStyle = trim; for (const [x, y, w, h] of [[0, 488, 512, 17], [6, 0, 13, 505], [493, 0, 13, 505]]) g.fillRect(x, y, w, h); g.strokeStyle = look === 'green' ? '#3b4a26' : '#6d4a16'; g.lineWidth = 2; for (let x = 6; x < 512; x += 13) { g.beginPath(); g.moveTo(x, 490); g.lineTo(x + 6.5, 502); g.lineTo(x + 13, 490); g.stroke(); } for (let y = 4; y < 490; y += 13) for (const x of [8, 495]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 9, y + 6.5); g.lineTo(x, y + 13); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: look === 'fur' ? 1 : 0.86, alphaTest: look === 'fur' ? 0.45 : 0 }); mats.set(look, m); return m;
}
