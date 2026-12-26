// Alles, was Probeseite und Schachspiel gemeinsam brauchen: laden, Bühne, die beiden Kämpfer, Blut, Splitter, Kamera, Auflösung.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { asset } from './assets.ts';
import { Arrows } from './archer.ts';
import { makeCamp } from './camp.ts';
import { Ravens } from './ravens.ts';
import { Drops } from './blood.ts';
import { Chips } from './chips.ts';
import { Effects } from './fx.ts';
import { stepProps, type Fight, type World } from './fight.ts';
import { FightCam } from './fightcam.ts';
import { Fighter } from './fighter.ts';
import { readGait } from './gait.ts';
import { gearMaterials, oneMaterial } from './gear.ts';
import { Man, readClips } from './man.ts';
import { ROLE, type Side, type Who } from './cast.ts';
import type { Horse } from './mount.ts';
import { models, own } from './soldier.ts';
import { sound } from './sound.ts';
import { makeStage } from './stage.ts';

/** Bilder über <img> laden statt über fetch: läuft auch dort, wo die Seite nichts nachladen darf. */
const plainImages = (parser: { textureLoader: unknown; options: { manager?: THREE.LoadingManager } }) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'plain-images' }; };
const PAWNS: Who[] = ['legionary', 'warrior'], ALL = Object.keys(ROLE) as Who[];

export async function openTheater(view: HTMLElement, progress: (k: number) => void, still = false, chess = true) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: still });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; view.appendChild(renderer.domElement);
  const who = chess ? ALL : PAWNS, total = who.length + (chess ? 6 : 2) + 3; let part = 0; const step = <T>(p: Promise<T>) => p.then((x) => { progress(++part / total); return x; });
  const glb = (n: string) => step((async () => (await new GLTFLoader().register(plainImages as never).parseAsync(await (await fetch(asset(n + '.glb'))).arrayBuffer(), '')) as unknown as Horse)()), image = (n: string) => step(new THREE.TextureLoader().loadAsync(asset(n)));
  /** Die feinen Fassungen braucht nur, wer Kämpfe aus der Nähe sieht. */
  const heroes: Partial<Record<Who, THREE.Group>> = {}; let closer: Promise<void> | null = null; const fetchHeroes = () => (closer ??= Promise.all(PAWNS.map(async (w) => { heroes[w] = (await glb(w)).scene; })).then(() => {}));
  const [far, [head, bin, gearTex], extra] = await Promise.all([Promise.all(who.map(async (w) => [w, (await glb(w + '_far')).scene] as const)), Promise.all([step(fetch(asset('clips.json')).then((r) => r.json())), step(fetch(asset('clips.bin')).then((r) => r.arrayBuffer())), image('gear.webp')]), chess ? Promise.all([glb('horse_roman'), glb('horse_german'), glb('tower_roman'), glb('tower_german'), glb('eagle'), glb('staff'), image('oval.webp')]) : fetchHeroes().then(() => null)]);
  const files = Object.fromEntries(far) as Partial<Record<Who, THREE.Group>>, stage = makeStage(renderer), { scene } = stage, mats = gearMaterials(gearTex), clips = readClips(head, bin);
  // Kämpfer entstehen, wenn man sie braucht, und bleiben dann bereit
  const troupe = new Map<string, Fighter>(), fighter = (w: Who, near: boolean, n = 0) => { const src = near ? heroes[w] : undefined, key = w + (src ? '!' : '') + (n || ''); let f = troupe.get(key); if (!f) { f = new Fighter(new Man({ scene: own(src ?? files[w]!) }, ROLE[w].side), mats, clips, w); f.root.visible = false; scene.add(f.root); troupe.set(key, f); } return f; };
  let R = fighter('legionary', !chess), G = fighter('warrior', !chess);
  const drops = new Drops(stage.board.blood), chips = new Chips(); const fx = new Effects(); scene.add(drops.mesh, chips.wood, chips.spark, fx.group);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 260), controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.07; controls.minDistance = 2.2; controls.maxDistance = 22; controls.maxPolarAngle = 1.52; controls.minPolarAngle = 0.25; controls.enablePan = false;
  const cam = new FightCam(camera, controls), world: World = { blood: drops, props: [], scene, sound: (n, p) => sound.play(n, p), chips: (a, d, n, k) => chips.burst(a, d, n, k), shake: (k) => { cam.shake = Math.min(1.4, cam.shake + k); } };
  let ratio = Math.min(devicePixelRatio, 2), sum = 0, frames = 0, wait = 0, rate = 0, limit = Infinity, rest = 0;
  const kit = models(files, { ...mats, one: oneMaterial(mats) }, clips, extra ? { eagle: extra[4].scene, staff: extra[5].scene, oval: extra[6] } : {}), arrows = new Arrows(kit); scene.add(arrows.group);
  const camp = makeCamp((k) => kit.piece(k)), ravens = new Ravens(camp.perches); scene.add(camp.group, ravens.mesh); const smoulder = camp.fires.map(() => 0); let air = 0;
  return {
    renderer, stage, scene, drops, chips, fx, arrows, ravens, camera, controls, cam, world, models: kit, horses: extra && ({ roman: extra[0], german: extra[1] } as Record<Side, Horse>), towers: extra && ({ roman: extra[2].scene, german: extra[3].scene } as Record<Side, THREE.Group>),
    /** Ein beweglicher Mann für eine Szene; `n` zählt, wenn derselbe zweimal gebraucht wird. */
    fighter: (w: Who, n = 0) => fighter(w, false, n),
    get R() { return R; }, get G() { return G; },
    /** Wer kämpft gegen wen? `near` nimmt, wo vorhanden, die feine Fassung. */
    cast(r: Who, g: Who, near = false) { R.root.visible = G.root.visible = false; R = fighter(r, near); G = fighter(g, near); return { R, G }; }, fetchHeroes,
    /** Alles außer den Kämpfern: fallende Dinge, Blut, Splitter. */
    debris(h: number) { stepProps(world.props, h, (n, p) => sound.play(n, p)); drops.step(h); chips.step(h); arrows.step(h, (at) => { if (Math.random() < h * 26) fx.puff('fire', at, 1, 0.02); }); fx.step(h); stage.weather(fx.gloom, fx.flash); stage.board.blood.flush(); },
    /** Was von selbst geschieht: Feuerstellen, Fahnen, Raben. `rich` = 0 spart Teilchen, wenn das Gerät ruht. */
    ambient(t: number, dt: number) { air += dt; camp.tick(t); ravens.step(t, dt); camp.fires.forEach((f, i) => { smoulder[i] += dt * (10 + f.wide * 34); while (smoulder[i] > 1) { smoulder[i]--; const p = f.at.clone().add(new THREE.Vector3((Math.random() - 0.5) * f.wide, 0, (Math.random() - 0.5) * f.wide)), x = Math.random(); fx.puff(x < 0.82 ? 'fire' : x < 0.93 ? 'smoke' : 'ember', p, 1, f.wide * 0.18, undefined, Math.min(1, 0.45 + f.wide * 1.2)); } }); void air; },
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
