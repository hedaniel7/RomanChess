// Legionär als Marmorstatue: vergoldeter Schienenpanzer, Helm mit Busch, Scutum, Pilum.

import * as THREE from 'three';
import { Sculpture, TAU, at, body, detail, face, lathe, mix, shell, step, type Block, type V3 } from './kit.ts';
import { skirt, sleeve } from './cloth.ts';

export function legionary(): Block[] {
  const s = new Sculpture();
  const clay = body();
  s.add('skin', clay.mesh([-0.38, -0.01, -0.22], [0.38, 1.6, 0.16], 0.0125), clay.weights);
  s.add('skin', face(false).mesh([-0.11, 1.52, -0.14], [0.11, 1.82, 0.13], 0.0052), 'head');
  s.add('cloth', skirt(1.0, 0.56, 0.05), skirt.weights);
  for (const side of [-1, 1] as const) s.add('cloth', sleeve(side, 0, 0.55, 0.088, 0.09, 0.008), sleeve.weights(side));

  // Halstuch
  s.add('red', shell((u, v) => {
    const a = u * TAU, r = 0.075 + 0.028 * Math.sin(v * Math.PI) + 0.004 * Math.sin(a * 9 + v * 7);
    return [Math.sin(a) * r * 1.1, 1.545 - v * 0.075 - 0.03 * Math.max(0, -Math.cos(a)) * v * 0.5, -Math.cos(a) * -r * 1.0 + 0.008];
  }, 48, 8, 0.01, { closed: true }), 'chest');

  // Schienen um den Bauch, jede unten etwas weiter
  const torso = (y: number): [number, number] => { const t = step(1.0, 1.36, y); return [mix(0.168, 0.192, t), mix(0.128, 0.148, t)]; };
  const bend = (_: number, y: number): [string, number][] => { const t = step(1.0, 1.16, y); return [['chest', t + 0.02], ['pelvis', 1 - t]]; };
  for (let i = 0; i < 6; i++) {
    const y1 = 1.4 - i * 0.066;
    s.add('gold', shell((u, v) => {
      const a = mix(0.018, 0.982, u) * TAU, y = y1 - v * 0.078, [rx, rz] = torso(y), o = 0.012 + 0.008 * v + 0.006 * Math.sin(v * Math.PI);
      return [Math.sin(a) * (rx + o), y, -Math.cos(a) * (rz + o)];
    }, 56, 5, 0.006), (x, y) => bend(x, y));
    for (const q of [-1, 1]) {
      const y = y1 - 0.045, rz = torso(y)[1] + 0.022;
      s.add('red', at(new THREE.BoxGeometry(0.022, 0.014, 0.012), q * 0.03, y, -rz - 0.001), (x, yy) => bend(x, yy));
      s.add('steel', at(new THREE.SphereGeometry(0.0065, 8, 6), q * 0.052, y, -rz + 0.002), (x, yy) => bend(x, yy));
    }
  }
  // Brust- und Schulterkragen
  for (let i = 0; i < 2; i++) s.add('gold', shell((u, v) => {
    const a = mix(0.02, 0.98, u) * TAU, t = Math.min(1, v * 0.55 + i * 0.45), sag = Math.abs(Math.sin(a));
    return [Math.sin(a) * mix(0.1, 0.235, t), 1.492 - t * t * 0.075 - (1 - sag) * t * 0.03 + 0.005 * Math.sin(v * Math.PI) - i * 0.004, -Math.cos(a) * mix(0.092, 0.158, t)];
  }, 56, 6, 0.006, { mid: () => [0, 1.2, 0] }), 'chest');
  // Schulterschienen
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const w0 = 0.06 + i * 0.055;
    s.add('gold', shell((u, v) => {
      const a = mix(-1.9, 1.9, u), t = w0 + v * 0.068, r = 0.112 + 0.006 * v + 0.004 * Math.sin(v * Math.PI) - i * 0.002;
      const drop = t * 1.15, cx = 0.13 + Math.sin(Math.min(1.35, drop * 3.2)) * 0.125, cy = 1.4 - (1 - Math.cos(Math.min(1.35, drop * 3.2))) * 0.17;
      const tilt = Math.min(1.35, drop * 3.2);
      return [side * (cx + Math.cos(a) * r * Math.sin(tilt) * 0.62), cy + Math.cos(a) * r * Math.cos(tilt) * 0.95, Math.sin(a) * r];
    }, 26, 4, 0.006, { mid: (p) => [side * 0.16, 1.36, 0].map((q, k) => (k === 2 ? 0 : q)) as V3 }), () => [['chest', 1 - i * 0.2], ['arm' + (side < 0 ? 'L' : 'R'), 0.05 + i * 0.2]]);
  }

  // Gürtel mit Platten und Riemen
  s.add('red', shell((u, v) => { const a = u * TAU; return [Math.sin(a) * 0.19, 1.022 - v * 0.05, -Math.cos(a) * 0.15]; }, 48, 2, 0.01, { closed: true }), 'pelvis');
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    s.add('gold', at(new THREE.BoxGeometry(0.042, 0.044, 0.008), Math.sin(a) * 0.192, 0.997, -Math.cos(a) * 0.152, 0, Math.PI - a, 0), 'pelvis');
    s.add('steel', at(new THREE.SphereGeometry(0.007, 8, 6), Math.sin(a) * 0.198, 0.997, -Math.cos(a) * 0.158), 'pelvis');
  }
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.034, z = (t: number) => -0.158 - t * 0.075 + Math.abs(x) * 0.3;
    const wt = () => [['pelvis', 0.62], ['legL', 0.19], ['legR', 0.19]] as [string, number][];
    s.add('red', shell((u, v) => [x + (u - 0.5) * 0.026, 0.985 - v * 0.3, z(v)], 1, 8, 0.004, { mid: () => [0, 0.8, 0.5] }), wt);
    for (let k = 0; k < 6; k++) s.add('gold', at(new THREE.SphereGeometry(0.0085, 8, 6), x, 0.95 - k * 0.043, z((0.035 + k * 0.043) / 0.3) - 0.001), wt);
    s.add('gold', at(new THREE.ConeGeometry(0.014, 0.035, 4), x, 0.672, z(1), Math.PI, 0, 0), wt);
  }

  helmet(s);
  sandals(s);
  scutum(s);
  pilum(s);
  // Gladius in der Scheide, rechte Hüfte
  s.add('red', at(new THREE.BoxGeometry(0.02, 0.4, 0.052), 0.225, 0.79, 0.045, 0.12, 0, 0.06), 'pelvis');
  for (const y of [0.6, 0.76, 0.93]) s.add('gold', at(new THREE.BoxGeometry(0.026, 0.022, 0.06), 0.225 - (y - 0.79) * 0.06, y, 0.045 + (y - 0.79) * 0.12, 0.12, 0, 0.06), 'pelvis');
  s.add('gold', at(lathe([[0, -0.012], [0.03, 0], [0.014, 0.02], [0.012, 0.075], [0.026, 0.095], [0.022, 0.12], [0, 0.128]], 12), 0.211, 0.995, 0.07, 0.12, 0, 0.06), 'pelvis');
  return s.build();
}

