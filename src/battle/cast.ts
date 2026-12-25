// Die Besetzung: welche Figur wird von wem gespielt, und was trägt er?
import type { Piece } from '../rules.ts';

export type Side = 'roman' | 'german';
/** Was einer noch in den Händen hat. `shield` steht bei manchen für das, was sie statt eines Schildes links tragen. */
export interface Arms { weapon: 'spear' | 'blade'; shield: boolean }
export const FULL: Arms = { weapon: 'spear', shield: true }, BLADE: Arms = { weapon: 'blade', shield: false };

export type Who = 'legionary' | 'eagle' | 'agrippina' | 'germanicus' | 'horseman' | 'warrior' | 'priest' | 'thusnelda' | 'arminius' | 'rider';
export type Blade = 'gladius' | 'knife' | 'sax' | 'long' | 'dagger';
/** stand = Ausrüstung auf dem Brett, blade = seine Klinge, pole = trägt links ein Feldzeichen statt eines Schildes. */
export interface Role { side: Side; stand: Arms; blade: Blade; pole?: boolean; horse?: boolean }
export const ROLE: Record<Who, Role> = {
  legionary: { side: 'roman', stand: FULL, blade: 'gladius' }, warrior: { side: 'german', stand: FULL, blade: 'sax' },
  eagle: { side: 'roman', stand: { weapon: 'blade', shield: true }, blade: 'gladius', pole: true }, priest: { side: 'german', stand: { weapon: 'spear', shield: false }, blade: 'knife' },
  agrippina: { side: 'roman', stand: BLADE, blade: 'dagger' }, thusnelda: { side: 'german', stand: BLADE, blade: 'long' },
  germanicus: { side: 'roman', stand: BLADE, blade: 'gladius' }, arminius: { side: 'german', stand: BLADE, blade: 'long' },
  horseman: { side: 'roman', stand: { weapon: 'blade', shield: true }, blade: 'long', horse: true }, rider: { side: 'german', stand: FULL, blade: 'sax', horse: true },
};
/** Springer reiten, Türme rollen, alle anderen gehen zu Fuß. */
export const PLAYS: Record<Piece, Who | 'tower'> = { P: 'legionary', N: 'horseman', B: 'eagle', R: 'tower', Q: 'agrippina', K: 'germanicus', p: 'warrior', n: 'rider', b: 'priest', r: 'tower', q: 'thusnelda', k: 'arminius' };
