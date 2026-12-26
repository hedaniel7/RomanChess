// Szenen auf dem Brett: was geschieht, wenn nicht zwei Mann zu Fuß die Klingen kreuzen. Reiter, Bogenschützen auf den Türmen, Blitze der Priester.
// Aufbau wie das Kampfbuch: jede Szene sagt, für welche Paarung sie taugt und wie oft sie vorkommen soll. Eine neue Idee ist ein neuer Eintrag in SCENES.
import * as THREE from 'three';
import { Actor } from './actor.ts';
import { ARCHER } from './archer.ts';
import { ATTACKS, BEATS } from './book.ts';
import type { Prop } from './fighter.ts';
import type { Field, Figure } from './field.ts';
import { Rider } from './mount.ts';
import { Soldier } from './soldier.ts';
import { HALF } from './stage.ts';
import type { Theater } from './theater.ts';
import { Tower } from './tower.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), any = (a: number, b: number) => a + Math.random() * (b - a), flat = (a: THREE.Vector3, b: THREE.Vector3) => b.clone().sub(a).setY(0);
type Kind = 'foot' | 'priest' | 'rider' | 'tower';
const kind = (f: Figure): Kind => (f.body instanceof Rider ? 'rider' : f.body instanceof Tower ? 'tower' : f.piece.toLowerCase() === 'b' ? 'priest' : 'foot');
/** A schlägt X. d = Richtung von A nach X, L = Abstand. */
export interface Cast { A: Figure; X: Figure; a: THREE.Vector3; b: THREE.Vector3; d: THREE.Vector3; L: number; goal: THREE.Vector3 }
interface Scene { by: Kind[]; on: Kind[]; weight: (c: Cast) => number; play: (s: Stagehand, c: Cast) => Promise<void> }

