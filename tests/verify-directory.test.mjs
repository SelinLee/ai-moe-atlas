import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyDirectory } from '../scripts/lib/verify-directory.mjs';
import { directoryPageSize } from '../src/lib/directory-pagination.mjs';
import { artworkKind } from '../src/lib/artwork-kind.mjs';

test('the built directory must preserve every card, rank, credit and page boundary', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-directory-'));
  t.after(() => rm(dir, {recursive:true,force:true}));
  const browse = join(dir, 'browse');
  await mkdir(browse);
  const rows = Array.from({length: directoryPageSize + 1}, (_, i) => ({
    categories:['animation'], title:'work-' + i, by:'artist-' + i, action:{}, keywords:'work',
    ranking: {place: directoryPageSize + 1 - i},
  }));
  const revision = createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0,16);
  await writeFile(join(dir, 'index.json'), JSON.stringify(rows));
  const cards = rows.map(({keywords, action, ...card}) => card);
  const save = (name, data) => writeFile(join(browse, name + '.json'), JSON.stringify(data));
  for (const scope of ['animation', 'all', 'ranked']) {
    const ordered = scope === 'ranked' ? [...cards].reverse() : cards;
    for (const [page, items] of [ordered.slice(0,-1), ordered.slice(-1)].entries()) {
      await save(scope + '-' + page, {revision, scope, total:cards.length, offset:page * directoryPageSize, items});
    }
  }
  assert.deepEqual(await verifyDirectory(dir), {records:rows.length, pages:6, scopes:3});
  const last = {revision, scope:'ranked', offset: directoryPageSize, total:cards.length, items:[cards[0]]};
  for (const change of [{revision:'old'}, {offset:directoryPageSize+1}, {items:[cards[1]]},
    {items:[{...cards[0], by:'wrong artist'}]}, {items:[{...cards[0], keywords:'work'}]}]) {
    await save('ranked-1', {...last, ...change});
    await assert.rejects(verifyDirectory(dir), /does not match the full index/);
  }
  await rm(join(browse, 'ranked-1.json'));
  await assert.rejects(verifyDirectory(dir), /Missing directory page/);
});

test('file filters use explicit asset types and preserve unlabeled designs in the full list', () => {
  for (const id of ['turnaround','mechanical-turnaround','fantasy-turnaround']) assert.equal(artworkKind(id), 'turnaround');
  for (const id of ['reference-sheet','design-sheet','tech-form-comparison','live2d-base']) assert.equal(artworkKind(id), '');
  for (const id of ['sticker-sheet','sticker-01-hahaha','expressions','expression-06']) assert.equal(artworkKind(id), 'expression');
  assert.equal(artworkKind('tech-tall-portrait'), 'portrait');
  assert.equal(artworkKind('round-avatar'), 'avatar');
  assert.equal(artworkKind('fantasy-chibi'), 'chibi');
});
