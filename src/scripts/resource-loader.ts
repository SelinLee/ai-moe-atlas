import type { ResourceRow } from '../lib/resource-pages';
import { isVideoId, normalizeSearch, queryBucket } from '../lib/directory-search.mjs';

export function resourceLoader(list: HTMLElement, index: HTMLElement, rows: ResourceRow[], pageSize: number, names: string[]) {
  const revision = list.dataset.revision!;
  const first = [...list.children].map(card => card.cloneNode(true) as HTMLElement);
  const cache = new Map<number, Promise<HTMLElement[]>>();
  let keywords: Promise<string[]> | undefined;
  const known = new Set([...names, ...rows.map(row => normalizeSearch(row.id))]);
  let recent: {key: string; matches: Set<number>} | undefined;

  async function get(path: string) {
    const url = new URL(path, location.href);
    url.searchParams.set('v', revision);
    const response = await fetch(url, { mode: 'same-origin', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(String(response.status));
    return response;
  }

  async function quickSearch(key: string) {
    const url = new URL('find/' + queryBucket(key) + '.json', new URL(index.dataset.search!, location.href));
    const data = await (await get(url.href)).json();
    const hits = data?.results?.[key];
    if (data?.revision !== revision || data.count !== rows.length || !Array.isArray(hits) ||
        !hits.every((n, i) => Number.isSafeInteger(n) && n >= 0 && n < rows.length && (!i || n > hits[i-1]))) return;
    return new Set<number>(hits);
  }

  async function searchIndex(terms: string[]) {
    const key = terms.join(' ');
    if (!keywords && (known.has(key) || isVideoId(key))) {
      if (recent?.key === key) return recent.matches;
      const matches = await quickSearch(key).catch(() => undefined);
      if (matches) {
        recent = {key, matches};
        return matches;
      }
    }
    return keywords ??= get(index.dataset.search!).then(async response => {
      const data = await response.json();
      if (data.revision !== revision || data.keywords?.length !== rows.length ||
          !data.keywords.every((value: unknown) => typeof value === 'string')) {
        throw new Error('Incompatible resource index');
      }
      return data.keywords as string[];
    }).catch(error => {
      keywords = undefined;
      throw error;
    });
  }

  async function loadPage(page: number) {
    const response = await get(`${index.dataset.pages}${page}/`);
    // Only reuse the generated articles. Keep page scripts, navigation and other
    // assets inert, and never mix different deployments in a set of results.
    const template = document.createElement('template');
    template.innerHTML = await response.text();
    const grid = template.content.querySelector<HTMLElement>('#resource-list');
    const start = (page - 1) * pageSize;
    const cards = [...grid?.querySelectorAll<HTMLElement>(':scope > article') ?? []];
    if (grid?.dataset.revision !== revision || grid.dataset.page !== String(page) ||
        cards.length !== Math.min(pageSize, rows.length - start) ||
        cards.some((card, i) => card.id !== rows[start + i].id)) {
      throw new Error('Incompatible resource page');
    }
    return cards;
  }

  function cachedPage(page: number) {
    if (page === 1) return Promise.resolve(first);
    const request = cache.get(page) ?? loadPage(page).catch(error => {
      if (cache.get(page) === request) cache.delete(page);
      throw error;
    });
    cache.delete(page);
    cache.set(page, request);
    if (cache.size > 24) cache.delete(cache.keys().next().value!);
    return request;
  }

  async function articles(indices: number[], current: () => boolean) {
    const pageFor = (i: number) => Math.floor(i / pageSize) + 1;
    const pages = [...new Set(indices.map(pageFor))];
    const loaded = new Map<number, HTMLElement[]>();
    // Sparse matches can span many pages. Stop scheduling work for older queries.
    async function next() {
      while (current() && pages.length) {
        const page = pages.shift()!;
        loaded.set(page, await cachedPage(page));
      }
    }
    await Promise.all(Array.from({ length: Math.min(6, pages.length) }, next));
    return current() ? indices.map(i => loaded.get(pageFor(i))![i % pageSize].cloneNode(true)) : [];
  }
  return { searchIndex, articles };
}
