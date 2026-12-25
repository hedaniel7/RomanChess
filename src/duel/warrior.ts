// Germanischer Krieger, aus Eiche geschnitzt: nackter Oberkörper, Hose, Fellumhang, Bart, Suebenknoten,
// runder Bretterschild mit eisernem Stachelbuckel, Speer (Framea).

import * as THREE from 'three';
import { Clay, REST, Sculpture, TAU, at, body, detail, face, lathe, mix, muscles, shell, step, type Block, type V3, type Weights } from './kit.ts';

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function warrior(): Block[] {
  const s = new Sculpture();
  const clay = muscles(body());
  s.add('skin', clay.mesh([-0.38, -0.01, -0.22], [0.38, 1.6, 0.18], 0.0105), clay.weights);
  s.add('skin', face(false).mesh([-0.11, 1.52, -0.14], [0.11, 1.82, 0.13], 0.0052), 'head');
  hair(s);
  trousers(s);
  cloak(s);
  // Gürtel, Schnalle, Messer
  s.add('leather', shell((u, v) => { const a = u * TAU; return [Math.sin(a) * 0.172, 1.035 - v * 0.055, -Math.cos(a) * 0.128]; }, 40, 3, 0.012, { closed: true }), 'pelvis');
  s.add('iron', at(new THREE.TorusGeometry(0.032, 0.007, 8, 20), 0, 1.008, -0.137), 'pelvis');
  s.add('iron', at(new THREE.BoxGeometry(0.008, 0.06, 0.008), 0.004, 1.008, -0.142, 0, 0, 0.3), 'pelvis');
  s.add('leather', shell((u, v) => [0.03 + (u - 0.5) * 0.03, 0.99 - v * 0.17, -0.142 - v * 0.03], 1, 5, 0.006, { mid: () => [0, 0.9, 1] }), 'pelvis');
  s.add('leather', at(new THREE.BoxGeometry(0.018, 0.24, 0.042), -0.19, 0.9, -0.03, -0.35, 0, -0.1), 'pelvis');
  s.add('iron', at(lathe([[0, 0], [0.014, 0.01], [0.011, 0.09], [0.018, 0.1], [0, 0.11]], 8), -0.202, 1.015, -0.072, -0.35, 0, -0.1), 'pelvis');
  // Armreif und Oberarmband
  for (const [y, r, b] of [[0.955, 0.034, 'foreL'], [0.94, 0.034, 'foreL'], [0.955, 0.034, 'foreR'], [1.27, 0.062, 'armR']] as const) {
    const side = b.endsWith('L') ? -1 : 1, x = side * (y > 1.1 ? 0.226 : 0.257);
    s.add('iron', at(new THREE.TorusGeometry(r, 0.0065, 8, 24), x, y, -0.004, Math.PI / 2 + 0.1), b);
  }
  shield(s);
  spear(s);
  return s.build();
}

// Büschel: spitz zulaufende Strähne, die sich mit `curl` biegt
function tuft(length: number, width: number, curl: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(width / Math.sqrt(detail.q), length, detail.q < 1 ? 3 : 4, detail.q < 1 ? 1 : 3, true).translate(0, length / 2, 0);
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) { const h = p.getY(k) / length; p.setZ(k, p.getZ(k) * 0.55 + h * h * curl); }
  g.computeVertexNormals();
  return g;
}
// Strähne von p in Richtung d
function strand(p: V3, d: V3, length: number, width: number, curl: number): THREE.BufferGeometry {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize());
  return tuft(length, width, curl).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), q, new THREE.Vector3(1, 1, 1)));
}

