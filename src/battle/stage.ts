// Schauplatz: Steinbrett auf einer Waldlichtung, heller bedeckter Morgen, Nebel zwischen den Fichten. Einheit: Meter.
import * as THREE from 'three';
import { bake, NOISE, pass } from './bake.ts';

export const SQ = 1.7; // Feldbreite
export const HALF = SQ * 4;
const FOG = new THREE.Color('#b9c3c6'), DARK = new THREE.Color('#2f3640'); let stormy = false;

const SKY = /* glsl */ `
vec3 sky(vec3 d){
  float h = max(d.y, 0.); vec3 low = vec3(.62,.68,.70), high = vec3(.40,.49,.58);
  vec3 c = mix(low, high, smoothstep(.0, .75, h));
  vec2 p = d.xz / (h + .22) * 1.1; float cl = fbm(p + 3.), c2 = fbm(p * 2.3 + cl * 1.5);
  c = mix(c, vec3(.86,.88,.88), smoothstep(.38, .72, cl * .65 + c2 * .35) * smoothstep(.02, .3, h) * .75);
  vec3 s = normalize(vec3(-.55, .62, .56)); float g = max(dot(d, s), 0.);
  c += vec3(1.,.93,.80) * (pow(g, 7.) * .32 + pow(g, 60.) * .55);
  return c;
}`;

