import { jsPDF } from 'jspdf';
import { renderSection } from './render';
import { take3DSnapshot } from './snapshot';
import type { Configuration, PriceQuote, ProductDef } from '../types';

/** Production sheet: designed to be uploaded and linked to the Shopify order (see _configuration_pdf property). */
export function buildConfigPdf(p: ProductDef, c: Configuration, q: PriceQuote, ref: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;
  const need = (h: number) => { if (y + h > 285) { doc.addPage(); y = 18; } };
  doc.setFontSize(18).text('Production Summary', 14, y); y += 8;
  doc.setFontSize(10).text(`${p.title}  |  SKU ${p.sku}  |  Ref ${ref}  |  ${new Date().toISOString().slice(0, 10)}`, 14, y); y += 8;
  for (const o of p.options) { doc.text(`${o.label}: ${o.choices.find(ch => ch.id === c.options[o.id])?.label}`, 14, y); y += 5; }
  y += 3; doc.setFontSize(12).text('Price', 14, y); y += 6; doc.setFontSize(10);
  for (const l of q.lines) { doc.text(l.label, 14, y); doc.text(`${l.amount.toFixed(2)}`, 190, y, { align: 'right' }); y += 5; need(6); }
  doc.setFont('helvetica', 'bold').text(`Total (${q.currency})`, 14, y); doc.text(q.total.toFixed(2), 190, y, { align: 'right' }); doc.setFont('helvetica', 'normal'); y += 8;
  const snap = take3DSnapshot();
  if (snap) { need(95); doc.addImage(snap, 'PNG', 14, y, 120, 90); y += 96; }
  for (const def of p.sections) {
    const s = c.sections[def.id], w = def.aspect > 5 ? 180 : 80, h = w / def.aspect;
    need(h + 20);
    doc.setFontSize(11).text(`${def.label}  (background ${s.background})`, 14, y); y += 3;
    const cv = document.createElement('canvas'); renderSection(cv, s, def, { width: 1200, mask: def.shape === 'triangle' });
    doc.setDrawColor(200).rect(14, y, w, h); doc.addImage(cv.toDataURL('image/png'), 'PNG', 14, y, w, h); y += h + 4;
    doc.setFontSize(9);
    for (const l of s.layers) { need(5); doc.text(l.type === 'text' ? `• Text "${l.text}" ${l.font} ${l.color} @ (${l.x.toFixed(2)}, ${l.y.toFixed(2)}) rot ${l.rotation}°` : `• Image ${l.name} @ (${l.x.toFixed(2)}, ${l.y.toFixed(2)}) width ${(l.width * 100).toFixed(0)}%`, 16, y); y += 4.5; }
    y += 4;
  }
  return doc.output('blob');
}
