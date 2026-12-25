// Stein, Gold, Eiche, Eisen: Oberflächen, die im Shader aus 3D-Rauschen entstehen. Die Maserung läuft
// durch den ganzen Körper, darum stimmt sie auch auf Bruchflächen.

import * as THREE from 'three';

function noiseVolume(): THREE.Data3DTexture {
  const n = 48, d = new Uint8Array(n * n * n * 4);
  let s = 5;
  for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 255; }
  const t = new THREE.Data3DTexture(d, n, n, n);
  t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}
export const NOISE = noiseVolume();
export const GLSL_NOISE = /* glsl */ `
uniform highp sampler3D uNoise;
float ns(vec3 p){ return texture(uNoise, p / 48.).r; }
float fbm(vec3 p){ return ns(p) * .5 + ns(p * 2.03 + 7.) * .25 + ns(p * 4.1 + 3.) * .125 + ns(p * 8.3) * .0625 + .03; }`;

// Jeder Schnipsel darf c (Farbe), r (Rauheit), m (Metall), h (Höhe für feine Unebenheit) ändern. p = Punkt in Ruhelage, vAo = Vertiefung
const SURFACE: Record<string, string> = {
  marble: `
    vec3 w = p * 5. + 2.2 * vec3(fbm(p * 7.), fbm(p * 7. + 11.), fbm(p * 7. + 23.));
    float vein = pow(1. - abs(fbm(w * 1.4) * 2. - 1.), 14.) * smoothstep(.35, .7, fbm(p * 4. + 9.));
    c = mix(vec3(.80,.775,.73), vec3(.66,.63,.59), fbm(p * 14.) * .7);
    c = mix(c, vec3(.30,.29,.31), vein * .75);
    c = mix(c * vec3(.62,.50,.38), c, smoothstep(.15, .8, vAo));
    r = .34 + .22 * fbm(p * 40.); h = fbm(p * 60.) * .0012;`,
  gold: `
    float wear = fbm(p * 30.), sc = ns(p * vec3(260., 40., 260.));
    c = mix(vec3(1.,.70,.30), vec3(.93,.58,.22), wear);
    c = mix(vec3(.22,.12,.05), c, smoothstep(.1, .62, vAo + wear * .18));
    r = .2 + .22 * wear + .12 * sc; m = 1.; h = fbm(p * 42.) * .0016;`,
  steel: `
    float wear = fbm(p * 30.);
    c = mix(vec3(.72,.74,.77), vec3(.45,.46,.5), wear); r = .22 + .3 * wear; m = 1.; h = 0.;`,
  iron: `
    float rust = smoothstep(.42, .66, fbm(p * 22.) + (1. - vAo) * .25);
    c = mix(vec3(.36,.37,.40), vec3(.27,.12,.055), rust); m = mix(1., .25, rust); r = mix(.36, .85, rust); h = fbm(p * 70.) * .003;`,
  red: `
    float worn = fbm(p * 26.);
    c = mix(vec3(.52,.026,.020), vec3(.34,.014,.014), worn) * mix(.45, 1., vAo); r = .46 + .25 * worn; h = fbm(p * 80.) * .001;`,
  oak: `
    vec3 q = p * vec3(1., .13, 1.) + .035 * vec3(fbm(p * 6.), 0., fbm(p * 6. + 5.));
    float ring = sin(length(q.xz + vec2(.31, .17)) * 520. + fbm(p * vec3(9., 2., 9.)) * 9.) * .5 + .5;
    float grain = fbm(q * vec3(230., 60., 230.));
    float crack = smoothstep(.70, .76, fbm(q * vec3(46., 30., 46.) + 4.));
    c = mix(uA, uB, ring * .45 + grain * .6);
    c = mix(c, uB * .18, crack);
    c *= mix(.32, 1., smoothstep(.05, .85, vAo));
    float moss = smoothstep(.56, .74, fbm(p * 11. + 3.) + (1. - vAo) * .22 + max(vUp, 0.) * .1) * uMoss;
    c = mix(c, mix(vec3(.060,.085,.018), vec3(.14,.17,.035), fbm(p * 90.)), moss * .85);
    r = mix(.62 + .2 * grain, .97, moss); h = grain * .0032 - crack * .008 + ring * .0008 + moss * fbm(p * 120.) * .006;`,
};

