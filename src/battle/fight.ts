// Ein Kampf auf Leben und Tod, zusammengesetzt aus Szenen: Speere, Bruch, Klinge, Ende. Jeder Lauf mischt sie anders.
// `adv` = Abstand zur Mitte in Blickrichtung (negativ = dahinter). Zeiten in Sekunden, Längen in Metern.
import * as THREE from 'three';
import type { Fighter, Place, Prop } from './fighter.ts';
import { PILUM_BENT } from './gear.ts';
import type { Drops } from './blood.ts';
import { Tracks, type Values } from './tracks.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type P = Partial<Values>;
export type SoundName = 'wood' | 'metal' | 'crack' | 'flesh' | 'step' | 'swing' | 'draw' | 'fall' | 'drop';
export interface World { blood: Drops; sound(n: SoundName, power?: number): void; chips(at: THREE.Vector3, dir: THREE.Vector3, n: number, kind: 'wood' | 'spark'): void; props: Prop[]; scene: THREE.Object3D; shake(k: number): void }
export interface Choice { winner: 'roman' | 'german'; opening: number[]; seed: number }

const R_SPEAR: P = { crouch: 0.10, lean: 0.12, side: 0, twist: -0.30, hips: -0.28, stride: 0.48, width: 0.34, turn: 0, hx: -0.34, hy: 1.06, hz: -0.02, dx: 0.12, dy: 0.05, dz: 1, ex: -0.5, ey: -0.5, ez: -1, over: 0, lock: 0, sx: 0.09, sy: 1.01, sz: 0.42, spitch: -0.05, syaw: -0.05, sroll: 0, lx: 0.9, ly: -0.8, lz: -0.2, nod: 0.02, tilt: 0, gripR: 1, gripL: 1 };
const G_SPEAR: P = { crouch: 0.09, lean: 0.10, side: 0, twist: -0.42, hips: -0.30, stride: 0.50, width: 0.36, turn: 0, hx: -0.31, hy: 1.64, hz: -0.16, dx: 0.10, dy: -0.08, dz: 1, ex: -1, ey: -0.45, ez: -0.35, over: 1, lock: 0, sx: 0.13, sy: 1.08, sz: 0.42, spitch: -0.04, syaw: 0.05, sroll: 0.10, lx: 0.9, ly: -0.8, lz: -0.2, nod: 0, tilt: 0, gripR: 1, gripL: 1 };
const R_BLADE: P = { ...R_SPEAR, crouch: 0.13, lean: 0.16, twist: -0.34, hx: -0.30, hy: 1.00, hz: 0.02, dx: 0.16, dy: 0.16, dz: 1, sy: 1.03, sz: 0.44 };
const G_BLADE: P = { ...G_SPEAR, crouch: 0.12, lean: 0.12, twist: -0.24, over: 0, hx: -0.34, hy: 1.12, hz: 0.14, dx: 0.30, dy: 0.42, dz: 1, ex: -0.7, ey: -0.7, ez: -0.5, sy: 1.06 };

export class Fight {
  length = 0; hit = 0; private events: { t: number; f: () => void }[] = []; private done = 0; private spin = new Tracks({}); readonly R: Fighter; readonly G: Fighter; private w: World; readonly slow: [number, number, number][] = [];
  readonly axis: number; readonly center: THREE.Vector3; readonly choice: Choice; private rnd: () => number;
  /** `axis` = Blickrichtung des Römers als Drehwinkel um y. */
  constructor(R: Fighter, G: Fighter, w: World, center: THREE.Vector3, axis: number, choice: Choice) {
    this.R = R; this.G = G; this.w = w; this.center = center.clone(); this.axis = axis; this.choice = choice;
    let s = Math.floor(choice.seed * 2147483000) + 7; this.rnd = () => (s = (s * 48271) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) this.rnd();
    R.tracks = new Tracks({ ...R_SPEAR, adv: -1.62, crouch: 0.01, lean: 0, twist: -0.08, hips: -0.05, stride: 0.10, width: 0.24, hx: -0.40, hy: 1.10, hz: 0.10, dx: -0.02, dy: 1, dz: 0.03, ex: -0.4, ey: -0.4, ez: -1, sx: 0.16, sy: 0.86, sz: 0.36, spitch: 0, syaw: 0 });
    G.tracks = new Tracks({ ...G_SPEAR, adv: -1.62, crouch: 0.02, lean: 0.02, twist: -0.12, hips: -0.08, stride: 0.16, width: 0.32, over: 0, hx: -0.44, hy: 1.02, hz: 0.12, dx: -0.05, dy: 1, dz: 0.12, ex: -0.4, ey: -0.4, ez: -1, sx: 0.27, sy: 0.92, sz: 0.24, spitch: 0.02, syaw: 0.45, sroll: 0.16 });
    this.write();
  }
  private on(t: number, f: () => void) { this.events.push({ t, f }); }
  private j(a: number, b: number) { return a + (b - a) * this.rnd(); }

