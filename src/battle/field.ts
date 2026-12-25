// Das Schachfeld als Schlachtfeld: welche Figur steht wo, Markierungen, Tippen, einfache Züge und kurze Schlagzüge.
// Bauern sind Männer (soldier.ts), alles andere sind vorerst Standbilder (statue.ts).
import * as THREE from 'three';
import { colorOf, fileOf, rankOf, type Move, type Piece, type Position } from '../rules.ts';
import { Soldier, type Side } from './soldier.ts';
import { Statue } from './statue.ts';
import type { Prop } from './fighter.ts';
import { HALF, SQ } from './stage.ts';
import type { Theater } from './theater.ts';

export type Figure = { piece: Piece; man: true; body: Soldier } | { piece: Piece; man: false; body: Statue };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const sideOf = (piece: Piece): Side => (colorOf(piece) === 'w' ? 'roman' : 'german');
/** Mitte eines Feldes. Rom steht vorn bei +z, a1 links vorn. */
export const center = (sq: number) => V((fileOf(sq) - 3.5) * SQ, 0, (3.5 - rankOf(sq)) * SQ);

export class Field {
  readonly group = new THREE.Group(); private at = new Map<number, Figure>(); private spare = new Map<Piece, Figure[]>(); private marks = new THREE.Group(); private made = 0; private turn = 0; private th: Theater;
  constructor(th: Theater) { this.th = th; this.group.add(this.marks); th.scene.add(this.group); }

  figure(sq: number) { return this.at.get(sq); }
  soldier(sq: number) { const f = this.at.get(sq); return f?.man ? f.body : undefined; }

  /** Stellt genau diese Stellung her. Wer schon richtig steht, bleibt unberührt, samt Blut am Mann. */
  arrange(pos: Position) {
    const free: Figure[] = [], open: number[] = [];
    for (const [sq, f] of this.at) if (pos.board[sq] !== f.piece) { free.push(f); this.at.delete(sq); }
    pos.board.forEach((p, sq) => { if (p && !this.at.has(sq)) open.push(sq); });
    for (const sq of open) { const p = pos.board[sq]!, k = free.findIndex((f) => f.piece === p), f = k >= 0 ? free.splice(k, 1)[0] : this.fresh(p); f.body.stand(this.spot(f, sq)); this.at.set(sq, f); }
    free.forEach((f) => this.retire(f));
  }
  private fresh(piece: Piece): Figure {
    const f = this.spare.get(piece)?.pop(); if (f) return f;
    const n: Figure = piece.toLowerCase() === 'p' ? { piece, man: true, body: new Soldier(this.th.models, sideOf(piece), (this.made++ * 7.31) % 10) } : { piece, man: false, body: new Statue(piece) }; this.group.add(n.body.group); if (n.man) { const m = new THREE.Mesh(discShape, discMat[n.body.kind]); m.position.y = 0.008; m.renderOrder = 1; n.body.group.add(m); } return n;
  }
  private retire(f: Figure) { f.body.group.visible = false; const l = this.spare.get(f.piece); if (l) l.push(f); else this.spare.set(f.piece, [f]); }
  /** Männer stehen nicht auf den Millimeter genau. */
  private spot(f: Figure, sq: number) { const c = center(sq); return f.man ? c.add(V(0, 0, Math.sin(f.body.seed * 5) * 0.06)) : c; }

  private walk(f: Figure, sq: number, hop = 0) { return f.man ? f.body.go(this.spot(f, sq), 2.5) : f.body.go(center(sq), hop); }

