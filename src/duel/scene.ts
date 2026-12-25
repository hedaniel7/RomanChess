// Bühne: poliertes Brett mit Spiegelung, Lichtung im Wald, Mond, Fackeln, Nebel, Staub.

import * as THREE from 'three';
import { GLSL_NOISE, NOISE } from './materials.ts';
import { lathe } from './kit.ts';

export const time = { value: 0 };

export function makeWorld(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#141d2a', 0.052);
  scene.background = new THREE.Color('#0b1119');

  // Umgebungslicht aus einer kleinen Szene: kühler Himmel, warmes Feuer
  const env = new THREE.Scene();
  const panel = (c: string, k: number, w: number, h: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  env.background = new THREE.Color('#0c1118');
  panel('#8fb4ff', 5, 9, 5, 3, 7, -9); panel('#ff9a48', 9, 3.2, 4, -9, 2.5, 3); panel('#ff8436', 5, 2, 2.4, 9, 1.5, 5); panel('#5f7fae', 1.1, 16, 16, 0, 12, 0); panel('#ffd9a8', 1.6, 5, 1.2, 0, 3, 10);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(env, 0.03).texture;
  scene.environmentIntensity = 0.8;

  const key = new THREE.SpotLight('#ffc890', 430, 40, 0.55, 0.6, 1.9); // Feuer von links vorne, wirft die Schatten
  key.position.set(-7.5, 8.5, 6.5); key.target.position.set(0, 0, 0); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 4; key.shadow.camera.far = 22; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 5;
  const moon = new THREE.DirectionalLight('#8db4ff', 1.7); moon.position.set(4.5, 7, -10);
  const fill = new THREE.HemisphereLight('#6d86ad', '#3a2616', 0.9);
  scene.add(key, key.target, moon, fill);

  const board = makeBoard();
  scene.add(board.mesh, makeFrame(), makeGround());
  forest(scene);
  const sky = moonlight(); scene.add(sky);
  const fires: [number, number, number][] = [[-5.6, 0, 5.4], [5.6, 0, 5.4], [-5.6, 0, 0.6], [5.6, 0, 0.6]];
  for (const f of fires) scene.add(brazier(f));
  const flame = flames(fires); scene.add(flame);
  const warm = fires.map(([x, , z], i) => { const l = new THREE.PointLight('#ff8a3c', i < 2 ? 16 : 11, 9, 1.8); l.position.set(x, 1.75, z); scene.add(l); return l; });
  scene.add(motes());
  return {
    scene, board, key,
    tick(t: number, distance: number) {
      (scene.fog as THREE.FogExp2).density = Math.min(0.05, 0.36 / distance); // von weitem dünner, sonst versinkt das Brett
      time.value = t;
      warm.forEach((l, i) => { l.intensity = (i < 2 ? 16 : 11) * (0.86 + 0.14 * Math.sin(t * 9 + i * 2) * Math.sin(t * 13.7 + i)); });
      key.intensity = 430 * (0.96 + 0.04 * Math.sin(t * 7.3) * Math.sin(t * 11));
    },
  };
}

// ---------- Brett ----------
function makeBoard() {
  const target = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const matrix = { value: new THREE.Matrix4() };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: { value: NOISE }, uMirror: { value: target.texture }, uMat: matrix });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec4 vM; uniform mat4 uMat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vM = uMat * vec4(vW, 1.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec4 vM; uniform sampler2D uMirror; float gRough; float gGold;${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 g = vW.xz + 4.; vec2 id = floor(g), f = fract(g);
        float light = mod(id.x + id.y + 1., 2.); // a1 dunkel
        vec3 q = vec3(vW.x, id.x * 3.1 + id.y * 5.7, vW.z) + vec3(id.y * 1.7, 0., id.x * 2.3);
        vec3 w = q * 2.6 + 1.7 * vec3(fbm(q * 4.), fbm(q * 4. + 9.), fbm(q * 4. + 17.));
        float v = pow(1. - abs(fbm(w * 1.5) * 2. - 1.), 12.);
        vec3 white = mix(vec3(.60,.575,.49), vec3(.47,.445,.37), fbm(q * 9.)); white = mix(white, vec3(.26,.24,.25), v * .7);
        vec3 slate = mix(vec3(.040,.050,.062), vec3(.075,.088,.10), fbm(q * 7.)); slate = mix(slate, vec3(.30,.31,.32), pow(v, 1.6) * .55);
        vec2 e = min(f, 1. - f); float edge = min(e.x, e.y), aa = fwidth(edge) * 1.2;
        gGold = 1. - smoothstep(.012, .012 + aa, edge);
        diffuseColor.rgb = mix(mix(slate, white, light), vec3(.85,.55,.22), gGold);
        gRough = mix(.13 + .22 * fbm(q * 16.) + light * .05, .3, gGold);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gGold;')
      .replace('#include <opaque_fragment>', `
        { vec2 uv = vM.xy / vM.w; vec3 n = vec3(fbm(vW * 9.) - .5, fbm(vW * 9. + 5.) - .5, 0.);
          vec3 mir = texture2D(uMirror, uv + n.xy * .012, gRough * 5.).rgb * .6 + texture2D(uMirror, uv, 3.5).rgb * .4;
          float fr = .06 + .75 * pow(1. - saturate(dot(normalize(vViewPosition), normal)), 4.);
          outgoingLight = min(outgoingLight, vec3(5.)) + mir * fr * mix(vec3(1.), diffuseColor.rgb, gGold); }
        #include <opaque_fragment>`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), mat);
  mesh.receiveShadow = true;
  const cam = new THREE.PerspectiveCamera();
  return {
    mesh, target,
    // Szene von unten gespiegelt rendern; das Brett selbst ist dabei unsichtbar
    reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera) {
      eye.updateMatrixWorld();
      const e = eye.matrixWorld.elements;
      cam.position.set(e[12], -e[13], e[14]); cam.up.set(e[4], -e[5], e[6]);
      cam.lookAt(e[12] - e[8], -e[13] + e[9], e[14] - e[10]);
      cam.projectionMatrix.copy(eye.projectionMatrix); cam.projectionMatrixInverse.copy(eye.projectionMatrixInverse); cam.updateMatrixWorld();
      matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // Nahebene auf die Brettfläche kippen, damit nichts von unterhalb in die Spiegelung gerät
      const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(cam.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), m = cam.projectionMatrix.elements;
      const q = new THREE.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
      c.multiplyScalar(2 / c.dot(q)); m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w;
      mesh.visible = false; below.visible = false;
      renderer.shadowMap.autoUpdate = true; // dieser Durchgang läuft zuerst und rechnet die Schatten für beide
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = false; mesh.visible = true; below.visible = true;
    },
  };
}
const below = new THREE.Group(); // alles unter der Spielfläche, in der Spiegelung unsichtbar

