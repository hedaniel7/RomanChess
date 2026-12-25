// Ein Kampf auf Leben und Tod, jedes Mal neu. Beide Männer wählen aus dem Kampfbuch: der eine einen Angriff, der andere eine Antwort,
// je nach Abstand, Waffe, Schild, Müdigkeit und Verletzung. Nur wer am Ende steht, gibt das Schachspiel vor.
// `adv` = Abstand zur Mitte in Blickrichtung (negativ = dahinter). Zeiten in Sekunden, Längen in Metern.
import * as THREE from 'three';
import { PILUM_BENT } from './gear.ts';
import type { Fighter, Place, Prop } from './fighter.ts';
import type { Drops } from './blood.ts';
import { Tracks, type Values } from './tracks.ts';
import { ATTACKS, guardOf, READY, RUN, type Attack, type Pose, type Style } from './book.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clampN = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export type SoundName = 'wood' | 'metal' | 'crack' | 'flesh' | 'step' | 'swing' | 'draw' | 'fall' | 'drop';
export interface World { blood: Drops; sound(n: SoundName, power?: number): void; chips(at: THREE.Vector3, dir: THREE.Vector3, n: number, kind: 'wood' | 'spark'): void; props: Prop[]; scene: THREE.Object3D; shake(k: number): void }
export interface Choice { winner: 'roman' | 'german'; seed: number; length?: 'short' | 'middle' | 'long'; opening?: string; end?: string; /** nur zum Prüfen: feste Folge aus Angriff und Antwort */ script?: [string, Answer, string?][]; /** halber Abstand der Felder, von denen aus sie beginnen */ start?: number; arms?: { roman?: Arms; german?: Arms } }
type Answer = 'block' | 'deflect' | 'back' | 'side' | 'parry' | 'graze' | 'open' | 'pilumBreaks' | 'chop' | 'stamp';
/** Was der Planer über einen Mann weiß. */
interface Side { F: Fighter; T: Tracks; s: 1 | -1; foe: Side; weapon: 'spear' | 'blade'; shield: boolean; style: Style; nerve: number; tired: number; hurt: number; loaded: boolean; memory: string[] }
interface Flight { o: THREE.Object3D; from: THREE.Vector3; to: () => THREE.Vector3; t0: number; t1: number; tip: number; arc: number; land: (dir: THREE.Vector3) => void }

/** Was ein Mann bei sich trägt. Bleibt von Kampf zu Kampf erhalten: wer seinen Speer verliert, kämpft mit der Klinge weiter. */
export interface Arms { weapon: 'spear' | 'blade'; shield: boolean }
export const FULL: Arms = { weapon: 'spear', shield: true };
export class Fight {
  length = 0; hit = 0; readonly story: string[] = []; /** Zeitpunkte der Treffer, zum Prüfen */ readonly marks: [number, string][] = []; readonly choice: Choice; readonly R: Fighter; readonly G: Fighter; readonly axis: number; readonly center: THREE.Vector3;
  private events: { t: number; f: () => void }[] = []; private done = 0; private spin = new Tracks({}); private slow: [number, number, number][] = []; private w: World; private rnd: () => number; private a: Side; private b: Side; private flights: Flight[] = []; private sorted = false;
  /** `axis` = Blickrichtung des Römers als Drehwinkel um y. */
  constructor(R: Fighter, G: Fighter, w: World, center: THREE.Vector3, axis: number, choice: Choice) {
    this.R = R; this.G = G; this.w = w; this.center = center.clone(); this.axis = axis; this.choice = choice;
    let s = Math.floor(choice.seed * 2147483000) + 7; this.rnd = () => (s = (s * 48271) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) this.rnd();
    const side = (F: Fighter, sg: 1 | -1): Side => ({ F, T: F.tracks, s: sg, foe: null as unknown as Side, ...(choice.arms?.[F.man.kind] ?? FULL), loaded: false, nerve: 0.3 + this.rnd() * 0.7, tired: 0, hurt: 0, memory: [],
      style: { roman: F.man.kind === 'roman', over: this.rnd() < (F.man.kind === 'roman' ? 0.25 : 0.65), high: this.rnd() < 0.35, stride: this.j(-0.05, 0.08), shield: this.j(-0.05, 0.05), hand: this.j(-0.05, 0.05), deep: this.j(-0.03, 0.05) } });
    this.a = side(R, 1); this.b = side(G, -1); this.a.foe = this.b; this.b.foe = this.a; for (const x of [this.a, this.b]) x.F.equip(x.weapon, x.shield); this.write();
  }
  private on(t: number, f: () => void) { this.events.push({ t, f }); }
  private j(a: number, b: number) { return a + (b - a) * this.rnd(); }
  private pick<T extends string>(w: Partial<Record<T, number>>): T { const e = Object.entries(w) as [T, number][]; let r = this.rnd() * e.reduce((n, [, x]) => n + Math.max(0, x), 0); for (const [k, x] of e) if (x > 0 && (r -= x) <= 0) return k; return e.find(([, x]) => x > 0)![0]; }
  private note(x: Side, what: string) { this.story.push(`${x.F.man.kind === 'roman' ? 'R' : 'G'}:${what}`); }
  private guard(x: Side) { return guardOf(x.weapon, x.shield, x.style, x.tired + x.hurt * 0.6); }
  /** Abstand der beiden zum Zeitpunkt t. */
  private gap(t: number) { return -(this.a.T.get('adv', t) + this.b.T.get('adv', t)); }
  private wish() { const s = +(this.a.weapon === 'spear') + +(this.b.weapon === 'spear'); return s === 2 ? 2.75 : s === 1 ? 2.25 : 1.85; }

  // ---------- Ablauf ----------
  private write() {
    const W = this.choice.winner === 'roman' ? this.a : this.b, L = W.foe; const len = this.choice.length ?? this.pick({ short: 0.42, middle: 0.36, long: 0.22 });
    let rounds = len === 'short' ? Math.floor(this.j(0, 1.99)) : len === 'middle' ? 2 + Math.floor(this.j(0, 1.99)) : 4 + Math.floor(this.j(0, 3.99));
    const start = this.enter(W, L); let t = start.t, hot = !!start.next, lead: Side = start.next ?? (this.rnd() < 0.5 ? W : L); const script = this.choice.script ?? []; if (script.length) { rounds = script.length; lead = W; } if (hot && lead === L) rounds = Math.max(1, rounds);
    while (rounds-- > 0) { // wer eine Lücke gerissen hat oder angestürmt kommt, setzt ohne Pause nach
      if (!hot) t = this.between(t, len === 'short' ? 0.4 : 1); lead.tired += 0.06; const fix = script[script.length - rounds - 1]; if (fix) lead = fix[2] ? L : W; const r = this.exchange(lead, t, fix); t = r.t; hot = !!r.next;
      lead = r.next ?? (this.rnd() < 0.42 + 0.25 * (lead.foe.nerve - lead.nerve) ? lead.foe : lead);
    }
    if (!hot || lead !== W) t = this.between(t, 0.3); this.length = this.kill(W, t);
  }
  /** Wie es losgeht: aus dem Stand, mit Anlauf oder mit einem Wurf (Daniels Idee: werfen, losrennen, zustechen). */
  private enter(W: Side, L: Side): { t: number; next?: Side } {
    const place = this.choice.start, armed = [W, L].filter((x) => x.weapon === 'spear'), how = armed.length === 0 ? 'stand' : this.choice.opening ?? this.pick(place ? { stand: 0.55, throw: 0.28, charge: 0.17 } : { stand: 0.42, walk: 0.18, throw: 0.26, charge: 0.14 }), far = how === 'stand' ? 1.62 : place ? 2.6 : 2.75, A = armed.length === 1 ? armed[0] : this.rnd() < 0.62 ? W : L, D = A.foe; this.story.push(how);
    for (const x of [this.a, this.b]) { x.T = x.F.tracks = new Tracks({ ...READY(x.style), ...(x.weapon === 'blade' ? { hx: -0.33, hy: 0.86, hz: 0.10, dx: 0.06, dy: -0.42, dz: 0.9 } : {}), adv: -(place ?? far) }); }
    let t = this.j(0.35, 0.7); if (place && how !== 'stand') { const d = (far - place) / 1.3; this.step(this.a, t, t + d, -far); this.step(this.b, t + 0.08, t + 0.08 + d, -far); t += d; } // erst Abstand nehmen
    for (const x of [this.a, this.b]) { const d = this.j(0, 0.25); x.T.hold(t + d); this.shoulder(x, t + d); }
    if (how === 'stand') { this.step(this.a, t + 0.3, t + 1.1, -this.wish() / 2); this.step(this.b, t + 0.35, t + 1.15, -this.wish() / 2); return { t: t + 1.2 }; }
    if (how === 'walk') { const m = this.wish() / 2; this.step(A, t + 0.4, t + 2.0, -m + 0.2); this.step(D, t + 0.6, t + 2.1, -m - 0.2); return { t: t + 2.1 }; }
    if (how === 'charge') { this.step(D, t + 0.5, t + 1.2, -2.3); return { t: this.rush(A, t + 0.75, 'spear'), next: A }; }
    this.step(D, t + 0.6, t + 1.6, -2.35); t = this.throwSpear(A, t + 0.95, this.pick<'deflect' | 'stick' | 'dodge'>(D.shield ? { deflect: 1, stick: 1, dodge: 0.8 } : { dodge: 1 }));
    return this.rnd() < 0.85 ? { t: this.rush(A, t, 'blade'), next: A } : { t: this.close(t) };
  }
  /** Vom aufrechten Speer in die Kampfhaltung. */
  private shoulder(x: Side, t: number) { const g = this.guard(x); if (x.weapon === 'blade') x.T.key(t + 0.6, g); else if (x.style.over) { x.T.key(t + 0.32, { hx: -0.44, hy: 1.34, hz: 0.02, dx: 0, dy: 1, dz: 0.1, gripR: 0.35 }).key(t + 0.36, { over: 0 }).key(t + 0.361, { over: 1 }).key(t + 0.8, g); } else x.T.key(t + 0.35, { hx: -0.40, hy: 1.12, hz: 0.02, dx: 0.05, dy: 0.5, dz: 0.8 }).key(t + 0.75, g); }
  private step(x: Side, t0: number, t1: number, adv: number) { x.T.hold(t0, 'adv'); x.T.key(t1, { adv }); }
  /** Nach einem Wurf ohne Sturm: aufeinander zugehen. */
  private close(t: number) { const m = this.wish() / 2; for (const x of [this.a, this.b]) this.step(x, t, t + 1.1, -m); return t + 1.1; }

