// Das Schachfeld als Schlachtfeld: welche Figur steht wo, Markierungen, Tippen, einfache Züge und kurze Schlagzüge.
// Zu Fuß geht soldier.ts, der Springer reitet (mount.ts), der Turm rollt (tower.ts).
import * as THREE from 'three';
import { colorOf, fileOf, rankOf, type Move, type Piece, type Position } from '../rules.ts';
import { PLAYS, type Arms, type Side } from './cast.ts';
import type { Actor } from './actor.ts';
import { Rider } from './mount.ts';
import { Stagehand, type Cast } from './scenes.ts';
import { paint } from './signs.ts';
import { Soldier, type Body } from './soldier.ts';
import { Tower } from './tower.ts';
import type { Prop } from './fighter.ts';
import type { Scar } from './scars.ts';
import { HALF, SQ } from './stage.ts';
import type { Theater } from './theater.ts';

export interface Figure { piece: Piece; body: Body; badge: THREE.Mesh }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Kit = Map<number, { arms: Arms; scars: Scar[] }>;
export const sideOf = (piece: Piece): Side => (colorOf(piece) === 'w' ? 'roman' : 'german');
/** Mitte eines Feldes. Rom steht vorn bei +z, a1 links vorn. */
export const center = (sq: number) => V((fileOf(sq) - 3.5) * SQ, 0, (3.5 - rankOf(sq)) * SQ);

export class Field {
  readonly group = new THREE.Group(); private at = new Map<number, Figure>(); private spare = new Map<Piece, Figure[]>(); private marks = new THREE.Group(); private made = 0; private turn = 0; private th: Theater;
  readonly actors = new Set<Actor>(); readonly hand: Stagehand;
  constructor(th: Theater) { this.th = th; this.group.add(this.marks); th.scene.add(this.group, this.danger); this.hand = new Stagehand(this, th); }

  figure(sq: number) { return this.at.get(sq); }
  /** Wer dort zu Fuß steht und richtig kämpfen kann. */
  soldier(sq: number) { const b = this.at.get(sq)?.body; return b instanceof Soldier ? b : undefined; }

  /** Stellt genau diese Stellung her. Wer schon richtig steht, bleibt unberührt, samt Blut am Mann. */
  arrange(pos: Position) {
    const free: Figure[] = [], open: number[] = [];
    for (const [sq, f] of this.at) if (pos.board[sq] !== f.piece) { free.push(f); this.at.delete(sq); }
    pos.board.forEach((p, sq) => { if (p && !this.at.has(sq)) open.push(sq); });
    for (const sq of open) { const p = pos.board[sq]!, k = free.findIndex((f) => f.piece === p), f = k >= 0 ? free.splice(k, 1)[0] : this.fresh(p); f.body.stand(this.spot(f, sq)); this.at.set(sq, f); }
    free.forEach((f) => this.retire(f)); for (const { body } of this.at.values()) if (body instanceof Soldier || body instanceof Rider) body.joy = 0;
  }
  private fresh(piece: Piece): Figure {
    const f = this.spare.get(piece)?.pop(); if (f) return f;
    const side = sideOf(piece), play = PLAYS[piece], seed = (this.made++ * 7.31) % 10, body: Body = play === 'tower' ? new Tower(this.th.towers![side], side, this.th.models, seed) : piece.toLowerCase() === 'n' ? new Rider(this.th.models, play, this.th.horses![side], seed) : new Soldier(this.th.models, play, seed);
    this.group.add(body.group); if (play !== 'tower') { const m = new THREE.Mesh(discShape, discMat[side]); m.position.y = 0.008; m.renderOrder = 1; body.group.add(m); } const badge = new THREE.Mesh(badgeShape, badgeOf(piece)); badge.position.y = 0.9; badge.renderOrder = 5; body.group.add(badge); return { piece, body, badge };
  }
  private retire(f: Figure) { f.body.group.visible = false; const l = this.spare.get(f.piece); if (l) l.push(f); else this.spare.set(f.piece, [f]); }
  /** Männer stehen nicht auf den Millimeter genau. */
  private spot(f: Figure, sq: number) { const c = center(sq); return f.body instanceof Soldier ? c.add(V(0, 0, Math.sin(f.body.seed * 5) * 0.06)) : c; }