interface Options { surface: keyof typeof SURFACE | string; a?: string; b?: string; moss?: number }
export function carved({ surface, a = '#8a5a30', b = '#4a2c16', moss = 0 }: Options): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.5, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: { value: NOISE }, uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uMoss: { value: moss } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ao; varying vec3 vRest; varying float vAo; varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vAo = ao; vUp = normal.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; varying float vAo; varying float vUp; uniform vec3 uA; uniform vec3 uB; uniform float uMoss;${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 c = diffuseColor.rgb, p = vRest; float r = roughness, m = metalness, h = 0.;
        {${SURFACE[surface]}}
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = r;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = m;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          float hx = clamp(dFdx(h), -.002, .002) * .56, hy = clamp(dFdy(h), -.002, .002) * .56;
          vec3 bent = abs(det) * normal + sign(det) * (hx * r1 + hy * r2); if (dot(bent, bent) > 1e-20) normal = normalize(bent); }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= mix(.25, 1., vAo); reflectedLight.directDiffuse *= mix(.55, 1., vAo);`);
  };
  mat.customProgramCacheKey = () => 'carved-' + surface;
  return mat;
}

function canvas(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true;
  return t;
}
// Schildbild: gemalt wird zweimal, einmal in Farbe, einmal als Maske (hell = Gold, Relief und Glanz)
function painted(draw: (g: CanvasRenderingContext2D, s: number, gold: string, ground: string, dark: string) => void, metal: boolean, rough: number) {
  const map = canvas(1024, (g, s) => draw(g, s, '#f0b64c', '#8a0f0d', '#2a0505'));
  map.colorSpace = THREE.SRGBColorSpace;
  const mask = canvas(1024, (g, s) => { draw(g, s, '#fff', '#000', '#000'); });
  const mat = new THREE.MeshStandardMaterial({ map, roughness: rough, bumpMap: mask, bumpScale: metal ? 1.6 : 0.6 });
  if (metal) { mat.metalnessMap = mask; mat.metalness = 1; }
  return mat;
}
export const scutumFace = () => painted((g, s, gold, ground, dark) => {
  g.fillStyle = ground; g.fillRect(0, 0, s, s);
  const m = s / 2;
  g.strokeStyle = gold; g.lineWidth = s * 0.012; g.strokeRect(s * 0.045, s * 0.045, s * 0.91, s * 0.91);
  g.lineWidth = s * 0.004; g.strokeRect(s * 0.066, s * 0.066, s * 0.868, s * 0.868);
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    g.save(); g.translate(m, m); g.scale(x, y);
    // Flügel aus drei Lagen Federn
    for (let l = 0; l < 3; l++) for (let i = 0; i < 9 - l; i++) {
      const t = i / 8, a = 0.02 - t * 0.98, r0 = s * (0.135 + l * 0.02), L = s * (0.29 - l * 0.075) * (1 - 0.22 * t) * (1 + 0.12 * Math.sin(t * Math.PI));
      g.save(); g.rotate(a); g.translate(r0, 0); g.beginPath(); g.moveTo(0, -s * 0.012); g.quadraticCurveTo(L * 0.7, -s * 0.03, L, s * 0.004); g.quadraticCurveTo(L * 0.6, s * 0.022, 0, s * 0.012); g.closePath();
      g.fillStyle = gold; g.fill(); g.strokeStyle = dark; g.lineWidth = s * 0.0035; g.stroke();
      g.beginPath(); g.moveTo(L * 0.08, 0); g.lineTo(L * 0.85, 0); g.stroke(); g.restore();
    }
    g.restore();
  }
  for (const y of [-1, 1]) for (const x of [-0.055, 0, 0.055]) { // Blitze
    g.save(); g.translate(m + x * s, m); g.scale(1, y); g.rotate(-x * 2.4); g.beginPath();
    const q = [[0, .14], [.016, .14], [.007, .235], [.024, .235], [0, .40], [.004, .265], [-.013, .265]];
    q.forEach(([a, b], i) => (i ? g.lineTo(a * s, b * s) : g.moveTo(a * s, b * s))); g.closePath(); g.fillStyle = gold; g.fill(); g.restore();
  }
  g.strokeStyle = gold; g.lineWidth = s * 0.008; g.beginPath(); g.arc(m, m, s * 0.125, 0, 7); g.stroke();
}, true, 0.36);

export const roundFace = () => {
  const mat = painted((g, s, gold) => {
    const mask = gold === '#fff', m = s / 2;
    g.fillStyle = mask ? '#888' : '#96602a'; g.fillRect(0, 0, s, s);
    const col = (a: string) => (mask ? '#aaa' : a);
    for (let i = 0; i < 8; i++) { // geschwungene Strahlen
      g.save(); g.translate(m, m); g.rotate((i / 8) * Math.PI * 2); g.beginPath(); g.moveTo(s * 0.1, 0);
      g.bezierCurveTo(s * 0.2, -s * 0.14, s * 0.36, -s * 0.12, s * 0.5, s * 0.04); g.lineTo(s * 0.47, s * 0.17); g.bezierCurveTo(s * 0.35, -s * 0.0, s * 0.2, 0, s * 0.09, s * 0.05); g.closePath();
      g.fillStyle = col(i % 2 ? '#14100c' : '#c9b48a'); g.fill(); g.restore();
    }
    g.strokeStyle = col('#14100c'); g.lineWidth = s * 0.02; g.beginPath(); g.arc(m, m, s * 0.17, 0, 7); g.stroke();
    let q = 3; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) { // Maserung und Abrieb
      const x = rnd() * s, y = rnd() * s, l = 20 + rnd() * 120; g.strokeStyle = mask ? `rgba(0,0,0,${rnd() * 0.35})` : `rgba(${rnd() < 0.5 ? '40,22,8' : '150,105,60'},${rnd() * 0.3})`;
      g.lineWidth = 0.6 + rnd() * 1.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y + l); g.stroke();
    }
    for (let i = 0; i < 46; i++) { const x = rnd() * s, y = rnd() * s, a = rnd() * 3; g.strokeStyle = mask ? '#111' : 'rgba(35,18,8,.75)'; g.lineWidth = 1 + rnd() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 90 * rnd(), y + Math.sin(a) * 90 * rnd()); g.stroke(); }
    for (let i = 1; i < 7; i++) { g.fillStyle = mask ? '#000' : 'rgba(12,6,2,.9)'; g.fillRect((i / 7) * s - 2.5, 0, 5, s); }
  }, false, 0.78);
  return mat;
};

export const romanMaterials = (): Record<string, THREE.Material> => ({
  skin: carved({ surface: 'marble' }), cloth: carved({ surface: 'marble' }), gold: carved({ surface: 'gold' }), steel: carved({ surface: 'steel' }),
  red: carved({ surface: 'red' }), wood: carved({ surface: 'oak', a: '#7a4a26', b: '#3b2210' }), face: scutumFace(),
});
export const germanMaterials = (): Record<string, THREE.Material> => ({
  skin: carved({ surface: 'oak', a: '#c9935c', b: '#83552c', moss: 0.3 }), hair: carved({ surface: 'oak', a: '#c07a34', b: '#71400f', moss: 0 }),
  cloth: carved({ surface: 'oak', a: '#71764a', b: '#3f4326', moss: 0.45 }), fur: carved({ surface: 'oak', a: '#7a624a', b: '#3a2a1f', moss: 0.15 }),
  leather: carved({ surface: 'oak', a: '#5c361d', b: '#2c170b', moss: 0 }), iron: carved({ surface: 'iron' }), wood: carved({ surface: 'oak', a: '#6e4a2a', b: '#3a2412', moss: 0.4 }), face: roundFace(),
});
