// Probeseite: ein Kampf nach dem anderen, ohne Schach. Zum Anschauen und Prüfen der Kämpfe.
import * as THREE from 'three';
import { Fight, type Choice } from './fight.ts';
import { FightCam } from './fightcam.ts';
import { makeRanks } from './ranks.ts';
import { sound } from './sound.ts';
import type { Side } from './soldier.ts';
import { SQ } from './stage.ts';
import { openTheater } from './theater.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, still = location.search.includes('still');
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

async function start() {
  const th = await openTheater($('view'), (k) => { $('bar').style.transform = `scaleX(${k})`; }, still, false), { renderer, stage, scene, R, G, camera, controls, cam } = th;
  const ranks = makeRanks(th.models); scene.add(ranks.group);
  let fight!: Fight, t = 0, winner: Side | 'any' = 'any', count = 0, last = -1;
  const mid = () => R.pos.clone().add(G.pos).multiplyScalar(0.5).setY(0.98);
  function begin(c?: Partial<Choice> & { square?: [number, number] }) {
    th.sweep(); R.reset(); G.reset(); if (count++) stage.board.blood.dry();
    // ein Schlagzug: von einem Feld schräg auf das nächste
    let sx = c?.square?.[0] ?? 1 + Math.floor(Math.random() * 5); if (sx === last) sx = (sx + 2) % 6; last = sx; const sz = c?.square?.[1] ?? 3, side = c?.seed !== undefined || Math.random() < 0.5 ? 1 : -1;
    ranks.absent('roman', sx + (side > 0 ? 1 : 0)); ranks.absent('german', sx + (side > 0 ? 0 : 1));
    fight = new Fight(R, G, th.world, V((sx - 3) * SQ, 0, (sz - 3) * SQ), Math.PI + (side * Math.PI) / 4, { seed: Math.random(), ...c, winner: c?.winner ?? (winner === 'any' ? (Math.random() < 0.5 ? 'roman' : 'german') : winner) });
    t = 0; fight.update(0, 0); fight.update(0, 0);
  }
  function advance(dt: number) {
    t = th.step(fight, t, dt);
    // Körper verschwindet, das Blut bleibt
    const loser = fight.choice.winner === 'roman' ? G : R, gone = 1 - Math.min(1, Math.max(0, (t - fight.length - 3.2) / 1.6)); if (gone < 1) loser.fade(gone);
  }
  function size() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = FightCam.fov(camera.aspect); camera.updateProjectionMatrix(); }
  let fresh = false; addEventListener('resize', () => { if (still) size(); else fresh = true; }); size();

  if (still) {
    renderer.setPixelRatio(devicePixelRatio);
    Object.assign(window, {
      play(w: Side, opt: Partial<Choice>, seed: number, to: number, keep = false) { if (!keep) stage.board.blood.wipe(); begin({ winner: w, ...opt, seed, square: [3, 3] }); let s = 0; while (t < to && s++ < to * 240) advance(1 / 60); return { t, length: fight.length, hit: fight.hit, story: fight.story.join(' ') }; },
      shot(_k: string, to: number, c: number[]) { let s = 0; while (t < to && s++ < 6000) advance(1 / 60); const m = mid(), a = fight.axis + c[0]; camera.fov = c[4] ?? 30; camera.updateProjectionMatrix(); camera.position.set(m.x + Math.cos(a) * c[1], c[2], m.z - Math.sin(a) * c[1]); camera.lookAt(m.x, c[3] ?? 0.95, m.z); stage.focus(V(m.x, 0, m.z), 4.2); stage.tick(t); ranks.tick(t, 0, m, true); ranks.clear(camera.position, m); renderer.render(scene, camera); },
      errors() { const out: string[] = [], was = [0, 0]; for (let s = 0; s < 2400 && t < fight.length; s++) { advance(1 / 60); [R, G].forEach((F, n) => { const l = F.tracks.get('lock', t); if (l > 0.97 && F.target && was[n] <= 0.97) out.push(`${n ? 'G' : 'R'} ${t.toFixed(2)} ${F.weapon} Fehler ${(F.contact().distanceTo(F.target(F.tracks.get('u', t), F.tracks.get('v', t), F.tracks.get('depth', t))) * 100).toFixed(1)}cm Abstand ${R.pos.distanceTo(G.pos).toFixed(2)}`); was[n] = l; }); } return out; },
      info: () => ({ ...renderer.info.render, ...renderer.info.memory, t, length: fight.length }), cost: () => { const a = performance.now(); let n = 0; while (n++ < 400) { advance(1 / 60); ranks.tick(t, 1 / 60, mid()); } return (performance.now() - a) / 400; }, dbg: () => ({ R, G, fight, scene, camera, renderer }), ready: true,
    });
    begin({ winner: 'roman', seed: 0.5, square: [3, 3] }); return;
  }

  begin(); cam.start(fight); th.setRatio(th.ratio); size(); $('load').classList.add('away'); $('ui').hidden = false;
  $('next').onclick = () => { sound.wake(); begin(); };
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-win]')) b.onclick = () => { sound.wake(); winner = b.dataset.win as typeof winner; document.querySelectorAll('[data-win]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); begin(); };
  $('more').onclick = () => { const o = $('panel').hidden; $('panel').hidden = !o; $('more').setAttribute('aria-expanded', String(o)); };
  $('wipe').onclick = () => { stage.board.blood.wipe(); count = 0; };
  $('mute').onclick = () => { sound.wake(); sound.on = !sound.on; $('mute').textContent = sound.on ? 'Ton aus' : 'Ton an'; }; addEventListener('pointerdown', () => sound.wake(), { once: true });
  let before = performance.now(); document.addEventListener('visibilitychange', () => { before = performance.now(); });
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - before) / 1000); before = now; if (document.hidden) return; th.govern(dt, 60, size); if (fresh) { fresh = false; size(); } advance(dt); cam.update(fight, t, dt, now);
    stage.focus(V(cam.aim.x, 0, cam.aim.z), 4.2); stage.seen(camera.position.distanceTo(cam.aim), 0); stage.tick(now / 1000); ranks.tick(now / 1000, dt, mid()); ranks.clear(camera.position, cam.aim); renderer.render(scene, camera);
    if (t > fight.length + 5.2) begin();
    if (th.rate) $('fps').textContent = `${Math.round(th.rate)} Bilder/s · Schärfe ${th.ratio.toFixed(1)}`;
  });
}
start().catch((e) => { console.error(e); $('fail').textContent = 'Das hat nicht geladen: ' + (e?.message ?? e); });
