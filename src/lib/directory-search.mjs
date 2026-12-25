// The same normalized words and stable ranking serve live and precomputed results.
/** @param {string} value */
export const normalizeSearch = value => value.normalize('NFKC').toLowerCase();

/**
 * @template {{title:string}} T
 * @param {T[]} rows
 * @param {string} query
 * @returns {T[]}
 */
export function orderSearchResults(rows, query) {
  function score(row) {
    const title = normalizeSearch(row.title);
    return title === query ? 0 : title.includes(query) ? 1 : 2;
  }
  return rows.sort((a, b) => score(a) - score(b));
}

/**
 * @template {{title:string, categories:string[], keywords:string, ranking?:{place:number}}} T
 * @param {T[]} rows
 * @param {string} query
 * @returns {T[]}
 */
export function searchDirectory(rows, query, category = '', ranked = false) {
  const terms = query.split(/\s+/).filter(Boolean);
  const matches = rows.filter(row => (!category || row.categories.includes(category))
    && terms.every(term => row.keywords.includes(term)));
  if (ranked) return matches.filter(row => row.ranking).sort((a, b) => a.ranking.place - b.ranking.place);
  return orderSearchResults(matches, query);
}

export const isVideoId = query => /^bv[a-z0-9]{10}$/.test(query);
export const bucketCount = 256;

// Keep file paths independent of arbitrary user input. Look up the full key
// inside the file, so unrelated queries in the same bucket remain distinct.
export function queryBucket(query) {
  let n = 0;
  for (let i = 0; i < query.length; i++) n = (31 * n + query.charCodeAt(i)) % bucketCount;
  return n;
}
