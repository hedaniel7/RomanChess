// Ein Mann in der Reihe: leichte Fassung, die steht, atmet, schaut, geht, einmal zusticht und fallen kann.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { bloodSkin, type BloodSkin } from './blood.ts';
import { stride, type Gait } from './gait.ts';
import { gear, type Mats } from './gear.ts';
import { clamp, Man, newPose, smooth, type Clips } from './man.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), ID = new THREE.Quaternion();
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export type Side = 'roman' | 'german';
export interface Models { files: Record<Side, THREE.Group>; gear: Record<Side, { shield: THREE.Group; spear: THREE.Group }>; clips: Clips }
export function models(files: Record<Side, THREE.Group>, m: Mats, clips: Clips): Models { return { files, clips, gear: { roman: { shield: gear.scutum(m), spear: gear.pilum(m, 'whole') }, german: { shield: gear.hex(m), spear: gear.spear(m, 'whole') } } }; }

export class Soldier {
  readonly man: Man; readonly group: THREE.Group; readonly shield: THREE.Object3D; readonly spear: THREE.Object3D; readonly blood: BloodSkin; readonly seed: number; readonly home: number;
  heading: number; private look = 0; private pose = newPose(); private goal: { to: THREE.Vector3; speed: number; done: () => void } | null = null; private walk = 0; private phase = 0; private speed = 0; private strike = -1; private fall: { t: number; name: string } | null = null; private clips: Clips; static gait: Partial<Record<Side, Gait>> = {};
  constructor(m: Models, kind: Side, seed: number) {
    const s = clone(m.files[kind]) as THREE.Group; s.traverse((o) => { const k = o as THREE.SkinnedMesh; if (k.isSkinnedMesh) k.material = (k.material as THREE.MeshStandardMaterial).clone(); });
    this.man = new Man({ scene: s }, kind); this.group = this.man.group; this.clips = m.clips; this.seed = seed; this.shield = m.gear[kind].shield.clone(); this.spear = m.gear[kind].spear.clone(); this.group.add(this.shield, this.spear);
    const size = 0.955 + ((seed * 1.37) % 1) * 0.075, tone = 0.86 + ((seed * 2.71) % 1) * 0.2, mat = this.man.mesh.material as THREE.MeshStandardMaterial; this.group.scale.setScalar(size); mat.color.setRGB(tone, tone * 0.985, tone * 0.96); this.blood = bloodSkin(mat);
    this.home = (kind === 'roman' ? Math.PI : 0) + Math.sin(seed * 11) * 0.06; this.heading = this.home;
  }
  get kind() { return this.man.kind; }
  get still() { return !this.goal && this.walk < 0.01 && this.strike < 0 && !this.fall; }
  /** Wieder lebendig und vollständig auf ein Feld stellen. */
  stand(at: THREE.Vector3) { this.group.add(this.shield, this.spear); this.shield.scale.setScalar(1); this.spear.scale.setScalar(1); this.group.position.copy(at); this.heading = this.home; this.goal = null; this.fall = null; this.strike = -1; this.walk = this.speed = 0; this.man.forget(); this.blood.reset(); this.blood.fade.value = 1; this.group.visible = true; }
  go(to: THREE.Vector3, speed = 1.9): Promise<void> { return new Promise((done) => { this.goal = { to: to.clone(), speed, done }; }); }
  face(at: THREE.Vector3) { this.heading += turnTo(this.heading, Math.atan2(at.x - this.group.position.x, at.z - this.group.position.z)); }
  thrust() { this.strike = 0; }
  /** Tödlich getroffen. `side` = Ort der Wunde am Körper (Ruhelage). */
  die(name: string, wound: THREE.Vector3) { this.fall = { t: 0, name }; this.blood.add(wound, 0.13, 0.2); }
  point(bone: string, rest: THREE.Vector3) { return this.man.point(bone, rest).applyMatrix4(this.group.matrixWorld); }
  update(t: number, dt: number, focus: THREE.Vector3) {
    const { man, pose: p, seed } = this, rom = man.kind === 'roman', at = this.group.position, sway = Math.sin(t * 0.55 + seed * 3), br = Math.sin(t * 1.9 + seed * 5), tense = rom ? 0.02 : 0.05 + 0.02 * Math.sin(seed * 9);
    // Gehen: hinschauen, losgehen, am Ziel wieder in Reih und Glied
    if (this.goal) { const g = this.goal, d = g.to.clone().sub(at).setY(0), L = d.length(); this.heading += turnTo(this.heading, L > 0.15 ? Math.atan2(d.x, d.z) : this.home) * (1 - Math.exp(-dt * 9)); this.speed += (Math.min(g.speed, 0.35 + L * 3.2) - this.speed) * (1 - Math.exp(-dt * 8)); const s = Math.min(L, this.speed * dt); if (L > 1e-3) at.addScaledVector(d, s / L); if (L - s < 0.02) { at.copy(g.to); this.goal = null; g.done(); } }
    else { this.speed *= Math.exp(-dt * 10); if (this.strike < 0) this.heading += turnTo(this.heading, this.home) * (1 - Math.exp(-dt * 5)); }
    this.walk += ((this.goal ? 1 : 0) - this.walk) * (1 - Math.exp(-dt * 9)); const w = this.walk; const gait = Soldier.gait[man.kind]; if (gait) this.phase += (this.speed * dt) / gait.span;
    this.group.rotation.y = this.heading; const d = focus.clone().sub(at), dir = Math.atan2(d.x, d.z), want = clamp(turnTo(this.heading, dir), -1, 1); this.look += (want - this.look) * (1 - Math.exp(-Math.max(dt, 0.001) * 3));
    if (this.fall) { const f = this.fall; f.t += dt; const S: Record<string, [number, number, number]> = { deathA: [1.62, 4.55, 1.25], deathD: [0.5, 2.15, 1], deathSpin: [0.62, 3.2, 1.2] }, [f0, f1, sp] = S[f.name] ?? S.deathD; man.solve(p, dt); man.clip(this.clips, f.name, Math.min(f1, f0 + f.t * sp), smooth(0, 0.3, f.t), V(), ID.clone()); let low = 0; for (const b of ['handL', 'handR', 'loL', 'loR', 'caL', 'caR', 'foL', 'foR', 'head', 'spine3', 'pelvis', 'spine1']) { const r = b === 'head' ? 0.13 : b.startsWith('spine') || b === 'pelvis' ? 0.135 : b.startsWith('fo') || b.startsWith('hand') ? 0.045 : 0.065; low = Math.min(low, man.pos[man.i[b]].y - r); } if (low < 0) for (const q of man.pos) q.y -= low; man.finish([0.3, 0.3], dt); this.blood.step(dt); return; }
    const ank = man.rest[man.i.foL].y; p.foot[0].set(0.13, ank, 0.12 + 0.03 * Math.sin(seed)); p.foot[1].set(-0.14, ank, -0.10); p.footQ[0].copy(E(0, 0.12, 0)); p.footQ[1].copy(E(0, -0.45, 0)); p.toe = [0, 0]; let hip = man.rest[0].y - 0.02 - tense + br * 0.003; if (gait && w > 0.01) hip += (stride(gait, this.phase, w, p) - hip) * w;
    let hit = 0; if (this.strike >= 0) { this.strike += dt; const s = this.strike; hit = s < 0.28 ? -smooth(0, 0.28, s) * 0.5 : s < 0.42 ? -0.5 + 1.5 * smooth(0.28, 0.42, s) : 1 - smooth(0.55, 1.0, s); if (s > 1.0) this.strike = -1; } const k = Math.max(0, hit), level = this.strike >= 0 ? smooth(0, 0.22, this.strike) * (1 - smooth(0.62, 1.0, this.strike)) : 0;
    p.hip.set(sway * 0.018 * (1 - w), hip - k * 0.05, 0.01 + k * 0.10); p.hipQ.copy(E(0.02 + w * 0.03, -0.08 * (1 - w) + hit * 0.25, sway * 0.02 * (1 - w))); p.chestQ.copy(E(0.03 + br * 0.012 + tense * 0.8 + w * 0.04 + k * 0.25, this.look * 0.18 - 0.05 + hit * 0.5, -sway * 0.02)); p.headQ.copy(E(0.05, this.look * (1 - w * 0.6), 0.02 * Math.sin(seed * 4)));
    const L = p.hold[0], R = p.hold[1]; R.grip = L.grip = 1; L.elbow.set(0.9, -0.8, -0.2); R.elbow.set(-0.5, -0.5, -1); const sq = rom ? E(0.02 + br * 0.008, 0, 0) : E(0.05, 0.12 + 0.1 * Math.sin(seed * 6), 0.12 + br * 0.01), bob = w * 0.02 * Math.sin(this.phase * Math.PI * 4);
    L.at.set(rom ? 0.10 : 0.17, (rom ? 0.90 : 0.98) + br * 0.005 + bob + w * 0.05, (rom ? 0.38 : 0.34) + k * 0.05); L.dir.set(-1, 0, 0).applyQuaternion(sq); R.at.set(-0.42, 1.10 + br * 0.005 + (rom ? 0 : 0.06) + bob, 0.13); R.dir.set(-0.03 + sway * 0.012, 1, (rom ? 0.04 : 0.10) + 0.05 * Math.sin(seed * 8));
    if (level > 0) { R.at.lerp(V(-0.30 + k * 0.10, 1.12 + k * 0.08, 0.02 + hit * 0.50), level); R.dir.lerp(V(0.08, 0.02, 1), level).normalize(); }
    man.solve(p, dt).finish([1, 1], dt); const a = V(), q = new THREE.Quaternion(); if (this.shield.parent === this.group) { man.held(0, false, a, q); this.shield.position.copy(a); this.shield.quaternion.copy(sq); } if (this.spear.parent === this.group) { man.held(1, false, a, q); this.spear.position.copy(a); if (level > 0) this.spear.quaternion.setFromUnitVectors(V(0, 1, 0), R.dir); else this.spear.quaternion.copy(q); }
  }
}
