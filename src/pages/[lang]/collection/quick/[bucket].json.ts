import type { APIRoute } from 'astro';
import { locales } from '../../../../lib/i18n';
import { characters, entities } from '../../../../lib/data';
import { directoryIndex, directoryRevision } from '../../../../lib/directory';
import { quickResults, quickTerms } from '../../../../lib/quick-results.mjs';

export function getStaticPaths() {
  const terms = quickTerms(entities, characters);
  return locales.flatMap(lang => {
    const rows = directoryIndex(lang);
    return quickResults(rows, terms, directoryRevision(rows)).map((data, bucket) => ({
      params: {lang, bucket: String(bucket)}, props: {data},
    }));
  });
}

export const GET: APIRoute = ({props}) => Response.json(props.data);
