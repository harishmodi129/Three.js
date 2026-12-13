import { useMemo, useState } from 'react';
import { Editor2D } from './components/Editor2D';
import { Viewer3D } from './components/Viewer3D';
import { Panel } from './components/Panel';
import { MeshMapper } from './components/MeshMapper';
import { usePrice } from './lib/usePrice';
import { useStore } from './store';
import { buildConfigPdf } from './lib/pdf';
import { buildCartItem, createCartAdapter } from './api/shopify';

export default function App() {
  const { product, config } = useStore();
  const { quote, loading } = usePrice();
  const cart = useMemo(createCartAdapter, []);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const embed = new URLSearchParams(location.search).has('embed');

  const addToCart = async () => {
    if (!quote) return; setBusy(true); setMsg('');
    try {
      const ref = `CFG-${Date.now().toString(36).toUpperCase()}`;
      const pdf = buildConfigPdf(product, config, quote, ref);
      // PRODUCTION: upload `pdf` to storage / Shopify Files API and put the returned URL here.
      const pdfUrl = `mock://pdf/${ref}.pdf`;
      await cart.addToCart(buildCartItem(product, config, quote, pdfUrl));
      const a = document.createElement('a'); a.href = URL.createObjectURL(pdf); a.download = `${ref}.pdf`; a.click();
      setMsg('Added to cart ✓ (production PDF downloaded)');
    } catch (e) { setMsg(`Error: ${(e as Error).message}`); } finally { setBusy(false); }
  };

  return (
    <div className={embed ? 'app embed' : 'app'}>
      {!embed && <header><h1>{product.title}</h1></header>}
      <main>
        <section className="left"><Editor2D /><Panel /></section>
        <section className="right">
          <Viewer3D />
          <MeshMapper />
          <div className="summary">
            <ul>{quote?.lines.map((l, i) => <li key={i}><span>{l.label}</span><b>${l.amount.toFixed(2)}</b></li>)}</ul>
            <div className="total"><span>Total</span><b>{loading || !quote ? '…' : `$${quote.total.toFixed(2)}`}</b></div>
            <button className="cta" disabled={busy || loading || !quote} onClick={addToCart}>{busy ? 'Working…' : 'Add to cart'}</button>
            {msg && <p className="msg">{msg}</p>}
            <details><summary>Configuration JSON</summary><pre>{JSON.stringify(config, (k, v) => (k === 'src' ? '<dataURL>' : v), 1)}</pre></details>
          </div>
        </section>
      </main>
    </div>
  );
}