function makeFrame() {
  const stone = new THREE.MeshStandardMaterial({ color: '#2b2722', roughness: 0.55 }), gold = new THREE.MeshStandardMaterial({ color: '#c98f3c', metalness: 1, roughness: 0.32 });
  const slab = (s: number, h: number, y: number, m: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), m); b.position.y = y; b.receiveShadow = true; below.add(b); };
  slab(8.9, 0.3, -0.155, stone); slab(8.08, 0.02, -0.011, gold); slab(8.94, 0.035, -0.2, gold); slab(9.5, 0.3, -0.42, stone); slab(10.4, 0.3, -0.7, stone);
  return below;
}
function makeGround() {
  const mat = new THREE.MeshStandardMaterial({ color: '#1c1a12', roughness: 1 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: NOISE };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat a = fbm(vW * 1.3), b = fbm(vW * 14.); diffuseColor.rgb = mix(vec3(.045,.032,.02), vec3(.045,.06,.018), smoothstep(.4,.6,a)) * (.4 + 1.2 * b);`);
  };
  const g = new THREE.PlaneGeometry(70, 70, 60, 60).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.max(0, Math.hypot(x, z) - 8); p.setY(i, Math.sin(x * 0.7) * Math.cos(z * 0.6) * 0.16 + d * d * 0.004); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.position.y = -0.9; m.receiveShadow = true;
  below.add(m); // liegt unter dem Brett, zählt darum nicht zur Spiegelung
  return new THREE.Group();
}

// ---------- Wald ----------
function forest(scene: THREE.Scene) {
  let q = 9; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
  const trunk = new THREE.CylinderGeometry(0.16, 0.42, 13, 9, 14, true).translate(0, 6, 0), p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), r = 1 + 0.16 * Math.sin(a * 4 + y) + (y < 0.6 ? 0.5 * (0.6 - y) * (1 + Math.sin(a * 5)) : 0); p.setX(i, p.getX(i) * r + 0.12 * Math.sin(y * 0.6)); p.setZ(i, p.getZ(i) * r); }
  trunk.computeVertexNormals();
  const N = 120, trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: '#19140f', roughness: 1 }), N);
  const bough = new THREE.ConeGeometry(1.7, 2.6, 9, 3, true), b = bough.attributes.position;
  for (let i = 0; i < b.count; i++) { const k = 0.75 + 0.5 * rnd(); b.setX(i, b.getX(i) * k); b.setZ(i, b.getZ(i) * k); b.setY(i, b.getY(i) - (k - 0.75) * 0.9); }
  bough.computeVertexNormals();
  const boughs = new THREE.InstancedMesh(bough, new THREE.MeshStandardMaterial({ color: '#0f1810', roughness: 1, side: THREE.DoubleSide }), N * 5);
  const m = new THREE.Matrix4(), o = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    const behind = i < 84, a = behind ? (rnd() - 0.5) * 2.5 - Math.PI / 2 : rnd() * Math.PI * 2, r = behind ? 8.8 + rnd() * 16 : 12 + rnd() * 14, s = Math.cos(a) * r > -13 && Math.cos(a) * r < 13 && Math.sin(a) * r > 0 ? 0 : 0.7 + rnd() * 0.7; // vorne frei für die Kamera
    o.position.set(Math.cos(a) * r, -1, Math.sin(a) * r); o.rotation.set((rnd() - 0.5) * 0.1, rnd() * 6, (rnd() - 0.5) * 0.1); o.scale.setScalar(s); o.updateMatrix(); trunks.setMatrixAt(i, o.matrix);
    for (let k = 0; k < 5; k++) { const y = 5.2 + k * 1.65; m.makeTranslation(0, y, 0).multiply(new THREE.Matrix4().makeScale(1.15 - k * 0.17, 1, 1.15 - k * 0.17)); boughs.setMatrixAt(i * 5 + k, o.matrix.clone().multiply(m)); }
  }
  scene.add(trunks, boughs);
}

// Mond mit Hof, Lichtschleier und Bodennebel
function moonlight(): THREE.Group {
  const g = new THREE.Group();
  const card = (w: number, h: number, frag: string, order = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uNoise: { value: NOISE }, t: time },
      vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; w = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w,1.); }',
      fragmentShader: `varying vec2 u; varying vec3 w; uniform float t;${GLSL_NOISE}\nvoid main(){ vec2 c = u * 2. - 1.; ${frag} }`,
    }));
    m.renderOrder = order; g.add(m); return m;
  };
  card(26, 26, 'float d = length(c); float disc = smoothstep(.105, .098, d); vec3 k = vec3(.55,.72,1.); gl_FragColor = vec4(k * (disc * 5. * (.75 + .5 * fbm(vec3(c * 30., 1.))) + .5 * exp(-d * 7.) + .16 * exp(-d * 2.4)) * smoothstep(1., .6, d), 1.);').position.set(3.2, 10.5, -27);
  for (let i = 0; i < 5; i++) { const s = card(3.4 + i * 0.5, 17, 'float a = smoothstep(1., .0, abs(c.x)) * smoothstep(1., -.2, c.y) * smoothstep(-1., -.5, c.y); gl_FragColor = vec4(vec3(.32,.46,.75) * a * a * .10 * (.4 + 1.2 * fbm(vec3(w.x * 2. + t * .15, w.y * .4, 3.))), 1.);'); s.position.set(-5 + i * 2.7, 4.5, -8.4 - (i % 2) * 1.6); s.rotation.z = -0.3; }
  for (let i = 0; i < 7; i++) { const s = card(34, 5, 'float n = fbm(vec3(w.x * .9 + t * .22, w.y * 1.6 - t * .05, w.z * 3.)); float a = smoothstep(1., .1, abs(c.x)) * smoothstep(1., -.6, c.y) * smoothstep(-1., -.4, c.y); gl_FragColor = vec4(vec3(.20,.28,.40) * a * smoothstep(.34, .72, n) * .55, 1.);'); s.position.set(0, 0.7, -5.6 - i * 2.2); }
  return g;
}

// ---------- Feuer ----------
function brazier([x, , z]: [number, number, number]): THREE.Group {
  const iron = new THREE.MeshStandardMaterial({ color: '#2a2522', metalness: 0.9, roughness: 0.5 }), coal = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a14').multiplyScalar(2.4) });
  const g = new THREE.Group(); g.position.set(x, -0.85, z);
  g.add(new THREE.Mesh(lathe([[0.42, 0], [0.4, 0.08], [0.09, 0.2], [0.06, 0.9], [0.11, 1.0], [0.06, 1.1], [0.07, 1.75], [0.16, 1.85], [0.5, 2.05], [0.58, 2.28], [0.54, 2.28], [0.44, 2.1], [0, 2.02]], 20), iron));
  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), coal); c.scale.y = 0.35; c.position.y = 2.16; g.add(c);
  return g;
}
const SPRITE = 'gl_PointSize = size * uH / -mv.z;';
function flames(at: [number, number, number][]): THREE.Points {
  const N = 90, n = at.length * N, pos = new Float32Array(n * 3), s = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const a = at[Math.floor(i / N)]; pos.set([a[0], 1.32, a[2]], i * 3); s.set([Math.random(), Math.random(), Math.random(), i % N < 66 ? 0 : 1], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: time, uH: height },
    vertexShader: `attribute vec4 s; uniform float t, uH; varying float k; varying float e; void main(){ e = s.w; float life = mix(.75, 3.2, e); k = fract(t / life * (.8 + .4 * s.x) + s.y); vec3 p = position;
      float a = s.z * 6.28; float r = .36 * sqrt(s.x) * (1. - k * .75); p += vec3(cos(a) * r, k * mix(.95 * (1. - r), 3.4, e), sin(a) * r); p.xz += e * k * vec2(sin(t * 2. + s.x * 20.), cos(t * 1.7 + s.y * 20.)) * .35;
      float size = mix(.42 * (1. - k) * (.6 + s.x * .5), .022, e); vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; ${SPRITE} }`,
    fragmentShader: 'varying float k; varying float e; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .0, d); vec3 c = mix(vec3(1.,.62,.2), vec3(.95,.16,.03), k); gl_FragColor = vec4(mix(c * a * a * .42 * (1. - k), vec3(3.,1.1,.3) * a * (1. - k), e), 1.); }',
  })); m.frustumCulled = false; return m;
}
export const height = { value: 800 };
function motes(): THREE.Points {
  const N = 260, pos = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) pos[i] = Math.random();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: time, uH: height },
    vertexShader: `uniform float t, uH; varying float a; void main(){ vec3 p = fract(position + vec3(t * .008, t * .005 * (position.x + .4), t * .006)) * vec3(11., 4., 11.) - vec3(5.5, 0., 5.5); p.x += sin(t * .5 + position.y * 40.) * .15; a = .5 + .5 * sin(t * 1.3 + position.z * 50.); vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float size = .018 + .014 * position.x; ${SPRITE} }`,
    fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.9,.62,.35) * smoothstep(1., 0., d) * a * .5, 1.); }' }));
  m.frustumCulled = false; return m;
}
