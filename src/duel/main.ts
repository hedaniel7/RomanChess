// Vorschau: ein Schlagabtausch in Echtzeit. Verbindet Bühne, Statuen, Kampf, Kamera, Ton und Nachbearbeitung.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { legionary } from './legionary.ts';
import { warrior } from './warrior.ts';
import { germanMaterials, romanMaterials } from './materials.ts';
import { Figure, type Pose } from './rig.ts';
import { LEAP, ROMAN, WALL, WILD, breathe, slow, slowLength, type Script } from './fight.ts';
import { Shatter, burst } from './shatter.ts';
import { height, makeWorld } from './scene.ts';
import { detail, step } from './kit.ts';
import { sound } from './sound.ts';

const stage = document.querySelector<HTMLElement>('#stage')!, veil = document.querySelector<HTMLElement>('#veil')!;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
stage.append(renderer.domElement);
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 90), controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false; controls.maxPolarAngle = 1.45; controls.target.set(0, 0.2, 0); controls.enableDamping = true;

const world = makeWorld(renderer), { scene } = world;
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.65, 1.05);
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, flash: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float flash; varying vec2 u; void main(){ vec2 d = u - .5; vec2 o = d * dot(d, d) * (.006 + .03 * flash); vec3 c = vec3(texture2D(tDiffuse, u + o).r, texture2D(tDiffuse, u).g, texture2D(tDiffuse, u - o).b); c = clamp(c, 0., 60.); float l = dot(c, vec3(.3,.59,.11)); c *= mix(vec3(.95,.985,1.05), vec3(1.03,1.,.95), smoothstep(.0, .5, l)); c *= 1. - .7 * smoothstep(.35, 1.05, length(d * vec2(.95, .8)) * 1.25); gl_FragColor = vec4(c + flash * .10 * vec3(1.,.8,.55), 1.); }' });
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(grade); composer.addPass(new OutputPass());

let romanParts: ReturnType<typeof legionary>, germanParts: ReturnType<typeof warrior>;
const RM = romanMaterials(), GM = germanMaterials();
const at = (file: number, rank: number) => new THREE.Vector3(file - 3.5, 0, 3.5 - rank);
interface Man { fig: Figure; pose: Pose; seed: number }
const men: Man[] = [];
let hero: { roman: Figure; german: Figure };
const E4 = at(4, 3), D5 = at(3, 4), dust = burst(height);
const lantern = new THREE.PointLight('#dfe6ff', 2.2, 9, 1.4); // schwaches Licht bei der Kamera, damit Gesichter lesbar bleiben
scene.add(dust.mesh, lantern);

function build() {
  detail.q = 0.4; const plain = [legionary(), warrior()];
  detail.q = 0.85; romanParts = legionary(); germanParts = warrior(); detail.q = 1;
  const put = (roman: boolean, p: THREE.Vector3, i: number) => {
    const fig = new Figure(i >= 20 ? (roman ? romanParts : germanParts) : plain[roman ? 0 : 1], roman ? RM : GM);
    fig.group.position.copy(p); fig.group.rotation.y = roman ? 0 : Math.PI + (((i * 7) % 5) - 2) * 0.12;
    scene.add(fig.group); men.push({ fig, pose: roman ? ROMAN : WILD[(i * 3 + 1) % 4], seed: i * 1.7 });
    fig.apply(men[men.length - 1].pose);
    return fig;
  };
  for (let f = 0; f < 8; f++) { if (f !== 4) put(true, at(f, 1), f); if (f !== 3) put(false, at(f, 6), f + 8); }
  hero = { roman: put(true, E4, 20), german: put(false, D5, 21) };
  men.splice(men.length - 2, 2);
}

// ---------- Kampf ----------
interface Fight { script: Script; roman: boolean; attacker: Figure; victim: Figure; from: THREE.Vector3; dir: THREE.Vector3; hit: THREE.Vector3; shatter: Shatter; start: number; heard: number }
let fight: Fight | null = null;
let broken: Shatter | null = null;
const yaw = (d: THREE.Vector3) => Math.atan2(-d.x, -d.z);

