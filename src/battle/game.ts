// Das Schachspiel auf dem Schlachtfeld. Du führst Rom (Weiß), der Computer die Germanen (Schwarz).
// Regeln und Computergegner sind dieselben wie im bisherigen Spiel. Schlägt jemand zu Fuß jemanden zu Fuß, wird gekämpft.
// Ablauf in Akten: ein Zug ist eine async-Funktion, die auf die Spieluhr wartet; gezeichnet wird in `frame`.
import * as THREE from 'three';
import { consider } from '../ai.ts';
import { START, colorOf, fromFen, inCheck, legalMoves, makeMove, san, status, type Move, type Position } from '../rules.ts';
import { center, Field, sideOf, type Kit } from './field.ts';
import { Fight, type Choice } from './fight.ts';
import { direct, someLength } from './director.ts';
import { FightCam, type Pair } from './fightcam.ts';
import type { Fighter } from './fighter.ts';
import { smooth } from './man.ts';
import { blocks } from './ranks.ts';
import type { Side } from './soldier.ts';
import { sound } from './sound.ts';
import { HALF } from './stage.ts';
import { openTheater } from './theater.ts';

const COMPUTER = 'b', DEPTH = 3; // Halbzüge, die der Computer vorausrechnet
const VIEWS = { standard: { polar: 0.72, turn: 0 }, above: { polar: 0.02, turn: 0 } };
type Length = 'off' | 'mixed' | NonNullable<Choice['length']>;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, still = location.search.includes('still');
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const remember = { get(k: string) { try { return localStorage.getItem(k); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* dann eben nur für diesen Besuch */ } } };