/** Alles, was eine Szene zum Spielen braucht. */
export class Stagehand {
  readonly th: Theater; readonly field: Field; private made: { a: Actor; stands: Soldier | null }[] = []; private props0 = 0; private recent: string[] = [];
  constructor(field: Field, th: Theater) { this.field = field; this.th = th; }
  /** Welche Szene passt? `duel` = auch der große Zweikampf stünde zur Wahl. */
  /** Nur zum Prüfen: diese Szene als nächste. */ next: string | null = null;
  choose(c: Cast, duel: boolean): string | null { if (this.next !== null) { const n = this.next; this.next = null; return n || null; } const A = kind(c.A), X = kind(c.X), w = Object.entries(SCENES).filter(([, s]) => s.by.includes(A) && s.on.includes(X)).map(([k, s]) => [k, s.weight(c) * (this.recent.includes(k) ? 0.35 : 1)] as [string, number]); if (duel) w.push(['', 1]); let r = Math.random() * w.reduce((n, [, x]) => n + x, 0); for (const [k, x] of w) if ((r -= x) <= 0) { if (k) { this.recent.push(k); if (this.recent.length > 2) this.recent.shift(); } return k || null; } return null; }
  async play(name: string, c: Cast) { const { world } = this.th; this.props0 = world.props.length; await SCENES[name].play(this, c); this.field.lane = null; await this.tidy(); }
  wait(s: number) { return this.field.wait(s); } until(f: () => boolean, most = 6) { return this.field.until(f, most); }
  get world() { return this.th.world; } get fx() { return this.th.fx; }
  /** Der Soldat dieser Figur, jetzt voll beweglich. */
  man(f: Figure, see: THREE.Vector3): Actor { const s = f.body as Soldier, F = this.th.fighter(s.who, this.count(s.who)), a = new Actor(F, this.world, s.group.position, s.heading, s.arms.shield && s.role.pole ? { ...s.arms, shield: false } : s.who === 'priest' ? { weapon: 'blade', shield: false } : s.arms); a.see = see.clone().setY(1.4); F.wear(s.scars); F.blood.take(s.blood); s.group.visible = false; this.field.actors.add(a); this.made.push({ a, stands: s }); return a; }
  /** Jemand, der eben noch im Sattel saß oder auf dem Turm stand. */
  extra(who: 'horseman' | 'rider', at: THREE.Vector3, yaw: number): Actor { const a = new Actor(this.th.fighter(who, this.count(who)), this.world, at, yaw, { weapon: 'blade', shield: false }); a.F.blade.visible = false; this.field.actors.add(a); this.made.push({ a, stands: null }); return a; }
  private count(who: string) { return this.made.filter((m) => m.a.F.who === who).length; }
  /** Wer überlebt hat, steht wieder als Soldat da, mit Blut und Pfeilen im Schild. */
  back(a: Actor) { const m = this.made.find((x) => x.a === a)!; const s = m.stands!; s.group.position.copy(a.at).setY(0); s.heading = a.heading; if (s.loots) { s.arm({ ...a.F.holding, weapon: a.weapon, shield: a.shield }); s.scars = a.F.scars; } s.blood.take(a.F.blood); s.group.visible = true; this.end(a); }
  private end(a: Actor) { a.F.root.visible = false; a.F.blade.visible = true; this.field.actors.delete(a); this.made = this.made.filter((x) => x.a !== a); }
  private beaten: Actor | null = null;
  /** Der geschlagene König: Schwert fort, auf die Knie, Kopf gesenkt. Bleibt so, bis neu aufgestellt wird. */
  async kneel(king: Figure) {
    await this.until(() => !king.body.aside, 2.5);
    const p = king.body.group.position.clone(), out = V(0, 0, (king.body as Soldier).kind === 'roman' ? -1 : 1), a = this.man(king, p.clone().addScaledVector(out, 5)); this.beaten = a; await this.wait(0.7); a.pose(0.35, { hx: -0.42, hy: 1.10, hz: 0.42, dx: 0.7, dy: 0.1, dz: 0.4, nod: 0.25 }); await this.wait(0.45); a.drop(out.clone().multiplyScalar(1.4), 0.5); this.world.sound('drop', 0.8); await this.wait(0.35);
    a.pose(0.55, { crouch: 0.44, stride: 0.62, width: 0.36, lean: 0.26, nod: 0.55, hx: -0.24, hy: 0.62, hz: 0.24, dx: 0.4, dy: -0.3, dz: 0.6, gripR: 0.2, sx: 0.24, sy: 0.62, sz: 0.22, gripL: 0.2 }); await this.wait(0.8);
  }
  release() { if (this.beaten) { const a = this.beaten; this.beaten = null; const m = this.made.find((x) => x.a === a); if (m) this.back(a); } const { props } = this.world; for (const p of props.splice(0)) p.o.removeFromParent(); }
  /** Tote und liegen gebliebene Dinge verschwinden, das Blut bleibt. */
  async fade(...l: Actor[]) { const { props } = this.world, mine = props.slice(this.props0); const here = (a: Actor) => this.made.some((x) => x.a === a); for (let k = 1; k > 0; k -= 0.1) { for (const a of l) if (here(a)) a.F.fade(k); for (const p of mine) { p.rest = true; p.p.y -= 0.012; } await this.wait(0.03); } this.clear(mine); for (const a of l) if (here(a)) this.end(a); }
  private clear(mine: Prop[]) { const { props } = this.world; for (const p of mine) { p.o.removeFromParent(); const i = props.indexOf(p); if (i >= 0) props.splice(i, 1); } }
  private async tidy() { this.clear(this.world.props.slice(this.props0)); for (const m of [...this.made]) if (m.stands) this.end(m.a); else this.end(m.a); }
  /** So weit geht es in Richtung d, bevor das Brett zu Ende ist. */
  room(p: THREE.Vector3, d: THREE.Vector3, most: number) { const m = (x: number, v: number) => (v > 1e-3 ? (HALF - 0.4 - x) / v : v < -1e-3 ? (-HALF + 0.4 - x) / v : 99); return Math.max(0, Math.min(most, m(p.x, d.x), m(p.z, d.z))); }
  /** Das Pferd ohne Reiter flieht vom Brett in den Wald. */
  async flee(r: Rider, d: THREE.Vector3) { const life = r.life, p = r.group.position, out = p.clone().addScaledVector(d, 15); this.field.lane = [[p.clone(), out, 0.7]]; void r.charge(out, 7.5); r.lower(); await this.until(() => Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF + 2.5 || r.life !== life, 4); for (let k = 1; k > 0 && r.life === life; k -= 0.1) { r.gone = k; await this.wait(0.04); } if (r.life === life) r.group.visible = false; }
  /** Der Turm geht in Stücke, der Schütze stürzt herab. */
  async wreck(x: Figure, d: THREE.Vector3, power = 1, burning = false): Promise<Actor> { const t = x.body as Tower, p = t.perch, at = t.group.position.clone(); t.shatter(d, power); t.archer.group.visible = false; const w = this.world; w.sound('crack', 1.3); w.sound('fall', 1.2); w.shake(1.4); this.fx.puff('dust', at.clone().setY(0.6), 22, 0.7); if (burning) { this.fx.fire(() => at.clone().setY(0.2), 1.0, 1.6, 40); this.fx.scorch(at, 1.0); } for (let k = 0; k < 6; k++) w.chips(at.clone().add(V(any(-0.6, 0.6), any(0.4, 1.8), any(-0.6, 0.6))), d.clone().setY(0.8), 14, 'wood');
    const a = this.extra(ARCHER[t.side], at.clone().setY(0), Math.atan2(-d.x, -d.z)); a.T.key(0, { hx: -0.5, hy: 1.6, hz: 0.1, sx: 0.5, sy: 1.6, sz: 0.1 }); a.fling(d, any(1.5, 2.1), 0.35, p.y - 1.35); return a; }
  /** Trümmer liegen lassen, dann versinken sie. */
  async sink(x: Figure, lie = 0.9) { await this.wait(lie); for (let k = 0; k < 1; k += 0.08) { (x.body as Tower).sink(k); await this.wait(0.03); } (x.body as Tower).sink(1); }
  /** Salve auf einen Mann. `kill` = der letzte Pfeil geht durch. */
  async volley(t: Tower, v: Actor, n: number, last: boolean, stop = () => false) {
    for (let i = 0; i < n && !stop(); i++) { const kill = last && i === n - 1, hit = !kill && v.shield && Math.random() < 0.82, body = !kill && !hit && (!v.shield || Math.random() < 0.5) && Math.random() < 0.7, where = BODY[Math.floor(Math.random() * BODY.length)], u = any(-0.6, 0.6), h = any(-0.1, 0.75), off = V(any(-0.5, 0.5), 0, any(-0.5, 0.5));
      const aim = () => (kill ? v.F.bodyPoint('spine3', V(0.03, 1.38, 0.12)) : hit ? v.F.shieldPoint(u, h, 0) : body ? v.F.bodyPoint(where.bone, where.at) : v.at.clone().add(off).setY(0.03));
      await t.archer.shoot(aim, (from) => { this.world.sound('swing', 0.9); const o: THREE.Object3D = this.th.arrows.loose(from, aim, (dir, tip) => { if (kill) { v.hurt('spine3', V(0.03, 1.38, 0.12), o.clone(), dir); v.bleed('spine3', V(0.03, 1.38, 0.12), 0.13, dir.clone().negate().setY(0.3), 60); return true; } if (hit && v.F.shieldHeld) { v.catch('arrow', tip, dir); return true; } if (body) { v.hurt(where.bone, where.at, o.clone(), dir); return true; } this.world.chips(tip, V(0, 1, 0), 3, 'wood'); return false; }); }); }
  }
}
const BODY = [{ bone: 'thL', at: V(0.13, 0.72, 0.07) }, { bone: 'upL', at: V(0.24, 1.30, 0.05) }, { bone: 'spine3', at: V(-0.13, 1.42, 0.08) }, { bone: 'thR', at: V(-0.13, 0.70, 0.07) }];