  /** Atempause zwischen zwei Aktionen: kreisen, antäuschen, nachrücken, oder gar nichts. */
  private between(t: number, calm: number) {
    const k = this.pick({ none: 1.1, circle: 1.3 * calm, feint: 0.7 * calm, press: 0.5 * calm }), wish = this.wish(), now = this.gap(t); let end = t;
    if (k === 'circle') { const d = this.j(0.6, 1.2), v = this.spin.get('turn', t); this.spin.cut(t, 'turn'); this.spin.key(t + d, { turn: v + this.j(0.2, 0.55) * (this.rnd() < 0.5 ? -1 : 1) }); end = t + d; for (const x of [this.a, this.b]) x.T.key(t + d * 0.5, { sy: this.guard(x).sy! + this.j(-0.03, 0.05), hz: this.guard(x).hz! + this.j(0, 0.08) }).key(t + d, this.guard(x)); }
    if (k === 'feint') { const A = this.rnd() < 0.5 ? this.a : this.b, D = A.foe, g = this.guard(A); this.note(A, 'finte'); A.T.cut(t); A.T.key(t + 0.18, { hz: g.hz! + 0.24, twist: 0.05, lean: g.lean! + 0.14, adv: A.T.get('adv', t) + 0.14 }).key(t + 0.5, { ...g, adv: A.T.get('adv', t) }); D.T.cut(t + 0.12); D.T.key(t + 0.30, { ...(D.shield ? { sy: this.guard(D).sy! + 0.10, sz: 0.5 } : {}), crouch: this.guard(D).crouch! + 0.05, adv: D.T.get('adv', t) - 0.10 }).key(t + 0.7, this.guard(D)); end = t + 0.62; }
    if (k === 'press') { const A = this.a.nerve > this.b.nerve ? this.a : this.b, d = 0.7; this.step(A, t, t + d, A.T.get('adv', t) + 0.35); this.step(A.foe, t + 0.08, t + d + 0.1, A.foe.T.get('adv', t) - 0.35); end = t + d; }
    if (Math.abs(now - wish) > 0.3) { const d = 0.35 + Math.abs(now - wish) * 0.28; this.settle(end, end + d); end += d; }
    // nicht vom Brett laufen
    const drift = (this.a.T.get('adv', end) - this.b.T.get('adv', end)) / 2; if (Math.abs(drift) > 0.8) { const back = Math.sign(drift) * 0.5; this.step(this.a, end, end + 0.6, this.a.T.get('adv', end) - back); this.step(this.b, end, end + 0.6, this.b.T.get('adv', end) + back); end += 0.6; }
    return end;
  }
  /** Beide gehen auf ihren Wunschabstand; wer mutiger ist, gibt weniger nach. */
  private settle(t0: number, t1: number) { const need = this.wish() - this.gap(t0), share = clampN(0.5 + (this.b.nerve - this.a.nerve) * 0.35, 0.15, 0.85); for (const [x, k] of [[this.a, share], [this.b, 1 - share]] as const) { x.T.cut(t0, 'adv'); x.T.key(t1, { adv: x.T.get('adv', t0) - need * k }); } }

  /** Ein Schlagabtausch. `next` ist gesetzt, wenn einer eine Lücke gerissen hat und sofort nachsetzen darf. */
  private exchange(A: Side, t: number, fix?: [string, Answer, string?]): { t: number; next?: Side } {
    const D = A.foe, W = this.choice.winner === 'roman' ? this.a : this.b, both = A.shield && D.shield;
    const name = fix ? fix[0] : this.pick(this.fresh(A, A.weapon === 'spear' ? (A.style.over ? { overHigh: 2, overLow: 1.2, overMid: 1, throwSpear: 0.7, bash: 0.35, kick: 0.5 } : { underMid: 2, underLow: 1.1, underHigh: 1.1, throwSpear: 0.35, bash: 0.35, kick: 0.5 }) : { thrust: 1.7, slash: 1.5, backhand: 1, stabOver: 1, legCut: 0.9, bash: both ? 1.2 : 0, kick: 0.9 }));
    if (name === 'bash') return this.bash(A, t, false); if (name === 'kick') return this.kick(A, t, false);
    if (name === 'throwSpear') { const g = this.gap(t); if (g < 3.6) { this.step(A, t, t + 0.6, A.T.get('adv', t) - (3.8 - g)); t += 0.55; } t = this.throwSpear(A, t, this.pick<'deflect' | 'stick' | 'dodge'>(D.shield ? { deflect: 1, stick: 1, dodge: 0.7 } : { dodge: 1 })); return this.rnd() < 0.75 ? { t: this.rush(A, t, 'blade'), next: A } : { t: this.close(t) }; }
    const m = ATTACKS[name as keyof typeof ATTACKS], answers: Partial<Record<Answer, number>> = D.shield ? { block: 3.2, deflect: 1.6, back: 1.3, side: 1.1 } : { back: 2.4, side: 2 };
    if (A.weapon === 'blade' && D.weapon === 'blade') answers.parry = D.shield ? 0.8 : 2.4;
    answers.graze = D === W ? 0.45 : 0.9; if (A.hurt + D.hurt > 1.4) answers.graze = 0.15;
    if (A.weapon === 'spear' && D.shield && m.aim !== 'low') { if (A.style.roman && !A.style.over) answers.pilumBreaks = 1.5; if (D.weapon === 'blade') answers.chop = 1.7; if (m.aim === 'mid' || !A.style.roman) answers.stamp = D.weapon === 'blade' ? 1.2 : 0.5; }
    const ans = fix ? fix[1] : this.pick(answers); return this.strike(A, name as keyof typeof ATTACKS, ans, t);
  }
  /** Nicht zweimal hintereinander dasselbe. */
  private fresh(A: Side, w: Record<string, number>) { const o = { ...w }; A.memory.slice(-2).forEach((m, i) => { if (m in o) o[m] *= i ? 0.12 : 0.35; }); return o; }

