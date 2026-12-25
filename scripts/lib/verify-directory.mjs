import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { directoryPageSize } from '../../src/lib/directory-pagination.mjs';

// Derive expectations from the public index independently of the page builder.
// Check the complete cards so covers, attribution, source links and ranks agree.
export async function verifyDirectory(directory) {
  const rows = JSON.parse(await readFile(join(directory, 'index.json'), 'utf8'));
  const revision = createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0,16);
  const categories = new Set(rows.flatMap(row => row.categories));
  const scopes = new Map([['all', rows], ['ranked', rows.filter(row => row.ranking)
    .sort((a,b) => a.ranking.place - b.ranking.place)]]);
  for (const key of categories) scopes.set(key, rows.filter(row => row.categories.includes(key)));
  const browse = join(directory, 'browse');
  const files = await readdir(browse);
  for (const name of files) {
    const match = /^([a-z0-9-]+)-(\d+)\.json$/.exec(name);
    if (!match) throw new Error('Unexpected directory page ' + name);
    // A category can be present in navigation before it has its first record.
    if (!scopes.has(match[1])) scopes.set(match[1], []);
  }
  const remaining = new Set(files);
  for (const [scope, matches] of scopes) {
    const total = matches.length;
    const pages = Math.max(1, Math.ceil(total / directoryPageSize));
    for (let page = 0; page < pages; page++) {
      const name = scope + '-' + page + '.json';
      assert.ok(remaining.delete(name), 'Missing directory page ' + name);
      const source = join(browse, name);
      const actual = JSON.parse(await readFile(source, 'utf8'));
      const offset = page * directoryPageSize;
      const items = matches.slice(offset, offset + directoryPageSize).map(({keywords, action, ...card}) => card);
      assert.deepEqual(actual, {revision, scope, offset, total, items}, 'Directory page does not match the full index: ' + source);
    }
  }
  assert.equal(remaining.size, 0, 'Stale directory pages: ' + [...remaining].join(', '));
  return {records: rows.length, pages: files.length, scopes: scopes.size};
}
