import { useStore } from '../store';

/** Setup tool: shows the meshes found in the loaded GLB and lets you assign each to a printable section. Saved per model in localStorage. */
export function MeshMapper() {
  const { product, meshInfo, setMeshOverride, modelKey } = useStore();
  if (!meshInfo.length) return null;
  return (
    <details className="editor">
      <summary>3D mesh mapping ({modelKey})</summary>
      <p className="hint">Assign each GLB mesh to a section so it receives that section's design. Auto-detected by name when possible.</p>
      {meshInfo.map(m => (
        <label key={m.name}><span style={{ flex: 1 }}>{m.name || '(unnamed)'}</span>
          <select value={m.section} onChange={e => setMeshOverride(m.name, e.target.value || 'none')}>
            <option value="">— none —</option>
            {product.sections.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
      ))}
    </details>
  );
}
