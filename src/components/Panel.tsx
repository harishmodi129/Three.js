import { useStore } from '../store';
import type { LayerPatch } from '../types';

export function Panel() {
  const { product, config, selected, selectedLayer, select, selectLayer, setOption, setBackground, addText, addImage, updateLayer, removeLayer, reset } = useStore();
  const sec = config.sections[selected];
  const layer = sec.layers.find(l => l.id === selectedLayer);
  const groups = [...new Set(product.sections.map(s => s.group))];
  const upload = (f?: File) => { if (!f) return; const r = new FileReader(); r.onload = () => addImage(String(r.result), f.name); r.readAsDataURL(f); };
  const set = (patch: LayerPatch) => layer && updateLayer(selected, layer.id, patch);

  return (
    <div className="panel">
      {product.options.map(o => (
        <div key={o.id} className="group"><h4>{o.label}</h4>
          <div className="row">{o.choices.map(c => <button key={c.id} className={config.options[o.id] === c.id ? 'chip on' : 'chip'} onClick={() => setOption(o.id, c.id)}>{c.label}</button>)}</div>
        </div>
      ))}
      <div className="group"><h4>Section</h4>
        {groups.map(g => <div key={g} className="row">{product.sections.filter(s => s.group === g).map(s => <button key={s.id} className={selected === s.id ? 'chip on' : 'chip'} onClick={() => select(s.id)}>{s.label.split('– ')[1]} {g}</button>)}</div>)}
      </div>
      <div className="group"><h4>Background color</h4>
        <div className="row">{product.palette.map(c => <button key={c} aria-label={c} className={sec.background === c ? 'sw on' : 'sw'} style={{ background: c }} onClick={() => setBackground(selected, c)} />)}
          <input type="color" value={sec.background} onChange={e => setBackground(selected, e.target.value)} /></div>
      </div>
      <div className="group"><h4>Content</h4>
        <div className="row"><button className="btn" onClick={addText}>+ Text</button><label className="btn">+ Image / logo<input hidden type="file" accept="image/*" onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label></div>
        <ul className="layers">{sec.layers.map(l => <li key={l.id} className={l.id === selectedLayer ? 'on' : ''} onClick={() => selectLayer(l.id)}>{l.type === 'text' ? `T  ${l.text}` : `▣  ${l.name}`}</li>)}</ul>
      </div>
      {layer && (
        <div className="group"><h4>Edit {layer.type}</h4>
          {layer.type === 'text' && <>
            <input className="full" value={layer.text} onChange={e => set({ text: e.target.value })} />
            <div className="row"><select value={layer.font} onChange={e => set({ font: e.target.value })}>{product.fonts.map(f => <option key={f}>{f}</option>)}</select>
              <input type="color" value={layer.color} onChange={e => set({ color: e.target.value })} /></div>
            <label>Size <input type="range" min={0.04} max={0.5} step={0.01} value={layer.size} onChange={e => set({ size: +e.target.value })} /></label></>}
          {layer.type === 'image' && <label>Width <input type="range" min={0.05} max={0.95} step={0.01} value={layer.width} onChange={e => set({ width: +e.target.value })} /></label>}
          <label>Rotation <input type="range" min={-180} max={180} value={layer.rotation} onChange={e => set({ rotation: +e.target.value })} /></label>
          <button className="btn danger" onClick={() => removeLayer(selected, layer.id)}>Delete</button>
        </div>
      )}
      <button className="link" onClick={reset}>Reset design</button>
    </div>
  );
}