function hair(s: Sculpture) {
  // Glatte Kappe, darüber Strähnen, die alle zum Knoten an der rechten Schläfe laufen
  const c = new Clay(), knot: V3 = [0.083, 1.752, 0.0];
  c.raw('head', (x, y, z) => Math.max((Math.hypot(x / 0.082, (y - 1.705) / 0.092, (z - 0.02) / 0.1) - 1) * 0.085, -(y - 1.712 + (z + 0.075) * 0.7)));
  c.raw('head', (x, y, z) => { // Knoten: verdrehter Ring
    const px = x - knot[0] - 0.012, py = y - knot[1], pz = z - knot[2], a = Math.atan2(py, pz), q = Math.hypot(py, pz) - 0.02;
    return Math.hypot(q, px) - 0.0165 - Math.sin(a * 3 + Math.atan2(px, q) * 2) * 0.0042;
  }, 0.012);
  s.add('hair', c.mesh([-0.11, 1.6, -0.12], [0.14, 1.83, 0.15], 0.0055), 'head');
  for (let i = 0; i < 260 * detail.q; i++) {
    const a = rnd() * TAU, e = Math.pow(rnd(), 0.8) * 1.75 - 0.35, y = 1.705 + Math.sin(e) * 0.093, z = 0.02 - Math.cos(a) * Math.cos(e) * 0.101, p: V3 = [Math.sin(a) * Math.cos(e) * 0.083, y, z];
    if (y < 1.712 - (z + 0.075) * 0.7 + 0.004) continue;
    const n = [p[0] / 0.083, (y - 1.705) / 0.093, (z - 0.02) / 0.101], d: V3 = [knot[0] - p[0], knot[1] - y, knot[2] - z], dot = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    s.add('hair', strand(p, [d[0] - n[0] * dot * 0.93, d[1] - n[1] * dot * 0.93, d[2] - n[2] * dot * 0.93], Math.min(0.085, 0.02 + Math.hypot(...d) * 0.7), 0.0085, 0), 'head');
  }
  for (let i = 0; i < 12; i++) s.add('hair', strand([knot[0] + 0.012, knot[1] + 0.012, knot[2]], [0.5 + rnd() * 0.5, 0.9, (rnd() - 0.5) * 0.9 - 0.2], 0.055 + rnd() * 0.02, 0.006, 0.01), 'head');
  // Bart: Strähnen in Lagen um Kinn und Wangen
  for (let i = 0; i < 170 * detail.q; i++) {
    const a = (rnd() - 0.5) * 2.5, v = rnd(), side = Math.abs(a) / 1.25;
    const y = mix(1.556, 1.612, v * (0.55 + 0.6 * side)), r = mix(0.06, 0.07, v), p: V3 = [Math.sin(a) * r * 0.92, y, -Math.cos(a) * r * 1.12 + 0.004];
    s.add('hair', strand(p, [Math.sin(a) * 0.28 - p[0] * 2.5, -1, -Math.cos(a) * 0.32], mix(0.125, 0.05, side) * (0.75 + 0.5 * rnd()), 0.0085, 0.012), 'head');
  }
  for (const q of [-1, 1]) for (let i = 0; i < 9; i++) s.add('hair', strand([q * (0.003 + i * 0.0025), 1.6225 - i * 0.0006, -0.1 + i * 0.0014], [q * (0.9 - i * 0.03), -0.42 - i * 0.05, 0.12], 0.055, 0.0055, -0.004), 'head');
  for (const q of [-1, 1]) for (let i = 0; i < 9; i++) s.add('hair', strand([q * (0.012 + i * 0.0045), 1.692, -0.0965 + i * 0.002], [q, 0.25 - i * 0.05, 0.1], 0.016, 0.004, -0.002), 'head'); // Brauen
}

