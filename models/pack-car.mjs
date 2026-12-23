// Packs the car build-car.py wrote (meshopt: the same triangles and values in a better order, about 45% less to download) and
// checks that nothing drawn changed. In a folder outside the repository:
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node pack-car.mjs IN.glb OUT.glb
import { NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions"; import { reorder } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer"; import fs from "fs"; import zlib from "zlib";
const [,, from, to] = process.argv; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const doc = await io.read(from);
// what the page draws: every triangle's corners with all their values, whatever the order
let flat = 0;
const soup = d => Object.fromEntries(d.getRoot().listNodes().map(n => [n.getName(), !n.getMesh() ? JSON.stringify(n.getMatrix()) : JSON.stringify([n.getMatrix(), n.getMesh().listPrimitives().map(p => { const at = p.listSemantics().sort().map(s => p.getAttribute(s)), ix = p.getIndices(), out = [];
  const corner = i => at.map(a => a.getElement(i, []).join()).join("|"); const N = ix ? ix.getCount() : at[0].getCount();
  for (let i = 0; i < N; i += 3) { const c = [0,1,2].map(k => corner(ix ? ix.getScalar(i + k) : i + k)), turns = [0,1,2].map(m => [c[m], c[(m+1)%3], c[(m+2)%3]].join("/")).sort(); if (new Set(c).size === 3) out.push(turns[0]); else flat++; } return out.sort(); })])]));
const before = soup(doc);
await doc.transform(reorder({ encoder: MeshoptEncoder, target: "size" }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(to, doc);
const after = soup(await io.read(to)), bad = Object.keys(before).filter(k => before[k] !== after[k]);
const z = f => zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length;
for (const k of bad) { const A = JSON.parse(before[k])[1][0], B = JSON.parse(after[k])[1][0], b = new Set(B), a = new Set(A); console.log(k, A.length, B.length, "only before", A.filter(x => !b.has(x)).slice(0, 2), "only after", B.filter(x => !a.has(x)).slice(0, 2)); }
if (bad.length) process.exitCode = 1;
console.log("zero-size triangles", flat, "nodes", Object.keys(before).length, "changed", bad.length, bad.join(), "| on the wire", z(from), "->", z(to), "raw", fs.statSync(to).size);
