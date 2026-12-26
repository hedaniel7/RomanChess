// Ein Kampf auf Leben und Tod, jedes Mal neu. Wer schlägt, geht sofort drauf. Dann Klinge auf Klinge, Wunden, Tritte, Stöße, bis einer fällt.
// Aufbau: Eröffnung (open) → einige Schlagfolgen (phrase) → ein Ende aus ends.ts. Nur wer am Ende steht, gibt das Schachspiel vor.
// `adv` = Abstand zur Mitte in Blickrichtung (negativ = dahinter). Zeiten in Sekunden, Längen in Metern.
import * as THREE from 'three';
import { PILUM_BENT } from './gear.ts';
import type { Fighter, Place, Prop } from './fighter.ts';
import type { Drops } from './blood.ts';
import { Tracks, type Values } from './tracks.ts';
import { AFTER, ATTACKS, BEATS, guardOf, left, OFF_GUARD, READY, RUN, type Attack, type Beat, type BeatName, type Pose, type Style } from './book.ts';
import { FULL, type Arms } from './cast.ts';
import { chooseEnd, ENDS, saw } from './ends.ts';
import { SAX_DIR } from './fighter.ts';
import { HALF } from './stage.ts';
import { CHANNELS } from './tracks.ts';

/** Grundtempo: alles läuft um so viel schneller, als es aufgeschrieben ist. */
const TEMPO = 1.18;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clampN = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export type SoundName = 'wood' | 'metal' | 'crack' | 'flesh' | 'step' | 'swing' | 'draw' | 'fall' | 'drop' | 'thunder';
export interface World { blood: Drops; sound(n: SoundName, power?: number): void; chips(at: THREE.Vector3, dir: THREE.Vector3, n: number, kind: 'wood' | 'spark'): void; props: Prop[]; scene: THREE.Object3D; shake(k: number): void }
export interface Choice { winner: 'roman' | 'german'; seed: number; length?: 'short' | 'middle' | 'long'; opening?: string; end?: string; /** nur zum Prüfen: feste Folge aus Angriff und Antwort */ script?: [string, Answer, string?][]; /** halber Abstand der Felder, von denen aus sie beginnen */ start?: number; arms?: { roman?: Arms; german?: Arms }; /** nur geplant, um ihn zu bewerten */ trial?: boolean }
export type Answer = 'block' | 'deflect' | 'back' | 'side' | 'parry' | 'graze' | 'open' | 'pilumBreaks' | 'chop' | 'stamp';
/** Was der Planer über einen Mann weiß. */
export interface Side { F: Fighter; T: Tracks; s: 1 | -1; foe: Side; weapon: 'spear' | 'blade'; shield: boolean; /** zweite Klinge links */ off: boolean; style: Style; nerve: number; tired: number; hurt: number; loaded: boolean; memory: string[] }
interface Flight { o: THREE.Object3D; from: THREE.Vector3; to: () => THREE.Vector3; t0: number; t1: number; tip: number; arc: number; land: (dir: THREE.Vector3) => void; spins?: number }

/** Was ein Mann bei sich trägt. Bleibt von Kampf zu Kampf erhalten: wer seinen Speer verliert, kämpft mit der Klinge weiter. */
export type { Arms };
export { FULL };
export class Fight {
  length = 0; hit = 0; readonly story: string[] = []; /** Zeitpunkte der Treffer, zum Prüfen */ readonly marks: [number, string][] = []; readonly choice: Choice; readonly R: Fighter; readonly G: Fighter; readonly axis: number; readonly center: THREE.Vector3;
  events: { t: number; f: () => void }[] = []; private done = 0; spin = new Tracks({}); slow: [number, number, number][] = []; w: World; rnd: () => number; a: Side; b: Side; private flights: Flight[] = []; private sorted = false;
  /** `axis` = Blickrichtung des Römers als Drehwinkel um y. */
  constructor(R: Fighter, G: Fighter, w: World, center: THREE.Vector3, axis: number, choice: Choice) {
    this.R = R; this.G = G; this.w = w; this.center = center.clone(); this.axis = axis; this.choice = choice;
    let s = Math.floor(choice.seed * 2147483000) + 7; this.rnd = () => (s = (s * 48271) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) this.rnd();
    const arms = (F: Fighter): Arms => choice.arms?.[F.man.kind] ?? FULL;
    const side = (F: Fighter, sg: 1 | -1): Side => ({ F, T: F.tracks, s: sg, foe: null as unknown as Side, weapon: arms(F).weapon, shield: arms(F).shield, off: !!arms(F).off, loaded: false, nerve: 0.3 + this.rnd() * 0.7, tired: 0, hurt: 0, memory: [],
      style: { roman: F.man.kind === 'roman', over: this.rnd() < (F.man.kind === 'roman' ? 0.25 : 0.65), high: this.rnd() < 0.35, stride: this.j(-0.05, 0.08), shield: this.j(-0.05, 0.05), hand: this.j(-0.05, 0.05), deep: this.j(-0.03, 0.05) } });
    this.a = side(R, 1); this.b = side(G, -1); this.a.foe = this.b; this.b.foe = this.a; for (const x of [this.a, this.b]) x.F.equip(arms(x.F)); this.write();
  }
  on(t: number, f: () => void) { this.events.push({ t, f }); }
  j(a: number, b: number) { return a + (b - a) * this.rnd(); }
  pick<T extends string>(w: Partial<Record<T, number>>): T { const e = Object.entries(w) as [T, number][]; let r = this.rnd() * e.reduce((n, [, x]) => n + Math.max(0, x), 0); for (const [k, x] of e) if (x > 0 && (r -= x) <= 0) return k; return e.find(([, x]) => x > 0)![0]; }
  note(x: Side, what: string) { this.story.push(`${x.F.man.kind === 'roman' ? 'R' : 'G'}:${what}`); }
  guard(x: Side) { const g = guardOf(x.weapon, x.shield, x.style, x.tired + x.hurt * 0.6); return x.off ? { ...g, ...OFF_GUARD } : g; }
  /** Abstand der beiden zum Zeitpunkt t. */
  gap(t: number) { return -(this.a.T.get('adv', t) + this.b.T.get('adv', t)); }
  wish() { const s = +(this.a.weapon === 'spear') + +(this.b.weapon === 'spear'); return s === 2 ? 2.75 : s === 1 ? 2.25 : 1.85; }

