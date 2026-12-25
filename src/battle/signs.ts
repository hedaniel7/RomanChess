// Schachzeichen von oben: eigene, schlichte Formen auf einem Raster von 100 × 100. Flächen in Weiß, `cut` wird in der Grundfarbe ausgespart.
type Sign = { fill: string[]; cut?: string[] };
const BASE = 'M31 73h38a5 5 0 0 1 0 10H31a5 5 0 0 1 0-10z';
export const SIGNS: Record<string, Sign> = {
  p: { fill: ['M50 21a13 13 0 1 1 0 26a13 13 0 0 1 0-26z', 'M44 50h12q2 11 9 19H35q7-8 9-19z', BASE] },
  r: { fill: ['M31 21h9v8h5.5v-8h9v8H60v-8h9v19l-7 7v22H38V47l-7-7z', BASE] },
  n: { fill: ['M57 15l3 9c10 6 14 17 12 31l-3 14H36c0-9 5-13 11-20c-5 2-8 3-10 7l-6 2l-5-6c1-9 8-15 14-23c4-5 8-9 17-14z', BASE], cut: ['M46.500 33a2.800 2.800 0 1 1 0 5.600a2.800 2.800 0 0 1 0-5.600z'] },
  b: { fill: ['M50 12a5 5 0 1 1 0 10a5 5 0 0 1 0-10z', 'M50 21c12 10 17 20 14 31q-3 9-14 10q-11-1-14-10c-3-11 2-21 14-31z', 'M41 63h18l4 7H37z', BASE], cut: ['M52.500 31.500l3-2.600l7 9.500l-3.200 2.400z'] },
  q: { fill: ['M50 13a5.500 5.500 0 1 1 0 11a5.500 5.500 0 0 1 0-11z', 'M24 24a5 5 0 1 1 0 10a5 5 0 0 1 0-10z', 'M76 24a5 5 0 1 1 0 10a5 5 0 0 1 0-10z', 'M25 34l12 14l13-24l13 24l12-14l-8 35H33z', BASE] },
  k: { fill: ['M46.500 11h7v7h7v7h-7v9h-7v-9h-7v-7h7z', 'M50 44c4-9 24-9 22 5c-1 8-5 13-7 20H35c-2-7-6-12-7-20c-2-14 18-14 22-5z', BASE] },
};
/** Malt das Zeichen in ein Quadrat der Kantenlänge s. */
export function paint(g: CanvasRenderingContext2D, piece: string, s: number, ground: string, ink: string) {
  const k = SIGNS[piece.toLowerCase()]; g.save(); g.scale(s / 100, s / 100); g.translate(50, 50); g.scale(0.92, 0.92); g.translate(-50, -48.5); g.lineJoin = 'round'; g.lineWidth = 2.4; for (const [l, c] of [[k.fill, ink], [k.cut ?? [], ground]] as const) { g.fillStyle = g.strokeStyle = c; for (const d of l) { const p = new Path2D(d); g.fill(p); if (c === ink) g.stroke(p); } } g.restore();
}
