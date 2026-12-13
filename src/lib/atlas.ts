import * as THREE from 'three';

/**
 * Many GLBs ship ONE fabric mesh with ONE UV atlas (roof triangles + valance strips laid out as islands).
 * This module finds those islands from the geometry itself (no hard-coded UVs), classifies them
 * (roof/valance + front/back/left/right) and fits the transform from an upright "design canvas" to atlas UV space,
 * including rotation/mirroring, so text always reads correctly from outside the tent.
 */
export interface AtlasEntry {
  id: string; aspect: number;
  /** normalized canvas coords (x right, y down, 0..1) -> uv:  u = U0 + Ux*x + Uy*y ; v = V0 + Vx*x + Vy*y */
  U0: number; Ux: number; Uy: number; V0: number; Vx: number; Vy: number;
  hull: [number, number][];   // island outline in uv space (convex hull)
  hems: number[][];           // thin hem strips of the same side, flat uv triangles [u,v,u,v,u,v]
  dbg: { side: string; right: number[]; up: number[] };
}

function solve3(A: number[][], b: number[]) {
  const m = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < 3; i++) {
    let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    for (let r = i + 1; r < 3; r++) { const f = m[r][i] / m[i][i]; for (let c = i; c < 4; c++) m[r][c] -= f * m[i][c]; }
  }
  const x = [0, 0, 0];
  for (let i = 2; i >= 0; i--) { let s = m[i][3]; for (let c = i + 1; c < 3; c++) s -= m[i][c] * x[c]; x[i] = s / m[i][i]; }
  return x;
}
/** least squares  y ≈ a*s + b*t + c */
function fit(rows: number[][], y: number[]) {
  const ata = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], atb = [0, 0, 0];
  rows.forEach((r, k) => { for (let i = 0; i < 3; i++) { atb[i] += r[i] * y[k]; for (let j = 0; j < 3; j++) ata[i][j] += r[i] * r[j]; } });
  return solve3(ata, atb);
}
function convexHull(pts: [number, number][]) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (arr: [number, number][]) => { const h: [number, number][] = []; for (const q of arr) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...build(p), ...build([...p].reverse())];
}