  // ---------- Angriff und Antwort ----------
  private strike(A: Side, name: keyof typeof ATTACKS, ans: Answer, t: number): { t: number; next?: Side } {
    const D = A.foe, m: Attack = ATTACKS[name], at = A.T, dt = D.T; this.note(A, name); this.note(D, ans); A.memory.push(name);
    const slowF = 1 + 0.3 * A.tired + this.j(-0.12, 0.14), tw = t + m.wind * slowF, th = tw + m.hit * (1 + 0.15 * A.tired), len = A.F.length[A.weapon], cutLen = len * 0.68, body = ans === 'graze', onShield = D.shield && (ans === 'block' || ans === 'deflect' || ans === 'pilumBreaks' || ans === 'chop' || ans === 'stamp');
    const u = m.u + this.j(-0.14, 0.14), v = m.v + this.j(-0.08, 0.08), stick = ans === 'pilumBreaks' ? 0.10 : ans === 'chop' || ans === 'stamp' ? 0.05 : 0;
    this.marks.push([th, name]); // Erst die Antwort (davon hängt ab, wo die Spitze landet), dann der Stoß
    this.answer(D, m, ans, t, th); const foeAdv = ans === 'back' ? dt.get('adv', t) : dt.get('adv', th);
    const reach = m.cut ? cutLen + m.arm : len + m.arm, dist = body ? reach + 0.20 : reach + (D.shield || ans !== 'parry' ? 0.52 : 0.40) - stick, adv = -dist - foeAdv; at.cut(t); this.style(A, m, t, tw);
    const from = at.get('adv', t); at.key(tw, { ...m.windup, adv: from < adv - 0.45 ? adv - 0.30 : Math.min(from - 0.03, adv - 0.15), lock: 0, u, v, depth: 0, cut: m.cut ? 1 : 0 });
    const graze = GRAZE[m.aim], live = onShield || body || ans === 'parry';
    this.on(tw - 0.02, () => { this.w.sound('swing', 0.9); A.F.reach = m.cut ? cutLen : len; A.F.target = body ? () => D.F.bodyPoint(graze.bone, graze.at) : ans === 'parry' ? () => V(0, D.F.length.blade * 0.55, 0).applyMatrix4(D.F.blade.matrixWorld) : (uu, vv, d) => D.F.shieldPoint(uu, vv, d); });
    at.key(th, { ...m.strike, adv, lock: live ? 1 : 0, depth: stick }, true);
    const back = V(0, 0.4, -1), J = D.F.jolt, p = m.power * (A.style.roman ? 1.05 : 1);
    if (ans === 'graze') {
      D.hurt += 0.45; this.on(th, () => { this.w.sound('flesh', 0.6); D.F.blood.add(graze.at, graze.size, 0.1); this.w.blood.spray(A.F.tipWorld(), V(0.4, 0.4, 0.3).applyAxisAngle(UP, A.F.yaw), 26, 1.7, 0.55); J.hip.v -= 0.7; J.twist.v += m.aim === 'low' ? 1 : 4; J.chest.v += 1.2; A.F.bladeBlood.value = Math.max(A.F.bladeBlood.value, 0.35); });
      at.key(th + 0.16, { lock: 0 }); this.recover(A, th + 0.2, th + 0.65); this.recover(D, th + 0.25, th + 0.8, -0.18); return { t: th + 0.6, next: this.rnd() < 0.6 ? A : undefined };
    }
    if (ans === 'back' || ans === 'side') { at.key(th + 0.14, { lean: (m.strike.lean ?? 0.3) + 0.06 }); this.recover(A, th + 0.18, th + 0.62); return { t: th + (this.rnd() < 0.5 ? 0.16 : 0.5), next: this.rnd() < 0.72 ? D : undefined }; }
    if (ans === 'parry') { this.on(th, () => { this.hitFx(A, 'metal', 1.1); D.F.jolt.hand.v += 1.6; A.F.jolt.hand.v += 1.4; }); at.key(th + 0.08, { lock: 0 }); this.recover(A, th + 0.1, th + 0.5); this.recover(D, th + 0.12, th + 0.45); return { t: th + 0.3, next: this.rnd() < 0.5 ? D : A }; }
    this.on(th, () => { this.hitFx(A, A.weapon === 'blade' ? 'metal' : 'wood', p); J.shieldZ.v -= 1.8 * p; J.shieldPitch.v += (m.aim === 'high' ? -3 : 1.5) * p; J.shieldYaw.v += this.jr(-3, 3) * p; J.chest.v += 1.4 * p; J.hip.v -= 0.65 * p; });
    if (ans === 'pilumBreaks') return this.pilumBreaks(A, th); if (ans === 'chop') return this.chop(A, th); if (ans === 'stamp') return this.stamp(A, th);
    if (ans === 'deflect') { // zur Seite geschoben: der Angreifer steht kurz offen
      at.key(th + 0.16, { lock: 1, u: u + 0.45, v: v + 0.1 }).key(th + 0.30, { lock: 0, u: 0.95, lean: 0.4, twist: 0.7 }); dt.key(th + 0.20, { syaw: 0.55, sx: this.guard(D).sx! + 0.12, twist: 0.1 }); this.recover(A, th + 0.34, th + 0.85); this.recover(D, th + 0.4, th + 0.7); return { t: th + 0.26, next: this.rnd() < 0.8 ? D : undefined }; }
    at.key(th + 0.10, { lock: m.cut ? 0 : 1 }).key(th + 0.22, { lock: 0 }); const combo = this.rnd() < 0.25 + 0.35 * A.nerve - 0.3 * A.tired; this.recover(A, th + 0.16, th + (combo ? 0.42 : 0.62), combo ? 0.1 : -0.12); this.recover(D, th + 0.22, th + 0.7, -0.1);
    return { t: th + (combo ? 0.36 : 0.6), next: combo ? A : undefined };
  }
  private jr(a: number, b: number) { return a + Math.random() * (b - a); }
  /** Speer in der Hand umgreifen, falls die Aktion von oben/unten kommt. */
  private style(A: Side, m: Attack, t: number, tw: number) { const o = A.T.get('over', t) > 0.5, want = m.over ?? o; if (o !== want) { const x = t + (tw - t) * 0.45; A.T.key(x, { over: o ? 1 : 0, gripR: 0.5 }).key(x + 0.001, { over: want ? 1 : 0 }); } A.T.key(tw, { gripR: 1 }); }
  /** Zurück in die eigene Kampfhaltung; `drift` = dabei vor oder zurück. */
  private recover(x: Side, t0: number, t1: number, drift = 0) { x.T.hold(t0, 'adv', 'lat'); const over = x.T.get('over', t0) > 0.5, want = x.weapon === 'spear' && x.style.over; if (over !== want) { const m = (t0 + t1) / 2; x.T.key(m, { over: over ? 1 : 0 }).key(m + 0.001, { over: want ? 1 : 0 }); } x.T.key(t1, { ...this.guard(x), adv: x.T.get('adv', t0) + drift, lock: 0, cut: 0, kick: 0 }); }
  private answer(D: Side, m: Attack, ans: Answer, t: number, th: number) {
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
  private pilumBreaks(A: Side, th: number): { t: number; next?: Side } {
    const at = A.T, d = A.foe.T, D = A.foe, adv = at.get('adv', th), dv = d.get('adv', th), k = th + this.j(0.5, 0.72), s = this.rnd() < 0.7 ? -1 : 1;
    d.key(th + 0.22, { sz: 0.42, adv: dv - 0.05, lean: 0 }).key(k - 0.18, { syaw: -0.42 * s, sx: 0.24, twist: 0.05, lean: -0.05 }).key(k, { syaw: 0.75 * s, sx: s < 0 ? 0.04 : 0.36, twist: 0.7 * s, side: 0.22 * s, sroll: 0.25 * s, adv: dv - 0.10 }, true); at.key(k - 0.18, { lock: 1, lean: 0.30, adv: adv - 0.05 }).key(k, { lock: 1, lean: 0.46, twist: 0.66, adv });
    this.on(k, () => { this.breakSpear(A.F, D.F); A.F.jolt.chest.v -= 2.2; A.F.jolt.twist.v += 3; }); this.slow.push([k - 0.06, k + 0.16, 0.45]); D.loaded = true; D.style.shield -= 0.05;
    at.key(k + 0.02, { lock: 0, hx: -0.12, hy: 1.24, hz: 0.52 }).key(k + 0.32, { adv: adv - 0.42, lean: 0.14, twist: -0.2, hx: -0.42, hy: 1.10, hz: 0.18, dx: 0.1, dy: 0.7, dz: 0.8, stride: 0.6, sx: 0.09, sy: 1.10, sz: 0.46, syaw: -0.05 }); this.recover(D, k + 0.1, k + 0.55);
    const pressed = this.rnd() < 0.5; return { t: this.draw(A, k + 0.42, V(-0.9, 0.6, 0.2)) + (pressed ? -0.25 : 0), next: pressed ? D : undefined };
  }
  /** Der Speer steckt im Schild; ein voller Hieb mit der Klingenmitte schlägt den Schaft durch. */
  private chop(A: Side, th: number): { t: number; next?: Side } {
    const D = A.foe, d = D.T, at = A.T, k = th + 0.46, _m = this.marks.push([k, 'chop']), dv = d.get('adv', th), adv = at.get('adv', th); at.key(k, { lock: 1, lean: 0.36, adv: adv - 0.02 });
    d.key(th + 0.24, { syaw: 0.46, sx: 0.22, sy: this.guard(D).sy! - 0.02, spitch: 0.05, hx: -0.40, hy: 1.88, hz: -0.12, dx: -0.15, dy: 0.75, dz: -0.65, ex: -1, ey: 0.1, ez: 0, twist: -0.62, lean: -0.06, adv: dv + 0.06, lock: 0, cut: 1 });
    this.on(th + 0.26, () => { this.w.sound('swing', 1.4); D.F.reach = D.F.length.blade * 0.6; D.F.target = () => V(0, 0.56, 0).applyMatrix4(A.F.spear.whole.matrixWorld); });
    d.key(k, { lock: 1, cut: 1, hx: -0.12, hy: 1.30, hz: 0.46, dx: 0.5, dy: 0.12, dz: 0.9, twist: 0.45, lean: 0.38, crouch: 0.2 }, true).key(k + 0.09, { lock: 0, hx: 0.10, hy: 0.72, hz: 0.34, dx: 0.85, dy: -0.45, dz: 0.4, twist: 0.7, lean: 0.46 });
    this.on(k, () => { this.breakSpear(A.F, null); A.F.jolt.chest.v -= 1.8; A.F.jolt.hand.v += 2; }); this.slow.push([k - 0.05, k + 0.16, 0.42]); this.recover(D, k + 0.2, k + 0.6); return this.stump(A, k);
  }
  /** Der Speer steckt; der Schild drückt ihn herunter, ein Tritt zerbricht ihn. */
  private stamp(A: Side, th: number): { t: number; next?: Side } {
    const D = A.foe, d = D.T, at = A.T, k = th + 0.62, _m = this.marks.push([k, 'stamp']), dv = d.get('adv', th), adv = at.get('adv', th); at.key(th + 0.36, { lock: 1, hy: 1.18, lean: 0.42, adv: adv - 0.02 }).key(k, { lock: 1, lean: 0.46 });
    d.key(th + 0.34, { sy: 0.68, sz: 0.30, spitch: 0.22, syaw: 0.70, sx: 0.50, crouch: 0.10, lean: 0.14, adv: dv - 0.04, side: 0.2, twist: 0.15 }); D.T.key(th + 0.18, { kick: 0 }).key(th + 0.42, { kick: 1, ky: 0.42 }).key(k, { kick: 1, ky: 0.0 }, true).key(k + 0.08, { ky: -0.35 }).key(k + 0.3, { kick: 0 });
    this.on(th + 0.16, () => { D.F.kickAt = (up) => V(0, 0.62, 0).applyMatrix4(A.F.spear.whole.matrixWorld).add(V(0, up + 0.05, 0)); });
    this.on(k, () => { this.breakSpear(A.F, null); A.F.jolt.chest.v += 2.5; A.F.jolt.hand.v += 2.5; }); this.slow.push([k - 0.05, k + 0.14, 0.45]); this.recover(D, k + 0.28, k + 0.62); return this.stump(A, k);
  }
  /** Mit dem Stumpf in der Hand: nach dem Gegner werfen und zur Klinge greifen. */
  private stump(A: Side, k: number): { t: number; next?: Side } {
    const at = A.T, D = A.foe, adv = at.get('adv', k); at.key(k + 0.03, { lock: 0, hx: -0.14, hy: 1.36, hz: 0.52, dy: -0.4 }).key(k + 0.34, { hx: -0.40, hy: 1.30, hz: 0.10, dx: 0, dy: 0.3, dz: 1, adv: adv - 0.42, lean: 0, twist: -0.3, stride: 0.6, sx: 0.12, sy: 1.10, sz: 0.46, syaw: 0 });
    if (this.rnd() < 0.45) return { t: this.draw(A, k + 0.42, V(-0.8, 0.5, 0.3)) - (this.rnd() < 0.5 ? 0.3 : 0), next: this.rnd() < 0.5 ? D : undefined };
    at.key(k + 0.46, { hz: -0.12, hy: 1.55, gripR: 1 }).key(k + 0.58, { hx: -0.24, hy: 1.42, hz: 0.42, gripR: 0.2 }, true); if (D.shield) { D.T.hold(k + 0.6, 'sy', 'nod'); D.T.key(k + 0.74, { sy: this.guard(D).sy! + 0.13, nod: 0.15 }).key(k + 1.0, { sy: this.guard(D).sy, nod: 0.02 }); } this.on(k + 0.80, () => { this.w.sound('wood', 0.5); D.F.jolt.shieldZ.v -= 0.9; });
    return { t: this.draw(A, k + 0.57, V(0.1, 1.2, 5.2)) };
  }
  /** Rest des Speers loswerden und die eigene Klinge ziehen. */
  private draw(A: Side, t: number, fling: THREE.Vector3) {
    const T = A.T; this.on(t, () => { this.toss(A.F, fling); if (fling.z > 3) this.w.sound('swing', 0.7); }); T.key(t, { gripR: 0.3 }); const over = T.get('over', t) > 0.5; if (over) T.key(t + 0.1, { over: 1 }).key(t + 0.101, { over: 0 }); A.weapon = 'blade';
    if (A.style.roman) { T.key(t + 0.32, { hx: -0.215, hy: 1.06, hz: 0.11, dx: 0, dy: -1, dz: 0.18, ex: -1, ey: 0.1, ez: -0.7, gripR: 0.4, twist: -0.1, over: 0 }).key(t + 0.38, { gripR: 1 }); this.on(t + 0.37, () => { A.F.weapon = 'blade'; this.w.sound('draw'); }); T.key(t + 0.55, { hx: -0.27, hy: 1.34, hz: 0.10, dx: 0.0, dy: -0.75, dz: 0.55 }).key(t + 0.82, this.guard(A)); return t + 0.8; }
    T.key(t + 0.32, { hx: -0.15, hy: 1.08, hz: 0.22, dx: 1, dy: 0.05, dz: 0.05, ex: -1, ey: -0.4, ez: 0.1, gripR: 0.5, twist: -0.1, over: 0 }).key(t + 0.38, { gripR: 1 }); this.on(t + 0.37, () => { A.F.weapon = 'blade'; this.w.sound('draw', 0.7); }); T.key(t + 0.52, { hx: -0.30, hy: 1.14, hz: 0.26, dx: 0.8, dy: 0.3, dz: 0.5 }).key(t + 0.76, this.guard(A)); return t + 0.75;
  }
  /** Schildstoß: der Buckel trifft, der andere taumelt. `open` = seine Deckung reißt ganz auf. */
  private bash(A: Side, t: number, open: boolean): { t: number; next?: Side } {
    const D = A.foe, r = A.T, g = D.T, G = this.guard(A), near = A.style.roman ? 1.22 : 1.15, dv = g.get('adv', t), far = Math.max(0, this.gap(t) - near - 0.7), run = far * 0.32; this.note(A, open ? 'schildstoß!' : 'schildstoß'); A.memory.push('bash'); r.cut(t); if (run > 0.05) { r.key(t + run, { adv: -near - 0.55 - dv }); t += run; } r.cut(t);
    r.key(t + 0.17, { sz: 0.34, twist: -0.1, lean: 0.10, sy: G.sy! + 0.08, hx: -0.36, hy: 1.02, hz: -0.20, dy: 0.10, crouch: 0.16, adv: -near - 0.42 - dv }).key(t + 0.35, { sz: 0.70, sy: G.sy! + 0.12, twist: -0.50, lean: 0.38, adv: -near - dv, stride: 0.80, spitch: -0.10 }, true); const k = t + 0.35; this.marks.push([k, 'bash']);
    const p = open ? 1.2 : 0.75; this.on(k, () => { this.w.sound('metal', p); this.w.sound('wood', p); this.w.shake(0.9 * p); const J = D.F.jolt; J.chest.v += 4.4 * p; J.head.v += 4 * p; J.shieldZ.v -= 2.8 * p; J.shieldYaw.v += 4 * p; this.w.chips(D.F.shieldHeld ? D.F.shieldPoint(0, 0, 0) : D.F.bodyPoint('spine3', V(0, 1.3, 0.15)), V(0, 0.5, 0), 6, 'spark'); });
    g.cut(k - 0.1); if (open) this.stagger(D, k, dv); else { g.key(k + 0.2, { adv: dv - 0.42, lean: -0.12 }); this.recover(D, k + 0.24, k + 0.7); }
    this.recover(A, k + 0.12, k + 0.5); return { t: k + (open ? 0.22 : 0.45), next: this.rnd() < 0.6 ? A : undefined };
  }
  /** Tritt gegen den Schild (oder in den Bauch, wenn keiner mehr da ist). */
  private kick(A: Side, t: number, open: boolean): { t: number; next?: Side } {
    const D = A.foe, r = A.T, g = D.T, near = D.shield ? 1.16 : 0.92, dv = g.get('adv', t), far = Math.max(0, this.gap(t) - near - 0.6), run = far * 0.32; this.note(A, open ? 'tritt!' : 'tritt'); A.memory.push('kick'); r.cut(t); if (run > 0.05) { r.key(t + run, { adv: -near - 0.45 - dv }); t += run; } r.cut(t);
    const k = t + 0.42; this.marks.push([k, 'kick']); r.key(t + 0.24, { kick: 1, ky: -0.12, kz: -0.45, lean: -0.05, twist: -0.2, adv: -near - 0.22 - dv, sz: 0.34, sx: 0.26, hz: -0.05, stride: 0.3 }).key(k, { kick: 1, ky: 0, kz: 0, lean: -0.24, crouch: 0.03, adv: -near - dv }, true).key(k + 0.12, { kz: -0.15 }).key(k + 0.34, { kick: 0 }); r.hold(t, 'kick');
    this.on(t, () => { A.F.kickAt = (up, z) => (D.F.shieldHeld ? D.F.shieldPoint(0, -0.22, 0) : D.F.bodyPoint('spine1', V(0, 1.12, 0.14))).add(V(0, up, z).applyAxisAngle(UP, A.F.yaw)); });
    const p = open ? 1.25 : 0.8; this.on(k, () => { this.w.sound('wood', p); this.w.sound('fall', 0.4); this.w.shake(0.8 * p); const J = D.F.jolt; J.chest.v += 3.6 * p; J.hip.v -= 1.6 * p; J.shieldZ.v -= 3 * p; }); g.cut(k - 0.08); if (open) this.stagger(D, k, dv); else { g.key(k + 0.22, { adv: dv - 0.55, lean: -0.10 }); this.recover(D, k + 0.26, k + 0.75); }
    this.recover(A, k + 0.3, k + 0.62, 0.12); return { t: k + (open ? 0.30 : 0.5), next: this.rnd() < 0.6 ? A : undefined };
  }
  private stagger(D: Side, k: number, dv: number) { D.T.key(k + 0.26, { adv: dv - 0.40, lean: -0.24, twist: 0.35, hx: -0.62, hy: 1.36, hz: 0.10, dx: -0.5, dy: 0.6, dz: 0.6, ...(D.shield ? { sx: 0.50, sy: 1.06, sz: 0.22, syaw: 1.05, sroll: 0.35 } : { sx: 0.52, sy: 1.25, sz: 0.1 }), crouch: 0.12, nod: -0.1 }).key(k + 0.62, { adv: dv - 0.34, lean: -0.10 }); }

  /** Wurf. Danach ist die Speerhand leer und der Werfer zieht die Klinge. */
  private throwSpear(A: Side, t: number, res: 'deflect' | 'stick' | 'dodge' | 'kill') {
    const D = A.foe, T = A.T, d = D.T, adv = T.get('adv', t); this.note(A, 'wurf'); this.note(D, res); T.cut(t); const o = T.get('over', t) > 0.5; if (!o) T.key(t + 0.16, { over: 0, gripR: 0.5, hy: 1.35, hx: -0.42, dy: 0.7 }).key(t + 0.161, { over: 1 });
    T.key(t + 0.42, { over: 1, gripR: 1, hx: -0.36, hy: 1.70, hz: -0.44, dx: 0.06, dy: 0.10, dz: 1, ex: -1, ey: -0.3, ez: -0.4, twist: -0.95, hips: -0.6, lean: -0.14, adv: adv + 0.10, stride: 0.72, sx: 0.12, sz: 0.52, syaw: -0.2, crouch: 0.1 }); const r = t + 0.60;
    T.key(r, { hx: -0.10, hy: 1.66, hz: 0.52, twist: 0.62, hips: 0.25, lean: 0.34, adv: adv + 0.45, stride: 0.95, sx: 0.36, sz: 0.16, syaw: 0.5 }, true).key(r + 0.03, { gripR: 0.1 }).key(r + 0.2, { hy: 1.05, hz: 0.55, hx: 0.05, lean: 0.46 }); A.weapon = 'blade';
    const g = this.guard(D), dist = this.gap(r) - 1.1, fly = clampN(dist / 13, 0.14, 0.4), k = r + fly, wound = V(-0.045, 1.30, 0.13), miss = this.rnd() < 0.5 ? 0.55 : -0.5; d.cut(k - 0.3);
    if (res === 'deflect') d.key(k, { sy: g.sy! + 0.10, sz: 0.52, syaw: -0.25, crouch: g.crouch! + 0.05, lean: 0.16 }).key(k + 0.14, { syaw: 0.55, sx: g.sx! + 0.12, twist: 0.2 }); if (res === 'stick') d.key(k, { sy: g.sy! + 0.08, sz: 0.50, crouch: g.crouch! + 0.07, lean: 0.18, nod: 0.15 }).key(k + 0.12, { sz: 0.32, lean: 0.02 });
    if (res === 'dodge') d.key(k - 0.02, { lat: d.get('lat', k - 0.3) + miss, side: miss * 0.7, crouch: g.crouch! + 0.14, lean: 0.15, twist: -miss }); if (res === 'kill') d.key(k - 0.02, { ...(D.shield ? { sy: g.sy! - 0.10, syaw: 0.75, sx: 0.42, sz: 0.28 } : {}), lean: 0 }); else this.recover(D, k + 0.2, k + 0.6);
    this.on(r, () => { const F = A.F, w = F.spear.whole; this.w.sound('swing', 1.3); this.w.scene.attach(w); F.weapon = 'none'; const from = V(0, F.length.spear, 0).applyMatrix4(w.matrixWorld);
      const aim = D.F.pos.clone(), ahead = V(Math.sin(F.yaw), 0, Math.cos(F.yaw)); this.flights.push({ o: w, from, t0: r, t1: k, tip: F.length.spear, arc: 0.10 + dist * 0.025, to: res === 'kill' ? () => D.F.bodyPoint('spine3', wound) : res === 'dodge' ? () => aim.clone().setY(1.35).addScaledVector(ahead, -0.2) : () => D.F.shieldPoint(-0.15, res === 'stick' ? 0.32 : 0.2, 0),
        land: (dir) => { if (res === 'kill') { D.F.impale(w, 'spine3', 0.10, dir); this.w.sound('flesh', 1.2); return; }
          if (res === 'stick') { w.position.addScaledVector(dir, 0.13); w.updateMatrixWorld(true); D.F.shield.attach(w); this.w.sound('wood', 1.3); this.w.chips(D.F.shieldPoint(-0.15, 0.32, 0), V(0, 0.4, 0), 9, 'wood'); const J = D.F.jolt; J.shieldZ.v -= 2.4; J.chest.v += 1.8; J.hip.v -= 1; return; }
          const push = (v: THREE.Vector3, spin: THREE.Vector3) => this.w.props.push({ o: w, p: w.position, v, w: spin, flat: 'rod', half: 0.9, rest: false });
          if (res === 'deflect') { this.w.sound('metal', 1); this.w.sound('wood', 0.8); this.w.chips(D.F.shieldPoint(-0.15, 0.2, 0), V(0, 0.6, 0), 14, 'spark'); D.F.jolt.shieldZ.v -= 1.8; push(dir.clone().multiplyScalar(-0.8).add(V(this.jr(-1, 1), 2.6, 0)).add(V(Math.cos(A.F.yaw), 0, -Math.sin(A.F.yaw)).multiplyScalar(1.8)), V(this.jr(-6, 6), 3, this.jr(4, 8))); } else push(dir.clone().multiplyScalar(6.5), V(0.3, 0, 0.3)); } }); });
    this.kills = k;
    if (res === 'kill') return k; if (res === 'stick') { D.loaded = true; if (this.rnd() < 0.55) { this.on(k + 0.62, () => this.dropShield(D.F, V(0.9, 0.7, 0.6))); D.shield = false; this.note(D, 'schild weg'); d.key(k + 0.5, { sx: 0.42, sy: 1.10, sz: 0.42, syaw: 0.7 }); this.recover(D, k + 0.64, k + 0.95); } else D.style.shield -= 0.08; }
    this.reach = this.draw(A, r + 0.14, V()); return k;
  }
  private kills = 0; private reach = 0;
  /** Losrennen und mit voller Wucht ankommen: mit dem Speer voraus oder die Klinge im Lauf gezogen. */
  private rush(A: Side, t: number, w: 'spear' | 'blade') {
    const D = A.foe, T = A.T, g = this.gap(t), meet = (w === 'spear' ? 2.55 : 1.95), dv = D.T.get('adv', t), G = this.guard(D), dur = Math.max(0.35, (g - meet) / 3.9); this.note(A, 'sturm'); T.cut(t, 'adv', 'stride', 'lean', 'crouch', 'hips'); T.key(t + 0.14, { lean: 0.30, adv: T.get('adv', t) + 0.2, hips: 0 }).key(t + dur, { adv: -meet - dv, lean: 0.26, stride: 0.6, hips: -0.2 }); if (w === 'spear') T.key(t + 0.2, RUN(A.style));
    // Der andere sieht ihn kommen und stemmt sich ein
    const see = Math.min(t + 0.3, t + dur * 0.5); D.T.hold(see, 'crouch', 'lean', 'stride', 'adv'); D.T.key(t + dur, { crouch: G.crouch! + 0.06, lean: 0.22, stride: G.stride! + 0.12, adv: dv - this.jr(0, 0.12), ...(D.shield ? { sy: G.sy! + 0.03, sz: 0.48 } : {}) });
    return Math.max(t + dur, w === 'blade' ? this.reach - 0.16 : 0);
  }

  // ---------- Das Ende ----------
  private kill(W: Side, t: number): number {
    const L = W.foe, end = this.choice.end ?? this.pick(W.weapon === 'spear' ? { spearNeck: W.style.over ? 1.3 : 0.5, spearBelly: 1.2, throwKill: 0.9, chargeKill: 0.6 } : { belly: 1.2, neck: 1.1, spinCut: 1, kneel: 1 }); this.story.push('ende ' + end);
    if (end === 'throwKill') {
      const g = this.gap(t); if (g < 3.4) { this.step(W, t, t + 0.6, W.T.get('adv', t) - (3.6 - g)); t += 0.55; } W.weapon = 'spear'; this.throwSpear(W, t, 'kill'); const k = this.kills; this.fatal(L, k, 'spine3', V(-0.045, 1.30, 0.13), 0.11, V(0.1, 0.3, 1), 90, ['deathD', 'deathD', 'deathC'], 0); this.draw(W, k + 0.5, V()); return this.victor(W, k + 1.6, W.T.get('adv', k + 0.3) - 0.15);
    }
    if (end === 'chargeKill' || end === 'spearBelly' || end === 'belly') { // erst die Deckung aufreißen, dann in den Bauch
      let r: { t: number }; if (end === 'chargeKill') { const g = this.gap(t); this.step(W, t, t + 0.55, W.T.get('adv', t) - Math.max(0, 3.9 - g)); t = this.rush(W, t + 0.5, 'spear'); r = this.bash(W, t - 0.05, true); } else r = (L.shield && W.shield && this.rnd() < 0.55 ? this.bash(W, t, true) : this.kick(W, t, true));
      const spear = W.weapon === 'spear', m = spear ? (W.style.over ? ATTACKS.overMid : ATTACKS.underMid) : ATTACKS.thrust, len = W.F.length[W.weapon], tw = r.t + (spear ? 0.30 : 0.16), k = tw + m.hit + 0.02, wound = V(-0.02, 1.15, 0.13), foe = L.T.get('adv', k); W.T.cut(r.t - 0.06); this.style(W, m, r.t - 0.06, tw);
      W.T.key(tw, { ...m.windup, lock: 0, cut: 0, kick: 0, depth: -0.02, adv: -foe - len - 0.85 }); this.on(tw - 0.03, () => { W.F.reach = len; W.F.target = (_u, _v, d) => L.F.bodyPoint('spine1', V(wound.x, wound.y + d * 0.3, wound.z - d)); this.w.sound('swing', 0.9); });
      W.T.key(k, { ...m.strike, lock: 1, depth: 0.15, adv: -foe - len - 0.40, sx: 0.36, sz: 0.28, syaw: 0.62 }, true).key(k + 0.28, { lock: 1, depth: 0.18 }).key(k + 0.5, { lock: 1, depth: 0.10 }).key(k + 0.68, { lock: 0, hz: -0.10, twist: -0.42, lean: 0.10, adv: -foe - len - 0.75, depth: -0.05 }); this.stick(W, L, k, 'spine1', wound); this.fatal(L, k, 'spine1', wound, 0.115, V(0.12, 0.3, 0.9), 110, ['deathA', 'deathD'], 0.62); return this.after(W, k);
    }
    if (end === 'spearNeck' || end === 'neck') { // über den Schildrand
      const spear = W.weapon === 'spear', len = W.F.length[W.weapon], pull = !spear && L.shield && W.shield && this.rnd() < 0.7; let s = t; const wound = V(0.044, 1.545, 0.002), g = this.guard(L), foe0 = L.T.get('adv', t);
      if (pull) { // Schildkante einhaken und herunterreißen
        this.note(W, 'hakt ein'); W.T.cut(t); W.T.key(t + 0.30, { sx: 0.05, sy: 1.24, sz: 0.62, syaw: -0.15, spitch: 0.35, side: 0, adv: -foe0 - 1.38, lean: 0.12, twist: -0.4 }).key(t + 0.50, { sy: 0.98, sz: 0.50, spitch: 0.60, sx: 0.18 }); L.T.cut(t + 0.3); L.T.key(t + 0.52, { sy: 0.74, spitch: 0.42, sx: 0.26, syaw: 0.45, lean: 0.34, crouch: 0.2 }, true); this.on(t + 0.31, () => this.w.sound('wood', 0.8)); this.on(t + 0.46, () => { this.w.sound('wood', 0.8); this.w.shake(0.4); }); s = t + 0.30; }
      const ice = !spear && !W.style.roman, tw = s + (spear ? 0.36 : 0.30), k = tw + 0.19, m = spear ? ATTACKS.overHigh : ATTACKS.stabOver; if (!pull) { W.T.cut(t); L.T.cut(k - 0.22); if (L.shield) L.T.key(k - 0.02, { sy: g.sy! - 0.17, spitch: 0.2, lean: 0.2 }); } const foe = L.T.get('adv', k), over = spear || ice, now = W.T.get('over', s) > 0.5;
      if (now !== over) W.T.key(tw - 0.14, { over: now ? 1 : 0 }).key(tw - 0.139, { over: over ? 1 : 0 }); W.T.key(tw, { ...m.windup, ...(ice ? { hx: -0.36, hy: 1.80, hz: -0.08, dx: 0.15, dy: -0.4, dz: 0.8 } : {}), lock: 0, cut: 0, depth: 0, adv: -foe - len - (spear ? 1.15 : 1.05), over: over ? 1 : 0 });
      this.on(tw - 0.03, () => { W.F.reach = len; W.F.target = (_u, _v, d) => L.F.bodyPoint('neck', V(wound.x - d * 0.3, wound.y + 0.02 - d * (ice ? 0.75 : 0.25), wound.z - d * (ice ? 0.3 : 0.6))); this.w.sound('swing', 0.9); });
      W.T.key(k, { ...m.strike, lock: 1, depth: 0.09, adv: -foe - len - (spear ? 0.68 : 0.72), stride: 0.82 }, true).key(k + 0.24, { lock: 1, depth: 0.11 }).key(k + 0.44, { lock: 0, hx: -0.38, hy: 1.56, hz: 0.02, dy: 0.2, twist: -0.3, lean: 0.06, adv: -foe - len - 1.0 }); this.stick(W, L, k, 'neck', wound); this.fatal(L, k, 'neck', wound, 0.10, V(0.75, 0.8, 0.4), 120, ['deathD', 'deathSpin', 'deathA'], 0.40, true); return this.after(W, k);
    }
    if (end === 'spinCut') { // zwei Hiebe: der erste drückt den Schild weg, der zweite trifft
      const r = this.strike(W, 'slash', L.shield ? 'deflect' : 'back', t), m = ATTACKS.backhand, tw = r.t + 0.20, k = tw + 0.17, wound = V(-0.045, 1.53, 0.0), len = W.F.length.blade, foe = L.T.get('adv', k); L.T.cut(tw - 0.05); L.T.key(k - 0.02, { ...(L.shield ? { sy: this.guard(L).sy! - 0.12, syaw: 0.8, sx: 0.4 } : {}), lean: 0.1 }); W.T.cut(r.t); W.T.key(tw, { ...m.windup, lock: 0, cut: 1, adv: -foe - 0.98 - len * 0.62 });
      this.on(tw - 0.03, () => { W.F.reach = len * 0.72; W.F.target = () => L.F.bodyPoint('neck', wound); this.w.sound('swing', 1.2); }); W.T.key(k, { ...m.strike, dy: 0.05, hy: 1.5, lock: 1, cut: 1, adv: -foe - 0.52 - len * 0.62 }, true).key(k + 0.12, { lock: 0, hx: -0.62, hy: 1.42, hz: 0.30, dx: -0.8, dy: 0.1, dz: 0.5, twist: -0.6 }); this.stick(W, L, k, 'neck', wound, true); this.fatal(L, k, 'neck', wound, 0.09, V(-0.9, 0.55, 0.3), 130, ['deathSpin', 'deathSpin', 'deathD'], 0.06, true); return this.after(W, k);
    }
    // In die Knie zwingen, dann von oben
    const m = ATTACKS.legCut, len = W.F.length.blade, tw = t + 0.34, k1 = tw + 0.18; let foe = L.T.get('adv', t); W.T.cut(t); W.T.key(tw, { ...m.windup, cut: 1, lock: 0, adv: -foe - 1.05 - len * 0.7 }); this.on(tw - 0.03, () => { W.F.reach = len * 0.68; W.F.target = () => L.F.bodyPoint('caL', V(0.15, 0.50, 0.06)); this.w.sound('swing', 1); });
    if (L.shield) { L.T.cut(k1 - 0.2); L.T.key(k1 - 0.02, { sy: this.guard(L).sy! + 0.16, spitch: -0.1 }); } W.T.key(k1, { ...m.strike, cut: 1, lock: 1, adv: -foe - 0.56 - len * 0.68 }, true).key(k1 + 0.12, { lock: 0, hx: 0.12, hz: 0.3 }); this.on(k1, () => { this.w.sound('flesh', 0.9); L.F.blood.add(V(0.15, 0.50, 0.07), 0.09, 0.1); this.w.blood.spray(L.F.bodyPoint('caL', V(0.15, 0.5, 0.07)), V(0.6, 0.4, 0.4).applyAxisAngle(UP, L.F.yaw), 40, 1.7, 0.5); L.F.jolt.hip.v -= 1.2; W.F.bladeBlood.value = 0.6; });
    L.T.hold(k1, 'crouch', 'lean', 'stride', 'nod'); L.T.key(k1 + 0.45, { crouch: 0.43, lean: 0.30, stride: 0.66, width: 0.42, nod: 0.25, adv: foe - 0.12, hx: -0.42, hy: 0.80, hz: 0.25, ...(L.shield ? { sx: 0.34, sy: 0.72, sz: 0.34, syaw: 0.5, spitch: 0.2 } : { sx: 0.25, sy: 0.6, sz: 0.3 }) }).key(k1 + 0.95, { nod: -0.25, lean: 0.12 });
    const k = k1 + this.j(1.0, 1.25), wound = V(0.035, 1.53, 0.03); foe = L.T.get('adv', k); const over = W.T.get('over', k1) > 0.5; W.T.key(k1 + 0.45, { ...this.guard(W), cut: 0, adv: -foe - 1.35 }); if (!over) W.T.key(k - 0.42, { over: 0 }).key(k - 0.419, { over: 1 }); W.T.key(k - 0.20, { hx: -0.26, hy: 1.95, hz: 0.02, dx: 0.05, dy: -0.8, dz: 0.5, ex: -1, ey: -0.1, ez: 0, twist: -0.4, lean: 0, adv: -foe - 0.98, sx: 0.34, sz: 0.24, syaw: 0.6, lock: 0, depth: 0 });
    this.on(k - 0.23, () => { W.F.reach = len; W.F.target = (_u, _v, d) => L.F.bodyPoint('neck', V(wound.x - d * 0.2, wound.y + 0.05 - d, wound.z - d * 0.2)); this.w.sound('swing', 1); }); W.T.key(k, { lock: 1, depth: 0.14, hx: -0.06, hy: 1.45, hz: 0.42, dx: 0, dy: -1, dz: 0.5, twist: 0.35, lean: 0.42, adv: -foe - 0.76 }, true).key(k + 0.3, { lock: 1, depth: 0.16 }).key(k + 0.5, { lock: 0, hy: 1.6, hz: 0.2, twist: -0.1, lean: 0.1, adv: -foe - 1.1 }); this.stick(W, L, k, 'neck', wound); this.fatal(L, k, 'neck', wound, 0.11, V(0.4, 1, 0.5), 110, ['deathA'], 0.44, true, 2.35); return this.after(W, k);
  }
  private after(W: Side, k: number) { return this.victor(W, k + 1.5, W.T.get('adv', k + 0.6) - (this.forward ? 0.85 : 0.35)); }
  private forward = false; // der andere fällt nach vorn, also Platz machen
  /** Blut an der Klinge und am Sieger. */
  private stick(W: Side, L: Side, k: number, bone: string, at: THREE.Vector3, cut = false) { this.slow.push([k - 0.04, k + (cut ? 0.14 : 0.24), 0.4]); this.on(k, () => { this.w.sound('flesh', 1); this.w.shake(0.7); W.F.bladeBlood.value = 0.9; this.w.blood.spray(L.F.bodyPoint(bone, at), V(0.3, 0.4, 0.8).applyAxisAngle(UP, L.F.yaw), 30, 1.6, 0.55); }); this.on(k + 0.45, () => { W.F.shieldBlood.value = 0.8; W.F.blood.add(V(-0.05, 1.32, 0.15), 0.06); W.F.blood.add(V(-0.29, 0.98, 0.01), 0.06); }); }
  /** Tödlich getroffen: Blut, Waffe und Schild fallen, der Mann stürzt. `pull` = wann die Waffe wieder herausgezogen wird. */
  private fatal(L: Side, k: number, bone: string, wound: THREE.Vector3, size: number, dir: THREE.Vector3, amount: number, clips: string[], pull: number, pulse = false, from?: number) {
    this.hit = k; this.marks.push([k, 'end']); const F = L.F, T = L.T, belly = bone === 'spine1', adv = T.get('adv', k), clip = clips[Math.floor(this.rnd() * clips.length)], spin = clip === 'deathSpin', _f = (this.forward = clip === 'deathA' || spin), d = () => dir.clone().applyAxisAngle(UP, F.yaw); T.cut(k);
    this.on(k, () => { F.blood.add(wound, size, 0.14); F.jolt.chest.v += belly ? -3.2 : 2; F.jolt.head.v += belly ? -4 : 3; }); const spray = (t: number, n: number, v: number) => this.on(t, () => { if (F.weapon !== 'none' || F.dead < 2) this.w.blood.spray(F.bodyPoint(bone, wound), d(), n, v, 0.6); }); spray(k + pull + 0.02, amount, 2.5); if (pulse) { spray(k + pull + 0.24, amount * 0.6, 2.1); spray(k + pull + 0.5, amount * 0.4, 1.7); } this.on(k + pull + 0.02, () => { F.blood.add(V(wound.x + 0.03, wound.y - 0.13, 0.135), size * 1.5, 0.12); if (pull > 0.1) this.w.sound('flesh', 0.7); });
    const fall = k + (from ? 0.62 : spin ? 0.16 : clip === 'deathC' ? 0.05 : pull + this.j(0.18, 0.42));
    if (!from) { if (belly) T.key(k + 0.16, { lean: 0.34, nod: 0.45, crouch: 0.18, hx: -0.40, hy: 1.12, hz: 0.24, twist: 0.05, ...(L.shield ? { sx: 0.44, sy: 0.92, syaw: 0.9 } : {}) }).key(k + 0.5, { lean: 0.38, nod: 0.55, crouch: 0.22, tilt: 0.12 }).key(k + 0.72, { hx: 0.02, hy: 1.10, hz: 0.20, dx: 1, dy: 0, dz: 0.2, ex: -1, ey: -0.6, ez: 0.1, gripR: 0.6, adv: adv - 0.06 }); else T.key(k + 0.18, { nod: -0.22, tilt: 0.3, lean: 0.02, crouch: 0.14, hx: -0.44, hy: 1.02, hz: 0.20, gripR: 0.8, ...(L.shield ? { sy: 0.80 } : {}) }).key(k + 0.55, { hx: 0.02, hy: 1.48, hz: 0.20, dx: 1, dy: 0.2, dz: 0, ex: -1, ey: -0.8, ez: 0.3, gripR: 0.5, adv: adv - 0.2, lean: -0.08, crouch: 0.18 }); }
    this.on(Math.min(fall, k + 0.32), () => this.letGo(F)); if (L.shield) this.on(fall + 0.05, () => this.dropShield(F));
    const S: Record<string, [number, number, number, number]> = { deathA: [1.62, 4.55, 1.25, -0.24], deathD: [0.5, 2.15, 1, 0], deathC: [0.22, 2.4, 1.25, 0], deathSpin: [0.62, 3.2, 1.2, 0] }, [f0, f1, sp, sh] = S[clip], a0 = from ?? f0, len = (f1 - a0) / sp; T.hold(fall, 'fall', 'fallT'); T.key(fall, { fall: 0, fallT: a0 }).key(fall + (clip === 'deathC' ? 0.16 : from ? 0.5 : 0.36), { fall: 1 }).key(fall + len, { fallT: f1 });
    this.on(fall - 0.01, () => { F.deathClip = { name: clip, turn: 0, shift: V(0, 0, sh) }; }); this.on(fall + 0.3, () => { F.dead = 1; }); this.on(fall + len * 0.42, () => { this.w.sound('fall', 0.8); }); this.on(fall + len * 0.66, () => { this.w.sound('fall', 1); this.w.shake(0.35); const p = F.bodyPoint(bone, V(0, wound.y, 0)); this.w.blood.pool(p.x, p.z, 0.55 + this.jr(0, 0.2)); }); this.dies = fall + len;
  }
  private dies = 0;
  private victor(W: Side, t: number, adv: number) {
    const k = W.T, g = this.guard(W); k.hold(t - 0.9); k.key(t - 0.2, { ...g, adv, lean: 0.20, nod: 0.18, over: 0, lock: 0, cut: 0, kick: 0, hy: 0.98, hz: 0.14, sy: W.shield ? g.sy! - 0.06 : g.sy }); const e = Math.max(t + 0.5, this.dies - 0.3), roar = !W.style.roman && this.rnd() < 0.4;
    if (roar) k.key(e, { hx: -0.34, hy: 1.92, hz: 0.05, dx: 0, dy: 1, dz: 0.2, ex: -1, ey: -0.3, ez: 0, lean: -0.12, nod: -0.25, crouch: 0.03, stride: 0.4 }).key(e + 0.8, { hy: 1.86 });
    k.key(e + (roar ? 1.5 : 0.7), { crouch: 0.03, lean: 0.06, nod: 0.18, stride: 0.28, width: 0.30, ...(W.weapon === 'spear' ? { hx: -0.40, hy: 0.94, hz: 0.10, dx: 0, dy: 0.9, dz: 0.4 } : { hx: -0.33, hy: 0.84, hz: 0.10, dx: 0.06, dy: -0.42, dz: 0.9 }), ex: -0.4, ey: -0.5, ez: -1, hips: -0.05, twist: -0.05, ...(W.shield ? { sx: 0.24, sy: 0.90, sz: 0.30, syaw: 0.25, spitch: 0, sroll: 0 } : {}) }); return e + (roar ? 1.8 : 1.2);
  }

  // ---------- Folgen ----------
  private hitFx(F: Side, kind: 'wood' | 'metal', power: number) { const p = F.F.tipWorld(), d = V(0, 0.4, -1).applyAxisAngle(UP, F.F.yaw); this.w.sound(kind, power); this.w.chips(p, d, kind === 'wood' ? 7 : 16, kind === 'wood' ? 'wood' : 'spark'); if (kind === 'wood') this.w.chips(p, d, 5, 'spark'); this.w.shake(0.25 * power); }
  private breakSpear(F: Fighter, stuckIn: Fighter | null) {
    const w = F.spear.whole, p = V(0, 0.32, 0).applyMatrix4(w.matrixWorld); this.w.sound('crack', 1.2); this.w.shake(0.6); this.w.chips(p, V(0, 1, 0), 30, 'wood'); const h = F.spear.head; h.position.setFromMatrixPosition(w.matrixWorld); h.quaternion.setFromRotationMatrix(w.matrixWorld);
    if (stuckIn) { // Spitze bleibt, wo sie steckt; das verbogene Ende hängt nach unten
      const tip = F.tipWorld(), d = V(0, 1, 0).applyQuaternion(h.quaternion); h.quaternion.setFromUnitVectors(PILUM_BENT.dir, d); const low = V(0, 0.2, 0).sub(PILUM_BENT.tip).applyQuaternion(h.quaternion), flat = low.clone().addScaledVector(d, -low.dot(d)), down = V(0, -1, 0).addScaledVector(d, d.y); const a = Math.atan2(d.dot(flat.clone().cross(down)), flat.dot(down)); h.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(d, a)); h.position.copy(tip).sub(PILUM_BENT.tip.clone().applyQuaternion(h.quaternion)); }
    this.w.scene.add(h); h.updateMatrixWorld(true); if (stuckIn) stuckIn.shield.attach(h); else this.w.props.push({ o: h, p: h.position, v: V(0, 0, 1).applyAxisAngle(UP, F.yaw).multiplyScalar(0.9).add(V(this.jr(-0.8, 0.8), 1.9, 0)), w: V(3, 1.5, -5), flat: 'rod', half: 0.4, rest: false });
    w.visible = false; F.man.group.add(F.spear.shaft); F.weapon = 'stub';
  }
  private free(o: THREE.Object3D) { this.w.scene.attach(o); }
  private toss(F: Fighter, v: THREE.Vector3) { if (F.weapon !== 'stub' && F.weapon !== 'spear') return; const o = F.weapon === 'stub' ? F.spear.shaft : F.spear.whole; this.free(o); F.weapon = 'none'; this.w.props.push({ o, p: o.position, v: v.clone().applyAxisAngle(UP, F.yaw), w: V(2, 0.5, 2.5), flat: 'rod', half: 0.5, rest: false }); }
  private letGo(F: Fighter) { if (F.weapon === 'none') return; const o = F.weapon === 'blade' ? F.blade : F.weapon === 'stub' ? F.spear.shaft : F.spear.whole, half = F.weapon === 'blade' ? 0.2 : 0.9; this.free(o); F.weapon = 'none'; this.w.props.push({ o, p: o.position, v: V(-0.4, 0.2, 0.2).applyAxisAngle(UP, F.yaw), w: V(1, 1, 3), flat: 'rod', half, rest: false }); }
  private dropShield(F: Fighter, v = V(0.5, 0.1, 0.15)) { if (!F.shieldHeld) return; this.free(F.shield); F.shieldHeld = false; this.w.sound('wood', 0.5); this.w.props.push({ o: F.shield, p: F.shield.position, v: v.applyAxisAngle(UP, F.yaw), w: V(0.6, 0.2, -0.8), flat: 'plate', half: 0.5, rest: false }); }

