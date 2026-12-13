import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useStore } from '../store';
import { renderSection } from '../lib/render';
import { analyzeAtlas, paintEntry, sectionAtUV, type AtlasEntry } from '../lib/atlas';
import { setSnapshotFn } from '../lib/snapshot';
import type { ModelDef, ProductDef } from '../types';

const S = 3.05, EAVE = 2.4, PEAK = 3.3, H = S / 2, VAL = 0.3;
const rot = (x: number, z: number, a: number): [number, number] => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
const ANG: Record<string, number> = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };

/** Procedural stand-in used when no GLB is available. Meshes are keyed by section id. */
function buildProcedural(mats: Record<string, THREE.Material>, frameMat: THREE.Material) {
  const g = new THREE.Group(), meshes: Record<string, THREE.Mesh> = {};
  for (const [dir, a] of Object.entries(ANG)) {
    const v = [[-H, EAVE, H], [H, EAVE, H], [0, PEAK, 0]].map(([x, y, z]) => { const [rx, rz] = rot(x, z, a); return [rx, y, rz]; }).flat();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); geo.computeVertexNormals();
    const roof = new THREE.Mesh(geo, mats[`roof-${dir}`]); roof.name = `roof-${dir}`; meshes[roof.name] = roof; g.add(roof);
    const val = new THREE.Mesh(new THREE.PlaneGeometry(S, VAL), mats[`valance-${dir}`]); val.name = `valance-${dir}`;
    const [px, pz] = rot(0, H + 0.01, a); val.position.set(px, EAVE - VAL / 2, pz); val.rotation.y = a; meshes[val.name] = val; g.add(val);
  }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, EAVE, 12), frameMat); leg.name = 'leg'; leg.position.set(sx * H, EAVE / 2, sz * H); g.add(leg);
  }
  return { group: g, meshes };
}

