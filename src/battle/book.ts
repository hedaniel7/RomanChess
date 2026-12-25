// Das Kampfbuch: Haltungen und Angriffe als reine Zahlen. Neue Ideen kommen hier als weiterer Eintrag dazu.
import type { Values } from './tracks.ts';

export type Pose = Partial<Values>;
/** Eigenheiten eines Mannes, damit nicht jeder gleich steht. */
export interface Style { roman: boolean; over: boolean; high: boolean; stride: number; shield: number; hand: number; deep: number }

const SPEAR_UNDER: Pose = { over: 0, twist: -0.30, hips: -0.28, stride: 0.48, hx: -0.34, hy: 1.04, hz: -0.02, dx: 0.12, dy: 0.05, dz: 1, ex: -0.5, ey: -0.5, ez: -1 };
const SPEAR_OVER: Pose = { over: 1, twist: -0.42, hips: -0.30, stride: 0.50, hx: -0.31, hy: 1.62, hz: -0.16, dx: 0.10, dy: -0.08, dz: 1, ex: -1, ey: -0.45, ez: -0.35 };
const BLADE_LOW: Pose = { over: 0, twist: -0.34, hips: -0.28, stride: 0.48, hx: -0.32, hy: 0.98, hz: 0.06, dx: 0.10, dy: 0.22, dz: 1, ex: -0.5, ey: -0.4, ez: -1 };
const BLADE_HIGH: Pose = { over: 0, twist: -0.44, hips: -0.30, stride: 0.50, hx: -0.34, hy: 1.40, hz: -0.02, dx: 0.18, dy: -0.05, dz: 1, ex: -1, ey: -0.4, ez: -0.5 };

export function guardOf(weapon: 'spear' | 'blade', shield: boolean, s: Style, weary: number): Pose {
  const base = weapon === 'spear' ? (s.over ? SPEAR_OVER : SPEAR_UNDER) : s.high ? BLADE_HIGH : BLADE_LOW, tired = Math.min(1, weary);
  const hold: Pose = shield ? (s.roman ? { sx: 0.10, sy: 1.02, sz: 0.43, spitch: -0.05, syaw: -0.05, sroll: 0 } : { sx: 0.14, sy: 1.08, sz: 0.43, spitch: -0.04, syaw: 0.05, sroll: 0.10 }) : { sx: 0.24, sy: 1.10, sz: 0.30, spitch: 0, syaw: 0.6, sroll: 0.5 };
  return { crouch: 0.10 + s.deep, lean: 0.12 + tired * 0.08, side: 0, width: 0.35, turn: 0, lx: 0.9, ly: -0.8, lz: -0.2, nod: 0.02 + tired * 0.05, tilt: 0, gripR: 1, gripL: 1, ...base, ...hold, stride: base.stride! + s.stride, hy: base.hy! + s.hand - tired * 0.05, sy: hold.sy! + (shield ? s.shield - tired * 0.07 : 0) };
}
/** Aufrecht wartend, Speer senkrecht. */
export const READY = (s: Style): Pose => ({ ...guardOf('spear', true, s, 0), over: 0, crouch: 0.015, lean: 0.01, twist: -0.10, hips: -0.06, stride: 0.13, width: 0.28, hx: -0.42, hy: 1.06, hz: 0.11, dx: -0.03, dy: 1, dz: s.roman ? 0.03 : 0.12, ex: -0.4, ey: -0.4, ez: -1, ...(s.roman ? { sx: 0.16, sy: 0.86, sz: 0.36, spitch: 0, syaw: 0 } : { sx: 0.27, sy: 0.92, sz: 0.24, spitch: 0.02, syaw: 0.45, sroll: 0.16 }) });
/** Laufen mit dem Speer voraus. */
export const RUN = (s: Style): Pose => ({ ...(s.over ? { hx: -0.32, hy: 1.62, hz: -0.05 } : { hx: -0.34, hy: 1.04, hz: 0.0 }), twist: -0.15, hips: 0, sx: 0.12, sz: 0.44 });

