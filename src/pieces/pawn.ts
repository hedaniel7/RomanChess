// Bauer. Rom: Legionär mit gewölbtem Scutum und Speer. Der Schild reicht vom Schienbein bis zur
// Schulter (gut 60 % der Figur), Kopf, Helm und Speerspitze ragen darüber. Er ist 0,9 Feld breit,
// damit die Bauernreihe fast wie eine geschlossene Schildmauer wirkt.
// Germanen: Krieger mit Rundschild, Fellumhang und schräg gehaltenem Speer.
// Han: Fußsoldat mit Ji (Hellebarde) und Doppelbogenschild, nach den Grabsoldaten von Yangling und
// Yangjiawan (2. Jh. v. Chr.). Noch nicht im Spiel, erst zur Ansicht.

import * as THREE from 'three';
import type { Color } from '../rules.ts';
import {
  BROWN, CINNABAR, DARK_BROWN, DARK_RED, FUR, GOLD, GREEN, HAIR, IRON, LACQUER, LAMELLAR, OCHRE, RED, SKIN, STEEL, WOOD,
  ball, base, box, cylinder, dome, lump, plate, ring, shell,
} from './parts.ts';

export function pawn(color: Color): THREE.Object3D {
  return color === 'w' ? legionary() : warrior();
}

function legionary(): THREE.Object3D {
  const spear = new THREE.Group().add(
    cylinder(WOOD, 0.016, 0.016, 0.95, 0, 0.6, 0),
    cylinder(GOLD, 0, 0.035, 0.11, 0, 1.13, 0, 6), // Spitze
  );
  spear.position.set(0.22, 0, 0.02);
  spear.rotation.x = -0.08; // leicht nach vorne geneigt

  return new THREE.Group().add(
    base(DARK_RED),
    box(SKIN, 0.05, 0.2, 0.06, -0.05, 0.18, 0), // Beine
    box(SKIN, 0.05, 0.2, 0.06, 0.05, 0.18, 0),
    cylinder(RED, 0.13, 0.16, 0.2, 0, 0.38, 0), // Tunika
    cylinder(GOLD, 0.14, 0.13, 0.22, 0, 0.59, 0), // Panzer
    box(SKIN, 0.05, 0.2, 0.06, 0.17, 0.58, 0), // Arm mit dem Speer
    ball(SKIN, 0.08, 0, 0.78, 0), // Kopf
    dome(GOLD, 0.088, 0, 0.79, 0), // Helm
    box(RED, 0.025, 0.06, 0.15, 0, 0.9, 0), // Helmbusch
    shell(RED, 0.53, 0.9, 0.58, 0, 0.42, -0.24), // Scutum: 0,9 breit, 0,58 hoch
    shell(GOLD, 0.54, 0.91, 0.035, 0, 0.71, -0.25), // goldener Rand oben und unten
    shell(GOLD, 0.54, 0.91, 0.035, 0, 0.13, -0.25),
    ball(GOLD, 0.06, 0, 0.42, -0.26), // Schildbuckel
    spear,
  );
}

function warrior(): THREE.Object3D {
  const shield = new THREE.Group().add(
    cylinder(OCHRE, 0.25, 0.25, 0.035, 0, 0, 0, 12),
    cylinder(IRON, 0.04, 0.06, 0.05, 0, 0.035, 0, 8), // Buckel
  );
  shield.position.set(-0.1, 0.42, -0.2);
  shield.rotation.set(-Math.PI / 2 + 0.2, 0, 0.25); // Fläche nach vorne, etwas schief

  const spear = new THREE.Group().add(
    cylinder(WOOD, 0.016, 0.016, 0.9, 0, 0.55, 0),
    cylinder(IRON, 0, 0.035, 0.12, 0, 1.06, 0, 6), // Spitze
  );
  spear.position.set(0.2, 0, 0.02);
  spear.rotation.set(-0.3, 0, -0.2); // schräg, nicht in Reih und Glied

  return new THREE.Group().add(
    base(DARK_BROWN),
    box(BROWN, 0.05, 0.2, 0.06, -0.05, 0.18, 0), // Hosen
    box(BROWN, 0.05, 0.2, 0.06, 0.05, 0.18, 0),
    cylinder(GREEN, 0.14, 0.17, 0.3, 0, 0.43, 0), // Kittel
    lump(FUR, 0.18, 0, 0.62, 0.02), // Fell über den Schultern
    ball(SKIN, 0.08, 0, 0.75, 0), // Kopf
    ball(HAIR, 0.085, 0, 0.78, 0.025),
    cylinder(HAIR, 0.045, 0.01, 0.1, 0, 0.69, -0.055, 6), // Bart
    shield,
    spear,
  );
}

