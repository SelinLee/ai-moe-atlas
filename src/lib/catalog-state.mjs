export function readFilters(search, models) {
  const p = new URLSearchParams(search);
  const model = p.get('model') ?? 'all';
  const style = p.get('style') ?? 'all';
  const kind = p.get('kind') ?? 'all';
  return {
    q: (p.get('q') ?? '').slice(0, 200),
    model: models.includes(model) ? model : 'all',
    style: ['anime', 'pixel', 'mascot'].includes(style) ? style : 'all',
    kind: ['collected', 'portrait', 'reference'].includes(kind) ? kind : 'all',
  };
}
export function filterURL(href, state) {
  const url = new URL(href);
  for (const key of ['q', 'model', 'style', 'kind']) {
    const value = state[key];
    if (value && (key === 'q' || value !== 'all')) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  return url;
}