  // ---------- Szenen ----------
  private write() {
    const { R, G } = this, r = R.tracks, g = G.tracks; let t = 0.55;
    // In Stellung gehen
    r.hold(t); g.hold(t); r.key(t + 0.55, { hx: -0.40, hy: 1.12, hz: 0.02, dx: 0.05, dy: 0.5, dz: 0.8 }).key(t + 0.95, { ...R_SPEAR, adv: -1.42 });
    g.key(t + 0.45, { hx: -0.44, hy: 1.32, hz: 0.02, dx: 0, dy: 1, dz: 0.1, sx: 0.20, syaw: 0.2 }); // Griffwechsel über die Schulter
    this.on(t + 0.62, () => { /* Speer in der Hand gedreht */ });
    g.key(t + 0.62, { gripR: 0.4 }).key(t + 1.15, { ...G_SPEAR, adv: -1.42 }); g.key(t + 0.70, { over: 0 }).key(t + 0.701, { over: 1 });
    t += 1.35;
    // Belauern: umeinander kreisen, Finte
    const turn = this.j(0.25, 0.5) * (this.rnd() < 0.5 ? -1 : 1); this.spin.key(t - 0.4, { turn: 0 }).key(t + 1.0, { turn });
    r.key(t + 0.35, { hz: 0.10, hy: 1.08, twist: -0.18 }).key(t + 0.62, { hz: -0.02, twist: -0.30, hy: 1.06 }); g.key(t + 0.45, { sy: 1.14, crouch: 0.13 }).key(t + 0.8, { sy: 1.08, crouch: 0.09 });
    t += 0.75;
    for (const o of this.choice.opening) t = [this.highThrust, this.pilumThrust, this.lowThrust][o].call(this, t) + this.j(0.05, 0.25);
    this.spin.key(t, { turn: this.spin.last('turn') });
    t = this.pilumBreaks(t); t = this.spearBreaks(t); 
    this.spin.key(t, { turn: this.spin.last('turn') }).key(t + 0.9, { turn: this.spin.last('turn') + this.j(-0.3, 0.3) });
    t = this.choice.winner === 'roman' ? this.romanKills(t) : this.germanKills(t);
    this.length = t;
  }
  /** Germane sticht von oben, der Römer fängt es mit dem Schild und schiebt es weg. */
  private highThrust(t: number) {
    const { R, G } = this, r = R.tracks, g = G.tracks; r.hold(t); g.hold(t);
    g.key(t + 0.34, { hx: -0.34, hy: 1.74, hz: -0.36, dy: -0.04, twist: -0.66, lean: -0.02, adv: -1.46, hips: -0.42 }); this.on(t + 0.3, () => { G.target = (u, v, d) => R.shieldPoint(u, v, d); this.w.sound('swing'); });
    g.key(t + 0.30, { lock: 0, u: -0.2, v: 0.42, depth: 0 }).key(t + 0.55, { lock: 1, hx: -0.14, hy: 1.58, hz: 0.42, twist: 0.44, lean: 0.36, hips: 0.12, adv: -0.80, stride: 0.90, sx: 0.30, sz: 0.24, syaw: 0.5 }, true);
    r.key(t + 0.30, { sy: 1.05 }).key(t + 0.52, { sy: 1.17, sz: 0.50, spitch: -0.20, crouch: 0.18, lean: 0.18, nod: 0.12 });
    this.on(t + 0.55, () => { this.clash(G, 'wood', 1); R.jolt.shieldZ.v -= 1.9; R.jolt.shieldPitch.v -= 3.2; R.jolt.chest.v += 1.6; R.jolt.hip.v -= 0.7; });
    g.key(t + 0.72, { lock: 1, u: 0.55, v: 0.62 }).key(t + 0.90, { lock: 0, u: 0.95, v: 0.7 }).key(t + 1.25, { ...G_SPEAR, adv: -1.40 }); r.key(t + 0.78, { syaw: 0.42, sx: 0.15, sy: 1.14, sz: 0.50 }).key(t + 1.20, { ...R_SPEAR, adv: -1.40 });
    return t + 1.25;
  }
  /** Römer stößt mit dem Pilum an seinem Schild vorbei, der Germane dreht die Fläche weg. */
  private pilumThrust(t: number) {
    const { R, G } = this, r = R.tracks, g = G.tracks; r.hold(t); g.hold(t);
    r.key(t + 0.30, { hz: -0.26, hy: 1.10, twist: -0.58, lean: 0.04, adv: -1.45, lock: 0, u: 0.1, v: 0.2, depth: 0 }); this.on(t + 0.27, () => { R.target = (u, v, d) => G.shieldPoint(u, v, d); this.w.sound('swing'); });
    r.key(t + 0.50, { lock: 1, hx: -0.20, hy: 1.20, hz: 0.55, twist: 0.46, lean: 0.34, hips: 0.10, adv: -0.66, stride: 0.92, sx: 0.24, sz: 0.30, syaw: 0.32 }, true);
    g.key(t + 0.46, { sy: 1.12, sz: 0.50, syaw: -0.12, crouch: 0.14, lean: 0.06 }); this.on(t + 0.50, () => { this.clash(R, 'wood', 0.9); G.jolt.shieldZ.v -= 1.8; G.jolt.shieldYaw.v += 4; G.jolt.chest.v += 1.4; G.jolt.hip.v -= 0.6; });
    r.key(t + 0.68, { lock: 1, u: -0.6, v: 0.24 }).key(t + 0.84, { lock: 0 }).key(t + 1.18, { ...R_SPEAR, adv: -1.40 }); g.key(t + 0.70, { syaw: 0.62, sx: 0.24, sz: 0.44, adv: -1.50 }).key(t + 1.15, { ...G_SPEAR, adv: -1.40 });
    return t + 1.2;
  }
  /** Stich nach dem Bein, der Schild fährt herunter; manchmal streift die Spitze trotzdem. */
  private lowThrust(t: number) {
    const { R, G } = this, r = R.tracks, g = G.tracks, graze = this.rnd() < 0.55; r.hold(t); g.hold(t);
    g.key(t + 0.36, { hx: -0.36, hy: 1.70, hz: -0.30, dy: -0.35, twist: -0.6, adv: -1.42, crouch: 0.16, lock: 0, u: 0.5, v: -0.62, depth: 0 }); this.on(t + 0.33, () => { const leg = V(0.15, 0.47, 0.06); G.target = graze ? (_u, _v, d) => R.bodyPoint('caL', leg).add(V(0.05, 0, 0).applyAxisAngle(V(0, 1, 0), R.yaw)).addScaledVector(V(0, 0, 1).applyAxisAngle(V(0, 1, 0), R.yaw), -d) : (u, v, d) => R.shieldPoint(u, v, d); this.w.sound('swing'); });
    g.key(t + 0.58, { lock: 1, hx: -0.18, hy: 1.30, hz: 0.46, dy: -0.5, twist: 0.42, lean: 0.50, crouch: 0.24, adv: -0.75, stride: 0.98, sx: 0.30, sz: 0.26, syaw: 0.4 }, true); r.key(t + 0.40, { sy: 1.0 }).key(t + 0.60, { sy: 0.70, crouch: 0.22, lean: 0.24, sz: 0.46, spitch: 0.10 });
    this.on(t + 0.58, () => { if (graze) { this.w.sound('flesh', 0.6); R.blood.add(V(0.165, 0.46, 0.07), 0.055); this.w.blood.spray(G.tipWorld(), V(0.3, 0.4, 0.2).applyAxisAngle(V(0, 1, 0), G.yaw), 14, 1.6, 0.5); R.jolt.hip.v -= 0.5; } else { this.clash(G, 'wood', 0.8); R.jolt.shieldZ.v -= 1.4; } });
    g.key(t + 0.74, { lock: 0 }).key(t + 1.22, { ...G_SPEAR, adv: -1.40 }); r.key(t + 0.86, { sy: 0.80 }).key(t + 1.22, { ...R_SPEAR, adv: -1.42 });
    return t + 1.25;
  }
  /** Das Pilum bleibt im Schild stecken, verbiegt und bricht: genau dafür war es gebaut. Dann zieht der Römer das Schwert. */
  private pilumBreaks(t: number) {
    const { R, G } = this, r = R.tracks, g = G.tracks; r.hold(t); g.hold(t);
    r.key(t + 0.36, { hz: -0.32, hy: 1.12, twist: -0.66, lean: -0.02, adv: -1.48, lock: 0, u: -0.25, v: 0.30, depth: 0 }); this.on(t + 0.33, () => { R.target = (u, v, d) => G.shieldPoint(u, v, d); this.w.sound('swing', 1.2); });
    r.key(t + 0.56, { lock: 1, depth: 0.10, hx: -0.20, hy: 1.22, hz: 0.58, twist: 0.52, lean: 0.42, hips: 0.15, adv: -0.66, stride: 0.95, sx: 0.28, sz: 0.24, syaw: 0.4 }, true); g.key(t + 0.52, { sy: 1.12, sz: 0.50, syaw: 0, crouch: 0.16 });
    this.on(t + 0.56, () => { this.clash(R, 'wood', 1.3); G.jolt.shieldZ.v -= 2.6; G.jolt.chest.v += 2.4; G.jolt.hip.v -= 1.3; });
    // Zerren
    g.key(t + 0.80, { sz: 0.42, adv: -1.42, lean: 0 }).key(t + 1.02, { syaw: 0.42, sx: 0.30, twist: 0.05, lean: -0.05 }).key(t + 1.22, { syaw: -0.75, sx: 0.02, twist: -0.75, side: -0.25, sroll: -0.25, adv: -1.48 }, true); r.key(t + 1.02, { lock: 1, lean: 0.30, adv: -0.72 }).key(t + 1.22, { lock: 1, lean: 0.48, twist: 0.7, adv: -0.66 });
    this.on(t + 1.22, () => { this.breakSpear(R, G); R.jolt.chest.v -= 2.2; R.jolt.twist.v += 3; }); this.slow.push([t + 1.16, t + 1.42, 0.4]);
    r.key(t + 1.24, { lock: 0, hx: -0.12, hy: 1.24, hz: 0.52 }).key(t + 1.55, { adv: -1.30, lean: 0.14, twist: -0.2, hx: -0.42, hy: 1.10, hz: 0.18, dx: 0.1, dy: 0.7, dz: 0.8, stride: 0.6, sx: 0.09, sy: 1.10, sz: 0.46, syaw: -0.05 }); g.key(t + 1.70, { ...G_SPEAR, adv: -1.55, sy: 0.98, spitch: 0.16 }); // das Eisen zieht seinen Schild herunter
    // Stumpf weg, Schwert heraus
    r.key(t + 1.72, { gripR: 1 }).key(t + 1.80, { hx: -0.52, hy: 1.02, hz: 0.06, gripR: 0.3 }); this.on(t + 1.76, () => this.toss(R, V(-0.9, 0.6, 0.2)));
    r.key(t + 2.08, { hx: -0.215, hy: 1.06, hz: 0.11, dx: 0, dy: -1, dz: 0.18, ex: -1, ey: 0.1, ez: -0.7, gripR: 0.4, twist: -0.1 }).key(t + 2.14, { gripR: 1 }); this.on(t + 2.13, () => { R.weapon = 'blade'; this.w.sound('draw'); });
    r.key(t + 2.32, { hx: -0.27, hy: 1.34, hz: 0.10, dx: 0.0, dy: -0.75, dz: 0.55 }).key(t + 2.62, { ...R_BLADE, adv: -1.25 }); g.key(t + 2.2, { hz: -0.10 });
    return t + 2.45;
  }
  /** Der Germane setzt nach; der Schild fängt den Speer, das Schwert schlägt den Schaft durch. */
  private spearBreaks(t: number) {
    const { R, G } = this, r = R.tracks, g = G.tracks; g.hold(t); r.key(t + 0.17, { ...R_BLADE, adv: -1.25 });
    g.key(t + 0.32, { hx: -0.36, hy: 1.72, hz: -0.34, twist: -0.66, lean: -0.02, adv: -1.45, lock: 0, u: -0.35, v: 0.05, depth: 0 }); this.on(t + 0.3, () => { G.target = (u, v, d) => R.shieldPoint(u, v, d); this.w.sound('swing'); });
    g.key(t + 0.54, { lock: 1, depth: 0.03, hx: -0.12, hy: 1.46, hz: 0.50, twist: 0.46, lean: 0.40, hips: 0.14, adv: -0.98, stride: 0.92, sx: 0.32, sz: 0.24, syaw: 0.55 }, true); r.key(t + 0.50, { sy: 1.12, sz: 0.52, crouch: 0.17, spitch: -0.08 });
    this.on(t + 0.54, () => { this.clash(G, 'wood', 1); R.jolt.shieldZ.v -= 1.6; R.jolt.chest.v += 1.3; });
    g.key(t + 0.92, { lock: 1, lean: 0.36, adv: -1.02 }); r.key(t + 0.74, { syaw: 0.50, sx: 0.20, hx: -0.32, hy: 1.72, hz: 0.10, dx: 0.1, dy: 0.9, dz: 0.25, ex: -1, ey: -0.2, ez: 0, twist: -0.30, lean: 0.04, over: 0, lock: 0 });
    this.on(t + 0.72, () => { this.w.sound('swing'); R.target = () => V(0, 0.52, 0).applyMatrix4(G.spear.whole.matrixWorld).add(V(0, -0.02, 0)); });
    r.key(t + 0.93, { lock: 0.85, hx: -0.16, hy: 1.36, hz: 0.42, dx: 0.35, dy: -0.10, dz: 1, twist: 0.30, lean: 0.30, adv: -1.10 }, true).key(t + 1.0, { lock: 0, hy: 1.02, hx: -0.06, dy: -0.35 });
    this.on(t + 0.93, () => { this.breakSpear(G, null); G.jolt.chest.v -= 1.8; }); this.slow.push([t + 0.88, t + 1.1, 0.4]);
    g.key(t + 0.95, { lock: 0, hx: -0.14, hy: 1.36, hz: 0.52, dy: -0.4 }).key(t + 1.28, { hx: -0.40, hy: 1.30, hz: 0.10, dx: 0, dy: 0.3, dz: 1, adv: -1.35, lean: 0, twist: -0.3, stride: 0.6, sx: 0.12, sy: 1.10, sz: 0.46, syaw: 0 }); r.key(t + 1.35, { ...R_BLADE, adv: -1.02 });
    // Er wirft ihm den Stumpf entgegen und greift zum Messer
    g.key(t + 1.40, { hz: -0.12, hy: 1.55, gripR: 1 }).key(t + 1.52, { hx: -0.24, hy: 1.42, hz: 0.42, gripR: 0.2 }, true); this.on(t + 1.51, () => { this.toss(G, V(0.1, 1.2, 5.2)); this.w.sound('swing', 0.7); }); r.key(t + 1.50, { sy: 1.03 }).key(t + 1.66, { sy: 1.16, nod: 0.15 }).key(t + 1.95, { sy: 1.03, nod: 0.02 }); this.on(t + 1.72, () => { this.w.sound('wood', 0.5); R.jolt.shieldZ.v -= 0.9; });
    g.key(t + 1.54, { over: 1 }).key(t + 1.541, { over: 0 }).key(t + 1.84, { hx: -0.06, hy: 1.08, hz: 0.25, dx: 1, dy: 0.1, dz: 0.05, ex: -1, ey: -0.4, ez: 0.1, gripR: 0.5, twist: -0.1 }).key(t + 1.90, { gripR: 1 }); this.on(t + 1.89, () => { G.weapon = 'blade'; this.w.sound('draw', 0.7); });
    g.key(t + 2.05, { hx: -0.30, hy: 1.14, hz: 0.26, dx: 0.8, dy: 0.3, dz: 0.5 }).key(t + 2.30, { ...G_BLADE, adv: -1.02 });
    return t + 2.35;
  }
  /** Messerhieb auf die Schildkante, dann Schildstoß. */
  private slash(t: number) {
    const { R, G } = this, r = R.tracks, g = G.tracks; g.hold(t); r.hold(t);
    g.key(t + 0.30, { hx: -0.42, hy: 1.74, hz: -0.02, dx: 0, dy: 1, dz: 0.1, twist: -0.6, adv: -0.86, lean: 0.05, lock: 0, u: -0.3, v: 0.95 }); this.on(t + 0.28, () => { G.target = (u, v, d) => R.shieldPoint(u, v, d); this.w.sound('swing'); });
    g.key(t + 0.47, { lock: 1, hx: -0.05, hy: 1.42, hz: 0.52, dx: 0.4, dy: 0.2, dz: 1, twist: 0.5, lean: 0.32, adv: -0.52 }, true).key(t + 0.56, { lock: 0, hx: 0.12, hy: 1.2 }); r.key(t + 0.44, { sy: 1.20, sz: 0.50, crouch: 0.2, nod: 0.18 });
    this.on(t + 0.47, () => { this.clash(G, 'metal', 1); R.jolt.shieldPitch.v -= 2.6; R.jolt.chest.v += 0.9; });
    return t + 0.62;
  }
  private romanKills(t: number) {
    const { R, G } = this, r = R.tracks, g = G.tracks; t = this.slash(t);
    // Schildstoß: der Buckel trifft, der Germane taumelt, seine Deckung geht auf
    r.key(t + 0.16, { sz: 0.34, twist: -0.1, lean: 0.10, adv: -0.80, sy: 1.10, hx: -0.34, hy: 1.02, hz: -0.20, dy: 0.10, crouch: 0.16 }).key(t + 0.34, { sz: 0.70, sy: 1.14, twist: -0.50, lean: 0.38, adv: -0.48, stride: 0.80, spitch: -0.10 }, true); g.key(t + 0.24, { hx: -0.24, hy: 1.20, hz: 0.24, twist: -0.1, lean: 0.12, adv: -0.80 });
    this.on(t + 0.34, () => { this.w.sound('metal', 1.2); this.w.sound('wood', 1); this.w.shake(1); G.jolt.chest.v += 5.2; G.jolt.head.v += 5; G.jolt.shieldZ.v -= 3.2; G.jolt.shieldYaw.v += 5; });
    g.key(t + 0.62, { adv: -1.12, lean: -0.24, twist: 0.35, hx: -0.62, hy: 1.36, hz: 0.10, dx: -0.5, dy: 0.6, dz: 0.6, sx: 0.50, sy: 1.08, sz: 0.22, syaw: 1.05, sroll: 0.35, crouch: 0.12, nod: -0.1 }).key(t + 0.80, { adv: -1.03, lean: -0.12 });
    // Stich von unten in den Bauch
    const wound = V(-0.02, 1.15, 0.13); r.key(t + 0.56, { sz: 0.44, sx: 0.20, syaw: 0.30, hz: -0.26, hy: 0.98, twist: -0.56, lean: 0.16, lock: 0, depth: -0.02 }); this.on(t + 0.52, () => { R.target = (_u, _v, d) => G.bodyPoint('spine1', V(wound.x, wound.y + d * 0.35, wound.z - d)); this.w.sound('swing', 0.8); });
    const k = (this.hit = t + 0.80); r.key(k, { lock: 1, depth: 0.15, hx: -0.14, hy: 1.02, hz: 0.52, twist: 0.52, lean: 0.36, hips: 0.2, adv: -0.02, stride: 0.86, crouch: 0.20, sx: 0.36, sz: 0.30, syaw: 0.62 }, true); this.slow.push([k - 0.04, k + 0.30, 0.38]);
    this.on(k, () => { this.w.sound('flesh', 1); this.w.shake(0.7); G.blood.add(wound, 0.115, 0.10); this.w.blood.spray(G.bodyPoint('spine1', wound), V(0.15, 0.25, 0.8).applyAxisAngle(V(0, 1, 0), G.yaw), 30, 1.5, 0.6); G.jolt.chest.v -= 3.4; G.jolt.head.v -= 4; R.bladeBlood.value = 0.85; });
    g.key(k + 0.16, { lean: 0.34, nod: 0.45, crouch: 0.18, hx: -0.40, hy: 1.12, hz: 0.24, gripR: 0.8, sx: 0.44, sy: 0.92, syaw: 0.9, twist: 0.05 }).key(k + 0.55, { lean: 0.38, nod: 0.55, crouch: 0.22, tilt: 0.12 }); this.on(k + 0.30, () => this.drop(G, V(-0.3, 0.1, 0.2)));
    r.key(k + 0.28, { lock: 1, depth: 0.18, lean: 0.38 }).key(k + 0.52, { lock: 1, depth: 0.10 }).key(k + 0.70, { lock: 0, hx: -0.34, hy: 1.02, hz: -0.10, twist: -0.42, lean: 0.10, adv: -0.32, depth: -0.05 }); 
    this.on(k + 0.62, () => { this.w.sound('flesh', 0.7); this.w.blood.spray(G.bodyPoint('spine1', wound), V(0.1, 0.35, 1).applyAxisAngle(V(0, 1, 0), G.yaw), 140, 2.5, 0.8); G.blood.add(V(0.03, 1.02, 0.14), 0.13, 0.08); R.shieldBlood.value = 0.8; R.blood.add(V(-0.12, 1.05, 0.16), 0.05); R.blood.add(V(-0.29, 1.02, 0.03), 0.06); });
    g.key(k + 0.72, { hx: 0.02, hy: 1.10, hz: 0.20, dx: 1, dy: 0, dz: 0.2, ex: -1, ey: -0.6, ez: 0.1, gripR: 0.6, adv: -1.16 }); this.on(k + 0.85, () => this.dropShield(G)); g.key(k + 0.95, { sx: 0.36, sy: 0.92, sz: 0.16, crouch: 0.24, adv: -1.20 });
    const clip = this.rnd() < 0.5 ? 'deathA' : 'deathD', back = clip === 'deathA' ? -1.05 : -0.55; this.collapse(G, k + 0.85, clip, V(0, 0, clip === 'deathA' ? -0.22 : 0)); r.key(k + 1.1, { ...R_BLADE, adv: (back - 0.32) / 2, twist: -0.2 }).key(k + 1.6, { adv: back });
    this.on(k + 1.0, () => this.drip(G, 'spine1', wound, 5)); return this.victor(R, k + 2.5, R_BLADE, back);
  }
  private germanKills(t: number) {
    const { R, G } = this, r = R.tracks, g = G.tracks; r.hold(t); g.hold(t);
    // Römer stößt, der Germane lässt die Klinge am Schild vorbei
    r.key(t + 0.26, { hz: -0.24, hy: 1.02, twist: -0.56, lean: 0.10, adv: -0.90, lock: 0, u: 0.35, v: 0.15, depth: 0 }); this.on(t + 0.24, () => { R.target = (u, v, d) => G.shieldPoint(u, v, d); this.w.sound('swing'); });
    r.key(t + 0.45, { lock: 1, hx: -0.14, hy: 1.16, hz: 0.55, twist: 0.50, lean: 0.36, hips: 0.12, adv: -0.55, stride: 0.88, sx: 0.26, sz: 0.36, syaw: 0.30 }, true); g.key(t + 0.42, { sy: 1.12, sz: 0.50, syaw: 0.1, adv: -0.95 });
    this.on(t + 0.45, () => { this.clash(R, 'metal', 1); G.jolt.shieldZ.v -= 1.4; G.jolt.shieldYaw.v -= 3; });
    r.key(t + 0.60, { lock: 1, u: 0.9 }).key(t + 0.70, { lock: 0, hz: 0.5, hx: -0.05 }); g.key(t + 0.66, { syaw: -0.55, sx: 0.06, twist: -0.4, adv: -0.90, side: -0.2 });
    // Er hakt die Schildkante ein, reißt den Schild herunter und kommt darüber
    g.key(t + 0.92, { sx: 0.05, sy: 1.24, sz: 0.62, syaw: -0.15, spitch: 0.35, side: 0, adv: -0.70, hx: -0.38, hy: 1.62, hz: -0.10, dx: 0, dy: 0.8, dz: 0.4, ex: -1, ey: -0.2, ez: -0.2, twist: -0.50, lean: 0.12, lock: 0 }).key(t + 1.12, { sy: 0.98, sz: 0.50, spitch: 0.60, sx: 0.16 }); r.key(t + 0.95, { ...R_BLADE, adv: -0.62, sy: 1.10, sz: 0.46 }).key(t + 1.14, { sy: 0.74, spitch: 0.42, sx: 0.24, syaw: 0.45, lean: 0.34, crouch: 0.2 }, true);
    this.on(t + 0.94, () => { this.w.sound('wood', 0.8); }); this.on(t + 1.08, () => { this.w.sound('wood', 0.8); this.w.shake(0.4); });
    g.key(t + 1.13, { over: 0 }).key(t + 1.131, { over: 1 }).key(t + 1.16, { hx: -0.36, hy: 1.80, hz: -0.08, dx: 0.15, dy: -0.4, dz: 0.8 });
    const wound = V(0.044, 1.545, 0.002); this.on(t + 1.12, () => { G.target = (_u, _v, d) => R.bodyPoint('neck', V(wound.x - d * 0.3, wound.y + 0.02 - d * 0.75, wound.z - d * 0.3)); this.w.sound('swing', 0.8); });
    const k = (this.hit = t + 1.36); g.key(k, { lock: 1, depth: 0.09, hx: -0.06, hy: 1.62, hz: 0.48, dy: -0.8, twist: 0.42, lean: 0.34, hips: 0.2, adv: -0.44, stride: 0.80 }, true); this.slow.push([k - 0.04, k + 0.30, 0.38]);
    this.on(k, () => { this.w.sound('flesh', 1); this.w.shake(0.6); R.blood.add(wound, 0.10, 0.16); this.w.blood.spray(R.bodyPoint('neck', wound), V(0.7, 0.7, 0.4).applyAxisAngle(V(0, 1, 0), R.yaw), 40, 2.0, 0.5); R.jolt.chest.v += 1.5; R.jolt.head.v += 3; G.bladeBlood.value = 0.9; });
    r.key(k + 0.20, { nod: -0.22, tilt: 0.35, lean: 0.10, crouch: 0.16, hx: -0.44, hy: 1.02, hz: 0.20, gripR: 0.8, sy: 0.80 }); this.on(k + 0.34, () => this.drop(R, V(-0.4, 0.2, 0.2)));
    g.key(k + 0.26, { lock: 1, depth: 0.11 }).key(k + 0.48, { lock: 0, hx: -0.38, hy: 1.58, hz: 0.02, dy: 0.3, twist: -0.3, lean: 0.06, adv: -0.62 }); for (const [d, n] of [[0.40, 130], [0.62, 85], [0.86, 60], [1.1, 36]] as const) this.on(k + d, () => { this.w.blood.spray(R.bodyPoint('neck', wound), V(0.75, 0.9, 0.35).applyAxisAngle(V(0, 1, 0), R.yaw), n, 2.7 - d, 0.5); });
    this.on(k + 0.42, () => { this.w.sound('flesh', 0.8); R.blood.add(V(0.09, 1.40, 0.13), 0.18, 0.13); G.shieldBlood.value = 0.9; G.blood.add(V(-0.03, 1.36, 0.15), 0.07); G.blood.add(V(-0.29, 0.98, -0.0), 0.05); });
    r.key(k + 0.66, { hx: 0.02, hy: 1.50, hz: 0.20, dx: 1, dy: 0.2, dz: 0, ex: -1, ey: -0.8, ez: 0.3, gripR: 0.55, adv: -0.86, lean: -0.08, sx: 0.36, sy: 0.80, sz: 0.24, syaw: 0.8 }); this.on(k + 0.92, () => this.dropShield(R)); r.key(k + 0.98, { adv: -0.98, lean: -0.12, crouch: 0.2 });
    const clip = this.rnd() < 0.6 ? 'deathD' : 'deathA', back = clip === 'deathA' ? -1.15 : -0.70; this.collapse(R, k + 0.92, clip, V(0, 0, clip === 'deathA' ? -0.28 : 0)); g.key(k + 1.0, { ...G_BLADE, adv: (back - 0.62) / 2, twist: -0.1 }).key(k + 1.6, { adv: back });
    return this.victor(G, k + 2.6, G_BLADE, back);
  }
  /** Tropft nach, solange er noch steht. */
  private drip(F: Fighter, bone: string, at: THREE.Vector3, n: number) { this.w.blood.spray(F.bodyPoint(bone, at), V(0, -0.2, 0.2).applyAxisAngle(V(0, 1, 0), F.yaw), n * 3, 0.6, 0.25); }
  private collapse(F: Fighter, t: number, clip: string, shift: THREE.Vector3) {
    const from = clip === 'deathA' ? 1.62 : 0.5, end = clip === 'deathA' ? 4.55 : 2.15, len = (end - from) / (clip === 'deathA' ? 1.25 : 1.0); F.tracks.hold(t, 'fall', 'fallT');
    F.tracks.key(t, { fall: 0, fallT: from }).key(t + 0.42, { fall: 1 }).key(t + len, { fallT: end }); this.on(t - 0.01, () => { F.deathClip = { name: clip, turn: 0, shift }; }); this.on(t + 0.3, () => { F.dead = 1; });
    this.on(t + len * (clip === 'deathA' ? 0.30 : 0.55), () => { this.w.sound('fall', 0.7); }); this.on(t + len * 0.80, () => { this.w.sound('fall', 1); this.w.shake(0.35); }); this.on(t + len * 0.62, () => { const p = F.bodyPoint(F === this.G ? 'spine1' : 'neck', F === this.G ? V(0, 1.15, 0) : V(0, 1.55, 0)); this.w.blood.pool(p.x, p.z, 0.62 + this.rnd() * 0.16); });
  }
  /** Der Sieger atmet durch, senkt die Waffe, richtet sich auf. */
  private victor(F: Fighter, t: number, guard: P, adv: number) {
    const k = F.tracks; k.key(t - 0.9, { ...guard, adv, lean: 0.20, nod: 0.18, hy: 0.96, hz: 0.14, dy: -0.15, sy: 0.96 }); k.key(t + 0.2, { crouch: 0.06, lean: 0.16, nod: 0.25, hx: -0.40, hy: 0.90, hz: 0.10, dx: 0, dy: -0.75, dz: 0.6, sy: 0.90, stride: 0.42, twist: -0.1 }).key(t + 1.6, { crouch: 0.02, lean: 0.03, nod: 0.12, stride: 0.26, width: 0.30, hx: -0.40, hy: 0.86, hz: 0.06, dx: 0, dy: -0.95, dz: 0.3, sx: 0.24, sy: 0.88, sz: 0.30, syaw: 0.25, hips: -0.05, twist: -0.05 });
    return t + 2.2;
  }

