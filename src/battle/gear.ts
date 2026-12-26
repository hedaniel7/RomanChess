// Waffen und Schilde. Jeder Gegenstand: Griff im Ursprung, Spitze Richtung +y, Klinge Richtung +z. Schilde: Vorderseite +z, Griff quer im Ursprung.
// Bemalung kommt aus gear.webp, zusammengesetzt aus Daniels Ausrüstungsblättern.
import * as THREE from 'three';

type Box = [number, number, number, number];
const A = { scutum: [0, 0, 512, 1024], scutumBack: [512, 0, 512, 1024], hex: [1024, 0, 512, 1024], hexBack: [1536, 0, 512, 1024], ash: [4, 1024, 56, 1024], pole: [68, 1024, 56, 1024], blade: [128, 1024, 128, 1024], hilt: [256, 1024, 128, 512], sheath: [384, 1024, 128, 512], knife: [512, 1024, 512, 128], block: [512, 1152, 64, 192], iron: [652, 1157, 36, 20], bind: [768, 1152, 64, 96] } satisfies Record<string, Box>;

/** Sammelt Dreiecke; Metall und Nichtmetall getrennt, damit jeder Gegenstand mit zwei Aufrufen gezeichnet ist. */
class Build {
  private parts: Record<'dull' | 'metal', { p: number[]; n: number[]; u: number[]; i: number[] }> = { dull: { p: [], n: [], u: [], i: [] }, metal: { p: [], n: [], u: [], i: [] } };
  add(g: THREE.BufferGeometry, kind: 'dull' | 'metal', box: Box, uv?: (x: number, y: number, z: number, u: number, v: number) => [number, number]) {
    const P = g.attributes.position as THREE.BufferAttribute, N = g.attributes.normal as THREE.BufferAttribute, U = g.attributes.uv as THREE.BufferAttribute, t = this.parts[kind], o = t.p.length / 3;
    for (let k = 0; k < P.count; k++) { t.p.push(P.getX(k), P.getY(k), P.getZ(k)); t.n.push(N.getX(k), N.getY(k), N.getZ(k)); const [a, b] = uv ? uv(P.getX(k), P.getY(k), P.getZ(k), U.getX(k), 1 - U.getY(k)) : [U.getX(k), 1 - U.getY(k)]; t.u.push((box[0] + a * box[2]) / 2048, 1 - (box[1] + b * box[3]) / 2048); }
    if (g.index) for (let k = 0; k < g.index.count; k++) t.i.push(o + g.index.getX(k)); else for (let k = 0; k < P.count; k++) t.i.push(o + k);
    return this;
  }
  done(m: Mats) {
    const out = new THREE.Group(), kinds = (['dull', 'metal'] as const).filter((k) => this.parts[k].p.length);
    if (m.one) { // ein Netz für beides: spart auf dem Brett die Hälfte der Zeichenaufrufe
      const p: number[] = [], n: number[] = [], u: number[] = [], i: number[] = [], w: number[] = []; for (const k of kinds) { const t = this.parts[k], o = p.length / 3; for (const x of t.p) p.push(x); for (const x of t.n) n.push(x); for (const x of t.u) u.push(x); for (const x of t.i) i.push(x + o); for (let q = 0; q < t.p.length / 3; q++) w.push(k === 'metal' ? 1 : 0); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('iron', new THREE.Float32BufferAttribute(w, 1)); g.setIndex(i); const mesh = new THREE.Mesh(g, m.one); mesh.castShadow = mesh.receiveShadow = true; out.add(mesh); return out; }
    for (const k of kinds) { const t = this.parts[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t.u, 2)); g.setIndex(t.i); const mesh = new THREE.Mesh(g, m[k]); mesh.castShadow = k === 'dull' || kinds.length === 1; mesh.receiveShadow = true; out.add(mesh); }
    return out;
  }
}
/** `one` = beides in einem Material, für alles, was nur auf dem Brett steht. */
export interface Mats { dull: THREE.MeshStandardMaterial; metal: THREE.MeshStandardMaterial; one?: THREE.MeshStandardMaterial }
export function oneMaterial(m: Mats): THREE.MeshStandardMaterial { const o = m.dull.clone(); o.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iron; varying float vIron;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIron = iron;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIron;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .36, vIron);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .88, vIron);'); }; return o; }
export function gearMaterials(tex: THREE.Texture): Mats {
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 6;
  return { dull: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, side: THREE.DoubleSide }), metal: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.36, metalness: 0.88, color: '#ffffff', side: THREE.DoubleSide }) };
}
const rod = (r0: number, r1: number, y0: number, y1: number, seg = 10) => new THREE.CylinderGeometry(r1, r0, y1 - y0, seg, 1).translate(0, (y0 + y1) / 2, 0);
/** Holzsplitter an einer Bruchstelle */
function splinters(b: Build, y: number, up: number, r: number, box: Box) { for (let k = 0; k < 9; k++) { const a = k * 2.4, d = r * (0.25 + 0.6 * ((k * 0.37) % 1)), h = 0.035 + 0.075 * ((k * 0.61) % 1); b.add(new THREE.ConeGeometry(r * 0.42, h, 4).rotateX(up > 0 ? 0 : Math.PI).translate(Math.cos(a) * d, y + (up * h) / 2 - up * 0.004, Math.sin(a) * d), 'dull', box, (_x, yy, _z, u) => [0.3 + u * 0.4, 0.4 + yy * 0.2]); } }
/** Schaft: Rundung der Zeichnung um den Stab legen */
const wrap = (y0: number, y1: number) => (_x: number, y: number, _z: number, u: number): [number, number] => [0.12 + 0.76 * Math.abs(1 - 2 * ((u * 2) % 1)), 1 - (y - y0) / (y1 - y0)];

