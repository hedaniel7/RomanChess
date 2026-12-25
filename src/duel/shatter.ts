// Zerspringen: teilt eine Statue in ihrer aktuellen Pose in Brocken und rechnet deren Flug im Voraus.
// Jeder Brocken bekommt eigene Knochen, so bleiben Netze, Material und Maserung dieselben wie bei der Statue.

import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import type { Figure } from './rig.ts';
import { BONES } from './kit.ts';

const FPS = 60, LENGTH = 5, G = 5.5;

export class Shatter {
  group = new THREE.Group();
  private bones: { bone: THREE.Bone; frag: number; base: THREE.Matrix4 }[] = [];
  private paths: Float32Array[] = [];
  private centers: THREE.Vector3[] = [];

  constructor(figure: Figure, inside: THREE.Material, hit: THREE.Vector3, dir: THREE.Vector3, count = 46, splinter = false) {
    let q = 17; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    figure.group.updateMatrixWorld(true);
    const inv = figure.meshes[0].skeleton.boneInverses, world = figure.bones.map((b, i) => b.matrixWorld.clone().multiply(inv[i]));
    const p = new THREE.Vector3(), place = (g: THREE.BufferGeometry, i: number) => p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(world[g.attributes.skinIndex.getX(i)]);

    // Keime: zufällige Punkte der Oberfläche, am Treffer dichter. Körper, Schild und Waffe brechen getrennt.
    const SHIELD = BONES.indexOf('shield'), WEAPON = BONES.indexOf('weapon'), kind = (bone: number) => (bone === SHIELD ? 1 : bone === WEAPON ? 2 : 0);
    const seeds: THREE.Vector3[] = [], kinds: number[] = [], quota = [count, 9, 3], total = figure.meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
    for (let guard = 0; quota.some((n) => n > 0) && guard < 14000; guard++) {
      let i = Math.floor(rnd() * total), m = 0;
      while (i >= figure.meshes[m].geometry.attributes.position.count) i -= figure.meshes[m++].geometry.attributes.position.count;
      const g = figure.meshes[m].geometry, k = kind(g.attributes.skinIndex.getX(i)), s = place(g, i).clone(), near = s.distanceTo(hit);
      if (quota[k] > 0 && (k || rnd() < Math.exp(-near * 2.2) + 0.12) && seeds.every((o, j) => kinds[j] !== k || o.distanceTo(s) > (k ? 0.12 : 0.03 + near * 0.07))) { seeds.push(s); kinds.push(k); quota[k]--; }
    }
    const stretch = splinter ? 0.35 : 1; // Eiche reißt längs
    const nearest = (v: THREE.Vector3, k: number) => { let b = kinds.indexOf(k), d = 1e9; seeds.forEach((s, i) => { if (kinds[i] !== k) return; const e = (v.x - s.x) ** 2 + ((v.y - s.y) * stretch) ** 2 + (v.z - s.z) ** 2; if (e < d) { d = e; b = i; } }); return b; };

    const ids = new Map<string, number>();
    const boneFor = (frag: number, b: number) => {
      const key = frag + ':' + b; let id = ids.get(key);
      if (id === undefined) { const bone = new THREE.Bone(); bone.matrixWorldAutoUpdate = false; bone.matrixAutoUpdate = false; id = this.bones.length; this.bones.push({ bone, frag, base: b < 0 ? new THREE.Matrix4() : world[b] }); ids.set(key, id); }
      return id;
    };
    const cloud: THREE.Vector3[][] = seeds.map(() => []);
    const made: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
    for (const mesh of figure.meshes) {
      const g = mesh.geometry, ix = g.index!, map = new Map<number, number>(), from: number[] = [], frags: number[] = [], idx: number[] = [];
      const c = new THREE.Vector3();
      for (let i = 0; i < ix.count; i += 3) {
        const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
        c.set(0, 0, 0); for (const k of t) c.add(place(g, k)); c.divideScalar(3);
        const f = nearest(c, kind(g.attributes.skinIndex.getX(t[0])));
        if (i % 24 === 0 && cloud[f].length < 90) cloud[f].push(c.clone());
        for (const k of t) { const key = k * 128 + f; let n = map.get(key); if (n === undefined) { n = from.length; from.push(k); frags.push(f); map.set(key, n); } idx.push(n); }
      }
      const out = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'uv', 'ao']) {
        const a = g.attributes[name], arr = new Float32Array(from.length * a.itemSize);
        from.forEach((k, n) => { for (let j = 0; j < a.itemSize; j++) arr[n * a.itemSize + j] = a.array[k * a.itemSize + j]; });
        out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
      }
      const si = new Uint16Array(from.length * 4), sw = new Float32Array(from.length * 4), w = g.attributes.skinWeight, s = g.attributes.skinIndex;
      from.forEach((k, n) => { for (let j = 0; j < 4; j++) { const v = w.array[k * 4 + j]; sw[n * 4 + j] = v; si[n * 4 + j] = v > 0 ? boneFor(frags[n], s.array[k * 4 + j]) : 0; } });
      out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); out.setIndex(idx);
      made.push({ geo: out, mat: mesh.material as THREE.Material });
    }
    // Bruchflächen: grober Kern in jedem Brocken
    cloud.forEach((pts, f) => {
      const mid = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(Math.max(1, pts.length));
      this.centers.push(mid);
      if (pts.length < 12 || kinds[f]) return;
      const hull = new ConvexGeometry(pts.map((v) => v.clone().sub(mid).multiplyScalar(0.86 + rnd() * 0.1).add(mid))), n = hull.attributes.position.count;
      hull.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(n).fill(0.85), 1)); hull.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = boneFor(f, -1); sw[i * 4] = 1; }
      hull.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); hull.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      made.push({ geo: hull, mat: inside });
    });
    const skeleton = new THREE.Skeleton(this.bones.map((b) => b.bone), this.bones.map(() => new THREE.Matrix4()));
    for (const { geo, mat } of made) {
      const m = new THREE.SkinnedMesh(geo, mat); m.bindMode = THREE.DetachedBindMode; m.bind(skeleton, new THREE.Matrix4());
      m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m);
    }
    // Flugbahnen
    seeds.forEach((_, f) => {
      const c = this.centers[f], r = Math.max(0.025, ...cloud[f].map((v) => v.distanceTo(c))) * 0.55, near = Math.exp(-c.distanceTo(hit) * 2.6);
      const v = c.clone().sub(hit).normalize().multiplyScalar(0.5 + 2.4 * near).addScaledVector(dir, 0.35 + 2.7 * near * (0.6 + 0.8 * rnd())).add(new THREE.Vector3((rnd() - 0.5) * 0.9, (0.3 + rnd() * 1.5) * (0.3 + near), (rnd() - 0.5) * 0.9));
      const spin = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(4 + 17 * near), x = c.clone(), rot = new THREE.Quaternion(), d = new THREE.Quaternion();
      const path = new Float32Array(FPS * LENGTH * 7), dt = 1 / FPS;
      for (let i = 0; i < FPS * LENGTH; i++) {
        path.set([x.x, x.y, x.z, rot.x, rot.y, rot.z, rot.w], i * 7);
        v.y -= G * dt; x.addScaledVector(v, dt);
        const floor = Math.max(Math.abs(x.x), Math.abs(x.z)) < 4.45 ? r * 0.72 : r * 0.72 - 0.3;
        if (x.y < floor && v.y < 0) { x.y = floor; v.y *= v.y < -0.7 ? -0.28 : 0; const k = v.y > 0 ? 0.62 : 0.86; v.x *= k; v.z *= k; spin.multiplyScalar(v.y > 0 ? 0.6 : 0.8); }
        const a = spin.length() * dt; if (a > 1e-5) rot.premultiply(d.setFromAxisAngle(spin.clone().normalize(), a));
      }
      this.paths.push(path);
    });
    this.seek(0);
  }
  // t in Sekunden seit dem Treffer; sink 0..1 lässt den Schutt im Brett versinken
  seek(t: number, sink = 0) {
    const i = Math.min(FPS * LENGTH - 1, Math.max(0, t * FPS)), a = Math.floor(i), b = Math.min(FPS * LENGTH - 1, a + 1), k = i - a;
    const F = this.paths.map((p, f) => {
      const x = new THREE.Vector3(p[a * 7], p[a * 7 + 1], p[a * 7 + 2]).lerp(new THREE.Vector3(p[b * 7], p[b * 7 + 1], p[b * 7 + 2]), k);
      const q = new THREE.Quaternion(p[a * 7 + 3], p[a * 7 + 4], p[a * 7 + 5], p[a * 7 + 6]).slerp(new THREE.Quaternion(p[b * 7 + 3], p[b * 7 + 4], p[b * 7 + 5], p[b * 7 + 6]), k);
      x.y -= sink * 0.75;
      return new THREE.Matrix4().compose(x, q, new THREE.Vector3(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(this.centers[f].clone().negate()));
    });
    for (const { bone, frag, base } of this.bones) bone.matrixWorld.multiplyMatrices(F[frag], base);
  }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { o.geometry.dispose(); o.skeleton.dispose(); } }); }
}

