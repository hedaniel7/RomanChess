// Bildhauer-Werkzeug: formt Körper als Distanzfelder (weich verschmolzene Grundformen), Rüstung als dünne Schalen,
// hängt alles an Knochen und fasst es pro Material zu einem Netz zusammen. Maße in Metern, Figur schaut nach −z.

import * as THREE from 'three';

export type V3 = [number, number, number];
export type Weights = (x: number, y: number, z: number) => [string, number][];

// ---------- Distanzfeld ----------
interface Prim { d: (x: number, y: number, z: number) => number; bone: string; k: number; cut: boolean }

const len = Math.hypot;
// Feinheit: 1 für die beiden Kämpfer, weniger für die Reihe dahinter
export const detail = { q: 1 };
export class Clay {
  prims: Prim[] = [];
  ball(bone: string, c: V3, r: V3 | number, k = 0.03, cut = false) {
    const [a, b, e] = typeof r === 'number' ? [r, r, r] : r;
    this.prims.push({ bone, k, cut, d: (x, y, z) => {
      const px = (x - c[0]) / a, py = (y - c[1]) / b, pz = (z - c[2]) / e;
      const k0 = len(px, py, pz), k1 = len(px / a, py / b, pz / e);
      return k1 < 1e-9 ? -Math.min(a, b, e) : (k0 * (k0 - 1)) / k1;
    } });
    return this;
  }
  // Kegelstumpf mit runden Enden von a (Radius ra) nach b (Radius rb)
  limb(bone: string, a: V3, b: V3, ra: number, rb: number, k = 0.03, cut = false) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz;
    this.prims.push({ bone, k, cut, d: (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / l2));
      return len(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
    } });
    return this;
  }
  // Ring um die z-Achse durch c, für Finger
  ringZ(bone: string, c: V3, major: number, minor: number, k = 0.006) {
    this.prims.push({ bone, k, cut: false, d: (x, y, z) => len(len(x - c[0], y - c[1]) - major, z - c[2]) - minor });
    return this;
  }
  raw(bone: string, d: Prim['d'], k = 0.01, cut = false) { this.prims.push({ bone, d, k, cut }); return this; }
  dist(x: number, y: number, z: number): number {
    let d = 1e3;
    for (const p of this.prims) {
      const e = p.d(x, y, z);
      if (p.cut) {
        const h = Math.max(p.k - Math.abs(d + e), 0) / p.k;
        d = Math.max(d, -e) + (h * h * p.k) / 4;
      } else {
        const h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
        d = Math.min(d, e) - (h * h * p.k) / 4;
      }
    }
    return d;
  }
  // Knochengewichte: je näher eine Form, desto mehr zählt ihr Knochen. Ergibt weiche Gelenke.
  weights: Weights = (x, y, z) => {
    const w = new Map<string, number>();
    for (const p of this.prims) if (!p.cut) {
      const e = Math.exp(-p.d(x, y, z) * 55);
      if (e > (w.get(p.bone) ?? 0)) w.set(p.bone, e);
    }
    return [...w];
  };
  // Surface Nets: ein Punkt pro Zelle, durch die die Oberfläche läuft
  mesh(min: V3, max: V3, cell: number): THREE.BufferGeometry {
    cell /= detail.q;
    const nx = Math.ceil((max[0] - min[0]) / cell) + 1, ny = Math.ceil((max[1] - min[1]) / cell) + 1, nz = Math.ceil((max[2] - min[2]) / cell) + 1;
    const f = new Float32Array(nx * ny * nz);
    const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    const B = 4; // grobe Blöcke fern der Oberfläche überspringen
    for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
      const m = (B - 1) / 2;
      const c = this.dist(min[0] + (i0 + m) * cell, min[1] + (j0 + m) * cell, min[2] + (k0 + m) * cell);
      const far = Math.abs(c) > cell * B * 1.9;
      for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++)
        f[at(i, j, k)] = far ? c : this.dist(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
    }
    const id = new Int32Array(nx * ny * nz).fill(-1);
    const pos: number[] = [], idx: number[] = [];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let sx = 0, sy = 0, sz = 0, n = 0;
      const v = (a: number, b: number, c: number) => f[at(i + a, j + b, k + c)];
      const edge = (a: V3, b: V3) => {
        const va = v(...a), vb = v(...b);
        if (va < 0 === vb < 0) return;
        const t = va / (va - vb);
        sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t; n++;
      };
      for (const p of [0, 1]) for (const q of [0, 1]) {
        edge([0, p, q], [1, p, q]); edge([p, 0, q], [p, 1, q]); edge([p, q, 0], [p, q, 1]);
      }
      if (!n) continue;
      id[at(i, j, k)] = pos.length / 3;
      pos.push(min[0] + (i + sx / n) * cell, min[1] + (j + sy / n) * cell, min[2] + (k + sz / n) * cell);
    }
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = f[at(i, j, k)] < 0;
      if (s !== f[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j - 1, k)], id[at(i, j, k)], !s);
      if (s !== f[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], s);
      if (s !== f[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i - 1, j, k)], id[at(i, j, k)], !s);
    }
    const nor: number[] = [], e = cell * 0.4;
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
      const gx = this.dist(x + e, y, z) - this.dist(x - e, y, z), gy = this.dist(x, y + e, z) - this.dist(x, y - e, z), gz = this.dist(x, y, z + e) - this.dist(x, y, z - e);
      const l = len(gx, gy, gz) || 1;
      nor.push(gx / l, gy / l, gz / l);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  }
}