  /** Zug ohne großen Kampf. Danach steht jede Figur auf ihrem neuen Feld. */
  async play(move: Move) {
    const f = this.at.get(move.from)!, foe = move.captured === undefined ? undefined : this.at.get(move.captured), hop = f.piece.toLowerCase() === 'n' ? 0.9 : 0; this.at.delete(move.from); this.busy.add(f);
    if (foe) { this.at.delete(move.captured!); this.busy.add(foe); await this.strike(f, foe, hop); this.busy.delete(foe); }
    await Promise.all([this.walk(f, move.to, foe ? 0 : hop), move.rookFrom === undefined ? null : this.walk(this.at.get(move.rookFrom)!, move.rookTo!)]);
    this.busy.delete(f); this.at.set(move.to, f); if (move.rookFrom !== undefined) { this.at.set(move.rookTo!, this.at.get(move.rookFrom)!); this.at.delete(move.rookFrom); }
  }
  /** Kurzer Schlag auf dem Brett: herangehen, ein Stoß, der andere fällt. */
  private async strike(f: Figure, foe: Figure, hop: number) {
    const a = f.body.group, b = foe.body.group, d = b.position.clone().sub(a.position).setY(0).normalize(), near = b.position.clone().addScaledVector(d, f.man ? -1.75 : -1.45).setY(0);
    if (foe.man) foe.body.face(a.position);
    if (f.man) { if (a.position.distanceTo(b.position) > 1.8) await f.body.go(near, 2.5); f.body.face(b.position); f.body.thrust(); await this.wait(0.38); } else { await f.body.go(near, hop); void f.body.lunge(d); await this.wait(0.17); }
    if (!foe.man) { this.th.world.sound('wood', 0.9); await foe.body.topple(d); this.retire(foe); return; }
    const wound = V(0.05, 1.22, 0.14); foe.body.die('deathD', wound); const gear = this.letGo(foe.body, d); this.th.world.sound('flesh', 0.9); const p = b.position.clone().setY(1.2); this.th.drops.spray(p, d, 30, 2.0, 0.7);
    await this.wait(1.15); this.th.world.sound('fall', 0.8); this.th.drops.pool(b.position.x + d.x * 0.35, b.position.z + d.z * 0.35, 0.42); await this.wait(0.55); for (let k = 1; k > 0; k -= 0.08) { foe.body.blood.fade.value = k; await this.wait(0.03); } this.retire(foe); for (const g of gear) { g.o.removeFromParent(); const l = this.th.world.props; if (l.includes(g)) l.splice(l.indexOf(g), 1); }
  }
  /** Schild und Speer fallen aus den Händen. */
  private letGo(s: Soldier, d: THREE.Vector3): Prop[] {
    const side = V(d.z, 0, -d.x), make = (o: THREE.Object3D, v: THREE.Vector3, w: THREE.Vector3, flat: Prop['flat'], half: number): Prop => { this.th.scene.attach(o); return { o, p: o.position, v, w, flat, half, rest: false }; };
    const out = [make(s.shield, d.clone().multiplyScalar(0.5).addScaledVector(side, -0.5), V(0.6, 0.2, -0.8), 'plate', 0.5), make(s.spear, d.clone().multiplyScalar(0.2).addScaledVector(side, 0.6), V(1, 1, 3), 'rod', 0.9)]; this.th.world.props.push(...out); return out;
  }
  /** Blutlache, auch für übersprungene Kämpfe. */
  stain(at: THREE.Vector3) { const g = this.th.stage.board.blood; for (let k = 0; k < 7; k++) { const r = k ? 0.12 + Math.random() * 0.5 : 0, a = Math.random() * 6.3, s = k ? 0.05 + Math.random() * 0.13 : 0.34 + Math.random() * 0.12; g.splat(at.x + Math.cos(a) * r, at.z + Math.sin(a) * r, s * (1 + Math.random() * 0.5), s, a, k ? 0.7 : 0.95, k ? 1 : 0.5); } }

  /** Zug, den der große Kampf schon erledigt hat: Verlierer weg, Sieger auf sein Feld. */
  settle(move: Move) { const f = this.at.get(move.from)!, foe = this.at.get(move.captured!)!; this.at.delete(move.from); this.at.delete(move.captured!); this.retire(foe); f.body.stand(this.spot(f, move.to)); this.at.set(move.to, f); return f; }

  // Uhr der kleinen Pausen, damit alles im selben Takt läuft wie die Bilder
  private timers: { t: number; done(): void }[] = [];
  wait(s: number): Promise<void> { return new Promise((done) => { this.timers.push({ t: s, done }); }); }

