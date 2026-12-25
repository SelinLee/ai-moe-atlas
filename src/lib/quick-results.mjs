import { bucketCount, normalizeSearch, orderSearchResults, queryBucket, searchDirectory } from './directory-search.mjs';
import { directoryPageSize } from './directory-pagination.mjs';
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

export function quickResults(rows, terms, revision) {
  const buckets = Array.from({length: bucketCount}, () => ({ revision, results: Object.create(null) }));
  function put(query, matches) {
    const items = matches.slice(0, directoryPageSize).map(({keywords, action, ...card}) => card);
    buckets[queryBucket(query)].results[query] = { total: matches.length, items };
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
  return buckets;
}
