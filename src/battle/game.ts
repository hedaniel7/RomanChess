// Das Schachspiel auf dem Schlachtfeld. Du führst Rom (Weiß), der Computer die Germanen (Schwarz).
// Regeln und Computergegner sind dieselben wie im bisherigen Spiel. Schlägt ein Bauer einen Bauern, wird gekämpft.
// Ablauf in Akten: ein Zug ist eine async-Funktion, die auf die Spieluhr wartet; gezeichnet wird in `frame`.
import * as THREE from 'three';
import { consider } from '../ai.ts';
import { START, colorOf, fromFen, inCheck, legalMoves, makeMove, san, status, type Move, type Position } from '../rules.ts';
import { center, Field } from './field.ts';
import { Fight, type Choice } from './fight.ts';
import { FightCam } from './fightcam.ts';
import { smooth } from './man.ts';
import { blocks } from './ranks.ts';
import type { Side } from './soldier.ts';
import { sound } from './sound.ts';
import { HALF } from './stage.ts';
import { openTheater } from './theater.ts';

const COMPUTER = 'b', DEPTH = 3; // Halbzüge, die der Computer vorausrechnet
const AFTER = 1.7; // so lange bleibt das Bild nach dem Ende eines Kampfes stehen
const VIEWS = { standard: { polar: 0.72, turn: 0 }, above: { polar: 0.02, turn: 0 } };
type Length = 'off' | NonNullable<Choice['length']>;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, still = location.search.includes('still');
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const remember = { get(k: string) { try { return localStorage.getItem(k); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* dann eben nur für diesen Besuch */ } } };

