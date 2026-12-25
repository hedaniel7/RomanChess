// Was im Schild steckt, bleibt: abgebrochene Speere und Pfeile gehören bis zum Ende der Partie zum Schild seines Trägers.
import * as THREE from 'three';
import { gear, type Mats } from './gear.ts';

export type ScarKind = 'pilum' | 'spear' | 'arrow' | 'snapped';
/** Lage im Schild: Spitze und Richtung. */
export interface Scar { kind: ScarKind; at: THREE.Vector3; q: THREE.Quaternion }
const MOST = 7, shapes = new Map<ScarKind, THREE.Group>(), UP = new THREE.Vector3(0, 1, 0);
const shape = (k: ScarKind, m: Mats) => { let g = shapes.get(k); if (!g) { g = k === 'arrow' ? gear.arrow(m) : k === 'snapped' ? gear.arrow(m, true) : gear.stub(m, k); shapes.set(k, g); } return g.clone(); };
/** Stelle in der Welt → Narbe im Raum des Schildes. */
export function scar(shield: THREE.Object3D, kind: ScarKind, tip: THREE.Vector3, dir: THREE.Vector3): Scar { shield.updateWorldMatrix(true, false); const q = shield.getWorldQuaternion(new THREE.Quaternion()).invert(); return { kind, at: shield.worldToLocal(tip.clone()), q: q.multiply(new THREE.Quaternion().setFromUnitVectors(UP, dir)) }; }
/** Zeigt genau diese Narben am Schild. */
export function dress(shield: THREE.Object3D, scars: readonly Scar[], m: Mats) { for (const c of [...shield.children]) if (c.userData.scar) c.removeFromParent(); for (const s of scars.slice(-MOST)) { const g = shape(s.kind, m); g.userData.scar = true; g.position.copy(s.at); g.quaternion.copy(s.q); shield.add(g); } }
