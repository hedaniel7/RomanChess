// Alles, was Probeseite und Schachspiel gemeinsam brauchen: laden, Bühne, die beiden Kämpfer, Blut, Splitter, Kamera, Auflösung.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { asset } from './assets.ts';
import { Drops } from './blood.ts';
import { Chips } from './chips.ts';
import { stepProps, type Fight, type World } from './fight.ts';
import { FightCam } from './fightcam.ts';
import { Fighter } from './fighter.ts';
import { readGait } from './gait.ts';
import { gearMaterials } from './gear.ts';
import { Man, readClips } from './man.ts';
import { models, Soldier } from './soldier.ts';
import { sound } from './sound.ts';
import { makeStage } from './stage.ts';

/** Bilder über <img> laden statt über fetch: läuft auch dort, wo die Seite nichts nachladen darf. */
const plainImages = (parser: { textureLoader: unknown; options: { manager?: THREE.LoadingManager } }) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'plain-images' }; };
type Scene = { scene: THREE.Group };

export async function openTheater(view: HTMLElement, progress: (k: number) => void, still = false) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: still });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; view.appendChild(renderer.domElement);
  let part = 0; const glb = async (n: string) => { const g = await new GLTFLoader().register(plainImages as never).parseAsync(await (await fetch(asset(n))).arrayBuffer(), ''); progress((part += 0.2)); return g as unknown as Scene; };
  const [gr, gg, fr, fg, head, bin, gearTex] = await Promise.all([glb('roman.glb'), glb('german.glb'), glb('roman_far.glb'), glb('german_far.glb'), fetch(asset('clips.json')).then((r) => r.json()), fetch(asset('clips.bin')).then((r) => r.arrayBuffer()), new THREE.TextureLoader().loadAsync(asset('gear.webp'))]); progress((part += 0.2));
  const stage = makeStage(renderer), { scene } = stage, mats = gearMaterials(gearTex), clips = readClips(head, bin);
  const mr = new Man(gr, 'roman'), mg = new Man(gg, 'german'); Soldier.gait = { roman: readGait(mr, clips, 'walk', 0.9, 2.2), german: readGait(mg, clips, 'walk', 0.9, 2.2) };
  const R = new Fighter(mr, mats, clips), G = new Fighter(mg, mats, clips); scene.add(R.root, G.root);
  const drops = new Drops(stage.board.blood), chips = new Chips(); scene.add(drops.mesh, chips.wood, chips.spark);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 260), controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.07; controls.minDistance = 2.2; controls.maxDistance = 22; controls.maxPolarAngle = 1.52; controls.minPolarAngle = 0.25; controls.enablePan = false;
  const cam = new FightCam(camera, controls), world: World = { blood: drops, props: [], scene, sound: (n, p) => sound.play(n, p), chips: (a, d, n, k) => chips.burst(a, d, n, k), shake: (k) => { cam.shake = Math.min(1.4, cam.shake + k); } };
  let ratio = Math.min(devicePixelRatio, 2), sum = 0, frames = 0, wait = 0, rate = 0, limit = Infinity, rest = 0;
  return {
    renderer, stage, scene, R, G, drops, chips, camera, controls, cam, world, models: models({ roman: fr.scene, german: fg.scene }, mats, clips),
    /** Alles außer den Kämpfern: fallende Dinge, Blut, Splitter. */
    debris(h: number) { stepProps(world.props, h, (n, p) => sound.play(n, p)); drops.step(h); chips.step(h); stage.board.blood.flush(); },
    sweep() { for (const p of world.props) p.o.removeFromParent(); world.props.length = 0; drops.clear(); },
    step(fight: Fight, t: number, dt: number) { const h = dt * fight.pace(t); fight.update(t + h, h); this.debris(h); return t + h; },
    get ratio() { return ratio; }, get rate() { return rate; },
    /** Auflösung an das Gerät anpassen. `goal` = angestrebte Bilder pro Sekunde. Vor dem Zeichnen aufrufen: eine neue Größe leert das Bild, sonst blitzt der Hintergrund auf. */
    govern(dt: number, goal: number, resize: () => void) {
      sum += dt; frames++; if (sum < 1) return; rate = frames / sum; sum = frames = 0; if (rest > 0) rest--; else limit = Infinity; if (wait-- > 0) return; const top = Math.min(devicePixelRatio, 2, limit);
      if (rate < goal * 0.7 && ratio > 1) { ratio = Math.max(1, ratio - 0.25); limit = ratio; rest = 60; wait = 2; } else if (rate > goal * 0.94 && ratio < top) { ratio = Math.min(top, ratio + 0.25); wait = 6; } else return; // was gerade zu viel war, eine Minute lang nicht wieder versuchen
      renderer.setPixelRatio(ratio); resize();
    },
    setRatio(r: number) { ratio = r; renderer.setPixelRatio(r); },
  };
}
export type Theater = Awaited<ReturnType<typeof openTheater>>;