  // ---------- Ablauf ----------
  write() {
    const W = this.choice.winner === 'roman' ? this.a : this.b, L = W.foe, len = this.choice.length ?? this.pick({ short: 0.34, middle: 0.40, long: 0.26 }), script = this.choice.script ?? [];
    let rounds = len === 'short' ? Math.floor(this.j(0, 1.7)) : len === 'middle' ? 2 + Math.floor(this.j(0, 1.4)) : 4 + Math.floor(this.j(0, 2.4)); if (script.length) rounds = script.length;
    let { t, next } = this.open(W, L), lead = next ?? W; this.beats = len === 'short' ? 2 : len === 'middle' ? 3 : 4;
    while (rounds-- > 0) { const fix = script[script.length - rounds - 1]; if (fix) lead = fix[2] ? L : W; const r = fix ? this.exchange(lead, t, fix) : this.phrase(lead, t); t = r.t; lead = r.next ?? (this.rnd() < 0.45 + 0.25 * (lead.foe.nerve - lead.nerve) ? lead.foe : lead); }
    this.length = this.kill(W, t);
  }
  private end = ''; private anchor = 0; private beats = 3;
  /** Der Angreifer wartet nicht: er wirft und rennt, stürmt mit dem Speer voraus oder kommt gleich mit der Klinge. */
  open(W: Side, L: Side): { t: number; next?: Side } {
    const place = this.choice.start ?? this.j(1.2, 2.6), gap = place * 2, spear = W.weapon === 'spear', how = this.choice.opening ?? this.pick(spear ? { throw: gap > 2 ? 1.2 : 0, charge: 1, volley: gap > 2.2 && L.weapon === 'spear' ? 0.8 : 0, drop: gap < 2 ? 1 : 0.35 } : { charge: 1, leapIn: gap > 2.2 ? 0.3 : 0, meet: gap > 2.2 && L.weapon === 'blade' ? 0.6 : 0 }); this.story.push(how);
    for (const x of [this.a, this.b]) x.T = x.F.tracks = new Tracks({ ...READY(x.style), ...(x.weapon === 'blade' ? { hx: -0.33, hy: 0.86, hz: 0.10, dx: 0.06, dy: -0.42, dz: 0.9 } : {}), ...(x.off ? { ...OFF_GUARD, sy: 0.90, sz: 0.16, qy: -0.3 } : {}), adv: -place });
    this.anchor = W.s * Math.max(0, place - 0.85); const t = 0.05; if (L.weapon === 'blade' || how !== 'volley') this.shoulder(L, t + 0.04);
    if (spear && how === 'drop') { this.on(t + 0.12, () => this.toss(W.F, V(-1.2, 0.8, 0.5))); this.draw(W, t + 0.12, V()); return { t: this.rush(W, t + 0.05, 'blade'), next: W }; }
    if (spear && how !== 'charge') { // werfen, losrennen, im Lauf ziehen
      const res = () => this.pick<'deflect' | 'stick' | 'dodge'>(L.shield ? { deflect: 1, stick: 1.3, dodge: 0.7 } : { dodge: 1 }), k = this.throwSpear(W, t, res()); let r = this.rush(W, k - 0.05, 'blade'); if (how === 'volley' && L.weapon === 'spear') { const c = this.throwSpear(L, Math.max(t + 0.35, k + 0.05), this.pick(W.shield ? { deflect: 1, stick: 1.2, dodge: 0 } : { dodge: 1 }), true); r = Math.max(r, c + 0.12); } return { t: r, next: W }; }
    if (how === 'meet') { const k = this.rush(W, t, W.weapon), m = L.T.last('adv'); L.T.cut(t + 0.1, 'adv', 'lean', 'stride'); const go = Math.min(1.1, gap * 0.28); L.T.key(k - 0.1, { adv: m + go, lean: 0.3, stride: 0.7 }); W.T.cut(t + 0.12, 'adv'); W.T.key(k - 0.1, { adv: W.T.last('adv') }); const g = 1.55; W.T.key(k - 0.1, { adv: -g - (m + go) }); return { t: k - 0.12, next: W }; }
    if (how === 'leapIn') return { t: this.leapIn(W, this.rush(W, t, 'blade') - 0.15), next: undefined };
    return { t: this.rush(W, t, W.weapon), next: W };
  }
  /** Eine Schlagfolge. Speere sind schnell weg, dann sprechen die Klingen. */
  phrase(A: Side, t: number): { t: number; next?: Side } {
    if (A.weapon === 'spear' || A.foe.weapon === 'spear') { const S = A.weapon === 'spear' ? A : A.foe; const r = this.exchange(S, t); if (S.weapon === 'spear' && this.rnd() < 0.7) { const d = this.draw(S, r.t, this.rnd() < 0.5 && S.foe.shield ? V(0.2, 1.0, 4.4) : V(-0.9, 0.6, 0.3)); return { t: d - 0.32, next: S.foe }; } return r; }
    // Klinge auf Klinge
    let k = t + this.closeIn(A, t), name = this.pick(this.fresh(A, this.can(A, { oben: 1.2, rechts: 2, links: 1, tief: 0.8, stich: 1 }))) as BeatName, C = A; const n = this.beats + Math.floor(this.j(-0.6, 1.99)), t0 = k; this.note(A, 'folge' + n);
    for (let i = 0; i < n; i++) {
      const D = C.foe, shield = D.shield && this.rnd() < 0.42; this.beat(C, k, name, this.ground(C, k), shield); C.tired += 0.03; C.memory.push(name); if (i === n - 1) break;
      if (C.off && this.rnd() < 0.6) k = this.echo(C, k, name, shield);
      if (this.rnd() < (C.off ? 0.25 : shield ? 0.35 : 0.52)) { C = D; name = this.pick(this.fresh(C, this.can(C, { oben: 1, rechts: 2, links: 1, tief: 0.8, stich: 1.1 }))) as BeatName; } else name = this.pick(this.can(C, AFTER[name]) as Partial<Record<BeatName, number>>);
      k += this.j(0.36, 0.47) * (1 + 0.25 * Math.min(1, C.tired));
    }
    const turn = this.spin.last('turn'); this.spin.hold(t0 - 0.1, 'turn'); this.spin.key(k + 0.1, { turn: turn + this.j(0.25, 0.85) * (this.rnd() < 0.5 ? -1 : 1) }); // dabei umeinander herum
    const D = C.foe, calm = A.hurt + D.hurt, W = this.choice.winner === 'roman' ? this.a : this.b;
    const tail = this.pick(this.once({ wunde: calm > 1.6 ? 0.3 : 1.7 * (D === W ? 0.6 : 1), bindung: 0.8, tritt: 0.8, stoss: C.shield ? 0.9 : 0, duck: 0.5, ausweichen: 0.6, weiter: 0.3 }));
    if (tail === 'wunde') return this.strike(C, this.pick(this.can(C, { slash: 1.4, backhand: 1.2, legCut: 1, stabOver: 0.5, thrust: 0.6 })) as keyof typeof ATTACKS, 'graze', k + 0.08);
    if (tail === 'bindung') return this.bind(C, k + 0.30); if (tail === 'tritt') return this.kick(C, k + 0.10, this.rnd() < 0.4); if (tail === 'stoss') return this.bash(C, k + 0.10, this.rnd() < 0.4); if (tail === 'duck') return this.duck(C, k + 0.08);
    if (tail === 'ausweichen') return this.strike(C, this.pick(this.can(C, { slash: 1, thrust: 1.2, backhand: 0.8 })) as keyof typeof ATTACKS, 'side', k + 0.08);
    return { t: k + 0.12, next: this.rnd() < 0.5 ? D : C };
  }
  /** Mit der Axt sticht man nicht. */
  can(x: Side, w: Partial<Record<string, number>>): Record<string, number> { return Object.fromEntries(Object.entries(w).filter(([k]) => x.F.stabs || x.weapon === 'spear' || !['stich', 'thrust', 'stabOver'].includes(k))) as Record<string, number>; }
  private seen: string[] = [];
  /** Auffälliges kommt in einem Kampf nicht zweimal. */
  once(w: Record<string, number>) { const k = this.pick(Object.fromEntries(Object.entries(w).map(([n, x]) => [n, this.seen.includes(n) ? x * (n === 'wunde' ? 0.5 : 0.05) : x]))); this.seen.push(k); return { [k]: 1 }; }
  /** Bis zum ersten Treffer: wie lange braucht der Angreifer, um heran zu sein? */
  closeIn(A: Side, t: number) { return Math.max(0.27, Math.min(0.9, (Math.max(this.gap(t), -(A.T.last('adv') + A.foe.T.last('adv'))) - 1.55) / 5.2 + 0.27)); }
  /** Wer angreift, drängt den anderen zurück, aber nicht vom Schauplatz und nicht vom Brett. */
  ground(A: Side, t: number) {
    const mid = (this.a.T.get('adv', t) - this.b.T.get('adv', t)) / 2, f = this.facing(t), d = V(Math.sin(f), 0, Math.cos(f)), p = this.center.clone().addScaledVector(d, mid), ahead = p.clone().addScaledVector(d, A.s * 0.5), edge = HALF - 0.9, out = Math.max(Math.abs(ahead.x), Math.abs(ahead.z)) > edge && Math.max(Math.abs(ahead.x), Math.abs(ahead.z)) > Math.max(Math.abs(p.x), Math.abs(p.z));
    return out || (mid - this.anchor) * A.s > 0.75 ? -0.14 : this.j(0.07, 0.22);
  }
  /** Ein Takt: Klinge trifft bei k auf Klinge oder Schild. `push` = so weit weicht der andere. */
  beat(A: Side, k: number, name: BeatName, push: number, onShield: boolean, power = 1) {
    const D = A.foe, b: Beat = BEATS[name], ra = A.F.length.blade * (A.F.bite || b.reach), rd = D.F.length.blade * 0.5, dz = (p: Pose) => p.dz! / Math.hypot(p.dx!, p.dy!, p.dz!), zA = 0.58 + dz(b.hit) * ra, zD = onShield ? 0.52 : 0.44 + dz(b.parry) * rd, at = A.T, dt = D.T, foe0 = dt.last('adv') - push, close = Math.max(0, at.last('adv') + zA + zD + foe0), foe = foe0 - close * 0.65, adv = -(zA + zD) - foe; this.marks.push([k, name]); // standen sie zu dicht, weichen beide ein Stück
    const aside: Pose = A.shield && name !== 'links' ? { sx: 0.32, sz: 0.28, syaw: 0.45, sy: this.guard(A).sy! } : {};
    at.hold(k - 0.24, 'lock', 'adv', 'lat'); at.key(k - 0.12, { ...b.wind, cut: 1, lock: 0, kick: 0, adv: Math.min(at.last('adv') + 0.6, adv - 0.10) }).key(k, { ...b.hit, ...aside, lock: 1, depth: 0, u: b.u, v: b.v, adv }, true).key(k + 0.05, { lock: 0 });
    dt.hold(k - 0.22, 'lock', 'adv', 'lat'); if (onShield) { const g = this.guard(D), S = SHIELD[b.aim]; dt.key(k - 0.02, { ...g, lock: 0, cut: 0, kick: 0, sy: g.sy! + S.up, sz: 0.52, spitch: S.pitch, syaw: 0, crouch: g.crouch! + S.crouch, lean: S.lean, nod: S.nod }).key(k + 0.01, { adv: foe }); } else dt.key(k - 0.01, { ...b.parry, ...(D.shield ? { sx: 0.30, syaw: 0.45, sz: 0.28 } : {}), lock: 1, cut: 1, kick: 0 }, true).key(k + 0.01, { adv: foe }).key(k + 0.05, { lock: 0 });
    const M = () => { const w = zA / (zA + zD), y = A.F.yaw; return A.F.pos.clone().lerp(D.F.pos, w).add(V(Math.cos(y) * b.x, b.y, -Math.sin(y) * b.x)); };
    this.on(k - 0.14, () => { this.w.sound('swing', 0.8 * power); A.F.reach = ra; A.F.target = onShield ? (u, v, d) => D.F.shieldPoint(u, v, d) : M; if (!onShield) { D.F.reach = rd; D.F.target = M; } });
    this.on(k, () => { const J = D.F.jolt; if (onShield) { this.hitFx(A, 'wood', 0.8 * power); J.shieldZ.v -= 1.6 * power; J.shieldPitch.v += (b.aim === 'high' ? -2.4 : 1.2) * power; J.shieldYaw.v += this.jr(-2.5, 2.5) * power; } else { this.w.sound('metal', 0.8 * power); this.w.chips(M(), V(Math.sin(A.F.yaw), 0.7, Math.cos(A.F.yaw)), 12, 'spark'); J.hand.v += 1.5 * power; A.F.jolt.hand.v += 1.1 * power; } J.chest.v += 1.1 * power; J.hip.v -= 0.4 * power; });
    return k;
  }
  /** Zweiter Schlag mit der linken Klinge, kaum dass der erste sitzt. */
  echo(A: Side, k0: number, name: BeatName, onShield: boolean) {
    const D = A.foe, n: BeatName = name === 'links' ? 'rechts' : name === 'stich' ? 'oben' : 'links', b: Beat = BEATS[name === 'links' ? 'oben' : 'rechts'], k = k0 + 0.20, W = left(b.wind), H = left(b.hit), reach = A.F.offTip * 0.7, at = A.T, dt = D.T; this.marks.push([k, 'echo']); void n;
    at.key(k - 0.11, { ...W, lockL: 0, twist: 0.45 }).key(k, { ...H, lockL: 1, twist: -0.30, lean: 0.32 }, true).key(k + 0.05, { lockL: 0 }).key(k + 0.24, OFF_GUARD); const M = () => { const y = A.F.yaw; return A.F.pos.clone().lerp(D.F.pos, 0.56).add(V(Math.cos(y) * 0.10, b.y - 0.02, -Math.sin(y) * 0.10)); };
    if (!onShield) dt.key(k - 0.02, { ...BEATS.links.parry, lock: 1, cut: 1 }, true).key(k + 0.05, { lock: 0 }); this.on(k - 0.12, () => { this.w.sound('swing', 0.8); A.F.reachL = reach; A.F.targetL = onShield ? () => D.F.shieldPoint(-0.4, 0.4, 0) : M; if (!onShield) { D.F.target = M; D.F.reach = D.F.length.blade * 0.5; } });
    this.on(k, () => { const J = D.F.jolt; this.w.sound(onShield ? 'wood' : 'metal', 0.7); this.w.chips(onShield ? D.F.shieldPoint(-0.4, 0.4, 0) : M(), V(0, 0.6, 0), 9, onShield ? 'wood' : 'spark'); J.chest.v += 0.9; J.hand.v += onShield ? 0 : 1; J.shieldZ.v -= onShield ? 1.3 : 0; }); return k;
  }
  /** Klinge an Klinge, Gesicht an Gesicht. Dann stößt oder köpft einer den anderen weg. */
  bind(A: Side, k: number): { t: number; next?: Side } {
    const D = A.foe, w = this.rnd() < 0.5 ? A : D, l = w.foe; this.beat(A, k, 'rechts', 0, false, 1.1); this.note(A, 'bindung'); const hold = this.j(0.38, 0.62), e = k + hold, ga = A.T.last('adv'), gd = D.T.last('adv');
    for (const x of [A, D]) { x.T.cut(k + 0.02, 'lock'); x.T.key(k + 0.03, { lock: 1 }).key(e - 0.04, { lock: 1, lean: 0.36, crouch: 0.16, twist: 0.1 }).key(e, { lock: 0 }); } A.T.key(e - 0.08, { adv: ga + 0.10 }); D.T.key(e - 0.08, { adv: gd + 0.10 });
    for (let i = 1; i < 5; i++) this.on(k + (hold * i) / 5, () => { for (const x of [A, D]) { x.F.jolt.hand.v += this.jr(-0.9, 0.9); x.F.jolt.chest.v += this.jr(-0.7, 0.7); } this.w.chips(A.F.contact(), V(0, 0.5, 0), 2, 'spark'); });
    const head = this.rnd() < 0.45; this.note(w, head ? 'kopfstoß' : 'stoß'); const dv = l.T.last('adv'); w.T.key(e + 0.10, head ? { nod: 0.55, lean: 0.58, crouch: 0.12, adv: w.T.last('adv') + 0.12 } : { sz: 0.66, sy: 1.22, hz: 0.55, hy: 1.25, lean: 0.42, twist: -0.1, adv: w.T.last('adv') + 0.12 }, true);
    this.on(e + 0.10, () => { const J = l.F.jolt; J.head.v += head ? 9 : 3; J.chest.v += 4.6; J.shieldZ.v -= 1.5; this.w.sound('flesh', 0.5); this.w.shake(0.5); if (head) { l.F.blood.add(V(0.0, 1.58, 0.10), 0.035, 0.1); this.w.blood.spray(l.F.bodyPoint('head', V(0, 1.6, 0.12)), V(0.2, 0.5, 0.5).applyAxisAngle(UP, l.F.yaw), 12, 1.3, 0.4); l.hurt += 0.2; } });
    this.stagger(l, e + 0.10, dv); this.recover(w, e + 0.16, e + 0.42); return { t: e + 0.28, next: this.rnd() < 0.75 ? w : undefined };
  }
  /** Drehhieb, der andere taucht darunter weg und ist nun dran. */
  duck(A: Side, t: number): { t: number; next?: Side } {
    const D = A.foe, k = this.whirl(A, t, 0.62), g = this.guard(D); this.note(A, 'drehhieb'); this.note(D, 'duckt sich'); this.marks.push([k, 'duck']); D.T.cut(k - 0.24, 'crouch', 'lean', 'nod', 'sy'); D.T.key(k - 0.04, { crouch: 0.42, lean: 0.52, nod: 0.12, stride: 0.72, ...(D.shield ? { sy: 0.78, sz: 0.44 } : {}) }).key(k + 0.10, { crouch: 0.40 }).key(k + 0.34, { crouch: g.crouch!, lean: g.lean!, nod: 0, stride: g.stride!, ...(D.shield ? { sy: g.sy! } : {}) });
    this.recover(A, k + 0.20, k + 0.55); return { t: k + 0.10, next: D };
  }
  /** Einmal um die eigene Achse, von oben gesehen im Uhrzeigersinn; die Klinge kommt von außen herum. Trifft bei `t + dur`. */
  whirl(A: Side, t: number, dur: number, near = 0.57) {
    const T = A.T, k = t + dur, v = T.last('turn'), foe = A.foe.T.get('adv', k), len = A.F.length.blade; T.cut(t);
    T.key(t + dur * 0.28, { hx: -0.46, hy: 1.26, hz: 0.24, dx: -0.62, dy: 0.10, dz: 0.78, ex: -0.8, ey: -0.4, ez: -0.5, twist: 0.45, hips: 0.1, lean: 0.10, crouch: 0.13, stride: 0.34, width: 0.42, lock: 0, cut: 1, kick: 0, turn: v - 0.7, ...(A.shield ? { sx: 0.24, sy: 1.12, sz: 0.34, syaw: 0.2 } : { sx: 0.30, sy: 1.2, sz: 0.25 }) }).key(t + dur * 0.62, { turn: v - 3.5, hy: 1.34, hx: -0.52, adv: -foe - near - len * 0.68 - 0.12 }).key(k, { turn: v - 2 * Math.PI + 0.72, twist: -0.30, lean: 0.20, hx: -0.44, hy: 1.32, hz: 0.42, dx: -0.56, dy: 0.0, dz: 0.83, adv: -foe - near - len * 0.68 }, true).key(k + 0.26, { turn: v - 2 * Math.PI, stride: 0.6 });
    this.on(t + dur * 0.45, () => this.w.sound('swing', 1.4)); return k;
  }
  /** Aus dem Lauf hochspringen und von oben zuschlagen; der andere fängt es mit Schild oder Klinge und geht in die Knie. */
  leapIn(A: Side, t: number) {
    const D = A.foe, k = this.leap(A, t, 1.42), g = this.guard(D); this.note(A, 'sprung'); this.marks.push([k, 'leap']); A.T.key(k - 0.12, { ...BEATS.oben.wind, cut: 1, lock: 0 }).key(k, { ...BEATS.oben.hit, hy: 1.55, lock: 0, cut: 1 }, true); D.T.cut(k - 0.25);
    D.T.key(k - 0.03, D.shield ? { sy: g.sy! + 0.24, sz: 0.44, spitch: -0.55, crouch: 0.16, lean: 0.10, nod: -0.1 } : { ...BEATS.oben.parry, cut: 1 }).key(k + 0.13, { crouch: 0.36, lean: 0.24, stride: 0.72, ...(D.shield ? { sy: g.sy! + 0.02 } : { hy: 1.35 }) }); this.on(k, () => { this.hitFx(A, D.shield ? 'wood' : 'metal', 1.4); this.w.shake(1); const J = D.F.jolt; J.shieldZ.v -= 3; J.chest.v += 3; J.hip.v -= 1.2; });
    this.recover(D, k + 0.24, k + 0.5); this.recover(A, k + 0.18, k + 0.42); return k + 0.30;
  }
  /** Absprung bei t; gibt den Augenblick des Treffers zurück, kurz vor der Landung. `gap` = Abstand dann. */
  leap(A: Side, t: number, gap: number, high = 0.62) {
    const T = A.T, k = t + 0.50, foe = A.foe.T.get('adv', k); T.cut(t); T.hold(t, 'rise'); T.key(t + 0.10, { crouch: 0.22, lean: 0.22 }).key(t + 0.12, { rise: 0 }).key(t + 0.32, { rise: high, crouch: 0.04, lean: -0.10 }).key(k, { rise: high * 0.42, adv: -foe - gap }).key(k + 0.11, { rise: 0, crouch: 0.26 }).key(k + 0.12, { rise: 0 }); T.key(t + 0.34, { hx: -0.24, hy: 1.98, hz: -0.04, dx: -0.05, dy: 0.4, dz: -0.9, ex: -1, ey: 0, ez: 0.2, twist: -0.42, cut: 1, lock: 0, ...(A.shield ? { sx: 0.34, sy: 1.15, sz: 0.34, syaw: 0.4 } : { sx: 0.35, sy: 1.5, sz: 0.3 }) });
    this.on(k + 0.11, () => { A.F.jolt.hip.v -= 0.8; this.w.sound('fall', 0.5); this.w.shake(0.6); }); return k;
  }
  /** Vom aufrechten Speer in die Kampfhaltung. */
  shoulder(x: Side, t: number) { const g = this.guard(x); if (x.weapon === 'blade') x.T.key(t + 0.30, g); else if (x.style.over) { x.T.key(t + 0.15, { hx: -0.44, hy: 1.34, hz: 0.02, dx: 0, dy: 1, dz: 0.1, gripR: 0.35 }).key(t + 0.17, { over: 0 }).key(t + 0.171, { over: 1 }).key(t + 0.38, g); } else x.T.key(t + 0.17, { hx: -0.40, hy: 1.12, hz: 0.02, dx: 0.05, dy: 0.5, dz: 0.8 }).key(t + 0.36, g); }
  step(x: Side, t0: number, t1: number, adv: number) { x.T.hold(t0, 'adv'); x.T.key(t1, { adv }); }

