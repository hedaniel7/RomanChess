// Die beiden Reihen auf der Probeseite: Männer, die dem Kampf zuschauen.
import * as THREE from 'three';
import { SQ } from './stage.ts';
import { Soldier, type Models, type Side } from './soldier.ts';

export function makeRanks(m: Models) {
  const group = new THREE.Group(), all: { s: Soldier; col: number; gone: boolean; hide: boolean }[] = []; let turn = 0;
  for (const kind of ['roman', 'german'] as const) for (let c = 0; c < 8; c++) { const seed = (c * 7.31 + (kind === 'roman' ? 0 : 3.7)) % 10, s = new Soldier(m, kind === 'roman' ? 'legionary' : 'warrior', seed); s.stand(new THREE.Vector3((c - 3.5) * SQ, 0, (kind === 'roman' ? 2.5 : -2.5) * SQ + Math.sin(seed * 5) * 0.06)); group.add(s.group); all.push({ s, col: c, gone: false, hide: false }); }
  return {
    group,
    /** Pro Bild nur ein paar Männer neu rechnen, das genügt für ruhiges Stehen. */
    tick(t: number, dt: number, focus: THREE.Vector3, every = false) { const n = every ? all.length : 6; for (let k = 0; k < n; k++) all[turn++ % all.length].s.update(t, every ? 1 : (dt * all.length) / n, focus); },
    clear(eye: THREE.Vector3, focus: THREE.Vector3) { for (const o of all) { o.hide = blocks(o.s.group.position, eye, focus, o.hide); o.s.group.visible = !o.gone && !o.hide; } },
    /** Wer gerade kämpft, fehlt in der Reihe. */
    absent(kind: Side, col: number) { for (const o of all) if (o.s.kind === kind) o.gone = o.col === col; },
  };
}
/** Verstellt jemand an dieser Stelle die Sicht auf den Kampf? */
export function blocks(at: THREE.Vector3, eye: THREE.Vector3, focus: THREE.Vector3, was = false) {
  const d = focus.clone().sub(eye).setY(0), L = d.length(); d.divideScalar(L || 1); const r = at.clone().sub(eye).setY(0), a = r.dot(d), side = Math.abs(r.x * d.z - r.z * d.x), sight = eye.y + (0.7 - eye.y) * (a / L); // Höhe der Blicklinie zu den Beinen der Kämpfer
  return (a > 0 && a < L - 1.3 && sight < 2.0 && side < 0.75 + (was ? 0.12 : 0) + 1.25 * (a / L)) || r.length() < 1.3;
}