async function start() {
  const th = await openTheater($('view'), (k) => { $('bar').style.transform = `scaleX(${k})`; }, still), { renderer, stage, scene, R, G, camera, controls, cam } = th;
  const field = new Field(th); R.root.visible = G.root.visible = false;

  // ---------- Partie ----------
  let history: { pos: Position; san: string }[] = [], selected: number | null = null, busy = false;
  const current = () => history[history.length - 1].pos, over = () => { const s = status(current()); return s === 'checkmate' || s === 'stalemate'; };
  function newGame(fen = START) { if (busy) return; history = [{ pos: fromFen(fen), san: '' }]; stage.board.blood.wipe(); th.sweep(); refresh(); }
  /** Nimmt den eigenen letzten Zug zurück, samt der Antwort des Computers. Das Blut bleibt. */
  function undo() { if (busy || history.length === 1) return; history.pop(); if (current().turn === COMPUTER && history.length > 1) history.pop(); refresh(); }
  function refresh() { selected = null; field.select(null, []); field.arrange(current()); tell(); }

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
    field.select(null, []); const pos = current(), next = { pos: makeMove(pos, move), san: san(pos, move) }; gaze.copy(center(move.to));
    const men = field.soldier(move.from) && move.captured !== undefined && field.soldier(move.captured); if (men && length !== 'off') await battle(move, colorOf(pos.board[move.from]!) === 'w' ? 'roman' : 'german'); else await field.play(move);
    history.push(next); refresh();
  }

  // ---------- Kampf ----------
  let length = (remember.get('kampf') ?? 'short') as Length, duel: { fight: Fight; t: number; skip: boolean; hidden: Set<number>; from: number; to: number; done(): void } | null = null;
  const gaze = V(), home = { at: V(), target: V() };
  async function battle(move: Move, winner: Side) {
    const a = center(move.from), b = center(move.captured!), r = winner === 'roman' ? a : b, g = winner === 'roman' ? b : a, mid = a.clone().add(b).multiplyScalar(0.5);
    await dip(1, 0.22);
    th.sweep(); stage.board.blood.dry(); R.reset(); G.reset(); field.soldier(move.from)!.group.visible = field.soldier(move.captured!)!.group.visible = false;
    R.blood.take(field.soldier(winner === 'roman' ? move.from : move.captured!)!.blood); G.blood.take(field.soldier(winner === 'german' ? move.from : move.captured!)!.blood); // wer schon blutig war, bleibt es
    const fight = new Fight(R, G, th.world, mid, Math.atan2(g.x - r.x, g.z - r.z), { winner, seed: Math.random(), length: length === 'off' ? 'short' : length }); fight.update(0, 0); fight.update(0, 0);
    home.at.copy(camera.position); home.target.copy(controls.target); const o = camera.position.clone().sub(controls.target); mode('fight'); cam.start(fight, Math.atan2(-o.z, o.x));
    const over = new Promise<void>((done) => { duel = { fight, t: 0, skip: false, hidden: new Set(), from: move.from, to: move.captured!, done }; }); await dip(0, 0.3); await over; await dip(1, 0.22);
    const d = duel!, killed = d.t > fight.length; duel = null; if (!killed) field.stain(b); const own = winner === 'roman' ? R : G; field.settle(move); field.soldier(move.to)?.blood.take(own.blood);
    R.root.visible = G.root.visible = false; th.sweep(); field.show(); mode('board'); camera.position.copy(home.at); controls.target.copy(home.target); controls.update(); await dip(0, 0.35);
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
    mode(duel ? 'fight' : 'board'); if (duel) home.at.multiplyScalar(fit / was); else camera.position.multiplyScalar(fit / was); controls.update();
  }
  async function show(name: keyof typeof VIEWS) {
    if (flight || duel) return; view = name; $('above').setAttribute('aria-pressed', String(name === 'above')); const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), to = VIEWS[name], turn = Math.atan2(Math.sin(to.turn - from.theta), Math.cos(to.turn - from.theta));
    flight = true; controls.enabled = false; await new Promise<void>((done) => { runs.push({ t: 0, s: 0.8, done, step: (k) => { const e = smooth(0, 1, k); camera.position.setFromSphericalCoords(THREE.MathUtils.lerp(from.radius, fit, e), THREE.MathUtils.lerp(from.phi, to.polar, e), from.theta + turn * e).add(controls.target); camera.lookAt(controls.target); } }); }); controls.enabled = true; flight = false; controls.update();
  }

  // ---------- Bild für Bild ----------
  let clock = 0;
  function frame(dt: number, now: number, draw = true) {
    clock += dt; const list = runs; runs = []; for (const x of list) { x.t += dt; const k = Math.min(1, x.t / x.s); x.step(k); if (k < 1) runs.push(x); else x.done(); }
    if (duel) {
      const d = duel; d.t = th.step(d.fight, d.t, dt); if (cam.on) cam.update(d.fight, d.t, dt, now); gaze.copy(cam.aim);
      const f = V(Math.sin(d.fight.axis), 0, Math.cos(d.fight.axis)), c = d.fight.center;
      field.show((at, sq) => { if (sq === d.from || sq === d.to) return false; const o = at.clone().sub(c), along = o.dot(f), side = Math.abs(o.x * f.z - o.z * f.x), was = d.hidden.has(sq), hide = o.length() < 2.3 || (Math.abs(along) < 3.6 && side < 1.2) || blocks(at, camera.position, cam.aim, was); if (hide) d.hidden.add(sq); else d.hidden.delete(sq); return !hide; });
      if (d.skip || d.t > d.fight.length + AFTER) d.done();
    } else { th.debris(dt); if (!flight) controls.update(); }
    field.tick(clock, dt, gaze); const eye = camera.position.clone().sub(controls.target), steep = eye.y / eye.length(); stage.seen(eye.length(), steep); field.discs(steep); stage.tick(clock);
    if (duel) stage.focus(V(cam.aim.x, 0, cam.aim.z), 4.2); else stage.focus(V(), HALF + 3.4);
    if (draw) renderer.render(scene, camera);
  }

  // ---------- Anzeige ----------
  function tell() {
    const pos = current(), s = status(pos), winner = pos.turn === 'w' ? 'Die Germanen siegen' : 'Rom siegt';
    if (!busy || over()) $('status').textContent = { play: 'Dein Zug', check: 'Schach! Dein Zug', checkmate: `Schachmatt. ${winner}.`, stalemate: 'Patt. Unentschieden.' }[s]; else $('status').textContent = pos.turn === 'w' ? 'Rom zieht …' : inCheck(pos) ? 'Schach! Die Germanen überlegen …' : 'Die Germanen überlegen …';
    $('again').hidden = !over(); $<HTMLButtonElement>('undo').disabled = busy || history.length === 1; $<HTMLButtonElement>('new').disabled = busy;
    const w = history.slice(1).map((h) => h.san), rows: string[] = []; for (let i = 0; i < w.length; i += 2) rows.push(`${i / 2 + 1}. ${w[i]} ${w[i + 1] ?? ''}`); $('moves').textContent = rows.join('   ') || 'Noch keine Züge';
  }
  function setLength(l: Length) { length = l; remember.set('kampf', l); for (const b of document.querySelectorAll<HTMLButtonElement>('[data-len]')) b.setAttribute('aria-pressed', String(b.dataset.len === l)); }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-len]')) b.onclick = () => setLength(b.dataset.len as Length); setLength(length);
  $('skip').onclick = () => { if (duel) duel.skip = true; }; $('undo').onclick = undo; $('new').onclick = $('again').onclick = () => { open(false); newGame(); };
  $('above').onclick = () => void show(view === 'above' ? 'standard' : 'above');
  const open = (o: boolean) => { $('panel').hidden = !o; $('more').setAttribute('aria-expanded', String(o)); }; $('more').onclick = () => open(!!$('panel').hidden);
  $('mute').onclick = () => { sound.wake(); sound.on = !sound.on; $('mute').textContent = sound.on ? 'Ton aus' : 'Ton an'; }; addEventListener('pointerdown', () => sound.wake(), { once: true });
  // Tipp oder Wischen? Entschieden wird beim Loslassen. Ein zweiter Finger macht nie einen Tipp daraus.
  let down: { x: number; y: number } | null = null; const el = renderer.domElement, ray = new THREE.Raycaster();
  const at = (x: number, y: number) => { ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera); return field.pick(ray.ray, useful); };
  let touched = 0; el.addEventListener('pointerdown', (e) => { touched = Infinity; down = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; });
  el.addEventListener('pointerup', (e) => { touched = performance.now(); if (down && !duel && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10) { open(false); void tap(at(e.clientX, e.clientY)); } down = null; }); el.addEventListener('pointercancel', () => { touched = performance.now(); down = null; });

  addEventListener('resize', size); controls.target.set(0, 0, 0); camera.position.setFromSphericalCoords(fit, VIEWS.standard.polar, 0); size(); newGame(new URLSearchParams(location.search).get('fen') ?? START); // ?fen=… beginnt mit einer bestimmten Stellung, zum Prüfen
  if (still) {
    renderer.setPixelRatio(devicePixelRatio); size(); let now = 0; const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
    Object.assign(window, { field, th, camera, controls, center, legalMoves, state: () => ({ busy, duel: duel && { t: duel.t, length: duel.fight.length, hit: duel.fight.hit, story: duel.fight.story.join(' ') }, pos: current(), moves: history.map((h) => h.san), over: over() }), tap, at, undo, newGame, setLength, view: show, size, skip: () => { if (duel) duel.skip = true; },
      async run(s: number, h = 1 / 30, until?: () => boolean) { for (let k = 0; k * h < s; k++) { now += h * 1000; frame(h, now, false); await breathe(); if (until?.()) break; } }, draw: () => frame(0, now, true), info: () => ({ ...renderer.info.render, ...renderer.info.memory }), cost(n: number) { const a = performance.now(); for (let k = 0; k < n; k++) { now += 16; frame(1 / 60, now, false); } return (performance.now() - a) / n; }, ready: true });
    $('load').classList.add('away'); return;
  }
  th.setRatio(th.ratio); size(); $('load').classList.add('away'); let before = performance.now(), odd = 0; document.addEventListener('visibilitychange', () => { before = performance.now(); });
  renderer.setAnimationLoop((now) => {
    if (document.hidden) { before = now; return; } const calm = !busy && !flight && !runs.length && now - touched > 1500; if (calm && odd++ & 1) return; // wenn nichts geschieht, reicht das halbe Tempo: schont Akku und Wärme
    const dt = Math.min(0.05, (now - before) / 1000); before = now; frame(dt, now); if (!calm) { th.govern(dt, 60, size); if (th.rate) $('fps').textContent = `${Math.round(th.rate)} Bilder/s · Schärfe ${th.ratio.toFixed(1)}`; }
  });
}
start().catch((e) => { console.error(e); $('fail').textContent = 'Das hat nicht geladen: ' + (e?.message ?? e); });