function trousers(s: Sculpture) {
  for (const [q, S] of [[-1, 'L'], [1, 'R']] as const) {
    const a = REST['leg' + S].at, b = REST['shin' + S].at, c = REST['foot' + S].at;
    const path = (t: number): V3 => { const [m, n, k] = t < 1 ? [a, b, t] : [b, c, t - 1]; return [mix(m[0], n[0], k), mix(m[1], n[1], k), mix(m[2], n[2], k)]; };
    const w: Weights = (x, y) => { const k = step(0.6, 0.45, y), h = step(0.86, 1.0, y); return [['pelvis', h], ['leg' + S, (1 - k) * (1 - h)], ['shin' + S, k]]; };
    s.add('cloth', shell((u, v) => {
      const t = mix(-0.14, 1.88, v), p = path(t), w0 = u * TAU;
      const base = t < 1 ? mix(0.104, 0.075, Math.max(0, t)) : 0.075 - 0.016 * Math.sin((t - 1) * 1.8);
      const tie = t > 1.05 ? -0.012 * Math.pow(Math.abs(Math.sin((t - 1.05) * 11)), 6) : 0;
      const r = base + tie + 0.007 * Math.sin(t * 24 + Math.sin(w0 * 2 + t * 3) * 1.8) * step(0.1, 0.8, t) + 0.004 * Math.sin(w0 * 6 + t * 9);
      return [p[0] + Math.sin(w0) * r * (t < 0.2 ? 0.98 : 1), p[1], p[2] - Math.cos(w0) * r * 1.05 + (t > 1 ? 0.008 : 0)];
    }, 36, 60, 0.007, { closed: true, mid: (p) => [q * 0.112, p[1], 0] }), w);
    for (let i = 0; i < 4; i++) s.add('leather', at(new THREE.TorusGeometry(1, 0.1, 5, 22).applyMatrix4(new THREE.Matrix4().makeScale(0.067 - i * 0.003, 0.068 - i * 0.003, 0.06)), q * 0.114, 0.43 - i * 0.082, 0.006 + i * 0.003, Math.PI / 2 + (i % 2 ? 0.16 : -0.16)), 'shin' + S);
    // Bundschuh
    const shoe = new Clay();
    shoe.limb('footL', [c[0], 0.05, 0.045], [c[0] + q * 0.012, 0.036, -0.13], 0.045, 0.038, 0.04).ball('footL', [c[0] + q * 0.012, 0.034, -0.15], [0.045, 0.032, 0.05], 0.03).limb('footL', [c[0], 0.08, 0.02], [c[0], 0.14, 0.012], 0.047, 0.044, 0.03);
    s.add('leather', shoe.mesh([c[0] - 0.09, -0.012, -0.24], [c[0] + 0.09, 0.2, 0.12], 0.011), 'foot' + S);
  }
}

// Fellumhang: liegt auf den Schultern, fällt über den Rücken; darüber dicht gesetzte Fellbüschel.
function cloak(s: Sculpture) {
  const f = (u: number, v: number): V3 => {
    const a = mix(-2.25, 2.25, u), back = Math.cos(a / 1.7); // a = 0 ist der Rücken
    const top = step(0, 0.24, v), fall = Math.max(0, (v - 0.2) / 0.8), hem = mix(0.24, 1, step(-0.1, 0.75, back));
    const rx = mix(0.085, 0.262, top) + fall * 0.05, rz = mix(0.075, 0.175, top) + fall * 0.07;
    const fold = fall * 0.022 * Math.sin(a * 6.5 + 0.8 * Math.sin(a * 2));
    return [Math.sin(a) * (rx + fold), 1.525 - 0.075 * top * (1 + 0.35 * Math.abs(Math.sin(a))) - fall * 0.92 * hem, Math.cos(a) * (rz + fold) + 0.012];
  };
  const w: Weights = (x, y, z) => {
    const low = step(1.15, 0.6, y), arm = step(1.46, 1.3, y) * step(0.14, 0.24, Math.abs(x)) * (1 - low) * 0.45 * (z > 0.1 ? 0.4 : 1);
    return [['chest', (1 - low * 0.75) * (1 - arm)], ['pelvis', low * 0.75], [x < 0 ? 'armL' : 'armR', arm]];
  };
  s.add('fur', shell(f, 64, 34, 0.014, { mid: (p) => [0, p[1] - 0.05, 0] }), w);
  const R = Math.round(24 * detail.q), C = Math.round(40 * detail.q);
  for (let row = 0; row < R; row++) for (let i = 0; i < C; i++) {
    const v = Math.min(0.995, (row + 0.6 * rnd()) / (R - 0.8)), u = Math.min(0.995, Math.max(0.005, (i + rnd()) / C)), p = f(u, v), q = f(u, Math.min(1, v + 0.02)), o = f(u, Math.max(0, v - 0.02));
    const d: V3 = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], l = Math.hypot(...d) || 1, a = mix(-2.25, 2.25, u);
    const dir: V3 = [d[0] / l + Math.sin(a) * 0.42 + (rnd() - 0.5) * 0.5, d[1] / l - 0.15, d[2] / l + Math.cos(a) * 0.42 + (rnd() - 0.5) * 0.4];
    s.add('fur', strand(p, dir, (0.06 + rnd() * 0.045) / Math.sqrt(detail.q), 0.0105 + rnd() * 0.004, 0), () => w(p[0], p[1], p[2]));
  }
  // Fibel auf der rechten Schulter
  s.add('iron', at(new THREE.TorusGeometry(0.03, 0.007, 8, 20), 0.105, 1.45, -0.128, -0.5, -0.4), 'chest');
  s.add('iron', at(new THREE.CylinderGeometry(0.004, 0.003, 0.1, 6), 0.105, 1.452, -0.136, -0.3, 0, 1.2), 'chest');
}