function helmet(s: Sculpture) {
  const c: V3 = [0, 1.7, 0.012];
  const rim = (a: number) => { const back = Math.max(0, -Math.cos(a)); return mix(1.714, 1.652, step(0.1, 0.9, back)); };
  s.add('gold', shell((u, v) => { // Glocke; a = 0 ist vorne
    const a = u * TAU, y0 = rim(a), top = Math.asin(Math.min(1, (y0 - c[1]) / 0.112)), e = mix(top, Math.PI / 2, v), r = Math.cos(e);
    const ridge = 1 + 0.018 * Math.exp(-(((v - 0.16) / 0.035) ** 2));
    return [Math.sin(a) * r * 0.097 * ridge, c[1] + Math.sin(e) * 0.112, c[2] - Math.cos(a) * r * 0.115 * ridge];
  }, 56, 16, 0.005, { closed: true, mid: () => c }), 'head');
  s.add('gold', shell((u, v) => { // Nackenschirm
    const a = Math.PI + mix(-1.35, 1.35, u), w = Math.cos((u - 0.5) * 2.7), r = 1 + v * 0.75 * (0.35 + 0.65 * w);
    return [Math.sin(a) * 0.097 * r, 1.655 - v * 0.035 + 0.004 * Math.sin(v * 9), c[2] - Math.cos(a) * 0.115 * r];
  }, 28, 8, 0.005, { mid: () => [0, 1.2, 0.05] }), 'head');
  s.add('gold', shell((u, v) => { // Stirnbügel
    const a = mix(-1.35, 1.35, u), r = 1.02 + v * 0.17 * Math.cos(a * 0.9);
    return [Math.sin(a) * 0.097 * r, 1.727 - v * 0.012, c[2] - Math.cos(a) * 0.115 * r];
  }, 28, 3, 0.007, { mid: () => [0, 1.2, 0] }), 'head');
  for (const side of [-1, 1]) { // Wangenklappen
    s.add('gold', shell((u, v) => {
      const wide = mix(0.5, 0.30, step(0, 1, v)) + 0.1 * Math.sin(v * Math.PI * 2.2) * (1 - v), a = side * (1.02 - v * 0.22 + (u - 0.5) * wide * 1.9);
      const y = 1.71 - v * 0.135, r = 0.093 - 0.016 * v * v + 0.004 * Math.sin(u * Math.PI);
      return [Math.sin(a) * r * 1.0, y, -Math.cos(a) * r * 1.1 + 0.002];
    }, 12, 14, 0.004), 'head');
    s.add('red', at(new THREE.SphereGeometry(0.0095, 10, 8), side * 0.079, 1.665, -0.055), 'head');
    s.add('red', at(new THREE.SphereGeometry(0.0085, 10, 8), side * 0.068, 1.615, -0.058), 'head');
  }
  // Helmbusch: Halter und viele einzelne Haarbüschel
  const arc = (t: number): [number, number, number] => { const a = mix(-1.02, 1.75, t); return [1.7 + Math.cos(a) * 0.12, 0.012 + Math.sin(a) * 0.123, a]; };
  for (let i = 0; i < 26; i++) { const [y, z, a] = arc(i / 25); s.add('gold', at(new THREE.BoxGeometry(0.03, 0.026, 0.0185), 0, y + 0.006, z, a, 0, 0), 'head'); }
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = Math.round(150 * detail.q);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), [y, z, a] = arc(t), l = 0.105 * (0.86 + 0.22 * rnd()) * mix(0.8, 1.05, Math.sin(t * Math.PI));
    const blade = new THREE.ConeGeometry(0.0085 / Math.sqrt(detail.q), l, 4, detail.q < 1 ? 1 : 3, true).translate(0, l / 2, 0);
    const p = blade.attributes.position;
    for (let k = 0; k < p.count; k++) { const h = p.getY(k) / l; p.setZ(k, p.getZ(k) * (1 - 0.3 * h) + h * h * 0.022); p.setX(k, p.getX(k) * (h > 0.99 ? 0 : 1.1)); }
    blade.computeVertexNormals();
    s.add('red', at(blade, (rnd() - 0.5) * 0.024, y + 0.016 * Math.cos(a), z + 0.016 * Math.sin(a), a + (rnd() - 0.5) * 0.12, rnd(), (rnd() - 0.5) * 0.32), 'head');
  }
}

