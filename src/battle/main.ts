// Probekampf: römischer Bauer gegen germanischen Bauern. Lädt alles, baut die Bühne, lässt Kämpfe laufen.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeStage, SQ } from './stage.ts';
import { Man, readClips } from './man.ts';
import { gearMaterials } from './gear.ts';
import { Fighter } from './fighter.ts';
import { Fight, stepProps, type Choice, type World } from './fight.ts';
import { Drops } from './blood.ts';
import { Chips } from './chips.ts';
import { makeRanks } from './ranks.ts';
import { sound } from './sound.ts';
import { asset } from './assets.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, still = location.search.includes('still');
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Bilder über <img> laden statt über fetch: läuft auch dort, wo die Seite nichts nachladen darf. */
const plainImages = (parser: { textureLoader: unknown; options: { manager?: THREE.LoadingManager } }) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'plain-images' }; };

async function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: still });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  $('view').appendChild(renderer.domElement);
  let part = 0; const bar = (n: number) => { part += n; $('bar').style.transform = `scaleX(${Math.min(1, part)})`; };
  const glb = async (n: string) => { const g = await new GLTFLoader().register(plainImages as never).parseAsync(await (await fetch(asset(n))).arrayBuffer(), ''); bar(0.2); return g; };
  const [gr, gg, fr, fg, head, bin, gearTex] = await Promise.all([glb('roman.glb'), glb('german.glb'), glb('roman_far.glb'), glb('german_far.glb'), fetch(asset('clips.json')).then((r) => r.json()), fetch(asset('clips.bin')).then((r) => r.arrayBuffer()), new THREE.TextureLoader().loadAsync(asset('gear.webp'))]); bar(0.2);

  const stage = makeStage(renderer), { scene } = stage, mats = gearMaterials(gearTex), clips = readClips(head, bin);
  const R = new Fighter(new Man(gr as unknown as { scene: THREE.Group }, 'roman'), mats, clips), G = new Fighter(new Man(gg as unknown as { scene: THREE.Group }, 'german'), mats, clips); scene.add(R.root, G.root);
  const drops = new Drops(stage.board.blood), chips = new Chips(); scene.add(drops.mesh, chips.wood, chips.spark);
  const ranks = makeRanks({ roman: fr.scene as unknown as THREE.Group, german: fg.scene as unknown as THREE.Group }, mats); scene.add(ranks.group);
  let shake = 0; const world: World = { blood: drops, props: [], scene, sound: (n, p) => sound.play(n, p), chips: (a, d, n, k) => chips.burst(a, d, n, k), shake: (k) => { shake = Math.min(1.4, shake + k); } };

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 260), controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.07; controls.minDistance = 2.2; controls.maxDistance = 22; controls.maxPolarAngle = 1.52; controls.minPolarAngle = 0.25; controls.enablePan = false;

  let fight!: Fight, t = 0, winner: 'roman' | 'german' | 'any' = 'any', count = 0, last = '';
  const center = V(), aim = V(0, 1.0, 0);
  const mid = () => R.pos.clone().add(G.pos).multiplyScalar(0.5).setY(0.98);
  function begin(c?: Partial<Choice> & { square?: [number, number] }) {
    for (const p of world.props) p.o.removeFromParent(); world.props.length = 0; R.reset(); G.reset(); drops.clear(); if (count) stage.board.blood.dry();
    // ein Schlagzug: von einem Feld schräg auf das nächste
    let sx = c?.square?.[0] ?? 1 + Math.floor(Math.random() * 5), sz = c?.square?.[1] ?? 3 + Math.floor(Math.random() * 1); if (`${sx},${sz}` === last) sx = (sx + 2) % 6; last = `${sx},${sz}`;
    const side = c?.seed !== undefined ? 1 : Math.random() < 0.5 ? 1 : -1; center.set((sx - 3) * SQ, 0, (sz - 3) * SQ); ranks.absent('roman', Math.max(0, Math.min(7, sx + (side > 0 ? 1 : 0)))); ranks.absent('german', Math.max(0, Math.min(7, sx + (side > 0 ? 0 : 1)))); const axis = Math.PI + (side * Math.PI) / 4; // Römer blicken nach −z
        fight = new Fight(R, G, world, center, axis, { winner: c?.winner ?? (winner === 'any' ? (Math.random() < 0.5 ? 'roman' : 'german') : winner), opening: c?.opening, length: c?.length, end: c?.end, script: c?.script, seed: c?.seed ?? Math.random() });
    t = 0; count++; fight.update(0, 0); fight.update(0, 0); aim.copy(mid());
  }
  function advance(dt: number) {
    const h = dt * fight.pace(t); t += h; fight.update(t, h); stepProps(world.props, h, (n, p) => sound.play(n, p)); drops.step(h); chips.step(h); shake *= Math.exp(-h * 9);
    // Körper verschwindet, das Blut bleibt
    const loser = fight.choice.winner === 'roman' ? G : R, gone = 1 - Math.min(1, Math.max(0, (t - fight.length - 3.2) / 1.6)); if (gone < 1) loser.fade(gone);
    stage.board.blood.flush();
  }
  function size() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 0.8 ? 46 : w / h < 1.2 ? 38 : 32; camera.updateProjectionMatrix(); }
  addEventListener('resize', size); size();
  const settle = () => { stage.focus(V(aim.x, 0, aim.z), 4.2); };

  if (still) {
    renderer.setPixelRatio(devicePixelRatio);
    Object.assign(window, {
      play(w: 'roman' | 'german', opt: Partial<Choice>, seed: number, to: number, keep = false) { if (!keep) stage.board.blood.wipe(); begin({ winner: w, ...opt, seed, square: [3, 3] }); const n = Math.round(to / (1 / 60)); let s = 0; while (t < to && s++ < n * 4) advance(1 / 60); return { t, length: fight.length, hit: fight.hit, story: fight.story.join(' ') }; },
      shot(_k: string, to: number, c: number[]) { let s = 0; while (t < to && s++ < 6000) advance(1 / 60); const m = mid(), a = fight.axis + c[0]; camera.fov = c[4] ?? 30; camera.updateProjectionMatrix(); camera.position.set(m.x + Math.cos(a) * c[1], c[2], m.z - Math.sin(a) * c[1]); camera.lookAt(m.x, c[3] ?? 0.95, m.z); aim.copy(m); settle(); stage.tick(t); ranks.tick(t, m, true); ranks.clear(camera.position, m); renderer.render(scene, camera); },
      errors() { const out: string[] = []; let was = [0, 0]; for (let s = 0; s < 2400 && t < fight.length; s++) { advance(1 / 60); [R, G].forEach((F, n) => { const l = F.tracks.get('lock', t); if (l > 0.97 && F.target && was[n] <= 0.97) out.push(`${n ? 'G' : 'R'} ${t.toFixed(2)} ${F.weapon} Fehler ${(F.contact().distanceTo(F.target(F.tracks.get('u', t), F.tracks.get('v', t), F.tracks.get('depth', t))) * 100).toFixed(1)}cm Abstand ${R.pos.distanceTo(G.pos).toFixed(2)}`); was[n] = l; }); } return out; },
      info: () => ({ ...renderer.info.render, ...renderer.info.memory, t, length: fight.length }), cost: () => { const a = performance.now(); let n = 0; while (n++ < 400) { advance(1 / 60); ranks.tick(t, aim); } return (performance.now() - a) / 400; }, dbg: () => ({ R, G, fight, scene, camera, renderer }), ready: true,
    });
    begin({ winner: 'roman', seed: 0.5, square: [3, 3] }); return;
  }

  // Kamera: quer von der Seite, hochkant schräg über die Schulter; der Abstand folgt den beiden, der eigene Zoom bleibt erhalten
  const slant = () => (camera.aspect < 0.8 ? 0.85 : 0.3), wide = () => Math.max(6.2, (R.pos.distanceTo(G.pos) * Math.cos(slant()) + 1.6) / 2 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
  begin(); let auto = wide(), zoom = 1; { const a = fight.axis + slant(); camera.position.set(aim.x + Math.cos(a) * auto, 1.2 + auto * 0.15, aim.z - Math.sin(a) * auto); }
  let touched = -9; controls.addEventListener('start', () => { touched = Infinity; }); controls.addEventListener('end', () => { touched = performance.now(); zoom = Math.min(1.8, Math.max(0.3, camera.position.distanceTo(aim) / auto)); }); controls.target.copy(aim);
  let ratio = Math.min(devicePixelRatio, 2), before = performance.now(), sum = 0, frames = 0, wait = 0; renderer.setPixelRatio(ratio); size();
  $('load').classList.add('away'); $('ui').hidden = false;
  const next = () => { sound.wake(); begin(); }; $('next').onclick = next;
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-win]')) b.onclick = () => { sound.wake(); winner = b.dataset.win as typeof winner; document.querySelectorAll('[data-win]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); begin(); };
  $('more').onclick = () => { const o = $('panel').hidden; $('panel').hidden = !o; $('more').setAttribute('aria-expanded', String(o)); };
  $('wipe').onclick = () => { stage.board.blood.wipe(); count = 0; };
  $('mute').onclick = () => { sound.wake(); sound.on = !sound.on; $('mute').textContent = sound.on ? 'Ton aus' : 'Ton an'; }; addEventListener('pointerdown', () => sound.wake(), { once: true });
  document.addEventListener('visibilitychange', () => { before = performance.now(); });
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - before) / 1000); before = now; if (document.hidden) return; advance(dt);
    // Kamera folgt der Mitte des Kampfes
    const m = mid(), k = 1 - Math.exp(-dt * 2.2), old = controls.target.clone(); aim.lerp(m, k); controls.target.copy(aim); camera.position.add(aim.clone().sub(old));
    // Kamera schwenkt von selbst auf die Seite des Kampfes, solange niemand sie führt
    auto += (wide() - auto) * (1 - Math.exp(-dt * 1.7));
    if (touched !== Infinity) { const o = camera.position.clone().sub(aim), len = o.length(); o.multiplyScalar(1 + ((auto * zoom) / len - 1) * (1 - Math.exp(-dt * 3)));
      if (now - touched > 7000 || touched < 0) { const az = Math.atan2(-o.z, o.x), a = fight.facing(t), wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x)), sides = [a + slant(), a - slant(), a + Math.PI - slant(), a + Math.PI + slant()].map((x) => wrap(x - az)), e = sides.reduce((m, x) => (Math.abs(x) < Math.abs(m) ? x : m)); o.applyAxisAngle(V(0, 1, 0), e * (1 - Math.exp(-dt * 0.9))); }
      camera.position.copy(aim).add(o); }
    controls.update(); if (camera.position.y < 0.35) camera.position.y = 0.35;
    const s = shake * 0.012; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s;
    settle(); stage.tick(now / 1000); ranks.tick(now / 1000, m); ranks.clear(camera.position, aim); renderer.render(scene, camera);
    if (t > fight.length + 5.2) begin();
    // Auflösung an das Gerät anpassen und Tempo anzeigen
    sum += dt; frames++; if (sum > 1) { const fps = frames / sum; sum = frames = 0; $('fps').textContent = `${Math.round(fps)} Bilder/s · Schärfe ${ratio.toFixed(1)}`; if (wait-- <= 0) { if (fps < 42 && ratio > 1) { ratio = Math.max(1, ratio - 0.25); wait = 2; } else if (fps > 57 && ratio < Math.min(devicePixelRatio, 2)) { ratio = Math.min(devicePixelRatio, 2, ratio + 0.25); wait = 6; } renderer.setPixelRatio(ratio); size(); } }
  });
}
start().catch((e) => { console.error(e); $('fail').textContent = 'Das hat nicht geladen: ' + (e?.message ?? e); });