  // ---------- Folgen ----------
  private clash(F: Fighter, kind: 'wood' | 'metal', power: number) { const p = F.tipWorld(), d = V(0, 0.4, -1).applyAxisAngle(V(0, 1, 0), F.yaw); this.w.sound(kind, power); this.w.chips(p, d, kind === 'wood' ? 7 : 16, kind === 'wood' ? 'wood' : 'spark'); if (kind === 'wood') this.w.chips(p, d, 5, 'spark'); this.w.shake(0.25 * power); }
  private breakSpear(F: Fighter, stuckIn: Fighter | null) {
    const w = F.spear.whole, p = V(0, 0.32, 0).applyMatrix4(w.matrixWorld); this.w.sound('crack', 1.2); this.w.shake(0.6); this.w.chips(p, V(0, 1, 0), 26, 'wood');
    const h = F.spear.head; h.position.setFromMatrixPosition(w.matrixWorld); h.quaternion.setFromRotationMatrix(w.matrixWorld);
    if (stuckIn) { // Spitze bleibt, wo sie steckt; das verbogene Ende hängt nach unten
      const tip = F.tipWorld(), d = V(0, 1, 0).applyQuaternion(h.quaternion); h.quaternion.setFromUnitVectors(PILUM_BENT.dir, d); const low = V(0, 0.2, 0).sub(PILUM_BENT.tip).applyQuaternion(h.quaternion), flat = low.clone().addScaledVector(d, -low.dot(d)), down = V(0, -1, 0).addScaledVector(d, d.y); const a = Math.atan2(d.dot(flat.clone().cross(down)), flat.dot(down)); h.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(d, a)); h.position.copy(tip).sub(PILUM_BENT.tip.clone().applyQuaternion(h.quaternion)); }
    this.w.scene.add(h); h.updateMatrixWorld(true);
    if (stuckIn) stuckIn.shield.attach(F.spear.head); // steckt weiter im Schild und schwingt mit
    else { const fwd = V(0, 0, 1).applyAxisAngle(V(0, 1, 0), F.yaw); this.w.props.push({ o: F.spear.head, p: F.spear.head.position, v: fwd.multiplyScalar(1.0).add(V(0.7, 1.9, 0)), w: V(3, 1.5, -5), flat: 'rod', half: 0.4, rest: false }); }
    w.visible = false; F.man.group.add(F.spear.shaft); F.weapon = 'stub';
  }
  private free(o: THREE.Object3D) { this.w.scene.attach(o); }
  private toss(F: Fighter, v: THREE.Vector3) { const o = F.weapon === 'stub' ? F.spear.shaft : F.spear.whole; this.free(o); F.weapon = 'none'; this.w.props.push({ o, p: o.position, v: v.clone().applyAxisAngle(V(0, 1, 0), F.yaw), w: V(2, 0.5, 2.5), flat: 'rod', half: 0.5, rest: false }); }
  private drop(F: Fighter, v: THREE.Vector3) { if (F.weapon !== 'blade') return; const o = F.blade; this.free(o); F.weapon = 'none'; this.w.props.push({ o, p: o.position, v: v.clone().applyAxisAngle(V(0, 1, 0), F.yaw), w: V(1, 1, 3), flat: 'rod', half: 0.2, rest: false }); }
  private dropShield(F: Fighter) { this.free(F.shield); F.shieldHeld = false; this.w.props.push({ o: F.shield, p: F.shield.position, v: V(0.5, 0.1, 0.15).applyAxisAngle(V(0, 1, 0), F.yaw), w: V(0.6, 0.2, -0.8), flat: 'plate', half: 0.5, rest: false }); }

  facing(t: number) { return this.axis + this.spin.get('turn', t); }
  /** Zeitfaktor (kurze Zeitlupe bei Bruch und Treffer). */
  pace(t: number) { let k = 1; for (const [a, b, s] of this.slow) if (t > a - 0.05 && t < b) k = Math.min(k, s); return k; }
  update(t: number, dt: number) {
    this.events.sort((a, b) => a.t - b.t); while (this.done < this.events.length && this.events[this.done].t <= t) this.events[this.done++].f();
    const { R, G } = this, place = (F: Fighter, s: number): Place => (at) => { const a = this.axis + this.spin.get('turn', at), d = V(Math.sin(a), 0, Math.cos(a)); return { at: this.center.clone().addScaledVector(d, s * F.tracks.get('adv', at)).add(V(d.z, 0, -d.x).multiplyScalar(s * F.tracks.get('lat', at))), yaw: s > 0 ? a : a + Math.PI }; };
    const eyeR = R.bodyPoint('head', V(0, 1.66, 0)), eyeG = G.bodyPoint('head', V(0, 1.66, 0));
    const s1 = R.update(t, dt, place(R, 1), G.dead ? eyeG.clone().setY(0.5) : eyeG), s2 = G.update(t, dt, place(G, -1), R.dead ? eyeR.clone().setY(0.5) : eyeR); if (s1 || s2) this.w.sound('step', 0.5 + Math.random() * 0.3);
    R.blood.step(dt); G.blood.step(dt);
  }
}