export function makeStage(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG.getHex(), 0.03);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(140, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uStorm: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform float uStorm, uFlash; ${NOISE} ${SKY} void main(){ vec3 n = normalize(d); vec3 c = sky(n); c = mix(vec3(${FOG.r.toFixed(3)},${FOG.g.toFixed(3)},${FOG.b.toFixed(3)}), c, smoothstep(.02, .34, n.y)); c = mix(c, c * vec3(.20,.23,.30), uStorm) + vec3(.55,.62,.85) * uFlash; gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  dome.renderOrder = -10; scene.add(dome);

  // Umgebungslicht: derselbe Himmel, darunter dunkler Waldrand und Boden
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; ${NOISE} ${SKY} void main(){ vec3 n = normalize(d); vec3 c = sky(n) * 1.25;
      float a = atan(n.z, n.x), tree = .16 + .10 * vn(vec2(a * 9., 1.)) + .05 * vn(vec2(a * 31., 4.));
      c = mix(vec3(.10,.125,.10), c, smoothstep(tree - .03, tree + .05, n.y)); c = mix(vec3(.15,.145,.125), c, smoothstep(-.12, .03, n.y)); gl_FragColor = vec4(c, 1.); }` })));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(envScene, 0.015).texture; scene.environmentIntensity = 0.95; pm.dispose();

  const sun = new THREE.DirectionalLight('#fff0d8', 2.3); sun.position.set(-7, 9.5, 7.5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.018; sun.shadow.radius = 4;
  const sc = sun.shadow.camera; sc.near = 1; sc.far = 32; scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#bcd3ee', 0.8); rim.position.set(6, 6, -9); scene.add(rim);

  const board = makeBoard(renderer); scene.add(board.group);
  scene.add(makeGround(renderer));
  const forest = makeForest(), grass = makeGrass(); scene.add(forest, grass);
  const mist = makeMist(); scene.add(mist.group);
  return {
    scene, sun, board,
    /** Schatten nur dort scharf, wo gerade gekämpft wird. */
    focus(p: THREE.Vector3, r: number) { sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.updateProjectionMatrix(); sun.target.position.copy(p); sun.position.copy(p).add(new THREE.Vector3(-7, 9.5, 7.5)); },
    tick(t: number) { mist.tick(t); },
    /** Gewitter: k = 0 heller Morgen bis 1 schwarze Wolken, flash = Blitz. Nur Zahlen ändern sich, keine Materialien. */
    weather(k: number, flash: number) { if (k < 0.002 && flash < 0.002 && !stormy) return; stormy = k >= 0.002 || flash >= 0.002; sun.intensity = 2.3 * (1 - 0.80 * k); rim.intensity = 0.8 * (1 - 0.3 * k) + 9 * flash; scene.environmentIntensity = 0.95 * (1 - 0.62 * k) + 0.9 * flash; (scene.fog as THREE.FogExp2).color.copy(FOG).lerp(DARK, k * 0.85).addScalar(0.35 * flash); const u = (dome.material as THREE.ShaderMaterial).uniforms; u.uStorm.value = k; u.uFlash.value = flash; },
    /** Nebel, Bäume und Gras an den Blick anpassen. `from` = Abstand der Kamera, `steep` = 0 flach bis 1 senkrecht von oben. */
    seen(from: number, steep: number) {
      (scene.fog as THREE.FogExp2).density = 0.03 * Math.min(1, 13 / from); near.value = Math.max(0, from - 13);
      const k = Math.max(0, Math.min(1, (steep - 0.5) / 0.22)); grass.visible = forest.visible = k < 1; (grass.material as THREE.Material).alphaTest = 0.4 + 0.65 * k; forest.userData.mat.alphaTest = 0.38 + 0.65 * k; // flache Bildtafeln verraten sich von oben
    },
  };
}

// ---------- Brett ----------
function makeBoard(renderer: THREE.WebGLRenderer) {
  const slab = /* glsl */ `
    vec2 P = uv * 8.; vec2 id = floor(P), f = fract(P); float light = mod(id.x + id.y, 2.); /* a1 dunkel */
    vec2 wob = vec2(fbm(P * 3.) - .5, fbm(P * 3. + 9.) - .5) * .012; vec2 e = min(f, 1. - f) + wob; float edge = min(e.x, e.y);
    float chip = fbm(P * 5. + 31.); edge -= smoothstep(.62, .8, chip) * .02;
    float joint = 1. - smoothstep(.010, .026, edge);
    vec2 q = P * 1.7 + h2(id) * 37.; float big = fbm(q * 1.2), mid = fbm(q * 4.), fine = fbm(q * 17.);
    float crack = 0.; { vec2 w = q * .9 + 1.1 * vec2(fbm(q * 1.4), fbm(q * 1.4 + 7.)); float r = abs(fbm(w * 1.3) * 2. - 1.); crack = (1. - smoothstep(.0, .013, r)) * step(.62, h1(id + 3.)); }
    float height = (.55 * big + .3 * mid + .15 * fine) - crack * .5 - smoothstep(.09, .0, edge) * .35 - joint * .9;`;
  const color = bake(renderer, 2048, `${slab}
    vec3 lime = mix(vec3(.50,.47,.41), vec3(.66,.63,.56), mid); lime = mix(lime, vec3(.42,.38,.31), smoothstep(.45,.75,big) * .55);
    vec3 slate = mix(vec3(.150,.165,.180), vec3(.235,.250,.265), mid); slate = mix(slate, vec3(.20,.185,.165), smoothstep(.45,.75,big) * .6);
    vec3 c = mix(slate, lime, light) * (.80 + .4 * fine) * (.9 + .2 * h1(id + 11.));
    c *= mix(1., .70, smoothstep(.10, .0, edge)); c = mix(c, c * .42, crack);
    float moss = smoothstep(.50, .72, fbm(P * 2.1 + 50.)) ; vec3 mossC = mix(vec3(.13,.16,.05), vec3(.25,.27,.10), fine);
    c = mix(c, mix(vec3(.11,.095,.07), mossC, moss), joint * .92); c = mix(c, mossC, moss * smoothstep(.13, .0, edge) * .55);
    o = vec4(c, 1.);`);
  const height = bake(renderer, 2048, `${slab} o = vec4(height * .5 + .5, mix(.93, .74, mid) - .1 * (1. - light), joint, 1.);`);
  const relief = (size: number, src: THREE.Texture, k: number, repeat = false) => bake(renderer, size, `float s = 1./${size.toFixed(1)}; float a = texture2D(t, uv - vec2(s,0.)).r, b = texture2D(t, uv + vec2(s,0.)).r, c = texture2D(t, uv - vec2(0.,s)).r, d = texture2D(t, uv + vec2(0.,s)).r; vec3 n = normalize(vec3((a-b)*${k.toFixed(1)}, (c-d)*${k.toFixed(1)}, 1.)); o = vec4(n*.5+.5, texture2D(t, uv).g);`, { uniforms: { t: { value: src } }, extra: 'uniform sampler2D t;', repeat });
  const normal = relief(2048, height.texture, 9);
  const grainH = bake(renderer, 512, 'float a = pfbm(uv * 8., 8.), b = pfbm(uv * 40. + 3., 40.); float pit = smoothstep(.62, .8, pvn(uv * 64., 64.)); o = vec4(.5 * a + .4 * b - pit * .25 + .1, b, 0., 1.);', { repeat: true });
  const grain = relief(512, grainH.texture, 3.2, true);
  height.dispose(); grainH.dispose();

  const blood = makeBloodLayer(renderer);
  const mat = new THREE.MeshStandardMaterial({ map: color.texture, normalMap: normal.texture, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 1 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = { value: grain.texture }; sh.uniforms.uBlood = { value: blood.texture };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain, uBlood; vec4 bl; vec4 gr;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        gr = texture2D(uGrain, vMapUv * 15.); diffuseColor.rgb *= .72 + .56 * gr.a;
        bl = texture2D(uBlood, vMapUv); float amount = smoothstep(.10, .62, bl.r + (gr.a - .5) * .35);
        vec3 red = mix(vec3(.20,.012,.008), vec3(.075,.004,.003), smoothstep(.35, 1., bl.r)); red = mix(red * .9 + vec3(.012,.004,.0), red, bl.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, red * (.75 + .5 * gr.a), amount * .96);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(texture2D(normalMap, vNormalMapUv).a * (.86 + .28 * gr.a), .42 + .45 * (1. - bl.g), smoothstep(.10, .62, bl.r) * .92);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float k = smoothstep(.10, .62, bl.r); reflectedLight.directSpecular *= 1. - .82 * k; reflectedLight.indirectSpecular *= 1. - .55 * k; }')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal + tbn * vec3((gr.xy * 2. - 1.) * .55, 0.), tbn[2], .82 * smoothstep(.25, .7, bl.r)));');
  };
  const group = new THREE.Group();
  const top = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), mat); top.receiveShadow = true; group.add(top);
  const rock = new THREE.MeshStandardMaterial({ color: '#6d685d', roughness: 0.95, normalMap: grain.texture });
  const step = (w: number, h: number, y: number) => { const g = new THREE.BoxGeometry(w, h, w, 1, 1, 1), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 0.7, uv.getY(i) * (Math.abs((g.attributes.normal as THREE.BufferAttribute).getY(i)) > 0.5 ? w : h) * 0.7); const m = new THREE.Mesh(g, rock); m.position.y = y - h / 2; m.receiveShadow = true; m.castShadow = false; group.add(m); };
  step(HALF * 2 + 0.02, 0.2, -0.004); step(HALF * 2 + 1.0, 0.24, -0.12); step(HALF * 2 + 2.0, 0.3, -0.3);
  return { group, blood };
}

/** Blut bleibt für immer: jeder Tropfen wird in eine Textur gemalt, die über dem ganzen Brett liegt. r = Menge, g = Frische. */
function makeBloodLayer(renderer: THREE.WebGLRenderer) {
  const S = 2048, target = new THREE.WebGLRenderTarget(S, S, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, anisotropy: 4 });
  const MAX = 160, geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); geo.setAttribute('a', a); geo.setAttribute('b', b);
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 a, b; varying vec2 p; varying vec4 k; void main(){ p = position.xy; k = b; float c = cos(b.x), s = sin(b.x); vec2 q = vec2(p.x * a.z, p.y * a.w); q = vec2(c*q.x - s*q.y, s*q.x + c*q.y); gl_Position = vec4(a.xy + q, 0., 1.); }',
    fragmentShader: `varying vec2 p; varying vec4 k; ${NOISE} void main(){ float an = atan(p.y, p.x), r = length(p);
      float lobe = .60 + .30 * vn(vec2(an * 2.2 + 20., k.y)) * (.5 + k.w) + .14 * vn(vec2(an * 7. + 50., k.y * 3.)) * k.w; float d = 1. - smoothstep(lobe - .10, lobe + .02, r);
      float sat = smoothstep(.70, .78, vn(p * 9. + k.y * 13.)) * smoothstep(1., .72, r) * k.w; d = max(d, sat); d *= .72 + .4 * fbm(p * 3. + k.y); d *= k.z; if (d < .01) discard; gl_FragColor = vec4(d, d, 0., d); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fade = new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthTest: false, depthWrite: false });
  let queue: number[][] = []; const nothing = new THREE.Scene();
  const wipe = () => { const c = new THREE.Color(), al = renderer.getClearAlpha(); renderer.getClearColor(c); queue = []; renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(nothing, cam); renderer.setRenderTarget(null); renderer.setClearColor(c, al); }; // das leere Bild zeichnen, damit auch die verkleinerten Fassungen der Textur neu entstehen: von weitem sieht man nur die
  wipe();
  return {
    texture: target.texture,
    /** x, z in Metern; Radius längs/quer; Winkel; Stärke 0..1; wild = zerklüfteter Rand mit Spritzern */
    splat(x: number, z: number, along: number, across: number, angle: number, strength: number, wild = 1) { if (Math.abs(x) < HALF && Math.abs(z) < HALF) queue.push([x / HALF, -z / HALF, along / HALF, across / HALF, -angle, Math.random() * 90, strength, wild]); },
    flush() {
      if (!queue.length) return;
      const n = Math.min(queue.length, MAX); for (let i = 0; i < n; i++) { const q = queue[i]; a.setXYZW(i, q[0], q[1], q[2], q[3]); b.setXYZW(i, q[4], q[5], q[6], q[7]); }
      queue = queue.slice(n); a.needsUpdate = b.needsUpdate = true; geo.instanceCount = n;
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(target); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.autoClear = auto;
    },
    /** Beim nächsten Zug wird altes Blut matter, verschwindet aber nicht. */
    dry() { fade.blending = THREE.CustomBlending; fade.blendEquation = THREE.AddEquation; fade.blendSrc = THREE.ZeroFactor; fade.blendDst = THREE.SrcColorFactor; fade.color.setRGB(1, 0.45, 1); pass(renderer, target, fade, false); },
    wipe,
  };
}

