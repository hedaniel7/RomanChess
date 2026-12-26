// Ein Mann in der Reihe: leichte Fassung, die steht, atmet, schaut, geht, einmal zusticht und fallen kann.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BLADE, OWN, ROLE, type Arms, type Blade, type Lance, type Role, type Side, type Wall, type Who } from './cast.ts';
import { bloodSkin, type BloodSkin } from './blood.ts';
import { Cape, CAPES } from './cape.ts';
import { readGait, stride, type Gait } from './gait.ts';
import { BLADES, gear, type Mats } from './gear.ts';
import { dress, type Scar } from './scars.ts';
import { clamp, Man, newPose, smooth, type Clips } from './man.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), ID = new THREE.Quaternion();
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export type { Side };
/** Wolle in Farben, die man damals hatte: Waid, Moos, Rost, Walnuss, ungefärbt, Schlehe. Leer = das Blau der Zeichnung. */
const DYES = [V(), V(0.62, 0.72, 0.40), V(1.05, 0.52, 0.32), V(0.72, 0.52, 0.36), V(1.12, 1.02, 0.84), V(0.50, 0.47, 0.50), V()];
/** Links, Speer oder Stab, Klinge: Vorlagen, von denen jeder seine eigenen Stücke bekommt. */
export interface Kit { left: THREE.Object3D | null; spear: THREE.Object3D | null; blade: THREE.Object3D }
export interface Props { eagle?: THREE.Object3D; staff?: THREE.Object3D; oval?: THREE.Texture }
export interface Models { files: Partial<Record<Who, THREE.Group>>; clips: Clips; kit(who: Who): Kit; /** Vorlage eines einzelnen Stücks, auch der anderen Seite */ piece(k: Blade | Wall | Lance): THREE.Object3D; readonly mats: Mats; gaits: Map<Who, { walk: Gait; run: Gait }> }
export function models(files: Models['files'], m: Mats, clips: Clips, props: Props): Models {
  const pieces = new Map<string, THREE.Object3D>(), piece = (k: Blade | Wall | Lance) => { let o = pieces.get(k); if (!o) pieces.set(k, (o = k === 'scutum' ? gear.scutum(m) : k === 'hex' ? gear.hex(m) : k === 'pilum' ? gear.pilum(m, 'whole') : k === 'spear' ? gear.spear(m, 'whole') : BLADES[k].make(m))); return o; };
  const kits = new Map<Who, Kit>(), left = (w: Who) => (w === 'legionary' ? gear.scutum(m) : w === 'warrior' || w === 'rider' ? gear.hex(m) : w === 'horseman' ? gear.oval(props.oval!) : w === 'eagle' ? gear.standard(m, props.eagle!) : null), spear = (w: Who) => (w === 'legionary' ? gear.pilum(m, 'whole') : w === 'warrior' || w === 'rider' || w === 'horseman' ? gear.spear(m, 'whole') : w === 'priest' ? props.staff! : null);
  return { files, clips, mats: m, piece, gaits: new Map(), kit(who) { let k = kits.get(who); if (!k) { k = { left: left(who), spear: spear(who), blade: BLADES[ROLE[who].blade].make(m) }; kits.set(who, k); } return k; } };
}
/** Eigene Fassung eines Körpers: teilt Netz und Bilder, nicht aber Skelett und Material. */
export function own(src: THREE.Group): THREE.Group { const s = clone(src) as THREE.Group; s.traverse((o) => { const k = o as THREE.SkinnedMesh; if (k.isSkinnedMesh) k.material = (k.material as THREE.MeshStandardMaterial).clone(); }); return s; }
/** Was jede Figur auf dem Brett können muss, ob Mann, Reiter oder Turm. */
export interface Body {
  readonly group: THREE.Group; aside: THREE.Vector3 | null; readonly still: boolean; /** Höhe und halbe Breite, fürs Antippen und Platzmachen */ readonly tall: number; readonly wide: number;
  /** `keep` = behält Ausrüstung und Blut, etwa nach einer gewonnenen Szene. */ stand(at: THREE.Vector3, keep?: boolean): void; go(to: THREE.Vector3): Promise<void>; update(t: number, dt: number, focus: THREE.Vector3): void;
}
export class Soldier implements Body {
  readonly man: Man; readonly group: THREE.Group; shield: THREE.Object3D; spear: THREE.Object3D; blade: THREE.Object3D; /** zweite Klinge, links */ off: THREE.Object3D | null = null; private own: { shield: THREE.Object3D; spear: THREE.Object3D; blade: THREE.Object3D }; private piece: Models['piece']; /** Womit er antritt: mancher Krieger hat statt des Schwertes eine Axt. */ private start: Arms; readonly who: Who; readonly role: Role; readonly tall = 1.85; readonly wide = 0; arms: Arms; /** Macht hier Platz, solange gesetzt. */ aside: THREE.Vector3 | null = null; private drift = V(); /** Schaut dorthin, statt nach vorn. */ foe: THREE.Vector3 | null = null; readonly blood: BloodSkin; readonly seed: number; readonly home: number;
  heading: number; private look = 0; private pose = newPose(); private goal: { to: THREE.Vector3; speed: number; done: () => void } | null = null; private walk = 0; private phase = 0; private speed = 0; private strike = -1; private fall: { t: number; name: string } | null = null; private clips: Clips; private gaits: { walk: Gait; run: Gait }; private hurry = false;
  constructor(m: Models, who: Who, seed: number) {
    const role = ROLE[who], kind = role.side, kit = m.kit(who), empty = new THREE.Group(), pawn = who === 'legionary' || who === 'warrior'; this.who = who; this.mats = m.mats; this.role = role; this.arms = role.stand; this.man = new Man({ scene: own(m.files[who]!) }, kind);
    let g = m.gaits.get(who); if (!g) { g = { walk: readGait(this.man, m.clips, 'walk', 0.9, 2.2), run: readGait(this.man, m.clips, 'jog', 1.6, 3.4) }; m.gaits.set(who, g); this.man.forget(); } this.gaits = g; this.group = this.man.group; this.clips = m.clips; this.seed = seed; this.shield = kit.left?.clone() ?? empty; this.spear = kit.spear?.clone() ?? empty; this.blade = kit.blade.clone(); this.own = { shield: this.shield, spear: this.spear, blade: this.blade }; this.piece = m.piece; this.start = who === 'warrior' && (seed * 0.77) % 1 < 0.4 ? { ...role.stand, blade: 'axe' } : role.stand; this.arm(this.start);
    const size = pawn ? 0.955 + ((seed * 1.37) % 1) * 0.075 : 1, tone = pawn ? 0.86 + ((seed * 2.71) % 1) * 0.2 : 1, mat = this.man.mesh.material as THREE.MeshStandardMaterial; this.group.scale.setScalar(size); mat.color.setRGB(tone, tone * 0.985, tone * 0.96); this.blood = bloodSkin(mat); if (who === 'warrior') this.blood.cloth.copy(DYES[Math.floor(((seed * 3.17) % 1) * DYES.length)]);
    this.cape = CAPES[who] ? new Cape(this.man, who) : null;
    this.home = (kind === 'roman' ? Math.PI : 0) + Math.sin(seed * 11) * 0.06; this.heading = this.home;
  }
  private cape: Cape | null;
  private marks: Scar[] = []; private mats: Mats; /** Was für den Rest der Partie im Schild steckt. */ get scars() { return this.marks; } set scars(l: Scar[]) { this.marks = l; dress(this.shield, l, this.mats); }
  /** Jubelt: Waffe hoch. */ joy = 0; private glee = 0;
  /** Hebt Adler oder Stab zum Himmel, 0 oder 1. */ call = 0; private raised = 0;
  get kind() { return this.man.kind; }
  get still() { return !this.cape && !this.goal && !this.aside && !this.foe && this.walk < 0.01 && this.strike < 0 && !this.fall && !this.call && this.raised < 0.01 && !this.joy && this.glee < 0.01; }
  /** Wieder lebendig und vollständig auf ein Feld stellen. */
  stand(at: THREE.Vector3, keep = false) { if (!keep) { this.arm(this.start); this.scars = []; this.blood.reset(); } this.call = this.raised = this.joy = this.glee = 0; this.aside = this.foe = null; this.drift.set(0, 0, 0); this.group.position.copy(at); this.heading = this.home; this.goal = null; this.fall = null; this.strike = -1; this.walk = this.speed = 0; this.man.forget(); this.blood.fade.value = 1; this.group.visible = true; }
  /** Nur mit dem ausrüsten, was er noch hat. */
  arm(a: Arms) {
    const r = this.role, O = this.own, put = (old: THREE.Object3D, next: THREE.Object3D, on: boolean) => { old.removeFromParent(); if (on && next.children.length) { this.group.add(next); next.scale.setScalar(1); } return next; }, pick = (own: THREE.Object3D, k: Blade | Wall | Lance | undefined, mine: string) => (k && k !== mine ? this.piece(k).clone() : own); this.arms = a;
    this.spear = put(this.spear, pick(O.spear, r.stand.weapon === 'spear' && this.who !== 'priest' ? a.lance : undefined, OWN[r.side].lance), a.weapon === 'spear'); this.blade = put(this.blade, pick(O.blade, a.blade, r.blade), a.weapon === 'blade'); this.shield = put(this.shield, a.shield && !O.shield.children.length ? this.piece(a.wall ?? OWN[r.side].wall).clone() : pick(O.shield, r.pole ? undefined : a.wall, OWN[r.side].wall), a.shield); this.off?.removeFromParent(); this.off = a.off ? this.piece(a.off).clone() : null; if (this.off) this.group.add(this.off);
  }
  /** Feldzeichen oder Stab für die Dauer eines Kampfes neben sich in den Boden stecken. */
  plant(): THREE.Object3D | null { const o = this.role.pole ? this.shield : this.who === 'priest' ? this.spear : null; if (!o) return null; const c = o.clone(), s = this.role.pole ? 1 : -1; c.position.copy(V(0.55 * s, 1.09, -0.25).applyAxisAngle(V(0, 1, 0), this.heading)).add(this.group.position); c.rotation.set(0.04, this.heading, 0.05 * s); return c; }
  /** Womit er in den großen Kampf geht. */
  get fighting(): Arms { return this.loots ? this.arms : BLADE; }
  /** Priester und Adlerträger haben die Hände voll, alle anderen nehmen sich, was sie brauchen. */
  get loots() { return !this.role.pole && this.who !== 'priest'; }
  get weapon() { return this.arms.weapon === 'spear' ? this.spear : this.blade; }
  /** Geht hin; weite Wege im Lauf, damit niemand warten muss. */
  go(to: THREE.Vector3, speed = Math.min(5, Math.max(2.5, this.group.position.distanceTo(to) / 2.2))): Promise<void> { this.aside = this.foe = null; this.hurry = speed > 3.2; return new Promise((done) => { this.goal = { to: to.clone(), speed, done }; }); }
  face(at: THREE.Vector3) { this.heading += turnTo(this.heading, Math.atan2(at.x - this.group.position.x, at.z - this.group.position.z)); }
  thrust() { this.strike = 0; }
  /** Tödlich getroffen. `side` = Ort der Wunde am Körper (Ruhelage). */
  die(name: string, wound: THREE.Vector3) { this.fall = { t: 0, name }; this.blood.add(wound, 0.13, 0.2); }
  point(bone: string, rest: THREE.Vector3) { return this.man.point(bone, rest).applyMatrix4(this.group.matrixWorld); }
  update(t: number, dt: number, focus: THREE.Vector3) { this.move(t, dt, focus); this.cape?.update(dt, this.blood.fade.value); }
  private move(t: number, dt: number, focus: THREE.Vector3) {
    const { man, pose: p, seed } = this, rom = man.kind === 'roman', at = this.group.position, sway = Math.sin(t * 0.55 + seed * 3), br = Math.sin(t * 1.9 + seed * 5), tense = rom ? 0.02 : 0.05 + 0.02 * Math.sin(seed * 9);
    // Gehen: hinschauen, losgehen, am Ziel wieder in Reih und Glied
    if (this.goal) { const g = this.goal, d = g.to.clone().sub(at).setY(0), L = d.length(); this.heading += turnTo(this.heading, L > 0.15 ? Math.atan2(d.x, d.z) : this.home) * (1 - Math.exp(-dt * 9)); this.speed += (Math.min(g.speed, 0.35 + L * 3.2) - this.speed) * (1 - Math.exp(-dt * 8)); const s = Math.min(L, this.speed * dt); if (L > 1e-3) at.addScaledVector(d, s / L); if (L - s < 0.02) { at.copy(g.to); this.goal = null; g.done(); } }
    else if (this.aside) { // Platz machen, rückwärts oder seitwärts, den Blick auf dem Kampf; danach zurück ins Glied
      const d = this.aside.clone().sub(at).setY(0), far = d.length(); this.drift.lerp(d.multiplyScalar(4).clampLength(0, 2.3), 1 - Math.exp(-dt * 8)); at.addScaledVector(this.drift, dt); this.speed = this.drift.length(); const see = focus.clone().sub(at); this.heading += turnTo(this.heading, Math.atan2(see.x, see.z)) * (1 - Math.exp(-dt * 6)) * (far > 0.02 || this.speed > 0.05 ? 1 : 0.4); }
    else { this.speed *= Math.exp(-dt * 10); if (this.strike < 0) this.heading += turnTo(this.heading, this.foe ? Math.atan2(this.foe.x - at.x, this.foe.z - at.z) : this.home) * (1 - Math.exp(-dt * (this.foe ? 9 : 5))); }
    const back = this.aside && this.drift.x * Math.sin(this.heading) + this.drift.z * Math.cos(this.heading) < -0.1 ? -1 : 1;
    this.walk += ((this.goal ? 1 : this.aside ? smooth(0.1, 0.8, this.speed) : 0) - this.walk) * (1 - Math.exp(-dt * 9)); const w = this.walk; const gait = this.hurry && this.goal ? this.gaits.run : this.gaits.walk; this.phase += (back * this.speed * dt) / gait.span;
    this.group.rotation.y = this.heading; const d = focus.clone().sub(at), dir = Math.atan2(d.x, d.z), want = clamp(turnTo(this.heading, dir), -1, 1); this.look += (want - this.look) * (1 - Math.exp(-Math.max(dt, 0.001) * 3));
    if (this.fall) { const f = this.fall; f.t += dt; const S: Record<string, [number, number, number]> = { deathA: [1.62, 4.55, 1.25], deathD: [0.5, 2.15, 1], deathSpin: [0.62, 3.2, 1.2] }, [f0, f1, sp] = S[f.name] ?? S.deathD; man.solve(p, dt); man.clip(this.clips, f.name, Math.min(f1, f0 + f.t * sp), smooth(0, 0.3, f.t), V(), ID.clone()); let low = 0; for (const b of ['handL', 'handR', 'loL', 'loR', 'caL', 'caR', 'foL', 'foR', 'head', 'spine3', 'pelvis', 'spine1']) { const r = b === 'head' ? 0.13 : b.startsWith('spine') || b === 'pelvis' ? 0.135 : b.startsWith('fo') || b.startsWith('hand') ? 0.045 : 0.065; low = Math.min(low, man.pos[man.i[b]].y - r); } if (low < 0) for (const q of man.pos) q.y -= low; man.finish([0.3, 0.3], dt); this.blood.step(dt); return; }
    const ank = man.rest[man.i.foL].y; p.foot[0].set(0.13, ank, 0.12 + 0.03 * Math.sin(seed)); p.foot[1].set(-0.14, ank, -0.10); p.footQ[0].copy(E(0, 0.12, 0)); p.footQ[1].copy(E(0, -0.45, 0)); p.toe = [0, 0]; let hip = man.rest[0].y - 0.02 - tense + br * 0.003; if (w > 0.01) hip += (stride(gait, this.phase, w, p) - hip) * w;
    let hit = 0; if (this.strike >= 0) { this.strike += dt; const s = this.strike; hit = s < 0.28 ? -smooth(0, 0.28, s) * 0.5 : s < 0.42 ? -0.5 + 1.5 * smooth(0.28, 0.42, s) : 1 - smooth(0.55, 1.0, s); if (s > 1.0) this.strike = -1; } const k = Math.max(0, hit), level = this.strike >= 0 ? smooth(0, 0.22, this.strike) * (1 - smooth(0.62, 1.0, this.strike)) : 0;
    p.hip.set(sway * 0.018 * (1 - w), hip - k * 0.05, 0.01 + k * 0.10); p.hipQ.copy(E(0.02 + w * 0.03, -0.08 * (1 - w) + hit * 0.25, sway * 0.02 * (1 - w))); p.chestQ.copy(E(0.03 + br * 0.012 + tense * 0.8 + w * 0.04 + k * 0.25, this.look * 0.18 - 0.05 + hit * 0.5, -sway * 0.02)); p.headQ.copy(E(0.05, this.look * (1 - w * 0.6), 0.02 * Math.sin(seed * 4)));
    const L = p.hold[0], R = p.hold[1]; R.grip = L.grip = 1; L.elbow.set(0.9, -0.8, -0.2); R.elbow.set(-0.5, -0.5, -1); const sq = rom ? E(0.02 + br * 0.008, 0, 0) : E(0.05, 0.12 + 0.1 * Math.sin(seed * 6), 0.12 + br * 0.01), bob = w * 0.02 * Math.sin(this.phase * Math.PI * 4);
    L.at.set(rom ? 0.10 : 0.17, (rom ? 0.90 : 0.98) + br * 0.005 + bob + w * 0.05, (rom ? 0.38 : 0.34) + k * 0.05); L.dir.set(-1, 0, 0).applyQuaternion(sq); R.at.set(-0.42, 1.10 + br * 0.005 + (rom ? 0 : 0.06) + bob, 0.13); R.dir.set(-0.03 + sway * 0.012, 1, (rom ? 0.04 : 0.10) + 0.05 * Math.sin(seed * 8));
    if (this.arms.weapon === 'blade') { R.at.set(-0.33, 0.84 + br * 0.005 + bob, 0.10); R.dir.set(0.06, -0.42, 0.9).normalize(); } if (this.off) { L.at.set(0.33, 0.84 + br * 0.005 + bob, 0.12); L.dir.set(-0.08, -0.36, 0.9).normalize(); L.elbow.set(0.5, -0.5, -1); } else if (!this.arms.shield) { L.at.set(0.30, 0.82 + bob, 0.06); L.dir.set(0, 0.2, 1).normalize(); L.grip = 0.4; } else if (this.role.pole) { L.at.set(0.40, 1.12 + bob * 2, 0.15); L.dir.set(0.02 - sway * 0.01, 1, 0.03 + w * 0.05).normalize(); L.elbow.set(0.5, -0.6, -1); }
    this.glee += (this.joy - this.glee) * (1 - Math.exp(-dt * 5)); if (this.glee > 0.005) { const j = this.glee, up = Math.max(0, Math.sin(t * 7.2 + seed * 1.3)); R.at.lerp(V(-0.34, 1.62 + 0.24 * up, 0.16), j); R.dir.lerp(V(-0.05, 1, 0.10 + 0.14 * up), j).normalize(); R.elbow.lerp(V(-1, -0.2, 0.1), j); p.chestQ.multiply(E(-0.14 * j - 0.05 * up * j, 0, 0)); p.headQ.multiply(E(-0.16 * j, 0, 0)); p.hip.y += (0.02 * up - 0.01) * j; if (this.off) { L.at.lerp(V(0.36, 1.60 + 0.24 * up, 0.14), j); L.dir.lerp(V(0.05, 1, 0.12), j).normalize(); } }
    this.raised += (this.call - this.raised) * (1 - Math.exp(-dt * 6)); if (this.raised > 0.005) { const c = this.raised, H = this.role.pole ? L : R, sg = this.role.pole ? 1 : -1, wild = 0.03 * Math.sin(t * 17) * c; H.at.lerp(V(0.22 * sg, 1.66 + wild, 0.30), c); H.dir.lerp(V(-0.05 * sg, 1, 0.16), c).normalize(); H.elbow.lerp(V(0.9 * sg, -0.2, 0.2), c); const O = this.role.pole ? R : L; O.at.lerp(V(-0.44 * sg, 1.42, 0.30), c); O.dir.lerp(V(-0.5 * sg, 0.8, 0.3), c).normalize(); O.grip *= 1 - 0.7 * c; p.chestQ.multiply(E(-0.24 * c, 0, 0)); p.headQ.multiply(E(-0.42 * c, 0, 0)); }
    if (level > 0) { R.at.lerp(V(-0.30 + k * 0.10, 1.12 + k * 0.08, 0.02 + hit * 0.50), level); R.dir.lerp(V(0.08, 0.02, 1), level).normalize(); }
    if (man.size < 0.97) for (const h of p.hold) h.at.multiplyScalar(man.size);
    man.solve(p, dt).finish([L.grip, R.grip], dt); const a = V(), q = new THREE.Quaternion(); if (this.off) { man.held(0, false, a, q); this.off.position.copy(a); this.off.quaternion.copy(q); } if (this.shield.parent === this.group) { man.held(0, false, a, q); this.shield.position.copy(a); if (this.role.pole) this.shield.quaternion.setFromUnitVectors(V(0, 1, 0), L.dir); else this.shield.quaternion.copy(sq); } const W = this.weapon; if (W.parent === this.group) { man.held(1, false, a, q); W.position.copy(a); if (level > 0) W.quaternion.setFromUnitVectors(V(0, 1, 0), R.dir); else W.quaternion.copy(q); }
  }
}