export interface Attack {
  aim: 'high' | 'mid' | 'low'; /** Trefferpunkt auf dem Schild */ u: number; v: number; wind: number; hit: number; power: number;
  /** Wie weit Arm und Körper über die Waffenlänge hinaus reichen */ arm: number; over?: boolean; /** Hieb: getroffen wird mit der Klingenmitte */ cut?: boolean; windup: Pose; strike: Pose;
}
export const ATTACKS = {
  // Speer von unten
  underMid: { aim: 'mid', u: 0, v: 0.22, wind: 0.32, hit: 0.20, power: 1, arm: 0.58, over: false, windup: { hx: -0.34, hz: -0.28, hy: 1.10, dx: 0.1, dy: 0.05, dz: 1, twist: -0.60, lean: 0.02, hips: -0.42 }, strike: { hx: -0.20, hy: 1.20, hz: 0.56, twist: 0.48, lean: 0.36, hips: 0.12, stride: 0.92, sx: 0.26, sz: 0.30, syaw: 0.34 } },
  underHigh: { aim: 'high', u: -0.2, v: 0.55, wind: 0.30, hit: 0.20, power: 0.9, arm: 0.60, over: false, windup: { hx: -0.34, hz: -0.26, hy: 1.12, dx: 0.1, dy: 0.2, dz: 1, twist: -0.58, lean: 0.0, hips: -0.4 }, strike: { hx: -0.16, hy: 1.42, hz: 0.52, dy: 0.12, twist: 0.50, lean: 0.28, hips: 0.12, stride: 0.88, sx: 0.28, sz: 0.28, syaw: 0.38 } },
  underLow: { aim: 'low', u: 0.3, v: -0.55, wind: 0.34, hit: 0.20, power: 0.85, arm: 0.60, over: false, windup: { hx: -0.36, hz: -0.26, hy: 1.02, dx: 0.1, dy: -0.15, dz: 1, twist: -0.6, crouch: 0.17, lean: 0.10, hips: -0.4 }, strike: { hx: -0.18, hy: 0.98, hz: 0.52, dy: -0.4, twist: 0.44, lean: 0.48, crouch: 0.25, stride: 0.96, sx: 0.28, sz: 0.28, syaw: 0.36 } },
  // Speer von oben
  overHigh: { aim: 'high', u: -0.2, v: 0.45, wind: 0.34, hit: 0.20, power: 1, arm: 0.62, over: true, windup: { hx: -0.34, hy: 1.74, hz: -0.36, dx: 0.1, dy: -0.04, dz: 1, ex: -1, ey: -0.4, ez: -0.3, twist: -0.66, lean: -0.02, hips: -0.42 }, strike: { hx: -0.14, hy: 1.58, hz: 0.44, twist: 0.44, lean: 0.36, hips: 0.12, stride: 0.90, sx: 0.32, sz: 0.24, syaw: 0.5 } },
  overMid: { aim: 'mid', u: -0.3, v: 0.05, wind: 0.32, hit: 0.20, power: 1.1, arm: 0.60, over: true, windup: { hx: -0.36, hy: 1.72, hz: -0.34, dx: 0.1, dy: -0.12, dz: 1, ex: -1, ey: -0.4, ez: -0.3, twist: -0.66, lean: -0.02, hips: -0.4 }, strike: { hx: -0.12, hy: 1.46, hz: 0.50, twist: 0.46, lean: 0.40, hips: 0.14, stride: 0.92, sx: 0.34, sz: 0.24, syaw: 0.55 } },
  overLow: { aim: 'low', u: 0.4, v: -0.6, wind: 0.36, hit: 0.22, power: 0.85, arm: 0.58, over: true, windup: { hx: -0.36, hy: 1.70, hz: -0.30, dx: 0.1, dy: -0.35, dz: 1, ex: -1, ey: -0.4, ez: -0.3, twist: -0.6, crouch: 0.16 }, strike: { hx: -0.18, hy: 1.30, hz: 0.46, dy: -0.5, twist: 0.42, lean: 0.50, crouch: 0.24, stride: 0.95, sx: 0.32, sz: 0.26, syaw: 0.4 } },
  // Klinge
  thrust: { aim: 'mid', u: 0.2, v: 0.15, wind: 0.24, hit: 0.17, power: 0.8, arm: 0.40, over: false, windup: { hx: -0.34, hz: -0.24, hy: 1.02, dx: 0.1, dy: 0.1, dz: 1, ex: -0.5, ey: -0.4, ez: -1, twist: -0.56, lean: 0.10, hips: -0.4 }, strike: { hx: -0.14, hy: 1.14, hz: 0.54, twist: 0.50, lean: 0.36, hips: 0.14, stride: 0.86, crouch: 0.17, sx: 0.30, sz: 0.36, syaw: 0.40 } },
  stabOver: { aim: 'high', u: -0.1, v: 0.75, wind: 0.28, hit: 0.18, power: 0.8, arm: 0.42, over: false, windup: { hx: -0.36, hy: 1.60, hz: -0.16, dx: 0.12, dy: -0.12, dz: 1, ex: -1, ey: -0.3, ez: -0.3, twist: -0.58, lean: 0.04, hips: -0.4 }, strike: { hx: -0.10, hy: 1.58, hz: 0.50, dy: -0.25, twist: 0.48, lean: 0.34, hips: 0.14, stride: 0.84, sx: 0.34, sz: 0.32, syaw: 0.5 } },
  slash: { aim: 'high', u: -0.3, v: 0.94, wind: 0.30, hit: 0.16, power: 1.1, arm: 0.44, over: false, cut: true, windup: { hx: -0.44, hy: 1.76, hz: -0.10, dx: -0.2, dy: 0.8, dz: -0.55, ex: -1, ey: 0, ez: 0, twist: -0.66, lean: 0.0, hips: -0.4 }, strike: { hx: -0.10, hy: 1.46, hz: 0.48, dx: 0.45, dy: 0.32, dz: 0.85, twist: 0.46, lean: 0.32, hips: 0.12, stride: 0.80, sx: 0.32, sz: 0.30, syaw: 0.45 } },
  backhand: { aim: 'mid', u: 0.75, v: 0.35, wind: 0.26, hit: 0.17, power: 0.9, arm: 0.42, over: false, cut: true, windup: { hx: 0.12, hy: 1.42, hz: 0.24, dx: 0.95, dy: 0.25, dz: -0.1, ex: -0.8, ey: -0.6, ez: 0.4, twist: 0.42, lean: 0.10, hips: 0.1, sx: 0.44, sz: 0.24, syaw: 0.8 }, strike: { hx: -0.16, hy: 1.36, hz: 0.52, dx: 0.35, dy: 0.05, dz: 0.95, ex: -0.9, ey: -0.5, ez: -0.2, twist: -0.05, lean: 0.28, hips: 0, stride: 0.80, sx: 0.44, sz: 0.24, syaw: 0.75 } },
  legCut: { aim: 'low', u: 0.4, v: -0.7, wind: 0.32, hit: 0.18, power: 0.9, arm: 0.44, over: false, cut: true, windup: { hx: -0.52, hy: 1.12, hz: -0.05, dx: -0.7, dy: 0.25, dz: 0.4, ex: -0.8, ey: 0, ez: -0.6, twist: -0.6, crouch: 0.2, lean: 0.2, hips: -0.4 }, strike: { hx: -0.12, hy: 0.80, hz: 0.50, dx: 0.40, dy: -0.35, dz: 0.85, twist: 0.42, lean: 0.52, crouch: 0.28, stride: 0.90, sx: 0.32, sz: 0.34, syaw: 0.4 } },
} satisfies Record<string, Attack>;