function shield(s: Sculpture) {
  const R = 0.44, o: V3 = [-3, 1, 0];
  s.add('face', shell((u, v) => { // runde Fläche; uv wird unten auf das Quadrat gelegt
    const a = u * TAU, r = v * R; return [o[0] + Math.cos(a) * r, o[1] + Math.sin(a) * r, 0.018 * (r / R) ** 2 - 0.0035 * Math.pow(Math.abs(Math.sin(((Math.cos(a) * r) / R + 1) * Math.PI * 3.5)), 0.3)];
  }, 72, 18, 0.002, { mid: () => [-3, 1, 1] }), 'shield');
  const face = s['parts'][s['parts'].length - 1].geo, p = face.attributes.position, uv = face.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - (p.getX(i) + 3) / (2 * R), 0.5 + (p.getY(i) - 1) / (2 * R));
  for (let i = 0; i < 7; i++) { // Bretter, außen rund zugeschnitten
    const x0 = (i - 3.5) * (2 * R / 7) + 0.0025, x1 = x0 + 2 * R / 7 - 0.005, edge = (x: number) => Math.sqrt(Math.max(0, R * R - x * x)), plank = new THREE.Shape();
    for (let k = 0; k <= 5; k++) { const x = mix(x0, x1, k / 5); if (k) plank.lineTo(x, edge(x)); else plank.moveTo(x, edge(x)); }
    for (let k = 5; k >= 0; k--) { const x = mix(x0, x1, k / 5); plank.lineTo(x, -edge(x)); }
    s.add('wood', at(new THREE.ExtrudeGeometry(plank, { depth: 0.018, bevelEnabled: false }), o[0], 1, 0.012), 'shield');
  }
  s.add('leather', at(new THREE.TorusGeometry(R, 0.017, 8, 64), -3, 1, 0.016), 'shield');
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; s.add('iron', at(new THREE.SphereGeometry(0.0065, 6, 5), -3 + Math.cos(a) * (R - 0.004), 1 + Math.sin(a) * (R - 0.004), 0.001), 'shield'); }
  s.add('iron', at(lathe([[0, 0.2], [0.008, 0.19], [0.0125, 0.125], [0.02, 0.105], [0.06, 0.078], [0.078, 0.045], [0.082, 0.014], [0.115, 0.009], [0.12, 0]], 28), -3, 1, 0.002, -Math.PI / 2), 'shield');
  for (let i = 0; i < 8; i++) { const a = (i / 8 + 0.06) * TAU; s.add('iron', at(new THREE.SphereGeometry(0.0095, 8, 6), -3 + Math.cos(a) * 0.1, 1 + Math.sin(a) * 0.1, -0.008), 'shield'); }
  s.add('wood', at(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 8), -3, 1, 0.06, 0, 0, Math.PI / 2), 'shield');
}

function spear(s: Sculpture) {
  s.add('wood', at(new THREE.CylinderGeometry(0.0135, 0.0165, 1.9, 9, 6), 3, 1.06, 0), 'weapon');
  const blade = lathe([[0.0, 0.31], [0.012, 0.27], [0.034, 0.15], [0.036, 0.11], [0.016, 0.05], [0.0165, -0.08], [0.02, -0.085]], 12);
  const p = blade.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.03) p.setZ(i, p.getZ(i) * 0.28);
  blade.computeVertexNormals();
  s.add('iron', at(blade, 3, 2.04, 0), 'weapon');
  for (let i = 0; i < 3; i++) s.add('leather', at(new THREE.TorusGeometry(0.0155, 0.004, 5, 10), 3, 1.92 - i * 0.012, 0, Math.PI / 2), 'weapon');
  for (let i = 0; i < 9; i++) s.add('leather', at(new THREE.TorusGeometry(0.0155, 0.004, 5, 10), 3, 0.95 + i * 0.012, 0, Math.PI / 2 + 0.1), 'weapon');
}