function sandals(s: Sculpture) {
  for (const [q, S] of [[-1, 'L'], [1, 'R']] as const) {
    const x = q * 0.118;
    const sole = new THREE.Shape();
    sole.moveTo(-0.03, 0.075); sole.quadraticCurveTo(0, 0.105, 0.03, 0.075); sole.quadraticCurveTo(0.035, 0, 0.05, -0.1); sole.quadraticCurveTo(0.045, -0.185, 0, -0.185); sole.quadraticCurveTo(-0.045, -0.18, -0.042, -0.1); sole.quadraticCurveTo(-0.03, 0, -0.03, 0.075);
    const g = new THREE.ExtrudeGeometry(sole, { depth: 0.012, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2);
    s.add('gold', at(g, x + q * 0.008, 0.013, 0), 'foot' + S);
    const strap = (y0: number, z0: number, rx: number, rz: number, tilt: number, bone: string) =>
      s.add('gold', at(new THREE.TorusGeometry(1, 0.13, 5, 20).applyMatrix4(new THREE.Matrix4().makeScale(rx, rz, 0.045)).rotateX(Math.PI / 2), x + q * 0.004, y0, z0, tilt, 0, 0), bone);
    for (let i = 0; i < 4; i++) strap(0.045 + i * 0.014, -0.115 + i * 0.035, 0.041 - i * 0.001, 0.04, -1.15 + i * 0.12, 'foot' + S);
    for (let i = 0; i < 4; i++) strap(0.1 + i * 0.042, 0.013 + i * 0.004, 0.039 + i * 0.004, 0.041 + i * 0.005, (i % 2 ? 0.18 : -0.18), 'shin' + S);
  }
}

// Gewölbtes Scutum. Heroisch breit, damit die Reihe als Schildmauer wirkt.
function scutum(s: Sculpture) {
  const R = 0.78, A = 0.86, H = 1.04, o: V3 = [-3, 1, 0], mid = (p: V3): V3 => [-3, p[1], R];
  const f = (u: number, v: number, out = 0): V3 => { const a = (u - 0.5) * 2 * A; return [o[0] + Math.sin(a) * (R + out), o[1] + (0.5 - v) * H, R - Math.cos(a) * (R + out)]; };
  s.add('face', shell((u, v) => f(1 - u, 1 - v), 40, 20, 0.004, { mid }), 'shield');
  s.add('wood', shell((u, v) => f(u, v, -0.005), 30, 4, 0.016, { mid }), 'shield');
  for (const v of [0, 1]) s.add('gold', shell((u, t) => { const b = t * TAU; return f(mix(-0.008, 1.008, u), v + Math.sin(b) * 0.011, -0.008 + Math.cos(b) * 0.019); }, 40, 8, 0.001, { mid: () => [-3, 1, 0] }), 'shield');
  for (const u of [0, 1]) s.add('gold', shell((t, w) => { const b = w * TAU; return f(u + Math.sin(b) * 0.009, mix(-0.008, 1.008, t), -0.008 + Math.cos(b) * 0.019); }, 20, 8, 0.001, { mid: () => [-3, 1, 0] }), 'shield');
  s.add('gold', at(lathe([[0, 0.115], [0.03, 0.112], [0.065, 0.092], [0.09, 0.055], [0.098, 0.02], [0.125, 0.014], [0.13, 0]], 32), -3, 1, 0.004, -Math.PI / 2), 'shield');
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; s.add('steel', at(new THREE.SphereGeometry(0.008, 8, 6), -3 + Math.cos(a) * 0.113, 1 + Math.sin(a) * 0.113, -0.013), 'shield'); }
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const [dx, dy] of [[0, 0.055], [0.055, 0]]) {
    const p = f(0.5 + x * 0.86, 0.5 + y * 0.88); // Eckwinkel
    s.add('gold', at(new THREE.BoxGeometry(dx ? 0.13 : 0.02, dy ? 0.13 : 0.02, 0.012), p[0] - Math.sign(x) * dx * 0.9, p[1] + Math.sign(y) * dy * 0.9, p[2] + 0.002, 0, Math.asin((p[0] + 3) / R) * -1, 0), 'shield');
  }
  s.add('wood', at(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 8), -3, 1, 0.06, 0, 0, Math.PI / 2), 'shield');
}

// Pilum; der Griff liegt im Ursprung des Waffenknochens, die Spitze zeigt nach oben.
function pilum(s: Sculpture) {
  s.add('wood', at(new THREE.CylinderGeometry(0.0145, 0.016, 1.42, 10), 3, 0.93, 0), 'weapon');
  s.add('gold', at(lathe([[0.017, -0.06], [0.03, -0.05], [0.036, 0], [0.03, 0.05], [0.014, 0.07]], 4), 3, 1.62, 0), 'weapon');
  s.add('steel', at(new THREE.CylinderGeometry(0.0062, 0.0085, 0.56, 8), 3, 1.94, 0), 'weapon');
  s.add('steel', at(new THREE.ConeGeometry(0.019, 0.1, 4), 3, 2.25, 0), 'weapon');
  s.add('steel', at(new THREE.ConeGeometry(0.019, 0.03, 4), 3, 2.186, 0, Math.PI), 'weapon');
  s.add('steel', at(new THREE.ConeGeometry(0.017, 0.12, 6), 3, 0.17, 0, Math.PI), 'weapon');
  for (const y of [0.85, 1.15]) s.add('red', at(new THREE.CylinderGeometry(0.019, 0.019, 0.05, 10), 3, y, 0), 'weapon');
}
