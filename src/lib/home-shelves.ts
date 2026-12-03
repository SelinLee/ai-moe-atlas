import { resources } from './resources';
import channels from '../../content/project-video-channels.json';
import { path } from './paths';
import type { SearchResult } from './directory';
import type { Locale } from './i18n';

export const homeBatchCount = 16;
export const homeCategories = ['interactive', 'characters', 'animation', 'songs', 'comics', 'stickers', 'rigs', 'personas', 'sources', 'references'] as const;

export function homeShelfPools(lang: Locale, rows: SearchResult[]) {
  const dated = resources.filter(r => r.addedAt).sort((a, b) =>
    b.addedAt!.localeCompare(a.addedAt!) || (b.publicationDate ?? '').localeCompare(a.publicationDate ?? '') || a.id.localeCompare(b.id));
  // Include ties on the fourth entry's intake date so a whole new batch can rotate.
  const resourcePrefix = path(`${lang}/resources/`);
  const byId = new Map(rows.filter(row => row.href.startsWith(resourcePrefix)).map(row => [row.href.split('#')[1], row]));
  const recent = dated.filter((r, i) => i < 4 || r.addedAt === dated[3].addedAt)
    .flatMap(r => byId.get(r.id) ?? []);
  const pools: Record<string, SearchResult[]> = {recent};
  for (const category of homeCategories) {
    pools[category] = rows.filter(row => row.categories[0] === category);
  }
  // These sheets have dedicated homepage galleries. Channel profiles have permanent links.
  pools.references = rows.filter(row => row.categories.includes('references') &&
    !channels.some(channel => channel.url === row.sourceHref) &&
    !row.href.startsWith(path(`${lang}/chibi/`)) && !row.href.startsWith(path(`${lang}/references/`)));
  return pools;
}