// ---------- Umland ----------
const rise = (x: number, z: number) => { const r = Math.hypot(x, z); return -0.6 + Math.max(0, r - 14) * 0.035 + (r > 9.5 ? 0.16 * Math.sin(x * 0.7 + 1) * Math.sin(z * 0.6) + 0.1 * Math.sin(x * 1.9) * Math.sin(z * 2.3 + 2) : 0); };
const CELL = 170 / 120;
/** Höhe der Wiese genau so, wie das grobe Netz sie zeichnet. */
function ground(x: number, z: number) { const i = Math.floor((x + 85) / CELL), j = Math.floor((z + 85) / CELL), u = (x + 85) / CELL - i, v = (z + 85) / CELL - j, h = (a: number, b: number) => rise(a * CELL - 85, b * CELL - 85); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }
function makeGround(renderer: THREE.WebGLRenderer) {
  const c = bake(renderer, 1024, `float a = pfbm(uv * 5., 5.), b = pfbm(uv * 36. + 5., 36.), d = pfbm(uv * 12. + 2., 12.);
    vec3 grass = mix(vec3(.13,.155,.055), vec3(.26,.27,.12), b), mud = mix(vec3(.13,.10,.07), vec3(.24,.19,.14), b); o = vec4(mix(mud, grass, smoothstep(.36, .56, a * .6 + d * .4)) * (.7 + .6 * d), 1.);`, { repeat: true });
  c.texture.repeat.set(18, 18);
  const g = new THREE.PlaneGeometry(170, 170, 120, 120).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, rise(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: c.texture, roughness: 1 });
  // dasselbe Bild dreimal in verschiedener Größe übereinander: von oben sieht man sonst Kacheln und Flecken
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec2 w3 = vMapUv; vec3 near3 = (texture2D(map, w3.yx * 3.1 + .37).rgb + texture2D(map, mat2(.8, -.6, .6, .8) * w3 * 4.3).rgb) * .5, mid3 = texture2D(map, mat2(.82, .57, -.57, .82) * w3 * .71).rgb, far3 = texture2D(map, mat2(.36, -.93, .93, .36) * w3 * .13 + .2).rgb;
    diffuseColor.rgb = mix(mid3, far3, .55) * (.25 + near3 * 4.6) * vec3(.60, .54, .50);`); };
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

/** Fichten: einmal auf eine Leinwand gemalt, dann als gekreuzte Tafeln verteilt. Der Nebel macht den Rest. */
const near = { value: 0 };
function makeForest() {
  const W = 512, H = 1024, cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H; const x = cv.getContext('2d')!; let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 2; k++) {
    const cx = W * k + W / 2; x.lineCap = 'round'; x.strokeStyle = '#3a332b'; x.lineWidth = 8; x.beginPath(); x.moveTo(cx, H); x.lineTo(cx, 60); x.stroke();
    // Äste in Lagen, von hinten (dunkel) nach vorn (heller), jeder Ast mit hängenden Zweigen
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 150; i++) {
      const t = (i + rnd()) / 150, y = 26 + t * H * 0.84, wide = (8 + t ** 0.92 * W * (k ? 0.36 : 0.43)) * (0.62 + rnd() * 0.42) * (1 - pass * 0.16), dir = rnd() < 0.5 ? -1 : 1, drop = wide * (0.20 + rnd() * 0.22);
      for (let q = 0; q < 15; q++) { const u = (q + rnd()) / 15, bx = cx + dir * wide * u, by = y + drop * u * u + rnd() * 3, l = 10 + pass * 5 + rnd() * 9 + (dir < 0 ? 3 : 0), len = (7 + 17 * (1 - u) + rnd() * 8) * (0.6 + t * 0.6); x.strokeStyle = `hsl(${88 + rnd() * 46} ${12 + rnd() * 13}% ${l}%)`; x.lineWidth = 1 + rnd() * 1.5; for (let z = 0; z < 3; z++) { x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + dir * (2 + rnd() * 9), by + len * (0.5 + rnd() * 0.6)); x.stroke(); } }
    }
    const mist = x.createLinearGradient(0, H * 0.35, 0, H); mist.addColorStop(0, 'rgba(176,188,190,0)'); mist.addColorStop(1, 'rgba(176,188,190,.62)'); x.globalCompositeOperation = 'source-atop'; x.fillStyle = mist; x.fillRect(W * k, 0, W, H); x.globalCompositeOperation = 'source-over';
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.38, side: THREE.DoubleSide, color: '#c6cec4' });
  // Bäume zwischen Kamera und Brett verschwinden, wenn man von weit weg schaut
  mat.onBeforeCompile = (s) => { s.uniforms.uNear = near; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNear;').replace('#include <map_fragment>', 'if (vFogDepth < uNear) discard;\n#include <map_fragment>'); };
  const group = new THREE.Group(); group.userData.mat = mat;
  for (let k = 0; k < 2; k++) {
    const q = new THREE.PlaneGeometry(1, 2).translate(0, 1, 0), uv = q.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) / 2 + k / 2);
    const n = q.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < 4; i++) n.setXYZ(i, 0, 1, 0);
    const pos: number[] = [], nor: number[] = [], uvs: number[] = [], idx: number[] = [];
    for (let j = 0; j < 3; j++) { const g = q.clone().rotateY((j * Math.PI) / 3), o = pos.length / 3; pos.push(...(g.attributes.position.array as Float32Array)); nor.push(...(q.attributes.normal.array as Float32Array)); uvs.push(...(uv.array as Float32Array)); idx.push(...[...(g.index!.array as Uint16Array)].map((v) => v + o)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
    const N = 190, im = new THREE.InstancedMesh(g, mat, N), m = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < N; i++) { const an = rnd() * Math.PI * 2, r = 21 + rnd() ** 0.9 * 44, h = 5.5 + rnd() * 6; q4.setFromAxisAngle(up, rnd() * 6); m.compose(new THREE.Vector3(Math.cos(an) * r, -0.8 + Math.max(0, r - 14) * 0.035, Math.sin(an) * r), q4, new THREE.Vector3(h * 0.86, h, h * 0.86)); im.setMatrixAt(i, m); im.setColorAt(i, new THREE.Color().setHSL(0.3, 0.05, 0.62 + rnd() * 0.3)); }
    group.add(im);
  }
  return group;
}

/** Grasbüschel rund um das Brett, damit der Rand nicht glatt aussieht. */
function makeGrass() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const x = cv.getContext('2d')!; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 64; i++) { const bx = 64 + (rnd() + rnd() - 1) * 46, h = 16 + rnd() ** 1.5 * 46, lean = (bx - 64) * 0.35 + (rnd() - 0.5) * 22; x.strokeStyle = `hsl(${56 + rnd() * 30} ${20 + rnd() * 16}% ${26 + rnd() * 24}%)`; x.lineWidth = 0.9 + rnd() * 1.4; x.beginPath(); x.moveTo(bx, 64); x.quadraticCurveTo(bx + lean * 0.2, 64 - h * 0.6, bx + lean, 64 - h); x.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const g = new THREE.PlaneGeometry(1, 0.5).translate(0, 0.25, 0), n = g.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < 4; i++) n.setXYZ(i, 0, 1, 0);
  const N = 1500, im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, color: '#c9cbb4' }), N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), edge = HALF + 1.05;
  for (let i = 0; i < N; i++) { const side = Math.floor(rnd() * 4), off = edge + rnd() ** 1.8 * 7, along = (rnd() * 2 - 1) * (off + 1), px = side < 2 ? along : side === 2 ? off : -off, pz = side < 2 ? (side ? off : -off) : along; q.setFromAxisAngle(up, rnd() * 3.14); const s = 0.35 + rnd() * 0.55; m.compose(new THREE.Vector3(px, ground(px, pz) - 0.05, pz), q, new THREE.Vector3(s, s * (0.6 + rnd() * 0.6), s)); im.setMatrixAt(i, m); im.setColorAt(i, new THREE.Color().setHSL(0.18 + rnd() * 0.06, 0.12, 0.42 + rnd() * 0.4)); }
  return im;
}

function makeMist() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d')!; const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv), group = new THREE.Group(), all: THREE.Sprite[] = [];
  for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#c9d2d4', opacity: 0.32, depthWrite: false, fog: false })), a = (i / 16) * Math.PI * 2, r = 13 + (i % 4) * 4; s.position.set(Math.cos(a) * r, 0.7 + (i % 3) * 0.5, Math.sin(a) * r); s.scale.set(17, 4.2, 1); s.userData.a = a; s.userData.r = r; group.add(s); all.push(s); }
  return { group, tick(t: number) { for (const s of all) { const a = s.userData.a + t * 0.008; s.position.x = Math.cos(a) * s.userData.r; s.position.z = Math.sin(a) * s.userData.r; } } };
}
