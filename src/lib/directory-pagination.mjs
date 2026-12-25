// Shared by static routes, the server-rendered first screen and post-build checks.
export const directoryPageSize = 30;

// Each visible result page may reuse a few existing browse responses. Widely
// scattered hits get their own page to keep the number of requests bounded.
export const maxBrowsePages = 4;

/** @template T @param {T[]} rows @param {string} scope @returns {T[]} */
export function scopeRows(rows, scope) {
  if (scope === 'all') return rows;
  if (scope === 'ranked') {
    return rows.filter(row => row.ranking).sort((a, b) => a.ranking.place - b.ranking.place);
  }
  return rows.filter(row => row.categories.includes(scope));
}