  /** Ein Schlagabtausch. `next` ist gesetzt, wenn einer eine Lücke gerissen hat und sofort nachsetzen darf. */
  exchange(A: Side, t: number, fix?: [string, Answer, string?]): { t: number; next?: Side } {
    const D = A.foe, W = this.choice.winner === 'roman' ? this.a : this.b, both = A.shield && D.shield;
    const name = fix ? fix[0] : this.pick(this.fresh(A, A.weapon === 'spear' ? (A.style.over ? { overHigh: 2, overLow: 1.2, overMid: 1, throwSpear: this.gap(t) > 2 ? 0.7 : 0, bash: 0.35, kick: 0.5 } : { underMid: 2, underLow: 1.1, underHigh: 1.1, throwSpear: this.gap(t) > 2 ? 0.35 : 0, bash: 0.35, kick: 0.5 }) : this.can(A, { thrust: 1.7, slash: 1.5, backhand: 1, stabOver: 1, legCut: 0.9, bash: both ? 1.2 : 0, kick: 0.9 })));
    if (name === 'bash' && A.shield) return this.bash(A, t, false); if (name === 'kick' || name === 'bash') return this.kick(A, t, false);
if (name === 'throwSpear') { t = this.throwSpear(A, t, this.pick<'deflect' | 'stick' | 'dodge'>(D.shield ? { deflect: 1, stick: 1.2, dodge: 0.7 } : { dodge: 1 })); return { t: this.rush(A, t, 'blade'), next: A }; }
    const m = ATTACKS[name as keyof typeof ATTACKS], answers: Partial<Record<Answer, number>> = D.shield ? { block: 1.4, deflect: 1.4, back: 0.4, side: 1 } : { back: 1, side: 2 };
    if (A.weapon === 'blade' && D.weapon === 'blade') answers.parry = D.shield ? 0.8 : 2.4;
    answers.graze = D === W ? 0.45 : 0.9; if (A.hurt + D.hurt > 1.4) answers.graze = 0.15;
    if (A.weapon === 'spear' && D.shield && m.aim !== 'low') { if (A.F.kind.lance === 'pilum' && !A.style.over) answers.pilumBreaks = 3; if (D.weapon === 'blade') answers.chop = 3; if (m.aim === 'mid' || !A.style.roman) answers.stamp = D.weapon === 'blade' ? 1.6 : 1.4; }
    const ans = fix ? fix[1] : this.pick(answers); return this.strike(A, name as keyof typeof ATTACKS, ans, t);
  }
  /** Nicht zweimal hintereinander dasselbe. */
  fresh(A: Side, w: Record<string, number>) { const o = { ...w }; A.memory.slice(-2).forEach((m, i) => { if (m in o) o[m] *= i ? 0.12 : 0.35; }); return o; }

