import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'; import fs from 'fs';
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const A = process.argv[2] + '/static/assets/human/'; let n = 0;
for (const f of ['skeleton.glb', 'model.glb', ...fs.readdirSync(A + 'animations').map((x) => 'animations/' + x)]) {
  const d = await io.read(A + f); for (const e of d.getRoot().listExtensionsUsed()) if (/meshopt|quantization/i.test(e.extensionName)) e.dispose();
  for (const a of d.getRoot().listAccessors()) if (a.getNormalized()) { const c = a.getCount(), s = a.getElementSize(), o = new Float32Array(c * s), t = []; for (let i = 0; i < c; i++) { a.getElement(i, t); o.set(t, i * s); } a.setNormalized(false).setArray(o); }
  await io.write('motions/' + f.replace('animations/', 'anim-'), d); n++;
}
console.log(n, 'decoded');
