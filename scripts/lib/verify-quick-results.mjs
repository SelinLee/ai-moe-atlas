import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { bucketCount, queryBucket, searchDirectory } from '../../src/lib/directory-search.mjs';
import { directoryPageSize as size, maxBrowsePages } from '../../src/lib/directory-pagination.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,16);
const card = ({keywords, action, ...rest}) => rest;

// Resolve references from the emitted files, independently of client code.
// Compare every page with a full scan, including BV IDs found in descriptions,
// creator credits or several different records.
export async function verifyQuickResults(directory, terms) {
  const rows = JSON.parse(await readFile(join(directory, 'index.json'), 'utf8'));
  const revision = digest(rows);
  const expected = new Set(terms);
  for (const row of rows) {
    for (const match of row.keywords.matchAll(/(?=(bv[a-z0-9]{10}))/g)) expected.add(match[1]);
  }
  const count = expected.size;
  const scopes = ['all','ranked', ...new Set(rows.flatMap(row => row.categories))].sort();
  const files = new Set(await readdir(join(directory, 'quick')));
  const cache = new Map();
  let maxBytes = 0, extraPages = 0, checkedPages = 0;

  async function load(folder, key) {
    const file = join(directory, folder, key + '.json');
    if (cache.has(file)) return cache.get(file);
    const bytes = await readFile(file);
    if (folder === 'quick') {
      assert.ok(files.delete(key + '.json'), 'Missing search file: ' + file);
      if (typeof key === 'string' && key.startsWith('p')) extraPages++;
      maxBytes = Math.max(bytes.length, maxBytes);
    }
    const data = JSON.parse(bytes);
    assert.equal(data.revision, revision, 'Stale query data in ' + file);
    cache.set(file, data);
    return data;
  }
  async function readPage(scope, ref) {
    if (typeof ref === 'string') {
      assert.match(ref, /^p[a-f0-9]{16}$/);
      const saved = await load('quick', ref);
      assert.equal(saved.key, ref);
      assert.equal('p' + digest(saved.items), ref);
      return saved.items;
    }
    assert.ok(Array.isArray(ref) && ref.every(i => Number.isSafeInteger(i) && i >= 0));
    const needed = new Set(ref.map(i => Math.floor(i / size)));
    assert.ok(needed.size <= maxBrowsePages, 'Too many requests for one result page');
    const pages = new Map();
    for (const page of needed) {
      const data = await load('browse', scope + '-' + page);
      assert.equal(data.scope, scope);
      assert.equal(data.offset, page * size);
      pages.set(page, data.items);
    }
    return ref.map(i => pages.get(Math.floor(i / size))[i % size]);
  }
  for (let n = 0; n < bucketCount; n++) {
    const data = await load('quick', n);
    for (const [query, result] of Object.entries(data.results)) {
      assert.equal(queryBucket(query), n, 'Misplaced query ' + query);
      assert.ok(expected.delete(query), 'Unexpected query ' + query);
      const matches = searchDirectory(rows, query);
      assert.equal(result.total, matches.length, query);
      assert.deepEqual(result.items, matches.slice(0, size).map(card), 'First page differs for ' + query);
      if (matches.length <= size) {
        assert.equal(result.views, undefined);
        continue;
      }
      assert.deepEqual(Object.keys(result.views).sort(), scopes, 'Incomplete views for ' + query);
      for (const scope of scopes) {
        const selected = scope === 'all' ? matches : scope === 'ranked'
          ? matches.filter(r => r.ranking).sort((a,b) => a.ranking.place - b.ranking.place)
          : matches.filter(r => r.categories.includes(scope));
        const {total, refs} = result.views[scope];
        const description = query + ' / ' + scope;
        assert.equal(total, selected.length, description);
        assert.equal(refs.length, Math.ceil(total / size), description);
        for (const [i, ref] of refs.entries()) {
          if (!i && scope === 'all') {
            assert.equal(ref, null);
            continue;
          }
          const items = await readPage(scope, ref);
          assert.deepEqual(items, selected.slice(i * size, (i + 1) * size).map(card),
            'Incorrect results for ' + description + ', page ' + i);
          checkedPages++;
        }
      }
    }
  }
  assert.equal(expected.size, 0, 'Missing queries: ' + [...expected].slice(0,5).join(', '));
  assert.equal(files.size, 0, 'Stale search files: ' + [...files].slice(0,5).join(', '));
  return {count, maxBytes, extraPages, checkedPages};
}
