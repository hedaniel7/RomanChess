// Blut: Flecken auf Kleidung und Haut, fliegende Tropfen, bleibende Spuren auf dem Brett. Keine Nahaufnahmen von Wunden.
import * as THREE from 'three';

const MAXW = 6;
export interface BloodSkin { fade: { value: number }; /** Farbe der Tunika, nur für Krieger; (0,0,0) lässt sie, wie sie ist. */ readonly cloth: THREE.Vector3; readonly wounds: THREE.Vector4[]; /** Übernimmt die Flecken eines anderen, etwa der nahen Fassung desselben Mannes. */ take(from: BloodSkin): void; add(rest: THREE.Vector3, size: number, speed?: number): void; step(dt: number): void; reset(): void }
/** Färbt die Haut/Kleidung eines Mannes um seine Wunden herum; läuft langsam nach unten. */
export function bloodSkin(mat: THREE.MeshStandardMaterial): BloodSkin {
  const w = Array.from({ length: MAXW }, () => new THREE.Vector4(0, 0, 0, 0)), goal = new Array(MAXW).fill(0), rate = new Array(MAXW).fill(0), fade = { value: 1 }, cloth = new THREE.Vector3(); let n = 0;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uW: { value: w }, uFade: fade, uCloth: { value: cloth } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRest; uniform vec4 uW[${MAXW}]; uniform float uFade; uniform vec3 uCloth; float wet;
      float hb(vec3 p){ return fract(sin(dot(p, vec3(12.98,78.23,37.71))) * 43758.5); }
      float nb(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hb(i),hb(i+vec3(1,0,0)),f.x),mix(hb(i+vec3(0,1,0)),hb(i+vec3(1,1,0)),f.x),f.y),mix(mix(hb(i+vec3(0,0,1)),hb(i+vec3(1,0,1)),f.x),mix(hb(i+vec3(0,1,1)),hb(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (uFade < .999 && nb(gl_FragCoord.xyy * .6) * .98 + .01 > uFade) discard;
        { float dye = smoothstep(.004, .030, diffuseColor.b - diffuseColor.r) * step(.001, uCloth.x + uCloth.y), lum = dot(diffuseColor.rgb, vec3(.3,.5,.2)); diffuseColor.rgb = mix(diffuseColor.rgb, uCloth * lum * 4.6, dye); }
        wet = 0.; { float n1 = nb(vRest * 70.), n2 = nb(vRest * vec3(95., 12., 95.));
        for (int i = 0; i < ${MAXW}; i++) if (uW[i].w > .001) { vec3 d = vRest - uW[i].xyz; float down = step(d.y, 0.); d.y *= mix(1., mix(.62, .20, smoothstep(.45, .8, n2)), down); float r = length(d) / uW[i].w; wet = max(wet, 1. - smoothstep(.55, 1., r + (n1 - .5) * .5)); } }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16,.010,.008) * (.55 + .7 * diffuseColor.r), wet * .93);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - wet; roughnessFactor = mix(roughnessFactor, .30, wet * .85);');
  };
  mat.needsUpdate = true;
  return { fade, cloth, wounds: w, take(from) { cloth.copy(from.cloth); from.wounds.forEach((x, k) => { if (x.w > 0) { w[k].copy(x); goal[k] = Math.max(goal[k], x.w); } }); }, add(p, size, speed = 0.12) { const k = n++ % MAXW; w[k].set(p.x, p.y, p.z, size * 0.25); goal[k] = size; rate[k] = speed; }, step(dt) { for (let k = 0; k < MAXW; k++) if (w[k].w > 0 && w[k].w < goal[k]) w[k].w = Math.min(goal[k], w[k].w + rate[k] * dt * (0.25 + (goal[k] - w[k].w) / goal[k])); }, reset() { n = 0; for (const x of w) x.set(0, 0, 0, 0); } };
}

export interface Ground { splat(x: number, z: number, along: number, across: number, angle: number, strength: number, wild?: number): void }
export class Drops {
  private static N = 520; readonly mesh: THREE.InstancedMesh; private p: THREE.Vector3[] = []; private v: THREE.Vector3[] = []; private r = new Float32Array(Drops.N); private on = new Uint8Array(Drops.N); private next = 0; private pools: { x: number; z: number; r: number; max: number; t: number }[] = [];
  private ground: Ground;
  constructor(ground: Ground) {
    this.ground = ground;
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#4a0503', roughness: 0.18 }), Drops.N); this.mesh.frustumCulled = false; this.mesh.castShadow = false;
    const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < Drops.N; i++) { this.p.push(new THREE.Vector3()); this.v.push(new THREE.Vector3()); this.mesh.setMatrixAt(i, z); }
  }
  /** Spritzer: Ort, Richtung, Menge, Tempo, Streuung */
  spray(at: THREE.Vector3, dir: THREE.Vector3, count: number, speed: number, spread: number) {
    for (let k = 0; k < count; k++) { const i = this.next++ % Drops.N; this.on[i] = 1; this.p[i].copy(at).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.03)); const s = speed * (0.35 + Math.random() ** 1.6 * 0.9); this.v[i].copy(dir).multiplyScalar(s).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).multiplyScalar(spread * 2)); this.r[i] = 0.0022 + Math.random() ** 3 * 0.0085; }
  }
  pool(x: number, z: number, max: number) { this.pools.push({ x, z, r: 0.05, max, t: 0 }); }
  step(dt: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), d = new THREE.Vector3(); let any = false;
    for (let i = 0; i < Drops.N; i++) { if (!this.on[i]) continue; any = true; const p = this.p[i], v = this.v[i]; v.y -= 9.8 * dt; v.multiplyScalar(1 - 0.35 * dt); p.addScaledVector(v, dt); const sp = v.length();
      if (p.y < 0.004) { this.on[i] = 0; m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, m); const flat = Math.hypot(v.x, v.z), k = 1 + Math.min(3.2, flat * 0.55), r = this.r[i] * (4.5 + Math.random() * 6); this.ground.splat(p.x, p.z, r * k, r, Math.atan2(v.z, v.x), 0.75 + Math.random() * 0.25, 0.5 + Math.random() * 0.6); continue; }
      const st = 1 + Math.min(5, sp * 0.9); q.setFromUnitVectors(up, d.copy(v).divideScalar(sp || 1)); s.set(this.r[i] / Math.sqrt(st), this.r[i] * st, this.r[i] / Math.sqrt(st)); m.compose(p, q, s); this.mesh.setMatrixAt(i, m); }
    if (any) this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = any;
    for (const o of this.pools) { if (o.r >= o.max) continue; o.t += dt; if (o.t > 0.1) { o.t = 0; o.r += (o.max - o.r) * 0.09 + 0.003; const a = Math.random() * 6.3, e = o.r * 0.28; this.ground.splat(o.x + Math.cos(a) * e, o.z + Math.sin(a) * e, o.r * (0.8 + Math.random() * 0.4), o.r * (0.7 + Math.random() * 0.3), a, 0.30, 0.18); } }
  }
  clear() { this.pools = []; }
}
