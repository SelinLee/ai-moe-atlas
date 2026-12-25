import { createHash } from 'node:crypto';
import { bucketCount, normalizeSearch, orderSearchResults, queryBucket, searchDirectory } from './directory-search.mjs';
import { directoryPageSize, maxBrowsePages, scopeRows } from './directory-pagination.mjs';
import { artworkRevisions, revisionTerms } from './revision-terms.mjs';

// These are shortcuts into the ordinary index. Adding a term here cannot
// introduce a new alias, credit or match absent from the complete search.
export function quickTerms(entities, characters) {
  const names = [
    ...entities.flatMap(e => [e.id, e.name, e.provider, ...e.name.split(' / ')]),
    ...characters.flatMap(c => [c.author, ...c.attribution.map(a => a.name), ...Object.values(c.name)]),
    ...artworkRevisions.flatMap(rev => {
      const family = characters.find(c => c.id === rev.characterId)?.entity;
      const entity = entities.find(e => e.id === family);
      return entity ? revisionTerms(rev, family, entity.name.split(' / ')[0]) : [];
    }),
    '千问', '千問', '豆包', '克劳德', '克勞德', '海螺娘', '大肥鱼', '大肥魚', '鲸鱼娘', '鯨魚娘', 'クジラ娘',
    'whale girl', 'fat fish', 'blue fat fish', '深度求索', 'deep seek', '人是猫', '白饭', '人は猫', '白いご飯',
    'humans are cats', 'plain rice',
  ];
  return [...new Set(names.filter(Boolean).map(s => normalizeSearch(s.trim())).filter(Boolean))];
}

const asCard = ({keywords, action, ...card}) => card;

function pagination(rows, revision) {
  const pages = new Map();
  const positions = new Map();
  const scopes = new Set(['all', 'ranked', ...rows.flatMap(row => row.categories)]);
  function reference(scope, items) {
    if (!positions.has(scope)) {
      positions.set(scope, new Map(scopeRows(rows, scope).map((row, i) => [row, i])));
    }
    const offsets = items.map(row => positions.get(scope).get(row));
    const needed = new Set(offsets.map(i => Math.floor(i / directoryPageSize)));
    if (needed.size <= maxBrowsePages) return offsets;

    const cards = items.map(asCard);
    const key = 'p' + createHash('sha256').update(JSON.stringify(cards)).digest('hex').slice(0,16);
    pages.set(key, {revision, key, items: cards});
    return key;
  }

  function views(matches) {
    const result = Object.create(null);
    for (const scope of scopes) {
      const selected = scopeRows(matches, scope);
      const refs = [];
      for (let offset = 0; offset < selected.length; offset += directoryPageSize) {
        // Page zero of the unfiltered view is already in the query response.
        refs.push(!offset && scope === 'all' ? null :
          reference(scope, selected.slice(offset, offset + directoryPageSize)));
      }
      result[scope] = {total: selected.length, refs};
    }
    return result;
  }
  return { pages, views };
}

export function quickResults(rows, terms, revision) {
  const buckets = Array.from({length: bucketCount}, () => ({ revision, results: Object.create(null) }));
  const { pages, views } = pagination(rows, revision);
  function put(query, matches) {
    const items = matches.slice(0, directoryPageSize).map(asCard);
    const result = { total: matches.length, items };
    if (matches.length > directoryPageSize) result.views = views(matches);
    buckets[queryBucket(query)].results[query] = result;
  }
  for (const name of terms) put(name, searchDirectory(rows, name));

  // A BV ID can occur in multiple records, including attribution links.
  // Index every occurrence, retaining each row at most once per query.
  const videos = new Map();
  for (const row of rows) {
    const ids = new Set([...row.keywords.matchAll(/(?=(bv[a-z0-9]{10}))/g)].map(m => m[1]));
    for (const id of ids) {
      if (!videos.has(id)) videos.set(id, []);
      videos.get(id).push(row);
    }
  }
  for (const [id, matches] of videos) put(id, orderSearchResults(matches, id));
  return { buckets, pages };
}