// Staubwolke und Funken, allein aus der Zeit seit dem Treffer berechnet
export function burst(uH: { value: number }) {
  const N = 230, S = 150, seed = new Float32Array((N + S) * 4), dirs = new Float32Array((N + S) * 3);
  for (let i = 0; i < N + S; i++) { const a = Math.random() * 6.283, y = Math.random() * 2 - 1, r = Math.sqrt(1 - y * y); dirs.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3); seed.set([Math.random(), Math.random(), Math.random(), i < N ? 0 : 1], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dirs, 3)); g.setAttribute('s', new THREE.BufferAttribute(seed, 4));
  const u = { t: { value: -1 }, uH, hit: { value: new THREE.Vector3() }, dir: { value: new THREE.Vector3() }, tint: { value: new THREE.Color() } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
    vertexShader: `attribute vec4 s; uniform float t, uH; uniform vec3 hit, dir; varying float k, e, y; void main(){ e = s.w; float life = mix(1.3 + 2.4 * s.x, .35 + .9 * s.x, e); k = t / life; vec3 p = hit;
      float drag = (1. - exp(-t * mix(2.8, 1.6, e))) ; p += (position * mix(.30 + .5 * s.y, 1.5 * s.y + .2, e) + dir * mix(.55, 1.4, e) * s.z) * drag; p.y += mix(.12 * t, -.5 * 5.5 * t * t * .6 + 1.1 * s.y * t, e) - (1. - e) * .30 * s.z * drag; p.y = max(p.y, .02);
      y = p.y; float size = mix((.10 + .34 * s.y) * (.35 + 1.3 * drag), .006 + .009 * s.y, e); if (t < 0. || k > 1.) size = 0.; vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = size * uH / -mv.z; }`,
    fragmentShader: `uniform vec3 tint; varying float k, e, y; void main(){ if (k < 0. || k > 1.) discard; float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float a = pow(1. - d, 1.6) * (1. - k) * (1. - k) * .2; vec3 c = tint * mix(.55, 1.1, 1. - gl_PointCoord.y); gl_FragColor = e < .5 ? vec4(c * a, a) : vec4(vec3(4., 1.7, .5) * (1. - k) * smoothstep(1., .2, d), 0.); }` }));
  m.frustumCulled = false; m.renderOrder = 5;
  return { mesh: m, u };
}
