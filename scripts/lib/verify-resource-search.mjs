import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { bucketCount, normalizeSearch, queryBucket } from '../../src/lib/directory-search.mjs';
import { unpackRows } from '../../src/lib/resource-paging.mjs';

// The detail list has its own search text, row order and cross-listings.
// Verify the actual published files against that corpus, not the card directory.
export async function verifyResourceSearch(root, commonNames) {
  const dir = join(root, 'resources');
  const {revision, keywords} = JSON.parse(await readFile(join(dir, 'search.json'), 'utf8'));
  let table;
  for (const lang of ['zh','en','ja']) {
    const html = await readFile(join(root, lang, 'resources/index.html'), 'utf8');
    const script = html.match(/<script [^>]*id="resource-rows"[^>]*>([^<]*)<\/script>/);
    assert.ok(script, 'Missing resource directory: ' + lang);
    assert.ok(html.includes('data-revision="' + revision + '"'), 'Mismatched resources: ' + lang);
    if (!table) table = JSON.parse(script[1]);
    else assert.deepEqual(JSON.parse(script[1]), table, 'Resource order differs for ' + lang);
  }
  const rows = unpackRows(table);
  assert.equal(rows.length, keywords.length);
  assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  const expected = new Set(table.names);
  for (const name of commonNames) assert.ok(expected.has(name.replace(/\s+/g, ' ')), 'Missing term: ' + name);
  for (const [i, text] of keywords.entries()) {
    const id = normalizeSearch(rows[i].id);
    assert.ok(text.includes(id), 'Mismatched resource ID: ' + id);
    expected.add(id);
    for (const match of text.matchAll(/(?=(bv[a-z0-9]{10}))/g)) expected.add(match[1]);
  }
  const queries = expected.size;
  const folder = join(dir, 'find');
  assert.equal((await readdir(folder)).length, bucketCount);
  let maxBytes = 0;
  for (let n = 0; n < bucketCount; n++) {
    const bytes = await readFile(join(folder, n + '.json'));
    maxBytes = Math.max(maxBytes, bytes.length);
    const data = JSON.parse(bytes);
    assert.equal(data.revision, revision);
    assert.equal(data.count, rows.length);
    for (const [query, offsets] of Object.entries(data.results)) {
      assert.ok(expected.delete(query), 'Unexpected detail search: ' + query);
      assert.equal(queryBucket(query), n);
      const terms = query.split(/\s+/);
      const matches = [];
      for (const [i, text] of keywords.entries()) {
        if (terms.every(term => text.includes(term))) matches.push(i);
      }
      assert.deepEqual(offsets, matches, 'Detail search differs from the full text index: ' + query);
    }
  }
  assert.equal(expected.size, 0, 'Missing detail searches: ' + [...expected].slice(0,5).join(', '));
  return {records: rows.length, queries, maxBytes};
}