  tick(t: number, dt: number, focus: THREE.Vector3) {
    for (const x of this.timers) x.t -= dt; const due = this.timers.filter((x) => x.t <= 0); if (due.length) { this.timers = this.timers.filter((x) => x.t > 0); for (const x of due) x.done(); }
    const idle: Soldier[] = []; for (const f of this.all()) if (f.man) { if (!f.body.group.visible) continue; if (f.body.still) idle.push(f.body); else f.body.update(t, dt, focus); } else f.body.update(dt);
    const n = Math.min(5, idle.length); for (let k = 0; k < n; k++) idle[this.turn++ % idle.length].update(t, (dt * idle.length) / n, focus); // wer nur steht, wird reihum gerechnet
  }
  private busy = new Set<Figure>(); // zieht oder fällt gerade, steht auf keinem Feld
  private *all() { yield* this.at.values(); yield* this.busy; }

  /** Farbige Scheibe unter jedem Mann, je steiler der Blick, desto deutlicher: von oben sehen sich die Männer sonst zu ähnlich. */
  discs(steep: number) { const o = Math.max(0, Math.min(1, (steep - 0.78) / 0.16)); for (const m of Object.values(discMat)) { m.opacity = 0.92 * o; m.visible = o > 0.01; } }

  /** Zeigt nur, wen `keep` stehen lässt; ohne `keep` alle. */
  show(keep?: (at: THREE.Vector3, sq: number) => boolean) { for (const [sq, f] of this.at) f.body.group.visible = !keep || keep(f.body.group.position, sq); }

  // ---------- Markieren und Tippen ----------
  select(from: number | null, targets: number[]) {
    this.marks.clear(); const add = (g: THREE.BufferGeometry, sq: number) => { const m = new THREE.Mesh(g, markMat); m.position.copy(center(sq)).setY(0.012); m.renderOrder = 2; this.marks.add(m); };
    if (from !== null) add(frameShape, from); for (const sq of targets) add(this.at.has(sq) ? ringShape : dotShape, sq);
  }
  /** Feld unter dem Strahl. Die getroffene Figur zählt zuerst, es sei denn, nur das Feld dahinter ergibt einen Sinn. */
  pick(ray: THREE.Ray, useful: (sq: number) => boolean): number | null {
    let hit: number | null = null, best = Infinity; const box = new THREE.Box3(), p = V();
    for (const [sq, f] of this.at) { const c = f.body.group.position; box.min.set(c.x - 0.42, 0, c.z - 0.42); box.max.set(c.x + 0.42, 1.85, c.z + 0.42); if (ray.intersectBox(box, p)) { const d = p.distanceTo(ray.origin); if (d < best) { best = d; hit = sq; } } }
    let floor: number | null = null; if (ray.intersectPlane(ground, p) && Math.abs(p.x) < HALF && Math.abs(p.z) < HALF) floor = Math.floor((HALF - p.z) / SQ) * 8 + Math.floor((p.x + HALF) / SQ);
    return hit !== null && (useful(hit) || floor === null || !useful(floor)) ? hit : floor;
  }
}
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
const markMat = new THREE.MeshBasicMaterial({ color: '#ffcf5a', transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false });
const discMat = { roman: new THREE.MeshStandardMaterial({ color: '#8c1712', transparent: true, depthWrite: false, roughness: 0.9 }), german: new THREE.MeshStandardMaterial({ color: '#2b2118', transparent: true, depthWrite: false, roughness: 0.9 }) }, discShape = flat(new THREE.CircleGeometry(0.62, 40));
const dotShape = flat(new THREE.CircleGeometry(0.24, 28)), ringShape = flat(new THREE.RingGeometry(0.66, 0.78, 40));
const frameShape = (() => { const o = SQ / 2 - 0.03, i = o - 0.11, s = new THREE.Shape([[-o, -o], [o, -o], [o, o], [-o, o]].map(([x, y]) => new THREE.Vector2(x, y))); s.holes.push(new THREE.Path([[-i, -i], [-i, i], [i, i], [i, -i]].map(([x, y]) => new THREE.Vector2(x, y)))); return flat(new THREE.ShapeGeometry(s)); })();