  /** Wer schlägt wen, von wo nach wo? */
  cast(move: Move, A = this.at.get(move.from)!, X = this.at.get(move.captured!)!): Cast { const a = A.body.group.position.clone(), b = X.body.group.position.clone(), d = b.clone().sub(a).setY(0), L = d.length(); return { A, X, a, b, d: d.divideScalar(L), L, goal: this.spot(A, move.to) }; }
  /** Zug ohne großen Zweikampf, geschlagen wird mit der Szene `scene` oder kurz und schlicht. Danach steht jede Figur auf ihrem neuen Feld. */
  async play(move: Move, scene: string | null = null) {
    const f = this.at.get(move.from)!, foe = move.captured === undefined ? undefined : this.at.get(move.captured), goal = this.spot(f, move.to); this.at.delete(move.from); this.busy.add(f);
    if (f.body instanceof Rider) this.lane = [[center(move.from), goal, 0.75]]; // der Springer reitet geradewegs hindurch, die anderen treten zur Seite
    if (foe) { const cast = scene ? this.cast(move, f, foe) : null; this.at.delete(move.captured!); this.busy.add(foe); if (scene) await this.hand.play(scene, cast!); else await this.strike(f.body, foe); this.busy.delete(foe); if (scene) { this.retire(foe); this.lane = null; this.busy.delete(f); f.body.stand(goal, true); this.at.set(move.to, f); return; } }
    if (move.rookFrom === undefined) await f.body.go(goal); else { // Rochade: der Turm rollt, der König geht vorn um ihn herum
      const t = this.at.get(move.rookFrom)!, ahead = V(0, 0, sideOf(f.piece) === 'roman' ? -1.12 : 1.12), a = f.body.group.position.clone().add(ahead), b = goal.clone().add(ahead); this.lane = [[a, b, 0.7]];
      await Promise.all([t.body.go(center(move.rookTo!)), (async () => { await f.body.go(a); await f.body.go(b); await f.body.go(goal); })()]); this.at.delete(move.rookFrom); this.at.set(move.rookTo!, t);
    }
    this.lane = null; this.busy.delete(f); this.at.set(move.to, f);
  }
  lane: Lane[] | null = null;
  /** Kurzer Schlag auf dem Brett: herangehen, zuschlagen, der andere fällt. */
  private async strike(f: Body, x: Figure) {
    const foe = x.body, a = f.group.position, b = foe.group.position, d = b.clone().sub(a).setY(0).normalize(), reach = (f instanceof Soldier ? (f.arms.weapon === 'spear' ? 1.75 : 1.2) : f instanceof Rider ? 1.45 : 1.5) + foe.wide;
    if (foe instanceof Soldier) foe.face(a); else if (foe instanceof Rider) foe.foe = a.clone();
    if (a.distanceTo(b) > reach + 0.05) await f.go(b.clone().addScaledVector(d, -reach).setY(0));
    if (f instanceof Soldier) { f.face(b); f.thrust(); await this.wait(0.38); } else if (f instanceof Rider) { f.foe = b.clone(); f.blow(); await this.wait(0.3); } else { void (f as Tower).ram(d); await this.wait(0.17); }
    const { world, drops } = this.th; if (foe instanceof Tower) { world.sound('wood', 0.9); foe.shatter(d); world.sound('crack', 1); for (let k = 0; k < 5; k++) world.chips(b.clone().setY(0.4 + k * 0.3), d.clone().setY(0.6), 14, 'wood'); await this.wait(1.1); for (let k = 0; k <= 1; k += 0.1) { foe.sink(k); await this.wait(0.03); } foe.sink(1); this.retire(x); return; }
    world.sound('flesh', 0.9); if (foe instanceof Rider) {
      foe.die(V(0.05, 1.25, 0.14)); drops.spray(b.clone().setY(1.75), d, 34, 2.0, 0.7); await this.wait(0.8); world.sound('fall', 1); drops.pool(b.x + d.x * 0.3, b.z + d.z * 0.3, 0.5); await this.wait(1.1); for (let k = 1; k > 0; k -= 0.08) { foe.gone = k; await this.wait(0.03); } this.retire(x); return;
    }
    const s = foe as Soldier; s.die('deathD', V(0.05, 1.22, 0.14)); const gear = this.letGo(s, d); drops.spray(b.clone().setY(1.2), d, 30, 2.0, 0.7);
    await this.wait(1.15); world.sound('fall', 0.8); drops.pool(b.x + d.x * 0.35, b.z + d.z * 0.35, 0.42); await this.wait(0.55); for (let k = 1; k > 0; k -= 0.08) { s.blood.fade.value = k; await this.wait(0.03); } this.retire(x); for (const g of gear) { g.o.removeFromParent(); const l = world.props; if (l.includes(g)) l.splice(l.indexOf(g), 1); }
  }
  /** Schild und Speer fallen aus den Händen. */
  private letGo(s: Soldier, d: THREE.Vector3): Prop[] {
    const side = V(d.z, 0, -d.x), make = (o: THREE.Object3D, v: THREE.Vector3, w: THREE.Vector3, flat: Prop['flat'], half: number): Prop => { this.th.scene.attach(o); return { o, p: o.position, v, w, flat, half, rest: false }; };
const out = [make(s.weapon, d.clone().multiplyScalar(0.2).addScaledVector(side, 0.6), V(1, 1, 3), 'rod', s.arms.weapon === 'spear' ? 0.9 : 0.2)]; if (s.arms.shield) out.push(make(s.shield, d.clone().multiplyScalar(0.5).addScaledVector(side, -0.5), V(0.6, 0.2, -0.8), s.role.pole ? 'rod' : 'plate', s.role.pole ? 1.1 : 0.5)); this.th.world.props.push(...out); return out;
  }
  /** Blutlache, auch für übersprungene Kämpfe. */
  stain(at: THREE.Vector3) { const g = this.th.stage.board.blood; for (let k = 0; k < 7; k++) { const r = k ? 0.12 + Math.random() * 0.5 : 0, a = Math.random() * 6.3, s = k ? 0.05 + Math.random() * 0.13 : 0.34 + Math.random() * 0.12; g.splat(at.x + Math.cos(a) * r, at.z + Math.sin(a) * r, s * (1 + Math.random() * 0.5), s, a, k ? 0.7 : 0.95, k ? 1 : 0.5); } }

