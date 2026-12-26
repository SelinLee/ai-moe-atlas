import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertCreatorOriginals } from '../scripts/lib/creator-originals.mjs';
import { blobUrl, linesUrl, matchOriginals, originalUrl } from '../src/lib/original-review.mjs';
import { creatorGallery } from '../src/lib/creator-gallery.mjs';

const json = async name => JSON.parse(await readFile(new URL('../content/' + name + '.json', import.meta.url), 'utf8'));
const batch = await json('research/2026-12-26/creator-originals');
const characters = await json('characters');
const uses = await json('reviews/artwork-uses');
const review = data => assertCreatorOriginals(data, characters, uses);
const group = (key, data = batch) => data.families.find(f => f.key === key);

test('the 10 family reviews distinguish current, archived, seasonal and independently published artwork', () => {
  assert.deepEqual(review(batch), { families: 10, files: 165 });
  const sets = batch.families.flatMap(f => f.editions);
  const files = id => sets.filter(e => e.id === id).flatMap(e => e.files);
  assert.deepEqual(['current', 'oldWan', 'holiday', 'previous', 'alternative'].map(id => files(id).length), [130, 13, 3, 4, 15]);
  assert.equal(files('current').filter(f => f.kind === 'views').length, 20);
  assert.equal(files('oldWan').filter(f => f.kind === 'views').length, 2);
  assert.equal(sets.flatMap(e => e.files).reduce((sum, f) => sum + f.bytes, 0), 308357236);
  assert.equal(Object.values(batch.sources).flatMap(s => s.documents).length, 24);
  for (const edition of sets) {
    const src = batch.sources[edition.source];
    for (const file of edition.files) {
      const link = new URL(originalUrl(src, file));
      assert.equal(link.hostname, 'raw.githubusercontent.com');
      assert.equal(decodeURIComponent(link.pathname), '/' + src.repository + '/' + src.commit + '/' + file.path);
      assert.equal(link.search, file.rawQuery ? '?raw=true' : '');
      const grant = new URL(linesUrl(src, edition.notes, file.creditLine ?? edition.lines));
      assert.equal(grant.hostname, 'github.com');
      assert.equal(decodeURIComponent(grant.pathname), '/' + src.repository + '/blob/' + src.commit + '/' + edition.notes);
      assert.equal(grant.search, '?plain=1');
      assert.match(grant.hash, /^#L\d+(?:-L\d+)?$/);
    }
  }
  assert.equal(group('flux').editions[0].lines, 'L5-L6');
  assert.equal(group('flux').editions[1].files.find(f => f.path.includes('雪橇')).creditLine, 'L13');
  assert.equal(group('ergo').editions[1].files[0].creditLine, 'L14');
  assert.equal(batch.sources.earlier.profileCorrection.commit, '973fc929e3541f5e68c2d8dac54de154db6cab3c');
});

test('the review matches the original Pixiv pages, and detects a changed image or order', async () => {
  for (const key of ['mai', 'nemotron']) {
    const family = group(key);
    const post = await json('research/2026-12-13/fuh-' + key + '-pixiv-github-comparison');
    const files = await json('research/2026-11-27/fuh-' + key + '-dual-forms-original');
    const gallery = creatorGallery(key, post, files);
    matchOriginals(family, gallery);
    for (const field of ['sha256', 'width', 'height', 'kind', 'url', 'variant', 'page']) {
      const altered = structuredClone(gallery);
      altered.pages[0][field] = 'changed';
      assert.throws(() => matchOriginals(family, altered), /Artwork or page order changed/);
    }
    assert.throws(() => matchOriginals(family, {pages: gallery.pages.slice(1)}), /Incomplete/);
    const source = batch.sources.primary;
    assert.equal(new URL(blobUrl(source, family.editions[0].files[0].path)).hostname, 'github.com');
  }
});

test('publisher mixups, unsupported grants, missing sources and duplicate originals fail validation', () => {
  for (const change of [
    b => { b.sources.separate.artworkLicense = b.sources.primary.artworkLicense; },
    b => { group('mai', b).editions[1].source = 'primary'; },
    b => { b.sources.primary.commit = 'main'; },
    b => { b.sources.primary.documents = b.sources.primary.documents.filter(d => d.path !== '角色/kling/设定.md'); },
    b => { b.policySources.nanbeige.sha256 = 'f'.repeat(64); },
    b => { b.policySources.flux.sha256 = null; },
    b => { b.display = 'allowed'; },
    b => { group('wan', b).editions[1].files[0].path = '../unverified.png'; },
    b => { group('flux', b).editions[1].files[0].creditLine = null; },
    b => { group('minicpm', b).editions[0].files[0].marker = 'unknown'; },
    b => { group('kling', b).editions[0].files[0].preview = '/copy.png'; },
    b => { group('ergo', b).editions[0].files[0].sha256 = group('wan', b).editions[0].files[0].sha256; },
  ]) {
    const copy = structuredClone(batch);
    change(copy);
    assert.throws(() => review(copy), assert.AssertionError);
  }
});
