// Der Reiter: ein Pferd mit eigenem Skelett und fertigen Gangarten, darauf ein Mann, der seine Haltung selbst rechnet.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { bloodSkin, type BloodSkin } from './blood.ts';
import { ROLE, type Side, type Who } from './cast.ts';
import { clamp, Man, newPose, smooth } from './man.ts';
import { own, type Body, type Models } from './soldier.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export interface Horse { scene: THREE.Group; animations: THREE.AnimationClip[] }
type Move = 'idle' | 'walk' | 'trot' | 'gallop' | 'rear' | 'strike' | 'kick' | 'death' | 'hit' | 'stop';
/** Tempo, bei dem die Hufe nicht rutschen (m/s). */
const PACE = { walk: 1.25, trot: 3.0, gallop: 5.4 };

export class Rider implements Body {
  readonly group = new THREE.Group(); readonly tall = 2.25; readonly wide = 0.45; readonly side: Side; readonly man: Man; readonly blood: BloodSkin; readonly coat: BloodSkin; aside: THREE.Vector3 | null = null; /** Wen er gerade ansieht. */ foe: THREE.Vector3 | null = null;
  private horse: THREE.Group; private mixer: THREE.AnimationMixer; private acts: Record<Move, THREE.AnimationAction>; private back: THREE.Object3D; private back0 = new THREE.Matrix4(); private seat: THREE.Vector3; private half: number;
  private shield: THREE.Object3D; private weapon: THREE.Object3D; private lance: boolean; private pose = newPose(); private seed: number; readonly home: number; private heading: number; private speed = 0; private drift = V(); private goal: { to: THREE.Vector3; top: number; through: boolean; done: () => void } | null = null; private dead = 0; private cut = -1; private look = 0; private own: Move | null = null; private ownT = 0; /** Lanze eingelegt, 0 bis 1. */ private couched = 0; private want = 0; /** Der Mann ist aus dem Sattel. */ riderless = false; readonly who: Who;
  constructor(m: Models, who: Who, h: Horse, seed: number) {
    const role = ROLE[who], kit = m.kit(who); this.who = who; this.side = role.side; this.seed = seed; this.home = (role.side === 'roman' ? Math.PI : 0) + Math.sin(seed * 11) * 0.05; this.heading = this.home;
    this.horse = clone(h.scene) as THREE.Group; let mesh!: THREE.SkinnedMesh; this.horse.traverse((o) => { const k = o as THREE.SkinnedMesh; if (k.isSkinnedMesh) { mesh = k; k.material = (k.material as THREE.MeshStandardMaterial).clone(); k.castShadow = k.receiveShadow = true; k.frustumCulled = false; } }); this.coat = bloodSkin(mesh.material as THREE.MeshStandardMaterial);
    this.seat = V().fromArray(mesh.userData.seat as number[]); this.half = mesh.userData.half as number; this.group.add(this.horse); this.horse.updateMatrixWorld(true); this.back = this.horse.getObjectByName('Spine2')!; this.back0.copy(this.back.matrixWorld).invert();
    this.mixer = new THREE.AnimationMixer(this.horse); this.acts = Object.fromEntries(h.animations.map((c) => { const a = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); return [c.name, a]; })) as Record<Move, THREE.AnimationAction>; for (const k of ['rear', 'strike', 'kick', 'death', 'hit', 'stop'] as const) { this.acts[k].setLoop(THREE.LoopOnce, 1); this.acts[k].clampWhenFinished = true; }
    this.man = new Man({ scene: own(m.files[who]!) }, role.side); this.blood = bloodSkin(this.man.mesh.material as THREE.MeshStandardMaterial); this.group.add(this.man.group); this.lance = role.stand.weapon === 'spear'; this.shield = kit.left!.clone(); this.weapon = (this.lance ? kit.spear! : kit.blade).clone(); this.man.group.add(this.shield, this.weapon); this.acts.idle.time = (seed * 1.7) % 3;
  }
  get still() { return !this.goal && !this.aside && this.speed < 0.02 && this.cut < 0 && !this.dead && !this.own && this.want === 0 && this.couched < 0.02 && !this.joy && this.glee < 0.01; }
  /** Zählt, wie oft er neu aufgestellt wurde: was noch vom letzten Leben läuft, darf ihn nicht mehr anfassen. */ life = 0;
  stand(at: THREE.Vector3) { this.life++; this.aside = this.foe = null; this.goal = null; this.dead = this.speed = 0; this.cut = -1; this.own = null; this.couched = this.want = this.joy = this.glee = 0; this.riderless = false; this.man.group.visible = true; this.drift.set(0, 0, 0); this.group.position.copy(at); this.heading = this.home; for (const [k, a] of Object.entries(this.acts)) if (!['idle', 'walk', 'trot', 'gallop'].includes(k)) { a.stop(); a.play(); a.setEffectiveWeight(0); } this.man.forget(); for (const b of [this.blood, this.coat]) { b.reset(); b.fade.value = 1; } this.shield.visible = this.weapon.visible = this.group.visible = true; }
  /** Trab auf kurzen, Galopp auf weiten Wegen. */
  go(to: THREE.Vector3): Promise<void> { this.aside = this.foe = null; const L = this.group.position.distanceTo(to); return new Promise((done) => { this.goal = { to: to.clone(), top: L > 3 ? 5.4 : 3.2, through: false, done }; }); }
  /** Mit eingelegter Lanze in vollem Galopp durch `to` hindurch, ohne zu bremsen. */
  charge(to: THREE.Vector3, top = 7.6): Promise<void> { this.aside = this.foe = null; this.want = 1; return new Promise((done) => { this.goal = { to: to.clone(), top, through: true, done }; }); }
  lower() { this.want = 0; }
  /** Jubelt mit erhobener Lanze. */ joy = 0; private glee = 0;
  /** Steigt oder schlägt aus: einmal, dann wieder normal. */
  act(k: 'rear' | 'kick' | 'hit' | 'stop') { this.own = k; this.ownT = 0; const a = this.acts[k]; a.reset(); a.timeScale = k === 'rear' ? 1.25 : 1; a.play(); }
  /** Der Reiter fliegt aus dem Sattel. Gibt zurück, wo er saß. */
  unhorse(): THREE.Vector3 { this.riderless = true; this.man.group.visible = false; this.want = 0; return this.group.localToWorld(this.seat.clone()); }
  get lanceTip() { return this.weapon.localToWorld(V(0, 1.1, 0)); }
  /** Hieb oder Stich vom Pferd herunter; der Treffer sitzt nach 0,3 Sekunden. */
  blow() { this.cut = 0; }
  /** Pferd und Reiter gehen zu Boden. */
  die(wound: THREE.Vector3) { this.dead = 1e-6; this.own = 'death'; const a = this.acts.death; a.reset(); a.timeScale = 0.9; a.play(); this.goal = null; this.blood.add(wound, 0.14, 0.2); this.coat.add(V(0.1, this.seat.y - 0.35, 0.45), 0.2, 0.25); }
  update(t: number, dt: number, focus: THREE.Vector3) {
    const at = this.group.position, { acts, seed } = this;
    if (this.goal) { const g = this.goal, d = g.to.clone().sub(at).setY(0), L = d.length(); this.heading += turnTo(this.heading, L > 0.12 ? Math.atan2(d.x, d.z) : this.home) * (1 - Math.exp(-dt * 7)); this.speed += (Math.min(g.top, g.through ? 9 : 0.5 + L * 2.6) - this.speed) * (1 - Math.exp(-dt * (g.through ? 4.2 : 5))); const s = Math.min(L, this.speed * dt); if (L > 1e-3) at.addScaledVector(d, s / L); if (L - s < (g.through ? 0.15 : 0.02)) { if (!g.through) at.copy(g.to); this.goal = null; g.done(); } }
    else if (this.aside) { const d = this.aside.clone().sub(at).setY(0); this.drift.lerp(d.multiplyScalar(4).clampLength(0, 2.0), 1 - Math.exp(-dt * 7)); at.addScaledVector(this.drift, dt); this.speed = this.drift.length(); }
    else { this.speed *= Math.exp(-dt * 8); if (!this.dead) this.heading += turnTo(this.heading, this.foe ? Math.atan2(this.foe.x - at.x, this.foe.z - at.z) : this.home) * (1 - Math.exp(-dt * (this.foe ? 8 : 4))); }
    this.group.rotation.y = this.heading;
    // Gangarten mischen: jede läuft so schnell, dass die Hufe nicht rutschen
    const v = this.speed, w = { idle: 1 - smooth(0.05, 0.5, v), walk: smooth(0.05, 0.5, v) * (1 - smooth(1.2, 2.2, v)), trot: smooth(1.2, 2.2, v) * (1 - smooth(3.4, 4.6, v)), gallop: smooth(3.4, 4.6, v) }, own = this.own && this.own !== 'death' ? this.acts[this.own] : null, long = own ? own.getClip().duration / own.timeScale : 0, over = own ? smooth(0, 0.14, this.ownT) * (1 - smooth(long - 0.22, long, this.ownT)) : 0, rest = this.own === 'death' ? Math.max(0, 1 - this.dead / 0.2) : 1 - over; if (own) { own.setEffectiveWeight(over); this.ownT += dt; if (this.ownT > long) { own.setEffectiveWeight(0); this.own = null; } }
    for (const k of ['idle', 'walk', 'trot', 'gallop'] as const) { acts[k].setEffectiveWeight(w[k] * rest); if (k !== 'idle') acts[k].timeScale = clamp(v / PACE[k], 0.5, 1.6); } acts.death.setEffectiveWeight(this.own === 'death' ? 1 - rest : 0); this.mixer.update(dt); if (this.dead) this.dead += dt;
    if (this.riderless) { this.coat.step(dt); return; }
    // Der Mann sitzt auf dem Rücken des Pferdes und macht dessen Bewegung mit
    this.horse.position.set(0, 0, 0); this.group.updateMatrixWorld(true); const inv = this.group.matrixWorld.clone().invert(), M = inv.multiply(this.back.matrixWorld).multiply(this.back0), q = new THREE.Quaternion(), seat = this.seat.clone().applyMatrix4(M); q.setFromRotationMatrix(M); const down = this.dead > 0, tilt = down ? q.clone() : new THREE.Quaternion().slerp(q, 0.55), man = this.man, p = this.pose;
    const br = Math.sin(t * 1.9 + seed * 5), sway = Math.sin(t * 0.55 + seed * 3), local = (x: number, y: number, z: number) => V(x, y, z).applyQuaternion(tilt).add(seat), d = focus.clone().sub(at), want = clamp(turnTo(this.heading, Math.atan2(d.x, d.z)), -1, 1); this.look += (want - this.look) * (1 - Math.exp(-Math.max(dt, 0.001) * 3));
    let c = 0; if (this.cut >= 0) { this.cut += dt; const s = this.cut; c = s < 0.18 ? -smooth(0, 0.18, s) : s < 0.32 ? -1 + 2 * smooth(0.18, 0.32, s) : 1 - smooth(0.45, 0.9, s); if (s > 0.9) this.cut = -1; } const hit = Math.max(0, c), up = Math.max(0, -c);
    const run = smooth(2.5, 5, v); p.hip.copy(local(0, 0.105 + run * 0.02, -0.02)); p.hipQ.copy(tilt).multiply(E(0.04, 0, 0)); p.chestQ.copy(tilt).multiply(E(0.05 + run * 0.22 + br * 0.012 + hit * 0.3, this.look * 0.15 - hit * 0.45 + up * 0.35, sway * 0.02 - hit * 0.12)); p.headQ.copy(down ? tilt : new THREE.Quaternion()).multiply(E(0.04, this.look * 0.9, 0)); p.astride = true;
    for (const n of [0, 1] as const) { const s = n ? -1 : 1; p.foot[n].copy(local(s * (this.half + 0.045), -0.66, 0.10 - run * 0.12)); p.footQ[n].copy(tilt).multiply(E(-0.12, s * 0.22, s * -0.10)); p.toe[n] = 0; }
    const [L, R] = p.hold; L.grip = R.grip = 1; L.over = R.over = 0; L.at.copy(local(0.36, 0.20 + br * 0.006, 0.16)); const face = tilt.clone().multiply(E(0.02, 0.75, 0.05)); L.dir.set(-1, 0, 0).applyQuaternion(face); L.elbow.set(0.9, -0.8, -0.2);
    if (this.lance) { R.at.copy(local(-0.36, 0.46 + up * 0.35 + br * 0.006, 0.16 - up * 0.25 + hit * 0.45)); R.dir.copy(V(-0.04 + sway * 0.01, 1, 0.16)).lerp(V(-0.12, -0.42, 1), Math.max(up, hit)).normalize().applyQuaternion(tilt); R.elbow.set(-0.5, -0.5, -1); this.glee += (this.joy - this.glee) * (1 - Math.exp(-dt * 5)); if (this.glee > 0.005) R.at.add(V(0, (0.30 + 0.22 * Math.max(0, Math.sin(t * 6.8 + seed))) * this.glee, 0)); this.couched += (this.want - this.couched) * (1 - Math.exp(-dt * 9)); if (this.couched > 0.01) { const c = this.couched, y = 0.02 * Math.sin(this.acts.gallop.time * 14) * run; R.at.lerp(local(-0.27, 0.30 + y, 0.16 + hit * 0.1), c); R.dir.lerp(V(0.05, -0.10, 1).applyQuaternion(tilt), c).normalize(); R.elbow.lerp(V(-0.9, 0.2, -1), c); p.chestQ.multiply(E(0.16 * c, 0.12 * c, 0)); } }
    else { R.at.copy(local(-0.36 - hit * 0.16, 0.36 + up * 0.62 - hit * 0.12, 0.20 - up * 0.15 + hit * 0.42)); R.dir.copy(V(-0.10, 0.75, 0.66)).lerp(V(0, 0.8, -0.6), up).lerp(V(-0.25, -0.55, 0.8), hit).normalize().applyQuaternion(tilt); R.elbow.set(-0.6, -0.6, -0.8); }
    man.solve(p, dt).finish([1, 1], dt); const a = V(), h = new THREE.Quaternion(); man.held(0, false, a, h); this.shield.position.copy(a); this.shield.quaternion.copy(face); man.held(1, false, a, h); this.weapon.position.copy(a); if (this.lance) { this.weapon.quaternion.setFromUnitVectors(V(0, 1, 0), R.dir); this.weapon.position.addScaledVector(R.dir, 0.42 * this.couched); } else this.weapon.quaternion.copy(h); this.blood.step(dt); this.coat.step(dt);
  }
  get gone() { return this.blood.fade.value; } set gone(k: number) { this.blood.fade.value = this.coat.fade.value = k; if (k < 0.7) this.shield.visible = this.weapon.visible = false; }
}