export const SCENES: Record<string, Scene> = {
  // ---------- Reiter greift an ----------
  /** Volles Tempo, Lanze voraus: der Getroffene fliegt drei Meter und bleibt liegen. */
  lance: { by: ['rider'], on: ['foot', 'priest'], weight: () => 1, async play(s, { A, X, b, d, a, goal }) {
    const r = A.body as Rider, v = s.man(X, a), past = b.clone().addScaledVector(d, s.room(b, d, 2.6)); s.field.lane = [[a, past, 0.75]]; v.brace(0.25); r.charge(past); await s.until(() => r.lanceTip.distanceTo(v.at.clone().setY(r.lanceTip.y)) < 0.45 || flat(r.group.position, v.at).dot(d) < 0.9, 3);
    const w = s.world, chest = V(-0.02, 1.32, 0.13); w.sound('crack', 1.1); w.sound('fall', 1); w.shake(1.5); r.blow(); if (v.shield) w.chips(v.F.shieldPoint(0, 0.2, 0), d.clone().setY(0.6), 26, 'wood'); v.drop(d.clone().multiplyScalar(4.5), 2); v.bleed('spine3', chest, 0.16, d.clone().setY(0.35), 110); w.blood.spray(v.F.bodyPoint('spine3', V(0, 1.3, -0.14)), d.clone().setY(0.3), 70, 3.2, 0.5); v.fling(d, s.room(v.at, d, 3.2), 0.55);
    s.fx.puff('dust', b.clone().setY(0.1), 8, 0.3); await s.until(() => flat(r.group.position, past).length() < 0.4, 2.2); r.lower(); await s.wait(0.55); void s.fade(v); await r.go(goal);
  } },
  /** Ohne Lanze: das Pferd selbst ist die Waffe. */
  trample: { by: ['rider'], on: ['foot', 'priest'], weight: () => 0.45, async play(s, { A, X, b, d, a, goal }) {
    const r = A.body as Rider, v = s.man(X, a), past = b.clone().addScaledVector(d, s.room(b, d, 2.2)); s.field.lane = [[a, past, 0.75]]; v.brace(0.2, 0.5); void r.charge(past, 6.8); r.lower(); await s.until(() => flat(r.group.position, v.at).length() < 1.05, 3); const w = s.world, side = V(d.z, 0, -d.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1), e = d.clone().multiplyScalar(0.75).addScaledVector(side, 0.65).normalize();
    w.sound('fall', 1.3); w.sound('wood', 1); w.shake(1.3); v.drop(e.clone().multiplyScalar(3), 2); v.fling(e, s.room(v.at, e, 2.3), 0.75, 0, 'deathC'); await s.wait(0.25); v.bleed('spine2', V(0.02, 1.2, 0.12), 0.12, V(0, 1, 0), 40); await s.until(() => flat(r.group.position, past).length() < 0.4, 2); await s.wait(0.5); void s.fade(v); await r.go(goal);
  } },
  /** Zwei Reiter aufeinander zu; einer verliert den Sattel. */
  joust: { by: ['rider'], on: ['rider'], weight: () => 1, async play(s, { A, X, a, b, d, L, goal }) {
    const r = A.body as Rider, x = X.body as Rider, side = V(d.z, 0, -d.x).multiplyScalar(0.55), past = b.clone().addScaledVector(d, s.room(b, d, 1.6)); s.field.lane = [[a, past, 1.0]]; void r.charge(past); void x.charge(a.clone().add(side).lerp(b, 0.2)); await s.until(() => flat(r.group.position, x.group.position).length() < 1.75, 3); const w = s.world, h = r.lanceTip; w.sound('crack', 1.3); w.sound('wood', 1.2); w.shake(1.6); w.chips(h, d.clone().setY(0.6), 40, 'wood'); r.blow();
    const p = x.unhorse(), v = s.extra(x.who as 'horseman' | 'rider', p.clone().setY(0), Math.atan2(-d.x, -d.z)); v.bleed('spine3', V(0, 1.32, 0.13), 0.15, d.clone().setY(0.4), 90); v.fling(d, s.room(p, d, 2.6), 0.35, p.y - 0.75); void s.flee(x, side.clone().normalize().multiplyScalar(1).addScaledVector(d, -0.6).normalize()); await s.until(() => flat(r.group.position, past).length() < 0.4, 2 + L * 0.1); r.lower(); await s.wait(0.6); void s.fade(v); await r.go(goal);
  } },
  /** Am Turm vorbei, die Lanze trifft den Schützen, dann die Fackel. */
  torch: { by: ['rider'], on: ['tower'], weight: () => 1, async play(s, { A, X, a, b, d, goal }) {
    const r = A.body as Rider, t = X.body as Tower, side = V(d.z, 0, -d.x).multiplyScalar(1.55), near = b.clone().add(side).addScaledVector(d, -0.6), past = b.clone().add(side).addScaledVector(d, s.room(b, d, 1.8)); near.clamp(V(-HALF + 0.5, 0, -HALF + 0.5), V(HALF - 0.5, 0, HALF - 0.5)); past.clamp(V(-HALF + 0.5, 0, -HALF + 0.5), V(HALF - 0.5, 0, HALF - 0.5)); t.archer.watch(a); s.field.lane = [[a, near, 0.75], [near, past, 0.75]]; void t.archer.shoot(() => r.group.position.clone().add(V(0.4, 0.05, 0.2)), (from) => { s.th.arrows.loose(from, () => r.group.position.clone().add(V(0.5, 0.02, 0.3)), () => false); });
    void r.charge(near, 6); r.lower(); await s.until(() => flat(r.group.position, near).length() < 0.7, 3); r.blow(); const from = r.group.position.clone().setY(1.9), brand = { p: from.clone() }; const stop = s.fx.fire(() => brand.p, 0.10, 3, 50); void r.charge(past, 5); r.lower(); for (let k = 0; k <= 1; k += 0.09) { brand.p.lerpVectors(from, t.perch.setY(1.9), k); brand.p.y += Math.sin(k * Math.PI) * 0.7; await s.wait(0.03); } stop();
    s.world.sound('fall', 0.8); const high = s.fx.fire(() => t.group.position.clone().setY(any(0.6, 2.0)), 1.1, 1.5, 110); await s.wait(0.95); high(); const v = await s.wreck(X, d, 0.8, true); await s.wait(0.9); void s.sink(X); void s.fade(v); await r.go(goal);
  } },
  // ---------- Zu Fuß gegen Reiter ----------
  /** Den Speer in den Boden gestemmt: der Reiter reitet selbst hinein. */
  brace: { by: ['foot', 'priest'], on: ['rider'], weight: ({ A }) => ((A.body as Soldier).arms.weapon === 'spear' && kind(A) === 'foot' ? 1.4 : 0), async play(s, { A, X, a, b, d, L, goal }) {
    const m = s.man(A, b), x = X.body as Rider, stop = a.clone().addScaledVector(d, Math.max(0, L - 3.2)), side = V(d.z, 0, -d.x).multiplyScalar(Math.random() < 0.5 ? 0.95 : -0.95); s.field.lane = [[a, b, 0.9]]; const q = m.run(stop, 5); m.see = b.clone().setY(1.8); x.foe = a.clone(); await s.wait(Math.max(0.05, q - 0.1));
    const g = m.guard; m.pose(0.28, { ...g, crouch: 0.40, stride: 0.74, width: 0.40, lean: 0.22, hx: -0.30, hy: 0.86, hz: 0.10, dx: 0.02, dy: 0.62, dz: 0.80, ex: -0.8, ey: -0.2, ez: -1, twist: -0.2, sy: m.shield ? 0.80 : g.sy!, nod: -0.15 }); void x.charge(stop.clone().add(side).addScaledVector(d, -1), 6.4); await s.until(() => flat(m.F.tipWorld(), x.group.position).length() < 0.62 || flat(m.at, x.group.position).dot(d) < 1.0, 2.5);
    const w = s.world, back = d.clone(); w.sound('crack', 1.1); w.sound('flesh', 1.2); w.shake(1.6); m.F.jolt.chest.v -= 3; m.F.jolt.hand.v += 4; const p = x.unhorse(), v = s.extra(x.who as 'horseman' | 'rider', p.clone().setY(0), Math.atan2(-d.x, -d.z)); v.bleed('spine2', V(0, 1.22, 0.13), 0.17, back.clone().negate().setY(0.5), 120); v.fling(back, s.room(p, back, 1.7), 0.55, p.y - 0.75); x.act('rear'); x.lower();
    if (Math.random() < 0.55) { w.chips(m.F.tipWorld(), V(0, 1, 0), 34, 'wood'); m.drop(V(), 0.4, false); m.weapon = 'blade'; } await s.wait(0.42); void s.flee(x, side.clone().normalize().addScaledVector(d, -0.55).normalize()); m.now().pose(0.45, { ...m.guard, lean: 0.12 }); await s.wait(0.8); void s.fade(v); m.pose(0.3, { ...READYISH }); s.back(m); await A.body.go(goal);
  } },
  /** Anlaufen, hoch in den Sattel springen und ihn herunterholen. */
  dismount: { by: ['foot', 'priest'], on: ['rider'], weight: () => 0.8, async play(s, { A, X, a, b, d, L, goal }) {
    const m = s.man(A, b), x = X.body as Rider, off = b.clone().addScaledVector(d, -1.35), T = m.T; s.field.lane = [[a, b, 0.8]]; x.foe = a.clone(); m.pose(0.2, { ...m.guard, lean: 0.3 }); const q = m.run(off, 5.6); m.see = b.clone().setY(2.0); if (L > 2.2) x.act('rear'); await s.wait(q);
    const t = m.t; T.cut(t); T.key(t + 0.08, { crouch: 0.24, lean: 0.24, rise: 0 }).key(t + 0.10, { rise: 0 }).key(t + 0.38, { rise: 1.05, crouch: 0.02, lean: -0.05, hx: -0.24, hy: 2.0, hz: -0.02, dx: 0, dy: 0.5, dz: -0.8, twist: -0.4, adv: off.x + d.x * 0.62, lat: off.z + d.z * 0.62 }).key(t + 0.50, { rise: 0.90, hx: -0.10, hy: 1.35, hz: 0.52, dx: 0.05, dy: -0.45, dz: 0.9, twist: 0.35, lean: 0.42 }, true).key(t + 0.80, { rise: 0, crouch: 0.30, adv: off.x + d.x * 0.35, lat: off.z + d.z * 0.35 }).key(t + 0.82, { rise: 0 }).key(t + 1.15, { ...m.guard, lean: 0.14 }); await s.wait(0.50);
    const w = s.world, p = x.unhorse(), v = s.extra(x.who as 'horseman' | 'rider', p.clone().setY(0).addScaledVector(d, 0.1), Math.atan2(-d.x, -d.z)); w.sound('flesh', 1.2); w.shake(1.2); v.bleed('spine3', V(0.03, 1.40, 0.12), 0.15, d.clone().negate().setY(0.8), 100); m.F.bladeBlood.value = 0.8; v.fling(d, s.room(p, d, 1.4), 0.25, p.y - 0.75); x.act('rear'); await s.wait(0.55); void s.flee(x, V(d.z, 0, -d.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1).addScaledVector(d, 0.3).normalize()); await s.wait(0.75); void s.fade(v); s.back(m); await A.body.go(goal);
  } },
  // ---------- Zu Fuß gegen den Turm ----------
  /** Unter Beschuss heran: Pfeile im Schild, einer in der Schulter, dann kracht der Turm und der Schütze fällt. */
  storm: { by: ['foot', 'priest'], on: ['tower'], weight: () => 1, async play(s, { A, X, a, b, d, L, goal }) {
    const t = X.body as Tower, m = s.man(A, b), foot = b.clone().addScaledVector(d, -1.42), n = Math.round(Math.min(5, 1.5 + L / 1.7)); s.field.lane = [[a, foot, 0.8]]; t.archer.watch(a.clone().setY(1.2)); m.brace(0.16, 0.7); m.see = b.clone().setY(2.6); let there = false; const shots = s.volley(t, m, n, false, () => there); await s.wait(0.42);
    const way = m.run(foot, Math.max(1.6, Math.min(4.6, L / 1.5))); await s.wait(Math.max(0.1, way)); there = L > 2.5; await shots; m.see = b.clone().setY(1.2);
    // zwei Hiebe in die Balken, dann mit der Schulter dagegen
    for (const k of ['rechts', 'links'] as const) { m.now().pose(0.15, { ...BEATS[k].wind, cut: 1 }).pose(0.27, { ...BEATS[k].hit }, true); await s.wait(0.27); s.world.sound('wood', 1.2); s.world.shake(0.5); s.world.chips(m.F.tipWorld().lerp(b.clone().setY(1.1), 0.3), d.clone().negate().setY(0.7), 20, 'wood'); void t.ram(d.clone().multiplyScalar(0.12)); await s.wait(0.05); }
    m.now().pose(0.16, { ...m.guard, lean: 0.1, crouch: 0.2 }).pose(0.30, { lean: 0.62, crouch: 0.22, stride: 0.9, ...(m.shield ? { sz: 0.62 } : { sx: 0.25, sy: 1.3, sz: 0.5 }) }, true); m.run(foot.clone().addScaledVector(d, 0.34), 1.3); await s.wait(0.30); const v = await s.wreck(X, d, 1); await s.wait(0.55);
    // und den Schützen erledigen, falls er sich noch rührt
    const p = v.F.bodyPoint('spine2', V(0, 1.2, 0)).setY(0), e = flat(m.at, p).normalize(); m.see = p.clone().setY(0.6); const go = m.run(p.clone().addScaledVector(e, -0.72), 4.2); m.pose(go, { ...m.guard, hx: -0.24, hy: 1.9, hz: 0.05, dx: 0, dy: -0.5, dz: 0.85, twist: -0.3, lean: 0.05 }); void s.sink(X, 0.2); await s.wait(go + 0.03); m.now().pose(0.14, { hx: -0.10, hy: 0.80, hz: 0.48, dx: 0, dy: -0.85, dz: 0.5, lean: 0.62, crouch: 0.32, stride: 0.72, twist: 0.3 }, true); await s.wait(0.14); s.world.sound('flesh', 1.2); s.world.shake(0.9); m.F.bladeBlood.value = 0.9; s.world.blood.spray(p.clone().setY(0.3), V(0, 1, 0), 70, 1.8, 0.8); v.F.jolt.chest.v += 3; await s.wait(0.34); m.pose(0.3, { ...m.guard, lean: 0.12 }); await s.wait(0.3);
    void s.fade(v); s.back(m); await A.body.go(goal);
  } },
  /** Nicht hinauf, sondern hinunterbrennen: die Fackel fliegt, der Turm steht in Flammen, der Schütze springt. */
  arson: { by: ['foot'], on: ['tower'], weight: () => 0.6, async play(s, { A, X, a, b, d, L, goal }) {
    const t = X.body as Tower, m = s.man(A, b), foot = b.clone().addScaledVector(d, -Math.min(Math.max(2.3, L * 0.45), L - 0.05)); s.field.lane = [[a, foot, 0.8]]; t.archer.watch(a.clone().setY(1.2)); m.brace(0.14, 0.7); m.see = b.clone().setY(2.4); let there = false; const shots = s.volley(t, m, 2, false, () => there), torch = { p: V() }, held = s.fx.fire(() => torch.p, 0.09, 12, 46); let inHand = true; const follow = (async () => { while (inHand) { torch.p.copy(m.F.bodyPoint('handR', V(-0.55, 0.95, 0.1))).add(V(0, 0.25, 0)); await s.wait(0); } })();
    const way = m.run(foot, 4.6); await s.wait(way); there = true; await shots; m.now().pose(0.20, { hx: -0.42, hy: 1.92, hz: -0.22, dx: 0, dy: 0.6, dz: -0.7, twist: -0.7, lean: -0.16, stride: 0.7 }).pose(0.34, { hx: -0.10, hy: 1.62, hz: 0.52, dx: 0, dy: 0.2, dz: 1, twist: 0.5, lean: 0.36, stride: 0.86 }, true); await s.wait(0.33); inHand = false; await follow; s.world.sound('swing', 1.2);
    const from = torch.p.clone(), to = b.clone().addScaledVector(d, -0.55).setY(1.35); for (let k = 0; k <= 1; k += 0.10) { torch.p.lerpVectors(from, to, k); torch.p.y += Math.sin(k * Math.PI) * 0.9; await s.wait(0.03); } held(); s.world.sound('fall', 0.7); m.pose(0.3, { ...m.guard, lean: 0.02 }); const low = s.fx.fire(() => b.clone().addScaledVector(d, -0.6).setY(any(0.7, 1.5)), 0.7, 3, 60); await s.wait(0.45); const high = s.fx.fire(() => b.clone().setY(any(0.6, 2.2)), 1.25, 3, 120); await s.wait(0.85);
    low(); high(); const v = await s.wreck(X, d, 0.7, true); await s.wait(0.9); s.back(m); void s.fade(v); await s.sink(X, 0.15); await A.body.go(goal);
  } },
  // ---------- Turm greift an ----------
  /** Der Schütze schießt, bis einer durchgeht. */
  volley: { by: ['tower'], on: ['foot', 'priest'], weight: () => 1.3, async play(s, { A, X, a, b, d, goal }) {
    const t = A.body as Tower, v = s.man(X, a), n = 3 + Math.floor(Math.random() * 3); t.archer.watch(b.clone().setY(1.3)); v.brace(0.16, 0.6); v.see = a.clone().setY(2.4); s.field.lane = [[a, b, 0.8]]; void s.wait(0.5).then(() => { if (!v.F.dead) v.run(v.at.clone().addScaledVector(d, -Math.min(1.2, Math.max(0, flat(a, b).length() - 2.4))), 1.4); }); await s.volley(t, v, n, true);
    if (v.shield) v.now().pose(0.12, { sy: 0.85, syaw: 0.9, sx: 0.45, lean: -0.05, nod: -0.2 }); await s.wait(0.22); v.drop(d.clone().multiplyScalar(0.4), 0.6); v.now(); v.pose(0.1, { lean: -0.15, crouch: 0.15 }); await s.wait(0.06); v.fall(Math.random() < 0.6 ? 'deathD' : 'deathSpin'); await s.wait(1.15); void s.fade(v); t.archer.watch(null); await t.go(goal);
  } },
  /** Der Turm nimmt Fahrt auf und walzt alles nieder. */
  crush: { by: ['tower'], on: ['foot', 'priest'], weight: ({ L }) => (L > 1.5 ? 0.55 : 0), async play(s, { A, X, a, b, d, goal }) {
    const t = A.body as Tower, v = s.man(X, a); s.field.lane = [[a, b, 1.1]]; v.brace(0.2, 0.3); const roll = t.go(goal, 6.5); await s.until(() => flat(t.group.position, v.at).length() < 1.22, 4); const w = s.world; w.sound('wood', 1.3); w.sound('fall', 1.2); w.shake(1.6); s.fx.puff('dust', v.at.clone().setY(0.1), 12, 0.4); v.drop(d.clone().multiplyScalar(3), 2); v.bleed('spine2', V(0, 1.25, 0.12), 0.15, d.clone().setY(0.5), 80); v.fling(d, s.room(v.at, d, 2.4), 0.4); await roll; await s.wait(0.4); await s.fade(v);
  } },
  /** Pfeile auf den Reiter: das Pferd steigt, er stürzt. */
  shotdown: { by: ['tower'], on: ['rider'], weight: () => 1, async play(s, { A, X, a, b, d, goal }) {
    const t = A.body as Tower, x = X.body as Rider; s.field.lane = [[a, b, 0.8]]; t.archer.watch(b.clone().setY(1.8)); x.foe = a.clone(); const chest = () => x.group.position.clone().setY(1.85); for (let i = 0; i < 2; i++) await t.archer.shoot(chest, (from) => { const o = V(any(-0.6, 0.6), 0, any(-0.6, 0.6)); s.th.arrows.loose(from, () => x.group.position.clone().add(o), () => false); });
    void x.charge(b.clone().addScaledVector(d, -Math.min(1.6, flat(a, b).length() * 0.35)), 5); await t.archer.shoot(chest, (from) => { s.world.sound('swing', 1); s.th.arrows.loose(from, chest, () => true); }); await s.wait(0.1); x.act('rear'); x.lower(); s.world.sound('flesh', 1.1); await s.wait(0.25); const p = x.unhorse(), v = s.extra(x.who as 'horseman' | 'rider', p.clone().setY(0), Math.atan2(-d.x, -d.z)); v.hurt('spine3', V(0.02, 1.36, 0.12), s.th.arrows.one(), d.clone().setY(-0.15).normalize()); v.bleed('spine3', V(0.02, 1.36, 0.12), 0.13, V(0, 1, 0).add(d), 60); v.fling(d, s.room(p, d, 1.2), 0.2, p.y - 0.75); await s.wait(0.5); void s.flee(x, V(d.z, 0, -d.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1)); await s.wait(0.9); void s.fade(v); t.archer.watch(null); await t.go(goal);
  } },
  /** Turm gegen Turm: Brandpfeile. */
  firearrows: { by: ['tower'], on: ['tower'], weight: () => 1, async play(s, { A, X, a, b, d, goal }) {
    const t = A.body as Tower, x = X.body as Tower; s.field.lane = [[a, b, 0.9]]; t.archer.watch(b.clone().setY(1.6)); x.archer.watch(a.clone().setY(1.6)); const wall = (o: Tower, k: number) => { const p = V(d.z, 0, -d.x).multiplyScalar(any(-0.4, 0.4)).addScaledVector(d, k * 0.70).setY(any(0.6, 1.5)); return () => o.group.position.clone().add(p); }, stuck: (() => void)[] = [];
    void (async () => { for (let i = 0; i < 2; i++) await x.archer.shoot(() => t.perch, (from) => { s.th.arrows.loose(from, wall(t, 1), () => { s.world.sound('wood', 0.7); return true; }); }); })(); for (let i = 0; i < 3; i++) { const p = wall(x, -1); await t.archer.shoot(p, (from) => { s.world.sound('swing', 1); s.th.arrows.loose(from, p, () => { s.world.sound('wood', 0.9); stuck.push(s.fx.fire(p, 0.35 + i * 0.25, 4, 26 + i * 22)); return true; }, true); }); }
    const high = s.fx.fire(() => b.clone().setY(any(0.5, 2.1)), 1.2, 2, 120); await s.wait(0.9); high(); for (const f of stuck) f(); const v = await s.wreck(X, d, 0.7, true); await s.wait(0.9); void s.fade(v); t.archer.watch(null); await s.sink(X, 0.2); await t.go(goal);
  } },
  // ---------- Die Priester ----------
  /** Der germanische Priester las den Vogelflug. Heute lesen die Vögel ihn. */
  ravens: { by: ['priest'], on: ['foot', 'priest', 'rider'], weight: ({ A }) => ((A.body as Soldier).kind === 'german' ? 1.3 : 0), async play(s, { A, X, a, b, d, goal }) {
    const m = A.body as Soldier, w = s.world, v = X.body instanceof Soldier ? s.man(X, a) : null, x = X.body instanceof Rider ? X.body : null; m.face(b); m.foe = b.clone(); m.call = 1; s.fx.storm = 0.45; if (v) v.brace(0.3, 0.6); const head = () => (v ? v.F.bodyPoint('head', V(0, 1.55, 0)) : b.clone().setY(2.0)); s.th.ravens.call(head); await s.wait(1.15);
    if (v) for (let k = 0; k < 6; k++) { v.now().pose(0.15, { ...v.guard, lean: any(-0.1, 0.5), twist: any(-0.8, 0.8), nod: any(-0.3, 0.5), crouch: 0.12 + k * 0.04, hx: any(-0.5, 0.1), hy: any(1.3, 1.95), hz: any(0.1, 0.45), dx: any(-1, 1), dy: any(0, 1), dz: 0.4, ...(v.shield ? { sy: any(1.0, 1.45), syaw: any(-0.5, 0.9), spitch: any(-0.8, 0) } : { sx: any(0, 0.4), sy: any(1.3, 1.7), sz: 0.3 }) }); const h = V(any(-0.07, 0.07), any(1.42, 1.66), 0.08); w.sound('swing', 0.6); if (k > 1) v.bleed('head', h, 0.05, V(any(-1, 1), 0.6, any(-1, 1)), 14); await s.wait(0.22); }
    else { x!.act('rear'); await s.wait(1.0); }
    const f = v ?? s.extra(x!.who as 'horseman' | 'rider', x!.unhorse().setY(0), Math.atan2(-d.x, -d.z)); if (v) { v.drop(V(any(-1, 1), 1, any(-1, 1)), 1); v.fall(Math.random() < 0.5 ? 'deathSpin' : 'deathA'); } else { f.fling(d, s.room(b, d, 1.2), 0.2, 0.95); void s.flee(x!, V(d.z, 0, -d.x)); } s.th.ravens.call(() => f.F.bodyPoint('spine2', V(0, 1.3, 0))); await s.wait(1.5); s.th.ravens.call(null); s.fx.storm = 0; m.call = 0; void s.fade(f); await s.wait(0.2); m.foe = null; await A.body.go(goal);
  } },
  /** Der Adler trägt Jupiters Blitz, der Stab ruft Donar. */
  lightning: { by: ['priest'], on: ['foot', 'priest', 'rider', 'tower'], weight: () => 1.1, async play(s, { A, X, a, b, d, goal }) {
    const m = A.body as Soldier, w = s.world, X0 = kind(X), v = X.body instanceof Soldier ? s.man(X, a) : null; m.face(b); m.foe = b.clone(); m.call = 1; s.fx.storm = 1; if (v) v.brace(0.3, 0.2); else if (X.body instanceof Rider) X.body.foe = a.clone(); else (X.body as Tower).archer.watch(a.clone().setY(1.5)); await s.wait(0.75);
    const miss = b.clone().add(V(any(0.7, 1.0) * (Math.random() < 0.5 ? 1 : -1), 0, any(-0.8, 0.8))); if (Math.random() < 0.6) { s.fx.bolt(miss, 0.55); w.sound('thunder', 0.8); w.shake(0.8); if (v) { v.now().pose(0.12, { ...v.guard, crouch: 0.34, lean: 0.4, nod: 0.3 }); } else if (X.body instanceof Rider) X.body.act('rear'); await s.wait(0.55); }
    s.fx.bolt(b, 1.0); w.sound('thunder', 1.2); w.shake(1.8); if (v) { v.drop(V(any(-1, 1), 2, any(-1, 1)), 2); s.fx.puff('smoke', b.clone().setY(1.2), 8, 0.25); v.F.blood.fade.value = 1; v.fling(d, s.room(b, d, 1.5), 0.85, 0, 'deathC'); const smoke = s.fx.fire(() => v.F.bodyPoint('spine2', V(0, 1.2, 0)), 0.3, 1.3, 14); await s.wait(1.25); smoke(); s.fx.storm = 0; void s.fade(v); }
    else if (X.body instanceof Rider) { const x = X.body, p = x.unhorse(), r = s.extra(x.who as 'horseman' | 'rider', p.clone().setY(0), Math.atan2(-d.x, -d.z)); r.fling(d, s.room(p, d, 1.6), 0.7, p.y - 0.75, 'deathC'); x.act('rear'); await s.wait(0.55); void s.flee(x, V(d.z, 0, -d.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1)); await s.wait(0.7); s.fx.storm = 0; void s.fade(r); }
    else { const r = await s.wreck(X, d, 1.3, true); await s.wait(1.0); s.fx.storm = 0; void s.fade(r); await s.sink(X, 0.2); }
    m.call = 0; await s.wait(X0 === 'tower' ? 0.1 : 0.25); m.foe = null; await A.body.go(goal);
  } },
};
const READYISH = { lean: 0.03, crouch: 0.03, nod: 0 };
void ATTACKS; void UP;
