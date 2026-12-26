// Ein Kämpfer: Mann + Ausrüstung + Fußarbeit. Bekommt Spuren mit Zielwerten und macht daraus in jedem Bild eine Haltung.
import * as THREE from 'three';
import { clamp, Man, newPose, smooth, type Clips } from './man.ts';
import { readGait, stride, type Gait } from './gait.ts';
import { OWN, ROLE, type Arms, type Blade, type Lance, type Wall, type Who } from './cast.ts';
import { BLADES, gear, HEX, PILUM, SCUTUM, SPEAR, type Mats } from './gear.ts';
import { Spring, Tracks } from './tracks.ts';
import { bloodSkin, type BloodSkin } from './blood.ts';
import { Cape, CAPES } from './cape.ts';
import { dress, scar, type Scar, type ScarKind } from './scars.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const E = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
export type Place = (t: number) => { at: THREE.Vector3; yaw: number };
export type Weapon = 'spear' | 'stub' | 'blade' | 'none';
interface Foot { at: THREE.Vector3; yaw: number; from: THREE.Vector3; to: THREE.Vector3; yaw0: number; yaw1: number; t: number; dur: number; air: boolean }
export interface Prop { o: THREE.Object3D; p: THREE.Vector3; v: THREE.Vector3; w: THREE.Vector3; flat: 'rod' | 'plate'; half: number; rest: boolean; landed?: boolean; /** wird gleich aufgehoben, also liegen lassen */ keep?: boolean }