// ---------- Schalen ----------
// Blech oder Stoff mit Dicke. fn(u, v) beschreibt die Außenseite; `mid` ist der Punkt, von dem die Außenseite wegzeigt.
export function shell(
  fn: (u: number, v: number) => V3, nu: number, nv: number, thick: number,
  { closed = false, mid = (p: V3): V3 => [0, p[1], 0] }: { closed?: boolean; mid?: (p: V3) => V3 } = {},
): THREE.BufferGeometry {
  nu = Math.max(1, Math.round(nu * detail.q)); nv = Math.max(1, Math.round(nv * detail.q));
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const P: V3[][] = [], N: V3[][] = [];
  const e = 1e-3;
  let vote = 0;
  for (let j = 0; j <= nv; j++) {
    P.push([]); N.push([]);
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = fn(u, v);
      const u0 = closed ? u - e : Math.max(0, u - e), u1 = closed ? u + e : Math.min(1, u + e);
      const a = fn(u1, v), b = fn(u0, v), c = fn(u, Math.min(1, v + e)), d = fn(u, Math.max(0, v - e));
      const ax = a[0] - b[0], ay = a[1] - b[1], az = a[2] - b[2], bx = c[0] - d[0], by = c[1] - d[1], bz = c[2] - d[2];
      let n: V3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const l = len(...n) || 1;
      n = [n[0] / l, n[1] / l, n[2] / l];
      const m = mid(p);
      vote += Math.sign(n[0] * (p[0] - m[0]) + n[1] * (p[1] - m[1]) + n[2] * (p[2] - m[2]));
      P[j].push(p); N[j].push(n);
    }
  }
  const s = vote < 0 ? -1 : 1;
  const grid = (off: number, side: number) => {
    const start = pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = P[j][i], n = N[j][i];
      pos.push(p[0] + n[0] * s * off, p[1] + n[1] * s * off, p[2] + n[2] * s * off);
      nor.push(n[0] * s * side, n[1] * s * side, n[2] * s * side);
      uv.push(i / nu, j / nv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = start + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (s * side > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
    }
  };
  grid(0, 1);
  grid(-thick, -1);
  // Kanten schließen, damit das Blech Dicke zeigt
  const rim = (list: [number, number][], out: (j: number, i: number) => V3) => {
    for (let q = 0; q < list.length - 1; q++) {
      const start = pos.length / 3;
      for (const [j, i] of [list[q], list[q + 1]]) for (const off of [0, -thick]) {
        const p = P[j][i], n = N[j][i], o = out(j, i);
        pos.push(p[0] + n[0] * s * off, p[1] + n[1] * s * off, p[2] + n[2] * s * off);
        nor.push(...o); uv.push(i / nu, j / nv);
      }
      idx.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start, start + 2, start + 1, start + 1, start + 2, start + 3);
    }
  };
  const dir = (a: V3, b: V3): V3 => { const d: V3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l = len(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };
  const us = [...Array(nu + 1).keys()], vs = [...Array(nv + 1).keys()];
  rim(us.map((i) => [0, i]), (_, i) => dir(P[0][i], P[1][i]));
  rim(us.map((i) => [nv, i]), (_, i) => dir(P[nv][i], P[nv - 1][i]));
  if (!closed) {
    rim(vs.map((j) => [j, 0]), (j) => dir(P[j][0], P[j][1]));
    rim(vs.map((j) => [j, nu]), (j) => dir(P[j][nu], P[j][nu - 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Kleines Teil an eine Stelle setzen
export function at(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  return g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
}

// Drehkörper; Punkte von unten nach oben, sonst zeigt die Oberfläche nach innen
export const lathe = (points: [number, number][], seg = 24) =>
  new THREE.LatheGeometry((points[0][1] > points[points.length - 1][1] ? [...points].reverse() : points).map(([r, y]) => new THREE.Vector2(r, y)), Math.ceil(seg * detail.q));

export const TAU = Math.PI * 2;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- Knochen ----------
export const REST: Record<string, { parent: string | null; at: V3 }> = {
  pelvis: { parent: null, at: [0, 0.98, 0] },
  chest: { parent: 'pelvis', at: [0, 1.1, 0] },
  head: { parent: 'chest', at: [0, 1.53, 0.005] },
  armL: { parent: 'chest', at: [-0.2, 1.42, 0] }, foreL: { parent: 'armL', at: [-0.245, 1.14, 0.01] }, handL: { parent: 'foreL', at: [-0.262, 0.89, -0.01] },
  armR: { parent: 'chest', at: [0.2, 1.42, 0] }, foreR: { parent: 'armR', at: [0.245, 1.14, 0.01] }, handR: { parent: 'foreR', at: [0.262, 0.89, -0.01] },
  legL: { parent: 'pelvis', at: [-0.1, 0.94, 0] }, shinL: { parent: 'legL', at: [-0.112, 0.52, -0.012] }, footL: { parent: 'shinL', at: [-0.118, 0.09, 0.012] },
  legR: { parent: 'pelvis', at: [0.1, 0.94, 0] }, shinR: { parent: 'legR', at: [0.112, 0.52, -0.012] }, footR: { parent: 'shinR', at: [0.118, 0.09, 0.012] },
  shield: { parent: null, at: [-3, 1, 0] }, // Schild und Waffe liegen in Ruhe weit weg vom Körper, jede Pose setzt sie
  weapon: { parent: null, at: [3, 1, 0] },
};
export const BONES = Object.keys(REST);
export const GRIP: V3 = [0, -0.085, -0.004]; // Mitte der Faust, vom Handgelenk aus

export interface Block { mat: string; geo: THREE.BufferGeometry }

// Sammelt Teile einer Figur und verschmilzt sie je Material zu einem Netz mit Knochengewichten.
export class Sculpture {
  private parts: { mat: string; geo: THREE.BufferGeometry; w: Weights }[] = [];
  add(mat: string, geo: THREE.BufferGeometry, bone: string | Weights) {
    this.parts.push({ mat, geo, w: typeof bone === 'string' ? () => [[bone, 1]] : bone });
    return this;
  }
  build(): Block[] {
    const shade = this.occlusion();
    const mats = [...new Set(this.parts.map((p) => p.mat))];
    return mats.map((mat) => {
      const list = this.parts.filter((p) => p.mat === mat);
      const total = list.reduce((n, p) => n + p.geo.attributes.position.count, 0);
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), ao = new Float32Array(total);
      const si = new Uint8Array(total * 4), sw = new Float32Array(total * 4), idx: number[] = [];
      let o = 0;
      for (const { geo, w } of list) {
        const p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = o + i;
          pos.set([x, y, z], q * 3); nor.set([n.getX(i), n.getY(i), n.getZ(i)], q * 3);
          if (t) uv.set([t.getX(i), t.getY(i)], q * 2);
          ao[q] = shade(x + n.getX(i) * 0.035, y + n.getY(i) * 0.035, z + n.getZ(i) * 0.035);
          const best = w(x, y, z).sort((a, b) => b[1] - a[1]).slice(0, 4);
          const sum = best.reduce((s, b) => s + b[1], 0) || 1;
          best.forEach(([b, v], k) => { si[q * 4 + k] = BONES.indexOf(b); sw[q * 4 + k] = v / sum; });
        }
        const index = geo.index;
        if (index) for (let i = 0; i < index.count; i++) idx.push(o + index.getX(i));
        else for (let i = 0; i < p.count; i++) idx.push(o + i);
        o += p.count;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      g.setIndex(idx);
      return { mat, geo: g };
    });
  }
  // Schatten in Vertiefungen: Wo ringsum viel Fläche liegt, kommt wenig Licht hin.
  private occlusion(): (x: number, y: number, z: number) => number {
    const C = 0.022, lo: V3 = [-0.75, -0.1, -0.5], n: V3 = [70, 96, 48];
    let g = new Float32Array(n[0] * n[1] * n[2]);
    const cell = (x: number, y: number, z: number) => {
      const i = Math.floor((x - lo[0]) / C), j = Math.floor((y - lo[1]) / C), k = Math.floor((z - lo[2]) / C);
      return i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2] ? -1 : i + n[0] * (j + n[1] * k);
    };
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
    for (const { geo } of this.parts) {
      const p = geo.attributes.position, ix = geo.index, m = ix ? ix.count : p.count;
      for (let i = 0; i < m; i += 3) {
        const q = (d: number) => (ix ? ix.getX(i + d) : i + d);
        a.fromBufferAttribute(p, q(0)); b.fromBufferAttribute(p, q(1)); c.fromBufferAttribute(p, q(2));
        const area = ab.subVectors(b, a).cross(ac.subVectors(c, a)).length() / 2;
        const h = cell((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
        if (h >= 0) g[h] += area / (C * C * C);
      }
    }
    const strides = [1, n[0], n[0] * n[1]];
    for (let pass = 0; pass < 2; pass++) for (let ax = 0; ax < 3; ax++) {
      const out = new Float32Array(g.length), s = strides[ax];
      for (let i = 2 * s; i < g.length - 2 * s; i++) out[i] = (g[i - 2 * s] + g[i - s] + g[i] + g[i + s] + g[i + 2 * s]) / 5;
      g = out;
    }
    return (x, y, z) => { const h = cell(x, y, z); return h < 0 ? 1 : Math.exp(-Math.max(0, g[h] - 5) * 0.055); };
  }
}

// ---------- Körper ----------
// Unbekleideter Körper; was unter Rüstung liegt, bleibt grob. `foot` = false lässt Füße weg (Schuhe folgen getrennt).
export function body(): Clay {
  const c = new Clay();
  c.ball('pelvis', [0, 0.97, 0], [0.155, 0.12, 0.105]).limb('chest', [0, 1.08, 0], [0, 1.32, 0], 0.115, 0.125, 0.08);
  c.limb('chest', [-0.13, 1.39, 0.005], [0.13, 1.39, 0.005], 0.07, 0.07, 0.06).limb('head', [0, 1.42, 0.012], [0, 1.58, 0], 0.056, 0.053, 0.03);
  for (const [s, S] of [[-1, 'L'], [1, 'R']] as const) {
    const sh = REST['arm' + S].at, el = REST['fore' + S].at, wr = REST['hand' + S].at;
    c.limb('arm' + S, sh, el, 0.068, 0.042).ball('arm' + S, [s * 0.225, 1.28, -0.022], [0.04, 0.085, 0.04], 0.03).ball('arm' + S, [s * 0.228, 1.3, 0.028], [0.036, 0.09, 0.034], 0.03);
    c.limb('fore' + S, el, wr, 0.041, 0.027).ball('fore' + S, [s * 0.262, 1.075, 0], [0.038, 0.085, 0.04], 0.03);
    // Faust um einen Griff entlang z
    const g: V3 = [wr[0] + GRIP[0], wr[1] + GRIP[1], wr[2] + GRIP[2]];
    c.limb('hand' + S, wr, [wr[0], wr[1] - 0.04, wr[2]], 0.026, 0.032, 0.02).ball('hand' + S, [g[0] + s * 0.028, g[1] + 0.02, g[2]], [0.018, 0.045, 0.045], 0.02);
    for (let f = 0; f < 4; f++) c.ringZ('hand' + S, [g[0], g[1], g[2] - 0.034 + f * 0.0215], 0.03, 0.0112, 0.004);
    c.limb('hand' + S, [g[0] - s * 0.012, g[1] + 0.035, g[2] - 0.048], [g[0] - s * 0.038, g[1] + 0.004, g[2] - 0.034], 0.013, 0.011, 0.01);
    const hip = REST['leg' + S].at, kn = REST['shin' + S].at, an = REST['foot' + S].at;
    c.limb('leg' + S, hip, kn, 0.088, 0.052).ball('leg' + S, [s * 0.112, 0.75, -0.025], [0.07, 0.17, 0.068], 0.04);
    c.ball('shin' + S, [kn[0], kn[1] + 0.005, kn[2] - 0.03], [0.036, 0.042, 0.028], 0.03);
    c.limb('shin' + S, kn, an, 0.047, 0.033).ball('shin' + S, [s * 0.116, 0.385, 0.03], [0.049, 0.115, 0.046], 0.04);
    c.limb('foot' + S, [an[0], 0.055, 0.04], [an[0] + s * 0.012, 0.035, -0.12], 0.036, 0.03, 0.04);
    c.ball('foot' + S, [an[0] - s * 0.035, 0.085, 0.012], 0.012, 0.015).ball('foot' + S, [an[0] + s * 0.035, 0.08, 0.012], 0.012, 0.015);
    for (let t = 0; t < 5; t++) c.ball('foot' + S, [an[0] + s * (-0.022 + t * 0.018), 0.024, -0.155 + t * t * 0.0035], [0.0115 - t * 0.0008, 0.012, 0.02], 0.007);
  }
  return c;
}

// Muskeln für einen nackten Oberkörper
export function muscles(c: Clay): Clay {
  for (const [s, S] of [[-1, 'L'], [1, 'R']] as const) {
    c.ball('chest', [s * 0.082, 1.325, -0.092], [0.092, 0.066, 0.048], 0.022); // Brust
    c.ball('chest', [s * 0.125, 1.2, 0.02], [0.062, 0.15, 0.09], 0.05).ball('chest', [s * 0.09, 1.3, 0.075], [0.085, 0.12, 0.05], 0.04); // Rücken
    c.ball('arm' + S, [s * 0.218, 1.392, -0.004], [0.07, 0.078, 0.076], 0.025); // Schulter
    c.limb('chest', [s * 0.05, 1.5, 0.03], [s * 0.17, 1.43, 0.02], 0.045, 0.038, 0.04); // Nacken
    for (let i = 0; i < 3; i++) c.ball('chest', [s * 0.034, 1.225 - i * 0.062, -0.112 + i * 0.004], [0.031, 0.029, 0.021], 0.014); // Bauch
    for (let i = 0; i < 3; i++) c.ball('chest', [s * (0.128 - i * 0.004), 1.235 - i * 0.045, -0.062], [0.028, 0.017, 0.03], 0.02); // Rippen
    c.limb('chest', [s * 0.012, 1.425, -0.062], [s * 0.16, 1.44, -0.03], 0.013, 0.012, 0.02); // Schlüsselbein
    c.ball('fore' + S, [s * 0.25, 1.09, -0.02], [0.03, 0.075, 0.03], 0.02);
  }
  return c;
}

// Kopf mit Gesicht. `east` formt breitere Wangen, flachere Brauen, Schnurr- und Kinnbart.
export function face(east: boolean): Clay {
  const c = new Clay(), h = 'head';
  c.ball(h, [0, 1.7, 0.014], [0.077, 0.093, 0.096]).ball(h, [0, 1.637, -0.026], [east ? 0.063 : 0.058, 0.08, 0.064], 0.04);
  c.ball(h, [0, 1.572, -0.066], [0.022, 0.018, 0.018], 0.03).limb(h, [-0.05, 1.612, 0.0], [-0.012, 1.572, -0.06], 0.018, 0.014, 0.03).limb(h, [0.05, 1.612, 0.0], [0.012, 1.572, -0.06], 0.018, 0.014, 0.03);
  c.limb(h, [0, 1.55, 0.02], [0, 1.6, 0], 0.052, 0.05, 0.03);
  for (const s of [-1, 1]) {
    c.ball(h, [s * 0.044, 1.646, -0.058], [0.02, 0.014, 0.02], 0.022);
    c.limb(h, [s * 0.012, 1.69, -0.088], [s * 0.05, 1.692, -0.068], east ? 0.007 : 0.0095, 0.006, 0.014);
  }
  for (const s of [-1, 1]) c.ball(h, [s * 0.031, 1.671, -0.099], [0.019, 0.0125, 0.017], 0.014, true);
  for (const s of [-1, 1]) {
    c.ball(h, [s * 0.031, 1.671, -0.073], 0.0128, 0.002);
    c.limb(h, [s * 0.017, 1.6735, -0.084], [s * 0.031, 1.679, -0.087], 0.0024, 0.0028, 0.003).limb(h, [s * 0.031, 1.679, -0.087], [s * 0.046, 1.673, -0.077], 0.0028, 0.0022, 0.003); // Oberlid
    c.ball(h, [s * 0.079, 1.655, 0.012], [0.008, 0.03, 0.018], 0.008).ball(h, [s * 0.086, 1.655, 0.008], [0.006, 0.02, 0.009], 0.006, true);
  }
  c.limb(h, [0, 1.688, -0.088], [0, 1.643, -0.112], 0.0065, 0.011, 0.012);
  for (const s of [-1, 1]) c.ball(h, [s * 0.0115, 1.638, -0.099], 0.0078, 0.008);
  c.ball(h, [0, 1.6125, -0.089], [0.021, 0.0055, 0.009], 0.006).ball(h, [0, 1.601, -0.0875], [0.017, 0.0065, 0.009], 0.006).ball(h, [0, 1.6072, -0.098], [0.023, 0.0016, 0.01], 0.003, true);
  if (east) {
    for (const s of [-1, 1]) c.limb(h, [s * 0.004, 1.6205, -0.097], [s * 0.031, 1.609, -0.081], 0.0045, 0.0025, 0.004).limb(h, [s * 0.031, 1.609, -0.081], [s * 0.037, 1.588, -0.071], 0.0025, 0.0015, 0.004);
    c.limb(h, [0, 1.588, -0.084], [0, 1.548, -0.083], 0.0085, 0.003, 0.008);
  }
  return c;
}
