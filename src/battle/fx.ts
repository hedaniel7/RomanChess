// Feuer, Rauch, Blitz und Brandflecken. Ein einziger Zeichenaufruf für alle Teilchen; keine zusätzlichen Lampen, die Materialien neu übersetzen müssten.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), MAX = 260;
type Kind = 'fire' | 'smoke' | 'ember' | 'dust' | 'flash';
const LOOK: Record<Kind, { life: [number, number]; size: [number, number]; rise: number; drag: number; id: number }> = {
  fire: { life: [0.35, 0.8], size: [0.16, 0.42], rise: 2.4, drag: 1.6, id: 0 }, smoke: { life: [1.4, 3.0], size: [0.30, 0.65], rise: 1.1, drag: 0.8, id: 1 }, ember: { life: [0.6, 1.6], size: [0.012, 0.03], rise: 1.2, drag: 0.6, id: 2 }, dust: { life: [0.6, 1.3], size: [0.22, 0.5], rise: 0.25, drag: 2.6, id: 3 }, flash: { life: [0.10, 0.16], size: [1.6, 2.4], rise: 0, drag: 0, id: 4 } };
interface Bit { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; size: number; kind: Kind; seed: number }
export class Effects {
  readonly group = new THREE.Group(); private bits: Bit[] = []; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private geo: THREE.InstancedBufferGeometry; private mesh: THREE.Mesh; private fires: { at: () => THREE.Vector3; wide: number; left: number; rate: number; owed: number }[] = [];
  private bolts: { t: number; end: number; at: THREE.Vector3; next: number; core: THREE.Mesh }[] = []; private marks: THREE.Mesh[] = []; /** Gewitter: 0 = Tag, 1 = dunkel. */ storm = 0; gloom = 0; /** Augenblicklicher Lichtschlag. */ flash = 0;
  constructor() {
    const g = (this.geo = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); g.setAttribute('a', this.a); g.setAttribute('b', this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // vorab multipliziert: Feuer leuchtet, Rauch deckt
      vertexShader: 'attribute vec4 a; attribute vec3 b; varying vec2 p; varying vec3 k; void main(){ p = position.xy; k = b; float s = sin(b.z * 6.28 + b.y * 2.), c = cos(b.z * 6.28 + b.y * 2.); vec2 q = b.x < .5 ? p * vec2(.75, 1.25) : vec2(c * p.x - s * p.y, s * p.x + c * p.y); vec4 m = modelViewMatrix * vec4(a.xyz, 1.); m.xy += q * a.w; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 p; varying vec3 k; float h(vec2 v){ return fract(sin(dot(v, vec2(12.98,78.23))) * 43758.5); } float n(vec2 v){ vec2 i = floor(v), f = fract(v); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float r = length(p), u = k.y, e = n(p * 2.6 + k.z * 31. + vec2(0., -u * 3.)) * .6 + n(p * 5.7 + k.z * 17. - vec2(0., u * 5.)) * .4, f, cover; vec3 c;
          if (k.x < .5) { f = smoothstep(1., .15, r + (e - .5) * 1.1 + u * .45); c = mix(vec3(1.1,.11,.01), vec3(2.1,.92,.16), smoothstep(.25, .9, f * (1. - u * .7))); f *= smoothstep(0., .12, u) * (1. - smoothstep(.55, 1., u)); cover = .45; }
          else if (k.x < 1.5) { f = smoothstep(1., .2, r + (e - .5) * .9) * .42 * smoothstep(0., .15, u) * (1. - u); c = vec3(.055,.052,.050); cover = 1.; }
          else if (k.x < 2.5) { f = smoothstep(1., .2, r) * (1. - u); c = vec3(4.,1.5,.3); cover = 1.; }
          else if (k.x < 3.5) { f = smoothstep(1., .1, r + (e - .5) * .9) * .30 * (1. - u) * smoothstep(0., .1, u); c = vec3(.36,.33,.27); cover = 1.; }
          else { f = pow(max(0., 1. - r), 2.2) * (1. - u); c = vec3(1.6,1.9,3.); cover = 0.; }
          if (f < .004) discard; gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * f, f * cover); /* erst umrechnen, dann mit der Deckung malnehmen */
        }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.group.add(this.mesh);
  }
  puff(kind: Kind, at: THREE.Vector3, n: number, spread = 0.2, push = V(), big = 1) { const L = LOOK[kind], r = () => Math.random() - 0.5; for (let i = 0; i < n; i++) { if (this.bits.length >= MAX) this.bits.shift(); this.bits.push({ p: at.clone().add(V(r(), r() * 0.6, r()).multiplyScalar(spread * 2)), v: V(r() * spread * 3, L.rise * (0.5 + Math.random() * 0.8), r() * spread * 3).add(push), t: 0, life: L.life[0] + Math.random() * (L.life[1] - L.life[0]), size: (L.size[0] + Math.random() * (L.size[1] - L.size[0])) * big, kind, seed: Math.random() }); } }
  /** Brennt eine Weile an einem Ort, der sich bewegen darf. */
  fire(at: () => THREE.Vector3, wide: number, seconds: number, rate = 60) { const f = { at, wide, left: seconds, rate, owed: 0 }; this.fires.push(f); return () => { f.left = 0; }; }
  /** Ein Blitz aus dem Himmel. Flackert ein paarmal und hinterlässt einen Brandfleck. */
  bolt(at: THREE.Vector3, scorch = 0.9) { const core = new THREE.Mesh(new THREE.BufferGeometry(), boltMat); core.frustumCulled = false; core.renderOrder = 5; this.group.add(core); this.bolts.push({ t: 0, end: 0.42, at: at.clone(), next: 0, core }); this.flash = 1; this.puff('flash', at.clone().setY(0.5), 2, 0.05); this.puff('ember', at.clone().setY(0.2), 26, 0.12, V(0, 1.6, 0)); this.puff('smoke', at.clone().setY(0.2), 7, 0.22); if (scorch) this.scorch(at, scorch); }
  scorch(at: THREE.Vector3, r: number) { const m = new THREE.Mesh(scorchShape, scorchMat()); m.position.copy(at).setY(0.006 + this.marks.length * 0.0004); m.rotation.y = Math.random() * 6; m.scale.setScalar(r * (0.85 + Math.random() * 0.3)); m.renderOrder = 1; this.marks.push(m); this.group.add(m); if (this.marks.length > 10) this.marks.shift()!.removeFromParent(); }
  wipe() { for (const m of this.marks) m.removeFromParent(); this.marks.length = 0; this.fires.length = 0; this.bits.length = 0; this.storm = 0; }
  step(dt: number) {
    this.gloom += (this.storm - this.gloom) * (1 - Math.exp(-dt * 3.2)); this.flash *= Math.exp(-dt * 11);
    for (let i = this.fires.length - 1; i >= 0; i--) { const f = this.fires[i]; f.left -= dt; if (f.left <= 0) { this.fires.splice(i, 1); continue; } f.owed += dt * f.rate; const p = f.at(); while (f.owed > 1) { f.owed--; const q = p.clone().add(V((Math.random() - 0.5) * f.wide, (Math.random() - 0.3) * f.wide * 0.8, (Math.random() - 0.5) * f.wide)), x = Math.random(); this.puff(x < 0.72 ? 'fire' : x < 0.88 ? 'smoke' : 'ember', q, 1, 0.08 * Math.min(1, f.wide * 3), V(), Math.min(1, 0.38 + f.wide)); } }
    for (let i = this.bolts.length - 1; i >= 0; i--) { const b = this.bolts[i]; b.t += dt; b.next -= dt; if (b.t > b.end) { b.core.geometry.dispose(); b.core.removeFromParent(); this.bolts.splice(i, 1); continue; } if (b.next <= 0) { b.next = 0.05 + Math.random() * 0.05; b.core.geometry.dispose(); b.core.geometry = zigzag(b.at); if (b.t > 0.08 && Math.random() < 0.5) this.flash = Math.max(this.flash, 0.6); } b.core.visible = Math.random() < 0.85; b.core.scale.setScalar(1); }
    let n = 0; for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i], L = LOOK[b.kind]; b.t += dt; if (b.t >= b.life) { this.bits.splice(i, 1); continue; } b.v.multiplyScalar(Math.exp(-dt * L.drag)); if (b.kind === 'ember') b.v.y -= dt * 1.4; b.p.addScaledVector(b.v, dt); }
    for (const b of this.bits) { const u = b.t / b.life, grow = b.kind === 'smoke' || b.kind === 'dust' ? 0.6 + u * 1.7 : b.kind === 'fire' ? 1.1 - u * 0.5 : 1; this.a.setXYZW(n, b.p.x, b.p.y, b.p.z, b.size * grow); this.b.setXYZ(n, LOOK[b.kind].id, u, b.seed); n++; } this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) { this.a.needsUpdate = this.b.needsUpdate = true; }
  }
}
const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 6.5, 10), fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
/** Zackiger Ast vom Himmel zum Ziel, mit ein paar Nebenästen. */
function zigzag(at: THREE.Vector3): THREE.BufferGeometry {
  const pos: number[] = [], ix: number[] = [], limb = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, steps: number, wild: number, twigs: number) => { const pts = [a.clone()]; for (let k = 1; k < steps; k++) { const u = k / steps; pts.push(a.clone().lerp(b, u).add(V((Math.random() - 0.5) * wild, (Math.random() - 0.5) * wild * 0.4, (Math.random() - 0.5) * wild).multiplyScalar(Math.sin(Math.PI * u) * 0.8 + 0.3))); } pts.push(b.clone());
    pts.forEach((p, k) => { const r = r0 + (r1 - r0) * (k / steps), o = pos.length / 3; for (let s = 0; s < 3; s++) { const w = (s * Math.PI * 2) / 3; pos.push(p.x + Math.cos(w) * r, p.y, p.z + Math.sin(w) * r); } if (k) for (let s = 0; s < 3; s++) { const i = o - 3 + s, j = o - 3 + ((s + 1) % 3); ix.push(i, j, i + 3, j, j + 3, i + 3); } if (twigs && k > 1 && k < steps - 1 && Math.random() < 0.45) limb(p, p.clone().add(V((Math.random() - 0.5) * 3.4, -1.2 - Math.random() * 2.2, (Math.random() - 0.5) * 3.4)), r * 0.5, 0.004, 5, 0.5, 0); }); };
  limb(at.clone().add(V((Math.random() - 0.5) * 3, 15, (Math.random() - 0.5) * 3)), at.clone().setY(0.02), 0.075, 0.045, 15, 1.5, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return g;
}
const scorchShape = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); let scorchTex: THREE.CanvasTexture | null = null, burnt: THREE.MeshStandardMaterial | null = null;
function scorchMat() {
  if (burnt) return burnt; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; const base = g.createRadialGradient(128, 128, 8, 128, 128, 96); base.addColorStop(0, 'rgba(14,11,9,.92)'); base.addColorStop(0.45, 'rgba(18,14,11,.72)'); base.addColorStop(1, 'rgba(24,18,14,0)'); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 46; k++) { const a = Math.random() * 6.3, r0 = 20 + Math.random() * 30, r1 = 60 + Math.random() ** 2 * 66; g.strokeStyle = `rgba(14,11,9,${0.25 + Math.random() * 0.4})`; g.lineWidth = 1 + Math.random() * 6; g.beginPath(); g.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); g.quadraticCurveTo(128 + Math.cos(a + 0.12) * (r0 + r1) / 2, 128 + Math.sin(a + 0.12) * (r0 + r1) / 2, 128 + Math.cos(a - 0.05) * r1, 128 + Math.sin(a - 0.05) * r1); g.stroke(); }
  scorchTex = new THREE.CanvasTexture(c); scorchTex.colorSpace = THREE.SRGBColorSpace; return (burnt = new THREE.MeshStandardMaterial({ map: scorchTex, transparent: true, depthWrite: false, roughness: 0.95 }));
}