  // ---------- Angriff und Antwort ----------
  strike(A: Side, name: keyof typeof ATTACKS, ans: Answer, t: number): { t: number; next?: Side } {
    const D = A.foe, m: Attack = ATTACKS[name], at = A.T, dt = D.T; this.note(A, name); this.note(D, ans); A.memory.push(name);
    const slowF = 1 + 0.3 * A.tired + this.j(-0.12, 0.14), tw = t + m.wind * slowF, th = tw + m.hit * (1 + 0.15 * A.tired), len = A.F.length[A.weapon], cutLen = len * (A.weapon === 'blade' && A.F.bite || 0.68), body = ans === 'graze', onShield = D.shield && (ans === 'block' || ans === 'deflect' || ans === 'pilumBreaks' || ans === 'chop' || ans === 'stamp');
    const u = m.u + this.j(-0.14, 0.14), v = m.v + this.j(-0.08, 0.08), stick = ans === 'pilumBreaks' ? 0.10 : ans === 'chop' || ans === 'stamp' ? 0.05 : 0;
    this.marks.push([th, name]); // Erst die Antwort (davon hängt ab, wo die Spitze landet), dann der Stoß
    this.answer(D, m, ans, t, th); let foeAdv = ans === 'back' ? dt.get('adv', t) : dt.get('adv', th);
    const reach = m.cut ? cutLen + m.arm : len + m.arm, dist = body ? reach + 0.20 : reach + (D.shield || ans !== 'parry' ? 0.52 : 0.40) - stick, give = at.get('adv', t) - (-dist - foeAdv); if (give > 0.05) { foeAdv -= give; dt.cut(t, 'adv'); dt.key(th - 0.02, { adv: foeAdv }); } // der Bedrängte macht der langen Waffe Platz, nicht der Angreifer
    const adv = -dist - foeAdv; at.cut(t); this.style(A, m, t, tw);
    const from = at.get('adv', t); at.key(tw, { ...m.windup, adv: from < adv - 0.45 ? adv - 0.30 : Math.min(from - 0.03, adv - 0.15), lock: 0, u, v, depth: 0, cut: m.cut ? 1 : 0 });
    const graze = GRAZE[m.aim], live = onShield || body || ans === 'parry';
    this.on(tw - 0.02, () => { this.w.sound('swing', 0.9); A.F.reach = m.cut ? cutLen : len; A.F.target = body ? () => D.F.bodyPoint(graze.bone, graze.at) : ans === 'parry' ? () => V(0, D.F.length.blade * 0.55, 0).applyMatrix4(D.F.blade.matrixWorld) : (uu, vv, d) => D.F.shieldPoint(uu, vv, d); });
    at.key(th, { ...m.strike, adv, lock: live ? 1 : 0, depth: stick }, true);
    const back = V(0, 0.4, -1), J = D.F.jolt, p = m.power * (A.style.roman ? 1.05 : 1);
    if (ans === 'graze') {
      D.hurt += 0.45; this.note(D, 'verletzt'); this.on(th, () => { this.w.sound('flesh', 0.7); D.F.blood.add(graze.at, graze.size * 1.35, 0.14); this.drip(D.F, graze.bone, graze.at, th); this.w.blood.spray(A.F.tipWorld(), V(0.4, 0.4, 0.3).applyAxisAngle(UP, A.F.yaw), 40, 2.0, 0.6); J.hip.v -= 0.7; J.twist.v += m.aim === 'low' ? 1 : 4; J.chest.v += 1.2; A.F.bladeBlood.value = Math.max(A.F.bladeBlood.value, 0.35); });
      at.key(th + 0.16, { lock: 0 }); at.key(th + 0.16, { lock: 0 }); this.recover(A, th + 0.18, th + 0.48); this.reel(D, m.aim, th); return { t: th + 0.42, next: this.rnd() < 0.5 ? D : A };
    }
    if (ans === 'back' || ans === 'side') { at.key(th + 0.14, { lean: (m.strike.lean ?? 0.3) + 0.06 }); this.recover(A, th + 0.18, th + 0.5); return { t: th + 0.14, next: this.rnd() < 0.8 ? D : undefined }; }
    if (ans === 'parry') { this.on(th, () => { this.hitFx(A, 'metal', 1.1); D.F.jolt.hand.v += 1.6; A.F.jolt.hand.v += 1.4; }); at.key(th + 0.08, { lock: 0 }); this.recover(A, th + 0.1, th + 0.5); this.recover(D, th + 0.12, th + 0.45); return { t: th + 0.3, next: this.rnd() < 0.5 ? D : A }; }
    this.on(th, () => { this.hitFx(A, A.weapon === 'blade' ? 'metal' : 'wood', p); J.shieldZ.v -= 1.8 * p; J.shieldPitch.v += (m.aim === 'high' ? -3 : 1.5) * p; J.shieldYaw.v += this.jr(-3, 3) * p; J.chest.v += 1.4 * p; J.hip.v -= 0.65 * p; });
    if (ans === 'pilumBreaks') return this.pilumBreaks(A, th); if (ans === 'chop') return this.chop(A, th); if (ans === 'stamp') return this.stamp(A, th);
    if (ans === 'deflect') { // zur Seite geschoben: der Angreifer steht kurz offen
      at.key(th + 0.16, { lock: 1, u: u + 0.45, v: v + 0.1 }).key(th + 0.30, { lock: 0, u: 0.95, lean: 0.4, twist: 0.7 }); dt.key(th + 0.20, { syaw: 0.55, sx: this.guard(D).sx! + 0.12, twist: 0.1 }); this.recover(A, th + 0.32, th + 0.66); this.recover(D, th + 0.34, th + 0.58); return { t: th + 0.26, next: this.rnd() < 0.8 ? D : undefined }; }
    at.key(th + 0.10, { lock: m.cut ? 0 : 1 }).key(th + 0.22, { lock: 0 }); const combo = this.rnd() < 0.35 + 0.35 * A.nerve - 0.3 * A.tired; this.recover(A, th + 0.14, th + 0.40, 0.05); this.recover(D, th + 0.18, th + 0.46);
    return { t: th + (combo ? 0.24 : 0.32), next: combo ? A : D };
  }
  jr(a: number, b: number) { return a + Math.random() * (b - a); }
  /** Speer in der Hand umgreifen, falls die Aktion von oben/unten kommt. */
  style(A: Side, m: Attack, t: number, tw: number) { const o = A.T.get('over', t) > 0.5, want = m.over ?? o; if (o !== want) { const x = t + (tw - t) * 0.45; A.T.key(x, { over: o ? 1 : 0, gripR: 0.5 }).key(x + 0.001, { over: want ? 1 : 0 }); } A.T.key(tw, { gripR: 1 }); }
  /** Zurück in die eigene Kampfhaltung; `drift` = dabei vor oder zurück. */
  recover(x: Side, t0: number, t1: number, drift = 0) { x.T.hold(t0, 'adv', 'lat'); const over = x.T.get('over', t0) > 0.5, want = x.weapon === 'spear' && x.style.over; if (over !== want) { const m = (t0 + t1) / 2; x.T.key(m, { over: over ? 1 : 0 }).key(m + 0.001, { over: want ? 1 : 0 }); } x.T.key(t1, { ...this.guard(x), adv: x.T.get('adv', t0) + drift, lock: 0, cut: 0, kick: 0 }); }
  answer(D: Side, m: Attack, ans: Answer, t: number, th: number) {
    const T = D.T, g = this.guard(D), start = Math.max(t + 0.02, th - this.j(0.24, 0.34)), adv = T.get('adv', start); T.cut(start);
    if (ans === 'back') { T.key(th - 0.02, { adv: adv - 0.46, lean: -0.10, crouch: g.crouch! + 0.03, ...(D.shield ? { sy: g.sy! + 0.06, sz: 0.34 } : { hy: g.hy! + 0.1 }) }); T.key(th + 0.35, { ...g, adv: adv - 0.40 }); return; }
    if (ans === 'side') { const d = this.rnd() < 0.7 ? 0.40 : -0.36; T.key(th - 0.01, { lat: T.get('lat', start) + d, side: d * 0.6, twist: d > 0 ? -0.62 : 0.2, lean: 0.05, crouch: g.crouch! + 0.06, ...(D.shield ? { syaw: -0.3 } : {}) }); T.key(th + 0.4, { ...g, side: 0 }); return; }
    if (ans === 'parry') { T.key(th, { hx: -0.10, hy: m.aim === 'low' ? 0.95 : 1.34, hz: 0.42, dx: 0.65, dy: 0.85, dz: 0.35, twist: 0.05, lean: 0.12, ...(D.shield ? { syaw: 0.4, sx: 0.28 } : {}) }, true); return; }
    const S = SHIELD[m.aim]; if (ans === 'graze') { T.key(th - 0.02, { ...(D.shield ? { sy: g.sy! + S.late, syaw: m.aim === 'mid' ? 0.5 : 0.1, sx: g.sx! + (m.aim === 'mid' ? 0.16 : 0) } : {}), lean: 0.02, side: 0.15, adv: adv - 0.08 }); return; }
    if (ans === 'open') return;
    T.key(th - 0.03, { sy: g.sy! + S.up, sz: 0.52, spitch: S.pitch, syaw: 0, crouch: g.crouch! + S.crouch, lean: S.lean, nod: S.nod });
  }

