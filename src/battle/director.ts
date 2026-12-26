// Daniels Idee: viele Kämpfe durchspielen und nur die besten zeigen. Ein geplanter Kampf kostet keine Millisekunde,
// also plant der Regisseur vor jedem Schlagabtausch ein paar Dutzend und nimmt den, der am meisten hergibt.
import type { Choice, Fight } from './fight.ts';

/** Wie sehenswert ist dieser Kampf? Abwechslung und Wendungen zählen, Ruckeln und Leerlauf kosten. */
export function worth(f: Fight): number {
  const acts = f.story.map((x) => x.replace(/\d+$/, '')), kinds = new Set(acts), W = f.choice.winner === 'roman' ? 'R' : 'G', L = W === 'R' ? 'G' : 'R', has = (x: string) => acts.includes(x);
  let s = kinds.size - 0.45 * (acts.length - kinds.size); if (has(W + ':verletzt')) s += 1.4; if (has(L + ':verletzt')) s += 0.6; // der Sieger musste etwas einstecken
  if (acts.filter((x) => x.startsWith(L)).length >= 2) s += 0.8; // der andere war kein Opfer
  let top = 0, tight = 9; for (let t = 0.1; t < f.hit; t += 0.05) { for (const x of [f.a, f.b]) top = Math.max(top, Math.abs(x.T.get('adv', t) - x.T.get('adv', t - 0.05)) / 0.05); tight = Math.min(tight, f.gap(t)); } s -= Math.max(0, top - 7.5) * 0.9 + Math.max(0, 0.75 - tight) * 6; // niemand gleitet, niemand steht im anderen
  return s - Math.max(0, f.length - 13) * 0.5;
}
/** Plant `n` Kämpfe und gibt den Zufallskeim des besten zurück. Die Länge steht vorher fest, sonst gewännen immer die langen. */
export function direct(plan: (c: { seed: number; trial: boolean }) => Fight, n: number, ms = 24): number { let best = Math.random(), top = -1e9; const t0 = performance.now(); for (let k = 0; k < n && (k < 3 || performance.now() - t0 < ms); k++) { const seed = Math.random(), v = worth(plan({ seed, trial: true })); if (v > top) { top = v; best = seed; } } return best; }
/** Gemischt: wie lang soll dieser Kampf werden? */
export const someLength = (): NonNullable<Choice['length']> => { const r = Math.random(); return r < 0.34 ? 'short' : r < 0.74 ? 'middle' : 'long'; };
