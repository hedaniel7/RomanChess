// Bewegungsspuren: pro Kanal Stützwerte über der Zeit, dazwischen weiche Kurven, die an Extremwerten zur Ruhe kommen.
export const CHANNELS = ['adv', 'lat', 'turn', 'crouch', 'lean', 'side', 'twist', 'hips', 'stride', 'width', 'hx', 'hy', 'hz', 'dx', 'dy', 'dz', 'ex', 'ey', 'ez', 'over', 'lock', 'u', 'v', 'depth', 'sx', 'sy', 'sz', 'spitch', 'syaw', 'sroll', 'lx', 'ly', 'lz', 'nod', 'tilt', 'gripR', 'gripL', 'fall', 'fallT', 'cut', 'kick', 'kx', 'ky', 'kz', 'rise', 'qx', 'qy', 'qz', 'lockL'] as const;
export type Channel = (typeof CHANNELS)[number];
export type Values = Record<Channel, number>;
interface Key { t: number; v: number; snap?: boolean }
export class Tracks {
  private k = {} as Record<Channel, Key[]>;
  constructor(start: Partial<Values>) { for (const c of CHANNELS) this.k[c] = [{ t: 0, v: start[c] ?? 0 }]; }
  /** Werte zum Zeitpunkt t. `snap` = kommt mit voller Wucht an und steht (Treffer). */
  key(t: number, v: Partial<Values>, snap = false) { for (const c in v) { const a = this.k[c as Channel], last = a[a.length - 1], n = { t, v: v[c as Channel]!, snap }; if (t <= last.t + 1e-4) { if (a.length === 1 || Math.abs(t - last.t) < 1e-3) { last.v = n.v; continue; } while (a.length > 1 && a[a.length - 1].t >= t) a.pop(); } a.push(n); } return this; }
  /** Bis t unverändert halten (setzt einen Stützwert mit dem letzten Wert). */
  hold(t: number, ...cs: Channel[]) { for (const c of cs.length ? cs : CHANNELS) { const a = this.k[c], l = a[a.length - 1]; if (t > l.t + 1e-3) a.push({ t, v: l.v }); } return this; }
  /** Ab t neu planen: alles Spätere verwerfen, der Körper macht genau dort weiter, wo er ist. */
  cut(t: number, ...cs: Channel[]) { for (const c of cs.length ? cs : CHANNELS) { const a = this.k[c], v = this.get(c, t); while (a.length && a[a.length - 1].t >= t - 1e-3) a.pop(); a.push({ t, v }); } return this; }
  last(c: Channel) { const a = this.k[c]; return a[a.length - 1].v; }
  get(c: Channel, t: number) {
    const a = this.k[c]; if (t <= a[0].t) return a[0].v; const n = a.length - 1; if (t >= a[n].t) return a[n].v;
    let i = n - 1; while (a[i].t > t) i--; const p = a[i], q = a[i + 1], h = q.t - p.t, s = (q.v - p.v) / h, u = (t - p.t) / h;
    const slope = (j: number) => { if (j <= 0 || j >= n) return 0; const d0 = (a[j].v - a[j - 1].v) / (a[j].t - a[j - 1].t), d1 = (a[j + 1].v - a[j].v) / (a[j + 1].t - a[j].t); return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1); };
    const m0 = p.snap ? 0 : slope(i), m1 = q.snap ? s * 1.9 : slope(i + 1), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p.v + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * q.v + (u3 - u2) * h * m1;
  }
}
/** Gedämpfte Feder für Stöße, die über die Bewegung gelegt werden. */
export class Spring { x = 0; v = 0; private k: number; private c: number; constructor(k = 160, c = 14) { this.k = k; this.c = c; } step(dt: number) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-this.k * this.x - this.c * this.v) * h; this.x += this.v * h; } return this.x; } }