  // ---------- Besondere Szenen ----------
  /** Das Pilum bleibt im Schild stecken, verbiegt und bricht: genau dafür war es gebaut. */
  pilumBreaks(A: Side, th: number): { t: number; next?: Side } {
    const at = A.T, d = A.foe.T, D = A.foe, adv = at.get('adv', th), dv = d.get('adv', th), k = th + this.j(0.36, 0.46), s = this.rnd() < 0.7 ? -1 : 1;
    d.key(th + 0.12, { sz: 0.42, adv: dv - 0.05, lean: 0 }).key(k - 0.15, { syaw: -0.42 * s, sx: 0.24, twist: 0.05, lean: -0.05 }).key(k, { syaw: 0.75 * s, sx: s < 0 ? 0.04 : 0.36, twist: 0.7 * s, side: 0.22 * s, sroll: 0.25 * s, adv: dv - 0.10 }, true); at.key(k - 0.15, { lock: 1, lean: 0.30, adv: adv - 0.05 }).key(k, { lock: 1, lean: 0.46, twist: 0.66, adv });
    this.on(k, () => { this.breakSpear(A.F, D.F); A.F.jolt.chest.v -= 2.2; A.F.jolt.twist.v += 3; }); D.F.stuck.push({ o: A.F.spear.head, kind: 'pilum' }); D.loaded = true; D.style.shield -= 0.05;
    at.key(k + 0.02, { lock: 0, hx: -0.12, hy: 1.24, hz: 0.52 }).key(k + 0.24, { adv: adv - 0.20, lean: 0.14, twist: -0.2, hx: -0.42, hy: 1.10, hz: 0.18, dx: 0.1, dy: 0.7, dz: 0.8, stride: 0.6, sx: 0.09, sy: 1.10, sz: 0.46, syaw: -0.05 }); this.recover(D, k + 0.1, k + 0.55);
    const pressed = this.rnd() < 0.7; return { t: this.draw(A, k + 0.16, V(-0.9, 0.6, 0.2)) - (pressed ? 0.24 : 0.06), next: pressed ? D : A };
  }
  /** Der Speer steckt im Schild; ein voller Hieb mit der Klingenmitte schlägt den Schaft durch. */
  chop(A: Side, th: number): { t: number; next?: Side } {
    const D = A.foe, d = D.T, at = A.T, k = th + 0.32, _m = this.marks.push([k, 'chop']), dv = d.get('adv', th), adv = at.get('adv', th); at.key(k, { lock: 1, lean: 0.36, adv: adv - 0.02 });
    d.key(th + 0.16, { syaw: 0.46, sx: 0.22, sy: this.guard(D).sy! - 0.02, spitch: 0.05, hx: -0.40, hy: 1.88, hz: -0.12, dx: -0.15, dy: 0.75, dz: -0.65, ex: -1, ey: 0.1, ez: 0, twist: -0.62, lean: -0.06, adv: dv + 0.06, lock: 0, cut: 1 });
    this.on(th + 0.17, () => { this.w.sound('swing', 1.4); D.F.reach = D.F.length.blade * 0.6; D.F.target = () => V(0, 0.56, 0).applyMatrix4(A.F.spear.whole.matrixWorld); });
    d.key(k, { lock: 1, cut: 1, hx: -0.12, hy: 1.30, hz: 0.46, dx: 0.5, dy: 0.12, dz: 0.9, twist: 0.45, lean: 0.38, crouch: 0.2 }, true).key(k + 0.09, { lock: 0, hx: 0.10, hy: 0.72, hz: 0.34, dx: 0.85, dy: -0.45, dz: 0.4, twist: 0.7, lean: 0.46 });
    this.on(k, () => { this.breakSpear(A.F, null); A.F.jolt.chest.v -= 1.8; A.F.jolt.hand.v += 2; }); this.recover(D, k + 0.14, k + 0.42); return this.stump(A, k);
  }
  /** Der Speer steckt; der Schild drückt ihn herunter, ein Tritt zerbricht ihn. */
  stamp(A: Side, th: number): { t: number; next?: Side } {
    const D = A.foe, d = D.T, at = A.T, k = th + 0.46, _m = this.marks.push([k, 'stamp']), dv = d.get('adv', th), adv = at.get('adv', th); at.key(th + 0.24, { lock: 1, hy: 1.18, lean: 0.42, adv: adv - 0.02 }).key(k, { lock: 1, lean: 0.46 });
    d.key(th + 0.24, { sy: 0.68, sz: 0.30, spitch: 0.22, syaw: 0.70, sx: 0.50, crouch: 0.10, lean: 0.14, adv: dv - 0.04, side: 0.2, twist: 0.15 }); D.T.key(th + 0.12, { kick: 0 }).key(th + 0.30, { kick: 1, ky: 0.42 }).key(k, { kick: 1, ky: 0.0 }, true).key(k + 0.08, { ky: -0.35 }).key(k + 0.3, { kick: 0 });
    this.on(th + 0.10, () => { D.F.kickAt = (up) => V(0, 0.62, 0).applyMatrix4(A.F.spear.whole.matrixWorld).add(V(0, up + 0.05, 0)); });
    this.on(k, () => { this.breakSpear(A.F, null); A.F.jolt.chest.v += 2.5; A.F.jolt.hand.v += 2.5; }); this.recover(D, k + 0.24, k + 0.48); return this.stump(A, k);
  }
  /** Mit dem Stumpf in der Hand: nach dem Gegner werfen und zur Klinge greifen. */
  stump(A: Side, k: number): { t: number; next?: Side } {
    const at = A.T, D = A.foe, adv = at.get('adv', k); at.key(k + 0.03, { lock: 0, hx: -0.14, hy: 1.36, hz: 0.52, dy: -0.4 }).key(k + 0.20, { hx: -0.40, hy: 1.30, hz: 0.10, dx: 0, dy: 0.3, dz: 1, adv: adv - 0.20, lean: 0, twist: -0.3, stride: 0.6, sx: 0.12, sy: 1.10, sz: 0.46, syaw: 0 });
    if (this.rnd() < 0.55) { const d = this.rnd() < 0.7; return { t: this.draw(A, k + 0.16, V(-0.8, 0.5, 0.3)) - (d ? 0.24 : 0.06), next: d ? D : A }; }
    at.key(k + 0.28, { hz: -0.12, hy: 1.55, gripR: 1 }).key(k + 0.38, { hx: -0.24, hy: 1.42, hz: 0.42, gripR: 0.2 }, true); if (D.shield) { D.T.hold(k + 0.4, 'sy', 'nod'); D.T.key(k + 0.5, { sy: this.guard(D).sy! + 0.13, nod: 0.15 }).key(k + 0.7, { sy: this.guard(D).sy, nod: 0.02 }); } this.on(k + 0.56, () => { this.w.sound('wood', 0.5); D.F.jolt.shieldZ.v -= 0.9; });
    return { t: this.draw(A, k + 0.38, V(0.1, 1.2, 5.2)) - 0.1, next: this.rnd() < 0.5 ? D : A };
  }
  /** Rest des Speers loswerden und die eigene Klinge ziehen: eine halbe Sekunde. */
  draw(A: Side, t: number, fling: THREE.Vector3) {
    const T = A.T; this.on(t, () => { this.toss(A.F, fling); if (fling.z > 3) this.w.sound('swing', 0.7); }); T.cut(t, 'over'); T.key(t, { gripR: 0.3 }); if (T.get('over', t) > 0.5) T.key(t + 0.05, { over: 1 }).key(t + 0.051, { over: 0 }); A.weapon = 'blade'; const e = t + 0.48;
    T.key(t + 0.17, { ...(A.style.roman ? { hx: -0.215, hy: 1.06, hz: 0.11, dx: 0, dy: -1, dz: 0.18, ex: -1, ey: 0.1, ez: -0.7 } : { hx: 0.075, hy: 1.06, hz: 0.18, dx: SAX_DIR.x, dy: SAX_DIR.y, dz: SAX_DIR.z, ex: -1, ey: -0.2, ez: 0.2 }), gripR: 0.4, twist: A.style.roman ? -0.1 : 0.15, over: 0 }).key(t + 0.22, { gripR: 1 }); this.on(t + 0.21, () => { A.F.weapon = 'blade'; this.w.sound('draw', 0.8); });
    T.key(t + 0.33, A.style.roman ? { hx: -0.27, hy: 1.34, hz: 0.10, dx: 0.0, dy: -0.75, dz: 0.55 } : { hx: -0.16, hy: 1.20, hz: 0.36, dx: 0.62, dy: 0.05, dz: 0.55 }).key(e, this.guard(A)); return e;
  }
  /** Schildstoß: der Buckel trifft, der andere taumelt. `open` = seine Deckung reißt ganz auf. */
  bash(A: Side, t: number, open: boolean): { t: number; next?: Side } {
    const D = A.foe, r = A.T, g = D.T, G = this.guard(A), near = A.style.roman ? 1.22 : 1.15, dv = g.get('adv', t), far = Math.max(0, this.gap(t) - near - 0.7), run = far * 0.20; this.note(A, open ? 'schildstoß!' : 'schildstoß'); A.memory.push('bash'); r.cut(t); if (run > 0.05) { r.key(t + run, { adv: -near - 0.55 - dv }); t += run; } r.cut(t);
    r.key(t + 0.13, { sz: 0.34, twist: -0.1, lean: 0.10, sy: G.sy! + 0.08, hx: -0.36, hy: 1.02, hz: -0.20, dy: 0.10, crouch: 0.16, adv: -near - 0.42 - dv }).key(t + 0.27, { sz: 0.70, sy: G.sy! + 0.12, twist: -0.50, lean: 0.38, adv: -near - dv, stride: 0.80, spitch: -0.10 }, true); const k = t + 0.27; this.marks.push([k, 'bash']);
    const p = open ? 1.2 : 0.75; this.on(k, () => { this.w.sound('metal', p); this.w.sound('wood', p); this.w.shake(0.9 * p); const J = D.F.jolt; J.chest.v += 4.4 * p; J.head.v += 4 * p; J.shieldZ.v -= 2.8 * p; J.shieldYaw.v += 4 * p; this.w.chips(D.F.shieldHeld ? D.F.shieldPoint(0, 0, 0) : D.F.bodyPoint('spine3', V(0, 1.3, 0.15)), V(0, 0.5, 0), 6, 'spark'); });
    g.cut(k - 0.1); if (open) this.stagger(D, k, dv); else { g.key(k + 0.2, { adv: dv - 0.42, lean: -0.12 }); this.recover(D, k + 0.22, k + 0.5); }
    this.recover(A, k + 0.10, k + 0.36); return { t: k + (open ? 0.18 : 0.30), next: this.rnd() < 0.75 ? A : undefined };
  }
  /** Tritt gegen den Schild (oder in den Bauch, wenn keiner mehr da ist). */
  kick(A: Side, t: number, open: boolean): { t: number; next?: Side } {
    const D = A.foe, r = A.T, g = D.T, near = D.shield ? 1.16 : 0.92, dv = g.get('adv', t), far = Math.max(0, this.gap(t) - near - 0.6), run = far * 0.20; this.note(A, open ? 'tritt!' : 'tritt'); A.memory.push('kick'); r.cut(t); if (run > 0.05) { r.key(t + run, { adv: -near - 0.45 - dv }); t += run; } r.cut(t);
    const k = t + 0.32; this.marks.push([k, 'kick']); r.key(t + 0.18, { kick: 1, ky: -0.12, kz: -0.45, lean: -0.05, twist: -0.2, adv: -near - 0.22 - dv, sz: 0.34, sx: 0.26, hz: -0.05, stride: 0.3 }).key(k, { kick: 1, ky: 0, kz: 0, lean: -0.24, crouch: 0.03, adv: -near - dv }, true).key(k + 0.12, { kz: -0.15 }).key(k + 0.34, { kick: 0 }); r.hold(t, 'kick');
    this.on(t, () => { A.F.kickAt = (up, z) => (D.F.shieldHeld ? D.F.shieldPoint(0, -0.22, 0) : D.F.bodyPoint('spine1', V(0, 1.12, 0.14))).add(V(0, up, z).applyAxisAngle(UP, A.F.yaw)); });
    const p = open ? 1.25 : 0.8; this.on(k, () => { this.w.sound('wood', p); this.w.sound('fall', 0.4); this.w.shake(0.8 * p); const J = D.F.jolt; J.chest.v += 3.6 * p; J.hip.v -= 1.6 * p; J.shieldZ.v -= 3 * p; }); g.cut(k - 0.08); if (open) this.stagger(D, k, dv); else { g.key(k + 0.22, { adv: dv - 0.55, lean: -0.10 }); this.recover(D, k + 0.24, k + 0.54); }
    this.recover(A, k + 0.24, k + 0.48, 0.12); return { t: k + (open ? 0.26 : 0.36), next: this.rnd() < 0.7 ? A : undefined };
  }
  stagger(D: Side, k: number, dv: number) { D.T.key(k + 0.26, { adv: dv - 0.40, lean: -0.24, twist: 0.35, hx: -0.62, hy: 1.36, hz: 0.10, dx: -0.5, dy: 0.6, dz: 0.6, ...(D.shield ? { sx: 0.50, sy: 1.06, sz: 0.22, syaw: 1.05, sroll: 0.35 } : { sx: 0.52, sy: 1.25, sz: 0.1 }), crouch: 0.12, nod: -0.1 }).key(k + 0.62, { adv: dv - 0.34, lean: -0.10 }); }

