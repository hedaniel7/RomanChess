// Die Enden: jedes ist eine kleine Szene mit eigener Bedingung und eigenem Gewicht. Eine neue Idee kommt hier als weiterer Eintrag dazu.
// play bekommt Sieger W, Verlierer L und den Zeitpunkt t; es gibt zurück, wann der Kampf vorbei ist.
import * as THREE from 'three';
import { ATTACKS, BEATS } from './book.ts';
import type { Fight, Side } from './fight.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
interface End { weight(f: Fight, W: Side, L: Side): number; play(f: Fight, W: Side, L: Side, t: number): number }
const blade = (w: number) => (_f: Fight, W: Side) => (W.weapon === 'blade' ? w : 0), spear = (w: number) => (_f: Fight, W: Side) => (W.weapon === 'spear' ? w : 0);
const recent: string[] = []; // damit sich dieselben Enden nicht häufen
export function chooseEnd(f: Fight, W: Side): string { const w: Record<string, number> = {}; for (const k in ENDS) { const at = recent.lastIndexOf(k); w[k] = ENDS[k].weight(f, W, W.foe) * (at < 0 ? 1 : 0.08 + 0.12 * (recent.length - 1 - at)); } const e = f.pick(w); recent.push(e); if (recent.length > 5) recent.shift(); return e; }

/** Die Klinge fährt heraus: Blut spritzt, der Getroffene sackt ein Stück. */
function pullOut(f: Fight, L: Side, k: number, bone: string, at: THREE.Vector3, dir: THREE.Vector3, amount: number) { f.on(k, () => { f.w.blood.spray(L.F.bodyPoint(bone, at), dir.clone().applyAxisAngle(UP, L.F.yaw), amount, 2.5, 0.6); f.w.sound('flesh', 0.8); L.F.jolt.chest.v -= 2.4; }); }
/** Klinge im Körper führen: `at(d)` = Punkt in der Tiefe d, Ruhelage. */
function aim(f: Fight, W: Side, L: Side, t: number, reach: number, bone: string, at: (d: number) => THREE.Vector3, loud = 1.1) { f.on(t, () => { W.F.reach = reach; W.F.target = (_u, _v, d) => L.F.bodyPoint(bone, at(d)); f.w.sound('swing', loud); }); }
/** Mit einem gebeugten Verwundeten: Waffe sinkt, Schild hängt. */
const weak = (L: Side) => ({ hx: -0.44, hy: 0.86, hz: 0.18, dx: 0, dy: -0.4, dz: 0.8, lock: 0, cut: 0, ...(L.shield ? { sx: 0.40, sy: 0.78, sz: 0.26, syaw: 0.9, spitch: 0.15 } : { sx: 0.30, sy: 0.85, sz: 0.22 }) });
const KNEE = { crouch: 0.43, stride: 0.66, width: 0.42 };

/** Ins Bein, der andere geht in die Knie. Gibt den Zeitpunkt des Schnitts zurück. */
function hamstring(f: Fight, W: Side, L: Side, t: number) {
  const m = ATTACKS.legCut, len = W.F.length.blade, tw = t + 0.20, k = tw + 0.15, foe = L.T.get('adv', t); W.T.cut(t); W.T.key(tw, { ...m.windup, cut: 1, lock: 0, kick: 0, adv: -foe - 0.95 - len * 0.7 }); aim(f, W, L, tw - 0.02, len * 0.68, 'caL', () => V(0.15, 0.50, 0.06), 1);
  if (L.shield) { L.T.cut(k - 0.2); L.T.key(k - 0.02, { sy: f.guard(L).sy! + 0.16, spitch: -0.1 }); } W.T.key(k, { ...m.strike, cut: 1, lock: 1, adv: -foe - 0.56 - len * 0.68 }, true).key(k + 0.12, { lock: 0, hx: 0.12, hz: 0.3 }); f.marks.push([k, 'hamstring']);
  f.on(k, () => { f.w.sound('flesh', 0.9); L.F.blood.add(V(0.15, 0.50, 0.07), 0.10, 0.12); f.w.blood.spray(L.F.bodyPoint('caL', V(0.15, 0.5, 0.07)), V(0.6, 0.4, 0.4).applyAxisAngle(UP, L.F.yaw), 50, 1.9, 0.5); L.F.jolt.hip.v -= 1.2; W.F.bladeBlood.value = Math.max(0.6, W.F.bladeBlood.value); });
  L.T.hold(k, 'crouch', 'lean', 'stride', 'nod', 'adv'); L.T.key(k + 0.30, { ...KNEE, ...weak(L), lean: 0.30, nod: 0.25, adv: foe - 0.10 }); return k;
}
/** Ein tödlicher Stoß in die Mitte: Deckung aufreißen, dann hinein. */
function gut(f: Fight, W: Side, L: Side, r: number) {
  const sp = W.weapon === 'spear', m = sp ? (W.style.over ? ATTACKS.overMid : ATTACKS.underMid) : ATTACKS.thrust, len = W.F.length[W.weapon], tw = r + (sp ? 0.24 : 0.12), k = tw + m.hit - 0.02, wound = V(-0.02, 1.15, 0.13), foe = L.T.get('adv', k), deep = sp ? 0.30 : 0.34; W.T.cut(r - 0.04); f.style(W, m, r - 0.04, tw);
  W.T.key(tw, { ...m.windup, lock: 0, cut: 0, kick: 0, depth: -0.02, adv: -foe - len - 0.70 }); aim(f, W, L, tw - 0.03, len, 'spine1', (d) => V(wound.x, wound.y + d * 0.2, wound.z - d));
  W.T.key(k, { ...m.strike, lock: 1, depth: deep - 0.05, adv: -foe - len - 0.40 + deep, sx: 0.36, sz: 0.28, syaw: 0.62 }, true).key(k + 0.24, { lock: 1, depth: deep }).key(k + 0.40, { lock: 1, depth: 0.10, adv: -foe - len - 0.35 }).key(k + 0.52, { lock: 0, hz: -0.10, twist: -0.42, lean: 0.10, adv: -foe - len - 0.6, depth: -0.05 }); f.stick(W, L, k, 'spine1', wound); f.fatal(L, k, 'spine1', wound, 0.13, V(0.12, 0.3, 0.9), 120, ['deathA', 'deathD'], 0.42); return f.after(W, k);
}

