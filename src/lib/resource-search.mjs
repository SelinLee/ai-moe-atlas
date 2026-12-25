import { bucketCount, isVideoId, normalizeSearch, queryBucket } from './directory-search.mjs';

const queryKey = text => normalizeSearch(text).trim().replace(/\s+/g, ' ');

export function resourceNames(terms, resources) {
  const names = [...terms, ...resources.map(r => r.publisher)];
  return [...new Set(names.filter(Boolean).map(queryKey).filter(Boolean))];
}

// Unlike the card directory, the detail list has its own corpus and sorting.
// Only publish matching row positions. The original type, category and sort
// logic still runs on the client, including cross-listed resources.
export function resourceBuckets(rows, keywords, names, revision) {
  const buckets = Array.from({length:bucketCount}, () => ({
    revision, count: rows.length, results: Object.create(null),
  }));
  function hits(key) {
    return buckets[queryBucket(key)].results[key] ??= [];
  }
  // BV IDs can occur in titles, credits and links in other records.
  for (const [i, text] of keywords.entries()) {
    const ids = new Set([...text.matchAll(/(?=(bv[a-z0-9]{10}))/g)].map(m => m[1]));
    for (const id of ids) hits(id).push(i);
  }
  for (const key of new Set([...names, ...rows.map(r => queryKey(r.id))])) {
    if (isVideoId(key)) continue;
    const terms = key.split(' ');
    const matches = hits(key);
    for (let i = 0; i < keywords.length; i++) {
      if (terms.every(term => keywords[i].includes(term))) matches.push(i);
    }
  }
  return buckets;
}
