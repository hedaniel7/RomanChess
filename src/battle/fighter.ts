// Ein Kämpfer: Mann + Ausrüstung + Fußarbeit. Bekommt Spuren mit Zielwerten und macht daraus in jedem Bild eine Haltung.
import * as THREE from 'three';
import { clamp, Man, newPose, type Clips } from './man.ts';
import { gear, GLADIUS, HEX, KNIFE, PILUM, SCUTUM, SPEAR, type Mats } from './gear.ts';
import { Spring, Tracks } from './tracks.ts';
import { bloodSkin, type BloodSkin } from './blood.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const E = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
export type Place = (t: number) => { at: THREE.Vector3; yaw: number };
export type Weapon = 'spear' | 'stub' | 'blade' | 'none';
interface Foot { at: THREE.Vector3; yaw: number; from: THREE.Vector3; to: THREE.Vector3; yaw0: number; yaw1: number; t: number; dur: number; air: boolean }
export interface Prop { o: THREE.Object3D; p: THREE.Vector3; v: THREE.Vector3; w: THREE.Vector3; flat: 'rod' | 'plate'; half: number; rest: boolean; landed?: boolean }

export class Fighter {
  readonly root = new THREE.Group(); readonly pose = newPose();
  tracks = new Tracks({}); weapon: Weapon = 'spear';
  readonly pos = V(); yaw = 0; private vel = V(); private feet!: [Foot, Foot]; private phase = Math.random() * 9; steps = 0;
  readonly spear: { whole: THREE.Group; head: THREE.Group; shaft: THREE.Group }; readonly blade: THREE.Group; readonly sheath: THREE.Group; readonly shield: THREE.Group;
  readonly length: { spear: number; stub: number; blade: number; none: number };
  readonly jolt = { chest: new Spring(120, 11), twist: new Spring(130, 12), hip: new Spring(90, 12), shieldZ: new Spring(210, 15), shieldYaw: new Spring(150, 11), shieldPitch: new Spring(170, 12), hand: new Spring(180, 14), head: new Spring(140, 12) };
  shieldHeld = true; dead = 0; readonly blood: BloodSkin; readonly bladeBlood = { value: 0 }; readonly shieldBlood = { value: 0 }; private hipY = 1; private gone = 1;
  /** Punkt in der Welt, auf den die Waffenspitze gezogen wird, solange `lock` > 0. */
  target: ((u: number, v: number, depth: number) => THREE.Vector3) | null = null;
  readonly man: Man; readonly clips: Clips;
  constructor(man: Man, m: Mats, clips: Clips) {
    this.man = man; this.clips = clips;
    this.root.add(man.group); this.blood = bloodSkin(man.mesh.material as THREE.MeshStandardMaterial);
    const r = man.kind === 'roman', make = r ? gear.pilum : gear.spear, own = bladeMats(m, this.bladeBlood), sm = shieldMats(m, this.shieldBlood);
    this.spear = { whole: make(m, 'whole'), head: make(m, 'head'), shaft: make(m, 'shaft') }; this.blade = r ? gear.gladius(own) : gear.knife(own); this.sheath = r ? gear.scabbard(m) : gear.knifeSheath(m); this.shield = r ? gear.scutum(sm) : gear.hex(sm);
    this.length = { spear: (r ? PILUM : SPEAR).tip, stub: 0.40, blade: (r ? GLADIUS : KNIFE).tip, none: 0 };
    man.group.add(this.spear.whole, this.blade, this.sheath, this.shield); this.reset();
  }
  reset() {
    this.weapon = 'spear'; this.shieldHeld = true; this.dead = 0; this.fade(1); this.blood.reset(); this.bladeBlood.value = this.shieldBlood.value = 0; this.target = null; this.steps = 0;
    for (const s of Object.values(this.jolt)) s.x = s.v = 0;
    this.man.group.add(this.spear.whole, this.blade, this.shield); this.spear.whole.visible = true; for (const g of [this.spear.head, this.spear.shaft]) g.removeFromParent();
    this.shield.scale.setScalar(1); this.blade.scale.setScalar(1);
    this.feet = [0, 1].map(() => ({ at: V(), yaw: 0, from: V(), to: V(), yaw0: 0, yaw1: 0, t: 1, dur: 0.3, air: false })) as [Foot, Foot]; this.vel.set(0, 0, 0); this.started = false;
  }
  private started = false; private place: Place = () => ({ at: V(), yaw: 0 });
  fade(k: number) { this.gone = k; this.blood.fade.value = k; this.root.visible = k > 0.01; }
  get visible() { return this.gone; }
  private want(n: 0 | 1, t: number) { // wo der Fuß zum Zeitpunkt t stehen möchte; die Wege stehen fest, also darf er vorausschauen
    const w = this.place(t), k = this.tracks, st = k.get('stride', t), wd = k.get('width', t), hip = k.get('hips', t), s = n ? -1 : 1, z = n ? -st * 0.52 : st * 0.48, y = w.yaw + k.get('turn', t) + hip * 0.4;
    return { at: V(s * wd * 0.5, 0, z).applyAxisAngle(UP, y).add(w.at), yaw: y + (n ? -0.55 - st * 0.25 : 0.10) };
  }
  private stepFeet(t: number, dt: number) {
    const speed = Math.hypot(this.vel.x, this.vel.z), lift = 0.05 + Math.min(0.09, speed * 0.05);
    if (!this.started) { for (const n of [0, 1] as const) { const w = this.want(n, t), f = this.feet[n]; f.at.copy(w.at); f.yaw = w.yaw; f.air = false; } this.started = true; }
    let landed = false;
    for (const f of this.feet) if (f.air) { f.t += dt / f.dur; const u = clamp(f.t), e = u * u * (3 - 2 * u); f.at.lerpVectors(f.from, f.to, e); f.yaw = f.yaw0 + (f.yaw1 - f.yaw0) * e; f.at.y = Math.sin(Math.PI * Math.min(1, u * 1.04)) * (lift + 0.10 * f.from.distanceTo(f.to)); if (u >= 1) { f.air = false; f.at.y = 0; landed = true; this.steps++; } }
    const err = [0, 1].map((n) => { const w = this.want(n as 0 | 1, t + 0.05), f = this.feet[n]; return Math.hypot(w.at.x - f.at.x, w.at.z - f.at.z) + Math.abs(w.yaw - f.yaw) * 0.18; }), thr = 0.09 + Math.min(0.24, speed * 0.17);
    const air = this.feet.some((f) => f.air), n = err[0] > err[1] ? 0 : 1;
    if (!this.feet[n].air && err[n] > thr && (!air || err[n] > 0.55)) { const f = this.feet[n]; f.dur = clamp(0.36 - speed * 0.05 - (err[n] > 0.3 ? 0.07 : 0), 0.2, 0.36); const w = this.want(n as 0 | 1, t + f.dur + Math.min(0.25, speed * 0.16)); f.from.copy(f.at); f.to.copy(w.at).setY(0); f.yaw0 = f.yaw; f.yaw1 = w.yaw; f.t = 0; f.air = true; }
    return landed;
  }
  /** Rechnet die Haltung für Zeit t. `foe` = Blickziel (Kopf des Gegners). Gibt zurück, ob ein Fuß aufgesetzt hat. */
  update(t: number, dt: number, place: Place, foe: THREE.Vector3) {
    this.place = place; const { at, yaw } = place(t);
    const k = this.tracks, g = (c: Parameters<Tracks['get']>[0], lead = 0) => k.get(c, t + lead), man = this.man, p = this.pose, j = this.jolt;
    if (dt > 0) this.vel.lerp(at.clone().sub(this.pos).divideScalar(dt), 1 - Math.exp(-dt * 14)); this.pos.copy(at); this.yaw = yaw + g('turn');
    for (const s of Object.values(j)) s.step(dt);
    const landed = this.dead < 0.5 ? this.stepFeet(t, dt) : false; man.group.position.set(at.x, 0, at.z); man.group.rotation.y = this.yaw; man.group.updateMatrixWorld();
    const inv = man.group.matrixWorld.clone().invert(), toLocal = (q: THREE.Vector3) => q.clone().applyMatrix4(inv), br = Math.sin(t * 2.6 + this.phase), sway = Math.sin(t * 1.1 + this.phase * 2), sway2 = Math.sin(t * 0.83 + this.phase);
    // Füße
    this.feet.forEach((f, n) => { const q = toLocal(f.at), u = clamp(f.t), lx = f.air ? (u < 0.55 ? 0.55 * Math.sin(Math.PI * Math.min(1, u / 0.55)) : -0.28 * Math.sin(Math.PI * ((u - 0.55) / 0.45))) : 0, back = q.z < -0.18 && !f.air ? clamp((-q.z - 0.18) * 1.5, 0, 0.5) : 0, pitch = lx + back; // hinterer Fuß steht auf dem Ballen
      const fq = E(pitch, f.yaw - this.yaw, 0), ank = man.rest[man.i[n ? 'foR' : 'foL']].y; p.foot[n].set(0, ank, -0.0).add(V(0, 0, 0)); const ball = V(0, 0.02, 0.125); // um den Ballen kippen
      p.foot[n].sub(ball).applyQuaternion(E(Math.max(0, pitch), 0, 0)).add(ball).applyQuaternion(E(0, f.yaw - this.yaw, 0)).add(q); p.footQ[n].copy(fq); p.toe[n] = Math.max(0, pitch) * 0.85; });
    // Rumpf: Hüfte führt, Brust folgt, Arme zuletzt
    const sp = Math.hypot(this.vel.x, this.vel.z), hipZ = g('lean', 0.03) * 0.16 + (p.foot[0].z + p.foot[1].z) * 0.30, hipX = (p.foot[0].x + p.foot[1].x) * 0.30 + g('side') * 0.12 + sway * 0.008;
    let hy = man.rest[0].y - g('crouch', 0.05) - 0.015 + br * 0.003; const leg = 0.845; for (const n of [0, 1]) { const f = p.foot[n], dx = f.x - hipX - (n ? -0.1 : 0.1), dz = f.z - hipZ, m = Math.sqrt(Math.max(0.1, leg * leg - dx * dx - dz * dz)) + f.y + 0.045; hy = Math.min(hy, m); }
    this.hipY += (hy - this.hipY) * (dt > 0 ? 1 - Math.exp(-dt * 26) : 1);
    p.hip.set(hipX, this.hipY, hipZ + j.hip.x); const tw = g('twist', 0.02) + j.twist.x, hp = g('hips', 0.05), ln = g('lean', 0.02) - j.chest.x + br * 0.008, sd = g('side');
    p.hipQ.copy(E(ln * 0.32, hp + Math.sin(t * 7) * 0.0 * sp, -sd * 0.3)); p.chestQ.copy(E(ln + 0.02, tw + sway2 * 0.02, -sd * 0.8 + sway * 0.008));
    // Kopf schaut den Gegner an
    const hc = man.rest[man.i.head], eye = toLocal(foe), d = eye.sub(V(p.hip.x, this.hipY + hc.y - man.rest[0].y, p.hip.z + 0.1 * ln)), hyaw = clamp(Math.atan2(d.x, d.z), -1.1, 1.1), hp2 = clamp(-Math.atan2(d.y - 0.05, Math.hypot(d.x, d.z)), -0.5, 0.6);
    p.headQ.copy(E(hp2 + g('nod') + ln * 0.15 - j.head.x, clamp(hyaw, tw - 1.0, tw + 1.0) + j.head.x * 0.5, g('tilt') + sway * 0.015));
    // Schild
    const L = p.hold[0]; const sq = E(g('spitch') + j.shieldPitch.x, g('syaw') + j.shieldYaw.x, g('sroll')); L.at.set(g('sx') + sway2 * 0.006, g('sy') + br * 0.006 + (this.hipY - 0.88) * 0.5, g('sz') + j.shieldZ.x + p.hip.z * 0.5); L.dir.set(-1, 0, 0).applyQuaternion(sq); L.elbow.set(g('lx'), g('ly'), g('lz')); L.grip = g('gripL');
    // Waffenhand
    const R = p.hold[1], len = this.length[this.weapon]; R.at.set(g('hx') + sway * 0.006, g('hy') + br * 0.008 + (this.hipY - 0.88) * 0.6, g('hz') - j.hand.x + p.hip.z * 0.6); R.dir.set(g('dx'), g('dy') + br * 0.012, g('dz')).normalize(); R.elbow.set(g('ex'), g('ey'), g('ez')); R.over = g('over') > 0.5 ? 1 : 0; R.grip = g('gripR');
    const lock = clamp(g('lock')); if (lock > 0 && this.target) { const T = toLocal(this.target(g('u'), g('v'), g('depth'))), dir = T.clone().sub(R.at).normalize(); const H = T.clone().addScaledVector(dir, -len); R.at.lerp(H, lock); R.dir.lerp(dir, Math.min(1, lock * 1.4)).normalize(); }
    man.solve(p);
    if (lock > 0.3 && this.target) { const got = V(), gq = new THREE.Quaternion(); man.held(1, R.over > 0.5, got, gq); const miss = R.at.clone().sub(got).multiplyScalar(lock), m = miss.length(); if (m > 0.004) { miss.multiplyScalar(Math.min(1, 0.2 / m)); p.hip.add(V(miss.x * 0.8, miss.y * 0.25, miss.z)); p.chestQ.multiply(E(Math.min(0.2, m * 0.8), 0, 0)); man.solve(p); } }
    const fall = clamp(g('fall')); if (fall > 0 && this.deathClip) { const c = this.deathClip; man.clip(this.clips, c.name, g('fallT'), fall, V(0, 0, 0).add(c.shift), E(0, c.turn, 0)); this.ground(); }
    man.finish([p.hold[0].grip * (this.shieldHeld ? 1 : 0.35), p.hold[1].grip * (this.weapon === 'none' ? 0.35 : 1)], dt);
    // Ausrüstung an die Hände
    const a = V(), q = new THREE.Quaternion();
    if (this.shieldHeld) { man.held(0, false, a, q); this.shield.position.copy(a); if (fall < 0.02) this.shield.quaternion.copy(sq); else this.shield.quaternion.copy(q).multiply(HAND_TO_SHIELD); }
    const w = this.weapon === 'blade' ? this.blade : this.weapon === 'spear' ? this.spear.whole : this.weapon === 'stub' ? this.spear.shaft : null;
    if (w) { man.held(1, R.over > 0.5, a, q); w.position.copy(a); if (fall < 0.02) { const y = R.dir.clone(), z = V(0, 0, 1).applyQuaternion(q); z.addScaledVector(y, -z.dot(y)).normalize(); w.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); } else w.quaternion.copy(q); }
    const pq = man.q[man.i.pelvis], hang = man.kind === 'roman' ? { p: V(-0.205, 0.985, 0.045), q: E(0.16, 0, 0.09) } : { p: V(-0.02, 1.065, 0.158), q: E(0.05, 0, Math.PI / 2 + 0.12) };
    man.point('pelvis', hang.p, this.sheath.position); this.sheath.quaternion.copy(pq).multiply(hang.q); if (man.kind === 'german') this.sheath.quaternion.multiply(E(0, Math.PI / 2, 0));
    if (this.weapon !== 'blade' && this.blade.parent === man.group) { const off = V(0, man.kind === 'roman' ? 0.0 : 0.0, 0).applyQuaternion(this.sheath.quaternion); this.blade.quaternion.copy(this.sheath.quaternion).multiply(man.kind === 'roman' ? E(0, 0, Math.PI) : new THREE.Quaternion()); this.blade.position.copy(this.sheath.position).add(off); if (man.kind === 'roman') this.blade.position.add(V(0, 0.14, 0).applyQuaternion(this.sheath.quaternion)); }
    man.group.updateMatrixWorld(true);
    return landed;
  }
  deathClip: { name: string; turn: number; shift: THREE.Vector3 } | null = null;
  /** Beim Fallen darf nichts unter die Platten geraten. */
  private ground() { const m = this.man; let low = 0; for (const b of ['handL', 'handR', 'loL', 'loR', 'caL', 'caR', 'foL', 'foR', 'head', 'spine3', 'pelvis', 'spine1']) { const r = b === 'head' ? 0.13 : b.startsWith('spine') || b === 'pelvis' ? 0.135 : b.startsWith('fo') || b.startsWith('hand') ? 0.045 : 0.065; low = Math.min(low, m.pos[m.i[b]].y - r); } if (low < 0) for (const p of m.pos) p.y -= low; }
  /** Wo der Griff der Klinge steckt (zum Ziehen), im Raum des Mannes. */
  hilt() { return this.blade.position.clone(); }
  tipWorld() { const w = this.weapon === 'blade' ? this.blade : this.weapon === 'stub' ? this.spear.shaft : this.spear.whole; return V(0, this.length[this.weapon], 0).applyMatrix4(w.matrixWorld); }
  /** Punkt auf der Schildfläche: u, v in −1..1; depth > 0 steckt drin. */
  shieldPoint(u: number, v: number, depth: number) { const s = this.man.kind === 'roman' ? SCUTUM : HEX, x = u * s.w, bow = this.man.kind === 'roman' ? 0.125 * u * u * 0.95 : x * x * 0.35; return V(x, v * s.h, (this.man.kind === 'roman' ? 0.08 : 0.055) - bow - depth).applyMatrix4(this.shield.matrixWorld); }
  bodyPoint(bone: string, rest: THREE.Vector3) { return this.man.point(bone, rest).applyMatrix4(this.man.group.matrixWorld); }
}
const HAND_TO_SHIELD = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(-1, 0, 0), V(0, 0, 1))).invert();
function tint(m: THREE.MeshStandardMaterial, amount: { value: number }, body: string) { const c = m.clone(); c.customProgramCacheKey = () => body; c.onBeforeCompile = (s) => { s.uniforms.uRed = amount; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; uniform float uRed; float hh(vec3 p){ return fract(sin(dot(floor(p), vec3(12.98,78.23,37.71))) * 43758.5); } float sn(vec3 p){ vec3 f = fract(p); f = f*f*(3.-2.*f); float a = mix(mix(mix(hh(p),hh(p+vec3(1,0,0)),f.x),mix(hh(p+vec3(0,1,0)),hh(p+vec3(1,1,0)),f.x),f.y),mix(mix(hh(p+vec3(0,0,1)),hh(p+vec3(1,0,1)),f.x),mix(hh(p+vec3(0,1,1)),hh(p+vec3(1,1,1)),f.x),f.y),f.z); return a; } float red;').replace('#include <map_fragment>', `#include <map_fragment>\n${body}\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13,.008,.006), red * .94);`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - red; roughnessFactor = mix(roughnessFactor, .22, red);'); }; return c; }
const bladeMats = (m: Mats, a: { value: number }): Mats => ({ dull: m.dull, metal: tint(m.metal, a, 'red = smoothstep(.0, .12, vL.y - mix(.75, .10, uRed) + (sn(vL * vec3(90., 26., 90.)) - .5) * .22) * step(.001, uRed) * step(.08, vL.y);') });
const shieldMats = (m: Mats, a: { value: number }): Mats => { const b = 'red = step(.001, uRed) * smoothstep(.80 - uRed * .10, .83 - uRed * .10, sn(vL * vec3(38., 24., 38.)) * .62 + sn(vL * vec3(13., 9., 13.) + 4.) * .42);'; return { dull: tint(m.dull, a, b), metal: tint(m.metal, a, b) }; };
