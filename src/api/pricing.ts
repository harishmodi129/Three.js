import type { Configuration, PriceQuote, ProductDef } from '../types';

/** The UI only knows this interface. Swap Mock for Http without touching components. */
export interface PricingService { quote(config: Configuration): Promise<PriceQuote> }

export class HttpPricingService implements PricingService {
  constructor(private baseUrl: string) {}
  async quote(config: Configuration): Promise<PriceQuote> {
    const r = await fetch(`${this.baseUrl}/quote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) });
    if (!r.ok) throw new Error(`Pricing API ${r.status}`);
    return r.json();
  }
}

/** Mock of what the real backend/CRM would do. Rules live here (server side), never in the UI. */
const RULES = {
  baseBySize: { '5': 129, '6.5': 179, '8': 219 } as Record<string, number>,
  frameUpcharge: { steel: 0, aluminum: 140 } as Record<string, number>,
  imageLayer: 12, textLayer: 6, customRoofColor: 18, customValanceColor: 8,
};
export class MockPricingService implements PricingService {
  constructor(private product: ProductDef, private latencyMs = 250) {}
  async quote(c: Configuration): Promise<PriceQuote> {
    await new Promise(r => setTimeout(r, this.latencyMs));
    const lines = [{ label: `${this.product.title} – ${c.options.size} size`, amount: RULES.baseBySize[c.options.size] ?? 0 }];
    if (RULES.frameUpcharge[c.options.frame]) lines.push({ label: `${c.options.frame} frame upgrade`, amount: RULES.frameUpcharge[c.options.frame] });
    for (const def of this.product.sections) {
      const s = c.sections[def.id];
      const images = s.layers.filter(l => l.type === 'image').length, texts = s.layers.length - images;
      if (s.background.toLowerCase() !== def.defaultBackground) lines.push({ label: `${def.label}: custom color`, amount: def.group === 'Canopy' ? RULES.customRoofColor : RULES.customValanceColor });
      if (images) lines.push({ label: `${def.label}: ${images} logo/image print`, amount: images * RULES.imageLayer });
      if (texts) lines.push({ label: `${def.label}: ${texts} text print`, amount: texts * RULES.textLayer });
    }
    return { currency: 'USD', lines, total: lines.reduce((t, l) => t + l.amount, 0) };
  }
}

export function createPricingService(product: ProductDef): PricingService {
  const url = import.meta.env.VITE_PRICING_URL as string | undefined;
  return url ? new HttpPricingService(url) : new MockPricingService(product);
}
