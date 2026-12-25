import type { APIRoute } from 'astro';
import { locales } from '../../../../lib/i18n';
import { characters, entities } from '../../../../lib/data';
import { directoryIndex, directoryRevision } from '../../../../lib/directory';
import { quickResults, quickTerms } from '../../../../lib/quick-results.mjs';

export function getStaticPaths() {
  const terms = quickTerms(entities, characters);
  return locales.flatMap(lang => {
    const rows = directoryIndex(lang);
    const {buckets, pages} = quickResults(rows, terms, directoryRevision(rows));
    return [...buckets.map((data, i) => [String(i), data] as const), ...pages].map(([bucket, data]) => ({
      params: {lang, bucket}, props: {data},
    }));
  });
}

export const GET: APIRoute = ({props}) => Response.json(props.data);