  /** Wohin genau die Figur von `from` auf dem Feld `to` gehört. */
  goal(from: number, to: number) { return this.spot(this.at.get(from)!, to); }
  /** Zug, den der große Kampf schon erledigt hat: Verlierer weg, Sieger auf sein Feld. */
  settle(move: Move, arms: Arms, scars?: Scar[]) { const f = this.at.get(move.from)!, foe = this.at.get(move.captured!)!; this.at.delete(move.from); this.at.delete(move.captured!); this.retire(foe); f.body.stand(this.spot(f, move.to)); if (f.body instanceof Soldier && f.body.loots) { f.body.arm(arms); if (scars) f.body.scars = scars; } this.at.set(move.to, f); }

  /** Was jeder gerade trägt, zum Merken: Beute und Pfeile im Schild gehören zur Stellung, auch beim Zurücknehmen. */
  kit(): Kit { const k: Kit = new Map(); for (const [sq, { body }] of this.at) if (body instanceof Soldier && body.loots) k.set(sq, { arms: body.arms, scars: body.scars }); return k; }
  outfit(k: Kit) { for (const [sq, { arms, scars }] of k) { const s = this.soldier(sq); if (s?.loots) { s.arm(arms); s.scars = scars; } } }
  /** Für ein neues Spiel: alle vom Brett, damit jeder frisch und sauber antritt. */
  clear() { this.hand.release(); for (const f of this.at.values()) this.retire(f); this.at.clear(); }
  /** Wer im Weg steht, macht Platz: `lines` sind die Strecken, auf denen gleich gekämpft wird. Ohne `lines` gehen alle zurück auf ihr Feld. */
  makeRoom(lines: Lane[] | null, dt: number, not: number[]) {
    lines ??= this.lane; const all = [...this.at].filter(([sq]) => !not.includes(sq)), d = V(), c = V(), line = new THREE.Line3(); if (!lines && !all.some(([, f]) => f.body.aside)) return true;
    const want = all.map(([sq, f]) => { const h = this.spot(f, sq); return lines ? (f.body.aside ?? h.clone()).clone().lerp(h, 1 - Math.exp(-dt * 2)) : h; });
    if (lines) for (let r = 0; r < 4; r++) {
      want.forEach((w, i) => { for (const [a, b, free] of lines) { const wide = free + all[i][1].body.wide; line.set(a, b).closestPointToPoint(w, true, c); d.copy(w).sub(c).setY(0); const L = d.length(); if (L < wide) w.addScaledVector(L > 1e-3 ? d.divideScalar(L) : d.set(1, 0, 0), wide - L); } });
      for (let i = 0; i < want.length; i++) for (let j = 0; j < i; j++) { d.copy(want[i]).sub(want[j]).setY(0); const L = d.length(), gap = 0.95 + (all[i][1].body.wide + all[j][1].body.wide) * 0.6; if (L < gap && L > 1e-3) { d.multiplyScalar((gap - L) / L / 2); want[i].add(d); want[j].sub(d); } }
    }
    let home = true; all.forEach(([sq, f], i) => { const h = this.spot(f, sq), at = f.body.group.position; if (!f.body.aside && want[i].distanceTo(h) < 0.01) return; if (!lines && at.distanceTo(h) < 0.02) { at.copy(h); f.body.aside = null; return; } f.body.aside = want[i]; home = false; }); return home;
  }
  /** Die beiden aus der Nähe gezeichneten Kämpfer bekommen von oben dieselbe Scheibe wie alle anderen. */
  private ring = (['roman', 'german'] as const).map((k) => { const m = new THREE.Mesh(discShape, discMat[k]); m.renderOrder = 1; m.visible = false; return m; });
  duelists(at: [THREE.Vector3, THREE.Vector3] | null, alive: [boolean, boolean] = [true, true]) { this.ring.forEach((m, n) => { m.visible = !!at && alive[n]; if (at) m.position.copy(at[n]).setY(0.008); if (!m.parent) this.th.scene.add(m); }); }