function startFight(roman: boolean, now: number): Fight {
  reset();
  const script = roman ? WALL : LEAP, attacker = roman ? hero.roman : hero.german, victim = roman ? hero.german : hero.roman;
  const from = roman ? E4 : D5, to = roman ? D5 : E4, dir = to.clone().sub(from).normalize();
  victim.group.position.copy(to); victim.group.rotation.y = yaw(dir) + Math.PI;
  victim.apply(script.victim(script.hit).pose);
  const side = new THREE.Vector3(-dir.z, 0, dir.x), [a, b, c] = script.hitAt, hit = to.clone().addScaledVector(side, a).addScaledVector(dir, -c).setY(b);
  const shatter = new Shatter(victim, roman ? GM.skin : RM.skin, hit, dir, 46, roman);
  shatter.group.visible = false; scene.add(shatter.group); broken = shatter;
  dust.u.hit.value.copy(hit); dust.u.dir.value.copy(dir); dust.u.tint.value.set(roman ? '#6b4e33' : '#b8ae9e');
  return { script, roman, attacker, victim, from: from.clone(), dir, hit, shatter, start: now, heard: 0 };
}
function reset() {
  if (broken) { scene.remove(broken.group); broken.dispose(); broken = null; }
  hero.roman.group.visible = hero.german.group.visible = true;
  hero.roman.group.position.copy(E4); hero.german.group.position.copy(D5); hero.roman.group.rotation.y = 0; hero.german.group.rotation.y = Math.PI;
  dust.u.t.value = -1; fight = null;
}
function pose(f: Fight, t: number) {
  const a = f.script.attacker(t), v = f.script.victim(t), k = step(0, 0.45, t);
  f.attacker.apply(a.pose); f.attacker.group.position.copy(f.from).addScaledVector(f.dir, a.s).setY(a.y);
  const home = f.roman ? 0 : Math.PI, face = yaw(f.dir), turn = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
  f.attacker.group.rotation.y = home + turn(face - home) * k * (1 - step(f.script.end - 0.6, f.script.end - 0.1, t));
  const vHome = Math.PI - home; f.victim.group.rotation.y = vHome + turn(face + Math.PI - vHome) * step(0.1, 0.7, t);
  const past = t - f.script.hit;
  f.victim.group.visible = past < 0; f.shatter.group.visible = past >= 0;
  if (past < 0) f.victim.apply(v.pose); else f.shatter.seek(past, step(f.script.end - 2.1, f.script.end - 0.7, t));
  dust.u.t.value = past;
  bloom.strength = 0.42 + 0.5 * Math.exp(-Math.max(0, past) * 9) * (past >= 0 ? 1 : 0);
  grade.uniforms.flash.value = past >= 0 ? Math.exp(-past * 14) : 0;
}

// ---------- Kamera ----------
const eye = new THREE.Vector3(), look = new THREE.Vector3(), homeEye = new THREE.Vector3(), homeLook = new THREE.Vector3();
function film(f: Fight, t: number, real: number, length: number) {
  const side = new THREE.Vector3(-f.dir.z, 0, f.dir.x), to = f.from.clone().addScaledVector(f.dir, Math.SQRT2), narrow = THREE.MathUtils.clamp(0.95 / camera.aspect, 1, 1.75), past = Math.max(0, t - f.script.hit);
  const orbit = 0.10 * (t - f.script.hit) + (real - f.script.hit) * 0.035;
  if (f.roman) { eye.copy(f.from).addScaledVector(f.dir, 0.4 - 1.55 * narrow).addScaledVector(side, (1.15 - orbit) * narrow).setY(0.86 + 0.1 * past); look.copy(to).addScaledVector(f.dir, -0.45).setY(0.52); }
  else { eye.copy(to).addScaledVector(f.dir, 1.5 * narrow - 0.1).addScaledVector(side, (0.95 + orbit) * narrow).setY(0.62 + 0.16 * past); look.copy(to).addScaledVector(f.dir, -0.42).setY(0.62); }
  const w = step(0, 0.75, real) * (1 - step(length - 1.5, length, real));
  eye.lerpVectors(homeEye, eye, w); look.lerpVectors(homeLook, look, w);
  if (t > f.script.hit) { const a = 0.035 * Math.exp(-past * 5) * (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1); eye.x += Math.sin(past * 190) * a; eye.y += Math.cos(past * 230) * a; }
  camera.position.copy(eye); camera.lookAt(look);
}
function frameBoard() {
  const h = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), fit = Math.max(4.35 / (h * camera.aspect), 4.4 / h);
  camera.position.setFromSphericalCoords(fit, 0.92, 0).add(controls.target); controls.minDistance = 1.6; controls.maxDistance = fit * 1.25; controls.update();
}