export const PILUM = { tip: 0.98, butt: -1.02 }, SPEAR = { tip: 1.10, butt: -1.02 }, GLADIUS = { tip: 0.60 }, KNIFE = { tip: 0.32 }, SAX = { tip: 0.62 }, AXE = { tip: 0.50 }, LONG = { tip: 0.82 }, DAGGER = { tip: 0.36 };
/** Spitze und Richtung des verbogenen Eisens, damit es genau dort steckt, wo es eingedrungen ist. */
const bent = (t: number) => { const b = Math.max(0, t - 0.35) ** 1.5 * 0.42; return new THREE.Vector3(b, 0.42 + t * 0.50 - b * 0.35, 0); };
export const PILUM_BENT = (() => { const e = bent(1), d = e.clone().sub(bent(0.875)).normalize(); return { tip: e.clone().addScaledVector(d, 0.06), dir: d }; })();
const cut = 0.34; // Bruchstelle über dem Griff

function pilum(m: Mats, part: 'whole' | 'head' | 'shaft') {
  const b = new Build(), r = 0.0145;
  if (part !== 'head') { const top = part === 'whole' ? 0.30 : 0.10; b.add(rod(r, r, -0.96, top), 'dull', A.ash, wrap(-0.96, 0.32)); b.add(rod(0.0165, 0.0155, -1.02, -0.95), 'metal', A.iron); if (part === 'shaft') splinters(b, top, 1, r, A.ash); }
  if (part !== 'shaft') {
    if (part === 'head') { b.add(rod(r, r, 0.12, 0.30), 'dull', A.ash, wrap(-0.96, 0.32)); splinters(b, 0.12, -1, r, A.ash); }
    b.add(new THREE.BoxGeometry(0.036, 0.15, 0.036).translate(0, 0.365, 0), 'dull', A.block);
    for (const y of [0.33, 0.40]) b.add(new THREE.SphereGeometry(0.007, 6, 5).translate(0, y, 0.018), 'metal', A.iron);
    // eiserner Schaft; der abgebrochene ist verbogen, wie es beim echten Pilum gewollt war
    const pts: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) pts.push(part === 'head' ? bent(k / 8) : new THREE.Vector3(0, 0.42 + (k / 8) * 0.5, 0));
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.0062, 6), 'metal', A.iron); const e = pts[8], d = e.clone().sub(pts[7]).normalize(); const cone = new THREE.ConeGeometry(0.0125, 0.065, 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).translate(e.x + d.x * 0.03, e.y + d.y * 0.03, 0); b.add(cone, 'metal', A.iron);
  }
  return b.done(m);
}
function spear(m: Mats, part: 'whole' | 'head' | 'shaft') {
  const b = new Build(), r = 0.0125;
  if (part !== 'head') { const top = part === 'whole' ? 0.93 : cut; b.add(rod(r * 1.05, r, -1.02, top), 'dull', A.pole, wrap(-1.02, 0.93)); if (part === 'shaft') splinters(b, top, 1, r, A.pole); }
  if (part !== 'shaft') {
    if (part === 'head') { b.add(rod(r, r, cut + 0.02, 0.93), 'dull', A.pole, wrap(-1.02, 0.93)); splinters(b, cut + 0.02, -1, r, A.pole); }
    b.add(rod(0.0150, 0.0135, 0.84, 0.92, 12), 'dull', A.bind); b.add(rod(0.0135, 0.009, 0.92, 0.985), 'metal', A.iron);
    b.add(leaf([[0.975, 0.007], [1.0, 0.016], [1.03, 0.020], [1.07, 0.013], [1.10, 0.0005]], 0.0055), 'metal', A.blade, (_x, y, z) => [0.5 + z * 9, 0.6 - (y - 0.98) * 3]);
  }
  return b.done(m);
}
/** Klinge mit Mittelgrat: Profil [Höhe, halbe Breite] */
function leaf(p: number[][], thick: number, oneEdge = 0) {
  const v: number[] = [], i: number[] = [];
  for (const [y, w] of p) v.push(0, y, w, thick, y, oneEdge * w, 0, y, -w * (oneEdge ? 0.55 : 1), -thick, y, oneEdge * w);
  for (let k = 0; k < p.length - 1; k++) for (let s = 0; s < 4; s++) { const a = k * 4 + s, b = k * 4 + ((s + 1) % 4); i.push(a, b, a + 4, b, b + 4, a + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((v.length / 3) * 2).fill(0.5), 2)); g.setIndex(i); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
const lathe = (p: number[][], seg = 12) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const hiltUV = (_x: number, y: number, z: number): [number, number] => [0.5 + z * 9, clampUV(1 - (y + 0.11) / 0.20)];
const clampUV = (x: number) => Math.min(0.98, Math.max(0.02, x));
function gladius(m: Mats) {
  const b = new Build();
  b.add(leaf([[0.075, 0.026], [0.12, 0.0265], [0.30, 0.0225], [0.44, 0.0245], [0.51, 0.021], [0.60, 0.0004]], 0.0042), 'metal', A.blade, (_x, y, z) => [0.5 + z * 17, clampUV((y - 0.075) / 0.525)]);
  b.add(lathe([[0, -0.115], [0.007, -0.112], [0.006, -0.10], [0.024, -0.095], [0.030, -0.075], [0.024, -0.055], [0.012, -0.050]]), 'dull', A.hilt, hiltUV);
  b.add(lathe([[0.012, -0.050], [0.0155, -0.038], [0.0125, -0.026], [0.016, -0.012], [0.0125, 0.002], [0.0155, 0.018], [0.0125, 0.030], [0.013, 0.04]]).scale(0.85, 1, 1), 'dull', A.hilt, hiltUV);
  b.add(lathe([[0, 0.04], [0.030, 0.043], [0.035, 0.055], [0.034, 0.068], [0, 0.07]]).scale(0.62, 1, 1), 'dull', A.hilt, hiltUV); b.add(lathe([[0, 0.066], [0.037, 0.067], [0.037, 0.077], [0, 0.078]]).scale(0.6, 1, 1), 'metal', A.hilt, () => [0.5, 0.95]);
  return b.done(m);
}
function scabbard(m: Mats) {
  const b = new Build(), uv = (_x: number, y: number, z: number): [number, number] => [clampUV(0.5 + z * 14), clampUV(-(y - 0.07) / 0.56)];
  b.add(lathe([[0, -0.50], [0.010, -0.495], [0.009, -0.48], [0.020, -0.40], [0.031, -0.34], [0.032, -0.12], [0.034, 0.05], [0.034, 0.068], [0, 0.07]]).scale(0.45, 1, 1).rotateY(0), 'dull', A.sheath, uv);
  for (const y of [-0.0, -0.10]) b.add(new THREE.TorusGeometry(0.034, 0.004, 6, 18).rotateX(Math.PI / 2).scale(0.5, 1, 1).translate(0, y, 0), 'metal', A.sheath, () => [0.5, 0.05]);
  return b.done(m);
}
function knife(m: Mats) {
  const b = new Build();
  b.add(leaf([[0.058, 0.0135], [0.10, 0.0145], [0.22, 0.0155], [0.28, 0.011], [0.32, 0.0004]], 0.0032, -0.35), 'metal', A.blade, (_x, y, z) => [0.5 + z * 20, clampUV((y - 0.058) / 0.3)]);
  b.add(lathe([[0, -0.062], [0.013, -0.06], [0.0155, -0.04], [0.0135, 0.0], [0.0145, 0.045], [0.012, 0.06], [0, 0.061]]).scale(0.75, 1, 1), 'dull', A.knife, (_x, y, z) => [clampUV(0.02 + (y + 0.06) * 1.9), 0.42 + z * 12]);
  return b.done(m);
}
function knifeSheath(m: Mats) {
  const g = new THREE.BoxGeometry(0.016, 0.30, 0.052, 1, 6, 2), p = g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) { const y = p.getY(k); if (y > 0.05) p.setZ(k, p.getZ(k) * (1 - ((y - 0.05) / 0.1) ** 2 * 0.75) - ((y - 0.05) / 0.1) ** 2 * 0.012); } g.translate(0, 0.205, 0); g.computeVertexNormals();
  return new Build().add(g, 'dull', A.knife, (_x, y, z) => [clampUV(0.28 + ((y - 0.055) / 0.3) * 0.71), clampUV(0.5 - z * 17)]).done(m);
}
/** Einschneidiges Schwert der Germanen: ein Messer, zur Waffe verlängert. In Gräbern der Zeit häufig. */
function sax(m: Mats) {
  const b = new Build();
  b.add(leaf([[0.060, 0.0165], [0.12, 0.0175], [0.40, 0.0200], [0.52, 0.0170], [0.62, 0.0004]], 0.0038, -0.35), 'metal', A.blade, (_x, y, z) => [0.5 + z * 17, clampUV((y - 0.06) / 0.56)]);
  b.add(lathe([[0, -0.085], [0.014, -0.082], [0.0165, -0.055], [0.0138, -0.01], [0.0150, 0.045], [0.0125, 0.062], [0, 0.063]]).scale(0.78, 1, 1.1), 'dull', A.knife, (_x, y, z) => [clampUV(0.02 + (y + 0.08) * 1.6), 0.42 + z * 12]);
  return b.done(m);
}
/** Axt: Schneide nach +z, der Bart nach unten. Äxte lagen bei den Toten von Alken Enge, frühes 1. Jahrhundert. */
function axe(m: Mats) {
  const b = new Build(); b.add(rod(0.0155, 0.0125, -0.13, 0.49, 10), 'dull', A.ash, wrap(-0.96, 0.32)); b.add(new THREE.SphereGeometry(0.019, 8, 6).scale(1, 0.8, 1).translate(0, -0.13, 0), 'dull', A.ash, () => [0.5, 0.5]); for (const y of [-0.03, 0.02]) b.add(rod(0.0165, 0.0165, y, y + 0.03, 10), 'dull', A.bind);
  const sh = new THREE.Shape(); sh.moveTo(-0.030, 0.475); sh.lineTo(0.022, 0.478); sh.quadraticCurveTo(0.075, 0.478, 0.135, 0.505); sh.quadraticCurveTo(0.152, 0.430, 0.125, 0.345); sh.quadraticCurveTo(0.075, 0.392, 0.022, 0.402); sh.lineTo(-0.030, 0.405); sh.closePath(); // gezeichnet in (z, y)
  const g = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 7 }), p = g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) { const z = p.getX(k), y = p.getY(k), w = 0.0195 * Math.max(0.03, 1 - Math.max(0, z - 0.02) / 0.118); p.setXYZ(k, (p.getZ(k) - 0.5) * 2 * w, y, z); } g.computeVertexNormals();
  b.add(g, 'metal', A.blade, (_x, y, z) => [clampUV(0.2 + z * 4), clampUV(0.3 + (y - 0.4) * 2.5)]); return b.done(m);
}
function saxSheath(m: Mats) {
  const g = new THREE.BoxGeometry(0.018, 0.57, 0.056, 1, 8, 2), p = g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) { const y = p.getY(k); if (y > 0.17) p.setZ(k, p.getZ(k) * (1 - ((y - 0.17) / 0.115) ** 2 * 0.75) - ((y - 0.17) / 0.115) ** 2 * 0.010); } g.translate(0, 0.345, 0); g.computeVertexNormals();
  return new Build().add(g, 'dull', A.knife, (_x, y, z) => [clampUV(0.28 + ((y - 0.06) / 0.57) * 0.71), clampUV(0.5 - z * 16)]).done(m);
}
function tube(path: THREE.Vector3[], r: number, closed = true) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, closed, 'catmullrom', 0.02), path.length * 2, r, 6, closed); }

