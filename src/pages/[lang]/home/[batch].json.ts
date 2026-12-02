import type { APIRoute } from 'astro';
import { locales } from '../../../lib/i18n';
import { directoryIndex } from '../../../lib/directory';
import { homeBatchCount, homeShelfPools } from '../../../lib/home-shelves';

export function getStaticPaths() {
  return locales.flatMap(lang => {
    const pools = Object.entries(homeShelfPools(lang, directoryIndex(lang)));
    return Array.from({length: homeBatchCount}, (_, batch) => {
      // Large shelves are spread across files. One small request can fill the whole homepage.
      const shelves = Object.fromEntries(pools.map(([key, rows]) => {
        const candidates = rows.length >= homeBatchCount * 8
          ? rows.filter((_, i) => i % homeBatchCount === batch) : rows;
        return [key, candidates.map(({keywords, action, ...card}) => card)];
      }));
      return {params: {lang, batch: String(batch)}, props: {shelves}};
    });
  });
}

export const GET: APIRoute = ({props}) => Response.json(props.shelves);
