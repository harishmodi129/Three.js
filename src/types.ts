/** ---------- Product definition (static, per product, would come from a CMS/JSON) ---------- */
export interface SectionDef {
  id: string; label: string; group: string;
  aspect: number;                 // width / height of the printable area
  shape: 'rect' | 'triangle';
  defaultBackground: string;
}
export interface ChoiceDef { id: string; label: string; swatch?: string }
export interface ModelDef { url: string; feet?: number; fabricMaterial?: string; meshMap?: Record<string, string>; frameMeshPattern?: string }
export interface OptionDef { id: string; label: string; choices: ChoiceDef[] }
export interface ProductDef {
  id: string; title: string; sku: string;
  sections: SectionDef[]; options: OptionDef[];
  palette: string[]; fonts: string[];
  /** Shopify variant per option combination, key = choice ids joined by '|' in option order. */
  variants: Record<string, string>;
  /** Optional GLB per choice of `modelOption`. meshMap: GLB mesh name -> section id (optional, auto-detected otherwise). */
  modelOption?: string; models?: Record<string, ModelDef>;
}

/** ---------- Configuration (dynamic, serializable, the single source of truth) ---------- */
interface LayerBase { id: string; x: number; y: number; rotation: number } // x,y: 0..1 centre of layer
export interface TextLayer extends LayerBase { type: 'text'; text: string; font: string; color: string; size: number } // size = fraction of height
export interface ImageLayer extends LayerBase { type: 'image'; src: string; name: string; width: number }                // width = fraction of width
export type Layer = TextLayer | ImageLayer;
export interface SectionState { background: string; layers: Layer[] }
export interface Configuration {
  schema: 1; productId: string;
  options: Record<string, string>;            // optionId -> choiceId
  sections: Record<string, SectionState>;     // sectionId -> state
}

/** ---------- Pricing ---------- */
export interface PriceLine { label: string; amount: number }
export interface PriceQuote { currency: string; lines: PriceLine[]; total: number }

export type LayerPatch = Partial<Omit<TextLayer, 'type'> & Omit<ImageLayer, 'type'>>;