export function Viewer3D() {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = mount.current!; let disposed = false;
    const { product } = useStore.getState(); const ids = product.sections.map(s => s.id);
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#eef1f5');
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.1)); const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(5, 8, 6); scene.add(sun);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(8, 48), new THREE.MeshStandardMaterial({ color: '#d5dae1' })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100); camera.position.set(6, 3.5, 7);
    const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(0, 1.6, 0); controls.maxPolarAngle = Math.PI / 2.05; controls.update();

    // --- Textures: one offscreen canvas per section, redrawn only when that section's state changes
    const tex: Record<string, { cv: HTMLCanvasElement; t: THREE.CanvasTexture }> = {}, mats: Record<string, THREE.MeshStandardMaterial> = {};
    type Atlas = { entries: Record<string, AtlasEntry>; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; size: number; mesh: THREE.Mesh };
    let atlas: Atlas | null = null, frameMats: THREE.MeshStandardMaterial[] = [];
    let dirty = true; const render = () => { dirty = true; };
    const refresh = (id: string) => {
      const st = useStore.getState(), def = st.product.sections.find(s => s.id === id)!;
      renderSection(tex[id].cv, st.config.sections[id], def, { width: 1024, onLoad: () => refresh(id) });
      tex[id].t.needsUpdate = true;
      const e = atlas?.entries[id]; if (atlas && e) { paintEntry(atlas.ctx, atlas.size, e, tex[id].cv, st.config.sections[id].background); atlas.tex.needsUpdate = true; }
      render();
    };
    for (const id of ids) {
      const cv = document.createElement('canvas'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = true;
      tex[id] = { cv, t }; mats[id] = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }); refresh(id);
    }
    const frameMat = new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.4 });
    const applyFrame = (p: ProductDef) => { const o = p.options.find(x => x.id === 'frame')!; const sw = o.choices.find(c => c.id === useStore.getState().config.options[o.id])?.swatch ?? '#999'; frameMat.color.set(sw); const tint = new THREE.Color(sw).lerp(new THREE.Color('#ffffff'), 0.5); frameMats.forEach(m => m.color.copy(tint)); render(); };
    applyFrame(product);

    // --- Model: GLB per size if present, procedural otherwise
    const picks: THREE.Object3D[] = []; let model: THREE.Object3D = new THREE.Group();
    const setFlip = (f: boolean) => { for (const id of ids) { tex[id].t.flipY = f; tex[id].t.needsUpdate = true; } }; // glTF UVs expect flipY=false
    const useModel = (obj: THREE.Object3D, meshes: THREE.Object3D[], flip: boolean) => { scene.remove(model); model = obj; scene.add(obj); picks.splice(0, picks.length, ...meshes); setFlip(flip); render(); };
    const resetAtlas = () => { atlas = null; frameMats = []; useStore.getState().setAspects(null); ids.forEach(refresh); };
    const showProcedural = () => { resetAtlas(); const pr = buildProcedural(mats, frameMat); useModel(pr.group, Object.values(pr.meshes), true); useStore.getState().setMeshInfo('', []); };

    // Auto-detect which section a GLB mesh belongs to from its name (e.g. "Roof_Front", "valance left").
    const auto = (name: string): string | undefined => {
      const n = name.toLowerCase().replace(/[^a-z]+/g, ' ');
      const direct = ids.find(id => id.replace('-', ' ') === n.trim()); if (direct) return direct;
      const side = /front/.test(n) ? 'front' : /back|rear/.test(n) ? 'back' : /left/.test(n) ? 'left' : /right/.test(n) ? 'right' : '';
      const kind = /valance|skirt|flap|drop|border|fringe/.test(n) ? 'valance' : /roof|top|canopy|cover|slope|fabric|panel/.test(n) ? 'roof' : '';
      return side && kind ? `${kind}-${side}` : undefined;
    };
    let glb: { meshes: THREE.Mesh[]; def: ModelDef; key: string } | null = null;
    const applyMapping = () => {
      if (!glb) return; const ov = useStore.getState().meshOverrides, info: { name: string; section: string }[] = [], found: THREE.Object3D[] = [];
      for (const m of glb.meshes) {
        let sec: string | undefined = ov[m.name] ?? glb.def.meshMap?.[m.name] ?? auto(m.name); if (sec === 'none' || !ids.includes(sec ?? '')) sec = undefined;
        if (sec) { m.material = mats[sec]; m.userData.section = sec; found.push(m); }
        else { delete m.userData.section; m.material = new RegExp(glb.def.frameMeshPattern ?? 'frame', 'i').test(m.name) ? frameMat : m.userData.orig; }
        info.push({ name: m.name, section: sec ?? '' });
      }
      picks.splice(0, picks.length, ...found);
      const st = useStore.getState(); if (st.modelKey !== glb.key || JSON.stringify(st.meshInfo) !== JSON.stringify(info)) st.setMeshInfo(glb.key, info);
      render();
    };
    let token = 0;
    const loadModel = async (choice: string) => {
      const def = product.models?.[choice], my = ++token; if (!def) return showProcedural();
      try {
        const gltf = await new GLTFLoader().loadAsync(encodeURI(def.url)); if (disposed || my !== token) return;
        const meshes: THREE.Mesh[] = []; gltf.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.userData.orig = m.material; meshes.push(m); } });
        const box = new THREE.Box3().setFromObject(gltf.scene), k = def.feet ? (def.feet * 0.5) / (box.max.x - box.min.x || 1) : 3.3 / (box.max.y - box.min.y || 1); // true relative sizes: 0.5 world units per foot
        gltf.scene.scale.setScalar(k); gltf.scene.position.y = -box.min.y * k;
        // 1) Single-atlas fabric (one mesh, islands in UV space)? Paint all sections into one shared texture.
        const fabricRe = new RegExp(def.fabricMaterial ?? '^fabric', 'i'); let fabric: THREE.Mesh | undefined; const metals: THREE.MeshStandardMaterial[] = [];
        for (const m of meshes) { const mt = m.material as THREE.MeshStandardMaterial; if (!fabric && fabricRe.test(mt.name)) fabric = m; else if (/metal/i.test(mt.name)) { const c = mt.clone(); m.material = c; metals.push(c); } }
        const entries = fabric ? analyzeAtlas(fabric) : {};
        if (fabric && Object.keys(entries).length) {
          const size = 2048, cv = document.createElement('canvas'); cv.width = cv.height = size;
          const ctx = cv.getContext('2d')!; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size);
          const at = new THREE.CanvasTexture(cv); at.flipY = false; at.colorSpace = THREE.SRGBColorSpace; at.anisotropy = 8;
          const fm = (fabric.material as THREE.MeshStandardMaterial).clone(); fm.map = at; fabric.material = fm; fabric.userData.atlas = true;
          glb = null; frameMats = metals; atlas = { entries, ctx, tex: at, size, mesh: fabric };
          useStore.getState().setAspects(Object.fromEntries(Object.values(entries).map(e => [e.id, e.aspect])));
          useStore.getState().setMeshInfo(def.url, []); useModel(gltf.scene, [fabric], false); applyFrame(product); ids.forEach(refresh);
          console.info('[GLB atlas]', Object.keys(entries)); return;
        }
        // 2) Separate meshes per panel: map by mesh name (see MeshMapper)
        atlas = null; frameMats = []; useStore.getState().setAspects(null); ids.forEach(refresh);
        glb = { meshes, def, key: def.url }; useModel(gltf.scene, [], false);
        useStore.getState().setMeshInfo(def.url, []); applyMapping();
        console.info('[GLB]', def.url, 'meshes:', meshes.map(m => m.name));
      } catch (e) { if (my === token) { glb = null; console.info('[GLB] could not load', def.url, '- using procedural model', e); showProcedural(); } }
    };
    loadModel(useStore.getState().config.options[product.modelOption ?? 'size']);

    // --- Store -> 3D sync (store is immutable, so reference comparison is enough)
    const unsub = useStore.subscribe((s, prev) => {
      for (const id of ids) if (s.config.sections[id] !== prev.config.sections[id]) refresh(id);
      if (s.config.options !== prev.config.options) {
        applyFrame(s.product);
        const mo = s.product.modelOption; if (mo && s.config.options[mo] !== prev.config.options[mo]) loadModel(s.config.options[mo]);
      }
      if (s.meshOverrides !== prev.meshOverrides) applyMapping();
    });
    // --- 3D -> store sync: click a panel to select that section in the 2D editor
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = [0, 0];
    const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
      const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera); const hit = ray.intersectObjects(picks, true)[0];
      const id = !hit ? undefined : hit.object.userData.atlas && hit.uv && atlas ? sectionAtUV(atlas.entries, hit.uv.x, hit.uv.y) : (hit.object.userData.section ?? hit.object.name); if (id && ids.includes(id)) useStore.getState().select(id);
    };
    renderer.domElement.addEventListener('pointerdown', onDown); renderer.domElement.addEventListener('pointerup', onUp);
    controls.addEventListener('change', render);
    const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); render(); }); ro.observe(el);
    let raf = 0; const loop = () => { raf = requestAnimationFrame(loop); if (dirty) { dirty = false; renderer.render(scene, camera); } }; loop(); // render on demand
    setSnapshotFn(() => { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); });

    return () => {
      disposed = true; cancelAnimationFrame(raf); unsub(); ro.disconnect(); setSnapshotFn(null); controls.dispose();
      Object.values(tex).forEach(x => x.t.dispose()); renderer.dispose(); renderer.domElement.remove();
    };
  }, []);
  return <div ref={mount} className="viewer3d" />;
}