// ---------- Ablauf ----------
let ratio = Math.min(devicePixelRatio, 2);
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h); composer.setPixelRatio(ratio); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix(); height.value = (h * ratio) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
}
let drawn = { calls: 0, triangles: 0 };
renderer.info.autoReset = false;
function draw(t: number) {
  lantern.position.copy(camera.position); renderer.info.reset(); world.tick(t, camera.position.length()); world.board.reflect(renderer, scene, camera); composer.render();
  drawn = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}
function update(now: number) {
  men.forEach((m) => m.fig.apply(breathe(m.pose, now + m.seed)));
  if (!fight) { hero.roman.apply(breathe(ROMAN, now + 3)); hero.german.apply(breathe(WILD[0], now + 5)); return; }
  const real = now - fight.start, length = slowLength(fight.script), t = slow(real, fight.script.hit);
  if (real >= length) { const f = fight; reset(); f.attacker.group.position.copy(f.from); setBusy(false); controls.enabled = true; return; }
  pose(fight, t); film(fight, t, real, length); sound.follow(fight, t);
}
const buttons = [...document.querySelectorAll<HTMLButtonElement>('nav button')];
function setBusy(b: boolean) { document.body.classList.toggle('busy', b); }
function go(roman: boolean) {
  sound.wake(); if (!fight) { homeEye.copy(camera.position); homeLook.copy(controls.target); }
  controls.enabled = false; fight = startFight(roman, clock()); setBusy(true);
}
const clock = () => performance.now() / 1000;
buttons[0].addEventListener('click', () => go(false)); buttons[1].addEventListener('click', () => go(true));

let slowFrames = 0, last = 0;
function loop() {
  const now = clock(), dt = now - last; last = now;
  if (dt > 0.03 && dt < 0.2) slowFrames++; else slowFrames = Math.max(0, slowFrames - 0.5);
  if (slowFrames > 40 && ratio > 1) { ratio = Math.max(1, ratio - 0.25); slowFrames = 0; resize(); } // zu langsam: gröber zeichnen
  update(now); if (!fight) controls.update(); draw(now);
}
setTimeout(() => {
  build(); resize(); frameBoard(); new ResizeObserver(() => { const a = camera.aspect; resize(); if (!fight && Math.abs(a - camera.aspect) > 0.05) frameBoard(); }).observe(stage);
  veil.remove();
  const still = new URLSearchParams(location.search).has('still');
  if (!still) renderer.setAnimationLoop(loop);
  Object.assign(window, { ready: true, info: () => ({ drawn, romanTris: romanParts.reduce((n, p) => n + p.geo.index!.count / 3, 0), germanTris: germanParts.reduce((n, p) => n + p.geo.index!.count / 3, 0), parts: [romanParts, germanParts].map((x) => x.map((p) => [p.mat, p.geo.index!.count / 3])) }),
    shot(kind: string, real: number, cam?: number[]) { // für Prüfbilder
      if (kind === 'idle') { reset(); update(real); } else { homeEye.copy(camera.position); homeLook.copy(controls.target); fight = startFight(kind === 'rome', 0); update(real); }
      if (cam) { camera.position.set(cam[0], cam[1], cam[2]); camera.lookAt(cam[3], cam[4], cam[5]); }
      draw(real); if (kind !== 'idle' && !cam) { camera.position.copy(homeEye); }
    } });
}, 60);