export const ENDS: Record<string, End> = {
  // ---------- Speer ----------
  throwKill: { weight: (f, W) => (W.weapon === 'spear' && f.gap(1e9) > 2 ? 0.9 : 0), play(f, W, L, t) { W.weapon = 'spear'; f.throwSpear(W, t, 'kill'); const k = f.kills; f.fatal(L, k, 'spine3', V(-0.045, 1.30, 0.13), 0.12, V(0.1, 0.3, 1), 100, ['deathD', 'deathD', 'deathC'], 0); f.draw(W, k + 0.3, V()); return f.after(W, k, k + 1.2); } },
  spearBelly: { weight: spear(1), play(f, W, L, t) { const r = L.shield && W.shield && f.rnd() < 0.55 ? f.bash(W, t, true) : f.kick(W, t, true); return gut(f, W, L, r.t); } },
  /** Im Lauf durchbohrt und noch zwei Meter mitgeschoben. */
  skewer: { weight: spear(1.5), play(f, W, L, t) {
    const len = W.F.length.spear, m = W.style.over ? ATTACKS.overMid : ATTACKS.underMid, foe = L.T.get('adv', t), tw = t + 0.24, k = tw + 0.18, wound = V(-0.02, 1.18, 0.13), push = 1.5, end = k + 0.55; W.T.cut(t); f.style(W, m, t, tw); W.T.key(tw, { ...m.windup, lock: 0, cut: 0, kick: 0, adv: -foe - len - 0.80, lean: 0.24 }); L.T.cut(k - 0.18); L.T.key(k - 0.02, L.shield ? { syaw: 0.95, sx: 0.44, sy: f.guard(L).sy! - 0.06, lean: 0 } : { lean: 0 }); aim(f, W, L, tw - 0.03, len, 'spine1', (d) => V(wound.x, wound.y, wound.z - d), 1.3);
    const a = -foe - len - 0.40 + 0.38; W.T.key(k, { ...m.strike, lock: 1, depth: 0.34, adv: a }, true).key(k + 0.10, { stride: 0.6 }).key(end, { lock: 1, depth: 0.40, adv: a + push, lean: 0.34 }).key(end + 0.26, { lock: 1, depth: 0.36 }).key(end + 0.44, { lock: 0, depth: 0, hz: -0.05, twist: -0.4, lean: 0.05, adv: a + push - 0.35 });
    L.T.cut(k); L.T.key(k + 0.08, { lean: 0.42, nod: 0.5, crouch: 0.10, side: 0.05 }).key(k + 0.20, { hx: -0.02, hy: 1.12, hz: 0.42, dx: 1, dy: 0, dz: 0.1, ex: -1, ey: -0.5, ez: 0.1, gripR: 0.9, sx: 0.12, sy: 1.10, sz: 0.36 }).key(end, { adv: foe - push, lean: 0.24, crouch: 0.16, nod: 0.2 }); f.on(k + 0.12, () => { f.letGo(L.F); f.dropShield(L.F); }); L.shield = false;
    f.stick(W, L, k, 'spine1', wound); f.hit = k; f.marks.push([k, 'end']); f.on(k, () => { L.F.blood.add(wound, 0.15, 0.16); f.w.shake(1); }); pullOut(f, L, end + 0.30, 'spine1', wound, V(0.1, 0.35, 1), 120); f.topple(L, end + 0.36, 'deathD', 'spine1', wound); return f.after(W, end, end + 1.0);
  } },
  // ---------- Klinge: nah dran ----------
  /** Daniels Ende: ganz heran, die Linke an seine Schulter, durch den Bauch, Kopf an Kopf, und mit ihm zu Boden. */
  embrace: { weight: (f, W) => (W.weapon === 'blade' && W.F.length.blade > 0.4 ? (W.shield ? 0.9 : 1.8) : 0), play(f, W, L, t) {
    const len = W.F.length.blade, r = f.beat(W, t + 0.26, 'rechts', 0.05, false, 1.3), wound = V(-0.01, 1.12, 0.12), k = r + 0.36, foe = L.T.last('adv'), near = 0.56; if (W.shield) { f.on(r + 0.10, () => f.dropShield(W.F, V(0.9, 0.6, 0.1))); W.shield = false; f.note(W, 'wirft den Schild weg'); }
    W.T.cut(r + 0.06); W.T.key(r + 0.20, { hx: -0.34, hy: 0.98, hz: -0.20, dx: 0.12, dy: 0.12, dz: 1, ex: -0.6, ey: -0.3, ez: -1, twist: -0.45, hips: -0.3, lean: 0.16, crouch: 0.16, cut: 0, lock: 0, kick: 0, adv: -foe - 0.95, sx: 0.18, sy: 1.36, sz: 0.46, syaw: 0, spitch: 0, sroll: 0, lx: 0.9, ly: -0.5, lz: 0, gripL: 0.2 });
    aim(f, W, L, r + 0.20, len, 'spine1', (d) => V(wound.x, wound.y + d * 0.25, wound.z - d)); const a = -foe - near;
    W.T.key(k, { hx: -0.16, hy: 1.04, hz: 0.34, twist: 0.30, hips: 0.1, lean: 0.30, crouch: 0.15, stride: 0.72, lock: 1, depth: len * 0.62, adv: a, sx: 0.17, sy: 1.44, sz: near - 0.05, gripL: 0.75, nod: 0.12, tilt: 0.30 }, true).key(k + 0.42, { depth: len * 0.66, lean: 0.34 });
    L.T.cut(r + 0.10); L.T.key(k - 0.02, { ...weak(L), hx: -0.60, hy: 1.10, hz: 0.10, dx: -0.6, dy: 0.5, dz: 0.4, syaw: 1.1, sx: 0.50, crouch: 0.10, lean: 0.02 }).key(k + 0.10, { lean: 0.30, nod: 0.45, tilt: 0.25, crouch: 0.16 }).key(k + 0.34, { hx: -0.17, hy: 1.42, hz: near - 0.10, dx: 1, dy: 0.1, dz: 0, ex: -0.9, ey: -0.7, ez: 0, gripR: 0.7, nod: 0.1 });
    f.stick(W, L, k, 'spine1', wound); f.hit = k; f.marks.push([k, 'end']); f.on(k, () => { L.F.blood.add(wound, 0.15, 0.16); L.F.jolt.hip.v += 1.4; f.w.shake(1); f.w.blood.spray(L.F.bodyPoint('spine1', V(0, 1.15, -0.16)), V(0, 0.3, -1).applyAxisAngle(UP, L.F.yaw), 60, 2.2, 0.5); W.F.blood.add(V(-0.05, 1.18, 0.14), 0.10, 0.1); }); f.on(k + 0.14, () => { f.letGo(L.F); f.dropShield(L.F); }); L.shield = false;
    // noch ein paar Schritte weiter hineingerammt, dann zusammen zu Boden
    const p0 = k + 0.42, p1 = p0 + 0.55, push = 0.95; W.T.key(p0, { adv: a }).key(p1, { adv: a + push, lean: 0.40 }); L.T.key(p0, { adv: foe }).key(p1, { adv: foe - push, crouch: 0.22, lean: 0.12 }); f.on(p0 + 0.05, () => { L.F.jolt.chest.v -= 2; f.w.sound('flesh', 0.6); });
    f.topple(L, p1, 'deathD', 'spine1', wound); W.T.key(p1 + 0.45, { crouch: 0.42, lean: 0.86, nod: -0.10, stride: 0.80, width: 0.46, adv: a + push + 0.20, twist: 0.15, sx: 0.20, sy: 0.72, sz: 0.52, gripL: 0.3 }).key(p1 + 0.95, { lock: 1, crouch: 0.46, lean: 0.95, sy: 0.50, depth: len * 0.62 }); f.on(p1 + 0.62, () => { f.w.shake(0.8); L.F.jolt.chest.v += 2; f.w.blood.spray(L.F.bodyPoint('spine1', wound), V(0, 1, 0.2), 30, 1.3, 0.5); });
    const e = p1 + 1.25; W.T.key(e, { lock: 1, depth: len * 0.5 }).key(e + 0.22, { lock: 0, hx: -0.36, hy: 0.90, hz: 0.12, dy: -0.1, lean: 0.40, crouch: 0.30 }); pullOut(f, L, e + 0.06, 'spine1', wound, V(0, 1, 0), 50); return f.victor(W, e + 0.75, a + push - 0.05);
  } },
  /** Den Schild wegtreten, dann glatt hindurch. */
  belly: { weight: blade(0.9), play(f, W, L, t) { const r = L.shield && W.shield && f.rnd() < 0.55 ? f.bash(W, t, true) : f.kick(W, t, true); return gut(f, W, L, r.t); } },
  /** Sein letzter Stoß geht daneben, der Gegenstoß nicht: in einer halben Sekunde vorbei. */
  counter: { weight: (_f, W, L) => (W.weapon === 'blade' && L.weapon === 'blade' ? 1 : 0), play(f, W, L, t) { const k = f.beat(L, t + 0.26, f.rnd() < 0.5 ? 'stich' : 'oben', 0, false, 1.1); f.note(W, 'konter'); return gut(f, W, L, k + 0.06); } },
  // ---------- Klinge: Hiebe ----------
  /** Einmal um die eigene Achse, und die Klinge sitzt tief in der Seite. */
  whirl: { weight: blade(1.6), play(f, W, L, t) {
    const len = W.F.length.blade, r = f.beat(W, t + 0.26, 'tief', 0.08, L.shield, 1.2), foe = L.T.last('adv'), side = V(-0.17, 1.20, 0.03), k = f.whirl(W, r + 0.05, 0.60, 0.46); L.T.cut(r + 0.10); L.T.key(k - 0.06, { ...weak(L), hy: 1.0, lean: 0.06, nod: 0.05, twist: 0.35, ...(L.shield ? { syaw: 0.8, sx: 0.44, sy: 0.92 } : {}) });
    aim(f, W, L, k - 0.10, len * 0.62, 'spine2', (d) => V(side.x + d, side.y - d * 0.15, side.z)); W.T.key(k - 0.10, { lock: 0, depth: -0.08 }).key(k, { lock: 1, depth: 0.15 }, true).key(k + 0.30, { lock: 1, depth: 0.20 }).key(k + 0.40, { lock: 0.2, depth: 0.0 }).key(k + 0.50, { lock: 0, hx: -0.66, hy: 1.30, hz: 0.30, dx: -0.8, dy: 0.1, dz: 0.5, twist: -0.55, lean: 0.12, adv: -foe - 1.35 });
    f.stick(W, L, k, 'spine2', side, true); f.hit = k; f.marks.push([k, 'end']); f.on(k, () => { L.F.blood.add(V(-0.16, 1.2, 0.05), 0.17, 0.2); L.F.jolt.twist.v += 4; f.w.shake(1.1); f.w.blood.spray(L.F.bodyPoint('spine2', side), V(0.8, 0.4, 0.2).applyAxisAngle(UP, L.F.yaw), 60, 2.2, 0.6); });
    L.T.cut(k); L.T.key(k + 0.10, { side: 0.85, lean: 0.20, tilt: 0.55, crouch: 0.20, nod: -0.1 }).key(k + 0.34, { side: 0.95, crouch: 0.27 }); pullOut(f, L, k + 0.38, 'spine2', side, V(-0.9, 0.45, 0.4), 130); f.topple(L, k + 0.46, f.rnd() < 0.6 ? 'deathSpin' : 'deathA', 'spine2', side); return f.after(W, k + 0.2, k + 1.25);
  } },
  /** Daniels Ende: er liegt auf den Knien, der Hieb von oben geht durchs Schlüsselbein tief hinein. Klinge mühsam heraus, dann der letzte Schlag. */
  collarbone: { weight: blade(1.7), play(f, W, L, t) {
    const len = W.F.length.blade, h = hamstring(f, W, L, t), foe = L.T.last('adv'), up = { ...BEATS.oben.wind, hy: 2.0, cut: 1, lock: 0, kick: 0 }; if (L.shield && f.rnd() < 0.6) { f.on(h + 0.34, () => f.dropShield(L.F)); L.shield = false; }
    // der erste Schlag von oben wird noch gehalten
    let k = h + 0.72; if (L.weapon === 'blade' && f.rnd() < 0.65) { f.note(L, 'hält noch einmal'); L.T.key(k - 0.12, { hx: -0.26, hy: 1.34, hz: 0.36, dx: 0.95, dy: 0.25, dz: 0.15, ex: -1, ey: -0.4, ez: 0, nod: -0.25, lean: 0.10 }); W.T.key(k - 0.16, { ...up, adv: -foe - 1.15 }).key(k, { hx: -0.10, hy: 1.52, hz: 0.50, dx: 0.10, dy: 0.02, dz: 1, twist: 0.34, lean: 0.30, stride: 0.7, crouch: 0.10, adv: -foe - 1.05 }, true); f.on(k, () => { f.w.sound('metal', 1.2); f.w.chips(W.F.contact(), V(0, 0.8, 0), 16, 'spark'); L.F.jolt.hand.v += 3; L.F.jolt.chest.v += 2.4; f.w.shake(0.7); }); L.T.key(k + 0.02, { hy: 1.30 }).key(k + 0.22, { ...weak(L), hx: -0.60, crouch: 0.46 }); k += 0.50; }
    const at = (d: number) => V(-0.105, 1.485 - d, 0.015 - d * 0.1); aim(f, W, L, k - 0.12, len * 0.62, 'spine3', at, 1.5); f.note(W, 'schlüsselbein');
    W.T.key(k - 0.17, { ...up, lean: -0.14, adv: -foe - 1.02 }).key(k - 0.05, { depth: -0.12 }).key(k, { hx: -0.12, hy: 1.30, hz: 0.46, dx: 0.06, dy: -0.26, dz: 0.96, ex: -1, ey: -0.2, ez: -0.2, twist: 0.30, hips: 0.1, lean: 0.46, crouch: 0.20, stride: 0.74, lock: 1, depth: 0.25, adv: -foe - 0.80 }, true);
    f.stick(W, L, k, 'spine3', at(0), true); f.hit = k; f.marks.push([k, 'end']); f.on(k, () => { L.F.blood.add(V(-0.11, 1.43, 0.06), 0.19, 0.25); L.F.jolt.hip.v -= 2; L.F.jolt.chest.v -= 3; f.w.shake(1.4); f.w.blood.spray(L.F.bodyPoint('spine3', at(0)), V(-0.4, 1, 0.5).applyAxisAngle(UP, L.F.yaw), 70, 2.4, 0.6); W.F.blood.add(V(0.02, 1.35, 0.15), 0.08, 0.1); });
    L.T.cut(k); L.T.key(k + 0.08, { side: -0.42, tilt: -0.40, nod: -0.30, crouch: 0.49, lean: 0.20 }).key(k + 0.5, { nod: -0.10, lean: 0.26 }); f.on(k + 0.10, () => f.letGo(L.F));
    // zweimal ziehen, beim zweiten Mal mit dem Fuß gegen die Brust
    const p = k + 0.38, q = p + 0.52; W.T.key(p, { depth: 0.25 }).key(p + 0.10, { depth: 0.19, lean: 0.24, adv: -foe - 0.88 }).key(p + 0.20, { depth: 0.24, lean: 0.36 }).key(p + 0.22, { kick: 0 }).key(p + 0.40, { kick: 1, ky: 0, kz: 0 }).key(q - 0.05, { depth: 0.22, lean: 0.20 }).key(q + 0.08, { lock: 1, depth: -0.05, lean: -0.10 }).key(q + 0.14, { lock: 0, kick: 1 }).key(q + 0.26, { kick: 0, hx: -0.46, hy: 1.70, hz: -0.12, dx: -0.3, dy: 0.7, dz: -0.5, twist: -0.6, lean: -0.05, adv: -foe - 1.05 });
    f.on(p + 0.06, () => { L.F.jolt.chest.v += 1.6; }); f.on(p + 0.22, () => { W.F.kickAt = (u, z) => L.F.bodyPoint('spine2', V(0.04, 1.24, 0.12)).add(V(0, u, z).applyAxisAngle(UP, W.F.yaw)); }); pullOut(f, L, q + 0.06, 'spine3', at(0), V(-0.3, 1, 0.8), 150); L.T.key(q + 0.05, { lean: 0.22 }).key(q + 0.22, { lean: 0.02, nod: -0.25 });
    // Und dann der letzte
    const e = q + 0.50, n = V(0.05, 1.50, 0.05); aim(f, W, L, e - 0.12, len * 0.66, 'neck', (d) => V(n.x - d, n.y, n.z), 1.5); W.T.key(e, { ...ATTACKS.slash.strike, hy: 1.20, dy: 0.0, dx: 0.30, dz: 0.95, cut: 1, lock: 1, depth: 0.03, adv: -foe - 0.92, lean: 0.40 }, true).key(e + 0.12, { lock: 0, hx: 0.16, hy: 1.02, hz: 0.36, dx: 0.9, dy: -0.2, twist: 0.7 });
    f.on(e, () => { f.w.sound('flesh', 1.2); f.w.shake(1); L.F.blood.add(n, 0.12, 0.2); f.w.blood.spray(L.F.bodyPoint('neck', n), V(-0.9, 0.5, 0.3).applyAxisAngle(UP, L.F.yaw), 110, 2.6, 0.6); }); f.topple(L, e + 0.03, 'deathA', 'neck', n, 2.35, 1.15); return f.after(W, e);
  } },
  /** Die Waffe fliegt davon, dann zwei Hiebe über Kreuz. */
  cross: { weight: (_f, W, L) => (W.weapon === 'blade' && L.weapon === 'blade' ? 1.3 : 0), play(f, W, L, t) {
    const len = W.F.length.blade, r = f.beat(W, t + 0.26, 'links', 0.08, false, 1.5); f.note(L, 'entwaffnet'); f.on(r + 0.01, () => { if (L.F.weapon === 'blade') f.fling(L.F, V(1.4, 4.2, 1.0), V(9, 2, 6)); }); L.T.cut(r + 0.05); L.T.key(r + 0.18, { hx: -0.62, hy: 1.35, hz: 0.10, gripR: 0.2, lean: -0.14, crouch: 0.10, nod: -0.05, ...(L.shield ? { syaw: 0.9, sx: 0.46, sy: 0.95 } : { sx: 0.52, sy: 1.25, sz: 0.15 }) });
    const foe = L.T.last('adv'), k1 = r + 0.36, k2 = k1 + 0.32, c1 = V(0.10, 1.36, 0.13), c2 = V(-0.08, 1.30, 0.13);
    aim(f, W, L, k1 - 0.10, len * 0.72, 'spine3', (d) => V(c1.x - d, c1.y, c1.z - 0.04), 1.3); W.T.cut(r + 0.05); W.T.key(k1 - 0.12, { ...BEATS.rechts.wind, cut: 1, lock: 0, adv: -foe - 1.05 - len * 0.6 }).key(k1, { ...BEATS.rechts.hit, lock: 1, depth: 0, adv: -foe - 0.50 - len * 0.64 }, true).key(k1 + 0.07, { lock: 0, hx: 0.10, hy: 1.10, hz: 0.42, dx: 0.8, twist: 0.7 });
    aim(f, W, L, k2 - 0.10, len * 0.72, 'spine3', (d) => V(c2.x + d, c2.y, c2.z - 0.04), 1.3); W.T.key(k2 - 0.12, { ...BEATS.links.wind, cut: 1, lock: 0, sx: 0.4 }).key(k2, { ...BEATS.links.hit, lock: 1, adv: -foe - 0.50 - len * 0.64 }, true).key(k2 + 0.10, { lock: 0, hx: -0.60, hy: 1.20, hz: 0.30, dx: -0.8, dz: 0.5, twist: -0.6 });
    f.on(k1, () => { f.w.sound('flesh', 0.9); f.w.shake(0.7); L.F.blood.add(c1, 0.13, 0.25); L.F.jolt.twist.v += 5; L.F.jolt.chest.v += 2; f.w.blood.spray(L.F.bodyPoint('spine3', c1), V(-0.7, 0.4, 0.7).applyAxisAngle(UP, L.F.yaw), 70, 2.2, 0.6); }); f.marks.push([k1, 'cross']);
    f.stick(W, L, k2, 'spine3', c2, true); f.fatal(L, k2, 'spine3', c2, 0.15, V(0.8, 0.45, 0.6), 120, ['deathD', 'deathSpin', 'deathC'], 0.04); return f.after(W, k2);
  } },
  /** Schild eingehakt oder vorbeigestochen: in den Hals. */
  neck: { weight: (f, W) => (W.weapon === 'spear' ? (W.style.over ? 1 : 0.4) : 0.8) + 0 * f.a.s, play: neck },
  // ---------- Mit dem Schild ----------
  /** Nur mit der Kante des Schildes, bis er liegen bleibt. */
  rim: { weight: (_f, W) => (W.shield && !W.F.poled ? 1.3 : 0), play(f, W, L, t) {
    const b = f.bash(W, t, true), G = f.guard(W), foe = L.T.last('adv') - 0.02, r = b.t + 0.02, high = W.F.half; f.note(W, 'schildkante'); W.T.cut(r); if (L.shield) { f.on(r + 0.12, () => f.dropShield(L.F)); L.shield = false; } L.T.cut(r + 0.02); L.T.key(r + 0.26, { ...KNEE, ...weak(L), lean: 0.22, nod: 0.12, adv: foe }); f.on(r + 0.1, () => f.letGo(L.F));
    const blow = (k: number, n: number) => { W.T.key(k - 0.13, { sx: 0.06, sy: 1.62, sz: 0.30, spitch: -0.45, syaw: 0, sroll: 0, lean: -0.12, twist: 0.25, crouch: 0.06, kick: 0, lock: 0, adv: -foe - 1.12, hx: -0.44, hy: 1.10, hz: -0.05, dy: 0.5 }).key(k, { sy: 1.30 + high * 0.1, sz: 0.56, spitch: -0.95, lean: 0.34, twist: -0.15, crouch: 0.18, stride: 0.7, adv: -foe - 1.02 + n * 0.04 }, true);
      f.on(k, () => { f.w.sound('wood', 1); f.w.sound('flesh', 0.8); f.w.shake(1); const h = V(0.02, 1.62, 0.10); L.F.blood.add(h, 0.07 + n * 0.03, 0.2); L.F.jolt.head.v += 8; L.F.jolt.chest.v += 2.6; L.F.jolt.hip.v -= 0.8; W.F.shieldBlood.value = Math.min(0.9, W.F.shieldBlood.value + 0.4); f.w.blood.spray(L.F.bodyPoint('head', h), V(n ? -0.7 : 0.7, 0.8, 0.5).applyAxisAngle(UP, L.F.yaw), 45, 2, 0.6); }); f.marks.push([k, 'rim']); };
    const k1 = r + 0.44, k2 = k1 + 0.36, k3 = k2 + 0.78; blow(k1, 0); L.T.key(k1 + 0.08, { tilt: 0.5, nod: -0.2, side: 0.3, crouch: 0.46 }); blow(k2, 1); f.hit = k2; f.topple(L, k2 + 0.05, 'deathA', 'head', V(0.02, 1.6, 0.05), 2.35, 1.35); L.F.deathClip = null;
    // der letzte auf den Liegenden
    W.T.key(k3 - 0.22, { sx: 0.02, sy: 1.55, sz: 0.34, spitch: -0.10, syaw: 0, lean: -0.05, crouch: 0.05, twist: 0.1, adv: -foe - 1.05 }).key(k3, { sy: high + 0.12, sz: 0.52, spitch: -0.10, lean: 0.62, crouch: 0.34, stride: 0.78, twist: -0.1 }, true).key(k3 + 0.30, { sy: high + 0.13 }); f.marks.push([k3, 'end']); f.on(k3, () => { f.w.sound('flesh', 1.1); f.w.sound('wood', 1.1); f.w.shake(1.3); const p = W.F.shieldPoint(0, -1, 0.05); p.y = 0.12; f.w.blood.spray(p, V(0, 1, 0), 80, 1.8, 0.9); f.w.blood.pool(p.x, p.z, 0.4); W.F.shieldBlood.value = 0.95; });
    return f.victor(W, k3 + 0.85, -foe - 1.15) + 0 * G.sy!;
  } },
  // ---------- Im Sprung ----------
  /** Hoch über den Schild, die Waffe von oben hinein. */
  leap: { weight: (_f, W) => (W.weapon === 'spear' ? 1 : 1.3), play(f, W, L, t) {
    const sp = W.weapon === 'spear', len = W.F.length[W.weapon], r = f.kick(W, t, true), foe = L.T.last('adv'), go = r.t + 0.02, gap = sp ? 1.05 : 0.86, k = f.leap(W, go, gap, 0.72), at = (d: number) => V(0.03 - d * 0.15, 1.52 - d, 0.05 - d * 0.35); f.note(W, 'sprungstoß');
    const o = W.T.get('over', go) > 0.5; if (!o) W.T.key(go + 0.16, { over: 0 }).key(go + 0.161, { over: 1 }); W.T.key(go + 0.36, { hx: -0.24, hy: 2.02, hz: 0.02, dx: 0.02, dy: -0.35, dz: 0.92, ex: -1, ey: -0.1, ez: -0.1, cut: 0, lock: 0, over: 1 }); aim(f, W, L, k - 0.12, len, 'neck', at, 1.4); W.T.key(k - 0.08, { depth: -0.15, lock: 0 }).key(k, { lock: 1, depth: sp ? 0.30 : 0.24, hx: -0.08, hy: 1.62, hz: 0.40, dx: 0, dy: -0.75, dz: 0.65, twist: 0.3, lean: 0.42 }, true);
    L.T.cut(k - 0.30); L.T.key(k - 0.06, { nod: -0.35, lean: -0.12, crouch: 0.16, ...(L.shield ? { sy: 1.20, sx: 0.36, syaw: 0.6, spitch: -0.3 } : {}) }); f.stick(W, L, k, 'neck', at(0)); f.hit = k; f.marks.push([k, 'end']); f.on(k, () => { L.F.blood.add(V(0.03, 1.48, 0.07), 0.15, 0.2); f.w.shake(1.3); L.F.jolt.hip.v -= 2; });
    L.T.key(k + 0.12, { crouch: 0.34, lean: -0.05, nod: -0.3 }); f.topple(L, k + 0.10, 'deathD', 'neck', at(0), undefined, 1.15); const e = k + 0.62; W.T.key(k + 0.24, { crouch: 0.34, lean: 0.60, stride: 0.74, lock: 1 }).key(k + 0.44, { crouch: 0.42, lean: 0.80, lock: 1, adv: -foe - gap + 0.28 }).key(e, { lock: 1 }).key(e + 0.18, { lock: 0, hx: -0.34, hy: 1.35, hz: 0.10, dy: -0.2, lean: 0.26, crouch: 0.22, over: 1 }); pullOut(f, L, e + 0.05, 'neck', at(0), V(0.1, 1, 0.2), 90); return f.victor(W, e + 0.70, -foe - gap - 0.10);
  } },
  /** Er setzt alles auf einen Sprung und springt ins Leere. */
  missedLeap: { weight: (_f, W, L) => (W.weapon === 'blade' && L.weapon === 'blade' ? 0.9 : 0), play(f, W, L, t) {
    const len = W.F.length.blade, k0 = f.leap(L, t, 0.95, 0.66), way = f.rnd() < 0.5 ? 0.62 : -0.62, lat = W.T.get('lat', t), G = f.guard(W), foe = L.T.last('adv'); f.note(L, 'springt ins Leere'); f.marks.push([k0, 'leap']); L.T.key(k0, { ...BEATS.oben.hit, hy: 1.0, dy: -0.5, lean: 0.55, cut: 1 }, true).key(k0 + 0.14, { crouch: 0.40, lean: 0.66, nod: 0.3, stride: 0.86, hy: 0.62, hz: 0.45 });
    W.T.cut(k0 - 0.30); W.T.key(k0 - 0.02, { lat: lat + way, side: way * 0.5, crouch: 0.16, lean: 0.02, twist: -0.5, hx: -0.50, hy: 1.72, hz: -0.06, dx: -0.3, dy: 0.75, dz: -0.5, ex: -1, ey: 0, ez: 0, cut: 1, lock: 0, ...(W.shield ? { sx: G.sx! + 0.1, sy: G.sy!, syaw: 0.4 } : {}) });
    const k = k0 + 0.26, n = V(way > 0 ? -0.05 : 0.05, 1.52, -0.04); aim(f, W, L, k - 0.10, len * 0.66, 'neck', (d) => V(n.x, n.y - d, n.z), 1.4); W.T.key(k, { hx: -0.10, hy: 1.10, hz: 0.42, dx: 0.1, dy: -0.35, dz: 0.92, twist: 0.4, lean: 0.44, crouch: 0.2, side: 0, lock: 1, depth: 0.10, adv: -foe - 0.62 }, true).key(k + 0.20, { lock: 1, depth: 0.12 }).key(k + 0.32, { lock: 0, hy: 1.3, hz: 0.2, lean: 0.12 });
    f.stick(W, L, k, 'neck', n, true); f.hit = k; f.marks.push([k, 'end']); f.on(k, () => { L.F.blood.add(n, 0.14, 0.2); L.F.jolt.hip.v -= 2; f.w.shake(1); }); pullOut(f, L, k + 0.24, 'neck', n, V(0.3, 1, 0.3), 110); f.topple(L, k + 0.12, 'deathA', 'neck', n, 2.35, 1.3); return f.after(W, k);
  } },
};

