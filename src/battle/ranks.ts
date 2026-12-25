// Die Reihen dahinter: leichte Fassungen der beiden Männer. Sie stehen, atmen, verlagern das Gewicht und schauen dem Kampf zu.
import * as THREE from 'three';
import { Man, newPose, type Pose } from './man.ts';
import { gear, type Mats } from './gear.ts';
import { SQ } from './stage.ts';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
interface One { man: Man; pose: Pose; seed: number; shield: THREE.Object3D; spear: THREE.Object3D; col: number; look: number; size: number; gone: boolean; hide: boolean }
export function makeRanks(files: { roman: THREE.Group; german: THREE.Group }, m: Mats) {
  const group = new THREE.Group(), all: One[] = []; let turn = 0;
  const src = { roman: { sh: gear.scutum(m), sp: gear.pilum(m, 'whole') }, german: { sh: gear.hex(m), sp: gear.spear(m, 'whole') } };
  for (const kind of ['roman', 'german'] as const) for (let c = 0; c < 8; c++) {
    const s = clone(files[kind]) as THREE.Group; s.traverse((o) => { const k = o as THREE.SkinnedMesh; if (k.isSkinnedMesh) k.material = (k.material as THREE.MeshStandardMaterial).clone(); });
    const man = new Man({ scene: s }, kind), shield = src[kind].sh.clone(), spear = src[kind].sp.clone(), seed = (c * 7.31 + (kind === 'roman' ? 0 : 3.7)) % 10; man.group.add(shield, spear);
    // kleine Unterschiede: Größe, Tuchton
    const size = 0.955 + ((seed * 1.37) % 1) * 0.075, tone = 0.86 + ((seed * 2.71) % 1) * 0.2; man.group.scale.setScalar(size); (man.mesh.material as THREE.MeshStandardMaterial).color.setRGB(tone, tone * 0.985, tone * 0.96);
    man.group.position.set((c - 3.5) * SQ, 0, (kind === 'roman' ? 2.5 : -2.5) * SQ + Math.sin(seed * 5) * 0.06); group.add(man.group);
    all.push({ man, pose: newPose(), seed, shield, spear, col: c, look: 0, size, gone: false, hide: false });
  }
  const place = (o: One, t: number, focus: THREE.Vector3) => {
    const { man, pose: p, seed } = o, rom = man.kind === 'roman', yaw = rom ? Math.PI : 0, sway = Math.sin(t * 0.55 + seed * 3), br = Math.sin(t * 1.9 + seed * 5), tense = rom ? 0.02 : 0.05 + 0.02 * Math.sin(seed * 9);
    man.group.rotation.y = yaw + Math.sin(seed * 11) * 0.06; const d = focus.clone().sub(man.group.position), want = Math.max(-1.0, Math.min(1.0, Math.atan2(Math.sin(Math.atan2(d.x, d.z) - man.group.rotation.y), Math.cos(Math.atan2(d.x, d.z) - man.group.rotation.y)))); o.look += (want - o.look) * 0.12;
    const ank = man.rest[man.i.foL].y; p.foot[0].set(0.13, ank, 0.12 + 0.03 * Math.sin(seed)); p.foot[1].set(-0.14, ank, -0.10); p.footQ[0].copy(E(0, 0.12, 0)); p.footQ[1].copy(E(0, -0.45, 0)); p.toe = [0, 0];
    p.hip.set(sway * 0.018, man.rest[0].y - 0.02 - tense + br * 0.003, 0.01); p.hipQ.copy(E(0.02, -0.08, sway * 0.02)); p.chestQ.copy(E(0.03 + br * 0.012 + tense * 0.8, o.look * 0.18 - 0.05, -sway * 0.02)); p.headQ.copy(E(0.05, o.look, 0.02 * Math.sin(seed * 4)));
    const L = p.hold[0], R = p.hold[1]; R.grip = L.grip = 1; L.elbow.set(0.9, -0.8, -0.2); R.elbow.set(-0.5, -0.5, -1); const sq = rom ? E(0.02 + br * 0.008, 0, 0) : E(0.05, 0.12 + 0.1 * Math.sin(seed * 6), 0.12 + br * 0.01);
    L.at.set(rom ? 0.10 : 0.17, (rom ? 0.90 : 0.98) + br * 0.005, rom ? 0.38 : 0.34); L.dir.set(-1, 0, 0).applyQuaternion(sq); R.at.set(-0.42, 1.10 + br * 0.005 + (rom ? 0 : 0.06), 0.13); R.dir.set(-0.03 + sway * 0.012, 1, (rom ? 0.04 : 0.10) + 0.05 * Math.sin(seed * 8)); 
    man.solve(p).finish([1, 1]); const a = V(), q = new THREE.Quaternion(); man.held(0, false, a, q); o.shield.position.copy(a); o.shield.quaternion.copy(sq); man.held(1, false, a, q); o.spear.position.copy(a); o.spear.quaternion.copy(q);
  };
  return {
    group,
    /** Pro Bild nur ein paar Männer neu rechnen, das genügt für ruhiges Stehen. */
    tick(t: number, focus: THREE.Vector3, every = false) { if (every) { for (const o of all) { for (let k = 0; k < 30; k++) o.look += 0; place(o, t, focus); } return; } for (let k = 0; k < 6; k++) place(all[turn++ % all.length], t, focus); },
    /** Wer die Sicht auf den Kampf verstellt, tritt aus dem Bild. */
    clear(eye: THREE.Vector3, focus: THREE.Vector3) {
      const d = focus.clone().sub(eye).setY(0), L = d.length(); d.divideScalar(L || 1);
      for (const o of all) { const r = o.man.group.position.clone().sub(eye).setY(0), a = r.dot(d), side = Math.abs(r.x * d.z - r.z * d.x), sight = eye.y + (0.7 - eye.y) * (a / L); // Höhe der Blicklinie zu den Beinen der Kämpfer
        const wide = 0.75 + (o.hide ? 0.12 : 0) + 1.25 * (a / L); o.hide = (a > 0 && a < L - 1.3 && sight < 2.0 && side < wide) || r.length() < 1.3; o.man.group.visible = !o.gone && !o.hide; }
    },
    /** Wer gerade kämpft, fehlt in der Reihe. */
    absent(kind: 'roman' | 'german', col: number) { for (const o of all) if (o.man.kind === kind) { o.gone = o.col === col; o.man.group.visible = !o.gone; } },
  };
}
