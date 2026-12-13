# Product Configurator (10x10 Canopy Tent)

React + TypeScript + Three.js + Zustand. 2D editor, 3D preview, mock pricing API, Shopify cart adapter, production PDF, iframe-embeddable.

```bash
npm install && npm run dev        # http://localhost:5173
npm run build                     # typecheck + production build (deploy dist/ to Vercel/Netlify)
```
- **Single-atlas GLBs (e.g. `Tent 6.5_6.5.glb`):** the fabric is ONE mesh with one UV atlas. `src/lib/atlas.ts` detects the roof/valance islands from the geometry, fits a canvas→UV transform per island (handles rotation/mirroring) and paints all sections into one 2048² texture; clicking the tent in 3D maps the UV hit back to a section. Verify any GLB with `npm run check:glb -- "public/Tent 10_10.glb"` (expects `OK: 8 printable sections detected`).
- **GLB files with separate panel meshes:** put them in `public/` (spaces in names are fine) and list one per size in `src/products/canopy.ts` → `models`. Meshes are auto-mapped by name (`roof front`, `valance_left`, …); anything else can be assigned in the in-app **3D mesh mapping** panel (saved in localStorage; copy the result into `meshMap` to make it permanent). GLB meshes need UVs on the printable parts.
- **Embed:** `<iframe src="https://YOUR-DEMO/?embed=1" style="width:100%;height:1100px;border:0"></iframe>` (see `public/embed-demo.html`).

## Architecture

```
types.ts            ProductDef (static) vs Configuration (dynamic, serializable JSON)
products/canopy.ts  Product definition: sections, options, palette, fonts, GLB mapping, Shopify variant ids
store.ts            Zustand store; the Configuration is the ONLY source of truth; immutable updates
lib/render.ts       renderSection(): one Canvas2D renderer used by 2D editor, 3D textures AND the PDF
components/         Editor2D (drag/position), Viewer3D (Three.js), Panel (generic controls)
api/pricing.ts      PricingService interface + MockPricingService / HttpPricingService
api/shopify.ts      CartAdapter interface + PostMessage / ShopifyAjax / Mock adapters
lib/pdf.ts          Production summary PDF (jsPDF)
```

### Key decisions
- **2D/3D sync:** both views read the same `Configuration`. Each section is rendered to a canvas by `renderSection`; the 3D viewer wraps that canvas in a `CanvasTexture` and only redraws sections whose state reference changed. 3D → 2D: clicking a panel in 3D selects that section in the editor. Because the PDF uses the same renderer, what the customer sees is what production gets.
- **Reusability:** adding a product = a new `ProductDef` (sections with aspect/shape, options, GLB mesh map). The store, editor, viewer, pricing, cart and PDF are product-agnostic.
- **Structured data:** `Configuration` has a `schema` version, option choices and per-section `{background, layers[]}` with normalized (0–1) coordinates, so it is resolution-independent.
- **Pricing:** UI never computes prices. `PricingService.quote(config)` returns line items + total (debounced). The mock encodes variant base prices (steel/aluminum) plus dynamic add-ons (per image, per text, custom colors). Set `VITE_PRICING_URL` to switch to a real HTTP API with no UI change.
- **Shopify:** `buildCartItem` maps the frame choice to a variant id and attaches hidden line-item properties (`_configuration` JSON, `_quote`, `_configuration_pdf`). Adapter is chosen by context: `postMessage` to the host page when in an iframe (host theme calls `/cart/add.js`), Ajax Cart API on a storefront, mock otherwise.
- **Performance:** render-on-demand (no continuous WebGL loop), per-section texture invalidation, debounced pricing, capped pixel ratio, single-file renderer.

### Going to production (intentionally mocked here)
1. **Price integrity:** Shopify can't accept a client-supplied price. Use one of: price-tier variants, a Cart Transform Function / Shopify Functions reading `_quote`/`_configuration`, or Draft Orders from a backend. The server must re-quote from `_configuration` and never trust the client total.
2. Upload the PDF and uploaded images to storage/Shopify Files and store URLs instead of data URLs; attach the PDF link to the order (order metafield/webhook).
3. Validate image resolution/DPI for dye-sublimation print.

### Known limitations
Layers are positioned by drag + sliders (no on-canvas resize/rotate handles); the 3D selection highlight is not drawn; no undo/redo; tests not included.
