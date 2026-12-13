import { create } from 'zustand';
import { canopy } from './products/canopy';
import type { Configuration, ImageLayer, Layer, LayerPatch, ProductDef, TextLayer } from './types';

const baseSections = canopy.sections;
const uid = () => Math.random().toString(36).slice(2, 8);

export function createConfiguration(p: ProductDef): Configuration {
  return {
    schema: 1, productId: p.id,
    options: Object.fromEntries(p.options.map(o => [o.id, o.choices[0].id])),
    sections: Object.fromEntries(p.sections.map(s => [s.id, { background: s.defaultBackground, layers: [] }])),
  };
}

interface State {
  product: ProductDef; config: Configuration;
  selected: string; selectedLayer: string | null;
  select(id: string): void; selectLayer(id: string | null): void;
  setOption(id: string, choice: string): void;
  setBackground(section: string, color: string): void;
  addText(): void; addImage(src: string, name: string): void;
  updateLayer(section: string, layer: string, patch: LayerPatch): void;
  removeLayer(section: string, layer: string): void;
  reset(): void;
  /** 3D mesh mapping tool state (published by the viewer) */
  modelKey: string; meshInfo: { name: string; section: string }[]; meshOverrides: Record<string, string>;
  /** Printable-area aspect ratios can differ per GLB; null restores the product defaults. */
  setAspects(map: Record<string, number> | null): void;
  setMeshInfo(key: string, info: { name: string; section: string }[]): void;
  setMeshOverride(mesh: string, section: string): void;
}

// All updates are immutable so subscribers (3D viewer) can cheaply diff by reference.
export const useStore = create<State>((set, get) => ({
  product: canopy, config: createConfiguration(canopy),
  selected: canopy.sections[0].id, selectedLayer: null,
  select: id => set({ selected: id, selectedLayer: null }),
  selectLayer: id => set({ selectedLayer: id }),
  setOption: (id, choice) => set(s => ({ config: { ...s.config, options: { ...s.config.options, [id]: choice } } })),
  setBackground: (sec, color) => set(s => ({ config: { ...s.config, sections: { ...s.config.sections, [sec]: { ...s.config.sections[sec], background: color } } } })),
  addText: () => {
    const { selected, config } = get(); const sec = config.sections[selected];
    const layer: TextLayer = { id: uid(), type: 'text', text: 'Your text', font: 'Arial', color: '#111827', size: 0.14, x: 0.5, y: 0.6, rotation: 0 };
    set({ selectedLayer: layer.id, config: { ...config, sections: { ...config.sections, [selected]: { ...sec, layers: [...sec.layers, layer] } } } });
  },
  addImage: (src, name) => {
    const { selected, config } = get(); const sec = config.sections[selected];
    const layer: ImageLayer = { id: uid(), type: 'image', src, name, width: 0.3, x: 0.5, y: 0.55, rotation: 0 };
    set({ selectedLayer: layer.id, config: { ...config, sections: { ...config.sections, [selected]: { ...sec, layers: [...sec.layers, layer] } } } });
  },
  updateLayer: (secId, id, patch) => set(s => {
    const sec = s.config.sections[secId];
    const layers = sec.layers.map(l => (l.id === id ? ({ ...l, ...patch } as Layer) : l));
    return { config: { ...s.config, sections: { ...s.config.sections, [secId]: { ...sec, layers } } } };
  }),
  removeLayer: (secId, id) => set(s => {
    const sec = s.config.sections[secId];
    return { selectedLayer: null, config: { ...s.config, sections: { ...s.config.sections, [secId]: { ...sec, layers: sec.layers.filter(l => l.id !== id) } } } };
  }),
  reset: () => set(s => ({ config: createConfiguration(s.product), selectedLayer: null })),
  setAspects: map => set(s => ({ product: { ...s.product, sections: baseSections.map(d => ({ ...d, aspect: map?.[d.id] ?? d.aspect })) } })),
  modelKey: '', meshInfo: [], meshOverrides: {},
  setMeshInfo: (key, info) => set(s => ({ modelKey: key, meshInfo: info, meshOverrides: key === s.modelKey ? s.meshOverrides : JSON.parse(localStorage.getItem('meshmap:' + key) || '{}') })),
  setMeshOverride: (mesh, section) => set(s => {
    const meshOverrides = { ...s.meshOverrides, [mesh]: section };
    try { localStorage.setItem('meshmap:' + s.modelKey, JSON.stringify(meshOverrides)); } catch { /* ignore */ }
    return { meshOverrides };
  }),
}));