  /** Wurf. Danach ist die Speerhand leer und der Werfer zieht die Klinge. */
  throwSpear(A: Side, t: number, res: 'deflect' | 'stick' | 'dodge' | 'kill', running = false) {
    const D = A.foe, T = A.T, d = D.T, adv = T.get('adv', t); this.note(A, 'wurf'); this.note(D, res); T.cut(t); const o = T.get('over', t) > 0.5; if (!o) T.key(t + 0.08, { over: 0, gripR: 0.5, hy: 1.35, hx: -0.42, dy: 0.7 }).key(t + 0.081, { over: 1 });
    T.key(t + 0.24, { over: 1, gripR: 1, hx: -0.36, hy: 1.70, hz: -0.44, dx: 0.06, dy: 0.10, dz: 1, ex: -1, ey: -0.3, ez: -0.4, twist: -0.95, hips: -0.6, lean: -0.14, adv: adv + 0.12, stride: 0.72, sx: 0.12, sz: 0.52, syaw: -0.2, crouch: 0.1 }); const r = t + 0.38;
    T.key(r, { hx: -0.10, hy: 1.66, hz: 0.52, twist: 0.62, hips: 0.25, lean: 0.34, adv: adv + 0.45, stride: 0.95, sx: 0.36, sz: 0.16, syaw: 0.5 }, true).key(r + 0.03, { gripR: 0.1 }).key(r + 0.12, { hy: 1.05, hz: 0.55, hx: 0.05, lean: 0.46 }); A.weapon = 'blade';
    const g = this.guard(D), dist = this.gap(r) - 1.1, fly = clampN(dist / 16, 0.10, 0.4), k = r + fly, wound = V(-0.045, 1.30, 0.13), miss = this.rnd() < 0.5 ? 0.55 : -0.5; d.cut(k - 0.3, ...CHANNELS.filter((c) => !running || !['adv', 'stride', 'lean', 'hips'].includes(c)));
    if (res === 'deflect') d.key(k, { sy: g.sy! + 0.10, sz: 0.52, syaw: -0.25, crouch: g.crouch! + 0.05, lean: 0.16 }).key(k + 0.14, { syaw: 0.55, sx: g.sx! + 0.12, twist: 0.2 }); if (res === 'stick') d.key(k, { sy: g.sy! + 0.08, sz: 0.50, crouch: g.crouch! + 0.07, lean: 0.18, nod: 0.15 }).key(k + 0.12, { sz: 0.32, lean: 0.02 });
    if (res === 'dodge') d.key(k - 0.02, { lat: d.get('lat', k - 0.3) + miss, side: miss * 0.7, crouch: g.crouch! + 0.14, lean: 0.15, twist: -miss }); if (res === 'kill') d.key(k - 0.02, { ...(D.shield ? { sy: g.sy! - 0.10, syaw: 0.75, sx: 0.42, sz: 0.28 } : {}), lean: 0 }); else if (running) d.key(k + 0.4, { sy: g.sy, sz: g.sz, syaw: g.syaw, nod: 0 }); else this.recover(D, k + 0.16, k + 0.42);
    this.on(r, () => { const F = A.F, w = F.spear.whole; this.w.sound('swing', 1.3); this.w.scene.attach(w); F.weapon = 'none'; const from = V(0, F.length.spear, 0).applyMatrix4(w.matrixWorld);
      const aim = D.F.pos.clone(), ahead = V(Math.sin(F.yaw), 0, Math.cos(F.yaw)); this.flights.push({ o: w, from, t0: r, t1: k, tip: F.length.spear, arc: 0.10 + dist * 0.025, to: res === 'kill' ? () => D.F.bodyPoint('spine3', wound) : res === 'dodge' ? () => aim.clone().setY(1.35).addScaledVector(ahead, -0.2) : () => D.F.shieldPoint(-0.15, res === 'stick' ? 0.32 : 0.2, 0),
        land: (dir) => { if (res === 'kill') { D.F.impale(w, 'spine3', 0.10, dir); this.w.sound('flesh', 1.2); return; }
          if (res === 'stick') { w.position.addScaledVector(dir, 0.13); w.updateMatrixWorld(true); D.F.shield.attach(w); D.F.stuck.push({ o: w, kind: A.F.kind.lance }); this.w.sound('wood', 1.3); this.w.chips(D.F.shieldPoint(-0.15, 0.32, 0), V(0, 0.4, 0), 9, 'wood'); const J = D.F.jolt; J.shieldZ.v -= 2.4; J.chest.v += 1.8; J.hip.v -= 1; return; }
          const push = (v: THREE.Vector3, spin: THREE.Vector3) => this.w.props.push({ o: w, p: w.position, v, w: spin, flat: 'rod', half: 0.9, rest: false });
          if (res === 'deflect') { this.w.sound('metal', 1); this.w.sound('wood', 0.8); this.w.chips(D.F.shieldPoint(-0.15, 0.2, 0), V(0, 0.6, 0), 14, 'spark'); D.F.jolt.shieldZ.v -= 1.8; push(dir.clone().multiplyScalar(-0.8).add(V(this.jr(-1, 1), 2.6, 0)).add(V(Math.cos(A.F.yaw), 0, -Math.sin(A.F.yaw)).multiplyScalar(1.8)), V(this.jr(-6, 6), 3, this.jr(4, 8))); } else push(dir.clone().multiplyScalar(6.5), V(0.3, 0, 0.3)); } }); });
    this.kills = k;
    if (res === 'kill') return k; if (res === 'stick') { D.loaded = true; if (!running && this.rnd() < 0.22) { this.on(k + 0.36, () => this.dropShield(D.F, V(0.9, 0.7, 0.6))); D.shield = false; this.note(D, 'schild weg'); d.key(k + 0.3, { sx: 0.42, sy: 1.10, sz: 0.42, syaw: 0.7 }); this.recover(D, k + 0.38, k + 0.6); } else D.style.shield -= 0.08; }
    this.reach = this.draw(A, r + 0.08, V()); return k;
  }
  kills = 0; private reach = 0;
  /** Losrennen und mit voller Wucht ankommen: mit dem Speer voraus oder die Klinge im Lauf gezogen. */
  rush(A: Side, t: number, w: 'spear' | 'blade') {
    const D = A.foe, T = A.T, g = this.gap(t), meet = Math.min(w === 'spear' ? 2.45 : 1.72, g - 0.08), dv = D.T.get('adv', t), G = this.guard(D), dur = Math.max(0.14, (g - meet) / 5.2); this.note(A, 'sturm'); T.cut(t, 'adv', 'stride', 'lean', 'crouch', 'hips'); if (dur > 0.3) T.key(t + 0.12, { lean: 0.32, adv: T.get('adv', t) + 0.25, hips: 0 }); T.key(t + dur, { adv: -meet - dv, lean: 0.26, stride: 0.6, hips: -0.2 }); if (w === 'spear') T.key(t + Math.min(0.2, dur * 0.8), RUN(A.style));
    // Der andere sieht ihn kommen und stemmt sich ein
    const see = Math.min(t + 0.3, t + dur * 0.5); D.T.hold(see, 'crouch', 'lean', 'stride', 'adv'); D.T.key(t + dur, { crouch: G.crouch! + 0.06, lean: 0.22, stride: G.stride! + 0.12, adv: dv, ...(D.shield ? { sy: G.sy! + 0.03, sz: 0.48 } : {}) });
    return Math.max(t + dur, w === 'blade' ? this.reach - 0.16 : 0);
  }

  // ---------- Das Ende ----------
  kill(W: Side, t: number): number {
    const end = (this.end = this.choice.end ?? chooseEnd(this, W)); this.story.push('ende ' + end); return ENDS[end].play(this, W, W.foe, t);
  }
  after(W: Side, k: number, at = k + 0.95) { return this.victor(W, at, W.T.get('adv', at - 0.3) - (this.forward ? 0.70 : 0.20)); }
  forward = false; // der andere fällt nach vorn, also Platz machen
  /** Blut an der Klinge und am Sieger. */
  stick(W: Side, L: Side, k: number, bone: string, at: THREE.Vector3, cut = false) { this.slow.push([k - 0.02, k + (cut ? 0.08 : 0.12), 0.38]); this.on(k, () => { this.w.sound('flesh', 1); this.w.shake(0.7); W.F.bladeBlood.value = 0.9; this.w.blood.spray(L.F.bodyPoint(bone, at), V(0.3, 0.4, 0.8).applyAxisAngle(UP, L.F.yaw), 30, 1.6, 0.55); }); this.on(k + 0.45, () => { W.F.shieldBlood.value = 0.8; W.F.blood.add(V(-0.05, 1.32, 0.15), 0.06); W.F.blood.add(V(-0.29, 0.98, 0.01), 0.06); }); }
  /** Tödlich getroffen: Blut, Waffe und Schild fallen, der Mann stürzt. `pull` = wann die Waffe wieder herausgezogen wird. */
  fatal(L: Side, k: number, bone: string, wound: THREE.Vector3, size: number, dir: THREE.Vector3, amount: number, clips: string[], pull: number, pulse = false, from?: number) {
    this.hit = k; this.marks.push([k, 'end']); const F = L.F, T = L.T, belly = bone === 'spine1', adv = T.get('adv', k), clip = clips[Math.floor(this.rnd() * clips.length)], spin = clip === 'deathSpin', d = () => dir.clone().applyAxisAngle(UP, F.yaw); T.cut(k);
    this.on(k, () => { F.blood.add(wound, size, 0.14); F.jolt.chest.v += belly ? -3.2 : 2; F.jolt.head.v += belly ? -4 : 3; }); const spray = (t: number, n: number, v: number) => this.on(t, () => { if (F.weapon !== 'none' || F.dead < 2) this.w.blood.spray(F.bodyPoint(bone, wound), d(), n, v, 0.6); }); spray(k + pull + 0.02, amount, 2.5); if (pulse) { spray(k + pull + 0.24, amount * 0.6, 2.1); spray(k + pull + 0.5, amount * 0.4, 1.7); } this.on(k + pull + 0.02, () => { F.blood.add(V(wound.x + 0.03, wound.y - 0.13, 0.135), size * 1.5, 0.12); if (pull > 0.1) this.w.sound('flesh', 0.7); });
    const fall = k + (from ? 0.62 : spin ? 0.16 : clip === 'deathC' ? 0.05 : pull + this.j(0.10, 0.26));
    if (!from) { if (belly) T.key(k + 0.16, { lean: 0.34, nod: 0.45, crouch: 0.18, hx: -0.40, hy: 1.12, hz: 0.24, twist: 0.05, ...(L.shield ? { sx: 0.44, sy: 0.92, syaw: 0.9 } : {}) }).key(k + 0.5, { lean: 0.38, nod: 0.55, crouch: 0.22, tilt: 0.12 }).key(k + 0.72, { hx: 0.02, hy: 1.10, hz: 0.20, dx: 1, dy: 0, dz: 0.2, ex: -1, ey: -0.6, ez: 0.1, gripR: 0.6, adv: adv - 0.06 }); else T.key(k + 0.18, { nod: -0.22, tilt: 0.3, lean: 0.02, crouch: 0.14, hx: -0.44, hy: 1.02, hz: 0.20, gripR: 0.8, ...(L.shield ? { sy: 0.80 } : {}) }).key(k + 0.55, { hx: 0.02, hy: 1.48, hz: 0.20, dx: 1, dy: 0.2, dz: 0, ex: -1, ey: -0.8, ez: 0.3, gripR: 0.5, adv: adv - 0.2, lean: -0.08, crouch: 0.18 }); }
    this.on(Math.min(fall, k + 0.32), () => this.letGo(F)); this.topple(L, fall, clip, bone, wound, from);
  }
  /** Er fällt: ab jetzt führt die aufgezeichnete Bewegung. `from` = Einstieg, wenn er schon kniet. */
  topple(L: Side, fall: number, clip: string, bone: string, wound: THREE.Vector3, from?: number, quick = 1) {
    const F = L.F, T = L.T; this.forward = clip === 'deathA' || clip === 'deathSpin'; if (L.shield) this.on(fall + 0.05, () => this.dropShield(F)); this.on(fall, () => this.letGo(F));
    const S: Record<string, [number, number, number, number]> = { deathA: [1.62, 4.55, 1.45, -0.24], deathD: [0.5, 2.15, 1.15, 0], deathC: [0.22, 2.4, 1.35, 0], deathSpin: [0.62, 3.2, 1.35, 0] }, [f0, f1, sp, sh] = S[clip], a0 = from ?? f0, len = (f1 - a0) / (sp * quick); T.hold(fall, 'fall', 'fallT'); T.key(fall, { fall: 0, fallT: a0 }).key(fall + (clip === 'deathC' ? 0.16 : from ? 0.42 : 0.28), { fall: 1 }).key(fall + len, { fallT: f1 });
    this.on(fall - 0.01, () => { F.deathClip = { name: clip, turn: 0, shift: V(0, 0, sh) }; }); this.on(fall + 0.3, () => { F.dead = 1; }); this.on(fall + len * 0.42, () => { this.w.sound('fall', 0.8); }); this.on(fall + len * 0.66, () => { this.w.sound('fall', 1); this.w.shake(0.35); const p = F.bodyPoint(bone, V(0, wound.y, 0)); this.w.blood.pool(p.x, p.z, 0.55 + this.jr(0, 0.2)); }); this.dies = fall + len; return this.dies;
  }
  /** Verwundet: er knickt weg, fängt sich und kämpft weiter. */
  reel(D: Side, aim: Attack['aim'], k: number) {
    const T = D.T, adv = T.get('adv', k); T.cut(k + 0.02); T.key(k + 0.14, { adv: adv - 0.18, lock: 0, ...(aim === 'low' ? { crouch: 0.30, lean: 0.34, side: 0.35, nod: 0.25 } : aim === 'high' ? { nod: -0.25, tilt: -0.35, lean: -0.08, twist: 0.45 } : { twist: 0.55, side: 0.30, lean: 0.16, nod: 0.15 }) }); this.recover(D, k + 0.20, k + 0.48, -0.06);
  }
  /** Eine offene Wunde tropft weiter, auch während er kämpft. */
  drip(F: Fighter, bone: string, at: THREE.Vector3, k: number) { for (let i = 1; i < 9; i++) this.on(k + i * this.jr(0.32, 0.5), () => { if (!F.dead) this.w.blood.spray(F.bodyPoint(bone, at), V(0, -0.2, 0), 3, 0.4, 0.12); }); }
  dies = 0;
  victor(W: Side, t: number, adv: number) {
    const k = W.T, g = this.guard(W); k.hold(t - 0.5); k.key(t - 0.05, { rise: 0, ...g, adv, lean: 0.20, nod: 0.18, over: 0, lock: 0, cut: 0, kick: 0, hy: 0.98, hz: 0.14, sy: W.shield ? g.sy! - 0.06 : g.sy }); const e = this.tidy(W, Math.max(t + 0.12, this.dies - 0.75)), roar = this.rnd() < (W.style.roman ? 0.15 : 0.35);
    if (roar) k.key(e, { hx: -0.34, hy: 1.92, hz: 0.05, dx: 0, dy: 1, dz: 0.2, ex: -1, ey: -0.3, ez: 0, lean: -0.12, nod: -0.25, crouch: 0.03, stride: 0.4 }).key(e + 0.8, { hy: 1.86 });
    k.key(e + (roar ? 1.2 : 0.4), { crouch: 0.03, lean: 0.06, nod: 0.18, stride: 0.28, width: 0.30, ...(W.weapon === 'spear' ? { hx: -0.40, hy: 0.94, hz: 0.10, dx: 0, dy: 0.9, dz: 0.4 } : { hx: -0.33, hy: 0.84, hz: 0.10, dx: 0.06, dy: -0.42, dz: 0.9 }), ex: -0.4, ey: -0.5, ez: -1, hips: -0.05, twist: -0.05, ...(W.shield ? { sx: 0.24, sy: 0.90, sz: 0.30, syaw: 0.25, spitch: 0, sroll: 0 } : {}) }); return e + (roar ? 1.3 : 0.55);
  }
  /** Was noch im eigenen Schild hängt, schlägt er ab. Der Stumpf bleibt für den Rest der Partie. */
  tidy(W: Side, t: number): number {
    if (!W.shield || !this.stuckBy(W, t)) return t; const F = W.F, T = W.T, g = this.guard(W), k = t + 0.42, cut = W.weapon === 'blade'; this.note(W, 'schlägt den Schaft ab');
    T.key(t + 0.22, { sx: 0.12, sy: 1.08, sz: 0.50, syaw: 0.35, spitch: 0, lean: 0.16, nod: 0.35, crouch: 0.08, ...(cut ? { hx: -0.40, hy: 1.86, hz: 0.02, dx: -0.2, dy: 0.8, dz: -0.4, ex: -1, ey: 0, ez: 0, twist: -0.45, cut: 1, lock: 0 } : {}) }).key(k, { ...(cut ? { hx: -0.14, hy: 1.30, hz: 0.52, dx: 0.5, dy: 0.0, dz: 0.85, twist: 0.35, lock: 0.6 } : { twist: 0.4, syaw: 0.8 }), lean: 0.28 }, true).key(k + 0.08, { lock: 0, hy: 0.95 }).key(k + 0.34, { ...g, lean: 0.1, nod: 0.1, cut: 0, lock: 0 });
    this.on(k - 0.12, () => { const s = F.stuck[0]; if (s && cut) { F.reach = F.length.blade * 0.7; F.target = () => V(0, -0.38, 0).applyQuaternion(s.o.getWorldQuaternion(new THREE.Quaternion())).add(this.tipOf(s)); } this.w.sound('swing', 1); });
    this.on(k, () => { for (const s of F.stuck.splice(0)) { const tip = this.tipOf(s), q = s.o.getWorldQuaternion(new THREE.Quaternion()), d = s.kind === 'pilum' && s.o === (W.foe.F.spear.head) ? PILUM_BENT.dir.clone().applyQuaternion(q) : V(0, 1, 0).applyQuaternion(q); F.mark(s.kind, tip, d); this.w.chips(tip.clone().addScaledVector(d, -0.35), V(0, 1, 0), 22, 'wood'); if (s.o === W.foe.F.spear.head) s.o.removeFromParent(); else { this.w.scene.attach(s.o); this.w.props.push({ o: s.o, p: s.o.position, v: V(this.jr(-0.6, 0.6), 1.6, 0).add(V(Math.sin(F.yaw), 0, Math.cos(F.yaw))), w: V(3, 1, -5), flat: 'rod', half: 0.8, rest: false }); } } this.w.sound('crack', 1); F.jolt.shieldYaw.v += 3; this.w.shake(0.4); });
    return k + 0.30;
  }
  private stuckBy(W: Side, t: number) { return W.loaded && t > 0; }
  private tipOf(s: Fighter['stuck'][number]) { const o = s.o; o.updateWorldMatrix(true, false); const foe = this.R.spear.head === o || this.G.spear.head === o; return (foe && s.kind === 'pilum' ? PILUM_BENT.tip.clone() : V(0, s.kind === 'pilum' ? this.R.length.spear : this.G.length.spear, 0)).applyMatrix4(o.matrixWorld); }