function neck(f: Fight, W: Side, L: Side, t: number): number {
  const sp = W.weapon === 'spear', len = W.F.length[W.weapon], pull = !sp && L.shield && W.shield && f.rnd() < 0.8; let s = t; const wound = V(0.044, 1.545, 0.002), g = f.guard(L), foe0 = L.T.get('adv', t);
  if (pull) { // Schildkante einhaken und herunterreißen
    f.note(W, 'hakt ein'); W.T.cut(t); W.T.key(t + 0.20, { sx: 0.05, sy: 1.24, sz: 0.62, syaw: -0.15, spitch: 0.35, side: 0, adv: -foe0 - 1.30, lean: 0.12, twist: -0.4, lock: 0, cut: 0, kick: 0 }).key(t + 0.34, { sy: 0.98, sz: 0.50, spitch: 0.60, sx: 0.18 }); L.T.cut(t + 0.2); L.T.key(t + 0.36, { sy: 0.74, spitch: 0.42, sx: 0.26, syaw: 0.45, lean: 0.34, crouch: 0.2 }, true); f.on(t + 0.21, () => f.w.sound('wood', 0.8)); f.on(t + 0.32, () => { f.w.sound('wood', 0.8); f.w.shake(0.5); }); s = t + 0.20; }
  const ice = !sp && !W.style.roman, tw = s + (sp ? 0.26 : 0.22), k = tw + 0.16, m = sp ? ATTACKS.overHigh : ATTACKS.stabOver; if (!pull) { W.T.cut(t); L.T.cut(k - 0.22); if (L.shield) L.T.key(k - 0.02, { sy: g.sy! - 0.17, spitch: 0.2, lean: 0.2 }); } const foe = L.T.get('adv', k), over = sp || ice, now = W.T.get('over', s) > 0.5;
  if (now !== over) W.T.key(tw - 0.10, { over: now ? 1 : 0 }).key(tw - 0.099, { over: over ? 1 : 0 }); W.T.key(tw, { ...m.windup, ...(ice ? { hx: -0.36, hy: 1.80, hz: -0.08, dx: 0.15, dy: -0.4, dz: 0.8 } : {}), lock: 0, cut: 0, kick: 0, depth: 0, adv: -foe - len - (sp ? 1.0 : 0.95), over: over ? 1 : 0 });
  aim(f, W, L, tw - 0.03, len, 'neck', (d) => V(wound.x - d * 0.3, wound.y + 0.02 - d * (ice ? 0.75 : 0.25), wound.z - d * (ice ? 0.3 : 0.6)));
  W.T.key(k, { ...m.strike, lock: 1, depth: 0.11, adv: -foe - len - (sp ? 0.66 : 0.70), stride: 0.82 }, true).key(k + 0.20, { lock: 1, depth: 0.13 }).key(k + 0.34, { lock: 0, hx: -0.38, hy: 1.56, hz: 0.02, dy: 0.2, twist: -0.3, lean: 0.06, adv: -foe - len - 0.85 }); f.stick(W, L, k, 'neck', wound); f.fatal(L, k, 'neck', wound, 0.11, V(0.75, 0.8, 0.4), 130, ['deathD', 'deathSpin', 'deathA'], 0.30, true); return f.after(W, k);
}
