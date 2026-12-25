// Ein einzelner Mann in einer Szene auf dem Brett: dieselbe bewegliche Fassung wie im Zweikampf, aber frei geführt.
// Er vertritt den Soldaten, solange die Szene läuft; Blut und Pfeile im Schild nimmt der danach mit.
import * as THREE from 'three';
import { guardOf, READY, type Pose, type Style } from './book.ts';
import type { Arms } from './cast.ts';
import type { Fighter } from './fighter.ts';
import type { World } from './fight.ts';
import type { ScarKind } from './scars.ts';
import { Tracks } from './tracks.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export class Actor {
  t = 0; readonly F: Fighter; readonly T: Tracks; readonly style: Style; weapon: 'spear' | 'blade'; shield: boolean; /** Schaut dorthin und dreht sich mit. */ see: THREE.Vector3; private yaw: number; private w: World; private jobs: { t: number; f: () => void }[] = []; gone = 1; turnRate = 12; private bits: { bone: string; at: THREE.Vector3; next: number }[] = [];
  constructor(F: Fighter, w: World, at: THREE.Vector3, yaw: number, arms: Arms) {
    this.F = F; this.w = w; this.yaw = yaw; this.weapon = arms.weapon; this.shield = arms.shield; const roman = F.man.kind === 'roman', r = () => Math.random() - 0.5; this.style = { roman, over: false, high: Math.random() < 0.4, stride: r() * 0.08, shield: r() * 0.06, hand: r() * 0.06, deep: r() * 0.05 };
    F.reset(); F.equip(arms.weapon, arms.shield); F.root.visible = true; this.see = at.clone().add(V(Math.sin(yaw) * 4, 1.3, Math.cos(yaw) * 4)); this.T = F.tracks = new Tracks({ ...READY(this.style), ...(arms.weapon === 'blade' ? { hx: -0.33, hy: 0.86, hz: 0.10, dx: 0.06, dy: -0.42, dz: 0.9 } : {}), adv: at.x, lat: at.z }); this.update(0); this.update(0);
  }
  get at() { return this.F.pos; }
  get guard(): Pose { return guardOf(this.weapon, this.shield, this.style, 0); }
  /** In `s` Sekunden: Haltung einnehmen. */
  pose(s: number, p: Pose, snap = false) { this.T.key(this.t + s, p, snap); return this; }
  /** Ab sofort neu planen. */
  now() { this.T.cut(this.t); return this; }
  after(s: number, f: () => void) { this.jobs.push({ t: this.t + s, f }); }
  /** Geradewegs dorthin; gibt die Dauer zurück. */
  run(to: THREE.Vector3, speed: number): number { const x = this.T.get('adv', this.t), z = this.T.get('lat', this.t), L = Math.hypot(to.x - x, to.z - z), s = Math.max(0.12, L / speed); this.T.cut(this.t, 'adv', 'lat'); this.T.key(this.t + s, { adv: to.x, lat: to.z }); return s; }
  /** Deckung hoch und dagegenstemmen. */
  brace(s = 0.18, high = 0) { const g = this.guard; this.now().pose(s, { ...g, crouch: 0.20, lean: 0.26, stride: 0.64, nod: 0.12, ...(this.shield ? { sy: g.sy! + 0.10 + high * 0.14, sz: 0.50, spitch: -0.10 - high * 0.45, syaw: 0 } : { hx: -0.22, hy: 1.35, hz: 0.36, dx: 0.8, dy: 0.5, dz: 0.2 }) }); return this; }
  /** Pfeil im Schild. */
  catch(kind: ScarKind, tip: THREE.Vector3, dir: THREE.Vector3, power = 1) { this.F.mark(kind, tip.clone().addScaledVector(dir, 0.06), dir); const J = this.F.jolt; J.shieldZ.v -= 1.2 * power; J.shieldPitch.v += (Math.random() - 0.5) * 4 * power; J.shieldYaw.v += (Math.random() - 0.5) * 5 * power; J.chest.v += 0.7 * power; this.w.sound('wood', 0.8 * power); this.w.chips(tip, dir.clone().negate().setY(0.5), 5, 'wood'); }
  /** Pfeil im Körper: er zuckt, blutet, bleibt aber stehen. */
  hurt(bone: string, rest: THREE.Vector3, o: THREE.Object3D, dir: THREE.Vector3) { o.userData.arrow = true; this.F.impale(o, bone, 0.09, dir); this.F.blood.add(rest, 0.07, 0.1); this.bits.push({ bone, at: rest, next: 0.3 }); const J = this.F.jolt; J.chest.v += 2.4; J.twist.v += (Math.random() - 0.5) * 8; J.hip.v -= 0.7; this.w.sound('flesh', 0.8); this.w.blood.spray(this.F.bodyPoint(bone, rest), dir.clone().negate().setY(0.4), 22, 1.4, 0.4); }
  /** Waffe und Schild fliegen ihm aus den Händen. */
  drop(v = V(), spread = 1, shield = true) { const F = this.F, r = () => (Math.random() - 0.5) * spread; if (F.weapon !== 'none') { const o = F.weapon === 'blade' ? F.blade : F.weapon === 'stub' ? F.spear.shaft : F.spear.whole; this.w.scene.attach(o); F.weapon = 'none'; this.w.props.push({ o, p: o.position, v: v.clone().multiplyScalar(0.7).add(V(r() * 2, 1 + Math.random(), r() * 2)), w: V(r() * 8, r() * 8, r() * 8), flat: 'rod', half: 0.6, rest: false }); } if (shield && F.shieldHeld) { this.w.scene.attach(F.shield); F.shieldHeld = false; this.shield = false; this.w.props.push({ o: F.shield, p: F.shield.position, v: v.clone().add(V(r() * 3, 1.6 + Math.random() * 1.5, r() * 3)), w: V(r() * 10, r() * 8, r() * 10), flat: 'plate', half: 0.5, rest: false }); } }
  /** Es reißt ihn von den Füßen: `far` Meter in Richtung `d`, bis zu `high` Meter hoch, dann liegt er. */
  fling(d: THREE.Vector3, far: number, high: number, from = 0, clip: 'deathD' | 'deathC' = 'deathD'): number {
    const T = this.T, t = this.t, dur = Math.max(0.42, Math.sqrt(far) * 0.36), x = T.get('adv', t), z = T.get('lat', t), slide = 0.18; T.cut(t); T.hold(t, 'fall', 'fallT', 'rise'); T.key(t + dur, { adv: x + d.x * far * (1 - slide), lat: z + d.z * far * (1 - slide) }).key(t + dur + 0.45, { adv: x + d.x * far, lat: z + d.z * far });
    this.arc = { t0: t, dur, high, from }; T.key(t + 0.10, { fall: 1 }).key(t + dur + 0.30, { fallT: 2.15 }); this.F.deathClip = { name: clip, turn: 0, shift: V() }; T.key(t + 0.001, { fallT: clip === 'deathC' ? 0.5 : 0.75 }); T.key(t + dur * 0.8, { fallT: 1.35 }).key(t + dur + 0.30, { fallT: clip === 'deathC' ? 2.4 : 2.15 }); this.after(0.12, () => { this.F.dead = 1; });
    this.after(dur, () => { this.w.sound('fall', 1.1); this.w.shake(0.8); }); this.after(dur + 0.42, () => { const p = this.F.bodyPoint('spine2', V(0, 1.2, 0)); this.w.blood.pool(p.x, p.z, 0.5); }); return dur;
  }
  private arc: { t0: number; dur: number; high: number; from: number } | null = null;
  /** Bricht zusammen, wo er steht. */
  fall(clip: 'deathA' | 'deathD' | 'deathC' | 'deathSpin', from?: number, quick = 1): number { const S = { deathA: [1.62, 4.55, 1.45, -0.24], deathD: [0.5, 2.15, 1.15, 0], deathC: [0.22, 2.4, 1.35, 0], deathSpin: [0.62, 3.2, 1.35, 0] } as const, [f0, f1, sp, sh] = S[clip], a0 = from ?? f0, len = (f1 - a0) / (sp * quick), T = this.T, t = this.t; T.cut(t); T.key(t + 0.001, { fall: 0, fallT: a0 }).key(t + 0.26, { fall: 1 }).key(t + len, { fallT: f1 }); this.F.deathClip = { name: clip, turn: 0, shift: V(0, 0, sh) }; this.after(0.2, () => { this.F.dead = 1; }); this.after(len * 0.6, () => { this.w.sound('fall', 1); const p = this.F.bodyPoint('spine2', V(0, 1.2, 0)); this.w.blood.pool(p.x, p.z, 0.5); }); return len; }
  bleed(bone: string, rest: THREE.Vector3, size: number, dir: THREE.Vector3, amount: number) { this.F.blood.add(rest, size, 0.2); this.w.sound('flesh', 1); this.w.blood.spray(this.F.bodyPoint(bone, rest), dir, amount, 2.4, 0.6); }
  update(dt: number) {
    this.t += dt; const due = this.jobs.filter((j) => j.t <= this.t); if (due.length) { this.jobs = this.jobs.filter((j) => j.t > this.t); for (const j of due) j.f(); }
    const F = this.F, T = this.T, p = V(T.get('adv', this.t), 0, T.get('lat', this.t)); if (!F.dead && !this.arc) this.yaw += turnTo(this.yaw, Math.atan2(this.see.x - p.x, this.see.z - p.z)) * (1 - Math.exp(-dt * this.turnRate));
    const yaw = this.yaw; F.lift = 0; if (this.arc) { const a = this.arc, u = Math.min(1, (this.t - a.t0) / a.dur); F.lift = Math.max(0, a.from * (1 - u * u) + 4 * a.high * u * (1 - u)); }
    if (F.update(this.t, dt, (at) => ({ at: V(T.get('adv', at), 0, T.get('lat', at)), yaw }), this.see)) this.w.sound('step', 0.5); F.blood.step(dt);
    if (!F.dead) for (const b of this.bits) { b.next -= dt; if (b.next < 0) { b.next = 0.3 + Math.random() * 0.3; this.w.blood.spray(F.bodyPoint(b.bone, b.at), V(0, -0.2, 0), 2, 0.3, 0.1); } }
  }
  /** Vorwärts in Weltrichtung. */
  get ahead() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); } get heading() { return this.yaw; }
  side(x: number) { return V(x, 0, 0).applyAxisAngle(UP, this.yaw); }
}
