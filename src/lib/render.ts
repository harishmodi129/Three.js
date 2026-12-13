import type { Layer, SectionDef, SectionState } from '../types';

/**
 * Single rendering function used by the 2D editor, the 3D textures AND the PDF.
 * That is what guarantees 2D/3D/PDF can never drift apart.
 */
const imgCache = new Map<string, HTMLImageElement>();
export function getImage(src: string, onLoad?: () => void): HTMLImageElement | null {
  let img = imgCache.get(src);
  if (!img) { img = new Image(); img.onload = () => onLoad?.(); img.src = src; imgCache.set(src, img); }
  return img.complete && img.naturalWidth ? img : null;
}

export interface Box { cx: number; cy: number; w: number; h: number }
export function layerBox(ctx: CanvasRenderingContext2D, l: Layer, W: number, H: number): Box {
  if (l.type === 'text') {
    ctx.font = `${l.size * H}px ${l.font}`;
    return { cx: l.x * W, cy: l.y * H, w: Math.max(ctx.measureText(l.text).width, 10), h: l.size * H };
  }
  const img = getImage(l.src); const w = l.width * W;
  return { cx: l.x * W, cy: l.y * H, w, h: img ? (w * img.naturalHeight) / img.naturalWidth : w };
}

export function renderSection(canvas: HTMLCanvasElement, state: SectionState, def: SectionDef, opts: { width: number; mask?: boolean; onLoad?: () => void }) {
  const W = opts.width, H = Math.round(W / def.aspect);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H); ctx.save();
  if (opts.mask && def.shape === 'triangle') { ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, H); ctx.lineTo(W / 2, 0); ctx.closePath(); ctx.clip(); }
  ctx.fillStyle = state.background; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const l of state.layers) {
    const b = layerBox(ctx, l, W, H);
    ctx.save(); ctx.translate(b.cx, b.cy); ctx.rotate((l.rotation * Math.PI) / 180);
    if (l.type === 'text') { ctx.font = `${l.size * H}px ${l.font}`; ctx.fillStyle = l.color; ctx.fillText(l.text, 0, 0); }
    else { const img = getImage(l.src, opts.onLoad); if (img) ctx.drawImage(img, -b.w / 2, -b.h / 2, b.w, b.h); }
    ctx.restore();
  }
  ctx.restore();
}

export function hitTest(ctx: CanvasRenderingContext2D, layers: Layer[], W: number, H: number, px: number, py: number) {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i], b = layerBox(ctx, l, W, H), a = (-l.rotation * Math.PI) / 180;
    const dx = px - b.cx, dy = py - b.cy;
    const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(rx) <= b.w / 2 && Math.abs(ry) <= b.h / 2) return { layer: l, box: b };
  }
  return null;
}
