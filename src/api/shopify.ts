import type { Configuration, PriceQuote, ProductDef } from '../types';

export interface CartItem { variantId: string; quantity: number; properties: Record<string, string> }
export interface CartAdapter { addToCart(item: CartItem): Promise<void> }

/** Properties starting with "_" are hidden from the customer's cart UI but kept on the order line item. */
export function buildCartItem(p: ProductDef, c: Configuration, q: PriceQuote, pdfUrl: string): CartItem {
  const label = (oid: string) => { const o = p.options.find(x => x.id === oid)!; return o.choices.find(ch => ch.id === c.options[oid])!.label; };
  return {
    variantId: p.variants[p.options.map(o => c.options[o.id]).join('|')],
    quantity: 1,
    properties: {
      Size: label('size'), Frame: label('frame'),
      _configuration: JSON.stringify(c),            // structured data for production
      _quote: JSON.stringify(q),                    // price the customer saw; server MUST re-validate
      _configuration_pdf: pdfUrl,                   // upload PDF to storage/Files API, store URL here
    },
  };
}

/** Inside an iframe: ask the host page (theme JS) to add to cart. Host owns the cart. */
export class PostMessageCartAdapter implements CartAdapter {
  async addToCart(item: CartItem) { window.parent.postMessage({ source: 'configurator', type: 'add-to-cart', payload: item }, '*'); }
}
/** Same-origin on a Shopify storefront: Ajax Cart API. */
export class ShopifyAjaxCartAdapter implements CartAdapter {
  async addToCart(item: CartItem) {
    const r = await fetch('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ id: Number(item.variantId), quantity: item.quantity, properties: item.properties }] }) });
    if (!r.ok) throw new Error(`Shopify cart ${r.status}`);
  }
}
/** Demo mode: logs payload and keeps a fake cart in localStorage. */
export class MockCartAdapter implements CartAdapter {
  async addToCart(item: CartItem) {
    console.info('[mock cart] add', item);
    const cart = JSON.parse(localStorage.getItem('mock-cart') || '[]'); cart.push(item); localStorage.setItem('mock-cart', JSON.stringify(cart));
  }
}
export function createCartAdapter(): CartAdapter {
  if (window.parent !== window) return new PostMessageCartAdapter();
  if (location.hostname.endsWith('myshopify.com')) return new ShopifyAjaxCartAdapter();
  return new MockCartAdapter();
}
