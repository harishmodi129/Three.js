// Usage: npm run check:glb -- "public/Tent 6.5_6.5.glb"
// Prints how the fabric UV atlas of a GLB is detected (no browser needed). Assumes nodes have no transforms.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { analyzeAtlas } from '../src/lib/atlas';

const buf = readFileSync(process.argv[2]); const jl = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jl).toString()); const bin = buf.subarray(20 + jl + 8);
const ctor: Record<number, any> = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array };
const sizes: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const read = (ai: number) => {
  const a = json.accessors[ai], v = json.bufferViews[a.bufferView], n = sizes[a.type], C = ctor[a.componentType];
  const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * C.BYTES_PER_ELEMENT, out = new C(a.count * n);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = new C(bin.buffer.slice(bin.byteOffset + off + i * stride + k * C.BYTES_PER_ELEMENT, bin.byteOffset + off + i * stride + (k + 1) * C.BYTES_PER_ELEMENT))[0];
  return { arr: out, n };
};
let found = false;
for (const m of json.meshes) for (const p of m.primitives) {
  const mat = json.materials[p.material]; if (!/^fabric/i.test(mat?.name ?? '')) continue; found = true;
  const g = new THREE.BufferGeometry(), pos = read(p.attributes.POSITION), uv = read(p.attributes.TEXCOORD_0), idx = read(p.indices);
  g.setAttribute('position', new THREE.BufferAttribute(pos.arr, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv.arr, 2)); g.setIndex(new THREE.BufferAttribute(idx.arr, 1));
  const entries = analyzeAtlas(new THREE.Mesh(g));
  for (const e of Object.values(entries)) {
    // every island vertex must map back inside the unit canvas, otherwise the affine fit is wrong
    const det = e.Ux * e.Vy - e.Uy * e.Vx; let lo = [9, 9], hi = [-9, -9];
    for (const [u, v] of e.hull) { const du = u - e.U0, dv = v - e.V0, x = (du * e.Vy - e.Uy * dv) / det, y = (e.Ux * dv - du * e.Vx) / det; lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)]; }
    console.log(e.id.padEnd(15), 'aspect', e.aspect.toFixed(2), 'canvas-space extent x', lo[0].toFixed(2), '..', hi[0].toFixed(2), 'y', lo[1].toFixed(2), '..', hi[1].toFixed(2),
      'right', e.dbg.right.map(x => x.toFixed(2)).join(','), 'up', e.dbg.up.map(x => x.toFixed(2)).join(','), 'hems', e.hems.length);
  }
  console.log(Object.keys(entries).length === 8 ? 'OK: 8 printable sections detected' : 'WARNING: expected 8 sections');
}
if (!found) console.log('No material named /^fabric/ found: set ModelDef.fabricMaterial or use per-mesh mapping.');