const SW = 0.325, SH = 0.525, SD = 0.125; // Scutum: halbe Breite, halbe Höhe, Wölbung
export const SCUTUM = { w: SW, h: SH, front: 0.09 }, HEX = { w: 0.25, h: 0.56, front: 0.06 };
const bow = (x: number) => SD * (1 - Math.cos((x / SW) * 1.15)) / (1 - Math.cos(1.15));
function scutum(m: Mats) {
  const b = new Build(), z0 = 0.075, uvF = (x: number, y: number): [number, number] => { const u = x / SW, top = 0.004 + 0.038 * u * u; return [clampUV(0.5 + u * 0.495), top + (0.5 - y / SH / 2) * (1 - 2 * top + 0.004)]; };
  const sheet = (z: number, flip: boolean) => { const g = new THREE.PlaneGeometry(SW * 2, SH * 2, 16, 4), p = g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) p.setZ(k, z - bow(p.getX(k))); if (flip) { const ix = g.index!; for (let k = 0; k < ix.count; k += 3) { const a = ix.getX(k); ix.setX(k, ix.getX(k + 1)); ix.setX(k + 1, a); } } g.computeVertexNormals(); return g; };
  b.add(sheet(z0, false), 'dull', A.scutum, uvF); b.add(sheet(z0 - 0.011, true), 'dull', A.scutumBack, (x, y) => [clampUV(0.5 - (x / SW) * 0.49), clampUV(0.5 - (y / SH) * 0.495)]);
  const ring: THREE.Vector3[] = []; for (let k = 0; k <= 12; k++) { const x = -SW + (2 * SW * k) / 12; ring.push(new THREE.Vector3(x, SH, z0 - 0.005 - bow(x))); } for (let k = 1; k < 8; k++) ring.push(new THREE.Vector3(SW, SH - (2 * SH * k) / 8, z0 - 0.005 - SD)); for (let k = 0; k <= 12; k++) { const x = SW - (2 * SW * k) / 12; ring.push(new THREE.Vector3(x, -SH, z0 - 0.005 - bow(x))); } for (let k = 1; k < 8; k++) ring.push(new THREE.Vector3(-SW, -SH + (2 * SH * k) / 8, z0 - 0.005 - SD));
  b.add(tube(ring, 0.0095), 'metal', A.scutum, (_x, _y, _z, u) => [0.1 + 0.8 * u, 0.006]);
  const plate = new THREE.BoxGeometry(0.215, 0.205, 0.006, 6, 1, 1).translate(0, 0, z0 + 0.004); { const p = plate.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) - bow(p.getX(k))); plate.computeVertexNormals(); } b.add(plate, 'metal', A.scutum, uvF);
  b.add(new THREE.SphereGeometry(0.083, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.78).translate(0, 0, z0 + 0.003), 'metal', A.scutum, uvF);
  for (const x of [-1, 1]) for (const y of [-1, 1]) b.add(new THREE.SphereGeometry(0.010, 8, 6).translate(x * 0.088, y * 0.083, z0 + 0.004), 'metal', A.scutum, () => [0.38, 0.415]);
  b.add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.22, 8).rotateZ(Math.PI / 2), 'dull', A.ash, (x) => [0.5, 0.5 + x]); for (const x of [-1, 1]) b.add(new THREE.BoxGeometry(0.02, 0.05, 0.075).translate(x * 0.105, 0, 0.03), 'metal', A.iron);
  return b.done(m);
}
function hex(m: Mats) {
  const b = new Build(), W = HEX.w, H = HEX.h, z0 = 0.05, half = (y: number) => W * (0.44 + 0.56 * (1 - Math.abs(y) / H)), uv = (s: number) => (x: number, y: number): [number, number] => [0.5 + s * (x / W) * 0.495, 0.5 - (y / H) * 0.495];
  const sheet = (z: number, s: number) => { const g = new THREE.PlaneGeometry(2, H * 2, 8, 12), p = g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) { const y = p.getY(k), x = p.getX(k) * half(y); p.setXYZ(k, x, y, z - x * x * 0.35); } if (s < 0) { const ix = g.index!; for (let k = 0; k < ix.count; k += 3) { const a = ix.getX(k); ix.setX(k, ix.getX(k + 1)); ix.setX(k + 1, a); } } g.computeVertexNormals(); return g; };
  b.add(sheet(z0, 1), 'dull', A.hex, uv(1)); b.add(sheet(z0 - 0.012, -1), 'dull', A.hexBack, uv(-1));
  const c: THREE.Vector3[] = [], t = W * 0.44, at = (x: number, y: number) => new THREE.Vector3(x, y, z0 - 0.006 - x * x * 0.35), line = (x0: number, y0: number, x1: number, y1: number, n: number) => { for (let k = 0; k < n; k++) c.push(at(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n)); }; line(-t, H, t, H, 4); line(t, H, W, 0, 7); line(W, 0, t, -H, 7); line(t, -H, -t, -H, 4); line(-t, -H, -W, 0, 7); line(-W, 0, -t, H, 7);
  b.add(tube(c, 0.009), 'dull', A.hexBack, (_x, _y, _z, u) => [0.32 + 0.36 * u, 0.004]);
  b.add(new THREE.CylinderGeometry(0.098, 0.098, 0.005, 22).rotateX(Math.PI / 2).translate(0, 0, z0 + 0.003), 'metal', A.hex, uv(1)); b.add(new THREE.SphereGeometry(0.072, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.95).translate(0, 0, z0 + 0.004), 'metal', A.hex, uv(1));
  b.add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.20, 8).rotateZ(Math.PI / 2), 'dull', A.pole, (x) => [0.5, 0.5 + x]); for (const x of [-1, 1]) b.add(new THREE.BoxGeometry(0.018, 0.03, 0.05).translate(x * 0.09, 0, 0.02), 'dull', A.pole);
  return b.done(m);
}
/** Langes Schwert: Arminius, Thusnelda und die Reiter. */
function long(m: Mats) {
  const b = new Build(), grip = (_x: number, y: number, z: number): [number, number] => [0.5 + z * 9, clampUV((y + 0.08) / 0.14)];
  b.add(leaf([[0.062, 0.0235], [0.12, 0.0235], [0.40, 0.0215], [0.64, 0.019], [0.76, 0.012], [0.82, 0.0004]], 0.0038), 'metal', A.blade, (_x, y, z) => [0.5 + z * 18, clampUV((y - 0.062) / 0.76)]);
  b.add(lathe([[0.0125, -0.078], [0.0140, -0.05], [0.0128, -0.02], [0.0142, 0.012], [0.0125, 0.046]]).scale(0.8, 1, 1), 'dull', A.bind, grip);
  b.add(new THREE.BoxGeometry(0.018, 0.014, 0.098).translate(0, 0.054, 0), 'metal', A.iron); b.add(lathe([[0, -0.112], [0.012, -0.108], [0.021, -0.095], [0.018, -0.080], [0, -0.076]]).scale(0.62, 1, 1.1), 'metal', A.iron);
  return b.done(m);
}
/** Pugio: Agrippinas Dolch mit geschweifter Klinge. */
function dagger(m: Mats) {
  const b = new Build();
  b.add(leaf([[0.052, 0.027], [0.095, 0.020], [0.165, 0.028], [0.26, 0.019], [0.36, 0.0004]], 0.0042), 'metal', A.blade, (_x, y, z) => [0.5 + z * 16, clampUV((y - 0.052) / 0.31)]);
  b.add(lathe([[0.010, -0.052], [0.0135, -0.03], [0.0115, 0.0], [0.0135, 0.022], [0.011, 0.045]]).scale(0.8, 1, 1), 'dull', A.bind, (_x, y, z) => [0.5 + z * 9, clampUV((y + 0.05) / 0.1)]);
  b.add(new THREE.BoxGeometry(0.018, 0.012, 0.074).translate(0, 0.050, 0), 'metal', A.iron); b.add(lathe([[0, -0.084], [0.010, -0.081], [0.018, -0.068], [0.013, -0.054], [0, -0.052]]).scale(0.7, 1, 1), 'metal', A.iron);
  return b.done(m);
}
/** Ovaler Reiterschild, bemalt nach dem Blatt des römischen Reiters. */
function oval(tex: THREE.Texture) {
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const W = 0.255, H = 0.51, z0 = 0.055, dome = (x: number, y: number) => z0 - 0.05 * ((x / W) ** 2 * 0.6 + (y / H) ** 2 * 0.6), out = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), back = new THREE.MeshStandardMaterial({ color: '#6d4a2c', roughness: 0.9, side: THREE.BackSide }), iron = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.85 });
  const grid = new THREE.RingGeometry(0.001, 1, 40, 5), q = grid.attributes.position as THREE.BufferAttribute; for (let k = 0; k < q.count; k++) { const x = q.getX(k) * W, y = q.getY(k) * H; q.setXYZ(k, x, y, dome(x, y)); } grid.computeVertexNormals();
  const uv = (g: THREE.BufferGeometry) => { const a = g.attributes.position as THREE.BufferAttribute, u = g.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < a.count; k++) u.setXY(k, 0.5 + (a.getX(k) / W) * 0.49, 0.5 + (a.getY(k) / H) * 0.49); return g; };
  const boss = uv(new THREE.SphereGeometry(0.072, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 0, z0)); uv(grid);
  for (const [g, m] of [[grid, mat], [grid, back], [boss, iron]] as const) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; out.add(o); } return out;
}
/** Der Legionsadler auf seiner Stange. Griff im Ursprung, das Ende steht 1,12 m darunter auf dem Boden. */
function standard(m: Mats, eagle: THREE.Object3D) {
  const b = new Build(); b.add(rod(0.0155, 0.0150, -1.08, 0.90, 12), 'dull', A.ash, wrap(-1.08, 0.90)); b.add(rod(0.007, 0.018, -1.12, -1.06, 8), 'metal', A.iron); const out = b.done(m); eagle.position.y = 0.885; out.add(eagle); return out;
}
/** Was nach einem Treffer im Schild bleibt. Spitze im Ursprung, der Rest zeigt nach −y. */
function stub(m: Mats, kind: 'pilum' | 'spear') {
  const b = new Build(); if (kind === 'spear') { b.add(rod(0.0125, 0.0125, -0.36, -0.15, 8), 'dull', A.pole, wrap(-1.02, 0.93)); splinters(b, -0.36, -1, 0.0125, A.pole); b.add(rod(0.0150, 0.0135, -0.23, -0.16, 10), 'dull', A.bind); b.add(rod(0.0135, 0.009, -0.16, -0.09, 8), 'metal', A.iron); return b.done(m); }
  const pts = [0, 0.09, 0.17, 0.25, 0.32].map((y, k) => new THREE.Vector3(k > 1 ? (k - 1) ** 1.6 * 0.013 : 0, -y, 0)), e = pts[4]; b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0066, 6), 'metal', A.iron); b.add(new THREE.BoxGeometry(0.034, 0.10, 0.034).rotateZ(0.5).translate(e.x + 0.022, e.y - 0.04, 0), 'dull', A.block); return b.done(m);
}
const ARROW = 0.74;
/** Pfeil: Spitze im Ursprung, Federn bei −y. `snapped` = abgebrochen. */
function arrow(m: Mats, snapped = false) {
  const b = new Build(), end = snapped ? -0.24 : -ARROW; b.add(rod(0.0048, 0.0048, end, -0.05, 6), 'dull', A.pole, wrap(-1.02, 0.93)); b.add(leaf([[-0.062, 0.004], [-0.045, 0.0095], [0, 0.0003]], 0.0035), 'metal', A.iron); if (snapped) splinters(b, end, -1, 0.006, A.pole);
  else for (let k = 0; k < 3; k++) { const f = new THREE.PlaneGeometry(0.026, 0.13, 1, 3), p = f.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - Math.max(0, p.getX(i)) * 0.9); f.translate(0.016, end + 0.105, 0).rotateY((k * Math.PI * 2) / 3); f.computeVertexNormals(); b.add(f, 'dull', A.bind, (x, y) => [0.3 + x * 8, 0.3 + (y - end) * 2]); }
  return b.done(m);
}
/** Bogen: Griff im Ursprung, Arme längs y, geschossen wird nach +z. Die Sehne rechnet `Archer` in jedem Bild neu. */
function bowed(m: Mats, horn: boolean) {
  const b = new Build(), H = horn ? 0.56 : 0.74, at = (u: number) => { const a = Math.abs(u), z = horn ? 0.10 * Math.sin(a * Math.PI) - 0.17 * a ** 2 + 0.11 * Math.max(0, a - 0.8) * 5 * 0.55 : -0.20 * a * a; return new THREE.Vector3(0, u * H, z); }, pts: THREE.Vector3[] = []; for (let k = -10; k <= 10; k++) pts.push(at(k / 10));
  b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, horn ? 0.0125 : 0.0118, 7), 'dull', horn ? A.block : A.pole, (_x, y, _z, _u, v) => [0.2 + v * 0.6, 0.5 + y * 0.6]); b.add(rod(0.0175, 0.0175, -0.06, 0.06, 9), 'dull', A.bind); const o = b.done(m); o.userData = { top: at(1), low: at(-1) }; return o;
}
function quiver(m: Mats) {
  const b = new Build(); b.add(new THREE.CylinderGeometry(0.052, 0.044, 0.50, 12, 1, true).translate(0, -0.05, 0), 'dull', A.sheath, (_x, y, _z, u) => [0.1 + u * 0.8, clampUV(0.4 - y)]); b.add(new THREE.CylinderGeometry(0.044, 0.044, 0.01, 12).translate(0, -0.30, 0), 'dull', A.sheath, () => [0.5, 0.5]);
  for (let k = 0; k < 6; k++) { const M = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(k * 1.9) * 0.022, -0.28, Math.sin(k * 1.9) * 0.022), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(k * 3) * 0.05, k, Math.cos(k * 2) * 0.05)), new THREE.Vector3(1, 1, 1)); b.add(rod(0.0048, 0.0048, 0, ARROW, 5).applyMatrix4(M), 'dull', A.pole, () => [0.5, 0.5]); for (let f = 0; f < 3; f++) b.add(new THREE.PlaneGeometry(0.026, 0.12).translate(0.016, ARROW - 0.09, 0).rotateY((f * Math.PI * 2) / 3).applyMatrix4(M), 'dull', A.bind, () => [0.35, 0.5]); }
  return b.done(m);
}
/** Leiter für den Turm der Germanen: zwei Stangen, gebundene Sprossen. Fuß im Ursprung, steht in y. */
function ladder(m: Mats, tall: number) { const b = new Build(); for (const x of [-0.19, 0.19]) b.add(rod(0.026, 0.021, 0, tall, 8).translate(x, 0, 0), 'dull', A.pole, wrap(0, tall)); for (let y = 0.22; y < tall - 0.1; y += 0.25) { b.add(rod(0.017, 0.017, -0.24, 0.24, 7).rotateZ(Math.PI / 2 + Math.sin(y * 9) * 0.03).translate(0, y, 0.012), 'dull', A.ash, () => [0.5, 0.4]); for (const x of [-0.19, 0.19]) b.add(new THREE.TorusGeometry(0.030, 0.008, 5, 9).rotateX(Math.PI / 2).translate(x, y, 0.004), 'dull', A.bind, () => [0.4, 0.4]); } return b.done(m); }
export const gear = { ladder, pilum, spear, gladius, scabbard, knife, knifeSheath, sax, axe, saxSheath, scutum, hex, long, dagger, oval, standard, stub, arrow, bow: bowed, quiver };
export const BLADES = { gladius: { make: gladius, tip: GLADIUS.tip, sheath: scabbard }, knife: { make: knife, tip: KNIFE.tip, sheath: knifeSheath }, sax: { make: sax, tip: SAX.tip, sheath: saxSheath }, axe: { make: axe, tip: AXE.tip, sheath: null }, long: { make: long, tip: LONG.tip, sheath: null }, dagger: { make: dagger, tip: DAGGER.tip, sheath: null } };