  // ---------- Folgen ----------
  hitFx(F: Side, kind: 'wood' | 'metal', power: number) { const p = F.F.tipWorld(), d = V(0, 0.4, -1).applyAxisAngle(UP, F.F.yaw); this.w.sound(kind, power); this.w.chips(p, d, kind === 'wood' ? 7 : 16, kind === 'wood' ? 'wood' : 'spark'); if (kind === 'wood') this.w.chips(p, d, 5, 'spark'); this.w.shake(0.25 * power); }
  breakSpear(F: Fighter, stuckIn: Fighter | null) {
    const w = F.spear.whole, p = V(0, 0.32, 0).applyMatrix4(w.matrixWorld); this.w.sound('crack', 1.2); this.w.shake(0.6); this.w.chips(p, V(0, 1, 0), 30, 'wood'); const h = F.spear.head; h.position.setFromMatrixPosition(w.matrixWorld); h.quaternion.setFromRotationMatrix(w.matrixWorld);
    if (stuckIn) { // Spitze bleibt, wo sie steckt; das verbogene Ende hängt nach unten
      const tip = F.tipWorld(), d = V(0, 1, 0).applyQuaternion(h.quaternion); h.quaternion.setFromUnitVectors(PILUM_BENT.dir, d); const low = V(0, 0.2, 0).sub(PILUM_BENT.tip).applyQuaternion(h.quaternion), flat = low.clone().addScaledVector(d, -low.dot(d)), down = V(0, -1, 0).addScaledVector(d, d.y); const a = Math.atan2(d.dot(flat.clone().cross(down)), flat.dot(down)); h.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(d, a)); h.position.copy(tip).sub(PILUM_BENT.tip.clone().applyQuaternion(h.quaternion)); }
    this.w.scene.add(h); h.updateMatrixWorld(true); if (stuckIn) stuckIn.shield.attach(h); else this.w.props.push({ o: h, p: h.position, v: V(0, 0, 1).applyAxisAngle(UP, F.yaw).multiplyScalar(0.9).add(V(this.jr(-0.8, 0.8), 1.9, 0)), w: V(3, 1.5, -5), flat: 'rod', half: 0.4, rest: false });
    w.visible = false; F.man.group.add(F.spear.shaft); F.weapon = 'stub';
  }
  free(o: THREE.Object3D) { this.w.scene.attach(o); }
  toss(F: Fighter, v: THREE.Vector3) { if (F.weapon !== 'stub' && F.weapon !== 'spear') return; const o = F.weapon === 'stub' ? F.spear.shaft : F.spear.whole; this.free(o); F.weapon = 'none'; this.w.props.push({ o, p: o.position, v: v.clone().applyAxisAngle(UP, F.yaw), w: V(2, 0.5, 2.5), flat: 'rod', half: 0.5, rest: false }); }
  /** Geworfen: fliegt mit der Spitze voran zu `to`, dreht sich dabei `spins`-mal. */
  launch(o: THREE.Object3D, tip: number, t0: number, t1: number, to: () => THREE.Vector3, land: (dir: THREE.Vector3) => void, spins = 0) { this.w.scene.attach(o); const from = V(0, tip, 0).applyMatrix4(o.matrixWorld); this.flights.push({ o, from, t0, t1, tip, arc: 0.05, to, land, spins }); this.w.sound('swing', 1.2); }
  /** Die Waffe fliegt im hohen Bogen davon. */
  fling(F: Fighter, v: THREE.Vector3, w: THREE.Vector3) { const o = F.blade; this.free(o); F.weapon = 'none'; this.w.props.push({ o, p: o.position, v: v.applyAxisAngle(UP, F.yaw), w, flat: 'rod', half: 0.3, rest: false }); }
  letGo(F: Fighter) { if (F.weapon === 'none') return; const o = F.weapon === 'blade' ? F.blade : F.weapon === 'stub' ? F.spear.shaft : F.spear.whole, half = F.weapon === 'blade' ? 0.2 : 0.9; this.free(o); F.weapon = 'none'; this.w.props.push({ o, p: o.position, v: V(-0.4, 0.2, 0.2).applyAxisAngle(UP, F.yaw), w: V(1, 1, 3), flat: 'rod', half, rest: false }); }
  dropShield(F: Fighter, v = V(0.5, 0.1, 0.15)) { if (!F.shieldHeld) return; this.free(F.shield); F.shieldHeld = false; this.w.sound('wood', 0.5); this.w.props.push({ o: F.shield, p: F.shield.position, v: v.applyAxisAngle(UP, F.yaw), w: V(0.6, 0.2, -0.8), flat: 'plate', half: 0.5, rest: false }); }

  private walk: { F: Fighter; t0: number; legs: { from: THREE.Vector3; to: THREE.Vector3; t0: number; dur: number; yaw: number }[]; yaw0: number; yaw1: number; end: number } | null = null;
  /** Der Sieger geht auf sein neues Feld, unterwegs hebt er vielleicht etwas auf. Gibt zurück, wann er dort steht. */
  march(to: THREE.Vector3, yaw: number, t: number) {
    const W = this.choice.winner === 'roman' ? this.a : this.b, F = W.F, from = F.pos.clone(), loot = this.prize(W), legs: NonNullable<typeof this.walk>['legs'] = []; let at = from, now = t; const leg = (p: THREE.Vector3, speed: number) => { const d = p.clone().sub(at), L = d.length(), dur = 0.30 + L / speed; legs.push({ from: at.clone(), to: p.clone(), t0: now, dur, yaw: L > 0.15 ? Math.atan2(d.x, d.z) : legs[legs.length - 1]?.yaw ?? F.yaw }); at = p.clone(); now += dur; };
    if (loot) { const p = loot.prop.p.clone().setY(0), d = p.clone().sub(from), L = d.length(); if (L > 0.55) leg(from.clone().addScaledVector(d, (L - 0.45) / L), 2.4); this.stoop(W, now, loot); now += 0.75; } leg(to, 1.75);
    this.walk = { F, t0: t, legs, yaw0: F.yaw - F.tracks.get('turn', t), yaw1: yaw, end: now }; return now + 0.3;
  }
  private walking(at: number) {
    const w = this.walk!, ease = (x: number) => { const k = clampN(x, 0, 1); return k * k * (3 - 2 * k); }, wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x)); let y = w.yaw0, p = w.legs[0].from; for (const l of w.legs) { if (at < l.t0) break; y += wrap(l.yaw - y) * ease((at - l.t0) / 0.32); p = l.from.clone().lerp(l.to, ease((at - l.t0) / l.dur)); } return { at: p, yaw: y + wrap(w.yaw1 - y) * ease((at - w.end + 0.25) / 0.5) };
  }
  /** Beute: was liegt da, das er brauchen kann? */
  private prize(W: Side): { what: 'off' | 'wall' | 'lance'; prop: Prop } | null {
    const L = W.foe, F = W.F, lies = (o: THREE.Object3D) => this.w.props.find((p) => p.o === o && Math.max(Math.abs(p.p.x), Math.abs(p.p.z)) < HALF - 0.3 && p.p.distanceTo(F.pos) < 4); if (F.poled || F.who === 'priest' || F.weapon === 'none') return null;
    const B = lies(L.F.blade), S = lies(L.F.shield), P = lies(L.F.spear.whole), r = this.rnd(), bad = F.scars.length, pick = (what: 'off' | 'wall' | 'lance', prop: Prop) => { prop.keep = true; return { what, prop }; };
    if (!F.shieldHeld && !F.off) { if (B && r < 0.6) return pick('off', B); if (S && r < 0.95) return pick('wall', S); return null; }
    if (F.shieldHeld && bad >= 2 && S && L.F.scars.length < bad && r < 0.7) return pick('wall', S); if (F.shieldHeld && B && F.weapon === 'blade' && r < (W.style.roman ? 0.18 : 0.08)) return pick('off', B); if (F.shieldHeld && P && F.weapon === 'blade' && r < 0.26) return pick('lance', P); return null;
  }
  /** Bücken, greifen, aufrichten. */
  private stoop(W: Side, t: number, x: { what: 'off' | 'wall' | 'lance'; prop: Prop }) {
    const F = W.F, L = W.foe.F, T = W.T, k = t + 0.30, rest = { crouch: 0.04, lean: 0.05, nod: 0.05 }; this.note(W, x.what === 'off' ? 'nimmt das zweite schwert' : x.what === 'wall' ? 'nimmt den schild' : 'nimmt den speer'); T.cut(t); const low = { crouch: 0.44, lean: 0.72, nod: 0.30, stride: 0.62 };
    if (x.what === 'lance') T.key(k, { ...low, hx: -0.20, hy: 0.22, hz: 0.52, dx: 0.5, dy: 0.1, dz: 0.6 }).key(t + 0.72, { ...rest, hx: -0.42, hy: 1.06, hz: 0.11, dx: -0.03, dy: 1, dz: 0.05, gripR: 1 }); else T.key(k, { ...low, sx: 0.18, sy: 0.24, sz: 0.52, gripL: 0.4, qx: -0.7, qy: 0.05, qz: 0.6, ...(x.what === 'off' ? { syaw: 0.2 } : { spitch: 1.2 }) }).key(t + 0.72, { ...rest, ...(x.what === 'off' ? { sx: 0.33, sy: 0.86, sz: 0.14, qx: -0.10, qy: -0.35, qz: 0.9, lx: 0.4, ly: -0.5, lz: -1 } : { ...this.guard({ ...W, shield: true, off: false }), ...rest, sy: 0.92, sz: 0.34 }), gripL: 1 });
    if (x.what !== 'lance') this.on(t + 0.05, () => { if (F.shieldHeld) this.dropShield(F, V(0.8, 0.5, -0.2)); }); this.sorted = false;
    this.on(k + 0.02, () => { const p = this.w.props, i = p.indexOf(x.prop); if (i >= 0) p.splice(i, 1); const o = x.prop.o; if (x.what === 'off') { o.removeFromParent(); F.takeOff(L.kind.blade); W.off = true; } else if (x.what === 'wall') { const scars = L.scars; o.removeFromParent(); F.takeWall(L.kind.wall, scars); W.shield = true; } else { o.removeFromParent(); F.takeSpear(L.kind.lance); W.weapon = 'spear'; } this.w.sound('drop', 0.4); });
  }
  /** Wo die beiden zum Zeitpunkt `at` stehen; die Wege sind geplant, also geht das auch für gleich. */
  where(at: number): [THREE.Vector3, THREE.Vector3] { const go = (F: Fighter, s: number) => (this.walk?.F === F && at >= this.walk.t0 ? this.walking(at).at : this.spot(F, s, at)); return [go(this.R, 1), go(this.G, -1)]; }
  /** Narben im Schild des Siegers. */
  get keepsakes() { return (this.choice.winner === 'roman' ? this.R : this.G).scars; }
  get spoils(): Arms { return (this.choice.winner === 'roman' ? this.R : this.G).holding; }
  spot(F: Fighter, s: number, at: number) { const a = this.facing(at), d = V(Math.sin(a), 0, Math.cos(a)); return this.center.clone().addScaledVector(d, s * F.tracks.get('adv', at)).add(V(d.z, 0, -d.x).multiplyScalar(s * F.tracks.get('lat', at))); }

  facing(t: number) { return this.axis + this.spin.get('turn', t); }
  /** Zeitfaktor (kurze Zeitlupe bei Bruch und Treffer). */
  pace(t: number) { let k = 1; for (const [a, b, s] of this.slow) if (t > a - 0.05 && t < b) k = Math.min(k, s); return k; }
  update(t: number, dt: number) {
    if (this.end) { saw(this.end); this.end = ''; }
    if (!this.sorted) { this.events = [...this.events.slice(0, this.done), ...this.events.slice(this.done).sort((a, b) => a.t - b.t)]; this.sorted = true; } while (this.done < this.events.length && this.events[this.done].t <= t) this.events[this.done++].f();
    const { R, G } = this, place = (F: Fighter, E: Fighter, s: number): Place => (at) => { if (this.walk?.F === F && at >= this.walk.t0) return this.walking(at); const p = this.spot(F, s, at), q = this.spot(E, -s, at); return { at: p, yaw: Math.atan2(q.x - p.x, q.z - p.z) }; };
    const eyeR = R.bodyPoint('head', V(0, 1.66, 0)), eyeG = G.bodyPoint('head', V(0, 1.66, 0)); this.keepApart(dt);
    const see = (F: Fighter, foe: THREE.Vector3, dead: boolean) => { const e = dead ? foe.clone().setY(0.5) : foe, w = this.walk; if (w?.F === F) e.lerp(F.pos.clone().add(V(Math.sin(F.yaw) * 5, 1.62, Math.cos(F.yaw) * 5)), clampN((t - w.t0) / 0.5, 0, 1)); return e; };
    const s1 = R.update(t, dt, place(R, G, 1), see(R, eyeG, !!G.dead)), s2 = G.update(t, dt, place(G, R, -1), see(G, eyeR, !!R.dead)); if (s1 || s2) this.w.sound('step', 0.5 + Math.random() * 0.3);
    for (let i = this.flights.length - 1; i >= 0; i--) { const f = this.flights[i], u = clampN((t - f.t0) / (f.t1 - f.t0), 0, 1), to = f.to(), p = f.from.clone().lerp(to, u); p.y += 4 * f.arc * u * (1 - u); const dir = to.clone().sub(f.from); dir.y += 4 * f.arc * (1 - 2 * u); dir.normalize(); f.o.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(UP, dir), u < 1 ? Math.min(1, u * 4) : 1); if (f.spins && u < 1) f.o.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (1 - u) * f.spins * Math.PI * 2)); f.o.position.copy(p).addScaledVector(V(0, 1, 0).applyQuaternion(f.o.quaternion), -f.tip); f.o.updateMatrixWorld(true); if (u >= 1) { this.flights.splice(i, 1); f.land(dir); } }
    R.blood.step(dt); G.blood.step(dt);
  }
  /** Schilde schieben sich nicht ineinander: beide geben nach. */
  keepApart(dt: number) {
    const { R, G } = this; let need = 0; if (R.shieldHeld && G.shieldHeld && !R.dead && !G.dead) { const a = R.shield.getWorldPosition(V()), b = G.shield.getWorldPosition(V()), d = V(Math.sin(R.yaw), 0, Math.cos(R.yaw)), r = b.clone().sub(a), z = r.dot(d), side = Math.abs(r.x * d.z - r.z * d.x), hi = Math.abs(r.y); need = clampN(0.21 - z, 0, 0.5) * clampN((0.62 - side) * 5, 0, 1) * clampN((1.0 - hi) * 5, 0, 1) * 0.5; }
    for (const F of [R, G]) F.press += (Math.max(0, F.press + need - (need > 0 ? 0 : 0.01)) * (need > 0 ? 1 : 0.9) - F.press) * (dt > 0 ? 1 - Math.exp(-dt * 40) : 0);
  }
}
const SHIELD = { high: { up: 0.13, pitch: -0.22, crouch: 0.08, lean: 0.18, nod: 0.12, late: -0.10 }, mid: { up: 0.06, pitch: -0.06, crouch: 0.05, lean: 0.12, nod: 0.05, late: 0 }, low: { up: -0.32, pitch: 0.10, crouch: 0.12, lean: 0.24, nod: 0.02, late: 0.10 } } as const;
const GRAZE = { high: { bone: 'head', at: V(0.07, 1.66, 0.05), size: 0.035 }, mid: { bone: 'upL', at: V(0.245, 1.30, 0.02), size: 0.06 }, low: { bone: 'caL', at: V(0.165, 0.47, 0.06), size: 0.055 } } as const;
export type { Pose };