  // Uhr der kleinen Pausen, damit alles im selben Takt läuft wie die Bilder
  private watch: { f: () => boolean; left: number; done(): void }[] = [];
  /** Wartet, bis `f` zutrifft, höchstens `most` Sekunden. */
  until(f: () => boolean, most: number): Promise<void> { return new Promise((done) => { this.watch.push({ f, left: most, done }); }); }
  private timers: { t: number; done(): void }[] = [];
  wait(s: number): Promise<void> { return new Promise((done) => { this.timers.push({ t: s, done }); }); }

  tick(t: number, dt: number, focus: THREE.Vector3) {
    for (const x of this.timers) x.t -= dt; const due = this.timers.filter((x) => x.t <= 0); if (due.length) { this.timers = this.timers.filter((x) => x.t > 0); for (const x of due) x.done(); }
    if (this.danger.visible) (this.danger.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(t * 5);
    for (const a of [...this.actors]) a.update(dt); const now = this.watch.filter((x) => (x.left -= dt) <= 0 || x.f()); if (now.length) { this.watch = this.watch.filter((x) => !now.includes(x)); for (const x of now) x.done(); }
    const idle: Body[] = []; for (const { body } of this.all()) { if (!body.group.visible) continue; if (body.still && body instanceof Soldier) idle.push(body); else body.update(t, dt, focus); }
    const n = Math.min(5, idle.length); for (let k = 0; k < n; k++) idle[this.turn++ % idle.length].update(t, (dt * idle.length) / n, focus); // wer nur steht, wird reihum gerechnet
    if (this.high > 0.01) for (const { body, badge } of this.all()) badge.rotation.y = -body.group.rotation.y;
  }
  private busy = new Set<Figure>(); // zieht oder fällt gerade, steht auf keinem Feld
  private *all() { yield* this.at.values(); yield* this.busy; }

  /** Farbige Scheibe unter jedem Mann, je steiler der Blick, desto deutlicher: von oben sehen sich die Männer sonst zu ähnlich. */
  discs(steep: number) { const o = (this.high = Math.max(0, Math.min(1, (steep - 0.78) / 0.16))); for (const m of Object.values(discMat)) { m.opacity = 0.92 * o; m.visible = o > 0.01; } for (const m of badges.values()) { m.opacity = Math.max(0, o * 1.4 - 0.45); m.visible = m.opacity > 0.01; } } private high = 0;

  /** Zeigt nur, wen `keep` stehen lässt; ohne `keep` alle. */
  show(keep?: (at: THREE.Vector3, sq: number) => boolean) { for (const [sq, f] of this.at) f.body.group.visible = !keep || keep(f.body.group.position, sq); }

  /** Matt: der König der Verlierer legt sein Schwert nieder und kniet, die Sieger jubeln. */
  async surrender(loser: Side) {
    const king = [...this.at.values()].find((f) => f.piece.toLowerCase() === 'k' && sideOf(f.piece) === loser)!; for (const { piece, body } of this.at.values()) if (sideOf(piece) !== loser && (body instanceof Soldier || body instanceof Rider)) body.joy = 1; await this.hand.kneel(king);
  }
  /** Schlachtruf zu Beginn, Jubel nach einem Sieg: nicht alle, nicht im Takt, und niemand muss darauf warten. */
  roar(side: Side | null, seconds: number, share = 1) { for (const { piece, body } of [...this.at.values()]) { if ((side && sideOf(piece) !== side) || !(body instanceof Soldier || body instanceof Rider) || Math.random() > share) continue; const at = Math.random() * 0.5; void this.wait(at).then(() => { if (!body.still) return; body.joy = 1; return this.wait(seconds * (0.7 + Math.random() * 0.5)).then(() => { body.joy = 0; }); }); } }
  /** Verwandlung: ein Blitz, und eine andere steht da. */
  crown(sq: number) { this.th.fx.bolt(center(sq), 0); this.th.world.shake(0.8); this.th.world.sound('thunder', 0.7); }
  /** Roter Ring unter dem König im Schach. */
  alarm(sq: number | null) { this.danger.visible = sq !== null; if (sq !== null) this.danger.position.copy(center(sq)).setY(0.014); }
  private danger = (() => { const m = new THREE.Mesh(flat(new THREE.RingGeometry(0.60, 0.74, 48)), new THREE.MeshBasicMaterial({ color: '#ff3b24', transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false })); m.visible = false; m.renderOrder = 3; return m; })();

  // ---------- Markieren und Tippen ----------
  select(from: number | null, targets: number[]) {
    this.marks.clear(); const add = (g: THREE.BufferGeometry, sq: number) => { const m = new THREE.Mesh(g, markMat); m.position.copy(center(sq)).setY(0.012); m.renderOrder = 2; this.marks.add(m); };
    if (from !== null) add(frameShape, from); for (const sq of targets) add(this.at.has(sq) ? ringShape : dotShape, sq);
  }
  /** Feld unter dem Strahl. Die getroffene Figur zählt zuerst, es sei denn, nur das Feld dahinter ergibt einen Sinn. */
  pick(ray: THREE.Ray, useful: (sq: number) => boolean): number | null {
    let hit: number | null = null, best = Infinity; const box = new THREE.Box3(), p = V();
    for (const [sq, f] of this.at) { const c = f.body.group.position, r = 0.42 + f.body.wide * 0.4; box.min.set(c.x - r, 0, c.z - r); box.max.set(c.x + r, f.body.tall, c.z + r); if (ray.intersectBox(box, p)) { const d = p.distanceTo(ray.origin); if (d < best) { best = d; hit = sq; } } }
    let floor: number | null = null; if (ray.intersectPlane(ground, p) && Math.abs(p.x) < HALF && Math.abs(p.z) < HALF) floor = Math.floor((HALF - p.z) / SQ) * 8 + Math.floor((p.x + HALF) / SQ);
    return hit !== null && (useful(hit) || floor === null || !useful(floor)) ? hit : floor;
  }
}
type Lane = [THREE.Vector3, THREE.Vector3, number];
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
const markMat = new THREE.MeshBasicMaterial({ color: '#ffcf5a', transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false });
const discMat = { roman: new THREE.MeshStandardMaterial({ color: '#8c1712', transparent: true, depthWrite: false, roughness: 0.9 }), german: new THREE.MeshStandardMaterial({ color: '#16293d', transparent: true, depthWrite: false, roughness: 0.9 }) }, discShape = flat(new THREE.CircleGeometry(0.62, 40));
const dotShape = flat(new THREE.CircleGeometry(0.24, 28)), ringShape = flat(new THREE.RingGeometry(0.66, 0.78, 40));
const frameShape = (() => { const o = SQ / 2 - 0.03, i = o - 0.11, s = new THREE.Shape([[-o, -o], [o, -o], [o, o], [-o, o]].map(([x, y]) => new THREE.Vector2(x, y))); s.holes.push(new THREE.Path([[-i, -i], [-i, i], [i, i], [i, -i]].map(([x, y]) => new THREE.Vector2(x, y)))); return flat(new THREE.ShapeGeometry(s)); })();
// Von oben sehen sich Menschen ähnlich: dort schwebt über jedem sein Schachzeichen
const badges = new Map<Piece, THREE.MeshBasicMaterial>(), badgeShape = flat(new THREE.CircleGeometry(0.46, 48));
function badgeOf(piece: Piece) {
  let m = badges.get(piece); if (m) return m; const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, rome = colorOf(piece) === 'w', ground = rome ? '#a3201a' : '#1f3b57'; g.fillStyle = ground; g.fillRect(0, 0, S, S); g.strokeStyle = 'rgba(255,255,255,.88)'; g.lineWidth = 7; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 5, 0, 7); g.stroke(); paint(g, piece, S, ground, '#ffffff');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, opacity: 0, visible: false }); badges.set(piece, m); return m;
}
