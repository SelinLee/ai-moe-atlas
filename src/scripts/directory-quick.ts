import { maxBrowsePages, scopeRows } from '../lib/directory-pagination.mjs';
import { queryBucket } from '../lib/directory-search.mjs';
import type { CardData } from './resource-card';

type Page = { total: number; items: CardData[] };
type View = { total: number; refs: (string | number[] | null)[] };
type Bucket = {
  revision: string;
  results?: Record<string, Page & {views?: Record<string, View>}>;
  key?: string;
  items?: CardData[];
};
export type QuickPage = Page & { next?: (offset: number) => Promise<CardData[]> };

// Snapshot the selected view before requesting anything. A pending response
// must never read a different category from a later navigation.
export function quickLookup(options: {
  pageSize: number;
  revision: string;
  validCategory: (value: string) => boolean;
  fetchBucket: (key: string) => Promise<Bucket>;
  browse: (offset: number, scope: string) => Promise<Page>;
}) {
  const {pageSize, revision, validCategory, fetchBucket, browse} = options;
  function valid(items: CardData[], length: number) {
    return Array.isArray(items) && items.length === length && items.every(row =>
      typeof row?.title === 'string' && typeof row.sourceHref === 'string' &&
      typeof row.href === 'string' && validCategory(row.categories?.[0]));
  }

  async function resolvePage(scope: string, view: View, offset: number) {
    const length = Math.min(view.total - offset, pageSize);
    const ref = view.refs[offset / pageSize];
    if (typeof ref === 'string' && /^p[a-f0-9]{16}$/.test(ref)) {
      const data = await fetchBucket(ref);
      if (data?.revision !== revision || data.key !== ref || !data.items || !valid(data.items, length)) {
        throw new Error('Incompatible search page');
      }
      return data.items;
    }
    if (!Array.isArray(ref) || ref.length !== length ||
        !ref.every(i => Number.isSafeInteger(i) && i >= 0) || new Set(ref).size !== length) {
      throw new Error('Invalid search offsets');
    }
    const start = (i: number) => i - i % pageSize;
    const offsets = [...new Set(ref.map(start))];
    if (offsets.length > maxBrowsePages) throw new Error('Too many browse pages');
    const pages = new Map(await Promise.all(offsets.map(async i => [i, await browse(i, scope)] as const)));
    const items = ref.map(i => pages.get(start(i))!.items[i % pageSize]);
    if (!valid(items, length)) throw new Error('Incomplete search page');
    return items;
  }

  return async function lookup(query: string, scope: string): Promise<QuickPage | undefined> {
    const data = await fetchBucket(String(queryBucket(query)));
    const result = data?.results?.[query];
    if (data?.revision !== revision || !result || !Number.isSafeInteger(result.total) || result.total < 0 ||
        !valid(result.items, Math.min(result.total, pageSize))) return;
    if (result.total <= pageSize) {
      const items = scopeRows(result.items, scope);
      return {total: items.length, items};
    }
    if (!result.views || result.views.all?.total !== result.total || result.views.all.refs?.[0] !== null) return;
    const view: View | undefined = result.views[scope];
    if (!view || !Array.isArray(view.refs) || !Number.isSafeInteger(view.total) || view.total < 0 ||
        view.total > result.total || view.refs.length !== Math.ceil(view.total / pageSize)) return;
    if (!view.total) return {total: 0, items: []};
    const next = (offset: number) => resolvePage(scope, view, offset);
    return {total: view.total, items: scope === 'all' ? result.items : await next(0), next};
  };
}