/** Ein Takt im Schwertkampf: Klinge trifft Klinge. x = seitlich links vom Angreifer, y = Höhe des Treffpunkts, reach = welcher Teil der Klinge trifft. */
export interface Beat { aim: Attack['aim']; x: number; y: number; reach: number; u: number; v: number; wind: Pose; hit: Pose; parry: Pose }
export const BEATS = {
  oben: { aim: 'high', x: -0.02, y: 1.72, reach: 0.68, u: 0, v: 0.95, wind: { hx: -0.24, hy: 1.96, hz: -0.06, dx: -0.10, dy: 0.45, dz: -0.9, ex: -1, ey: 0, ez: 0.2, twist: -0.5, lean: -0.06, hips: -0.35, crouch: 0.06 }, hit: { hx: -0.12, hy: 1.70, hz: 0.46, dx: 0.10, dy: 0.22, dz: 0.96, ex: -1, ey: -0.3, ez: -0.2, twist: 0.34, lean: 0.30, hips: 0.12, stride: 0.80 }, parry: { hx: -0.28, hy: 1.62, hz: 0.40, dx: 0.95, dy: 0.28, dz: 0.14, ex: -1, ey: -0.4, ez: 0, twist: -0.10, lean: -0.02, crouch: 0.17 } },
  rechts: { aim: 'high', x: -0.10, y: 1.42, reach: 0.68, u: -0.4, v: 0.5, wind: { hx: -0.52, hy: 1.62, hz: -0.08, dx: -0.55, dy: 0.62, dz: -0.55, ex: -1, ey: 0, ez: -0.3, twist: -0.66, lean: 0.02, hips: -0.42 }, hit: { hx: -0.20, hy: 1.36, hz: 0.48, dx: 0.28, dy: 0.24, dz: 0.92, ex: -0.8, ey: -0.6, ez: -0.4, twist: 0.42, lean: 0.28, hips: 0.12, stride: 0.80 }, parry: { hx: 0.12, hy: 1.12, hz: 0.42, dx: 0.04, dy: 0.96, dz: 0.28, ex: -0.6, ey: -0.8, ez: 0, twist: 0.28, lean: 0.06, crouch: 0.13 } },
  links: { aim: 'mid', x: 0.12, y: 1.34, reach: 0.68, u: 0.6, v: 0.3, wind: { hx: 0.14, hy: 1.50, hz: 0.20, dx: 0.92, dy: 0.35, dz: -0.25, ex: -0.8, ey: -0.6, ez: 0.4, twist: 0.46, lean: 0.06, hips: 0.12, sx: 0.44, sz: 0.24, syaw: 0.8 }, hit: { hx: -0.02, hy: 1.32, hz: 0.50, dx: 0.0, dy: 0.16, dz: 0.98, ex: -0.9, ey: -0.5, ez: -0.2, twist: -0.10, lean: 0.26, hips: 0, stride: 0.78, sx: 0.44, sz: 0.24, syaw: 0.75 }, parry: { hx: -0.30, hy: 1.08, hz: 0.42, dx: 0.08, dy: 0.97, dz: 0.24, ex: -0.8, ey: -0.6, ez: -0.4, twist: -0.24, lean: 0.06, crouch: 0.13 } },
  tief: { aim: 'low', x: -0.06, y: 0.74, reach: 0.70, u: 0.3, v: -0.6, wind: { hx: -0.54, hy: 1.22, hz: -0.06, dx: -0.75, dy: 0.25, dz: 0.05, ex: -0.8, ey: 0, ez: -0.6, twist: -0.62, crouch: 0.18, lean: 0.18, hips: -0.4 }, hit: { hx: -0.14, hy: 0.92, hz: 0.48, dx: 0.28, dy: -0.36, dz: 0.88, twist: 0.42, lean: 0.46, crouch: 0.26, hips: 0.12, stride: 0.90 }, parry: { hx: 0.08, hy: 1.08, hz: 0.42, dx: 0.02, dy: -0.88, dz: 0.46, ex: -1, ey: -0.1, ez: 0, twist: 0.20, lean: 0.20, crouch: 0.20 } },
  stich: { aim: 'mid', x: 0.02, y: 1.22, reach: 0.80, u: 0.2, v: 0.15, wind: { hx: -0.34, hz: -0.24, hy: 1.06, dx: 0.1, dy: 0.1, dz: 1, ex: -0.5, ey: -0.4, ez: -1, twist: -0.56, lean: 0.10, hips: -0.4 }, hit: { hx: -0.12, hy: 1.16, hz: 0.54, dx: 0.10, dy: 0.05, dz: 1, twist: 0.50, lean: 0.36, hips: 0.14, stride: 0.88, crouch: 0.17 }, parry: { hx: 0.04, hy: 1.02, hz: 0.42, dx: 0.50, dy: 0.80, dz: 0.34, ex: -0.8, ey: -0.7, ez: 0, twist: 0.26, lean: 0.04, crouch: 0.14 } },
} satisfies Record<string, Beat>;
export type BeatName = keyof typeof BEATS;
/** Was aus einem Hieb flüssig weitergeht: nach rechts kommt links, nach oben kommt tief. */
export const AFTER: Record<BeatName, Partial<Record<BeatName, number>>> = { oben: { tief: 2, links: 1.5, stich: 1 }, rechts: { links: 3, stich: 1, oben: 0.7 }, links: { rechts: 2.4, oben: 1.6, tief: 1 }, tief: { oben: 2.4, links: 1 }, stich: { rechts: 1.4, oben: 1.4, links: 1 } };

/** Dieselbe Bewegung mit der linken Hand. Die linke Klinge läuft über die Schildkanäle, ihre Richtung über q. */
export function left(p: Pose): Pose { const o: Pose = {}; if (p.hx !== undefined) o.sx = -p.hx; if (p.hy !== undefined) o.sy = p.hy; if (p.hz !== undefined) o.sz = p.hz; if (p.dx !== undefined) o.qx = -p.dx; if (p.dy !== undefined) o.qy = p.dy; if (p.dz !== undefined) o.qz = p.dz; if (p.ex !== undefined) o.lx = -p.ex; if (p.ey !== undefined) o.ly = p.ey; if (p.ez !== undefined) o.lz = p.ez; return o; }
/** Linke Klinge in Bereitschaft: vorn und etwas tiefer, sie fängt ab. */
export const OFF_GUARD: Pose = { sx: 0.30, sy: 1.14, sz: 0.38, qx: -0.28, qy: 0.42, qz: 0.86, lx: 0.8, ly: -0.6, lz: -0.5, lockL: 0 };
