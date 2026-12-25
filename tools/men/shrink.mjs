// Rodin-GLB (500.000 Dreiecke, 60 MB) → kleines Urbild fürs Repo: node shrink.mjs ein.glb aus.glb [Dreiecke] [Pixel]
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, meshopt, textureCompress, dedup, prune } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs';
const [,, a, b, n = '250000', px = '4096'] = process.argv; await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const d = await io.read(a); const tris = () => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0); const t0 = tris();
await d.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: +n / t0, error: 0.0004 }));
await d.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+px, +px], quality: 88, slots: /baseColor/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+px, +px], quality: 90, slots: /normal/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+px / 2, +px / 2], quality: 82, slots: /metallic/ }), prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 }));
await io.write(b, d); console.log(b, t0, '→', Math.round(tris()), 'Dreiecke', (fs.statSync(b).size / 1048576).toFixed(1), 'MB');