export class Fighter {
  readonly root = new THREE.Group(); readonly pose = newPose();
  tracks = new Tracks({}); weapon: Weapon = 'spear';
  readonly pos = V(); yaw = 0; private vel = V(); private feet!: [Foot, Foot]; private phase = Math.random() * 9; steps = 0;
  /** Was er gerade führt; kann erbeutet sein. */ spear!: Shaft; blade!: THREE.Group; shield!: THREE.Group; /** Zweite Klinge in der linken Hand. */ off: THREE.Group | null = null; kind!: { blade: Blade; wall: Wall; lance: Lance; off: Blade | null }; private store = { blade: new Map<Blade, THREE.Group>(), off: new Map<Blade, THREE.Group>(), wall: new Map<Wall, THREE.Group>(), lance: new Map<Lance, Shaft>() }; readonly sheath: THREE.Group; private skins: { blade: Mats; off: Mats; wall: Mats };
  readonly length = { spear: 1, stub: 0.40, blade: 0.6, none: 0 }; /** Treffpunkt der linken Klinge */ targetL: (() => THREE.Vector3) | null = null; reachL = 0.4; readonly offBlood = { value: 0 };
  readonly jolt = { chest: new Spring(120, 11), twist: new Spring(130, 12), hip: new Spring(90, 12), shieldZ: new Spring(210, 15), shieldYaw: new Spring(150, 11), shieldPitch: new Spring(170, 12), hand: new Spring(180, 14), head: new Spring(140, 12) };
  shieldHeld = true; dead = 0; press = 0;
  /** Abstand vom Griff bis zum Treffpunkt auf der Waffe */ reach = 1; /** Ziel des Fußes bei Tritt und Stampfer */ kickAt: ((up: number, ahead: number) => THREE.Vector3) | null = null;
  private dodge = V(); /** Höhe über dem Boden, wenn es ihn durch die Luft schleudert. */ lift = 0; private impaled: { o: THREE.Object3D; bone: number; p: THREE.Vector3; q: THREE.Quaternion }[] = []; private run = 0; private sprint: Gait; private runW = 0;
  readonly blood: BloodSkin; readonly bladeBlood = { value: 0 }; readonly shieldBlood = { value: 0 }; private hipY = 1; private gone = 1;
  /** Punkt in der Welt, auf den die Waffenspitze gezogen wird, solange `lock` > 0. */
  target: ((u: number, v: number, depth: number) => THREE.Vector3) | null = null;
  readonly man: Man; readonly clips: Clips; private mats: Mats; scars: Scar[] = [];
  readonly who: Who; private cape: Cape | null = null;
  constructor(man: Man, m: Mats, clips: Clips, who: Who) {
    const role = ROLE[who]; this.who = who;
    const steel = BLADES[role.blade]; this.man = man; this.clips = clips; this.mats = m; this.poled = !!role.pole;
    this.root.add(man.group); this.blood = bloodSkin(man.mesh.material as THREE.MeshStandardMaterial);
    this.skins = { blade: bladeMats(m, this.bladeBlood), off: bladeMats(m, this.offBlood), wall: shieldMats(m, this.shieldBlood) }; this.sheath = steel.sheath ? steel.sheath(m) : new THREE.Group();
    if (CAPES[who]) this.cape = new Cape(man, who); man.group.add(this.sheath); this.sprint = readGait(man, clips, 'sprint', 1.6, 4); this.reset();
  }
  reset() {
    this.gearUp({ weapon: 'spear', shield: true }); this.weapon = 'spear'; this.shieldHeld = true; this.dead = 0; this.fade(1); this.blood.reset(); this.bladeBlood.value = this.shieldBlood.value = 0; this.target = null; this.kickAt = null; for (const k of this.impaled) if (k.o.userData.arrow) k.o.removeFromParent(); this.impaled = []; this.lift = 0; this.press = 0; this.dodge.set(0, 0, 0); this.run = this.runW = 0; this.reach = this.length.spear; this.deathClip = null; this.steps = 0; this.aimed = [null, null]; this.held = [null, null];
    for (const s of Object.values(this.jolt)) s.x = s.v = 0; this.man.forget(); this.cape?.forget();
    this.targetL = null; this.offBlood.value = 0; this.spear.whole.visible = true; for (const g of [this.spear.head, this.spear.shaft]) g.removeFromParent();
    this.shield.scale.setScalar(1); this.blade.scale.setScalar(1); this.wear([]); this.stuck.length = 0;
    this.feet = [0, 1].map(() => ({ at: V(), yaw: 0, from: V(), to: V(), yaw0: 0, yaw1: 0, t: 1, dur: 0.3, air: false })) as [Foot, Foot]; this.vel.set(0, 0, 0); this.started = false;
  }
  /** Trägt links ein Feldzeichen statt eines Schildes. */ readonly poled: boolean; /** Halbe Höhe des Schildes. */ get half() { return this.kind.wall === 'scutum' ? SCUTUM.h : HEX.h; }
  /** Was gerade im Schild steckt und noch heraushängt. */
  stuck: { o: THREE.Object3D; kind: ScarKind }[] = [];
  /** Narben im Schild, aus früheren Kämpfen oder von eben. */
  wear(l: Scar[]) { this.scars = [...l]; dress(this.shield, this.scars, this.mats); }
  mark(kind: ScarKind, tip: THREE.Vector3, dir: THREE.Vector3) { this.wear([...this.scars, scar(this.shield, kind, tip, dir)]); }
  /** Mit weniger als der vollen Ausrüstung antreten. */
  equip(a: Arms) { this.gearUp(a); const { weapon, shield } = a; if (weapon === 'blade') { this.spear.whole.removeFromParent(); this.weapon = 'blade'; this.reach = this.length.blade; } if (!shield) { this.shield.removeFromParent(); this.shieldHeld = false; } }
  /** Genau diese Stücke in die Hand: die eigenen oder erbeutete. */
  private gearUp(a: Arms) {
    const S = this.store, role = ROLE[this.who], k = (this.kind = { blade: a.blade ?? role.blade, wall: a.wall ?? OWN[role.side].wall, lance: a.lance ?? OWN[role.side].lance, off: a.off ?? null }), get = <K, T>(m: Map<K, T>, key: K, make: () => T) => { let v = m.get(key); if (!v) m.set(key, (v = make())); return v; };
    for (const m of [S.blade, S.off, S.wall]) for (const o of m.values()) o.removeFromParent(); for (const l of S.lance.values()) for (const o of Object.values(l)) o.removeFromParent();
    this.blade = get(S.blade, k.blade, () => BLADES[k.blade].make(this.skins.blade)); this.shield = get(S.wall, k.wall, () => (k.wall === 'scutum' ? gear.scutum : gear.hex)(this.skins.wall)); this.spear = get(S.lance, k.lance, () => { const make = k.lance === 'pilum' ? gear.pilum : gear.spear; return { whole: make(this.mats, 'whole'), head: make(this.mats, 'head'), shaft: make(this.mats, 'shaft') }; }); this.off = k.off ? get(S.off, k.off, () => BLADES[k.off!].make(this.skins.off)) : null;
    this.length.spear = (k.lance === 'pilum' ? PILUM : SPEAR).tip; this.length.blade = BLADES[k.blade].tip; this.sheath.visible = k.blade === role.blade; this.man.group.add(this.spear.whole, this.blade, this.shield); if (this.off) this.man.group.add(this.off);
  }
  /** Beute aufheben: zweite Klinge, fremder Schild samt dem, was darin steckt, oder ein Speer. */
  takeOff(b: Blade) { let o = this.store.off.get(b); if (!o) this.store.off.set(b, (o = BLADES[b].make(this.skins.off))); this.off = o; this.kind.off = b; this.offBlood.value = 0.7; this.man.group.add(o); }
  takeWall(w: Wall, scars: Scar[]) { let o = this.store.wall.get(w); if (!o) this.store.wall.set(w, (o = (w === 'scutum' ? gear.scutum : gear.hex)(this.skins.wall))); this.shield = o; this.kind.wall = w; this.shieldHeld = true; this.stuck.length = 0; this.man.group.add(o); this.wear(scars); }
  takeSpear(l: Lance) { let o = this.store.lance.get(l); if (!o || o.whole.parent) { const make = l === 'pilum' ? gear.pilum : gear.spear; o = { whole: make(this.mats, 'whole'), head: make(this.mats, 'head'), shaft: make(this.mats, 'shaft') }; this.store.lance.set(l, o); } this.spear = o; this.kind.lance = l; this.length.spear = (l === 'pilum' ? PILUM : SPEAR).tip; this.man.group.add(o.whole); this.weapon = 'spear'; }
  /** Was er jetzt trägt, zum Merken. */
  get holding(): Arms { return { weapon: this.weapon === 'spear' ? 'spear' : 'blade', shield: this.shieldHeld, ...this.kind }; }
  /** Stechen kann man mit allem außer der Axt. */
  get stabs() { return this.kind.blade !== 'axe'; } get bite() { return this.kind.blade === 'axe' ? 0.90 : 0; } get offTip() { return this.kind.off ? BLADES[this.kind.off].tip : 0; }
  private onGround = [true, true]; private started = false; private place: Place = () => ({ at: V(), yaw: 0 });
  fade(k: number) { this.gone = k; this.blood.fade.value = k; this.root.visible = k > 0.01; }
  get visible() { return this.gone; }
  private want(n: 0 | 1, t: number) { // wo der Fuß zum Zeitpunkt t stehen möchte; die Wege stehen fest, also darf er vorausschauen
    const w = this.place(t), k = this.tracks, st = k.get('stride', t), wd = k.get('width', t), hip = k.get('hips', t), s = n ? -1 : 1, z = n ? -st * 0.52 : st * 0.48, y = w.yaw + k.get('turn', t) + hip * 0.4;
    return { at: V(s * wd * 0.5, 0, z).applyAxisAngle(UP, y).add(w.at), yaw: y + (n ? -0.55 - st * 0.25 : 0.10) };
  }
  private stepFeet(t: number, dt: number) {
    const speed = Math.hypot(this.vel.x, this.vel.z), lift = 0.05 + Math.min(0.09, speed * 0.05);
    if (!this.started) { for (const n of [0, 1] as const) { const w = this.want(n, t), f = this.feet[n]; f.at.copy(w.at); f.yaw = w.yaw; f.air = false; } this.started = true; }
    let landed = false; for (const f of this.feet) if (!f.air) f.at.y *= Math.exp(-dt * 16);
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
    const ahead = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw); const runTo = this.dead ? 0 : smooth(1.9, 2.8, ahead); this.runW = dt > 0 ? clamp(runTo, this.runW - dt * 6.5, this.runW + dt * 6.5) : runTo; // An- und Auslaufen braucht einen Moment
    this.run = (this.run + (dt * Math.max(0, ahead)) / this.sprint.span) % 1;
    const rise = Math.max(0, g('rise')) + this.lift; let landed = this.dead < 0.5 && this.runW < 0.5 && g('kick') < 0.1 && rise < 0.02 ? this.stepFeet(t, dt) : false; man.group.position.set(at.x, rise, at.z); man.group.rotation.y = this.yaw; man.group.updateMatrixWorld();
    const inv = man.group.matrixWorld.clone().invert(), toLocal = (q: THREE.Vector3) => q.clone().applyMatrix4(inv), br = Math.sin(t * 2.6 + this.phase), sway = Math.sin(t * 1.1 + this.phase * 2), sway2 = Math.sin(t * 0.83 + this.phase);
    // Füße
    this.feet.forEach((f, n) => { const q = toLocal(f.at), u = clamp(f.t), lx = f.air ? (u < 0.55 ? 0.55 * Math.sin(Math.PI * Math.min(1, u / 0.55)) : -0.28 * Math.sin(Math.PI * ((u - 0.55) / 0.45))) : 0, back = q.z < -0.18 && !f.air ? clamp((-q.z - 0.18) * 1.5, 0, 0.5) : 0, pitch = lx + back; // hinterer Fuß steht auf dem Ballen
      const fq = E(pitch, f.yaw - this.yaw, 0), ank = man.rest[man.i[n ? 'foR' : 'foL']].y; p.foot[n].set(0, ank, -0.0).add(V(0, 0, 0)); const ball = V(0, 0.02, 0.125); // um den Ballen kippen
      p.foot[n].sub(ball).applyQuaternion(E(Math.max(0, pitch), 0, 0)).add(ball).applyQuaternion(E(0, f.yaw - this.yaw, 0)).add(q); p.footQ[n].copy(fq); p.toe[n] = Math.max(0, pitch) * 0.85; });
    for (const f of p.foot) { const r = Math.hypot(f.x, f.z), m = 0.62; if (r > m) { const q = (m + 0.2 * (1 - Math.exp(-(r - m) / 0.2))) / r; f.x *= q; f.z *= q; } } // kein Schritt länger als ein Bein
    // Rennen: Beine aus dem Laufzyklus
    let runHip = 0; if (this.runW > 0.01) { runHip = stride(this.sprint, this.run, this.runW, p);
      for (const n of [0, 1] as const) { const q = this.feet[n], f = p.foot[n], down = f.y < 0.15; if (this.runW <= 0.5) continue; if (down && !this.onGround[n]) landed = true; this.onGround[n] = down; // im Lauf führt der Zyklus, der Fuß merkt sich nur, wo er gerade ist
        if (this.runW < 0.999) continue; q.air = false; q.t = 1; const lift = Math.max(0, f.y - man.rest[man.i[n ? 'foR' : 'foL']].y); q.at.copy(f).setY(0).applyMatrix4(man.group.matrixWorld).setY(lift); q.yaw = this.yaw + (n ? -0.3 : 0.1); } }
    // Im Sprung: Beine angezogen, gelandet wird dort, wo der Mann hinschaut
    if (rise > 0.02) { const w = smooth(0.02, 0.22, rise), ank = man.rest[man.i.foL].y; p.foot[0].lerp(V(0.13, ank + 0.24, 0.24), w); p.foot[1].lerp(V(-0.14, ank + 0.30, -0.34), w); p.footQ[0].slerp(E(0.35, 0.1, 0), w); p.footQ[1].slerp(E(1.05, -0.2, 0), w); for (const n of [0, 1] as const) { const q = this.want(n, t), f = this.feet[n]; f.at.copy(q.at); f.yaw = q.yaw; f.air = false; f.t = 1; } }
    // Tritt oder Stampfer mit dem rechten Fuß
    const kick = clamp(g('kick')); if (kick > 0 && this.kickAt) { const T = toLocal(this.kickAt(g('ky'), g('kz'))), flat = g('kz') === 0 && T.y < 0.8 && Math.abs(g('ky')) > 0.01 || T.y < 0.62, e = kick * kick * (3 - 2 * kick); if (!flat) T.add(V(0, 0.03, -0.12)); else T.y += 0.10; T.z = Math.min(T.z, 1.0); p.foot[1].lerp(T, e); p.footQ[1].slerp(E(flat ? 0.05 : -1.15, 0, 0), e); p.toe[1] *= 1 - e; const W = this.want(1, t), b = this.feet[1], c = 1 - Math.exp(-dt * 16); b.at.lerp(W.at, c); b.yaw += (W.yaw - b.yaw) * c; b.air = false; b.t = 1; }
    // Rumpf: Hüfte führt, Brust folgt, Arme zuletzt
    const onOne = smooth(0, 0.4, kick), sp = Math.hypot(this.vel.x, this.vel.z), hipZ = g('lean', 0.03) * 0.16 + ((p.foot[0].z + p.foot[1].z) * 0.30 * (1 - this.runW) * (1 - onOne) + (p.foot[0].z * 0.6 + 0.10 + 0.12 * kick) * onOne) - this.press * 0.4, hipX = ((p.foot[0].x + p.foot[1].x) * 0.30 * (1 - onOne) + p.foot[0].x * 0.75 * onOne) + g('side') * 0.12 + sway * 0.008;
    let hy = man.rest[0].y - g('crouch', 0.05) - 0.015 + br * 0.003; const leg = man.leg * 0.997; for (const n of kick > 0.3 ? [0] : [0, 1]) { const f = p.foot[n], dx = f.x - hipX - (n ? -0.1 : 0.1), dz = f.z - hipZ, m = Math.sqrt(Math.max(0.1, leg * leg - dx * dx - dz * dz)) + f.y + man.seat; hy = Math.min(hy, m); } if (this.runW > 0) hy += (runHip - hy) * this.runW;
    this.hipY += (hy - this.hipY) * (dt > 0 ? 1 - Math.exp(-dt * 26) : 1);
    p.hip.set(hipX, this.hipY, hipZ + j.hip.x); const tw = g('twist', 0.02) + j.twist.x, hp = g('hips', 0.05), ln = g('lean', 0.02) - j.chest.x + br * 0.008, sd = g('side');
    p.hipQ.copy(E(ln * 0.32, hp + Math.sin(t * 7) * 0.0 * sp, -sd * 0.3)); p.chestQ.copy(E(ln + 0.02, tw + sway2 * 0.02, -sd * 0.8 + sway * 0.008));
    // Kopf schaut den Gegner an
    const hc = man.rest[man.i.head], eye = toLocal(foe), d = eye.sub(V(p.hip.x, this.hipY + hc.y - man.rest[0].y, p.hip.z + 0.1 * ln)), hyaw = clamp(Math.atan2(d.x, d.z), -1.1, 1.1), hp2 = clamp(-Math.atan2(d.y - 0.05, Math.hypot(d.x, d.z)), -0.5, 0.6);
    p.headQ.copy(E(hp2 + g('nod') + ln * 0.15 - j.head.x, clamp(hyaw, tw - 1.0, tw + 1.0) + j.head.x * 0.5, g('tilt') + sway * 0.015));
    // Schild
    const L = p.hold[0]; const sq = E(g('spitch') + j.shieldPitch.x, g('syaw') + j.shieldYaw.x, g('sroll')); L.at.set(g('sx') + sway2 * 0.006, g('sy') + br * 0.006 + (this.hipY - 0.88) * 0.5, g('sz') + j.shieldZ.x + p.hip.z * 0.5 - this.press); const base = L.at.clone(); L.at.add(V(this.dodge.x, -this.dodge.y, this.dodge.z).applyQuaternion(sq)); L.dir.set(-1, 0, 0).applyQuaternion(sq); L.elbow.set(g('lx'), g('ly'), g('lz')); L.grip = g('gripL'); if (this.off) { L.dir.set(g('qx'), g('qy') + br * 0.012, g('qz')).normalize(); const l = clamp(g('lockL')); if (l > 0 && this.targetL) L.at.lerp(toLocal(this.targetL()).addScaledVector(L.dir, -this.reachL), l); }
    // Waffenhand
    const R = p.hold[1], len = this.weapon === 'stub' ? this.reach : Math.min(this.reach, this.length[this.weapon] || this.reach); // bricht der Speer mitten im Stoß, führt die Hand die Bewegung zu Ende
    R.at.set(g('hx') + sway * 0.006, g('hy') + br * 0.008 + (this.hipY - 0.88) * 0.6, g('hz') - j.hand.x + p.hip.z * 0.6); R.dir.set(g('dx'), g('dy') + br * 0.012, g('dz')).normalize(); R.elbow.set(g('ex'), g('ey'), g('ez')); R.over = g('over') > 0.5 ? 1 : 0; R.grip = g('gripR');
    this.swing(0, R.dir, dt, 1); if (this.off) this.swing(1, L.dir, dt, -1);
    const lock = clamp(g('lock')); if (lock > 0 && this.target) { const T = toLocal(this.target(g('u'), g('v'), g('depth'))), dir = T.clone().sub(R.at).normalize(); if (g('cut') > 0.5) R.at.lerp(T.addScaledVector(R.dir, -len), lock); else { const H = T.clone().addScaledVector(dir, -len); R.at.lerp(H, lock); R.dir.lerp(dir, Math.min(1, lock * 1.4)).normalize(); } }
    this.reachOut(0, R.at, dt, lock > 0.6 ? 24 : 13); if (this.off || !this.shieldHeld) this.reachOut(1, L.at, dt, this.off ? 20 : 11);
    man.solve(p, dt);
    if (lock > 0.3 && this.target) { const got = V(), gq = new THREE.Quaternion(); man.held(1, R.over > 0.5, got, gq); const miss = R.at.clone().sub(got).multiplyScalar(smooth(0.3, 0.9, lock)), m = miss.length(); if (m > 0.004) { miss.multiplyScalar(Math.min(1, 0.2 / m)); p.hip.add(V(miss.x * 0.8, miss.y * 0.25, miss.z)); p.chestQ.multiply(E(Math.min(0.2, m * 0.8), 0, 0)); man.solve(p, dt); } }
    if (this.shieldHeld && !this.dead) this.clearShield(base, sq, R.at, R.dir, dt); else this.dodge.set(0, 0, 0);
    const fall = clamp(g('fall')); if (fall > 0 && this.deathClip) { const c = this.deathClip; man.clip(this.clips, c.name, g('fallT'), fall, V(0, 0, 0).add(c.shift), E(0, c.turn, 0)); this.ground(); }
    man.finish([p.hold[0].grip * (this.shieldHeld || this.off ? 1 : 0.35), p.hold[1].grip * (this.weapon === 'none' ? 0.35 : 1)], dt);
    // Ausrüstung an die Hände
    const a = V(), q = new THREE.Quaternion();
    if (this.shieldHeld) { man.held(0, false, a, q); this.shield.position.copy(a); this.shield.quaternion.copy(sq); if (fall > 0) this.shield.quaternion.slerp(q.multiply(HAND_TO_SHIELD), smooth(0, 0.35, fall)); }
    if (this.off && this.off.parent === man.group) { man.held(0, false, a, q); this.off.position.copy(a); const y = p.hold[0].dir.clone(), z = V(0, 0, 1).applyQuaternion(q); z.addScaledVector(y, -z.dot(y)).normalize(); this.off.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); if (fall > 0) this.off.quaternion.slerp(q, smooth(0, 0.35, fall)); }
    const w = this.weapon === 'blade' ? this.blade : this.weapon === 'spear' ? this.spear.whole : this.weapon === 'stub' ? this.spear.shaft : null;
    if (w) { man.held(1, R.over > 0.5, a, q); w.position.copy(a); { const y = R.dir.clone(), z = V(0, 0, 1).applyQuaternion(q); z.addScaledVector(y, -z.dot(y)).normalize(); w.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); if (fall > 0) w.quaternion.slerp(q, smooth(0, 0.35, fall)); } }
    for (const k of this.impaled) { k.o.position.copy(k.p).applyQuaternion(man.q[k.bone]).add(man.pos[k.bone]); k.o.quaternion.copy(man.q[k.bone]).multiply(k.q); }
    const pq = man.q[man.i.pelvis], hang = man.kind === 'roman' ? { p: V(-0.205, 0.985, 0.045), q: E(0.16, 0, 0.09) } : this.kind.blade === 'sax' ? { p: V(0.085, 1.045, 0.165), q: SAX_HANG.clone() } : this.kind.blade === 'axe' ? { p: V(0.12, 0.72, 0.16), q: E(0.10, 0, -0.12) } : { p: V(-0.15, 1.075, 0.15), q: E(0.05, 0, -Math.PI / 2 - 0.10) };
    man.point('pelvis', hang.p, this.sheath.position); this.sheath.quaternion.copy(pq).multiply(hang.q); if (man.kind === 'german') this.sheath.quaternion.multiply(E(0, Math.PI / 2, 0));
    if (this.weapon !== 'blade' && this.blade.parent === man.group) { const off = V(0, man.kind === 'roman' ? 0.0 : 0.0, 0).applyQuaternion(this.sheath.quaternion); this.blade.quaternion.copy(this.sheath.quaternion).multiply(man.kind === 'roman' ? E(0, 0, Math.PI) : new THREE.Quaternion()); this.blade.position.copy(this.sheath.position).add(off); if (man.kind === 'roman') this.blade.position.add(V(0, 0.14, 0).applyQuaternion(this.sheath.quaternion)); }
    man.group.updateMatrixWorld(true); this.cape?.update(dt, this.gone);
    return landed;
  }
  private aimed: (THREE.Vector3 | null)[] = [null, null]; private held: (THREE.Vector3 | null)[] = [null, null];
  /** Eine Hand ist schnell, aber nicht beliebig: höchstens `most` Meter pro Sekunde. */
  private reachOut(n: 0 | 1, at: THREE.Vector3, dt: number, most: number) { const was = this.held[n]; if (!was || dt <= 0) { this.held[n] = at.clone(); return; } const d = at.clone().sub(was), L = d.length(); if (L > most * dt) at.copy(was).addScaledVector(d, (most * dt) / L); was.copy(at); }
  /** Eine Klinge schwingt auf einem Bogen, sie klappt nie von einem Bild aufs andere um. Zwischen Gegenrichtungen geht der Weg über oben. */
  private swing(n: 0 | 1, want: THREE.Vector3, dt: number, side: number) {
    const was = this.aimed[n]; if (!was || dt <= 0) { this.aimed[n] = want.clone(); return; } const a = was.angleTo(want), most = 27 * dt; if (a > most) { const ax = was.clone().cross(want); if (a > 2.5) ax.lerp(V(want.z >= was.z ? 1 : -1, 0, 0.25 * side), smooth(2.5, 3.0, a)); if (ax.lengthSq() < 1e-6) ax.set(1, 0, 0); want.copy(was).applyAxisAngle(ax.normalize(), most); } was.copy(want);
  }
  /** Eigener Arm, Waffe und Knie gehen nie durch den eigenen Schild: er weicht zur Seite, nach unten oder nach vorn aus. */
  private clearShield(at: THREE.Vector3, q: THREE.Quaternion, grip: THREE.Vector3, dir: THREE.Vector3, dt: number) {
    const m = this.man, roman = this.kind.wall === 'scutum', w = roman ? SCUTUM.w : HEX.w, h = roman ? SCUTUM.h : HEX.h, inv = q.clone().invert(), loc = (p: THREE.Vector3) => p.clone().sub(at).applyQuaternion(inv), face = (x: number) => (roman ? 0.07 - 0.12 * (x / w) ** 2 : 0.045 - 0.35 * x * x), wide = (y: number) => (roman ? w : w * (0.44 + 0.56 * Math.max(0, 1 - Math.abs(y) / h)));
    const pts = [m.pos[m.i.loR], m.pos[m.i.loR].clone().lerp(m.pos[m.i.handR], 0.5), m.pos[m.i.handR], grip], L = this.length[this.weapon]; for (let s = 0.12; s < L; s += 0.14) pts.push(grip.clone().addScaledVector(dir, s)); const need = V(); let prev = loc(pts[0]), pf = prev.z - face(prev.x);
    for (let k = 1; k < pts.length; k++) { const c = loc(pts[k]), f = c.z - face(clamp(c.x, -w, w)); if (pf < 0 !== f < 0) { const u = pf / (pf - f), x = prev.x + (c.x - prev.x) * u, y = prev.y + (c.y - prev.y) * u, ww = wide(y); if (Math.abs(x) < ww + 0.02 && Math.abs(y) < h + 0.02) { const dx = x + ww + 0.05, dy = h - y + 0.05; if (dx < dy * 1.4) need.x = Math.max(need.x, dx); else need.y = Math.max(need.y, dy); } } prev = c; pf = f; }
    const knee = loc(m.pos[m.i.caL]); if (Math.abs(knee.x) < w && Math.abs(knee.y) < h) need.z = clamp(knee.z + 0.085 - face(knee.x), 0, 0.22);
    need.x = Math.min(need.x, 0.42); need.y = Math.min(need.y, 0.45); for (const k of ['x', 'y', 'z'] as const) this.dodge[k] += (need[k] - this.dodge[k]) * (dt > 0 ? 1 - Math.exp(-dt * (need[k] > this.dodge[k] ? 34 : 8)) : 1);
  }
  /** Ein geworfener Speer steckt im Körper und fällt mit. */
  impale(o: THREE.Object3D, bone: string, depth: number, dir: THREE.Vector3) { o.position.addScaledVector(dir, depth); o.updateMatrixWorld(true); this.man.group.attach(o); const b = this.man.i[bone], q = this.man.q[b].clone().invert(); this.impaled.push({ o, bone: b, p: o.position.clone().sub(this.man.pos[b]).applyQuaternion(q), q: q.multiply(o.quaternion) }); }
  deathClip: { name: string; turn: number; shift: THREE.Vector3 } | null = null;
  /** Beim Fallen darf nichts unter die Platten geraten. */
  private ground() { const m = this.man; let low = 0; for (const b of ['handL', 'handR', 'loL', 'loR', 'caL', 'caR', 'foL', 'foR', 'head', 'spine3', 'pelvis', 'spine1']) { const r = b === 'head' ? 0.13 : b.startsWith('spine') || b === 'pelvis' ? 0.135 : b.startsWith('fo') || b.startsWith('hand') ? 0.045 : 0.065; low = Math.min(low, m.pos[m.i[b]].y - r); } if (low < 0) for (const p of m.pos) p.y -= low; }
  /** Wo der Griff der Klinge steckt (zum Ziehen), im Raum des Mannes. */
  hilt() { return this.blade.position.clone(); }
  tipWorld() { const w = this.weapon === 'blade' ? this.blade : this.weapon === 'stub' ? this.spear.shaft : this.spear.whole; return V(0, this.length[this.weapon], 0).applyMatrix4(w.matrixWorld); }
  /** Punkt auf der Waffe, der treffen soll. */
  contact() { const w = this.weapon === 'blade' ? this.blade : this.weapon === 'stub' ? this.spear.shaft : this.spear.whole; return V(0, Math.min(this.reach, this.length[this.weapon] || this.reach), 0).applyMatrix4(w.matrixWorld); }
  /** Punkt auf der Schildfläche: u, v in −1..1; depth > 0 steckt drin. */
  shieldPoint(u: number, v: number, depth: number) { const r = this.kind.wall === 'scutum', s = r ? SCUTUM : HEX, x = u * s.w, bow = r ? 0.125 * u * u * 0.95 : x * x * 0.35; return V(x, v * s.h, (r ? 0.08 : 0.055) - bow - depth).applyMatrix4(this.shield.matrixWorld); }
  bodyPoint(bone: string, rest: THREE.Vector3) { return this.man.point(bone, rest).applyMatrix4(this.man.group.matrixWorld); }
}
/** So hängt das germanische Schwert an der linken Hüfte: Griff nach vorn, Spitze nach hinten unten. */
export const SAX_DIR = V(0.42, -0.56, -0.71).normalize(); const SAX_HANG = new THREE.Quaternion().setFromUnitVectors(UP, SAX_DIR);
interface Shaft { whole: THREE.Group; head: THREE.Group; shaft: THREE.Group }
const HAND_TO_SHIELD = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(-1, 0, 0), V(0, 0, 1))).invert();
function tint(m: THREE.MeshStandardMaterial, amount: { value: number }, body: string) { const c = m.clone(); c.customProgramCacheKey = () => body; c.onBeforeCompile = (s) => { s.uniforms.uRed = amount; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; uniform float uRed; float hh(vec3 p){ return fract(sin(dot(floor(p), vec3(12.98,78.23,37.71))) * 43758.5); } float sn(vec3 p){ vec3 f = fract(p); f = f*f*(3.-2.*f); float a = mix(mix(mix(hh(p),hh(p+vec3(1,0,0)),f.x),mix(hh(p+vec3(0,1,0)),hh(p+vec3(1,1,0)),f.x),f.y),mix(mix(hh(p+vec3(0,0,1)),hh(p+vec3(1,0,1)),f.x),mix(hh(p+vec3(0,1,1)),hh(p+vec3(1,1,1)),f.x),f.y),f.z); return a; } float red;').replace('#include <map_fragment>', `#include <map_fragment>\n${body}\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13,.008,.006), red * .94);`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - red; roughnessFactor = mix(roughnessFactor, .22, red);'); }; return c; }
const bladeMats = (m: Mats, a: { value: number }): Mats => ({ dull: m.dull, metal: tint(m.metal, a, 'red = smoothstep(.0, .12, vL.y - mix(.75, .10, uRed) + (sn(vL * vec3(90., 26., 90.)) - .5) * .22) * step(.001, uRed) * step(.08, vL.y);') });
const shieldMats = (m: Mats, a: { value: number }): Mats => { const b = 'red = step(.001, uRed) * smoothstep(.80 - uRed * .10, .83 - uRed * .10, sn(vL * vec3(38., 24., 38.)) * .62 + sn(vL * vec3(13., 9., 13.) + 4.) * .42);'; return { dull: tint(m.dull, a, b), metal: tint(m.metal, a, b) }; };
