// Urbild (figures/name.glb, meshopt-gepackt) → rohe Zahlen für Python: node unpack.mjs name.glb zielordner
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs';
const [,, src, out] = process.argv; await MeshoptDecoder.ready; fs.mkdirSync(out, { recursive: true });
const d = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(src); await d.transform(dequantize({ pattern: /.*/ }));
const R = d.getRoot(), mesh = R.listMeshes()[0], p = mesh.listPrimitives()[0], info = { attr: {}, joints: [], clips: [] };
// Das Netz kann durch die Quantisierung eine eigene Verschiebung/Skalierung haben: gleich anwenden, wenn es kein Skelett hat
const node = R.listNodes().find((n) => n.getMesh() === mesh), M = R.listSkins().length ? null : node.getWorldMatrix();
for (const s of p.listSemantics()) { const a = p.getAttribute(s); let v = a.getArray(); if (s === 'POSITION' && M) { v = Float32Array.from(v); for (let i = 0; i < v.length; i += 3) { const [x, y, z] = [v[i], v[i + 1], v[i + 2]]; for (let k = 0; k < 3; k++) v[i + k] = M[k] * x + M[4 + k] * y + M[8 + k] * z + M[12 + k]; } } fs.writeFileSync(`${out}/${s}.f32`, Buffer.from(Float32Array.from(v).buffer)); info.attr[s] = a.getElementSize(); }
fs.writeFileSync(`${out}/index.u32`, Buffer.from(Uint32Array.from(p.getIndices().getArray()).buffer));
const skin = R.listSkins()[0]; if (skin) { const ib = skin.getInverseBindMatrices().getArray(), J = skin.listJoints(), parent = (n) => J.findIndex((q) => q.listChildren().includes(n)); J.forEach((n, i) => info.joints.push({ name: n.getName(), parent: parent(n), ibm: Array.from(ib.slice(i * 16, i * 16 + 16)), t: n.getTranslation(), r: n.getRotation() }));
  for (const a of R.listAnimations()) { const tr = {}; for (const c of a.listChannels()) { const i = J.indexOf(c.getTargetNode()); if (i < 0) continue; tr[`${i}:${c.getTargetPath()}`] = { t: Array.from(c.getSampler().getInput().getArray()), v: Array.from(c.getSampler().getOutput().getArray()) }; } info.clips.push({ name: a.getName(), tracks: tr }); } }
const m = p.getMaterial(); for (const [k, t] of [['color', m.getBaseColorTexture()], ['normal', m.getNormalTexture()], ['orm', m.getMetallicRoughnessTexture()]]) if (t) await sharp(t.getImage()).png({ compressionLevel: 1 }).toFile(`${out}/${k}.png`);
fs.writeFileSync(`${out}/info.json`, JSON.stringify(info)); console.log(src, p.getIndices().getCount() / 3, Object.keys(info.attr).join(' '), info.joints.length, info.clips.length);