/** Fallende Dinge: Flugbahn, dann flach auf die Platten legen. */
export function stepProps(props: Prop[], dt: number, sound: (n: SoundName, p?: number) => void) {
  const q = new THREE.Quaternion(), up = V(0, 1, 0);
  for (const o of props) { if (o.rest) continue; o.v.y -= 9.8 * dt; o.p.addScaledVector(o.v, dt); const w = o.w.length(); if (w > 1e-3) o.o.quaternion.premultiply(q.setFromAxisAngle(o.w.clone().divideScalar(w), w * dt));
    const ax = (o.flat === 'rod' ? V(0, 1, 0) : V(0, 0, 1)).applyQuaternion(o.o.quaternion), lean = o.flat === 'rod' ? Math.abs(ax.y) : Math.sqrt(Math.max(0, 1 - ax.y * ax.y)), base = Math.max(Math.abs(o.p.x), Math.abs(o.p.z)) > 6.9 ? -0.55 : 0, floor = base + lean * o.half + (o.flat === 'rod' ? 0.016 : 0.07);
    if (o.p.y < floor) { o.p.y = floor; if (!o.landed) { o.landed = true; sound('drop', o.flat === 'plate' ? 1 : 0.6); } if (o.v.y < 0) o.v.y *= -0.22; o.v.x *= 0.86; o.v.z *= 0.86; o.w.multiplyScalar(0.86);
      const goal = o.flat === 'rod' ? ax.clone().setY(0).normalize() : up.clone().multiplyScalar(ax.y >= -0.2 ? 1 : -1); q.setFromUnitVectors(ax, goal); const full = 2 * Math.acos(Math.min(1, Math.abs(q.w))); o.o.quaternion.premultiply(new THREE.Quaternion().slerp(q, Math.min(1, dt * (5 + 9 * (1 - full / 1.6))))); if (full < 0.01 && Math.abs(o.v.y) < 0.12) o.rest = true; } }
}