async function start() {
  const th = await openTheater($('view'), (k) => { $('bar').style.transform = `scaleX(${k})`; }, still), { renderer, stage, scene, camera, controls, cam } = th;
  const field = new Field(th);

  // ---------- Partie ----------
  let history: { pos: Position; san: string; /** Ausrüstung aller, bevor der nächste Zug kam */ kit?: Kit }[] = [], selected: number | null = null, busy = false;
  const current = () => history[history.length - 1].pos, over = () => { const s = status(current()); return s === 'checkmate' || s === 'stalemate'; };
  function newGame(fen = START) { if (busy) return; history = [{ pos: fromFen(fen), san: '' }]; stage.board.blood.wipe(); th.fx.wipe(); th.arrows.wipe(); th.sweep(); field.clear(); refresh(); if (length !== 'off') field.roar(null, 1.7); }
  /** Nimmt den eigenen letzten Zug zurück, samt der Antwort des Computers. Das Blut bleibt. */
  function undo() { if (busy || history.length === 1) return; history.pop(); if (current().turn === COMPUTER && history.length > 1) history.pop(); refresh(); const k = history[history.length - 1].kit; if (k) field.outfit(k); }
  function refresh() { selected = null; field.hand.release(); const p = current(); field.alarm(inCheck(p) ? p.board.findIndex((x) => x === (p.turn === 'w' ? 'K' : 'k')) : null); field.select(null, []); field.arrange(current()); tell(); }

  /** Erster Tipp wählt eine eigene Figur, zweiter Tipp auf ein markiertes Feld zieht. */
  async function tap(sq: number | null) {
    const pos = current(); if (busy || pos.turn === COMPUTER) return;
    const move = legalMoves(pos).find((m) => m.from === selected && m.to === sq && (!m.promotion || m.promotion === 'q')); // Umwandlung: immer Dame
    if (move) { busy = true; tell(); await play(move); if (!over()) await answer(); busy = false; tell(); return; }
    const piece = sq === null ? null : pos.board[sq]; selected = piece && colorOf(piece) === pos.turn ? sq : null;
    field.select(selected, [...new Set(legalMoves(pos).filter((m) => m.from === selected).map((m) => m.to))]);
  }
  const useful = (sq: number) => { const p = current().board[sq]; return (!!p && colorOf(p) === current().turn) || (selected !== null && legalMoves(current()).some((m) => m.from === selected && m.to === sq)); };

  async function answer() {
    const steps = consider(current(), DEPTH); let step = steps.next(), since = performance.now();
    while (!step.done) { if (performance.now() - since > 8) { await field.wait(0); since = performance.now(); } step = steps.next(); } // zwischendurch weiterzeichnen
    await play(step.value);
  }
  async function play(move: Move) {
    history[history.length - 1].kit = field.kit(); field.select(null, []); const pos = current(), next = { pos: makeMove(pos, move), san: san(pos, move) }; gaze.copy(center(move.to));
    if (move.captured === undefined || length === 'off') await field.play(move); else {
      const duel = !!field.soldier(move.from) && !!field.soldier(move.captured), scene = field.hand.choose(field.cast(move), duel); // zu Fuß gegen zu Fuß wird gekämpft, alles andere sind Szenen
      if (scene) { skipping = false; acting = true; document.body.dataset.duel = 'on'; const cast = field.cast(move), high = cast.A.body.tall > 3 || cast.X.body.tall > 3; if (near) { await dip(1, 0.2); shot = { R: { pos: cast.A.body.group.position }, G: { pos: cast.b }, axis: Math.atan2(cast.d.x, cast.d.z), facing: () => Math.atan2(cast.d.x, cast.d.z), least: high ? 9.5 : 7.5, high: high ? 1.5 : 1.05 }; home.at.copy(camera.position); home.target.copy(controls.target); const o = camera.position.clone().sub(controls.target); mode('fight'); cam.start(shot, Math.atan2(-o.z, o.x)); void dip(0, 0.25); }
        await field.play(move, scene); if (shot) { await dip(1, 0.2); shot = null; field.show(); mode('board'); camera.position.copy(home.at); controls.target.copy(home.target); controls.update(); void dip(0, 0.3); } acting = skipping = false; delete document.body.dataset.duel; } else await battle(move, colorOf(pos.board[move.from]!) === 'w' ? 'roman' : 'german');
    }
    if (move.promotion) field.crown(move.to); history.push(next); refresh(); if (move.captured !== undefined && length !== 'off' && !skipping) field.roar(sideOf(pos.board[move.from]!), 1.1, 0.6); if (status(next.pos) === 'checkmate' && length !== 'off') { if (!skipping) await field.surrender(next.pos.turn === 'w' ? 'roman' : 'german'); }
  }

  let shot: Pair | null = null; // Nahkamera für eine Szene
  let plan: Partial<Choice> | null = null; // nur zum Prüfen: Vorgaben für den nächsten Kampf
  let acting = false, skipping = false; // eine Szene läuft; Überspringen spult vor

  // ---------- Kampf ----------
  let length = (remember.get('kämpfe') ?? 'mixed') as Length, near = remember.get('kamera') === 'near'; // sonst bleibt das ganze Feld im Bild (Daniels Wunsch, wie beim Zauberschach)
  let duel: { R: Fighter; G: Fighter; planted: THREE.Object3D[]; fight: Fight; move: Move; winner: Side; near: boolean; t: number; /** Der Sieger geht auf sein Feld: ab wann, bis wann */ leave: number; there: number; skip: boolean; hidden: Set<number>; done(): void } | null = null;
  const gaze = V(), home = { at: V(), target: V() };
  async function battle(move: Move, winner: Side) {
    const mine = field.soldier(move.from)!, foe = field.soldier(move.captured!)!, a = mine.group.position.clone(), b = foe.group.position.clone(), [rs, gs] = winner === 'roman' ? [mine, foe] : [foe, mine], r = rs.group.position, g = gs.group.position, close = near;
    gaze.copy(a).add(b).multiplyScalar(0.5); mine.foe = b; foe.foe = a; if (close) await Promise.all([th.fetchHeroes(), dip(1, 0.22)]); else await field.wait(0.06); // Angriff heißt Angriff
    const { R, G } = th.cast(rs.who, gs.who, close), planted = [rs.plant(), gs.plant()].filter((o) => o !== null); for (const o of planted) scene.add(o);
    th.sweep(); stage.board.blood.dry(); R.reset(); G.reset(); mine.group.visible = foe.group.visible = false; R.wear(rs.scars); G.wear(gs.scars); R.blood.take(rs.blood); G.blood.take(gs.blood); // wer schon blutig war, bleibt es
    const terms: Omit<Choice, 'seed'> = { winner, length: length === 'off' ? 'short' : length === 'mixed' ? someLength() : length, start: r.distanceTo(g) / 2, arms: { roman: rs.fighting, german: gs.fighting }, ...plan }, make = (c: { seed: number; trial?: boolean }) => new Fight(R, G, th.world, gaze.clone(), Math.atan2(g.x - r.x, g.z - r.z), { ...terms, ...c });
    const fight = make({ seed: plan?.seed ?? direct(make, 14) }); plan = null; R.wear(rs.scars); G.wear(gs.scars); fight.update(0, 0); fight.update(0, 0);
    if (close) { home.at.copy(camera.position); home.target.copy(controls.target); const o = camera.position.clone().sub(controls.target); mode('fight'); cam.start(fight, Math.atan2(-o.z, o.x)); }
    const over = new Promise<void>((done) => { duel = { R, G, planted, fight, move, winner, near: close, t: 0, leave: 0, there: 0, skip: false, hidden: new Set(), done }; }); document.body.dataset.duel = 'on'; if (close) await dip(0, 0.3); await over; if (close) await dip(1, 0.22);
    const d = duel!; duel = null; delete document.body.dataset.duel; if (d.t < fight.hit + 1.2) field.stain(b); field.settle(move, d.t < fight.hit ? mine.arms : fight.spoils, d.t < fight.hit ? undefined : fight.keepsakes); field.soldier(move.to)!.blood.take((winner === 'roman' ? R : G).blood);
    R.root.visible = G.root.visible = false; for (const o of planted) o.removeFromParent(); field.duelists(null); th.sweep(); field.show(); if (!close) return; mode('board'); camera.position.copy(home.at); controls.target.copy(home.target); controls.update(); await dip(0, 0.35);
  }
  /** Ein Bild lang Kampf: die Männer, der Platz um sie herum, am Ende der Gang des Siegers auf sein Feld. */
  function clash(d: NonNullable<typeof duel>, dt: number, now: number) {
    const { fight, move, R, G } = d; d.t = th.step(fight, d.t, dt); const [r, g] = fight.where(d.t), mid = r.clone().add(g).multiplyScalar(0.5); gaze.lerp(mid, 1 - Math.exp(-dt * 3)); if (cam.on) cam.update(fight, d.t, dt, now);
    if (!d.leave && d.t > fight.length - 0.35) { d.leave = d.t; d.there = fight.march(field.goal(move.from, move.to), field.soldier(move.from)!.home, d.t); }
    if (d.leave) { const k = Math.min(1, (d.t - d.leave) / 1.1); (d.winner === 'roman' ? G : R).fade(1 - k); for (const x of th.world.props) if (!x.keep) { x.rest = true; x.p.y -= dt * 0.12; } } // der Tote und seine Waffen verschwinden, das Blut bleibt
    const w = d.winner === 'roman' ? r : g, back = field.makeRoom(d.leave ? [[w, w, 0.75]] : [0, 0.35, 0.7].map((s) => { const [a, b] = fight.where(d.t + s); return [a, b, 1.3]; }), dt, [move.from, move.captured!]);
    field.duelists([r, g], [!R.dead, !G.dead]); if (d.near) field.show((at, sq) => { if (sq === move.from || sq === move.captured) return false; const hide = blocks(at, camera.position, cam.aim, d.hidden.has(sq)); if (hide) d.hidden.add(sq); else d.hidden.delete(sq); return !hide; });
    if (d.skip || (d.leave && d.t > d.there + (back ? 0 : 0.6))) d.done();
  }
  /** Kurze Blende: 1 = Bild weg, 0 = Bild da. */
  function dip(to: number, s: number) { const from = 1 - to; return over(s, (k) => { $('dip').style.opacity = String(from + (to - from) * k); });
    function over(s: number, step: (k: number) => void) { return new Promise<void>((done) => { runs.push({ t: 0, s, step, done }); }); } }
  let runs: { t: number; s: number; step(k: number): void; done(): void }[] = [];

  // ---------- Kamera ----------
  let fit = 30, view: keyof typeof VIEWS = 'standard', flight = false;
  function mode(m: 'board' | 'fight') {
    document.body.dataset.mode = m; cam.on = m === 'fight'; camera.fov = m === 'fight' ? FightCam.fov(camera.aspect) : 34; camera.updateProjectionMatrix();
    controls.minDistance = m === 'fight' ? 2.2 : 0.25 * fit; controls.maxDistance = m === 'fight' ? 22 : 1.25 * fit; controls.minPolarAngle = m === 'fight' ? 0.25 : 0; controls.maxPolarAngle = m === 'fight' ? 1.52 : 1.3;
  }
  function size() {
    renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; const h = Math.tan(THREE.MathUtils.degToRad(17)), was = fit; fit = Math.max(8.3 / (h * camera.aspect), 8.6 / h);
    mode(cam.on ? 'fight' : 'board'); if (cam.on) home.at.multiplyScalar(fit / was); else camera.position.multiplyScalar(fit / was); controls.update();
  }
  async function show(name: keyof typeof VIEWS) {
    if (flight || cam.on) return; view = name; $('above').setAttribute('aria-pressed', String(name === 'above')); const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), to = VIEWS[name], turn = Math.atan2(Math.sin(to.turn - from.theta), Math.cos(to.turn - from.theta));
    flight = true; controls.enabled = false; await new Promise<void>((done) => { runs.push({ t: 0, s: 0.8, done, step: (k) => { const e = smooth(0, 1, k); camera.position.setFromSphericalCoords(THREE.MathUtils.lerp(from.radius, fit, e), THREE.MathUtils.lerp(from.phi, to.polar, e), from.theta + turn * e).add(controls.target); camera.lookAt(controls.target); } }); }); controls.enabled = true; flight = false; controls.update();
  }

  // ---------- Bild für Bild ----------
  let clock = 0;
  function frame(dt: number, now: number, draw = true, ahead = false) {
    if (skipping && !ahead) { for (let k = 0; k < 7; k++) frame(Math.max(dt, 1 / 40), now, false, true); dt = 0; }
    clock += dt; const list = runs; runs = []; for (const x of list) { x.t += dt; const k = Math.min(1, x.t / x.s); x.step(k); if (k < 1) runs.push(x); else x.done(); }
    if (duel) clash(duel, dt, now); else { th.debris(dt); field.makeRoom(null, dt, []); if (shot && cam.on) { cam.update(shot, 0, dt, now); field.show((at) => at.distanceTo(shot!.R.pos) < 0.4 || at.distanceTo(shot!.G.pos) < 0.4 || !blocks(at, camera.position, cam.aim, false)); } } if (!cam.on && !flight) controls.update();
    field.tick(clock, dt, gaze); const eye = camera.position.clone().sub(controls.target), steep = eye.y / eye.length(); stage.seen(eye.length(), steep); field.discs(steep); stage.tick(clock); if (!ahead) th.ambient(clock, dt);
    if (cam.on) stage.focus(V(cam.aim.x, 0, cam.aim.z), shot ? 6.5 : 4.2); else stage.focus(V(), HALF + 3.4);
    if (draw) renderer.render(scene, camera);
  }

  // ---------- Anzeige ----------
  function tell() {
    const pos = current(), s = status(pos), winner = pos.turn === 'w' ? 'Die Germanen siegen' : 'Rom siegt';
    if (!busy || over()) $('status').textContent = { play: 'Dein Zug', check: 'Schach! Dein Zug', checkmate: `Schachmatt. ${winner}.`, stalemate: 'Patt. Unentschieden.' }[s]; else $('status').textContent = pos.turn === 'w' ? 'Rom zieht …' : inCheck(pos) ? 'Schach! Die Germanen überlegen …' : 'Die Germanen überlegen …';
    $('again').hidden = !over(); $<HTMLButtonElement>('undo').disabled = busy || history.length === 1; $<HTMLButtonElement>('new').disabled = busy;
    const w = history.slice(1).map((h) => h.san), rows: string[] = []; for (let i = 0; i < w.length; i += 2) rows.push(`${i / 2 + 1}. ${w[i]} ${w[i + 1] ?? ''}`); $('moves').textContent = rows.join('   ') || 'Noch keine Züge';
  }
  function setLength(l: Length) { length = l; remember.set('kämpfe', l); for (const b of document.querySelectorAll<HTMLButtonElement>('[data-len]')) b.setAttribute('aria-pressed', String(b.dataset.len === l)); }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-len]')) b.onclick = () => setLength(b.dataset.len as Length); setLength(length);
  function setNear(n: boolean) { near = n; if (n) void th.fetchHeroes(); remember.set('kamera', n ? 'near' : 'field'); for (const b of document.querySelectorAll<HTMLButtonElement>('[data-cam]')) b.setAttribute('aria-pressed', String((b.dataset.cam === 'near') === n)); }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-cam]')) b.onclick = () => setNear(b.dataset.cam === 'near'); setNear(near);
  $('skip').onclick = () => { if (duel) duel.skip = true; else if (acting) skipping = true; }; $('undo').onclick = undo; $('new').onclick = $('again').onclick = () => { open(false); newGame(); };
  $('above').onclick = () => void show(view === 'above' ? 'standard' : 'above');
  const open = (o: boolean) => { $('panel').hidden = !o; $('more').setAttribute('aria-expanded', String(o)); }; $('more').onclick = () => open(!!$('panel').hidden);
  $('mute').onclick = () => { sound.wake(); sound.on = !sound.on; $('mute').textContent = sound.on ? 'Ton aus' : 'Ton an'; }; addEventListener('pointerdown', () => sound.wake(), { once: true });
  // Tipp oder Wischen? Entschieden wird beim Loslassen. Ein zweiter Finger macht nie einen Tipp daraus.
  let down: { x: number; y: number } | null = null; const el = renderer.domElement, ray = new THREE.Raycaster();
  const at = (x: number, y: number) => { ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera); return field.pick(ray.ray, useful); };
  let touched = 0; el.addEventListener('pointerdown', (e) => { touched = Infinity; down = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; });
  el.addEventListener('pointerup', (e) => { touched = performance.now(); if (down && !duel && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10) { open(false); void tap(at(e.clientX, e.clientY)); } down = null; }); el.addEventListener('pointercancel', () => { touched = performance.now(); down = null; });

  let fresh = false; addEventListener('resize', () => { if (still) size(); else fresh = true; }); controls.target.set(0, 0, 0); camera.position.setFromSphericalCoords(fit, VIEWS.standard.polar, 0); size(); newGame(new URLSearchParams(location.search).get('fen') ?? START); // ?fen=… beginnt mit einer bestimmten Stellung, zum Prüfen
  if (still) {
    renderer.setPixelRatio(devicePixelRatio); size(); let now = 0; const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
    Object.assign(window, { field, th, camera, controls, center, legalMoves, state: () => ({ busy, acting, duel: duel && { t: duel.t, length: duel.fight.length, hit: duel.fight.hit, story: duel.fight.story.join(' ') }, pos: current(), moves: history.map((h) => h.san), over: over() }), tap, at, undo, newGame, setLength, setNear, view: show, size, skip: () => { if (duel) duel.skip = true; else if (acting) skipping = true; }, force: (n: string | null) => { field.hand.next = n; }, script: (c: Partial<Choice>) => { plan = c; },
      async run(s: number, h = 1 / 30, until?: () => boolean) { for (let k = 0; k * h < s; k++) { now += h * 1000; frame(h, now, false); await breathe(); if (until?.()) break; } }, draw: () => frame(0, now, true), info: () => ({ ...renderer.info.render, ...renderer.info.memory }), cost(n: number) { const a = performance.now(); for (let k = 0; k < n; k++) { now += 16; frame(1 / 60, now, false); } return (performance.now() - a) / n; }, ready: true });
    $('load').classList.add('away'); return;
  }
  th.setRatio(th.ratio); size(); $('load').classList.add('away'); let before = performance.now(), odd = 0; document.addEventListener('visibilitychange', () => { before = performance.now(); });
  renderer.setAnimationLoop((now) => {
    if (document.hidden) { before = now; return; } const calm = !busy && !flight && !runs.length && now - touched > 1500; if (calm && !fresh && odd++ & 1) return; // wenn nichts geschieht, reicht das halbe Tempo: schont Akku und Wärme
    const dt = Math.min(0.05, (now - before) / 1000); before = now; if (!calm) th.govern(dt, 60, size); if (fresh) { fresh = false; size(); } frame(dt, now); if (!calm) { if (th.rate) $('fps').textContent = `${Math.round(th.rate)} Bilder/s · Schärfe ${th.ratio.toFixed(1)}`; }
  });
}
start().catch((e) => { console.error(e); $('fail').textContent = 'Das hat nicht geladen: ' + (e?.message ?? e); });