// Schwarze, nach hinten ansteigende Kappe (wubian) über rotem Kopftuch, kurzer Lamellenpanzer mit
// Schulterstücken über rotem Rock, rote Wadenwickel. Eisenhelme gab es, aber die Vorbilder aus Yangling
// und Yangjiawan tragen Tuch und Kappe.
export function hanSoldier(): THREE.Object3D {
  const cap = plate(LACQUER, [[0.08, 0], [0.06, 0.03], [-0.08, 0.1], [-0.125, 0.08], [-0.095, -0.05], [-0.03, 0]],
    0.14, -0.07, 0.825, 0); // Umriss von der Seite, x zeigt nach vorne
  cap.rotation.y = Math.PI / 2;

  const soldier = new THREE.Group().add(
    base(LACQUER),
    ring(CINNABAR, 0.3, 0.008, 0, 0.08, 0), // roter Streifen wie auf Lackschalen
    cylinder(CINNABAR, 0.13, 0.175, 0.17, 0, 0.315, 0), // Rock
    ball(SKIN, 0.08, 0, 0.775, 0), // Kopf
    cylinder(CINNABAR, 0.083, 0.086, 0.036, 0, 0.805, 0), // Kopftuch
    cap,
    box(CINNABAR, 0.05, 0.05, 0.13, 0.19, 0.5, -0.03), // Unterarm mit dem Ji
    ball(SKIN, 0.036, 0.2, 0.5, -0.1),
  );
  for (const side of [-1, 1]) {
    const shoulder = cylinder(LAMELLAR, 0.05, 0.08, 0.16, side * 0.145, 0.605, 0, 7);
    shoulder.rotation.z = side * 0.4;
    soldier.add(
      box(CINNABAR, 0.055, 0.16, 0.06, side * 0.055, 0.17, 0), // Wadenwickel
      box(LACQUER, 0.06, 0.035, 0.11, side * 0.055, 0.097, -0.02), // Schuh
      shoulder,
    );
  }
  // Panzer aus vier Reihen Lamellen; jede Reihe steht unten über die nächste hinaus.
  for (let row = 0; row < 4; row++) {
    const y = 0.655 - row * 0.08;
    const edge = 0.145 + row * 0.01;
    soldier.add(
      cylinder(LAMELLAR, edge - 0.04, edge, 0.08, 0, y, 0),
      cylinder(LACQUER, edge, edge, 0.012, 0, y - 0.04, 0), // dunkle Unterkante trennt die Reihen
    );
  }
  const weapon = ji();
  weapon.position.set(0.2, 0, -0.1);
  const shield = doubleArcShield();
  shield.position.set(-0.08, 0.42, -0.23);
  shield.rotation.x = 0.15; // lehnt leicht an, so sieht man ihn auch von schräg oben
  return soldier.add(weapon, shield);
}

// Ji: Stoßklinge und Seitenklinge im rechten Winkel, von vorne gesehen wie das Zeichen 卜.
function ji(): THREE.Object3D {
  const side = cylinder(STEEL, 0, 0.026, 0.17, -0.085, 0.965, 0, 4);
  side.rotation.z = Math.PI / 2 - 0.12; // Spitze zeigt zur Seite und leicht nach oben
  return new THREE.Group().add(
    cylinder(WOOD, 0.015, 0.015, 0.87, 0, 0.515, 0, 6),
    cylinder(OCHRE, 0.024, 0.024, 0.05, 0, 0.935, 0, 6), // Bronzekappe, hält die Klinge am Schaft
    cylinder(STEEL, 0, 0.028, 0.25, 0, 1.075, 0, 4),
    side,
  );
}

// Doppelbogenschild: oben eine Spitze, runde Schultern, Taille, unten gerade; doppelt so hoch wie breit.
// Rot mit schwarzem Rand und schwarzen Rauten. In der Mitte geknickt, der Grat zeigt nach vorne.
function doubleArcShield(): THREE.Object3D {
  // Rechte Hälfte des Umrisses; x beginnt knapp unter 0, damit sich beide Hälften am Grat treffen.
  const outline: [number, number][] = [
    [-0.006, 0.24], [0.028, 0.23], [0.048, 0.192], [0.09, 0.185], [0.118, 0.158], [0.122, 0.115], [0.104, 0.07],
    [0.095, 0.035], [0.104, 0], [0.126, -0.045], [0.13, -0.1], [0.13, -0.24], [-0.006, -0.24],
  ];
  const diamond = (w: number, h: number): [number, number][] => [[-0.006, h], [w, 0], [-0.006, -h]];
  const inset = outline.map(([x, y]): [number, number] => [x > 0 ? x * 0.84 : x, y * 0.89]);
  const shield = new THREE.Group();
  for (const side of [-1, 1]) {
    const layer = (mat: THREE.Material, half: [number, number][], y: number, z: number) =>
      plate(mat, half.map(([hx, hy]): [number, number] => [side * hx, hy]), 0.02, 0, y, z);
    const wing = new THREE.Group().add(
      layer(LACQUER, outline, 0, 0), // Rand
      layer(CINNABAR, inset, 0, -0.006),
      layer(LACQUER, diamond(0.075, 0.09), -0.09, -0.012), // große Raute
      layer(CINNABAR, diamond(0.036, 0.043), -0.09, -0.018),
      layer(LACQUER, diamond(0.05, 0.05), 0.1, -0.012), // kleine Raute
    );
    wing.rotation.y = -side * 0.3; // Außenkante nach hinten
    shield.add(wing);
  }
  return shield;
}