/** Fallende Dinge: Flugbahn, dann flach auf die Platten legen. */
export function stepProps(props: Prop[], dt: number, sound: (n: SoundName, p?: number) => void) {
  const q = new THREE.Quaternion(), up = V(0, 1, 0);
  for (const o of props) { if (o.rest) continue; o.v.y -= 9.8 * dt; o.p.addScaledVector(o.v, dt); const w = o.w.length(); if (w > 1e-3) o.o.quaternion.premultiply(q.setFromAxisAngle(o.w.clone().divideScalar(w), w * dt));
    const ax = (o.flat === 'rod' ? V(0, 1, 0) : V(0, 0, 1)).applyQuaternion(o.o.quaternion), lean = o.flat === 'rod' ? Math.abs(ax.y) : Math.sqrt(Math.max(0, 1 - ax.y * ax.y)), floor = lean * o.half + (o.flat === 'rod' ? 0.016 : 0.07);
    if (o.p.y < floor) { o.p.y = floor; if (!o.landed) { o.landed = true; sound('drop', o.flat === 'plate' ? 1 : 0.6); } if (o.v.y < 0) o.v.y *= -0.22; o.v.x *= 0.86; o.v.z *= 0.86; o.w.multiplyScalar(0.86);
      const goal = o.flat === 'rod' ? ax.clone().setY(0).normalize() : up.clone().multiplyScalar(ax.y >= -0.2 ? 1 : -1); q.setFromUnitVectors(ax, goal); const full = 2 * Math.acos(Math.min(1, Math.abs(q.w))); o.o.quaternion.premultiply(new THREE.Quaternion().slerp(q, Math.min(1, dt * (5 + 9 * (1 - full / 1.6))))); if (full < 0.01 && Math.abs(o.v.y) < 0.12) o.rest = true; } }
}
