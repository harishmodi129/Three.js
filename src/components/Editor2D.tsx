import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { hitTest, layerBox, renderSection } from '../lib/render';

const W = 1024;
export function Editor2D() {
  const { product, config, selected, selectedLayer, selectLayer, updateLayer } = useStore();
  const def = product.sections.find(s => s.id === selected)!;
  const sec = config.sections[selected];
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [tick, setTick] = useState(0); // re-render once async images finish loading
  const H = Math.round(W / def.aspect);

  useEffect(() => {
    const cv = ref.current!; renderSection(cv, sec, def, { width: W, mask: true, onLoad: () => setTick(t => t + 1) });
    const sel = sec.layers.find(l => l.id === selectedLayer);
    if (sel) {
      const ctx = cv.getContext('2d')!, b = layerBox(ctx, sel, W, H);
      ctx.save(); ctx.translate(b.cx, b.cy); ctx.rotate((sel.rotation * Math.PI) / 180);
      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.strokeRect(-b.w / 2 - 6, -b.h / 2 - 6, b.w + 12, b.h + 12); ctx.restore();
    }
  }, [sec, def, selectedLayer, tick, H]);

  const pt = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height }; };
  const down = (e: React.PointerEvent) => {
    const p = pt(e), hit = hitTest(ref.current!.getContext('2d')!, sec.layers, W, H, p.x, p.y);
    selectLayer(hit?.layer.id ?? null);
    if (hit) { drag.current = { id: hit.layer.id, dx: p.x - hit.box.cx, dy: p.y - hit.box.cy }; ref.current!.setPointerCapture(e.pointerId); }
  };
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return; const p = pt(e), d = drag.current;
    updateLayer(selected, d.id, { x: Math.min(1, Math.max(0, (p.x - d.dx) / W)), y: Math.min(1, Math.max(0, (p.y - d.dy) / H)) });
  };
  return (
    <div className="editor">
      <div className="hint">{def.label} — drag items to position them</div>
      <canvas ref={ref} className="canvas2d" style={{ aspectRatio: String(def.aspect) }} onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = null)} />
    </div>
  );
}
