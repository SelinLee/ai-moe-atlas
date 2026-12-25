import type { APIRoute } from 'astro';
import { locales } from '../../../../lib/i18n';
import { categories } from '../../../../lib/resources';
import { directoryIndex, directoryPageSize, directoryRevision } from '../../../../lib/directory';

// Ordinary browsing only needs the cards that are currently visible. Keep the
// full index available at its existing URL for free-text queries and API users.
export function getStaticPaths() {
  return locales.flatMap(lang => {
    const rows = directoryIndex(lang);
    const revision = directoryRevision(rows);
    return (['all', ...categories, 'ranked'] as const).flatMap(scope => {
      const matches = scope === 'all' ? rows : scope === 'ranked'
        ? rows.filter(row => row.ranking).sort((a, b) => a.ranking!.place - b.ranking!.place)
        : rows.filter(row => row.categories.includes(scope));
      const total = matches.length;
      return Array.from({ length: Math.max(1, Math.ceil(total / directoryPageSize)) }, (_, page) => {
        const offset = page * directoryPageSize;
        const items = matches.slice(offset, offset + directoryPageSize).map(({keywords, action, ...card}) => card);
        return {
          params: {lang, batch: scope + '-' + page},
          props: {revision, scope, offset, total, items},
        };
      });
    });
  });
}

export const GET: APIRoute = ({props}) => Response.json(props);
