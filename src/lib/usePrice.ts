import { useEffect, useMemo, useState } from 'react';
import { createPricingService } from '../api/pricing';
import { useStore } from '../store';
import type { PriceQuote } from '../types';

export function usePrice() {
  const { config, product } = useStore();
  const service = useMemo(() => createPricingService(product), [product]);
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let stale = false; setLoading(true);
    const t = setTimeout(() => service.quote(config).then(q => !stale && setQuote(q)).catch(console.error).finally(() => !stale && setLoading(false)), 300); // debounce
    return () => { stale = true; clearTimeout(t); };
  }, [config, service]);
  return { quote, loading };
}