  private walk: { F: Fighter; from: THREE.Vector3; to: THREE.Vector3; yaw0: number; way: number; yaw1: number; t0: number; dur: number } | null = null;
  /** Der Sieger geht auf sein neues Feld. Gibt zurück, wann er dort steht. */
  march(to: THREE.Vector3, yaw: number, t: number) {
    const F = this.choice.winner === 'roman' ? this.R : this.G, from = F.pos.clone(), d = to.clone().sub(from), L = d.length(), dur = 0.45 + L / 1.45; this.walk = { F, from, to: to.clone(), yaw0: F.yaw - F.tracks.get('turn', t), way: L > 0.3 ? Math.atan2(d.x, d.z) : yaw, yaw1: yaw, t0: t, dur }; return t + dur + 0.35;
  }
  private walking(at: number) { const w = this.walk!, u = clampN((at - w.t0) / w.dur, 0, 1), s = (a: number, b: number) => { const k = clampN((at - w.t0 - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x)), y = w.yaw0 + wrap(w.way - w.yaw0) * s(0, 0.4); return { at: w.from.clone().lerp(w.to, u * u * (3 - 2 * u)), yaw: y + wrap(w.yaw1 - y) * s(w.dur - 0.25, w.dur + 0.3) }; }
  /** Wo die beiden zum Zeitpunkt `at` stehen; die Wege sind geplant, also geht das auch für gleich. */
  where(at: number): [THREE.Vector3, THREE.Vector3] { const go = (F: Fighter, s: number) => (this.walk?.F === F && at >= this.walk.t0 ? this.walking(at).at : this.spot(F, s, at)); return [go(this.R, 1), go(this.G, -1)]; }
  get spoils(): Arms { const F = this.choice.winner === 'roman' ? this.R : this.G; return { weapon: F.weapon === 'spear' ? 'spear' : 'blade', shield: F.shieldHeld }; }
  private spot(F: Fighter, s: number, at: number) { const a = this.facing(at), d = V(Math.sin(a), 0, Math.cos(a)); return this.center.clone().addScaledVector(d, s * F.tracks.get('adv', at)).add(V(d.z, 0, -d.x).multiplyScalar(s * F.tracks.get('lat', at))); }

  facing(t: number) { return this.axis + this.spin.get('turn', t); }
  /** Zeitfaktor (kurze Zeitlupe bei Bruch und Treffer). */
  pace(t: number) { let k = 1; for (const [a, b, s] of this.slow) if (t > a - 0.05 && t < b) k = Math.min(k, s); return k; }
  update(t: number, dt: number) {
    if (!this.sorted) { this.events.sort((a, b) => a.t - b.t); this.sorted = true; } while (this.done < this.events.length && this.events[this.done].t <= t) this.events[this.done++].f();
    const { R, G } = this, place = (F: Fighter, E: Fighter, s: number): Place => (at) => { if (this.walk?.F === F && at >= this.walk.t0) return this.walking(at); const p = this.spot(F, s, at), q = this.spot(E, -s, at); return { at: p, yaw: Math.atan2(q.x - p.x, q.z - p.z) }; };
    const eyeR = R.bodyPoint('head', V(0, 1.66, 0)), eyeG = G.bodyPoint('head', V(0, 1.66, 0)); this.keepApart(dt);
    const see = (F: Fighter, foe: THREE.Vector3, dead: boolean) => { const e = dead ? foe.clone().setY(0.5) : foe, w = this.walk; if (w?.F === F) e.lerp(F.pos.clone().add(V(Math.sin(F.yaw) * 5, 1.62, Math.cos(F.yaw) * 5)), clampN((t - w.t0) / 0.5, 0, 1)); return e; };
    const s1 = R.update(t, dt, place(R, G, 1), see(R, eyeG, !!G.dead)), s2 = G.update(t, dt, place(G, R, -1), see(G, eyeR, !!R.dead)); if (s1 || s2) this.w.sound('step', 0.5 + Math.random() * 0.3);
    for (let i = this.flights.length - 1; i >= 0; i--) { const f = this.flights[i], u = clampN((t - f.t0) / (f.t1 - f.t0), 0, 1), to = f.to(), p = f.from.clone().lerp(to, u); p.y += 4 * f.arc * u * (1 - u); const dir = to.clone().sub(f.from); dir.y += 4 * f.arc * (1 - 2 * u); dir.normalize(); f.o.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(UP, dir), u < 1 ? Math.min(1, u * 4) : 1); f.o.position.copy(p).addScaledVector(V(0, 1, 0).applyQuaternion(f.o.quaternion), -f.tip); f.o.updateMatrixWorld(true); if (u >= 1) { this.flights.splice(i, 1); f.land(dir); } }
    R.blood.step(dt); G.blood.step(dt);
  }
  /** Schilde schieben sich nicht ineinander: beide geben nach. */
  private keepApart(dt: number) {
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
