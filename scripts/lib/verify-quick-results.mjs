import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bucketCount, queryBucket, searchDirectory } from '../../src/lib/directory-search.mjs';
import { directoryPageSize } from '../../src/lib/directory-pagination.mjs';

// Compare every emitted query with a full scan, including BV IDs found in
// descriptions, creator credits or several different records.
export async function verifyQuickResults(directory, terms) {
  const rows = JSON.parse(await readFile(join(directory, 'index.json'), 'utf8'));
  const revision = createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0,16);
  const expected = new Set(terms);
  for (const row of rows) {
    for (const match of row.keywords.matchAll(/(?=(bv[a-z0-9]{10}))/g)) expected.add(match[1]);
  }
  const count = expected.size;
  let maxBytes = 0;
  for (let n = 0; n < bucketCount; n++) {
    const file = join(directory, 'quick', n + '.json');
    const bytes = await readFile(file);
    maxBytes = Math.max(bytes.length, maxBytes);
    const data = JSON.parse(bytes);
    assert.equal(data.revision, revision, 'Stale query data in ' + file);
    for (const [query, result] of Object.entries(data.results)) {
      assert.equal(queryBucket(query), n, 'Misplaced query ' + query);
      assert.ok(expected.delete(query), 'Unexpected query ' + query);
      const matches = searchDirectory(rows, query);
      const items = matches.slice(0, directoryPageSize).map(({keywords, action, ...card}) => card);
      assert.deepEqual(result, {total: matches.length, items}, 'Quick search differs from full search: ' + query);
    }
  }
  assert.equal(expected.size, 0, 'Missing queries: ' + [...expected].slice(0,5).join(', '));
  return {count, maxBytes};
}