export function analyzeAtlas(mesh: THREE.Mesh): Record<string, AtlasEntry> {
  const g = mesh.geometry, pos = g.getAttribute('position'), uvA = g.getAttribute('uv');
  if (!uvA) return {};
  mesh.updateWorldMatrix(true, false);
  const index = g.getIndex(), nTri = (index ? index.count : pos.count) / 3;
  const vi = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k);
  const P = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
  const center = new THREE.Box3().setFromPoints(P).getCenter(new THREE.Vector3());

  // islands = connected components over shared vertex indices
  const parent = Array.from({ length: pos.count }, (_, i) => i);
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < nTri; t++) { const a = vi(t, 0); parent[find(vi(t, 1))] = find(a); parent[find(vi(t, 2))] = find(a); }
  const groups = new Map<number, number[]>();
  for (let t = 0; t < nTri; t++) { const r = find(vi(t, 0)); (groups.get(r) ?? groups.set(r, []).get(r)!).push(t); }

  const best = new Map<string, { tris: number[]; n: THREE.Vector3; verts: number[] }>(), hems: Record<string, number[][]> = {};
  for (const tris of groups.values()) {
    const n = new THREE.Vector3(), c = new THREE.Vector3(), verts = new Set<number>(); let u0 = 9, u1 = -9, v0 = 9, v1 = -9;
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (const t of tris) {
      const [a, b, d] = [vi(t, 0), vi(t, 1), vi(t, 2)];
      n.add(e1.subVectors(P[b], P[a]).cross(e2.subVectors(P[d], P[a]))); c.add(P[a]).add(P[b]).add(P[d]);
      for (const v of [a, b, d]) { verts.add(v); u0 = Math.min(u0, uvA.getX(v)); u1 = Math.max(u1, uvA.getX(v)); v0 = Math.min(v0, uvA.getY(v)); v1 = Math.max(v1, uvA.getY(v)); }
    }
    c.divideScalar(tris.length * 3); if (n.dot(c.clone().sub(center)) < 0) n.negate(); n.normalize();   // make normal point away from the tent
    const side = Math.abs(n.x) > Math.abs(n.z) ? (n.x > 0 ? 'right' : 'left') : (n.z > 0 ? 'front' : 'back');
    if (Math.min(u1 - u0, v1 - v0) < 0.03) {       // thin strip = hem
      (hems[side] ??= []).push(...tris.map(t => [0, 1, 2].flatMap(k => [uvA.getX(vi(t, k)), uvA.getY(vi(t, k))]))); continue;
    }
    const key = `${n.y > 0.3 ? 'roof' : 'valance'}-${side}`;
    if (!best.has(key) || best.get(key)!.tris.length < tris.length) best.set(key, { tris, n, verts: [...verts] });
  }

  const out: Record<string, AtlasEntry> = {};
  for (const [id, { n, verts }] of best) {
    const R = new THREE.Vector3(0, 1, 0).cross(n).normalize();   // "right" as seen by a viewer standing outside
    const U = n.clone().cross(R);                                 // "up" along the surface
    const s = verts.map(i => P[i].dot(R)), t = verts.map(i => P[i].dot(U));
    const smin = Math.min(...s), ds = Math.max(...s) - smin, tmax = Math.max(...t), dt = tmax - Math.min(...t);
    const rows = s.map((_, k) => [s[k], t[k], 1]);
    const [us, ut, u0] = fit(rows, verts.map(i => uvA.getX(i))), [vs, vt, v0] = fit(rows, verts.map(i => uvA.getY(i)));
    out[id] = {
      id, aspect: ds / dt, U0: us * smin + ut * tmax + u0, Ux: us * ds, Uy: -ut * dt, V0: vs * smin + vt * tmax + v0, Vx: vs * ds, Vy: -vt * dt,
      hull: convexHull(verts.map(i => [uvA.getX(i), uvA.getY(i)] as [number, number])),
      hems: id.startsWith('valance') ? hems[id.split('-')[1]] ?? [] : [],
      dbg: { side: id, right: R.toArray(), up: U.toArray() },
    };
  }
  return out;
}

/** Draw one section canvas into the shared atlas, clipped to its island (+ a small bleed to hide texture-filter seams). */
export function paintEntry(ctx: CanvasRenderingContext2D, size: number, e: AtlasEntry, src: HTMLCanvasElement, bg: string) {
  const path = () => { ctx.beginPath(); e.hull.forEach(([u, v], i) => (i ? ctx.lineTo(u * size, v * size) : ctx.moveTo(u * size, v * size))); ctx.closePath(); };
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = bg; ctx.strokeStyle = bg; ctx.lineJoin = 'round'; ctx.lineWidth = 12;
  path(); ctx.fill(); ctx.stroke();
  for (const h of e.hems) { ctx.beginPath(); ctx.moveTo(h[0] * size, h[1] * size); ctx.lineTo(h[2] * size, h[3] * size); ctx.lineTo(h[4] * size, h[5] * size); ctx.closePath(); ctx.lineWidth = 4; ctx.fill(); ctx.stroke(); }
  path(); ctx.clip();
  ctx.setTransform((size * e.Ux) / src.width, (size * e.Vx) / src.width, (size * e.Uy) / src.height, (size * e.Vy) / src.height, size * e.U0, size * e.V0);
  ctx.drawImage(src, 0, 0); ctx.restore();
}

/** Which section owns this uv point? (used for click-to-select in 3D) */
export function sectionAtUV(entries: Record<string, AtlasEntry>, u: number, v: number): string | undefined {
  for (const e of Object.values(entries)) {
    let pos = 0, neg = 0;
    e.hull.forEach(([x, y], i) => { const [x2, y2] = e.hull[(i + 1) % e.hull.length], c = (x2 - x) * (v - y) - (y2 - y) * (u - x); c >= 0 ? pos++ : neg++; });
    if (!pos || !neg) return e.id;
  }
}
